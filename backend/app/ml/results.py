"""Bảng kết quả học máy mà màn hình đọc (AD-22): D15 Nguy cơ hỏng (`failure_risk`), D16 dự báo
lượt thuê (`demand_forecast`), D17 Nhóm hành vi (`behavior_cluster`, `cluster_member`).

Mỗi dòng gắn với một `model_run`. Bảng được ghi trong cùng giao dịch với lúc lần chạy chuyển sang
`succeeded`, nên màn hình đọc lần chạy thành công mới nhất không bao giờ thấy danh sách dở dang.
Chạy lại cùng `run_id` thì xóa dòng cũ của `run_id` đó rồi ghi lại (idempotent, AD-23).
"""

import logging
import math
import uuid
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Any, Literal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    delete,
    exists,
    func,
    insert,
    select,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.core import clock
from app.core.db import Base
from app.core.enums import VehicleStatus
from app.ml.runs import ModelRun
from app.modules.catalog.models import Station
from app.modules.fleet.models import Vehicle

Suggestion = Literal["add", "remove", "keep"]
SUGGESTIONS: tuple[Suggestion, ...] = ("add", "remove", "keep")
SUGGESTION_LABELS: dict[str, str] = {"add": "Thêm xe", "remove": "Bớt xe", "keep": "Giữ"}

_log = logging.getLogger(__name__)


class FailureRisk(Base):
    """D15: Nguy cơ hỏng trong 7 ngày của từng Xe ở một lần chạy, kèm 1–3 yếu tố đóng góp."""

    __tablename__ = "failure_risk"
    __table_args__ = (
        CheckConstraint("risk >= 0 AND risk <= 1", name="ck_failure_risk_range"),
        CheckConstraint("rank >= 1", name="ck_failure_risk_rank"),
        Index("ix_failure_risk_vehicle", "vehicle_id"),
    )

    run_id: Mapped[str] = mapped_column(
        ForeignKey("model_run.run_id", ondelete="CASCADE"), primary_key=True
    )
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("vehicle.id", ondelete="CASCADE"), primary_key=True
    )
    rank: Mapped[int] = mapped_column(Integer, nullable=False)
    risk: Mapped[float] = mapped_column(Float, nullable=False)
    # Mã yếu tố = tên đặc trưng ở `app/ml/features.py` (RISK_FEATURES), xếp theo mức đóng góp.
    top_factors: Mapped[list[str]] = mapped_column(JSONB, nullable=False)
    # Giá trị đặc trưng lúc chấm, để màn hình ghi số cạnh yếu tố ("412 km từ lần bảo trì").
    features: Mapped[dict[str, float]] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


async def _vehicle_ids(session: AsyncSession) -> dict[str, uuid.UUID]:
    return {code: vid for vid, code in await session.execute(select(Vehicle.id, Vehicle.code))}


async def latest_published(session: AsyncSession, model: str, table: Any) -> ModelRun | None:
    """Lần chạy mới nhất đã ghi bảng kết quả `table` (AD-22), tức lần thành công mới nhất.

    Bỏ qua dòng `eval` của script đánh giá và lần chạy thành công trước khi có bảng kết quả, để màn
    hình không bao giờ trống chỉ vì vừa chạy đánh giá.
    """
    # Không lọc theo trạng thái: bảng chỉ có dòng khi một lần chạy thành công ghi vào, và chạy lại
    # cùng `run_id` (đang chạy hoặc vừa lỗi) không được làm ẩn kết quả tốt đã ghi.
    stmt = (
        select(ModelRun)
        .where(
            ModelRun.model == model,
            ModelRun.kind != "eval",
            exists().where(table.run_id == ModelRun.run_id),
        )
        .order_by(ModelRun.started_at.desc(), ModelRun.created_at.desc())
        .limit(1)
    )
    return (await session.execute(stmt)).scalar_one_or_none()


def _check_matched(kind: str, written: int, total: int, known: int) -> None:
    if total and not written:
        # Mã trong lịch sử học máy không khớp danh mục: danh sách rỗng không phải "thành công".
        raise ValueError(f"không {kind} nào trong kết quả khớp danh mục")
    if written < known:
        _log.warning("ml_publish_partial", extra={"kind": kind, "written": written, "known": known})


async def write_failure_risk(session: AsyncSession, run_id: str, rows: list[dict[str, Any]]) -> int:
    """Ghi danh sách Nguy cơ hỏng của `run_id`; Xe không còn trong danh mục thì bỏ qua."""
    ids = await _vehicle_ids(session)
    await session.execute(delete(FailureRisk).where(FailureRisk.run_id == run_id))
    values = [
        {
            "run_id": run_id,
            "vehicle_id": ids[row["vehicle_code"]],
            "rank": i + 1,
            "risk": float(row["risk"]),
            "top_factors": list(row["top_factors"]),
            "features": {k: float(v) for k, v in row["features"].items()},
            "created_at": clock.now(),
        }
        for i, row in enumerate(r for r in rows if r["vehicle_code"] in ids)
    ]
    _check_matched("Xe", len(values), len(rows), len(ids))
    if values:
        await session.execute(insert(FailureRisk), values)
    return len(values)


class DemandForecast(Base):
    """D16: lượt thuê dự báo của một Bãi xe trong một khung 3 giờ, 7 ngày sau lịch sử."""

    __tablename__ = "demand_forecast"
    __table_args__ = (
        CheckConstraint("predicted_rentals >= 0", name="ck_demand_forecast_predicted"),
        CheckConstraint(
            "suggestion IN (" + ", ".join(f"'{v}'" for v in SUGGESTIONS) + ")",
            name="ck_demand_forecast_suggestion",
        ),
    )

    run_id: Mapped[str] = mapped_column(
        ForeignKey("model_run.run_id", ondelete="CASCADE"), primary_key=True
    )
    station_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("station.id", ondelete="CASCADE"), primary_key=True
    )
    slot_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True)
    predicted_rentals: Mapped[float] = mapped_column(Float, nullable=False)
    # Gợi ý lúc chạy, so với số Xe sẵn sàng ở bãi lúc đó. API tính lại theo số Xe hiện tại.
    suggestion: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


# Khoảng dự báo lượt thuê mỗi khung hứa 80% số khung thật nằm trong khoảng. Khoảng là phân vị của
# Poisson(lượt dự báo) ở một mức Poisson mà lần chạy hiệu chỉnh trên phần dư thật (conformal, xem
# `forecast.calibrate`); lần chạy cũ chưa hiệu chỉnh dùng đúng mức 0,8.
FORECAST_INTERVAL = 0.8
# Mức Poisson thấp nhất: từ mức này trở lên, khoảng luôn chứa lượt dự báo làm tròn như luật gợi ý
# dùng. Khó nhất là trung bình 0,5 (làm tròn thành 1): cần mức trên 2e^−0,5 − 1 ≈ 0,213.
MIN_INTERVAL_LEVEL = 0.25


def interval_level(params: dict[str, Any]) -> float:
    """Mức Poisson của khoảng dự báo mà lần chạy đã hiệu chỉnh (`params["interval_level"]`).

    Lần chạy trước khi có hiệu chỉnh không có mức này: dùng `FORECAST_INTERVAL` như lúc đó.
    """
    raw = params.get("interval_level")
    if isinstance(raw, int | float) and MIN_INTERVAL_LEVEL <= raw < 1:
        return float(raw)
    return FORECAST_INTERVAL


def poisson_interval(mean: float, level: float = FORECAST_INTERVAL) -> tuple[int, int]:
    """Phân vị (1 − level)/2 và (1 + level)/2 của Poisson(mean), cộng dồn xác suất.

    Giống `scipy.stats.poisson.ppf` nhưng không kéo scipy vào tiến trình API. Số lượt là số
    nguyên nên khoảng phủ ít nhất `level` nếu số lượt đúng là Poisson: ở mức 0,8, dự báo dưới
    0,105 lượt cho 0–0 vì P(0) đã quá 90%. Lượt dự báo không hữu hạn (NaN) là lỗi dữ liệu: báo
    lỗi thay vì lặp mãi.
    """
    if not 0 < level < 1:
        raise ValueError(f"level phải trong (0, 1), nhận {level}")
    if not math.isfinite(mean):
        raise ValueError(f"lượt dự báo không hữu hạn: {mean}")
    mu = max(mean, 0.0)
    if mu == 0:
        return 0, 0
    low_q, high_q = (1 - level) / 2, (1 + level) / 2
    # Bắt đầu cộng từ mu − 10√mu: phần đuôi bỏ đi nhỏ hơn 1e-20, và e^-mu không tràn về 0 khi
    # mu lớn. Với mu ≤ 100 điểm bắt đầu là 0, tức cộng đúng từ đầu.
    k = max(0, math.floor(mu - 10 * math.sqrt(mu)))
    p = math.exp(-mu + k * math.log(mu) - math.lgamma(k + 1))
    cdf = p
    low: int | None = None
    limit = math.ceil(mu + 20 * math.sqrt(mu) + 50)  # phần đuôi phải quá mức này nhỏ hơn 1e-20
    while k <= limit:
        if low is None and cdf >= low_q:
            low = k
        if cdf >= high_q:
            return (low if low is not None else k), k
        k += 1
        p *= mu / k
        cdf += p
    raise ArithmeticError(f"không cộng đủ xác suất {high_q} cho Poisson({mu})")


def suggest(predicted: float, available: int) -> Suggestion:
    """FR-43: lượt dự báo lớn hơn số Xe đang đỗ thì thêm xe; số Xe từ gấp đôi lượt dự báo trở lên
    thì bớt xe (bãi không có Xe nào thì không bao giờ "bớt"); còn lại giữ.

    So bằng số lượt làm tròn: dự báo 0,01 lượt ở bãi trống không phải lý do thêm Xe.
    """
    rentals = math.floor(predicted + 0.5)
    if rentals > available:
        return "add"
    if available > 0 and available >= 2 * rentals:
        return "remove"
    return "keep"


async def available_by_station(session: AsyncSession) -> dict[uuid.UUID, int]:
    """Số Xe sẵn sàng đang đỗ ở mỗi Bãi xe (Xe thuê được ngay)."""
    stmt = (
        select(Vehicle.station_id, func.count())
        .where(Vehicle.station_id.is_not(None), Vehicle.status == VehicleStatus.AVAILABLE.value)
        .group_by(Vehicle.station_id)
    )
    return {sid: n for sid, n in await session.execute(stmt)}


async def _station_ids(session: AsyncSession) -> dict[str, uuid.UUID]:
    rows = list(await session.execute(select(Station.name, Station.id)))
    names = [name for name, _ in rows]
    dupes = sorted({n for n in names if names.count(n) > 1})
    if dupes:
        # Lịch sử học máy gọi Bãi xe theo tên (tên chỉ duy nhất trong một Cơ sở): bãi trùng tên ở
        # hai Cơ sở thì bỏ qua thay vì ghi nhầm bãi; các bãi khác vẫn có dự báo.
        _log.warning("ml_station_name_ambiguous", extra={"names": dupes})
    return {name: sid for name, sid in rows if name not in dupes}


async def write_demand_forecast(
    session: AsyncSession, run_id: str, rows: list[dict[str, Any]]
) -> int:
    """Ghi dự báo của `run_id`; Bãi xe không còn trong danh mục thì bỏ qua."""
    ids = await _station_ids(session)
    available = await available_by_station(session)
    await session.execute(delete(DemandForecast).where(DemandForecast.run_id == run_id))
    values = []
    for row in rows:
        sid = ids.get(row["station"])
        if sid is None:
            continue
        predicted = max(0.0, float(row["predicted"]))
        values.append(
            {
                "run_id": run_id,
                "station_id": sid,
                "slot_start": row["slot_start"],
                "predicted_rentals": predicted,
                "suggestion": suggest(predicted, available.get(sid, 0)),
                "created_at": clock.now(),
            }
        )
    _check_matched("Bãi xe", len(values), len(rows), len(ids))
    if values:
        await session.execute(insert(DemandForecast), values)
    return len(values)


class BehaviorCluster(Base):
    """D17: một Nhóm hành vi của một lần chạy: tâm cụm (đơn vị gốc), tên gợi ý, tên Quản trị viên
    đặt."""

    __tablename__ = "behavior_cluster"
    __table_args__ = (
        UniqueConstraint("run_id", "cluster_no", name="uq_behavior_cluster_run_no"),
        CheckConstraint("size >= 0", name="ck_behavior_cluster_size"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    run_id: Mapped[str] = mapped_column(
        ForeignKey("model_run.run_id", ondelete="CASCADE"), nullable=False
    )
    cluster_no: Mapped[int] = mapped_column(Integer, nullable=False)
    suggested_name: Mapped[str] = mapped_column(Text, nullable=False)
    # Tên Quản trị viên đặt (PATCH); null thì màn hình dùng tên gợi ý.
    name: Mapped[str | None] = mapped_column(Text)
    size: Mapped[int] = mapped_column(Integer, nullable=False)
    centroid: Mapped[dict[str, float]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


class ClusterMember(Base):
    """D17: Người thuê thuộc nhóm nào. `renter_id` hiện là `hist_renter.id` (lịch sử giả lập);
    khi nối Chuyến thật sẽ là `user_account.id`, nên không đặt khóa ngoại. API không bao giờ trả
    cột này (chỉ số tổng hợp)."""

    __tablename__ = "cluster_member"
    __table_args__ = (Index("ix_cluster_member_renter", "renter_id"),)

    cluster_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("behavior_cluster.id", ondelete="CASCADE"), primary_key=True
    )
    renter_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)


async def write_behavior_clusters(
    session: AsyncSession, run_id: str, clusters: list[dict[str, Any]]
) -> int:
    """Ghi các nhóm của `run_id` cùng thành viên.

    Tên Quản trị viên đã đặt được mang sang lần chạy mới cho nhóm có cùng tên gợi ý ở lần chạy
    trước gần nhất, để đổi tên một lần không mất sau job hằng tuần (tên gợi ý là duy nhất trong
    một lần chạy, xem `cluster.fit`).
    """
    # Lần chạy đang hiển thị (có thể chính `run_id` này nếu đang chạy lại cùng chu kỳ).
    previous = await latest_published(session, "cluster", BehaviorCluster)
    carried: dict[str, str] = {}
    if previous is not None:
        # Khóa dòng của lần chạy đang hiển thị: PATCH đổi tên đang dở thì đợi nó xong rồi mới đọc.
        stmt = (
            select(BehaviorCluster.suggested_name, BehaviorCluster.name)
            .where(BehaviorCluster.run_id == previous.run_id, BehaviorCluster.name.is_not(None))
            .with_for_update()
        )
        carried = {s: n for s, n in await session.execute(stmt)}
    await session.execute(delete(BehaviorCluster).where(BehaviorCluster.run_id == run_id))
    for c in clusters:
        cid = uuid.uuid4()
        await session.execute(
            insert(BehaviorCluster).values(
                id=cid,
                run_id=run_id,
                cluster_no=int(c["cluster_no"]),
                suggested_name=str(c["suggested_name"]),
                name=carried.get(str(c["suggested_name"])),
                size=int(c["size"]),
                centroid={k: float(v) for k, v in c["centroid"].items()},
                created_at=clock.now(),
            )
        )
        members = [{"cluster_id": cid, "renter_id": uuid.UUID(r)} for r in c["members"]]
        if members:
            await session.execute(insert(ClusterMember), members)
    # Thành viên chỉ giữ cho lần chạy này và lần đang hiển thị trước đó (không ai đọc bản cũ hơn).
    keep = [run_id] + ([previous.run_id] if previous is not None else [])
    await session.execute(
        delete(ClusterMember).where(
            ClusterMember.cluster_id.in_(
                select(BehaviorCluster.id).where(BehaviorCluster.run_id.not_in(keep))
            )
        )
    )
    return len(clusters)


Publisher = Callable[[AsyncSession, str, Any], Awaitable[int]]

# Mô hình → hàm ghi bảng kết quả từ `outputs` của lần chạy (runner gọi khi thành công).
PUBLISHERS: dict[str, Publisher] = {
    "risk": write_failure_risk,
    "forecast": write_demand_forecast,
    "cluster": write_behavior_clusters,
}
