"""Hoàn tác một bước vừa bấm bên quản trị: trong 2 phút, đúng người, đúng mốc của bước đó."""

from datetime import datetime, timedelta

from app.core import clock
from app.core.errors import AppError

UNDO_WINDOW = timedelta(minutes=2)


def gone() -> AppError:
    return AppError("UNDO_EXPIRED", "nothing left to undo", status_code=409)


def check_window(since: datetime) -> None:
    if clock.now() - since > UNDO_WINDOW:
        raise gone()
