"""Khởi tạo stack demo bằng một lệnh (đợt sẵn sàng demo, AD-29, AD-22).

`demo-init` đưa một CSDL mới tinh tới trạng thái trình diễn được, chạy lại nhiều lần vẫn an toàn:

1. `alembic upgrade head`.
2. `seed-catalog --if-empty`: 3 Cơ sở, 6 Bãi xe, 50 Xe; CSDL đã có danh mục thì bỏ qua.
3. `seed-accounts`: tài khoản mẫu ba vai trò; tài khoản đã có (kể cả đã đổi mật khẩu) giữ nguyên.
4. `seed-history --demo` hồ sơ `ml`: lịch sử `hist_*` 9 tuần cho học máy, ghi đè, cùng ngày thì ra
   cùng dữ liệu; `--demo` thêm nhóm "tan lớp ở tòa N1" để dự báo báo thiếu xe lúc 16–17 giờ.
5. `seed-trips --demo` (B0): Chuyến mẫu 63 ngày và một tuần vận hành từ cùng trình sinh, cùng seed
   và ngày với bước 4. Chạy lại cùng ngày thì không đổi gì; mẫu cũ của ngày khác (hay của lệnh
   trước B0) thì xóa dữ liệu mẫu rồi ghi lại, như `seed-trips --reset`. Dữ liệu người dùng tạo
   giữ nguyên.
6. Huấn luyện đủ sáu mô hình (`range`, `anomaly`, `risk`, `forecast`, `cluster`, `riding`), mỗi mô
   hình một dòng `model_run` mới; màn hình và bước chấm của `alerts.scan` dùng lần
   chạy thành công mới nhất.

`demo-check` kiểm trên stack đang chạy (api có lịch chạy, Trình giả lập đã nối): gửi kịch bản "đổ
xe" cho một Xe ảo qua đúng API của màn Trình giả lập, chờ bản tin đổ nghiêng của Xe đó tới và Cảnh
báo `fall` do mô hình bất thường mở, rồi gửi "về bình thường".

Cả hai chạy ngoài tiến trình api (`docker compose exec api python -m app.cli demo-init`), giống các
lệnh seed khác (AD-30): job Cảnh báo, SSE không chạy trong tiến trình này.
"""

import asyncio
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    import httpx

ML_ORDER = ("range", "anomaly", "risk", "forecast", "cluster", "riding")
# Xe đỗ gửi bản tin 5 phút/lần (FR-39); chờ Xe ảo nối broker tối đa 90 giây.
FRESH = timedelta(minutes=6)
READY_WAIT = 90
POLL_S = 5
# Kịch bản "đổ xe" của Trình giả lập gửi góc nghiêng 85 độ; Xe đỗ bình thường nghiêng vài độ.
FALLEN_TILT = 80.0
BACKEND = Path(__file__).resolve().parents[1]


def _say(msg: str) -> None:
    print(f"demo-init: {msg}", flush=True)


def _check(msg: str, *, err: bool = False) -> None:
    print(f"demo-check: {msg}", file=sys.stderr if err else sys.stdout, flush=True)


def migrate() -> None:
    from alembic import command
    from alembic.config import Config

    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.attributes["configure_logger"] = False
    command.upgrade(cfg, "head")


def seed_demo_trips(*, refresh: bool) -> int:
    """`seed-trips --demo` cùng seed, ngày với `seed-history` của bước 4. Trả mã thoát.

    Mẫu đang có của lần chạy khác (`SeedConflict`) thì ghi lại với `reset`: cả lần xóa và lần ghi
    nằm trong một giao dịch, lỗi giữa chừng thì CSDL giữ nguyên mẫu cũ.
    """
    from app.core.db import dispose_engine, get_sessionmaker
    from app.seed import trips

    async def run(reset: bool) -> dict[str, int]:
        try:
            async with get_sessionmaker()() as session, session.begin():
                return await trips.seed_trips(session, demo=True, reset=reset)
        finally:
            await dispose_engine()

    try:
        try:
            out = asyncio.run(run(refresh))
        except trips.SeedConflict:
            _say("Chuyến mẫu đang có là của lần chạy khác: xóa dữ liệu mẫu cũ rồi ghi lại")
            out = asyncio.run(run(True))
    except (trips.CatalogMissing, ValueError) as e:
        _say(f"Chuyến mẫu lỗi: {e}")
        return 1
    if out.get("trips", 0) == 0:
        _say(f"đã có {out.get('skipped', 0)} Chuyến mẫu của hôm nay, không đổi gì")
    else:
        wiped = f", xóa {out['wiped']} Chuyến mẫu cũ" if out.get("wiped") else ""
        _say(f"thêm {out['trips']} Chuyến mẫu{wiped}")
    return 0


async def train_all(stamp: str) -> list[tuple[str, str, str]]:
    """Huấn luyện lần lượt sáu mô hình trong một vòng asyncio. Trả (mô hình, run_id, trạng thái)."""
    from app.core.db import dispose_engine, get_sessionmaker
    from app.ml.runner import run_model, shutdown_executor

    out = []
    try:
        for name in ML_ORDER:
            t0 = time.perf_counter()
            run_id = f"init-{name}-{stamp}"
            record = await run_model(
                name, run_id=run_id, trigger="cli", sessionmaker=get_sessionmaker()
            )
            took = time.perf_counter() - t0
            detail = record.status if record.error is None else f"{record.status}: {record.error}"
            _say(f"mô hình {name}: {detail} ({took:.0f} giây, run_id {run_id})")
            out.append((name, run_id, record.status))
    finally:
        shutdown_executor()
        await dispose_engine()
    return out


def run_init(*, trips: bool, history: bool, models: bool, refresh_trips: bool = False) -> int:
    from app import cli

    t0 = time.perf_counter()
    _say("1/6 nâng lược đồ CSDL (alembic upgrade head)")
    migrate()
    _say("2/6 danh mục")
    cli.seed_catalog(if_empty=True)
    _say("3/6 tài khoản mẫu")
    cli.seed_accounts()
    if history:
        _say("4/6 lịch sử cho học máy (hồ sơ ml, kịch bản demo)")
        cli.seed_history("ml", None, None, True)
    else:
        _say("4/6 bỏ qua lịch sử (--skip-history)")
    if trips:
        _say("5/6 Chuyến mẫu và một tuần vận hành" + (" (ghi lại)" if refresh_trips else ""))
        if seed_demo_trips(refresh=refresh_trips) != 0:
            return 1
    else:
        _say("5/6 bỏ qua Chuyến mẫu (--skip-trips)")
    failed: list[str] = []
    if models:
        _say("6/6 huấn luyện sáu mô hình học máy")
        from app.core import clock

        stamp = clock.now().strftime("%Y%m%d%H%M%S")
        results = asyncio.run(train_all(stamp))
        failed = [name for name, _, status in results if status != "succeeded"]
    else:
        _say("6/6 bỏ qua huấn luyện (--skip-models)")
    took = time.perf_counter() - t0
    if failed:
        _say(f"xong sau {took:.0f} giây nhưng mô hình lỗi: {', '.join(failed)}")
        return 1
    _say(f"xong sau {took:.0f} giây; kiểm cảnh báo đổ xe: python -m app.cli demo-check")
    return 0


# --- Kiểm kịch bản đổ xe -----------------------------------------------------------------------


async def _bearer(c: "httpx.AsyncClient") -> str:
    """Token Quản trị viên để gọi API của màn Trình giả lập.

    Có `JWT_SECRET` thì ký thẳng: lệnh này và api dùng chung khóa. Không có (hồ sơ dev) thì mỗi
    tiến trình api tự sinh khóa riêng, token ký ở đây bị từ chối; khi đó đăng nhập tài khoản mẫu
    `quantri@ueh.edu.vn` qua API.
    """
    from app.core.config import get_settings
    from app.seed.accounts import SAMPLE_ACCOUNTS, SAMPLE_PASSWORD

    if get_settings().jwt_secret:
        return await _admin_token()
    email = next(a.email for a in SAMPLE_ACCOUNTS if a.role == "admin")
    r = await c.post("/api/v1/auth/login", json={"email": email, "password": SAMPLE_PASSWORD})
    if r.status_code != 200:
        raise SystemExit(
            f"demo-check: không đăng nhập được {email} bằng mật khẩu mẫu ({r.status_code}); "
            "đặt JWT_SECRET trong .env rồi dựng lại api, hoặc trả lại mật khẩu mẫu"
        )
    return r.json()["access_token"]


async def _admin_token() -> str:
    from sqlalchemy import select

    from app.core import security
    from app.core.db import get_sessionmaker
    from app.core.enums import UserRole
    from app.modules.accounts.models import UserAccount

    async with get_sessionmaker()() as s:
        user = (
            await s.execute(
                select(UserAccount)
                .where(UserAccount.role == UserRole.ADMIN.value, UserAccount.status == "active")
                .order_by(UserAccount.email)
                .limit(1)
            )
        ).scalar_one_or_none()
    if user is None:
        raise SystemExit("demo-check: không có tài khoản Quản trị viên đang hoạt động")
    return security.create_token(user.id, user.role, user.token_version).token


async def _pick_vehicle(code: str | None, busy: set[str]) -> tuple[str, str] | None:
    """Xe ảo để thử: theo mã nếu có, không thì Xe sẵn sàng đầu tiên theo mã mà không đang chạy kịch
    bản nào. Xe phải có bản tin trong `FRESH` vừa qua (Xe đỗ gửi 5 phút/lần): Trình giả lập báo
    tin được mà Xe bị EMQX từ chối thì kịch bản không tới Xe. Chưa có Xe như vậy thì trả None."""
    from sqlalchemy import select

    from app.core import clock
    from app.core.db import get_sessionmaker
    from app.core.enums import VehicleStatus
    from app.modules.fleet.models import Vehicle

    fresh = clock.now() - FRESH
    async with get_sessionmaker()() as s:
        q = select(Vehicle.id, Vehicle.code, Vehicle.status, Vehicle.last_seen_at).where(
            Vehicle.is_simulated.is_(True)
        )
        if code:
            row = (await s.execute(q.where(Vehicle.code == code))).first()
            if row is None:
                raise SystemExit(f"demo-check: không có Xe ảo {code}")
            if row.status == VehicleStatus.MAINTENANCE.value:
                # Mô hình bất thường bỏ qua Xe đang bảo trì (`ml.live`), Cảnh báo sẽ không mở.
                raise SystemExit(f"demo-check: Xe {code} đang bảo trì, chọn Xe khác")
        else:
            q = q.where(
                Vehicle.status == VehicleStatus.AVAILABLE.value, Vehicle.last_seen_at >= fresh
            )
            if busy:
                q = q.where(Vehicle.code.not_in(busy))
            row = (await s.execute(q.order_by(Vehicle.code).limit(1))).first()
    if row is None or row.last_seen_at is None or row.last_seen_at < fresh:
        return None
    return str(row.id), row.code


async def _wait_ready(c: "httpx.AsyncClient", code: str | None) -> tuple[str, str] | None:
    """Chờ tới `READY_WAIT` giây: Trình giả lập báo tin, có Xe ảo nối broker và Xe để thử có bản
    tin. Ngay sau `docker compose up`, các Xe ảo cần vài giây để nối EMQX."""
    t0 = time.perf_counter()
    while True:
        res = await c.get("/api/v1/staff/sim/status")
        if res.status_code != 200:
            raise SystemExit(f"demo-check: đọc trạng thái lỗi {res.status_code} {res.text}")
        st: dict[str, Any] = res.json()
        active: dict[str, list[str]] = st.get("active") or {}
        if not st.get("online"):
            reason = "Trình giả lập chưa báo tin (sim chưa chạy hoặc api chưa nối EMQX)"
        elif not st.get("connected"):
            reason = (
                "chưa Xe ảo nào nối được EMQX; xem docker compose logs sim, có dòng "
                '"mqtt bị từ chối" thì kiểm INTERNAL_API_TOKEN đủ 32 ký tự'
            )
        elif code and "disconnect" in active.get(code, []):
            reason = f"Xe {code} đang chạy kịch bản mất kết nối"
        else:
            picked = await _pick_vehicle(code, set(active))
            if picked is not None:
                return picked
            reason = (
                f"Xe {code} không gửi bản tin trong 6 phút qua"
                if code
                else "chưa Xe ảo sẵn sàng nào gửi bản tin trong 6 phút qua"
            )
        if time.perf_counter() - t0 >= READY_WAIT:
            _check(reason, err=True)
            return None
        await asyncio.sleep(POLL_S)


async def _fall_seen(vehicle_id: str, since: datetime) -> dict | None:
    """Cảnh báo đổ xe được mở hay cập nhật sau `since`, và bản tin đổ nghiêng do lần gửi này tạo ra
    đã tới: lần chạy trước còn bản tin nghiêng trong cửa sổ chấm thì không tính là đạt."""
    from sqlalchemy import select

    from app.core.db import get_sessionmaker
    from app.core.enums import AlertKind
    from app.modules.fleet.models import Alert, Telemetry

    async with get_sessionmaker()() as s:
        tilted = (
            await s.execute(
                select(Telemetry.id)
                .where(
                    Telemetry.vehicle_id == vehicle_id,
                    Telemetry.received_at >= since,
                    Telemetry.tilt_deg >= FALLEN_TILT,
                )
                .limit(1)
            )
        ).first()
        if tilted is None:
            return None
        a = (
            await s.execute(
                select(Alert)
                .where(
                    Alert.vehicle_id == vehicle_id,
                    Alert.kind == AlertKind.FALL.value,
                    Alert.last_seen_at >= since,
                )
                .order_by(Alert.last_seen_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
    if a is None:
        return None
    return {"source": a.source, "status": a.status, "severity": a.severity}


async def _scenario(c: "httpx.AsyncClient", code: str, scenario: str) -> "httpx.Response":
    return await c.post(
        "/api/v1/staff/sim/scenarios", json={"vehicle_code": code, "scenario": scenario}
    )


async def run_check(*, api: str, code: str | None, timeout_s: int) -> int:
    import httpx

    from app.core import clock
    from app.core.db import dispose_engine

    code = code.strip().upper() if code else None
    try:
        async with httpx.AsyncClient(base_url=api.rstrip("/"), timeout=10) as c:
            c.headers["Authorization"] = f"Bearer {await _bearer(c)}"
            picked = await _wait_ready(c, code)
            if picked is None:
                return 1
            vehicle_id, vcode = picked
            since = clock.now()
            r = await _scenario(c, vcode, "fall")
            if r.status_code != 202:
                _check(f"gửi kịch bản lỗi {r.status_code} {r.text}", err=True)
                return 1
            _check(f'đã gửi "đổ xe" cho {vcode}, chờ tối đa {timeout_s} giây')
            t0 = time.perf_counter()
            found = None
            try:
                while time.perf_counter() - t0 < timeout_s:
                    await asyncio.sleep(POLL_S)
                    found = await _fall_seen(vehicle_id, since)
                    if found is not None:
                        break
            finally:
                took = time.perf_counter() - t0
                # Không trả Xe về bình thường thì Xe nằm đổ suốt buổi demo, Cảnh báo cứ mở lại.
                reset = await _scenario(c, vcode, "reset")
            if reset.status_code != 202:
                _check(
                    f'gửi "về bình thường" cho {vcode} lỗi {reset.status_code}; gửi lại ở màn '
                    "Trình giả lập",
                    err=True,
                )
                return 1
        if found is None:
            _check(
                f"sau {took:.0f} giây chưa có Cảnh báo đổ xe cho {vcode}; xem mô hình anomaly đã "
                "học chưa (demo-init) và api có SCHEDULER_ENABLED=true",
                err=True,
            )
            return 1
        _check(
            f"đạt, Cảnh báo đổ xe cho {vcode} sau {took:.0f} giây "
            f'(nguồn {found["source"]}, mức {found["severity"]}); đã gửi "về bình thường"'
        )
        return 0
    finally:
        await dispose_engine()
