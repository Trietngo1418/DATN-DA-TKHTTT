"""Bảng kết quả học máy mà màn hình đọc (AD-22): D15 Nguy cơ hỏng (`failure_risk`), D16 dự báo
lượt thuê (`demand_forecast`).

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


Publisher = Callable[[AsyncSession, str, Any], Awaitable[int]]

# Mô hình → hàm ghi bảng kết quả từ `outputs` của lần chạy (runner gọi khi thành công).
PUBLISHERS: dict[str, Publisher] = {
    "risk": write_failure_risk,
    "forecast": write_demand_forecast,
}
