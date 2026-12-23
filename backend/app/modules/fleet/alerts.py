"""Cảnh báo (D14, AD-10, story 5.5): một nơi tạo, khóa gộp, quy trình mới → đang xử lý → đã xử lý.

- `open_alert` là nơi duy nhất thêm dòng `alert`, cho luật ngưỡng ở đây và cho học máy (`ml` gọi
  với `source=ml`). Khóa gộp `<xe>:<loại>`: còn Cảnh báo cùng khóa chưa xử lý thì chỉ cập nhật
  `last_seen_at`.
- Luật ngưỡng (FR-27, FR-30) chia hai nơi kiểm, mỗi nơi một nhóm khóa nên không tranh khóa nhau:
  - `check_on_ingest`, gọi trong giao dịch nhận bản tin: di chuyển khi không có Chuyến, ra khỏi
    Vùng hoạt động của Loại xe;
  - `scan`, job `alerts.scan` mỗi phút: pin yếu, mất kết nối. Sau đó `run_scan` chạy các bước
    mô-đun khác đăng ký (`trips` tìm Chuyến quá lâu chưa trả, học máy chấm Isolation Forest), mỗi
    bước một giao dịch, lỗi bước nào chỉ ghi log bước đó.
- Điều kiện hết thì ghi `cleared_at`. Loại mà hết điều kiện là hết chuyện (`SELF_CLOSING`: pin đã
  sạc, có kết nối lại, đã về vùng, Chuyến đã trả) thì tự đóng, dù đã có người nhận hay chưa; loại
  còn phải ra xem xe (chạy khi không có Chuyến, xe đổ, học máy) vẫn chờ nhân viên đóng.
- Luật ngưỡng chỉ mở Cảnh báo mới cho
  khóa đã xử lý khi điều kiện đã hết ít nhất một lần: nhân viên đóng việc rồi thì cùng một sự cố
  không hiện lại mỗi phút.
- Xe đang bảo trì không sinh Cảnh báo ngưỡng: Xe đã nằm trong tay nhân viên. Cảnh báo có sẵn thì
  vẫn hết điều kiện như thường (sạc pin trong lúc sửa).
- Loại tự đóng mà tái diễn trong `FLAP` thì mở lại chính dòng đó: Xe đứng ở rìa vùng, GPS lúc trong
  lúc ngoài, không sinh thêm việc mới và không mất người đã nhận.
"""

import logging
import uuid
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Protocol

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.core.config import get_settings
from app.core.enums import AlertKind, AlertSeverity, AlertSource, AlertStatus, VehicleType
from app.core.errors import AppError
from app.core.sse_events import AlertEvent
from app.modules.catalog import service as catalog
from app.modules.fleet import events, status
from app.modules.fleet.models import Alert, MaintenancePeriod, Vehicle

log = logging.getLogger(__name__)

SELF_CLOSING = frozenset(
    k.value
    for k in (
        AlertKind.LOW_BATTERY,
        AlertKind.OFFLINE,
        AlertKind.OUT_OF_ZONE,
        AlertKind.LONG_TRIP,
    )
)

_RANK = {AlertSeverity.LOW: 0, AlertSeverity.MEDIUM: 1, AlertSeverity.HIGH: 2}

ScanStep = Callable[[AsyncSession], Awaitable[object]]
_scan_steps: list[ScanStep] = []


FLAP = timedelta(minutes=5)


def closes_itself(kind: str) -> bool:
    return kind in SELF_CLOSING


def register_scan_step(fn: ScanStep) -> None:
    """Thêm một bước vào job `alerts.scan` (AD-10: học máy chấm rồi gọi `open_alert`)."""
    if fn not in _scan_steps:
        _scan_steps.append(fn)


def dedupe_key(vehicle_id: uuid.UUID, kind: AlertKind | str) -> str:
    return f"{vehicle_id}:{AlertKind(kind).value}"


async def _code(session: AsyncSession, vehicle_id: uuid.UUID) -> str:
    return (
        await session.execute(select(Vehicle.code).where(Vehicle.id == vehicle_id))
    ).scalar_one()


class _AlertRow(Protocol):
    id: uuid.UUID
    vehicle_id: uuid.UUID
    kind: str
    source: str
    severity: str
    status: str
    assignee_id: uuid.UUID | None


def _emit(
    session: AsyncSession, name: str, a: _AlertRow, code: str, at: datetime, *, cleared: bool
) -> None:
    events.emit(
        session,
        events.Event(
            name,
            AlertEvent(
                id=a.id,
                at=at,
                vehicle_id=a.vehicle_id,
                code=code,
                kind=AlertKind(a.kind),
                source=AlertSource(a.source),
                severity=AlertSeverity(a.severity),
                status=AlertStatus(a.status),
                assignee_id=a.assignee_id,
                cleared=cleared,
            ),
            staff=True,
        ),
    )


# --- Mở, gộp, hết điều kiện ------------------------------------------------------------------


async def _open(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    kind: AlertKind,
    source: AlertSource,
    severity: AlertSeverity,
    detail: dict[str, Any] | None,
    *,
    force: bool = False,
) -> tuple[Alert | None, bool]:
    key = dedupe_key(vehicle_id, kind)
    now = clock.now()
    # Khóa theo khóa gộp tới hết giao dịch: bản tin, job quét và học máy không cùng chèn một khóa.
    await session.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(key, 0))))
    # Cảnh báo chưa xử lý (nếu có) luôn là dòng mới nhất của khóa.
    latest = (
        await session.execute(
            select(Alert)
            .where(Alert.dedupe_key == key)
            .order_by(Alert.opened_at.desc())
            .limit(1)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if latest is not None and latest.status != AlertStatus.RESOLVED.value:
        changed = False
        latest.last_seen_at = now
        if _RANK[severity] > _RANK[AlertSeverity(latest.severity)]:
            latest.severity = severity.value
            changed = True
        if latest.cleared_at is not None:
            latest.cleared_at = None
            changed = True
        if detail is not None:
            latest.detail = detail
        await session.flush()
        if changed:
            code = await _code(session, vehicle_id)
            _emit(session, "fleet.alert_changed", latest, code, now, cleared=False)
        return latest, False
    if (
        latest is not None
        and closes_itself(latest.kind)
        and latest.resolved_at is not None
        and latest.resolved_at == latest.cleared_at
        and now - latest.resolved_at < FLAP
    ):
        taken = latest.assignee_id is not None
        latest.status = (AlertStatus.IN_PROGRESS if taken else AlertStatus.NEW).value
        latest.resolved_at = None
        latest.cleared_at = None
        latest.last_seen_at = now
        if detail is not None:
            latest.detail = detail
        await session.flush()
        code = await _code(session, vehicle_id)
        _emit(session, "fleet.alert_changed", latest, code, now, cleared=False)
        return latest, False
    if (
        not force
        and latest is not None
        and source == AlertSource.THRESHOLD
        and latest.cleared_at is None
    ):
        # Cùng một sự cố nhân viên đã đóng: chờ điều kiện hết một lần rồi mới mở lại.
        return None, False
    a = Alert(
        vehicle_id=vehicle_id,
        kind=kind.value,
        source=source.value,
        severity=severity.value,
        dedupe_key=key,
        status=AlertStatus.NEW.value,
        detail=detail or {},
        opened_at=now,
        last_seen_at=now,
    )
    session.add(a)
    await session.flush()
    _emit(session, "fleet.alert_opened", a, await _code(session, vehicle_id), now, cleared=False)
    return a, True


async def open_alert(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    kind: AlertKind | str,
    *,
    source: AlertSource | str,
    severity: AlertSeverity | str,
    detail: dict[str, Any] | None = None,
) -> Alert | None:
    """Mở Cảnh báo, hoặc gộp vào Cảnh báo cùng `<xe>:<loại>` còn chưa xử lý (AD-10).

    Chạy trong giao dịch đang mở của người gọi, không commit; `fleet.alert_opened` phát sau
    commit. Lần gộp cập nhật `last_seen_at`, nâng mức nếu mức mới cao hơn, thay `detail` nếu có.
    Trả Cảnh báo đang mở của khóa; None khi luật ngưỡng gặp Cảnh báo đã xử lý mà điều kiện chưa
    hết lần nào. `detail` phải tuần tự hóa được sang JSON.
    """
    a, _ = await _open(
        session,
        vehicle_id,
        AlertKind(kind),
        AlertSource(source),
        AlertSeverity(severity),
        detail,
    )
    return a


async def clear(session: AsyncSession, vehicle_id: uuid.UUID, kinds: Iterable[AlertKind]) -> int:
    """Ghi `cleared_at` cho các khóa mà điều kiện đã hết, đóng luôn loại tự đóng. Trả số Cảnh báo
    chưa xử lý vừa hết điều kiện."""
    keys = [dedupe_key(vehicle_id, k) for k in kinds]
    if not keys:
        return 0
    now = clock.now()
    t = Alert.__table__
    rows = (
        await session.execute(
            update(t)
            .where(t.c.dedupe_key.in_(keys), t.c.cleared_at.is_(None))
            .values(cleared_at=now)
            .returning(
                t.c.id,
                t.c.vehicle_id,
                t.c.kind,
                t.c.source,
                t.c.severity,
                t.c.status,
                t.c.assignee_id,
            )
        )
    ).all()
    unresolved = [r for r in rows if r.status != AlertStatus.RESOLVED.value]
    # Cả dòng đã hết điều kiện từ trước mà còn mở (dữ liệu trước 22/12) cũng được đóng ở đây.
    closed = (
        await session.execute(
            update(t)
            .where(
                t.c.dedupe_key.in_(keys),
                t.c.kind.in_(SELF_CLOSING),
                t.c.cleared_at.is_not(None),
                t.c.status != AlertStatus.RESOLVED.value,
            )
            .values(status=AlertStatus.RESOLVED.value, resolved_at=now)
            .returning(
                t.c.id,
                t.c.vehicle_id,
                t.c.kind,
                t.c.source,
                t.c.severity,
                t.c.status,
                t.c.assignee_id,
            )
        )
    ).all()
    done = {r.id for r in closed}
    changed = [*closed, *(r for r in unresolved if r.id not in done)]
    if changed:
        code = await _code(session, vehicle_id)
        for r in changed:
            _emit(session, "fleet.alert_changed", r, code, now, cleared=True)
    return len(unresolved)


# --- Luật ngưỡng -----------------------------------------------------------------------------


async def _in_trip(session: AsyncSession, vehicle_id: uuid.UUID) -> bool:
    return await status.pending_trip_start(session, vehicle_id) or await status.has_trip(
        session, vehicle_id
    )


async def out_of_zone(
    session: AsyncSession, vehicle_id: uuid.UUID, kind: VehicleType, lon: float, lat: float
) -> bool:
    """Xe đang ngoài Vùng hoạt động. Cảnh báo cho nhân viên và lời nhắc trên app người thuê cùng
    hỏi hàm này, nên hai bên luôn báo giống nhau."""
    # Loại xe chưa có Vùng hoạt động thì coi là trong vùng (catalog quyết), không báo.
    if await catalog.in_operating_zone(session, kind, lon, lat):
        return False
    # Xe đạp, xe đạp điện được đi giữa các Cơ sở (FR-30): theo đúng Tuyến gợi ý mà hệ thống
    # chỉ thì không phải ra khỏi vùng, dù tuyến lệch hành lang vẽ sẵn của Vùng hoạt động.
    return kind == VehicleType.E_SCOOTER or not await status.on_trip_route(
        session, vehicle_id, lon, lat
    )


async def check_on_ingest(session: AsyncSession, v: Vehicle, lon: float, lat: float) -> None:
    """Kiểm "di chuyển khi không có Chuyến" và "ra khỏi Vùng hoạt động" cho bản tin vừa lưu."""
    held = await status.in_maintenance(session, v.id)
    cleared: list[AlertKind] = []
    speed = v.speed_kmh or 0.0
    if speed > status.MOVING_KMH and not await _in_trip(session, v.id):
        if not held:
            await _open(
                session,
                v.id,
                AlertKind.MOVING_WITHOUT_TRIP,
                AlertSource.THRESHOLD,
                AlertSeverity.HIGH,
                {"speed_kmh": speed, "lock": v.lock_state, "lon": lon, "lat": lat},
            )
    else:
        cleared.append(AlertKind.MOVING_WITHOUT_TRIP)
    if await out_of_zone(session, v.id, VehicleType(v.vehicle_type), lon, lat):
        if not held:
            await _open(
                session,
                v.id,
                AlertKind.OUT_OF_ZONE,
                AlertSource.THRESHOLD,
                AlertSeverity.MEDIUM,
                {"lon": lon, "lat": lat},
            )
    else:
        cleared.append(AlertKind.OUT_OF_ZONE)
    await clear(session, v.id, cleared)


@dataclass(frozen=True, slots=True)
class ScanResult:
    opened: int
    cleared: int


async def scan(session: AsyncSession, *, check_offline: bool = True) -> ScanResult:
    """Pin yếu và mất kết nối; Xe đang bảo trì chỉ ghi hết điều kiện, không mở mới.

    Chạy lại cùng chu kỳ không đổi kết quả.

    `check_offline=False` khi backend không nối được broker: không nghe được Xe nào thì không
    kết luận Xe mất kết nối.
    """
    now = clock.now()
    limits = await status.offline_limits(session)
    shortest = min(limits.parked, limits.moving)
    low_pct = get_settings().low_battery_pct
    since = status.listening_since()
    held = set(
        (
            await session.execute(
                select(MaintenancePeriod.vehicle_id).where(MaintenancePeriod.ended_at.is_(None))
            )
        ).scalars()
    )
    vehicles = (await session.execute(select(Vehicle).order_by(Vehicle.code))).scalars().all()
    opened = cleared = 0
    for v in vehicles:
        gone: list[AlertKind] = []
        if v.vehicle_type != VehicleType.BIKE.value and v.battery_pct < low_pct:
            if v.id not in held:
                _, created = await _open(
                    session,
                    v.id,
                    AlertKind.LOW_BATTERY,
                    AlertSource.THRESHOLD,
                    AlertSeverity.LOW,
                    {"battery_pct": v.battery_pct},
                )
                opened += created
        else:
            gone.append(AlertKind.LOW_BATTERY)
        if check_offline:
            heard = v.last_seen_at or v.added_at
            if since is not None and since > heard:
                heard = since
            offline = False
            in_trip = False
            # Nghe Xe trong mốc ngắn nhất thì chắc chắn chưa mất kết nối, khỏi hỏi Chuyến.
            if now - heard > shortest:
                in_trip = await _in_trip(session, v.id)
                offline = status.is_offline(
                    v,
                    moving=status.reports_often(v, in_trip),
                    limits=limits,
                    now=now,
                    since=since,
                )
            if offline:
                if v.id not in held:
                    _, created = await _open(
                        session,
                        v.id,
                        AlertKind.OFFLINE,
                        AlertSource.THRESHOLD,
                        AlertSeverity.HIGH if in_trip else AlertSeverity.MEDIUM,
                        {
                            "last_seen_at": v.last_seen_at.isoformat() if v.last_seen_at else None,
                            "in_trip": in_trip,
                        },
                    )
                    opened += created
            else:
                gone.append(AlertKind.OFFLINE)
        cleared += await clear(session, v.id, gone)
    return ScanResult(opened=opened, cleared=cleared)


async def run_scan(sessionmaker: async_sessionmaker[AsyncSession], *, check_offline: bool) -> None:
    """Thân job `alerts.scan`: luật ngưỡng rồi từng bước đăng ký thêm, mỗi phần một giao dịch."""
    try:
        async with sessionmaker() as s, s.begin():
            result = await scan(s, check_offline=check_offline)
        if result.opened or result.cleared:
            log.info("alerts scan", extra={"opened": result.opened, "cleared": result.cleared})
    except Exception:
        log.exception("alerts scan thresholds failed")
    for step in list(_scan_steps):
        try:
            async with sessionmaker() as s, s.begin():
                await step(s)
        except Exception:
            log.exception("alerts scan step failed", extra={"step": step.__qualname__})


# --- Nhận việc, đóng -------------------------------------------------------------------------


async def _locked(session: AsyncSession, alert_id: uuid.UUID) -> Alert:
    q = (
        select(Alert)
        .where(Alert.id == alert_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    a = (await session.execute(q)).scalar_one_or_none()
    if a is None:
        raise AppError("ALERT_NOT_FOUND", "alert not found", status_code=404)
    return a


def _taken(a: Alert) -> AppError:
    return AppError(
        "ALERT_TAKEN",
        "alert is assigned to someone else",
        status_code=409,
        details={"assignee_id": str(a.assignee_id)},
    )


async def claim(session: AsyncSession, alert_id: uuid.UUID, user_id: uuid.UUID) -> Alert:
    """Mới → đang xử lý, ghi người nhận việc. Người đó bấm lại thì trả nguyên Cảnh báo."""
    a = await _locked(session, alert_id)
    if a.status == AlertStatus.RESOLVED.value:
        raise AppError("ALERT_RESOLVED", "alert already resolved", status_code=409)
    if a.status == AlertStatus.IN_PROGRESS.value:
        if a.assignee_id == user_id:
            return a
        raise _taken(a)
    now = clock.now()
    a.status = AlertStatus.IN_PROGRESS.value
    a.assignee_id = user_id
    a.claimed_at = now
    await session.flush()
    code = await _code(session, a.vehicle_id)
    _emit(session, "fleet.alert_changed", a, code, now, cleared=a.cleared_at is not None)
    return a


async def take_charge(session: AsyncSession, vehicle_id: uuid.UUID, user_id: uuid.UUID) -> Alert:
    """Nhân viên mang Xe pin yếu đi sạc: nhận Cảnh báo pin yếu đang mở. Cảnh báo đã bị đóng khi
    pin còn yếu thì mở lại một dòng mới, để việc không mất dấu."""
    v = (
        await session.execute(select(Vehicle).where(Vehicle.id == vehicle_id))
    ).scalar_one_or_none()
    if v is None:
        raise AppError("VEHICLE_NOT_FOUND", "vehicle not found", status_code=404)
    if v.vehicle_type == VehicleType.BIKE.value or v.battery_pct >= get_settings().low_battery_pct:
        raise AppError("ALERT_RESOLVED", "battery is not low", status_code=409)
    a, _ = await _open(
        session,
        v.id,
        AlertKind.LOW_BATTERY,
        AlertSource.THRESHOLD,
        AlertSeverity.LOW,
        {"battery_pct": v.battery_pct},
        force=True,
    )
    assert a is not None
    return await claim(session, a.id, user_id)


async def resolve(session: AsyncSession, alert_id: uuid.UUID, user_id: uuid.UUID) -> Alert:
    """Đang xử lý → đã xử lý, chỉ người đã nhận việc. Bấm lại thì trả nguyên Cảnh báo."""
    a = await _locked(session, alert_id)
    if a.status == AlertStatus.NEW.value:
        raise AppError("ALERT_NOT_CLAIMED", "claim the alert first", status_code=409)
    if a.assignee_id != user_id:
        if a.status == AlertStatus.RESOLVED.value:
            raise AppError("ALERT_RESOLVED", "alert already resolved", status_code=409)
        raise _taken(a)
    if a.status == AlertStatus.RESOLVED.value:
        return a
    now = clock.now()
    a.status = AlertStatus.RESOLVED.value
    a.resolved_at = now
    await session.flush()
    code = await _code(session, a.vehicle_id)
    _emit(session, "fleet.alert_changed", a, code, now, cleared=a.cleared_at is not None)
    return a


async def reopen(
    session: AsyncSession, alert_id: uuid.UUID, user_id: uuid.UUID, since: datetime
) -> Alert | None:
    """Hoàn tác bước nhận việc hoặc đã xử lý mà `user_id` làm từ `since`; hết đường lùi thì None."""
    a = await _locked(session, alert_id)
    if a.assignee_id != user_id:
        return None
    if a.status == AlertStatus.RESOLVED.value:
        # Điều kiện đã hết thì loại tự đóng không còn gì để trả lại.
        gone = closes_itself(a.kind) and a.cleared_at is not None
        if a.resolved_at is None or a.resolved_at < since or gone:
            return None
        newer = (
            await session.execute(
                select(Alert.id).where(
                    Alert.dedupe_key == a.dedupe_key, Alert.status != AlertStatus.RESOLVED.value
                )
            )
        ).first()
        if newer is not None:
            return None
        a.status = AlertStatus.IN_PROGRESS.value
        a.resolved_at = None
    elif a.status == AlertStatus.IN_PROGRESS.value and a.claimed_at and a.claimed_at >= since:
        a.status = AlertStatus.NEW.value
        a.assignee_id = None
        a.claimed_at = None
    else:
        return None
    await session.flush()
    code = await _code(session, a.vehicle_id)
    _emit(session, "fleet.alert_changed", a, code, clock.now(), cleared=a.cleared_at is not None)
    return a
