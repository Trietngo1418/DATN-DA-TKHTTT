"""Khung dữ liệu cho học máy: mọi mô hình đọc lịch sử qua `HistoryFrames`, không đọc bảng trực tiếp.

Nguồn hiện tại là các bảng `hist_*` do `seed-history` nạp (story 11.1). **Chỗ nối khi gộp:** khi
bảng Chuyến (`trip`, Epic 4), Sự kiện lái (`driving_event`, story 10.4), Báo hỏng
(`damage_report`, Epic 7), bảo trì (`maintenance_period`) và Người thuê (`user_account`) có thật,
`load_frames` thêm truy vấn các bảng đó rồi nối (concat) vào cùng khung, giữ nguyên tên cột dưới
đây. Mô hình, đặc trưng và script đánh giá không phải sửa.

Khóa Xe là `vehicle_code` (mã in trên xe), khóa Bãi xe là tên bãi, khóa Người thuê là `renter_id`;
thời điểm là `datetime` có múi giờ (UTC khi đọc từ CSDL).
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import TYPE_CHECKING
from zoneinfo import ZoneInfo

import pandas as pd
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

if TYPE_CHECKING:
    from app.seed.history import History

TZ = ZoneInfo("Asia/Ho_Chi_Minh")

TRIP_COLUMNS = [
    "id",
    "renter_id",
    "vehicle_code",
    "vehicle_type",
    "renter_kind",
    "start_station",
    "end_station",
    "start_campus",
    "end_campus",
    "started_at",
    "ended_at",
    "distance_m",
    "fare",
    "battery_start",
    "battery_end",
    "max_tilt_deg",
    "route_ratio",
    "driving_score",
    "anomaly",
    "scenario",
]


LOST_COLUMNS = ["at", "renter_id", "persona", "start_station", "end_station"]


def _no_lost() -> pd.DataFrame:
    return pd.DataFrame({c: pd.Series(dtype="object") for c in LOST_COLUMNS}).astype(
        {"at": "datetime64[ns, UTC]"}
    )


@dataclass
class HistoryFrames:
    start: datetime
    end: datetime
    trips: pd.DataFrame
    events: pd.DataFrame  # vehicle_code, trip_id (rỗng = khi đỗ), kind, ts
    damages: pd.DataFrame  # vehicle_code, trip_id, reported_at, category, severity
    maintenance: pd.DataFrame  # vehicle_code, started_at, ended_at
    vehicles: pd.DataFrame  # vehicle_code, vehicle_type, home_station, added_at
    renters: pd.DataFrame  # renter_id, code, renter_kind, persona, home_campus
    # Lúc chạy job (runner đặt). Dự báo bắt đầu từ ngày này nếu lịch sử đã cũ hơn.
    as_of: datetime | None = None
    # Lượt thuê bị mất vì hết xe (C1). Chỉ trình sinh trong bộ nhớ biết; đọc từ CSDL thì rỗng
    # (hệ thống thật chưa ghi "mở bản đồ mà không có xe").
    lost: pd.DataFrame = field(default_factory=_no_lost)

    def until(self, at: datetime) -> "HistoryFrames":
        """Chỉ phần đã xảy ra trước `at` (đặc trưng tại một thời điểm, không nhìn trước)."""
        return HistoryFrames(
            start=self.start,
            end=at,
            trips=self.trips[self.trips.ended_at <= at],
            events=self.events[self.events.ts <= at],
            damages=self.damages[self.damages.reported_at <= at],
            maintenance=self.maintenance[self.maintenance.started_at <= at],
            vehicles=self.vehicles,
            renters=self.renters,
            lost=self.lost[self.lost["at"] <= at],
        )


def _frame(rows: list[dict], columns: list[str], times: list[str]) -> pd.DataFrame:
    df = pd.DataFrame(rows, columns=columns)
    for col in times:
        df[col] = pd.to_datetime(df[col], utc=True)
    return df


def _text_or_none(value: object) -> str | None:
    return None if value is None or value != value else str(value)  # value != value: NaN


def frames_from_history(history: "History") -> HistoryFrames:
    """Khung từ kết quả sinh trong bộ nhớ (script đánh giá chạy không cần CSDL)."""
    from app.seed.catalog import vehicle_codes

    trips = _frame(history.trips, TRIP_COLUMNS, ["started_at", "ended_at"])
    trips["renter_id"] = trips["renter_id"].astype(str)
    trips["id"] = trips["id"].astype(str)
    events = _frame(history.events, ["vehicle_code", "trip_id", "kind", "ts"], ["ts"])
    events["trip_id"] = events["trip_id"].map(_text_or_none)
    damages = _frame(
        history.damages,
        ["vehicle_code", "trip_id", "reported_at", "category", "severity"],
        ["reported_at"],
    )
    damages["trip_id"] = damages["trip_id"].map(_text_or_none)
    maintenance = _frame(
        history.maintenance, ["vehicle_code", "started_at", "ended_at"], ["started_at", "ended_at"]
    )
    vehicles = pd.DataFrame(
        [
            {
                "vehicle_code": code,
                "vehicle_type": vt.value,
                "home_station": spec.name,
                "added_at": history.vehicles_added[code],
            }
            for spec, rows in vehicle_codes()
            for code, vt in rows
        ]
    )
    vehicles["added_at"] = pd.to_datetime(vehicles["added_at"], utc=True)
    renters = pd.DataFrame(history.renters).rename(columns={"id": "renter_id"})
    renters["renter_id"] = renters["renter_id"].astype(str)
    lost = _frame(history.lost, LOST_COLUMNS, ["at"])
    lost["renter_id"] = lost["renter_id"].astype(str)
    return HistoryFrames(
        history.start,
        history.end,
        trips,
        events,
        damages,
        maintenance,
        vehicles,
        renters,
        lost=lost,
    )


_TRIPS_SQL = """
SELECT t.id::text AS id, t.renter_id::text AS renter_id, v.code AS vehicle_code, t.vehicle_type,
       r.renter_kind, s1.name AS start_station, s2.name AS end_station, t.start_campus,
       t.end_campus, t.started_at, t.ended_at, t.distance_m, t.fare, t.battery_start,
       t.battery_end, t.max_tilt_deg, t.route_ratio, t.driving_score, t.anomaly, t.scenario
FROM hist_trip t
JOIN vehicle v ON v.id = t.vehicle_id
JOIN hist_renter r ON r.id = t.renter_id
JOIN station s1 ON s1.id = t.start_station_id
JOIN station s2 ON s2.id = t.end_station_id
ORDER BY t.started_at, t.id
"""
_EVENTS_SQL = """
SELECT v.code AS vehicle_code, e.trip_id::text AS trip_id, e.kind, e.ts
FROM hist_driving_event e JOIN vehicle v ON v.id = e.vehicle_id ORDER BY e.ts, e.id
"""
_DAMAGES_SQL = """
SELECT v.code AS vehicle_code, d.trip_id::text AS trip_id, d.reported_at, d.category, d.severity
FROM hist_damage_report d JOIN vehicle v ON v.id = d.vehicle_id ORDER BY d.reported_at, d.id
"""
_MAINTENANCE_SQL = """
SELECT v.code AS vehicle_code, m.started_at, m.ended_at
FROM hist_maintenance m JOIN vehicle v ON v.id = m.vehicle_id ORDER BY m.started_at, m.id
"""
_VEHICLES_SQL = """
SELECT v.code AS vehicle_code, v.vehicle_type, s.name AS home_station,
       COALESCE(h.added_at, v.added_at) AS added_at
FROM vehicle v LEFT JOIN station s ON s.id = v.station_id
LEFT JOIN hist_vehicle h ON h.vehicle_id = v.id ORDER BY v.code
"""
_RENTERS_SQL = """
SELECT id::text AS renter_id, code, renter_kind, persona, home_campus FROM hist_renter ORDER BY code
"""


async def _read(session: AsyncSession, sql: str, times: list[str]) -> pd.DataFrame:
    result = await session.execute(text(sql))
    df = pd.DataFrame(result.mappings().all(), columns=list(result.keys()))
    for col in times:
        df[col] = pd.to_datetime(df[col], utc=True)
    return df


async def load_frames(session: AsyncSession) -> HistoryFrames:
    """Đọc lịch sử từ CSDL (chỉ đọc). Rỗng nếu chưa chạy `seed-history`."""
    trips = await _read(session, _TRIPS_SQL, ["started_at", "ended_at"])
    events = await _read(session, _EVENTS_SQL, ["ts"])
    damages = await _read(session, _DAMAGES_SQL, ["reported_at"])
    maintenance = await _read(session, _MAINTENANCE_SQL, ["started_at", "ended_at"])
    vehicles = await _read(session, _VEHICLES_SQL, ["added_at"])
    renters = await _read(session, _RENTERS_SQL, [])
    if trips.empty:
        start = end = pd.Timestamp.now(tz="UTC").to_pydatetime()
    else:
        # Lịch sử kết thúc lúc 0 giờ (giờ Việt Nam) của ngày chạy seed-history.
        start = trips.started_at.min().tz_convert(TZ).floor("D").to_pydatetime()
        end = trips.ended_at.max().tz_convert(TZ).ceil("D").to_pydatetime()
    return HistoryFrames(start, end, trips, events, damages, maintenance, vehicles, renters)
