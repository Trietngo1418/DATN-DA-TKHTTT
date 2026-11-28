"""Đồng hồ của ứng dụng. Mọi chỗ cần "bây giờ" gọi `now()`, không gọi `datetime.now()`.

Kiểm thử và seed thay đồng hồ bằng `FakeClock` qua `set_clock`, nên không phải `sleep` thật.
"""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta


def _system_now() -> datetime:
    return datetime.now(UTC)


_now: Callable[[], datetime] = _system_now


def now() -> datetime:
    """Giờ UTC có múi giờ."""
    value = _now()
    if value.tzinfo is None:
        raise ValueError("Đồng hồ trả datetime không có múi giờ.")
    return value.astimezone(UTC)


def set_clock(fn: Callable[[], datetime]) -> None:
    global _now
    _now = fn


def reset_clock() -> None:
    set_clock(_system_now)


class FakeClock:
    """Đồng hồ đứng yên, chỉ chạy khi gọi `advance`."""

    def __init__(self, start: datetime) -> None:
        if start.tzinfo is None:
            raise ValueError("FakeClock cần datetime có múi giờ.")
        self._at = start.astimezone(UTC)

    def __call__(self) -> datetime:
        return self._at

    def advance(self, delta: timedelta) -> datetime:
        self._at += delta
        return self._at

    def set(self, at: datetime) -> None:
        if at.tzinfo is None:
            raise ValueError("FakeClock cần datetime có múi giờ.")
        self._at = at.astimezone(UTC)
