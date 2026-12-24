"""Story 11.3: quãng đường còn đi được từ mô hình nạp sẵn (FR-45) và Isolation Forest chấm trong
`alerts.scan` mở Cảnh báo qua `fleet.open_alert` (FR-44)."""

import asyncio
import json
from collections.abc import Iterator
from datetime import date, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from sqlalchemy import select, update

from app.core import clock, events
from app.core.config import get_settings
from app.core.enums import UserRole
from app.ml import live
from app.ml.data import frames_from_history
from app.ml.models import MODELS
from app.ml.models.remaining_range import predict_range_km
from app.ml.runner import ML_SEED, run_model, shutdown_executor
from app.modules.catalog.models import Tariff
from app.modules.fleet import alerts, device
from app.modules.fleet.models import Alert, Telemetry, Vehicle
from app.modules.fleet.mqtt import telemetry_handler
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all
from app.seed.history import DEFAULT_SEED, History, generate
from app.seed.history_db import write_history
from tests.authutil import client_for, make_user
from tests.fleetutil import telemetry

KEY = "k" * 64


@pytest.fixture(scope="module")
def history() -> History:
    return generate("ml", DEFAULT_SEED, date(2026, 12, 14))


@pytest.fixture(scope="module", autouse=True)
def _pool() -> Iterator[None]:
    yield
    shutdown_executor()


@pytest.fixture(autouse=True)
def _fresh_models() -> Iterator[None]:
    live.reset()
    yield
    live.reset()


@pytest.fixture
def models_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Path]:
    monkeypatch.setenv("ML_MODELS_DIR", str(tmp_path))
    get_settings.cache_clear()
    yield tmp_path
    get_settings.cache_clear()


async def _trained(sm, history: History, *names: str) -> None:
    await seed_all(sm, KEY)
    async with sm() as s, s.begin():
        await write_history(s, history)
    for name in names:
        record = await run_model(
            name, run_id=f"ml.{name}.train:test", trigger="schedule", sessionmaker=sm
        )
        assert record.status == "succeeded", record.error


def _fix(vehicle_id, at, *, tilt: float = 3.0, battery: int | None = 80) -> Telemetry:
    return Telemetry(
        vehicle_id=vehicle_id,
        device_ts=at,
        received_at=at,
        location="SRID=4326;POINT(106.6405 10.7060)",
        speed_kmh=0.0,
        lock_state="locked",
        accel_x=0.0,
        accel_y=0.0,
        accel_z=9.8,
        tilt_deg=tilt,
        battery_pct=battery,
    )


@pytest.mark.req("FR-45")
def test_quang_duong_tu_mo_hinh_nap_san(run_db, history: History, models_dir: Path) -> None:
    async def go(sm):
        async with client_for(sm) as c:
            await seed_all(sm, KEY)
            before = (await c.get("/api/v1/public/vehicles/N-12/range")).json()
        await _trained(sm, history, "range")
        async with client_for(sm) as c:
            scooter = (await c.get("/api/v1/public/vehicles/n-12/range")).json()
            card = (await c.get("/api/v1/public/vehicles/N-12")).json()
            bike = (await c.get("/api/v1/public/vehicles/N-15/range")).json()
            missing = await c.get("/api/v1/public/vehicles/X-99/range")
        return before, scooter, card, bike, missing

    before, scooter, card, bike, missing = run_db(go)
    assert before["source"] == "estimate" and before["run_id"] is None
    assert scooter["source"] == "model" and scooter["run_id"] == "ml.range.train:test"
    assert scooter["range_m"] > 0 and scooter["range_m"] != before["range_m"]
    # Thẻ xe công khai (story 4.4) dùng cùng số của mô hình khi mô hình đã nạp.
    assert card["range_m"] == scooter["range_m"]
    assert bike["range_m"] is None and bike["source"] is None
    assert missing.status_code == 404


@pytest.mark.req("FR-44")
def test_bat_thuong_mo_canh_bao_qua_open_alert(run_db, history: History, models_dir: Path) -> None:
    async def go(sm):
        await _trained(sm, history, "anomaly")
        now = clock.now()
        r1 = await make_user(sm, "sv1@st.ueh.edu.vn", UserRole.RENTER)
        r2 = await make_user(sm, "sv2@st.ueh.edu.vn", UserRole.RENTER)
        async with sm() as s, s.begin():
            ids = dict((await s.execute(select(Vehicle.code, Vehicle.id))).all())
            tariff = (await s.execute(select(Tariff.id).limit(1))).scalar_one()
            await s.execute(
                update(Vehicle)
                .where(Vehicle.code.in_(["N-09", "N-10", "N-12", "N-13"]))
                .values(status="available")
            )
            # N-09 đổ khi đang đỗ; N-10 đỗ bình thường.
            s.add(_fix(ids["N-09"], now - timedelta(seconds=20), tilt=84.0))
            s.add(_fix(ids["N-10"], now - timedelta(seconds=20), tilt=2.0))
            # N-12 đi vòng gấp 4,5 lần tuyến gợi ý; N-13 tụt 35% pin sau 1,5 km.
            start = now - timedelta(minutes=20)
            s.add_all(
                [
                    Trip(
                        renter_id=r1.id,
                        vehicle_id=ids["N-12"],
                        tariff_id=tariff,
                        started_at=start,
                        actual_m=9000,
                        suggested_route_m=2000,
                    ),
                    Trip(
                        renter_id=r2.id,
                        vehicle_id=ids["N-13"],
                        tariff_id=tariff,
                        started_at=start,
                        actual_m=1500,
                        suggested_route_m=1500,
                    ),
                    _fix(ids["N-12"], start + timedelta(seconds=5), battery=80),
                    _fix(ids["N-12"], now - timedelta(seconds=10), battery=58),
                    _fix(ids["N-13"], start + timedelta(seconds=5), battery=90),
                    _fix(ids["N-13"], now - timedelta(seconds=10), battery=55),
                ]
            )
        await alerts.run_scan(sm, check_offline=False)
        await alerts.run_scan(sm, check_offline=False)  # lần hai chỉ gộp, không thêm dòng
        async with sm() as s:
            rows = list((await s.execute(select(Alert, Vehicle.code).join(Vehicle))).all())
        return [(code, a.kind, a.source, a.severity, a.detail) for a, code in rows]

    got = run_db(go)
    ml = {(code, kind): (sev, detail) for code, kind, source, sev, detail in got if source == "ml"}
    assert ("N-09", "fall") in ml and ml[("N-09", "fall")][0] == "high"
    assert ("N-12", "odd_route") in ml
    assert ("N-13", "odd_battery_drain") in ml
    assert not any(code == "N-10" for code, _ in ml)
    assert len([g for g in got if g[2] == "ml"]) == len(ml)  # không có dòng đôi
    detail = ml[("N-09", "fall")][1]
    assert detail["run_id"] == "ml.anomaly.train:test" and detail["max_tilt_deg"] == 84.0
    assert detail["score"] < detail["threshold"]


@pytest.mark.req("FR-44")
def test_xe_vua_do_mo_canh_bao_ngay_khong_cho_luot_quet(
    run_db, history: History, models_dir: Path
) -> None:
    """Bản tin mang sự kiện đổ tới lúc xe mới nghiêng, bản tin sau mới nằm hẳn: Cảnh báo mở ngay ở
    bản tin đó, không cần `alerts.scan` chạy."""

    async def go(sm):
        await _trained(sm, history, "anomaly")
        off = live.install(lambda: sm)
        opened = []
        try:
            async with sm() as s, s.begin():
                v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-09"))).scalar_one()
                v.status = "available"
                topic = device.telemetry_topic(v.device_code)
            handler = telemetry_handler(sm)

            async def send(tilt: float, kinds: list[str]) -> int:
                body = json.loads(telemetry(clock.now()))
                body["tilt_deg"] = tilt
                body["events"] = [
                    {"kind": k, "ts": body["ts"], "lat": 10.706, "lon": 106.6405} for k in kinds
                ]
                await handler(topic, json.dumps(body).encode())
                await asyncio.gather(*list(events._tasks))
                async with sm() as s:
                    rows = await s.execute(select(Alert).where(Alert.kind == "fall"))
                    return len(rows.all())

            opened.append(await send(3.0, []))
            await send(8.0, ["fall"])
            opened.append(await send(85.0, []))
            opened.append(await send(85.0, []))
        finally:
            off()
        return opened

    assert run_db(go) == [0, 1, 1]


def test_chua_hoc_thi_khong_cham(run_db) -> None:
    async def go(sm):
        async with sm() as s, s.begin():
            return await live.anomaly_scan(s)

    assert run_db(go) == set()


def test_quang_duong_nhanh_bang_ham_goc(history: History) -> None:
    """Đường tính nhanh (hệ số tách lúc nạp) ra đúng số của `predict_range_km`."""
    artifact = MODELS["range"].fit(frames_from_history(history), ML_SEED).artifact
    live._loaded["range"] = live.Loaded("r", artifact, None, live.linear_terms(artifact))
    for code, vtype, pct in [
        ("N-01", "e_scooter", 100),
        ("N-12", "e_scooter", 37),
        ("N-22", "e_bike", 64),
        ("X-NEW", "e_scooter", 50),  # Xe mới chưa có lịch sử: hao danh định, 0 km
    ]:
        km = predict_range_km(artifact, code, vtype, pct)
        assert live.predicted_range_m(code, vtype, pct) == int(round(km * 1000))
    assert live.predicted_range_m("N-15", "bike", 100) is None


def _row(**kw):
    base = {
        "vehicle_id": None,
        "code": "N-01",
        "vehicle_type": "e_scooter",
        "max_tilt": 4.0,
        "actual_m": None,
        "suggested_route_m": None,
        "destination_changed": False,
        "battery_start": None,
        "battery_now": None,
    }
    return SimpleNamespace(**{**base, **kw})


@pytest.mark.req("FR-44")
def test_chuyen_binh_thuong_khong_bi_cham_nham(history: History) -> None:
    """Đầu Chuyến một bậc làm tròn % pin, và đổi điểm đến giữa Chuyến, không thành bất thường."""
    artifact = MODELS["anomaly"].fit(frames_from_history(history), ML_SEED).artifact
    rows = [
        # 100 m đầu, pin 80 → 79 (một bậc làm tròn): tỉ số hao pin giữ 1.
        _row(actual_m=100, suggested_route_m=1200, battery_start=80, battery_now=79),
        # Đi 1,5 km chưa chọn điểm đến rồi chọn bãi cách 300 m: tỉ số lộ trình bỏ qua.
        _row(actual_m=1800, suggested_route_m=300, destination_changed=True),
        # Chuyến thường đi 2 km, tụt 8% (hao danh định 4%/km).
        _row(actual_m=2000, suggested_route_m=1900, battery_start=80, battery_now=72),
    ]
    feats = live.live_features(rows, artifact)
    assert feats[0]["drain_ratio"] == 1.0 and feats[1]["route_ratio"] == 1.0
    import pandas as pd

    scores = artifact["model"].score_samples(pd.DataFrame(feats)[artifact["features"]])
    assert (scores >= artifact["threshold"]).all()
    # Còn Chuyến gấp 4,5 lần tuyến (không đổi điểm đến) thì vẫn bị chấm.
    odd = live.live_features([_row(actual_m=9000, suggested_route_m=2000)], artifact)
    odd_score = artifact["model"].score_samples(pd.DataFrame(odd)[artifact["features"]])
    assert odd_score[0] < artifact["threshold"]
    assert live.kinds_of(odd[0], artifact["normal_p99"]) == ["odd_route"]


@pytest.mark.req("FR-44")
def test_loai_canh_bao_theo_tung_dac_trung() -> None:
    scale = {"max_tilt_deg": 16.0, "route_ratio": 1.1, "drain_ratio": 1.3}
    both = {"max_tilt_deg": 5.0, "route_ratio": 3.0, "drain_ratio": 2.0}
    assert live.kinds_of(both, scale) == ["odd_route", "odd_battery_drain"]
    # Không đặc trưng nào vượt riêng: lấy đặc trưng vượt nhiều nhất.
    mild = {"max_tilt_deg": 15.0, "route_ratio": 1.0, "drain_ratio": 1.0}
    assert live.kinds_of(mild, scale) == ["fall"]


def test_da_xu_ly_thi_khong_mo_lai_toi_khi_het_dieu_kien(
    run_db, history: History, models_dir: Path
) -> None:
    ml = select(Alert).where(Alert.source == "ml")  # luật ngưỡng (pin yếu…) không tính ở đây

    async def go(sm):
        await _trained(sm, history, "anomaly")
        now = clock.now()
        async with sm() as s, s.begin():
            vid = (await s.execute(select(Vehicle.id).where(Vehicle.code == "N-09"))).scalar_one()
            await s.execute(update(Vehicle).where(Vehicle.id == vid).values(status="available"))
            s.add(_fix(vid, now - timedelta(seconds=20), tilt=84.0))
        await alerts.run_scan(sm, check_offline=False)
        async with sm() as s, s.begin():
            await s.execute(
                update(Alert)
                .where(Alert.vehicle_id == vid, Alert.source == "ml")
                .values(status="resolved", resolved_at=clock.now())
            )
        await alerts.run_scan(sm, check_offline=False)  # còn nghiêng: không mở lại
        async with sm() as s:
            after_resolve = list(
                (await s.execute(ml.with_only_columns(Alert.status, Alert.cleared_at))).all()
            )
        # Xe được dựng lại: bản tin nghiêng ra khỏi cửa sổ, bản tin mới bình thường.
        async with sm() as s, s.begin():
            await s.execute(
                update(Telemetry)
                .where(Telemetry.vehicle_id == vid)
                .values(received_at=now - timedelta(minutes=10))
            )
            s.add(_fix(vid, clock.now() - timedelta(seconds=5), tilt=2.0))
        await alerts.run_scan(sm, check_offline=False)
        async with sm() as s:
            cleared = (await s.execute(ml.with_only_columns(Alert.cleared_at))).scalars().all()
        # Đổ lần nữa: Cảnh báo mới.
        async with sm() as s, s.begin():
            s.add(_fix(vid, clock.now() - timedelta(seconds=1), tilt=80.0))
        await alerts.run_scan(sm, check_offline=False)
        async with sm() as s:
            final = list((await s.execute(ml.with_only_columns(Alert.status, Alert.kind))).all())
        return after_resolve, cleared, final

    after_resolve, cleared, final = run_db(go)
    assert after_resolve == [("resolved", None)]
    assert len(cleared) == 1 and cleared[0] is not None
    assert sorted(final) == [("new", "fall"), ("resolved", "fall")]


def test_tep_mo_hinh_cu_thi_bo_qua(run_db, history: History, models_dir: Path) -> None:
    """Tệp học trước story 11.3 thiếu `normal_p99`: không chấm (tránh gán nhầm loại Cảnh báo)."""

    async def go(sm):
        await _trained(sm, history, "anomaly")
        async with sm() as s, s.begin():
            loaded = await live.ensure(s, "anomaly")
            assert loaded is not None
            del loaded.artifact["normal_p99"]
            return await live.anomaly_scan(s)

    assert run_db(go) == set()
