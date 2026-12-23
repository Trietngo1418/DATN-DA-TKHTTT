"""Bảng `model_run` (AD-22): mỗi lần huấn luyện, chấm hay đánh giá là một dòng.

Ghi mô hình, loại lần chạy, nguồn kích hoạt, tham số, seed, chỉ số và đường dẫn tệp mô hình,
để số trên màn hình và số trong báo cáo lấy từ cùng một lần chạy. `run_id` là khóa: job theo lịch
dùng `run_id` cố định cho mỗi chu kỳ (ví dụ `ml.risk.run:2026-12-14`), nên chạy lại cùng chu kỳ
chỉ cập nhật đúng dòng cũ (AD-23).
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal

from sqlalchemy import CheckConstraint, DateTime, Index, Integer, Text, select, text
from sqlalchemy.dialects.postgresql import JSONB, insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.core import clock
from app.core.db import Base

RunKind = Literal["train", "score", "eval"]
RunStatus = Literal["running", "succeeded", "failed"]
RunTrigger = Literal["schedule", "manual", "cli"]

KINDS: tuple[RunKind, ...] = ("train", "score", "eval")
STATUSES: tuple[RunStatus, ...] = ("running", "succeeded", "failed")
TRIGGERS: tuple[RunTrigger, ...] = ("schedule", "manual", "cli")


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN (" + ", ".join(f"'{v}'" for v in values) + ")"


class ModelRun(Base):
    __tablename__ = "model_run"
    __table_args__ = (
        CheckConstraint(_in("kind", KINDS), name="ck_model_run_kind"),
        CheckConstraint(_in("status", STATUSES), name="ck_model_run_status"),
        CheckConstraint(_in("trigger", TRIGGERS), name="ck_model_run_trigger"),
        Index("ix_model_run_model_started", "model", "started_at"),
    )

    run_id: Mapped[str] = mapped_column(Text, primary_key=True)
    # Tên mô hình: range, anomaly, risk, forecast, cluster, riding; đánh giá AI:
    # llm.damage, llm.return...
    model: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    trigger: Mapped[str] = mapped_column(Text, nullable=False)
    params: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    seed: Mapped[int | None] = mapped_column(Integer)
    metrics: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    # Đường dẫn tương đối trong thư mục mô hình: <mô hình>/<run_id>.joblib.
    artifact: Mapped[str | None] = mapped_column(Text)
    error: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


@dataclass
class RunRecord:
    run_id: str
    model: str
    kind: RunKind
    trigger: RunTrigger
    status: RunStatus = "running"
    params: dict[str, Any] = field(default_factory=dict)
    seed: int | None = None
    metrics: dict[str, Any] = field(default_factory=dict)
    artifact: str | None = None
    error: str | None = None
    started_at: datetime | None = None
    finished_at: datetime | None = None


async def upsert_run(session: AsyncSession, record: RunRecord) -> None:
    """Thêm hoặc ghi đè dòng theo `run_id` (job chạy lại cùng chu kỳ không sinh dòng đôi)."""
    values = {
        "run_id": record.run_id,
        "model": record.model,
        "kind": record.kind,
        "status": record.status,
        "trigger": record.trigger,
        "params": record.params,
        "seed": record.seed,
        "metrics": record.metrics,
        "artifact": record.artifact,
        "error": record.error,
        "started_at": record.started_at or clock.now(),
        "finished_at": record.finished_at,
    }
    stmt = insert(ModelRun).values(**values)
    update = {k: stmt.excluded[k] for k in values if k != "run_id"}
    await session.execute(stmt.on_conflict_do_update(index_elements=["run_id"], set_=update))


async def get_run(session: AsyncSession, run_id: str) -> ModelRun | None:
    return await session.get(ModelRun, run_id)


async def latest_run(
    session: AsyncSession, model: str, status: RunStatus = "succeeded"
) -> ModelRun | None:
    """Lần chạy mới nhất của một mô hình: màn hình chỉ đọc kết quả của lần này (AD-22)."""
    stmt = (
        select(ModelRun)
        .where(ModelRun.model == model, ModelRun.status == status)
        .order_by(ModelRun.started_at.desc(), ModelRun.created_at.desc())
        .limit(1)
    )
    return (await session.execute(stmt)).scalar_one_or_none()
