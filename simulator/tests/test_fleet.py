import asyncio
import json
from datetime import timedelta
from typing import Any

from conftest import KEY, KTX, T0, cmd, config

from sim import contract
from sim.fleet import Fleet

TYPES = ["e_scooter"] * 30 + ["e_bike"] * 15 + ["bike"] * 5


def fleet_msg(n: int = 50, offset: int = 0) -> dict[str, Any]:
    return {
        "v": 1,
        "at": "2026-01-01T00:00:00Z",
        "vehicles": [
            {
                "code": f"N-{i + 1:02d}",
                "device_code": f"dev-{i + 1:012x}",
                "vehicle_type": TYPES[i % 50],
                "lat": KTX[1],
                "lon": KTX[0],
                "battery_pct": None if TYPES[i % 50] == "bike" else 90,
            }
            for i in range(offset, offset + n)
        ],
    }


class FakeLink:
    instances: list["FakeLink"] = []

    def __init__(self, loop, **kw: Any) -> None:
        self.kw = kw
        self.connected = False
        self.started = self.stopped = False
        self.sent: list[tuple[str, dict[str, Any], int]] = []
        FakeLink.instances.append(self)

    def start(self) -> None:
        self.started = True
        self.connected = True
        if "on_connect" in self.kw:
            self.kw["on_connect"]()

    def stop(self) -> None:
        self.stopped = True
        self.connected = False

    def publish(self, topic: str, payload: dict[str, Any], *, qos: int = 0) -> bool:
        if not self.connected:
            return False
        self.sent.append((topic, payload, qos))
        return True


class Clock:
    def __init__(self) -> None:
        self.now = T0

    def __call__(self):
        return self.now


def make_fleet(routes, **cfg: Any) -> tuple[Fleet, Clock]:
    FakeLink.instances = []
    clock = Clock()
    f = Fleet(config(**cfg), routes, clock=clock, device_link=FakeLink, control_link=FakeLink)
    return f, clock


async def start(f: Fleet) -> None:
    f._loop = asyncio.get_running_loop()
    await f._start_pending()


def test_nhan_danh_sach_tu_tinh_khoa_va_noi_du_50_xe(routes) -> None:
    async def main() -> None:
        f, clock = make_fleet(routes)
        f.on_control(contract.FLEET_TOPIC, json.dumps(fleet_msg()).encode())
        await start(f)
        assert len(f.vehicles) == 50 and len(f.links) == 50
        link = f.links["N-07"]
        dev = f.vehicles["N-07"].device_code
        assert link.kw["device_code"] == dev
        assert link.kw["secret"] == contract.device_secret(KEY, dev)
        sent = f.tick(clock.now)
        assert sent == 50
        topics = {t for link in f.links.values() for t, _, _ in link.sent}
        assert len(topics) == 50 and all(t.endswith("/telemetry") for t in topics)
        # 5 phút sau mỗi Xe gửi thêm đúng một bản tin.
        for s in range(1, 301):
            clock.now = T0 + timedelta(seconds=s)
            f.tick(clock.now)
        assert all(len(link.sent) == 2 for link in f.links.values())

    asyncio.run(main())


def test_xe_moi_them_luc_chay_duoc_nhan_xe_bi_bot_thi_ngat(routes) -> None:
    async def main() -> None:
        f, _ = make_fleet(routes)
        f.apply_fleet(fleet_msg(50))
        await start(f)
        n01 = f.vehicles["N-01"]
        added, removed = f.apply_fleet(fleet_msg(50, offset=1))
        await start(f)
        await asyncio.gather(*list(f._bg))
        assert added == ["N-51"] and removed == ["N-01"]
        assert "N-51" in f.links and f.links["N-51"].started
        assert all(
            link.stopped
            for link in FakeLink.instances
            if link.kw.get("device_code") == n01.device_code
        )
        # Xe giữ nguyên trạng thái khi danh sách phát lại.
        keep = f.vehicles["N-02"]
        f.apply_fleet(fleet_msg(50, offset=1))
        assert f.vehicles["N-02"] is keep

    asyncio.run(main())


def test_loc_sim_only_va_bo_muc_sai(routes) -> None:
    f, _ = make_fleet(routes, only=frozenset({"N-01", "N-02"}))
    msg = fleet_msg(3)
    msg["vehicles"][1]["device_code"] = "khong-hop-le"
    msg["vehicles"].append({"code": "N-01", "vehicle_type": "tank"})
    f.apply_fleet(msg)
    assert list(f.vehicles) == ["N-01"]
    f.on_control(contract.FLEET_TOPIC, b"rac")
    f.on_control(contract.FLEET_TOPIC, b'{"v":9,"vehicles":[]}')
    assert list(f.vehicles) == ["N-01"]


def test_lenh_mo_khoa_tra_ack_qos1_roi_xe_chay(routes) -> None:
    async def main() -> None:
        f, clock = make_fleet(routes)
        f.apply_fleet(fleet_msg(1))
        await start(f)
        f.tick(clock.now)
        link = f.links["N-01"]
        link.kw["on_cmd"](cmd("unlock", T0, cmd_id="u-1"))
        dev = f.vehicles["N-01"].device_code
        topic, ack, qos = link.sent[-1]
        assert topic == contract.ack_topic(dev) and qos == 1
        assert ack["cmd_id"] == "u-1" and ack["lock"] == "unlocked"
        for s in range(1, 31):
            clock.now = T0 + timedelta(seconds=s)
            f.tick(clock.now)
        tele = [p for t, p, _ in link.sent if t.endswith("/telemetry")]
        assert tele[-1]["lock"] == "unlocked" and tele[-1]["speed_kmh"] > 2

    asyncio.run(main())


def test_bao_trang_thai_len_sim_status(routes) -> None:
    async def main() -> None:
        f, clock = make_fleet(routes)
        f.control = FakeLink(None)
        f.control.start()
        f.apply_fleet(fleet_msg(3))
        await start(f)
        f._report(clock.now)
        f._report(clock.now + timedelta(seconds=5))
        f._report(clock.now + timedelta(seconds=10))
        assert [t for t, _, _ in f.control.sent] == [contract.STATUS_TOPIC] * 2
        assert f.control.sent[0][1] | {"at": None} == {
            "v": 1,
            "at": None,
            "vehicles": 3,
            "connected": 3,
            "moving": 0,
            "active": {},
        }

    asyncio.run(main())
