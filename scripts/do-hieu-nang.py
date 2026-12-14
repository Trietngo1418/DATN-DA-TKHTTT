#!/usr/bin/env python3
"""Đo ba mốc hiệu năng phía server trên stack đang chạy (story 15.1): NFR-03, NFR-07, NFR-08.

- NFR-03: thời gian phản hồi `POST /me/unlocks` và `POST /me/trips/current/end` (không tính chờ
  Xe xác nhận lệnh; thời gian chờ đó in riêng để tham khảo).
- NFR-07: độ trễ từ lúc Xe gửi bản tin tới lúc bản tin tới luồng SSE của nhân viên.
- NFR-08: thời gian các API của dashboard (Báo cáo vận hành, doanh thu, hành vi, dự báo, đội xe).

Chạy bằng tài khoản mẫu: Người thuê `lananh.nguyen@st.ueh.edu.vn` đi vài Chuyến ngắn trên một
scooter điện đang rảnh (mỗi Chuyến trừ phí mở khóa), nhân viên `vanhanh@ueh.edu.vn` nghe luồng SSE,
`quantri@ueh.edu.vn` gọi API báo cáo. Mật khẩu lấy từ biến môi trường `DEMO_PASSWORD`, mặc định
là mật khẩu mẫu `ueh-demo-2026`. Cần httpx, có sẵn trong môi trường backend:

    cd backend && uv run python ../scripts/do-hieu-nang.py --base http://localhost:8080

Mỗi lần đo để lại dữ liệu thật: 5 Chuyến, giao dịch Ví, thông báo của Người thuê mẫu, và các
Chuyến này vào số liệu báo cáo của ngày đo. Nên đo trên một stack thử, không trên stack sắp demo.

Thoát mã 1 khi có mốc trượt hoặc không đo được.
"""

import argparse
import asyncio
import json
import os
import statistics
import sys
import time
from datetime import UTC, date, datetime, timedelta

import httpx

RENTER = "lananh.nguyen@st.ueh.edu.vn"
OPERATOR = "vanhanh@ueh.edu.vn"
ADMIN = "quantri@ueh.edu.vn"
LIMIT_03, LIMIT_07, LIMIT_08 = 2.0, 10.0, 3.0


def say(*a: object) -> None:
    print(*a, flush=True)


async def login(c: httpx.AsyncClient, email: str, password: str) -> None:
    r = await c.post("/api/v1/auth/login", json={"email": email, "password": password})
    if r.status_code != 200:
        raise SystemExit(
            f"đăng nhập {email} không được ({r.status_code}); chạy seed-accounts trước"
        )
    c.headers["Authorization"] = f"Bearer {r.json()['access_token']}"


async def wait_cmd(c: httpx.AsyncClient, kind: str, cid: str) -> tuple[float, str]:
    t0 = time.perf_counter()
    while time.perf_counter() - t0 < 30:
        s = (await c.get(f"/api/v1/me/{kind}/{cid}")).json().get("status")
        if s not in ("pending", "sent", None):
            return time.perf_counter() - t0, s
        await asyncio.sleep(0.2)
    return time.perf_counter() - t0, "hết giờ"


def summary(xs: list[float]) -> str:
    if not xs:
        return "không có mẫu"
    xs = sorted(xs)
    p95 = xs[min(len(xs) - 1, round(0.95 * (len(xs) - 1)))]
    med, top = statistics.median(xs) * 1000, xs[-1] * 1000
    return f"n={len(xs)}, trung vị {med:.0f} ms, p95 {p95 * 1000:.0f} ms, lớn nhất {top:.0f} ms"


Row = tuple[str, list[float], float, str | None]  # tên, mẫu (giây), ngưỡng, lý do không đo được


async def end_open_trip(c: httpx.AsyncClient) -> None:
    """Lệnh đo dừng giữa chừng: kết thúc Chuyến còn mở của Người thuê mẫu cho khỏi tính cước."""
    if (await c.get("/api/v1/me/trips/current")).status_code != 200:
        return
    r = await c.post("/api/v1/me/trips/current/end")
    if r.status_code == 202:
        _, s = await wait_cmd(c, "trip-ends", r.json()["command_id"])
        if s == "succeeded":
            say(f"  đã kết thúc Chuyến còn mở của {RENTER}")
            return
    say(f"  {RENTER} còn một Chuyến đang mở: đăng nhập app và bấm Kết thúc chuyến")


async def pick_vehicle(c: httpx.AsyncClient) -> str:
    """Scooter điện đang rảnh, đỗ trong bãi, pin đủ thuê, không có Báo hỏng nặng; pin cao nhất."""
    m = (await c.get("/api/v1/public/map")).json()
    free = [
        v
        for v in m.get("vehicles", [])
        if v["status"] == "available"
        and v["vehicle_type"] == "e_scooter"
        and v.get("station_id")
        and (v.get("battery_pct") or 0) >= 30
        and not v.get("damage_major")
    ]
    if not free:
        raise SystemExit("không có scooter điện nào đang rảnh, trong bãi, pin từ 30% để đo")
    return max(free, key=lambda v: v["battery_pct"])["code"]


async def nfr03(base: str, pw: str, vehicle: str | None, rounds: int) -> list[Row]:
    unlock, end, ack_open, ack_lock = [], [], [], []
    async with httpx.AsyncClient(base_url=base, timeout=30) as c:
        await login(c, RENTER, pw)
        if (await c.get("/api/v1/me/trips/current")).status_code == 200:
            raise SystemExit(f"{RENTER} đang có Chuyến; kết thúc Chuyến đó rồi đo lại")
        if (await c.get("/api/v1/me/reservations/current")).status_code == 200:
            raise SystemExit(f"{RENTER} đang giữ Xe; hủy giữ rồi đo lại")
        vehicle = vehicle or await pick_vehicle(c)
        say(f"NFR-03: {rounds} Chuyến ngắn trên {vehicle}")
        try:
            for i in range(rounds):
                t = time.perf_counter()
                r = await c.post("/api/v1/me/unlocks", json={"vehicle_code": vehicle})
                unlock.append(time.perf_counter() - t)
                if r.status_code != 202:
                    raise SystemExit(f"mở khóa {vehicle}: {r.status_code} {r.text[:300]}")
                dt, s = await wait_cmd(c, "unlocks", r.json()["command_id"])
                ack_open.append(dt)
                if s != "succeeded":
                    raise SystemExit(f"lệnh mở {vehicle}: {s}")
                t = time.perf_counter()
                r = await c.post("/api/v1/me/trips/current/end")
                end.append(time.perf_counter() - t)
                if r.status_code != 202:
                    raise SystemExit(f"kết thúc Chuyến: {r.status_code} {r.text[:300]}")
                dt, s = await wait_cmd(c, "trip-ends", r.json()["command_id"])
                ack_lock.append(dt)
                if s != "succeeded":
                    raise SystemExit(f"lệnh khóa {vehicle}: {s}")
                say(
                    f"  vòng {i + 1}: mở {unlock[-1] * 1000:.0f} ms,"
                    f" kết thúc {end[-1] * 1000:.0f} ms"
                )
        finally:
            await end_open_trip(c)
    say(f"  chờ Xe xác nhận mở: {summary(ack_open)}")
    say(f"  chờ Xe xác nhận khóa: {summary(ack_lock)}")
    return [
        ("NFR-03 mở khóa (POST /me/unlocks)", unlock, LIMIT_03, None),
        ("NFR-03 kết thúc Chuyến (POST /me/trips/current/end)", end, LIMIT_03, None),
    ]


def _ts(v: str) -> datetime:
    return datetime.fromisoformat(v)


async def nfr07(base: str, pw: str, listen: int) -> list[Row]:
    """Độ trễ = (server nhận - Xe gửi) + (máy đo nhận - server nhận). Vế đầu cùng đồng hồ máy ảo
    Docker; vế sau so đồng hồ máy đo với máy ảo, lệch quá 2 giây thì báo không đo được."""
    ingest: list[float] = []
    deliver: list[float] = []
    codes: set[str] = set()
    say(f"NFR-07: nghe luồng SSE {listen} giây")
    async with httpx.AsyncClient(base_url=base, timeout=httpx.Timeout(10, read=listen + 30)) as c:
        await login(c, OPERATOR, pw)
        stop = time.monotonic() + listen
        try:
            async with c.stream(
                "GET", "/api/v1/stream", headers={"Accept": "text/event-stream"}
            ) as s:
                name = None
                async for line in s.aiter_lines():
                    if time.monotonic() > stop:
                        break
                    if not line:
                        name = None
                    elif line.startswith("event:"):
                        name = line[6:].strip()
                    elif line.startswith("data:") and name == "fleet.telemetry_received":
                        d = json.loads(line[5:])
                        codes.add(d["code"])
                        ingest.append((_ts(d["at"]) - _ts(d["device_ts"])).total_seconds())
                        deliver.append((datetime.now(UTC) - _ts(d["at"])).total_seconds())
        except httpx.ReadTimeout:
            say("  luồng SSE im lặng quá lâu")
    say(f"  {len(ingest)} bản tin từ {len(codes)} Xe")
    say(f"  Xe gửi → server nhận: {summary(ingest)}")
    say(f"  server nhận → máy đo nhận: {summary(deliver)}")
    problem = None
    if deliver and not (min(deliver) >= -0.5 and max(deliver) <= 2.0):
        problem = (
            "đồng hồ máy đo lệch với máy ảo Docker, không đo được (khởi động lại Docker Desktop)"
        )
    total = [a + b for a, b in zip(ingest, deliver, strict=True)]
    return [("NFR-07 Xe gửi bản tin → luồng SSE nhân viên", total, LIMIT_07, problem)]


async def nfr08(base: str, pw: str) -> list[Row]:
    today = date.today()
    span = {"start": (today - timedelta(days=59)).isoformat(), "end": today.isoformat()}
    urls = [
        ("reports/operations", span),
        ("reports/revenue", span),
        ("reports/behavior", {}),
        ("forecasts", {}),
        ("behavior-clusters", {}),
        ("fleet", {}),
        ("monitor-strip", {}),
    ]
    out: list[Row] = []
    say("NFR-08: API dashboard, mỗi API 5 lần, báo cáo 60 ngày gần nhất")
    async with httpx.AsyncClient(base_url=base, timeout=30) as c:
        await login(c, ADMIN, pw)
        for name, params in urls:
            xs = []
            for _ in range(5):
                t = time.perf_counter()
                r = await c.get(f"/api/v1/staff/{name}", params=params)
                xs.append(time.perf_counter() - t)
                if r.status_code != 200:
                    raise SystemExit(f"{name}: {r.status_code} {r.text[:300]}")
            if name == "reports/operations":
                say(f"  báo cáo vận hành tính trên {r.json().get('trips')} Chuyến")
            out.append((f"NFR-08 GET /staff/{name}", xs, LIMIT_08, None))
    return out


async def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--base", default="http://localhost:8080", help="địa chỉ web (Caddy) của stack")
    ap.add_argument("--vehicle", help="mã scooter điện để đo NFR-03; bỏ trống thì tự chọn")
    ap.add_argument("--rounds", type=int, default=5)
    ap.add_argument("--listen", type=int, default=60, help="số giây nghe luồng SSE cho NFR-07")
    a = ap.parse_args()
    pw = os.environ.get("DEMO_PASSWORD", "ueh-demo-2026")
    rows = await nfr08(a.base, pw)
    rows += await nfr03(a.base, pw, a.vehicle, a.rounds)
    rows += await nfr07(a.base, pw, a.listen)
    say("\n| Mốc | Kết quả | Ngưỡng | Đạt |\n| --- | --- | --- | --- |")
    ok = True
    for name, xs, limit, problem in rows:
        passed = problem is None and bool(xs) and max(xs) <= limit
        ok &= passed
        result = problem or summary(xs)
        say(f"| {name} | {result} | ≤ {limit:g} giây | {'đạt' if passed else 'trượt'} |")
    return 0 if ok else 1


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    sys.exit(asyncio.run(main()))
