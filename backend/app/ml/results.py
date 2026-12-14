"""Bảng kết quả học máy mà màn hình đọc (AD-22): D15 Nguy cơ hỏng (`failure_risk`).

Mỗi dòng gắn với một `model_run`. Bảng được ghi trong cùng giao dịch với lúc lần chạy chuyển sang
`succeeded`, nên màn hình đọc lần chạy thành công mới nhất không bao giờ thấy danh sách dở dang.
Chạy lại cùng `run_id` thì xóa dòng cũ của `run_id` đó rồi ghi lại (idempotent, AD-23).
"""

import logging
import uuid
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    delete,
    exists,
    insert,
    select,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.core import clock
from app.core.db import Base
from app.ml.runs import ModelRun
from app.modules.fleet.models import Vehicle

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
    """Lần chạy thành công mới nhất đã ghi bảng kết quả `table` (AD-22).

    Bỏ qua dòng `eval` của script đánh giá và lần chạy thành công trước khi có bảng kết quả, để màn
    hình không bao giờ trống chỉ vì vừa chạy đánh giá.
    """
    stmt = (
        select(ModelRun)
        .where(
            ModelRun.model == model,
            ModelRun.status == "succeeded",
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


Publisher = Callable[[AsyncSession, str, Any], Awaitable[int]]

# Mô hình → hàm ghi bảng kết quả từ `outputs` của lần chạy (runner gọi khi thành công).
PUBLISHERS: dict[str, Publisher] = {"risk": write_failure_risk}
