"""API nhân viên của học máy (AD-22): màn hình chỉ đọc kết quả của lần chạy thành công mới nhất.

- `GET /staff/failure-risk` (QT-08, FR-49): danh sách Nguy cơ hỏng giảm dần, 1–3 yếu tố bằng chữ.
- `POST /staff/failure-risk/runs`: Quản trị viên bấm "Chạy lại"; trả `run_id` để theo dõi.
- `GET /staff/forecasts` (FR-43): lượt thuê dự báo 7 ngày theo Bãi xe và khung 3 giờ, kèm gợi ý
  thêm hoặc bớt Xe so với số Xe sẵn sàng đang đỗ lúc gọi; `POST /staff/forecasts/runs` chạy lại.
- `GET /staff/behavior-clusters` (FR-51, chỉ Quản trị viên, `behavior.view`): Nhóm hành vi tổng
  hợp, nhóm dưới 5 người gộp vào "Khác", không có tên hay mã Người thuê; `PATCH` đổi tên nhóm,
  `POST .../runs` chạy lại.
- `GET /staff/ml/runs/{run_id}`: trạng thái một lần chạy (running, succeeded, failed).
- `GET /public/vehicles/{code}/range` (FR-45): quãng đường còn đi được của một Xe điện theo mô hình
  đã nạp sẵn, cho thẻ xe của Người thuê và panel xe bên quản trị.

Quyền: xem cần `forecast.view` (Nhân viên vận hành và Quản trị viên). Chạy lại cần thêm
`settings.manage`, tức chỉ Quản trị viên; token Nhân viên vận hành gọi chạy lại nhận 403. Lần chạy
của mô hình Nhóm hành vi cần `behavior.view`.
"""

import uuid
from datetime import date, datetime, timedelta
from typing import Annotated, Any, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import func, select

from app.core import audit, clock
from app.core.deps import SessionDep
from app.core.enums import CampusCode, DamageCategory, VehicleStatus, VehicleType
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.ml import manual
from app.ml.factors import (
    CLUSTER_FEATURE_LABELS,
    CLUSTER_FEATURE_UNITS,
    RISK_FEATURE_LABELS,
    RISK_FEATURE_UNITS,
)
from app.ml.need import need_table, vehicles_needed
from app.ml.results import (
    FORECAST_INTERVAL,
    SUGGESTION_LABELS,
    BehaviorCluster,
    DemandForecast,
    FailureRisk,
    Suggestion,
    available_by_station,
    interval_level,
    latest_published,
    poisson_interval,
    suggest,
)
from app.ml.runs import ModelRun, RunStatus, RunTrigger, get_run
from app.modules.catalog.models import Campus, Station
from app.modules.fleet.models import MaintenancePeriod, Vehicle
from app.modules.maintenance.models import DamageReport

staff = APIRouter(prefix="/staff", tags=["ml"])
public = APIRouter(prefix="/public", tags=["ml"])
ForecastViewer = Annotated[CurrentUser, Depends(require(Perm.FORECAST_VIEW))]
# Không có quyền riêng cho "chạy lại mô hình": dùng `settings.manage` (chỉ Quản trị viên).
MlRunner = Annotated[CurrentUser, Depends(require(Perm.FORECAST_VIEW, Perm.SETTINGS_MANAGE))]
# Một lần học mất dưới một phút; quá ngưỡng này mà vẫn `running` thì coi là bị cắt ngang.
STALE_AFTER = timedelta(minutes=30)


class RunStartedOut(BaseModel):
    run_id: str = Field(examples=["ml.risk.run:manual:20261214T083000-a1b2c3"])
    model: str = Field(examples=["risk"])
    status: RunStatus


class ModelRunOut(BaseModel):
    run_id: str
    model: str
    kind: str
    status: RunStatus
    trigger: RunTrigger
    started_at: datetime
    finished_at: datetime | None
    error: str | None = Field(description="Lý do khi `failed`")
    data_end: datetime | None = Field(description="Lịch sử dùng để học kết thúc lúc này")


class RiskFactorOut(BaseModel):
    code: str = Field(description="Tên đặc trưng ở `app/ml/features.py`", examples=["falls"])
    label: str = Field(examples=["Số lần đổ xe"])
    value: float = Field(description="Giá trị đặc trưng lúc chấm", examples=[4])
    unit: str = Field(examples=["lần"])


class FailureRiskItemOut(BaseModel):
    vehicle_id: str
    code: str = Field(examples=["N-12"])
    vehicle_type: VehicleType
    status: VehicleStatus = Field(description="Trạng thái hiện tại; hệ thống không tự đổi")
    campus: CampusCode
    battery_pct: int
    rank: int = Field(ge=1)
    risk: float = Field(
        ge=0,
        le=1,
        description=(
            "Điểm xếp hạng 0–1 (hồi quy logistic, hệ số chặn hiệu chỉnh về tỉ lệ nền). Không phải "
            "xác suất đã hiệu chỉnh từng Xe: màn hình hiện `rank` và tỉ lệ trúng của 10 Xe đầu "
            "(`evaluation.top10_hits`), không hiện phần trăm này."
        ),
    )
    factors: list[RiskFactorOut] = Field(description="1–3 yếu tố đóng góp lớn nhất")
    station_name: str | None = Field(description="Bãi Xe đang đỗ; null khi ngoài bãi")
    damage_kinds: list["DamageKindOut"] = Field(
        description="Báo hỏng 90 ngày qua theo loại (trừ khác), nhiều nhất trước: việc cần kiểm"
    )
    last_repair_at: datetime | None = Field(description="Lần ra bảo trì gần nhất")
    repairs_90d: int = Field(description="Số lần vào bảo trì trong 90 ngày qua")
    maintenance_since: datetime | None = Field(
        description="Đang bảo trì từ lúc này; null nếu không"
    )


class DamageKindOut(BaseModel):
    category: DamageCategory
    count: int = Field(ge=1)


class UnclaimedReportOut(BaseModel):
    """Báo hỏng chưa ai nhận trên Xe vẫn cho thuê: hỏng chắc chắn, gấp hơn dự đoán."""

    report_id: str
    vehicle_id: str
    vehicle_code: str
    campus: CampusCode
    category: DamageCategory
    created_at: datetime


class RiskEvaluationOut(BaseModel):
    top10_hits: float = Field(description="Xe hỏng thật trong 10 Xe đầu (trung bình các mốc)")
    baseline_hits: float = Field(description="Như trên, luật kiểm tra sau mỗi N km")
    base_rate: float = Field(description="Tỉ lệ Xe có Báo hỏng trong 7 ngày")
    passed: bool


class FailureRiskListOut(BaseModel):
    run_id: str | None = Field(description="Lần chạy thành công mới nhất; null khi chưa chạy")
    trigger: RunTrigger | None
    finished_at: datetime | None
    data_end: datetime | None
    evaluation: RiskEvaluationOut | None
    running_run_id: str | None = Field(description="Lần chạy lại đang chạy, nếu có")
    items: list[FailureRiskItemOut]
    unclaimed: list[UnclaimedReportOut] = Field(
        default_factory=list, description="Báo hỏng mới chưa ai nhận, Xe chưa vào bảo trì"
    )


def _data_end(run: ModelRun) -> datetime | None:
    raw = run.params.get("data_end")
    return datetime.fromisoformat(raw) if isinstance(raw, str) else None


def _run_out(run: ModelRun) -> ModelRunOut:
    status, error = run.status, run.error
    # Dòng `running` quá lâu là lần chạy bị cắt ngang (tiến trình api bị tắt cứng): báo thất bại
    # để màn hình thôi chờ. Chỉ suy ra khi đọc, không ghi CSDL.
    if status == "running" and clock.now() - run.started_at > STALE_AFTER:
        status, error = "failed", "interrupted: lần chạy không kết thúc"
    return ModelRunOut(
        run_id=run.run_id,
        model=run.model,
        kind=run.kind,
        status=status,  # type: ignore[arg-type]
        trigger=run.trigger,  # type: ignore[arg-type]
        started_at=run.started_at,
        finished_at=run.finished_at,
        error=error,
        data_end=_data_end(run),
    )


def _evaluation(metrics: dict[str, Any]) -> RiskEvaluationOut | None:
    hits, base = metrics.get("top10_hits"), metrics.get("base_rate")
    if not isinstance(hits, dict) or not isinstance(base, dict):
        return None
    if hits.get("model") is None or base.get("model") is None:
        return None
    return RiskEvaluationOut(
        top10_hits=hits["model"],
        baseline_hits=hits.get("baseline") or 0.0,
        base_rate=base["model"],
        passed=bool(hits.get("passed")),
    )


def _factors(codes: list[str], features: dict[str, float]) -> list[RiskFactorOut]:
    return [
        RiskFactorOut(
            code=c,
            label=RISK_FEATURE_LABELS.get(c, c),
            value=features.get(c, 0.0),
            unit=RISK_FEATURE_UNITS.get(c, ""),
        )
        for c in codes
    ]


@staff.get(
    "/failure-risk",
    response_model=FailureRiskListOut,
    summary="Nguy cơ hỏng trong 7 ngày của mọi Xe, xếp giảm dần (lần chạy thành công mới nhất)",
)
async def failure_risk(session: SessionDep, _: ForecastViewer) -> FailureRiskListOut:
    async with session.begin():
        run = await latest_published(session, "risk", FailureRisk)
        rows = []
        if run is not None:
            stmt = (
                select(FailureRisk, Vehicle, Campus.code)
                .join(Vehicle, Vehicle.id == FailureRisk.vehicle_id)
                .join(Campus, Campus.id == Vehicle.campus_id)
                .where(FailureRisk.run_id == run.run_id)
                .order_by(FailureRisk.rank)
            )
            rows = list((await session.execute(stmt)).all())
        now = clock.now()
        since = now - timedelta(days=90)
        ids = [v.id for _, v, _ in rows]
        kinds: dict[uuid.UUID, list[DamageKindOut]] = {}
        for vid, cat, n in (
            await session.execute(
                select(DamageReport.vehicle_id, DamageReport.category, func.count())
                # "Khác" không chỉ ra chỗ cần kiểm nên bỏ; loại còn lại là cột bảng trên màn hình.
                .where(
                    DamageReport.vehicle_id.in_(ids),
                    DamageReport.created_at >= since,
                    DamageReport.category != DamageCategory.OTHER,
                )
                .group_by(DamageReport.vehicle_id, DamageReport.category)
                .order_by(func.count().desc(), DamageReport.category)
            )
        ).all():
            kinds.setdefault(vid, []).append(DamageKindOut(category=cat, count=n))
        repairs: dict[uuid.UUID, tuple[datetime | None, int, datetime | None]] = {
            vid: (last, n, open_since)
            for vid, last, n, open_since in (
                await session.execute(
                    select(
                        MaintenancePeriod.vehicle_id,
                        func.max(MaintenancePeriod.ended_at),
                        # Lần đang mở chưa phải một lần đã sửa xong.
                        func.count().filter(
                            MaintenancePeriod.started_at >= since,
                            MaintenancePeriod.ended_at.is_not(None),
                        ),
                        func.max(MaintenancePeriod.started_at).filter(
                            MaintenancePeriod.ended_at.is_(None)
                        ),
                    )
                    .where(MaintenancePeriod.vehicle_id.in_(ids))
                    .group_by(MaintenancePeriod.vehicle_id)
                )
            ).all()
        }
        stations: dict[uuid.UUID, str] = dict(
            (
                await session.execute(
                    select(Station.id, Station.name).where(
                        Station.id.in_([v.station_id for _, v, _ in rows if v.station_id])
                    )
                )
            ).all()
        )
        unclaimed = [
            UnclaimedReportOut(
                report_id=str(d.id),
                vehicle_id=str(v.id),
                vehicle_code=v.code,
                campus=campus_code,
                category=d.category,  # type: ignore[arg-type]
                created_at=d.created_at,
            )
            for d, v, campus_code in (
                await session.execute(
                    select(DamageReport, Vehicle, Campus.code)
                    .join(Vehicle, Vehicle.id == DamageReport.vehicle_id)
                    .join(Campus, Campus.id == Vehicle.campus_id)
                    .where(
                        DamageReport.status == "new",
                        DamageReport.assignee_id.is_(None),
                        # Chỉ xe còn cho thuê; xe bảo trì, pin yếu, mất kết nối đã ngừng cho thuê.
                        Vehicle.status.in_(["available", "reserved", "in_trip"]),
                    )
                    .order_by(DamageReport.created_at)
                    .limit(20)
                )
            ).all()
        ]
    items = [
        FailureRiskItemOut(
            vehicle_id=str(v.id),
            code=v.code,
            vehicle_type=v.vehicle_type,
            status=v.status,
            campus=campus,
            battery_pct=v.battery_pct,
            rank=r.rank,
            risk=r.risk,
            factors=_factors(r.top_factors, r.features),
            station_name=stations.get(v.station_id) if v.station_id else None,
            damage_kinds=kinds.get(v.id, []),
            last_repair_at=repairs.get(v.id, (None, 0, None))[0],
            repairs_90d=repairs.get(v.id, (None, 0, None))[1],
            maintenance_since=repairs.get(v.id, (None, 0, None))[2],
        )
        for r, v, campus in rows
    ]
    return FailureRiskListOut(
        run_id=run.run_id if run else None,
        trigger=run.trigger if run else None,  # type: ignore[arg-type]
        finished_at=run.finished_at if run else None,
        data_end=_data_end(run) if run else None,
        evaluation=_evaluation(run.metrics) if run else None,
        running_run_id=manual.running("risk"),
        items=items,
        unclaimed=unclaimed,
    )


@staff.post(
    "/failure-risk/runs",
    response_model=RunStartedOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Chạy lại mô hình Nguy cơ hỏng ngay (chỉ Quản trị viên); theo dõi bằng run_id",
    responses={409: {"description": "Đang có một lần chạy lại chưa xong (ML_RUN_IN_PROGRESS)"}},
)
async def rerun_failure_risk(session: SessionDep, _: MlRunner) -> RunStartedOut:
    record = await manual.start(session, "risk")
    return RunStartedOut(run_id=record.run_id, model=record.model, status=record.status)


@staff.get(
    "/ml/runs/{run_id}",
    response_model=ModelRunOut,
    summary="Trạng thái một lần chạy mô hình",
    responses={404: {"description": "Không có lần chạy này (ML_RUN_NOT_FOUND)"}},
)
async def ml_run(run_id: str, session: SessionDep, user: ForecastViewer) -> ModelRunOut:
    async with session.begin():
        run = await get_run(session, run_id)
    if run is None:
        raise AppError("ML_RUN_NOT_FOUND", "model run not found", status_code=404)
    if run.model == "cluster" and not user.has(Perm.BEHAVIOR_VIEW):
        raise AppError("FORBIDDEN", "behavior.view required", status_code=403)
    return _run_out(run)


# --- Dự báo lượt thuê (story 11.6) ------------------------------------------------------------

SLOT = timedelta(hours=3)
VN = ZoneInfo("Asia/Ho_Chi_Minh")


class ForecastSlotOut(BaseModel):
    slot_start: datetime
    slot_end: datetime
    predicted_rentals: float = Field(ge=0, description="Lượt thuê dự báo trong khung 3 giờ")
    predicted_low: int = Field(
        ge=0,
        description="Cận dưới khoảng dự báo 80%: phân vị (1 − L)/2 của Poisson(predicted_rentals). "
        "Mức L do lần chạy hiệu chỉnh trên 7 ngày lịch sử cuối (conformal tách đôi) để 80% số "
        "khung thật nằm trong khoảng; lần chạy cũ chưa hiệu chỉnh dùng L = 0,8",
    )
    predicted_high: int = Field(
        ge=0,
        description="Cận trên khoảng dự báo 80%: phân vị (1 + L)/2 của Poisson(predicted_rentals), "
        "cùng mức L với cận dưới. Khoảng tính từ lượt dự báo chưa làm tròn và luôn chứa lượt dự "
        "báo làm tròn",
    )
    vehicles_needed: int = Field(
        ge=0,
        description="Số Xe cần có sẵn đầu khung: lượt thuê dự báo trừ Xe được trả về trong khung, "
        "đủ cho 80% số ngày cùng loại trong lịch sử",
    )
    suggestion: Suggestion = Field(
        description="add: lượt dự báo lớn hơn số Xe sẵn sàng; remove: số Xe từ gấp đôi lượt dự "
        "báo trở lên; keep: còn lại"
    )
    suggestion_label: str = Field(examples=["Thêm xe"])


class StationForecastOut(BaseModel):
    station_id: str
    name: str
    campus: CampusCode
    capacity: int
    available: int = Field(description="Số Xe sẵn sàng đang đỗ ở bãi lúc gọi API")
    slots: list[ForecastSlotOut]


class ForecastEvaluationOut(BaseModel):
    mape: float = Field(description="MAPE trên tập kiểm thử (ô có ≥ 5 lượt thật)")
    baseline_mape: float = Field(description="MAPE của mốc cùng khung giờ tuần trước")
    passed: bool
    interval_coverage: float | None = Field(
        default=None,
        description="Tỉ lệ ô của tập kiểm thử có số thật nằm trong khoảng 80%; null với lần chạy "
        "cũ chưa đo",
    )
    interval_nominal: float | None = Field(
        default=None,
        description="Độ phủ lý thuyết của khoảng nếu số lượt đúng là Poisson. Thấp hơn "
        "interval_coverage nghĩa là số lượt thật dao động ít hơn Poisson; null với lần chạy cũ "
        "chưa đo",
    )


class ForecastListOut(BaseModel):
    run_id: str | None = Field(description="Lần chạy thành công mới nhất; null khi chưa chạy")
    trigger: RunTrigger | None
    finished_at: datetime | None
    data_end: datetime | None = Field(description="Lịch sử dùng để học kết thúc lúc này")
    forecast_start: date | None = Field(
        description="Ngày đầu của 7 ngày dự báo (giờ Việt Nam): hết lịch sử, hoặc ngày chạy job"
    )
    evaluation: ForecastEvaluationOut | None
    running_run_id: str | None
    stations: list[StationForecastOut]


def _forecast_start(run: ModelRun) -> date | None:
    raw = run.params.get("forecast_start")
    return date.fromisoformat(raw) if isinstance(raw, str) else None


def _forecast_evaluation(metrics: dict[str, Any]) -> ForecastEvaluationOut | None:
    mape = metrics.get("mape")
    if not isinstance(mape, dict) or mape.get("model") is None or mape.get("baseline") is None:
        return None

    def model_value(key: str) -> float | None:
        m = metrics.get(key)
        return m.get("model") if isinstance(m, dict) else None

    return ForecastEvaluationOut(
        mape=mape["model"],
        baseline_mape=mape["baseline"],
        passed=bool(mape.get("passed")),
        interval_coverage=model_value("interval_coverage"),
        interval_nominal=model_value("interval_nominal"),
    )


@staff.get(
    "/forecasts",
    response_model=ForecastListOut,
    summary="Dự báo lượt thuê 7 ngày theo Bãi xe và khung 3 giờ, kèm gợi ý thêm hoặc bớt Xe",
    responses={404: {"description": "Không có Bãi xe này (STATION_NOT_FOUND)"}},
)
async def forecasts(
    session: SessionDep,
    _: ForecastViewer,
    station_id: Annotated[uuid.UUID | None, Query(description="Chỉ một Bãi xe")] = None,
) -> ForecastListOut:
    async with session.begin():
        run = await latest_published(session, "forecast", DemandForecast)
        available = await available_by_station(session)
        stmt = (
            select(Station.id, Station.name, Station.capacity, Campus.code)
            .join(Campus, Campus.id == Station.campus_id)
            .order_by(Campus.code, Station.name)
        )
        if station_id is not None:
            stmt = stmt.where(Station.id == station_id)
        stations = list((await session.execute(stmt)).all())
        if station_id is not None and not stations:
            raise AppError("STATION_NOT_FOUND", "station not found", status_code=404)
        rows = []
        if run is not None:
            q = select(DemandForecast).where(DemandForecast.run_id == run.run_id)
            if station_id is not None:
                q = q.where(DemandForecast.station_id == station_id)
            rows = list((await session.execute(q.order_by(DemandForecast.slot_start))).scalars())
        needs = await need_table(session) if rows else {}
    by_station: dict[uuid.UUID, list[ForecastSlotOut]] = {}
    level = interval_level(run.params) if run is not None else FORECAST_INTERVAL
    for r in rows:
        tip = suggest(r.predicted_rentals, available.get(r.station_id, 0))
        low, high = poisson_interval(r.predicted_rentals, level)
        by_station.setdefault(r.station_id, []).append(
            ForecastSlotOut(
                slot_start=r.slot_start.astimezone(VN),
                slot_end=(r.slot_start + SLOT).astimezone(VN),
                predicted_rentals=round(r.predicted_rentals, 2),
                predicted_low=int(low),
                predicted_high=int(high),
                vehicles_needed=vehicles_needed(
                    needs, r.station_id, r.slot_start, r.predicted_rentals
                ),
                suggestion=tip,
                suggestion_label=SUGGESTION_LABELS[tip],
            )
        )
    return ForecastListOut(
        run_id=run.run_id if run else None,
        trigger=run.trigger if run else None,  # type: ignore[arg-type]
        finished_at=run.finished_at if run else None,
        data_end=_data_end(run) if run else None,
        forecast_start=_forecast_start(run) if run else None,
        evaluation=_forecast_evaluation(run.metrics) if run else None,
        running_run_id=manual.running("forecast"),
        stations=[
            StationForecastOut(
                station_id=str(sid),
                name=name,
                campus=campus,
                capacity=capacity,
                available=available.get(sid, 0),
                slots=by_station.get(sid, []),
            )
            for sid, name, capacity, campus in stations
        ],
    )


@staff.post(
    "/forecasts/runs",
    response_model=RunStartedOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Chạy lại dự báo lượt thuê ngay (chỉ Quản trị viên); theo dõi bằng run_id",
    responses={409: {"description": "Đang có một lần chạy lại chưa xong (ML_RUN_IN_PROGRESS)"}},
)
async def rerun_forecast(session: SessionDep, _: MlRunner) -> RunStartedOut:
    record = await manual.start(session, "forecast")
    return RunStartedOut(run_id=record.run_id, model=record.model, status=record.status)


# --- Nhóm hành vi (story 11.7) ----------------------------------------------------------------

BehaviorViewer = Annotated[CurrentUser, Depends(require(Perm.BEHAVIOR_VIEW))]
MIN_GROUP = 5  # nhóm dưới 5 người gộp vào "Khác" (FR-51), để không lộ nhóm quá nhỏ
OTHER_NAME = "Khác"


class ClusterFeatureOut(BaseModel):
    code: str = Field(examples=["peak_share"])
    label: str = Field(examples=["Tỉ lệ giờ cao điểm"])
    value: float = Field(description="Giá trị tâm cụm; đơn vị % thì là tỉ lệ 0–1")
    unit: str = Field(examples=["%"])


class BehaviorClusterOut(BaseModel):
    id: str
    name: str = Field(description="Tên Quản trị viên đặt, chưa đặt thì là tên gợi ý")
    suggested_name: str = Field(examples=["Đi liên cơ sở giờ cao điểm"])
    renamed: bool
    size: int = Field(ge=MIN_GROUP, description="Số Người thuê trong nhóm")
    share: float = Field(ge=0, le=1)
    centroid: list[ClusterFeatureOut]


class OtherGroupOut(BaseModel):
    name: str = Field(default=OTHER_NAME)
    size: int
    share: float = Field(ge=0, le=1)
    groups: int = Field(description="Số nhóm nhỏ đã gộp")
    centroid: list[ClusterFeatureOut] | None = Field(
        description="Trung bình có trọng số của các nhóm; null khi cả nhóm Khác dưới 5 người "
        "(tâm cụm khi đó là của một nhóm quá nhỏ)"
    )


class ClusterCheckOut(BaseModel):
    name: str = Field(description="Kiểu người thuê đã biết của dữ liệu mẫu")
    share: float = Field(ge=0, le=1, description="Tỉ lệ người kiểu này nằm cùng một nhóm")
    passed: bool = Field(description="Đạt ngưỡng ≥ 80% và tên nhóm khớp")


class BehaviorClustersOut(BaseModel):
    run_id: str | None = Field(description="Lần chạy thành công mới nhất; null khi chưa chạy")
    trigger: RunTrigger | None
    finished_at: datetime | None
    data_end: datetime | None
    renters: int = Field(description="Số Người thuê đủ ≥ 3 Chuyến trong 30 ngày được phân nhóm")
    groups: list[BehaviorClusterOut] = Field(description="Nhóm từ 5 người, đông nhất trước")
    other: OtherGroupOut | None
    running_run_id: str | None
    checks: list[ClusterCheckOut] = Field(
        default_factory=list,
        description="Độ khớp của mô hình với các kiểu người thuê đã biết, từ lần chạy đang hiện",
    )


ClusterName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class BehaviorClusterRename(BaseModel):
    name: ClusterName | None = Field(description="Tên mới; null thì về lại tên gợi ý")


def _centroid(values: dict[str, float]) -> list[ClusterFeatureOut]:
    return [
        ClusterFeatureOut(
            code=code,
            label=label,
            value=round(values.get(code, 0.0), 4),
            unit=CLUSTER_FEATURE_UNITS[code],
        )
        for code, label in CLUSTER_FEATURE_LABELS.items()
    ]


def _cluster_out(c: BehaviorCluster, total: int) -> BehaviorClusterOut:
    return BehaviorClusterOut(
        id=str(c.id),
        name=c.name or c.suggested_name,
        suggested_name=c.suggested_name,
        renamed=c.name is not None,
        size=c.size,
        share=round(c.size / total, 4) if total else 0.0,
        centroid=_centroid(c.centroid),
    )


@staff.get(
    "/behavior-clusters",
    response_model=BehaviorClustersOut,
    summary='Nhóm hành vi Người thuê (số tổng hợp, nhóm dưới 5 người gộp vào "Khác")',
)
async def behavior_clusters(session: SessionDep, _: BehaviorViewer) -> BehaviorClustersOut:
    async with session.begin():
        run = await latest_published(session, "cluster", BehaviorCluster)
        clusters: list[BehaviorCluster] = []
        if run is not None:
            stmt = select(BehaviorCluster).where(BehaviorCluster.run_id == run.run_id)
            clusters = list((await session.execute(stmt)).scalars())
    total = sum(c.size for c in clusters)
    big = sorted(
        (c for c in clusters if c.size >= MIN_GROUP), key=lambda c: (-c.size, c.cluster_no)
    )
    small = [c for c in clusters if c.size < MIN_GROUP]
    other = None
    if small:
        size = sum(c.size for c in small)
        mean = {
            code: sum(c.centroid.get(code, 0.0) * c.size for c in small) / size if size else 0.0
            for code in CLUSTER_FEATURE_LABELS
        }
        other = OtherGroupOut(
            size=size,
            share=round(size / total, 4) if total else 0.0,
            groups=len(small),
            centroid=_centroid(mean) if size >= MIN_GROUP else None,
        )
    return BehaviorClustersOut(
        run_id=run.run_id if run else None,
        trigger=run.trigger if run else None,  # type: ignore[arg-type]
        finished_at=run.finished_at if run else None,
        data_end=_data_end(run) if run else None,
        renters=total,
        groups=[_cluster_out(c, total) for c in big],
        other=other,
        running_run_id=manual.running("cluster"),
        checks=_cluster_checks(run),
    )


def _cluster_checks(run: ModelRun | None) -> list[ClusterCheckOut]:
    """Độ khớp lưu trong `metrics` của lần chạy (`purity_<kiểu>`, nhãn "<kiểu>: ..."). Không nạp
    module mô hình ở đây: nó kéo theo scikit-learn vào mọi lần gọi API."""
    metrics = (run.metrics if run else None) or {}
    out: list[ClusterCheckOut] = []
    for code, m in sorted(metrics.items()):
        if not code.startswith("purity_") or not isinstance(m, dict):
            continue
        value, label = m.get("model"), m.get("label")
        if isinstance(value, int | float) and isinstance(label, str):
            out.append(
                ClusterCheckOut(
                    name=label.split(":", 1)[0].strip(),
                    share=max(0.0, min(1.0, float(value))),
                    passed=bool(m.get("passed")),
                )
            )
    return out


@staff.patch(
    "/behavior-clusters/{cluster_id}",
    response_model=BehaviorClusterOut,
    summary="Đổi tên một Nhóm hành vi (ghi Nhật ký thao tác); job tuần sau giữ tên đã đặt",
    responses={
        404: {
            "description": "Không có nhóm, hoặc nhóm nằm trong Khác (BEHAVIOR_CLUSTER_NOT_FOUND)"
        },
        409: {"description": "Nhóm của lần chạy cũ, đã có lần chạy mới (BEHAVIOR_CLUSTER_STALE)"},
    },
)
async def rename_behavior_cluster(
    cluster_id: uuid.UUID, body: BehaviorClusterRename, session: SessionDep, user: BehaviorViewer
) -> BehaviorClusterOut:
    name = body.name
    if name is not None and name.casefold() == OTHER_NAME.casefold():
        raise AppError(
            "VALIDATION_FAILED",
            "name is reserved",
            status_code=422,
            details={"fields": [{"loc": ["body", "name"], "type": "reserved"}]},
        )
    async with session.begin():
        row = await session.get(BehaviorCluster, cluster_id, with_for_update=True)
        # Nhóm dưới 5 người không hiện riêng trên màn hình: coi như không có.
        if row is None or row.size < MIN_GROUP:
            raise AppError(
                "BEHAVIOR_CLUSTER_NOT_FOUND", "behavior cluster not found", status_code=404
            )
        current = await latest_published(session, "cluster", BehaviorCluster)
        if current is None or current.run_id != row.run_id:
            # Trang mở từ trước lần chạy mới: đổi tên nhóm cũ thì không hiện và không mang sang.
            raise AppError(
                "BEHAVIOR_CLUSTER_STALE",
                "behavior cluster belongs to an older run",
                status_code=409,
            )
        old = row.name
        if old != name:
            row.name = name
            snapshot = {"run_id": row.run_id, "cluster_no": row.cluster_no}
            await audit.record(
                session,
                user.id,
                "behavior_cluster.rename",
                "behavior_cluster",
                row.id,
                {**snapshot, "name": old, "suggested_name": row.suggested_name},
                {**snapshot, "name": name, "suggested_name": row.suggested_name},
            )
        total = await session.scalar(
            select(func.coalesce(func.sum(BehaviorCluster.size), 0)).where(
                BehaviorCluster.run_id == row.run_id
            )
        )
        out = _cluster_out(row, int(total or 0))
    return out


@staff.post(
    "/behavior-clusters/runs",
    response_model=RunStartedOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Chạy lại phân nhóm hành vi ngay (chỉ Quản trị viên); theo dõi bằng run_id",
    responses={409: {"description": "Đang có một lần chạy lại chưa xong (ML_RUN_IN_PROGRESS)"}},
)
async def rerun_behavior_clusters(session: SessionDep, _: BehaviorViewer) -> RunStartedOut:
    record = await manual.start(session, "cluster")
    return RunStartedOut(run_id=record.run_id, model=record.model, status=record.status)


# --- Quãng đường còn đi được (story 11.3) -------------------------------------------------------


class VehicleRangeOut(BaseModel):
    code: str = Field(examples=["N-05"])
    vehicle_type: VehicleType
    battery_pct: int
    range_m: int | None = Field(description="Mét còn đi được; xe đạp là null")
    source: Literal["model", "estimate"] | None = Field(
        description="model: mô hình học máy (FR-45); estimate: ước lượng tạm khi chưa có mô hình"
    )
    run_id: str | None = Field(description="Lần học của mô hình đã dùng")


@public.get(
    "/vehicles/{code}/range",
    response_model=VehicleRangeOut,
    summary="Quãng đường còn đi được của một Xe (mô hình nạp sẵn trong bộ nhớ)",
    responses={404: {"description": "Không có Xe này (VEHICLE_NOT_FOUND)"}},
)
async def vehicle_range(code: str, session: SessionDep) -> VehicleRangeOut:
    from app.ml import live
    from app.modules.fleet.schemas import range_m

    async with session.begin():
        row = (
            await session.execute(
                select(Vehicle.code, Vehicle.vehicle_type, Vehicle.battery_pct).where(
                    Vehicle.code == code.strip().upper()
                )
            )
        ).first()
        if row is None:
            raise AppError("VEHICLE_NOT_FOUND", "vehicle not found", status_code=404)
        loaded = await live.ensure(session, "range")
    predicted = live.predicted_range_m(row.code, row.vehicle_type, row.battery_pct)
    if predicted is not None:
        value, source = predicted, "model"
    else:
        value = range_m(row.vehicle_type, row.battery_pct)
        source = None if value is None else "estimate"
    return VehicleRangeOut(
        code=row.code,
        vehicle_type=row.vehicle_type,
        battery_pct=row.battery_pct,
        range_m=value,
        source=source,  # type: ignore[arg-type]
        run_id=loaded.run_id if loaded is not None and source == "model" else None,
    )
