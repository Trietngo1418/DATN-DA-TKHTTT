"""Nhận bản tin thiết bị (story 3.2, phần 3.3; FR-39, AD-6).

Gọi đúng bộ xử lý mà cầu nối MQTT dùng (`telemetry_handler`) với bytes như trên dây.
"""

import logging
from datetime import timedelta

import pytest
from fleetutil import KEY, collect_events, telemetry, vehicle
from sqlalchemy import func, select

from app.core import clock
from app.modules.fleet import device
from app.modules.fleet.models import Telemetry
from app.modules.fleet.mqtt import telemetry_handler
from app.seed.catalog import seed_all

TYPES = {"N-05": "e_scooter", "N-07": "e_bike", "N-08": "bike"}


@pytest.mark.req("FR-39")
def test_ban_tin_ca_ba_loai_xe_luu_du_truong(run_db, fake_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        handle = telemetry_handler(sm)
        vs = {code: await vehicle(sm, code) for code in TYPES}
        with collect_events() as got:
            for v in vs.values():
                await handle(
                    device.telemetry_topic(v.device_code),
                    telemetry(clock.now(), lat=10.7041, lon=106.6411, speed=12.5, battery=66),
                )
        assert [n for n, _ in got].count("fleet.telemetry_received") == 3
        assert {p["code"] for n, p in got if n == "fleet.telemetry_received"} == set(TYPES)

        async with sm() as s:
            rows = (
                await s.execute(
                    select(
                        Telemetry.vehicle_id,
                        Telemetry.speed_kmh,
                        Telemetry.lock_state,
                        Telemetry.accel_z,
                        Telemetry.tilt_deg,
                        Telemetry.battery_pct,
                        Telemetry.device_ts,
                        func.ST_Y(func.ST_GeomFromWKB(func.ST_AsBinary(Telemetry.location))),
                    )
                )
            ).all()
        by_vehicle = {r[0]: r for r in rows}
        assert len(by_vehicle) == 3
        for code, kind in TYPES.items():
            r = by_vehicle[vs[code].id]
            assert r[1] == 12.5 and r[2] == "locked" and r[3] == 9.8 and r[4] == 4.0
            assert r[6] == clock.now()
            assert abs(r[7] - 10.7041) < 1e-9
            # Xe đạp thường gửi pin cũng bị bỏ.
            assert r[5] == (None if kind == "bike" else 66)

        for code, kind in TYPES.items():
            v = await vehicle(sm, code)
            assert v.last_seen_at == clock.now()
            assert v.speed_kmh == 12.5 and v.lock_state == "locked"
            assert v.battery_pct == (100 if kind == "bike" else 66)

    run_db(body)


def test_ban_tin_sai_dinh_dang_hay_v_la_bi_bo_va_ghi_log(run_db, fake_clock, caplog) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        handle = telemetry_handler(sm)
        v = await vehicle(sm, "N-05")
        topic = device.telemetry_topic(v.device_code)
        caplog.set_level(logging.WARNING, logger="app.modules.fleet.device")
        await handle(topic, b"not json")
        await handle(topic, telemetry(clock.now(), v=2))
        await handle(topic, b'{"v": 1, "lat": 10.7}')
        await handle(topic, telemetry(clock.now(), lock="ajar"))
        # Mã thiết bị không có trong CSDL.
        await handle(device.telemetry_topic("dev-000000000000"), telemetry(clock.now()))
        async with sm() as s:
            n = (await s.execute(select(func.count()).select_from(Telemetry))).scalar_one()
        assert n == 0
        msgs = [r.getMessage() for r in caplog.records]
        assert msgs.count("device payload is not JSON") == 1
        assert msgs.count("device payload version unsupported") == 1
        assert msgs.count("device payload invalid") == 2
        assert msgs.count("telemetry from unknown device") == 1

    run_db(body)


def test_su_kien_thiet_bi_luu_trong_ban_tin_va_xe_tro_lai_sau_mat_ket_noi(
    run_db, fake_clock
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        handle = telemetry_handler(sm)
        v = await vehicle(sm, "N-05")
        topic = device.telemetry_topic(v.device_code)
        ev = {"kind": "hard_brake", "ts": "2026-01-01T00:00:00Z", "lat": 10.7, "lon": 106.6}
        await handle(topic, telemetry(clock.now(), events_=[ev]))
        async with sm() as s:
            stored = (await s.execute(select(Telemetry.events))).scalar_one()
        assert stored == [
            {"kind": "hard_brake", "ts": "2026-01-01T00:00:00Z", "lat": 10.7, "lon": 106.6}
        ]

        # Im 16 phút: mất kết nối; bản tin mới tới thì sẵn sàng lại.
        fake_clock.advance(timedelta(minutes=16))
        from app.modules.fleet import status

        async with sm() as s, s.begin():
            assert (await status.recompute_status(s, v.id)).value == "offline"
        await handle(topic, telemetry(clock.now()))
        assert (await vehicle(sm, "N-05")).status == "available"

    run_db(body)
