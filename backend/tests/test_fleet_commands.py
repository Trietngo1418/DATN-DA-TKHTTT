"""Lệnh xe có hạn 30 giây do server giữ (story 3.5; FR-40, AD-8, AD-3 `reconcile`).

Đồng hồ giả: không chờ 30 giây thật. MQTT thay bằng `RecordingPublisher`; ack đi qua đúng bộ xử lý
mà cầu nối MQTT dùng (`ack_handler`) với bytes như trên dây.
"""

import uuid
from collections.abc import Iterator
from datetime import timedelta

import pytest
from fleetutil import KEY, ack, api_client, collect_events, vehicle
from sqlalchemy import select, update

from app.core import clock
from app.core.enums import CommandKind, CommandPurpose
from app.core.errors import AppError
from app.integrations import mqtt as mqtt_port
from app.modules.fleet import commands, device, events, status
from app.modules.fleet.models import Vehicle, VehicleCommand
from app.modules.fleet.mqtt import ack_handler
from app.seed.catalog import seed_all


@pytest.fixture
def rec() -> Iterator[mqtt_port.RecordingPublisher]:
    r = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(r)
    yield r
    mqtt_port.set_publisher(None)


async def send(sm, code: str, kind: CommandKind, purpose=CommandPurpose.REMOTE) -> VehicleCommand:
    v = await vehicle(sm, code)
    async with sm() as s, s.begin():
        return await commands.send_command(s, v.id, kind, purpose)


async def get(sm, cid: uuid.UUID) -> VehicleCommand:
    async with sm() as s:
        return await s.get(VehicleCommand, cid)


def test_ghi_lenh_truoc_roi_moi_publish_cmd_qos1(run_db, fake_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        v = await vehicle(sm, "N-05")
        async with sm() as s, s.begin():
            c = await commands.send_command(s, v.id, CommandKind.UNLOCK, CommandPurpose.REMOTE)
            # Chưa commit: chưa publish gì.
            assert rec.messages == []
        [m] = rec.on(device.cmd_topic(v.device_code))
        assert m.qos == 1 and not m.retain
        body = m.json()
        assert body == {
            "v": 1,
            "cmd_id": str(c.id),
            "kind": "unlock",
            "issued_at": clock.now().isoformat(),
            "expires_at": (clock.now() + timedelta(seconds=30)).isoformat(),
        }
        stored = await get(sm, c.id)
        assert stored.status == "pending" and stored.deadline_at - stored.sent_at == timedelta(
            seconds=30
        )

        # Giao dịch hủy: không publish.
        async with sm() as s:
            await commands.send_command(s, v.id, CommandKind.BEEP, CommandPurpose.REMOTE)
            await s.rollback()
        assert len(rec.messages) == 1

    run_db(body)


def test_lenh_khoa_mo_thu_hai_tra_409_coi_khong_gioi_han(run_db, fake_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        first = await send(sm, "N-05", CommandKind.UNLOCK)
        for kind in (CommandKind.LOCK, CommandKind.UNLOCK):
            with pytest.raises(AppError) as e:
                await send(sm, "N-05", kind)
            assert e.value.status_code == 409 and e.value.code == "COMMAND_PENDING"
            assert e.value.details == {"command_id": str(first.id)}
        beeps = [await send(sm, "N-05", CommandKind.BEEP) for _ in range(3)]
        assert len({b.id for b in beeps}) == 3
        # Xe khác không bị ảnh hưởng.
        await send(sm, "N-06", CommandKind.LOCK)

        # Ràng buộc nằm ở CSDL: chèn thẳng cũng bị chặn.
        v = await vehicle(sm, "N-05")
        with pytest.raises(Exception, match="uq_vehicle_command_pending_lock"):
            async with sm() as s, s.begin():
                s.add(
                    VehicleCommand(
                        vehicle_id=v.id,
                        kind="lock",
                        purpose="remote",
                        status="pending",
                        sent_at=clock.now(),
                        deadline_at=clock.now() + timedelta(seconds=30),
                    )
                )

    run_db(body)


def test_ack_thanh_cong_mot_lan_ack_trung_bi_bo(run_db, fake_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        handle = ack_handler(sm)
        c = await send(sm, "N-05", CommandKind.UNLOCK)
        v = await vehicle(sm, "N-05")
        fake_clock.advance(timedelta(seconds=2))
        with collect_events() as got:
            await handle(device.ack_topic(v.device_code), ack(str(c.id), clock.now()))
            await handle(device.ack_topic(v.device_code), ack(str(c.id), clock.now()))
        done = [(n, p) for n, p in got if n.startswith("fleet.command_")]
        assert done == [
            (
                "fleet.command_succeeded",
                {
                    "id": str(c.id),
                    "vehicle_id": str(v.id),
                    "code": "N-05",
                    "kind": "unlock",
                    "purpose": "remote",
                    "status": "succeeded",
                    "at": clock.now().isoformat().replace("+00:00", "Z"),
                },
            )
        ]
        stored = await get(sm, c.id)
        assert stored.status == "succeeded" and stored.acked_at == clock.now()
        v = await vehicle(sm, "N-05")
        assert v.lock_state == "unlocked" and v.last_seen_at == clock.now()

        # Ack của Xe khác cho lệnh này, cmd_id lạ: bỏ.
        other = await vehicle(sm, "N-06")
        async with sm() as s, s.begin():
            msg = commands.AckIn.model_validate_json(ack(str(c.id), clock.now()))
            assert await commands.ingest_ack(s, other.device_code, msg) == "unknown"
            msg = commands.AckIn.model_validate_json(ack("khong-phai-uuid", clock.now()))
            assert await commands.ingest_ack(s, v.device_code, msg) == "unknown"

    run_db(body)


def test_thiet_bi_bao_khong_lam_duoc_thi_that_bai_ngay(run_db, fake_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        c = await send(sm, "N-05", CommandKind.LOCK)
        v = await vehicle(sm, "N-05")
        with collect_events() as got:
            await ack_handler(sm)(
                device.ack_topic(v.device_code), ack(str(c.id), clock.now(), ok=False)
            )
        assert [n for n, _ in got if n.startswith("fleet.command_")] == ["fleet.command_failed"]
        assert (await get(sm, c.id)).status == "failed"

    run_db(body)


def test_qua_30_giay_that_bai_ack_muon_chi_ghi_lai_va_khoa_bu(run_db, fake_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        unlock = await send(sm, "N-05", CommandKind.UNLOCK)
        lock = await send(sm, "N-06", CommandKind.LOCK)
        v5, v6 = await vehicle(sm, "N-05"), await vehicle(sm, "N-06")

        fake_clock.advance(timedelta(seconds=30))
        async with sm() as s, s.begin():
            assert await commands.expire_overdue(s) == 0
        fake_clock.advance(timedelta(seconds=1))
        with collect_events() as got:
            async with sm() as s, s.begin():
                assert await commands.expire_overdue(s) == 2
        failed = {p["id"] for n, p in got if n == "fleet.command_failed"}
        assert failed == {str(unlock.id), str(lock.id)}
        assert (await get(sm, unlock.id)).status == "failed"

        # Ack mở tới muộn: chỉ ghi late_ack_at, kết quả giữ thất bại, gửi ngay lệnh khóa bù.
        rec.messages.clear()
        fake_clock.advance(timedelta(seconds=4))
        handle = ack_handler(sm)
        with collect_events() as got:
            await handle(device.ack_topic(v5.device_code), ack(str(unlock.id), clock.now()))
            await handle(device.ack_topic(v6.device_code), ack(str(lock.id), clock.now()))
        assert not [n for n, _ in got if n.startswith("fleet.command_")]
        late = await get(sm, unlock.id)
        assert late.status == "failed" and late.late_ack_at == clock.now()
        assert late.acked_at is None
        assert (await get(sm, lock.id)).late_ack_at == clock.now()
        [m] = rec.messages
        assert m.topic == device.cmd_topic(v5.device_code) and m.json()["kind"] == "lock"
        async with sm() as s:
            comp = (
                await s.execute(
                    select(VehicleCommand).where(VehicleCommand.id == uuid.UUID(m.json()["cmd_id"]))
                )
            ).scalar_one()
        assert comp.purpose == "compensate" and comp.status == "pending"

        # Ack muộn gửi lại lần nữa: không khóa bù thêm.
        await handle(device.ack_topic(v5.device_code), ack(str(unlock.id), clock.now()))
        assert len(rec.messages) == 1

    run_db(body)


def test_lenh_mo_chuyen_dang_cho_la_dang_chay_callback_chay_trong_giao_dich(
    run_db, fake_clock, rec, monkeypatch
) -> None:
    seen: list[tuple[str, str, bool]] = []

    async def on_trip_start(session, r: commands.CommandResult) -> None:
        # Trong cùng giao dịch với việc đổi trạng thái lệnh (AD-3).
        st = await session.scalar(select(VehicleCommand.status).where(VehicleCommand.id == r.id))
        seen.append((r.purpose.value, r.status.value, st == r.status.value))

    monkeypatch.setattr(commands, "_callbacks", {})
    commands.register_callback(CommandPurpose.TRIP_START, on_trip_start)

    async def body(sm):
        await seed_all(sm, KEY)
        c = await send(sm, "N-05", CommandKind.UNLOCK, CommandPurpose.TRIP_START)
        assert (await vehicle(sm, "N-05")).status == "in_trip"
        fake_clock.advance(timedelta(seconds=31))
        async with sm() as s, s.begin():
            await commands.expire_overdue(s)
        assert seen == [("trip_start", "failed", True)]
        assert (await vehicle(sm, "N-05")).status == "available"

        c = await send(sm, "N-07", CommandKind.UNLOCK, CommandPurpose.TRIP_START)
        v = await vehicle(sm, "N-07")
        await ack_handler(sm)(device.ack_topic(v.device_code), ack(str(c.id), clock.now()))
        assert seen[-1] == ("trip_start", "succeeded", True)

    run_db(body)


def test_reconcile_dong_lenh_qua_han_va_khoa_bu_xe_mo_khong_co_chuyen(
    run_db, fake_clock, rec, monkeypatch
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        codes = ("N-05", "N-06", "N-07", "N-08")
        async with sm() as s, s.begin():
            await s.execute(
                update(Vehicle).where(Vehicle.code.in_(codes)).values(lock_state="unlocked")
            )
        old = await send(sm, "N-09", CommandKind.LOCK)
        await send(sm, "N-07", CommandKind.LOCK)
        fake_clock.advance(timedelta(seconds=20))
        beep = await send(sm, "N-07", CommandKind.BEEP)
        v6 = await vehicle(sm, "N-06")

        async def has_trip(_s, vid) -> bool:
            return vid == v6.id

        monkeypatch.setattr(status, "_trip_sources", [has_trip])
        fake_clock.advance(timedelta(seconds=15))
        rec.messages.clear()
        async with sm() as s, s.begin():
            result = await commands.reconcile(s)
        # Lệnh khóa của N-09, N-07 quá hạn (còi của N-07 còn hạn); N-05, N-07, N-08 mở mà không
        # có Chuyến nên được khóa bù; N-06 có Chuyến.
        assert result == commands.ReconcileResult(expired=2, compensated=3)
        assert (await get(sm, old.id)).status == "failed"
        assert (await get(sm, beep.id)).status == "pending"
        locked = {m.topic for m in rec.messages if m.json()["kind"] == "lock"}
        want = {
            device.cmd_topic((await vehicle(sm, c)).device_code) for c in ("N-05", "N-07", "N-08")
        }
        assert want <= locked
        assert device.cmd_topic(v6.device_code) not in locked

    run_db(body)


def test_api_gui_lenh_202_hoi_lai_trang_thai_409_404(run_db, fake_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        v = await vehicle(sm, "N-05")
        async with api_client(sm) as client:
            r = await client.post(f"/api/v1/staff/vehicles/{v.id}/commands", json={"kind": "lock"})
            assert r.status_code == 202, r.text
            out = r.json()
            assert out["status"] == "pending" and out["vehicle_code"] == "N-05"
            assert out["purpose"] == "remote" and out["kind"] == "lock"
            assert rec.on(device.cmd_topic(v.device_code))

            r = await client.post(f"/api/v1/staff/vehicles/{v.id}/commands", json={"kind": "lock"})
            assert r.status_code == 409
            assert r.json()["error"]["code"] == "COMMAND_PENDING"
            assert r.json()["error"]["details"]["command_id"] == out["id"]

            r = await client.get(f"/api/v1/staff/commands/{out['id']}")
            assert r.status_code == 200 and r.json()["status"] == "pending"

            await ack_handler(sm)(
                device.ack_topic(v.device_code), ack(out["id"], clock.now(), lock="locked")
            )
            r = await client.get(f"/api/v1/staff/commands/{out['id']}")
            assert r.json()["status"] == "succeeded" and r.json()["acked_at"]

            r = await client.post(f"/api/v1/staff/vehicles/{v.id}/commands", json={"kind": "fly"})
            assert r.status_code == 422
            r = await client.post(
                f"/api/v1/staff/vehicles/{uuid.uuid4()}/commands", json={"kind": "beep"}
            )
            assert r.status_code == 404 and r.json()["error"]["code"] == "VEHICLE_NOT_FOUND"
            r = await client.get(f"/api/v1/staff/commands/{uuid.uuid4()}")
            assert r.status_code == 404 and r.json()["error"]["code"] == "COMMAND_NOT_FOUND"

            # Hết 30 giây không có ack: hỏi lại thấy thất bại.
            r = await client.post(f"/api/v1/staff/vehicles/{v.id}/commands", json={"kind": "beep"})
            fake_clock.advance(timedelta(seconds=31))
            async with sm() as s, s.begin():
                await commands.expire_overdue(s)
            r = await client.get(f"/api/v1/staff/commands/{r.json()['id']}")
            assert r.json()["status"] == "failed"

    run_db(body)


def test_su_kien_khong_chay_khi_nha_hay_lui_savepoint(run_db) -> None:
    async def body(sm):
        got: list[str] = []
        async with sm() as s, s.begin():
            events.after_commit(s, lambda: got.append("outer"))
            async with s.begin_nested():
                events.after_commit(s, lambda: got.append("inner"))
            assert got == []
            try:
                async with s.begin_nested():
                    raise RuntimeError
            except RuntimeError:
                pass
            assert got == []
        assert got == ["outer", "inner"]

        async with sm() as s:
            events.after_commit(s, lambda: got.append("rolled back"))
            await s.rollback()
        async with sm() as s, s.begin():
            pass
        assert got == ["outer", "inner"]

    run_db(body)


def test_ket_qua_lenh_toi_sse_nhan_vien_va_nguoi_thue_cua_lenh_chuyen(
    run_db, fake_clock, rec
) -> None:
    got: list[events.Event] = []
    off = events.subscribe(
        "fleet.*", lambda e: got.append(e) if e.name.startswith("fleet.command_") else None
    )

    async def body(sm):
        await seed_all(sm, KEY)
        renter = uuid.uuid4()
        for code, purpose in (("N-05", CommandPurpose.TRIP_START), ("N-06", CommandPurpose.REMOTE)):
            v = await vehicle(sm, code)
            async with sm() as s, s.begin():
                c = await commands.send_command(
                    s, v.id, CommandKind.UNLOCK, purpose, requested_by=renter
                )
            await ack_handler(sm)(device.ack_topic(v.device_code), ack(str(c.id), clock.now()))

    try:
        run_db(body)
    finally:
        off()
    trip, remote = got
    assert trip.staff and trip.to_sse and trip.renter_id is not None
    assert remote.staff and remote.renter_id is None
    assert trip.data.purpose == "trip_start" and remote.data.code == "N-06"


def test_bus_chung_khong_phat_khi_nha_savepoint(run_db) -> None:
    from app.core import events as bus

    seen: list[str] = []
    off = bus.subscribe("fleet.catalog_changed", lambda e: seen.append(e.name))

    async def body(sm):
        async with sm() as s, s.begin():
            events.emit(
                s, events.Event("fleet.catalog_changed", events.CatalogChanged(at=clock.now()))
            )
            async with s.begin_nested():
                pass
            assert seen == []
        assert seen == ["fleet.catalog_changed"]

    try:
        run_db(body)
    finally:
        off()
