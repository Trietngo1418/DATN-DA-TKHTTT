"""Mô hình nạp sẵn trong bộ nhớ của tiến trình `api` (AD-22): quãng đường còn đi được (FR-45) chấm
theo yêu cầu, Isolation Forest (FR-44) chấm trong job `alerts.scan` rồi gọi `fleet.open_alert`.

- `ensure(session, name)` nạp tệp joblib của lần học thành công mới nhất (hỏi CSDL tối đa mỗi
  `RECHECK` một lần); runner gọi `forget(name)` khi vừa học xong để lần sau nạp bản mới. Lần học
  lại trong cùng chu kỳ ghi đè cùng `run_id` (AD-23), nên so cả `finished_at`.
- `predicted_range_m` là hàm đồng bộ, chỉ dùng mô hình đã nạp: chưa nạp thì trả None và nơi gọi
  dùng ước lượng tạm (story 4.4). Hệ số hồi quy được tách lúc nạp (trong luồng phụ) nên lời gọi
  chỉ còn vài phép nhân, không chạy pandas trên vòng sự kiện.
- `anomaly_scan` là một bước của `alerts.scan` (đăng ký ở `app/jobs/registry.py`).
- `install()` nghe bản tin mang sự kiện đổ xe rồi chấm riêng Xe đó ngay (24/12), không chờ lượt quét
  mỗi phút: Cảnh báo tới web quản trị lúc xe vừa nằm xuống.

Module này không nạp pandas, scikit-learn lúc import; chỉ nạp khi có mô hình để dùng.
"""

import asyncio
import logging
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock, events
from app.core.db import get_sessionmaker
from app.core.enums import AlertKind, DrivingEventKind
from app.ml.runs import ModelRun

_log = logging.getLogger(__name__)

RECHECK = timedelta(seconds=60)
# Cửa sổ bản tin mỗi lần chấm: job chạy mỗi phút, cửa sổ 2 phút để không lọt bản tin nào.
WINDOW = timedelta(minutes=2)
# % pin là số nguyên: đầu Chuyến một bậc làm tròn đã đẩy tỉ số hao pin lên 1,4–1,7. Chỉ tính tỉ số
# khi đã đi đủ xa và tụt đủ nhiều.
MIN_DRAIN_M = 1000
MIN_DRAIN_DROP = 3
# Khóa tệp mô hình bất thường cần (thêm ở story 11.3); tệp cũ thiếu thì bỏ qua tới lần học sau.
ANOMALY_KEYS = ("model", "features", "threshold", "normal_p99", "nominal_drain", "vehicle_drain")
ML_KINDS = ("fall", "odd_route", "odd_battery_drain")
_KIND_OF_FEATURE = {
    "max_tilt_deg": "fall",
    "route_ratio": "odd_route",
    "drain_ratio": "odd_battery_drain",
}


@dataclass
class Loaded:
    run_id: str
    artifact: dict[str, Any]
    finished_at: datetime | None = None
    # Hệ số hồi quy quãng đường {tên đặc trưng: hệ số} và hệ số tự do, tách sẵn lúc nạp.
    linear: tuple[float, dict[str, float]] | None = None


_loaded: dict[str, Loaded] = {}
_checked: dict[str, datetime] = {}
_warned: set[str] = set()


def cached(name: str) -> Loaded | None:
    return _loaded.get(name)


def forget(name: str) -> None:
    """Lần học mới vừa xong: lần `ensure` sau hỏi lại CSDL ngay."""
    _checked.pop(name, None)


def reset() -> None:
    _loaded.clear()
    _checked.clear()
    _warned.clear()
    _fell.clear()


def linear_terms(artifact: dict[str, Any]) -> tuple[float, dict[str, float]]:
    """Hệ số tự do và hệ số theo tên đặc trưng của hồi quy quãng đường."""
    model = artifact["model"]
    coef = dict(zip(artifact["features"], (float(c) for c in model.coef_), strict=True))
    return float(model.intercept_), coef


def _load(name: str, path: str) -> tuple[dict[str, Any], tuple[float, dict[str, float]] | None]:
    """Chạy trong luồng phụ: đọc joblib (kéo theo scikit-learn) và tách hệ số hồi quy."""
    from app.ml import store

    artifact = store.load(path)
    return artifact, linear_terms(artifact) if name == "range" else None


async def ensure(session: AsyncSession, name: str) -> Loaded | None:
    """Mô hình của lần học thành công mới nhất (có tệp joblib), nạp nếu chưa có hoặc đã cũ."""
    now = clock.now()
    last = _checked.get(name)
    if last is not None and now - last < RECHECK:
        return _loaded.get(name)
    _checked[name] = now
    stmt = (
        select(ModelRun.run_id, ModelRun.artifact, ModelRun.finished_at)
        .where(
            ModelRun.model == name,
            ModelRun.status == "succeeded",
            ModelRun.kind != "eval",
            ModelRun.artifact.is_not(None),
        )
        .order_by(ModelRun.started_at.desc(), ModelRun.created_at.desc())
        .limit(1)
    )
    row = (await session.execute(stmt)).first()
    if row is None:
        return _loaded.get(name)
    current = _loaded.get(name)
    if (
        current is not None
        and current.run_id == row.run_id
        and current.finished_at == row.finished_at
    ):
        return current
    try:
        artifact, linear = await asyncio.to_thread(_load, name, row.artifact)
    except Exception:
        _log.exception("ml_model_load_failed", extra={"model": name, "run_id": row.run_id})
        return current
    _loaded[name] = Loaded(row.run_id, artifact, row.finished_at, linear)
    _log.info("ml_model_loaded", extra={"model": name, "run_id": row.run_id})
    return _loaded[name]


# --- Quãng đường còn đi được (FR-45) ---------------------------------------------------------


def predicted_range_m(vehicle_code: str, vehicle_type: str, battery_pct: int) -> int | None:
    """Mét còn đi được theo mô hình đã nạp; None khi chưa có mô hình hoặc xe đạp (không pin).

    Cùng công thức với `remaining_range.predict_range_km` (hồi quy tuyến tính, sàn 0,1 %/km, làm
    tròn 0,1 km), tính bằng hệ số đã tách để không chạy pandas trên vòng sự kiện.
    """
    loaded = _loaded.get("range")
    if loaded is None or loaded.linear is None:
        return None
    art = loaded.artifact
    nominal = art.get("nominal_drain", {})
    if vehicle_type not in nominal:
        return None
    intercept, coef = loaded.linear
    values = {
        "is_scooter": float(vehicle_type == "e_scooter"),
        "vehicle_drain": float(art["vehicle_drain"].get(vehicle_code, nominal[vehicle_type])),
        "odometer_km": float(art["odometer_km"].get(vehicle_code, 0.0)),
    }
    per_km = max(intercept + sum(c * values[f] for f, c in coef.items()), 0.1)
    return int(round(round(battery_pct / per_km, 1) * 1000))


# --- Bất thường (FR-44) ----------------------------------------------------------------------

_LIVE_SQL = text(
    """
SELECT v.id AS vehicle_id, v.code, v.vehicle_type,
       tl.max_tilt,
       tr.actual_m, tr.suggested_route_m, tr.destination_changed,
       CASE WHEN tr.started_at IS NOT NULL THEN
       (SELECT t.battery_pct FROM telemetry t
         WHERE t.vehicle_id = v.id AND t.received_at >= tr.started_at
           AND t.battery_pct IS NOT NULL
         ORDER BY t.received_at LIMIT 1) END AS battery_start,
       CASE WHEN tr.started_at IS NOT NULL THEN
       (SELECT t.battery_pct FROM telemetry t
         WHERE t.vehicle_id = v.id AND t.received_at >= tr.started_at
           AND (tr.ended_at IS NULL OR t.received_at <= tr.ended_at)
           AND t.battery_pct IS NOT NULL
         ORDER BY t.received_at DESC LIMIT 1) END AS battery_now
FROM vehicle v
LEFT JOIN LATERAL (
    SELECT max(t.tilt_deg) AS max_tilt FROM telemetry t
     WHERE t.vehicle_id = v.id AND t.received_at > :since
) tl ON true
LEFT JOIN LATERAL (
    SELECT x.started_at, x.ended_at, x.actual_m, x.suggested_route_m, x.destination_changed
      FROM trip x
     WHERE x.vehicle_id = v.id AND (x.ended_at IS NULL OR x.ended_at > :since)
     ORDER BY x.started_at DESC LIMIT 1
) tr ON true
WHERE v.status <> 'maintenance'
  AND (CAST(:only AS uuid) IS NULL OR v.id = CAST(:only AS uuid))
  AND (tl.max_tilt IS NOT NULL OR tr.actual_m IS NOT NULL)
ORDER BY v.code
"""
)


def live_features(rows: list[Any], artifact: dict[str, Any]) -> list[dict[str, Any]]:
    """Ba đặc trưng của mô hình cho từng Xe có bản tin hay Chuyến trong cửa sổ.

    Chuyến đang chạy chưa tới đích nên tỉ số dưới 1 được nâng lên 1: chỉ phần vượt mới là bất
    thường. Tỉ số lộ trình bỏ qua (bằng 1) khi người thuê đã chọn hay đổi điểm đến giữa Chuyến,
    vì Tuyến gợi ý khi đó tính từ vị trí lúc đổi còn km thực tính từ đầu Chuyến. Tỉ số hao pin chỉ
    tính khi đã đi ít nhất `MIN_DRAIN_M` và tụt ít nhất `MIN_DRAIN_DROP` %.
    """
    drain = artifact.get("vehicle_drain", {})
    nominal = artifact.get("nominal_drain", {})
    out = []
    for r in rows:
        route = 1.0
        if r.actual_m is not None and r.suggested_route_m and not r.destination_changed:
            route = max(1.0, r.actual_m / r.suggested_route_m)
        ratio = 1.0
        per_km = drain.get(r.code, nominal.get(r.vehicle_type))
        if (
            per_km is not None
            and r.battery_start is not None
            and r.battery_now is not None
            and r.actual_m is not None
            and r.actual_m >= MIN_DRAIN_M
            and r.battery_start - r.battery_now >= MIN_DRAIN_DROP
        ):
            expected = r.actual_m / 1000 * per_km
            ratio = max(1.0, (r.battery_start - r.battery_now + 1) / (expected + 1))
        out.append(
            {
                "vehicle_id": r.vehicle_id,
                "code": r.code,
                "max_tilt_deg": float(r.max_tilt or 0.0),
                "route_ratio": round(route, 4),
                "drain_ratio": round(ratio, 4),
            }
        )
    return out


def kinds_of(feats: dict[str, Any], scale: dict[str, float]) -> list[str]:
    """Loại Cảnh báo của một Xe đã bị chấm bất thường: mỗi đặc trưng vượt mức bình thường (phân vị
    99 của dữ liệu học) cho một loại; không đặc trưng nào vượt riêng thì lấy đặc trưng vượt nhiều
    nhất. Quyết theo từng đặc trưng để loại Cảnh báo không lật qua lại giữa các lần chấm."""
    excess = {f: feats[f] / max(scale[f], 1e-6) for f in _KIND_OF_FEATURE}
    over = [_KIND_OF_FEATURE[f] for f in _KIND_OF_FEATURE if excess[f] > 1.0]
    return over or [_KIND_OF_FEATURE[max(excess, key=lambda f: (excess[f], f))]]


async def _suppressed(session: AsyncSession, vehicle_id: uuid.UUID, kind: str) -> bool:
    """Nhân viên đã xử lý Cảnh báo cùng khóa mà điều kiện chưa hết lần nào: không mở lại mỗi phút
    (giống luật ngưỡng).

    Giữ khóa tư vấn của `fleet.open_alert` (cùng khóa gộp, giữ tới hết giao dịch, lấy lại trong
    `open_alert` không chặn) và khóa dòng mới nhất, để lượt xử lý của nhân viên không chen vào
    giữa lúc đọc ở đây và lúc mở.
    """
    from app.modules.fleet.alerts import dedupe_key
    from app.modules.fleet.models import Alert

    key = dedupe_key(vehicle_id, kind)
    await session.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(key, 0))))
    latest = (
        await session.execute(
            select(Alert.status, Alert.cleared_at)
            .where(Alert.dedupe_key == key)
            .order_by(Alert.opened_at.desc())
            .limit(1)
            .with_for_update()
        )
    ).first()
    return latest is not None and latest.status == "resolved" and latest.cleared_at is None


async def anomaly_scan(session: AsyncSession, only: uuid.UUID | None = None) -> set[str]:
    """Bước của `alerts.scan`: chấm Isolation Forest cho Xe có bản tin trong 2 phút qua, mở Cảnh báo
    `fall`, `odd_route` hay `odd_battery_drain` (nguồn `ml`) qua `fleet.open_alert`. `only` là chỉ
    chấm một Xe. Trả các loại Cảnh báo vừa mở hay gộp."""
    await ensure(session, "range")  # giữ mô hình quãng đường luôn nạp sẵn cho bản đồ công khai
    loaded = await ensure(session, "anomaly")
    if loaded is None:
        return set()
    missing = [k for k in ANOMALY_KEYS if k not in loaded.artifact]
    if missing:
        if loaded.run_id not in _warned:
            _warned.add(loaded.run_id)
            _log.warning(
                "ml_anomaly_artifact_outdated", extra={"run_id": loaded.run_id, "missing": missing}
            )
        return set()
    from app.modules.fleet import alerts

    now = clock.now()
    rows = list(await session.execute(_LIVE_SQL, {"since": now - WINDOW, "only": only}))
    feats = live_features(rows, loaded.artifact)
    if not feats:
        return set()
    import pandas as pd

    model = loaded.artifact["model"]
    columns = loaded.artifact["features"]
    scores = model.score_samples(pd.DataFrame(feats)[columns])
    threshold = float(loaded.artifact["threshold"])
    scale = loaded.artifact["normal_p99"]
    raised = 0
    seen: set[str] = set()
    for f, score in zip(feats, scores, strict=True):
        flagged = float(score) < threshold
        kinds = kinds_of(f, scale) if flagged else []
        quiet = [k for k in ML_KINDS if k not in kinds]
        await alerts.clear(session, f["vehicle_id"], [AlertKind(k) for k in quiet])
        for kind in kinds:
            if await _suppressed(session, f["vehicle_id"], kind):
                continue
            await alerts.open_alert(
                session,
                f["vehicle_id"],
                kind,
                source="ml",
                severity="high" if kind == "fall" else "medium",
                detail={
                    "run_id": loaded.run_id,
                    "score": round(float(score), 4),
                    "threshold": round(threshold, 4),
                    **{c: f[c] for c in columns},
                },
            )
            raised += 1
            seen.add(kind)
    if raised:
        _log.info("ml_anomaly_alerts", extra={"raised": raised, "run_id": loaded.run_id})
    return seen


# --- Chấm ngay khi xe vừa đổ -----------------------------------------------------------------

# Bản tin mang sự kiện đổ có thể tới lúc xe mới nghiêng: chấm tiếp các bản tin sau, tới khi mô hình
# thấy góc nằm hoặc quá mốc này (lượt quét mỗi phút vẫn chạy).
FALL_WATCH = timedelta(seconds=6)
_fell: dict[uuid.UUID, datetime] = {}


def install(
    sessions: Callable[[], async_sessionmaker[AsyncSession]] = get_sessionmaker,
) -> Callable[[], None]:
    """Đăng ký chấm ngay cú đổ; trả hàm hủy đăng ký."""

    async def on_fix(event: events.Event) -> None:
        vehicle_id = getattr(event.data, "id", None)
        kinds = getattr(event.data, "events", None) or []
        if vehicle_id is None:
            return
        now = clock.now()
        if DrivingEventKind.FALL in kinds:
            _fell[vehicle_id] = now
        elif vehicle_id not in _fell:
            return
        elif now - _fell[vehicle_id] > FALL_WATCH:
            _fell.pop(vehicle_id, None)
            return
        async with sessions()() as s, s.begin():
            found = await anomaly_scan(s, vehicle_id)
        if DrivingEventKind.FALL.value in found:
            _fell.pop(vehicle_id, None)

    return events.subscribe("fleet.telemetry_received", on_fix)
