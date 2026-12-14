"""API nhân viên của học máy (AD-22): màn hình chỉ đọc kết quả của lần chạy thành công mới nhất.

- `GET /staff/failure-risk` (QT-08, FR-49): danh sách Nguy cơ hỏng giảm dần, 1–3 yếu tố bằng chữ.
- `POST /staff/failure-risk/runs`: Quản trị viên bấm "Chạy lại"; trả `run_id` để theo dõi.
- `GET /staff/ml/runs/{run_id}`: trạng thái một lần chạy (running, succeeded, failed).

Quyền: xem cần `forecast.view` (Nhân viên vận hành và Quản trị viên). Chạy lại cần thêm
`settings.manage`, tức chỉ Quản trị viên; token Nhân viên vận hành gọi chạy lại nhận 403. Lần chạy
của mô hình Nhóm hành vi cần `behavior.view`.
"""

from datetime import datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.core import clock
from app.core.deps import SessionDep
from app.core.enums import CampusCode, VehicleStatus, VehicleType
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.ml import manual
from app.ml.factors import RISK_FEATURE_LABELS, RISK_FEATURE_UNITS
from app.ml.results import FailureRisk, latest_published
from app.ml.runs import ModelRun, RunStatus, RunTrigger, get_run
from app.modules.catalog.models import Campus
from app.modules.fleet.models import Vehicle

staff = APIRouter(prefix="/staff", tags=["ml"])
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
    risk: float = Field(ge=0, le=1, description="Xác suất có Báo hỏng trong 7 ngày tới")
    factors: list[RiskFactorOut] = Field(description="1–3 yếu tố đóng góp lớn nhất")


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
