from collections.abc import Iterator
from datetime import UTC, datetime

import pytest

from app.core import clock


@pytest.fixture
def fake_clock() -> Iterator[clock.FakeClock]:
    """Đồng hồ giả đứng ở 2026-01-01T00:00Z; tự trả về đồng hồ thật sau test."""
    fc = clock.FakeClock(datetime(2026, 1, 1, tzinfo=UTC))
    clock.set_clock(fc)
    yield fc
    clock.reset_clock()
