"""Số tổng hợp theo Nhóm hành vi cho tab Nhóm hành vi (story 12.5, FR-51, EXPERIENCE.md K12).

Nhóm lấy từ lần phân cụm mới nhất (story 11.7). Số đếm trên Chuyến lịch sử của cửa sổ mà lần chạy
đã học (30 ngày tới `data_end`), lọc thêm theo loại Người thuê và Loại xe:
- Người thuê của nhóm: số thành viên có ít nhất một Chuyến khớp bộ lọc.
- Chuyến, doanh thu (tổng Cước), Chuyến mỗi tuần mỗi người, quãng đường trung bình, tỉ lệ Chuyến
  liên cơ sở (Bãi đầu và Bãi cuối khác Cơ sở).
- Nhóm dưới 5 người (theo cỡ nhóm lúc phân cụm) gộp vào "Khác", không lộ nhóm quá nhỏ.
- Nhóm nổi bật: tỉ trọng Chuyến từ gấp đôi tỉ trọng người trở lên.
Chỉ trả số tổng hợp, không có mã hay tên Người thuê. `reports` chỉ đọc (AD-2).
"""

from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import RenterKind, VehicleType
from app.ml.history_models import HistRenter, HistTrip
from app.ml.results import BehaviorCluster, ClusterMember, latest_published

MIN_GROUP = 5
WINDOW = timedelta(days=30)
STANDOUT = 2.0


@dataclass(frozen=True, slots=True)
class GroupStats:
    cluster_id: str | None  # None với nhóm "Khác"
    name: str | None  # None với nhóm "Khác" (màn hình tự ghi chữ)
    renamed: bool
    size: int  # cỡ nhóm lúc phân cụm
    renters: int
    trips: int
    revenue: int
    renter_share: float
    trip_share: float
    revenue_share: float
    trips_per_week: float
    avg_distance_km: float
    inter_campus_share: float
    standout: bool


@dataclass(frozen=True, slots=True)
class Behavior:
    run_id: str | None
    data_start: datetime | None
    data_end: datetime | None
    renters: int
    trips: int
    revenue: int
    groups: list[GroupStats]
    # Người có Chuyến trong cửa sổ nhưng chưa đủ 3 Chuyến nên không được phân cụm.
    unassigned_renters: int = 0
    unassigned_trips: int = 0


def _share(part: int, whole: int) -> float:
    return round(part / whole, 4) if whole else 0.0


async def behavior(
    session: AsyncSession, renter_kind: RenterKind | None, vehicle_type: VehicleType | None
) -> Behavior:
    run = await latest_published(session, "cluster", BehaviorCluster)
    raw_end = run.params.get("data_end") if run else None
    if run is None or not isinstance(raw_end, str):
        return Behavior(None, None, None, 0, 0, 0, [])
    end = datetime.fromisoformat(raw_end)
    start = end - WINDOW

    clusters = list(
        (
            await session.execute(
                select(BehaviorCluster).where(BehaviorCluster.run_id == run.run_id)
            )
        ).scalars()
    )
    inter = case((HistTrip.start_campus != HistTrip.end_campus, 1), else_=0)
    stmt = (
        select(
            ClusterMember.cluster_id,
            func.count(func.distinct(HistTrip.renter_id)),
            func.count(HistTrip.id),
            func.coalesce(func.sum(HistTrip.fare), 0),
            func.coalesce(func.sum(HistTrip.distance_m), 0),
            func.coalesce(func.sum(inter), 0),
        )
        .join(HistTrip, HistTrip.renter_id == ClusterMember.renter_id)
        .join(HistRenter, HistRenter.id == HistTrip.renter_id)
        .where(
            ClusterMember.cluster_id.in_([c.id for c in clusters]),
            HistTrip.started_at >= start,
            HistTrip.started_at < end,
        )
        .group_by(ClusterMember.cluster_id)
    )
    if renter_kind is not None:
        stmt = stmt.where(HistRenter.renter_kind == renter_kind.value)
    if vehicle_type is not None:
        stmt = stmt.where(HistTrip.vehicle_type == vehicle_type.value)
    rest = (
        select(func.count(func.distinct(HistTrip.renter_id)), func.count(HistTrip.id))
        .join(HistRenter, HistRenter.id == HistTrip.renter_id)
        .where(
            HistTrip.started_at >= start,
            HistTrip.started_at < end,
            HistTrip.renter_id.not_in(
                select(ClusterMember.renter_id).where(
                    ClusterMember.cluster_id.in_([c.id for c in clusters])
                )
            ),
        )
    )
    if renter_kind is not None:
        rest = rest.where(HistRenter.renter_kind == renter_kind.value)
    if vehicle_type is not None:
        rest = rest.where(HistTrip.vehicle_type == vehicle_type.value)
    left_renters, left_trips = (await session.execute(rest)).one()
    rows = {cid: tuple(int(v) for v in vals) for cid, *vals in (await session.execute(stmt)).all()}

    # Gộp nhóm nhỏ vào "Khác"; giữ thứ tự nhóm theo cỡ giảm dần như GET /behavior-clusters.
    big = sorted(
        (c for c in clusters if c.size >= MIN_GROUP), key=lambda c: (-c.size, c.cluster_no)
    )
    small = [c for c in clusters if c.size < MIN_GROUP]
    buckets: list[tuple[BehaviorCluster | None, list[BehaviorCluster]]] = [(c, [c]) for c in big]
    if small:
        buckets.append((None, small))

    sums = []
    for head, members in buckets:
        r = [rows.get(m.id, (0, 0, 0, 0, 0)) for m in members]
        sums.append((head, sum(m.size for m in members), *[sum(x[i] for x in r) for i in range(5)]))
    total_r = sum(s[2] for s in sums)
    total_t = sum(s[3] for s in sums)
    total_v = sum(s[4] for s in sums)
    weeks = WINDOW.days / 7
    groups = []
    for head, size, renters, trips, revenue, meters, inter_n in sums:
        rs, ts = _share(renters, total_r), _share(trips, total_t)
        groups.append(
            GroupStats(
                cluster_id=str(head.id) if head else None,
                name=(head.name or head.suggested_name) if head else None,
                renamed=bool(head and head.name),
                size=size,
                renters=renters,
                trips=trips,
                revenue=revenue,
                renter_share=rs,
                trip_share=ts,
                revenue_share=_share(revenue, total_v),
                trips_per_week=round(trips / renters / weeks, 2) if renters else 0.0,
                avg_distance_km=round(meters / trips / 1000, 2) if trips else 0.0,
                inter_campus_share=_share(inter_n, trips),
                standout=rs > 0 and ts >= STANDOUT * rs,
            )
        )
    return Behavior(
        run.run_id,
        start,
        end,
        total_r,
        total_t,
        total_v,
        groups,
        unassigned_renters=int(left_renters),
        unassigned_trips=int(left_trips),
    )
