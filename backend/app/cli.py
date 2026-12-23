"""Lệnh quản trị. Dùng: `uv run python -m app.cli export-openapi [--out PATH]`,
`seed-catalog [--if-empty | --sync]`, `export-seed-geo [--campus N] [--out PATH]`,
`create-admin --email E [--password P] [--role admin|operator] [--name TÊN]`, `seed-accounts`,
`wallet-credit EMAIL SỐ_TIỀN LÝ_DO`.
`stream-token --role admin [--user UUID]` (token thử của luồng SSE, tới story 2.1).
`export-sim-routes [--out PATH]`,
`seed-history [--profile ml|report] [--seed N] [--end YYYY-MM-DD] [--demo]`,
`seed-trips [--seed N] [--days 63] [--end YYYY-MM-DD] [--demo] [--reset]`,
`seed-trips --extend [--seed N]` (nối Chuyến mẫu tới hết hôm qua, chỉ thêm),
`seed-trips --redraw` (vẽ lại lộ trình Chuyến mẫu không khớp số km),
`sync-vehicle-stations [--apply]` (bãi của Xe theo vị trí thật; không --apply thì chỉ liệt kê).
`demo-init [--skip-trips] [--refresh-trips] [--skip-history] [--skip-models]` (khởi tạo stack
demo, chạy lại an toàn), `demo-check [--api URL] [--vehicle N-01] [--timeout 240]` (kiểm kịch bản
đổ xe mở Cảnh báo).
"""

import argparse
import json
import sys
from pathlib import Path

from app.core.enums import CampusCode


def write_json(obj: object, out: str | None) -> None:
    text = json.dumps(obj, ensure_ascii=False, indent=2) + "\n"
    if out:
        target = Path(out)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")
    else:
        # Cửa sổ lệnh Windows mặc định cp1252, in tiếng Việt sẽ lỗi.
        reconfigure = getattr(sys.stdout, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")
        sys.stdout.write(text)


def export_openapi(out: str | None) -> None:
    from app.main import app

    write_json(app.openapi(), out)


def export_seed_geo(campus: str, out: str | None) -> None:
    from app.seed.geo_export import seed_geo

    write_json(seed_geo(CampusCode(campus)), out)


def export_sim_routes(out: str | None) -> None:
    from app.seed.sim_routes import sim_routes

    write_json(sim_routes(), out)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="app.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    export = commands.add_parser("export-openapi", help="ghi tài liệu OpenAPI ra stdout hoặc tệp")
    export.add_argument("--out", help="đường dẫn tệp đích; bỏ trống thì in ra stdout")

    seed = commands.add_parser(
        "seed-catalog", help="nạp Cơ sở, Bãi xe, Dock sạc, vùng, Bảng giá, 50 Xe"
    )
    mode = seed.add_mutually_exclusive_group()
    mode.add_argument("--if-empty", action="store_true", help="bỏ qua nếu CSDL đã có dữ liệu")
    mode.add_argument(
        "--sync",
        action="store_true",
        help=(
            "CSDL nạp theo dữ liệu cũ: thêm dòng thiếu, "
            "ghi đè ranh, Bãi xe, Dock, vùng và Xe theo mã"
        ),
    )

    geo = commands.add_parser(
        "export-seed-geo", help="ghi ranh giới, Bãi xe, Dock sạc nạp sẵn của một Cơ sở ra JSON"
    )
    geo.add_argument("--campus", default="N", choices=[c.value for c in CampusCode])
    geo.add_argument("--out", help="đường dẫn tệp đích; bỏ trống thì in ra stdout")

    admin = commands.add_parser(
        "create-admin", help="tạo tài khoản Quản trị viên hoặc Nhân viên vận hành đã kích hoạt"
    )
    admin.add_argument("--email", required=True)
    admin.add_argument("--password", help="bỏ trống thì hỏi (không hiện khi gõ)")
    admin.add_argument("--role", default="admin", choices=["admin", "operator"])
    admin.add_argument("--name", help="họ tên hiển thị")

    commands.add_parser(
        "seed-accounts", help="tạo tài khoản mẫu cho ba vai trò (mật khẩu trong README backend)"
    )
    credit = commands.add_parser(
        "wallet-credit",
        help="cộng tiền vào Ví một Người thuê (chỉ khi phát triển, demo trước Epic 8)",
    )
    credit.add_argument("email")
    credit.add_argument("amount", type=int, help="số tiền (đồng), dương")
    credit.add_argument("reason", help="lý do, ghi vào giao dịch và nhật ký")

    token = commands.add_parser(
        "stream-token", help="in token thử cho GET /api/v1/stream (ký bằng STREAM_DEV_KEY)"
    )
    token.add_argument("--role", default="admin", choices=["renter", "operator", "admin"])
    token.add_argument("--user", help="uuid người dùng; bỏ trống thì sinh ngẫu nhiên")
    routes = commands.add_parser(
        "export-sim-routes", help="ghi tuyến chạy của Xe ảo (simulator/sim/routes/routes.json)"
    )
    routes.add_argument("--out", help="đường dẫn tệp đích; bỏ trống thì in ra stdout")
    history = commands.add_parser(
        "seed-history",
        help="sinh lịch sử Chuyến giả lập cho học máy và báo cáo vào các bảng hist_* (ghi đè)",
    )
    history.add_argument("--profile", choices=["ml", "report"], default="ml")
    history.add_argument("--seed", type=int, default=None, help="mặc định 20261214")
    history.add_argument(
        "--end",
        default=None,
        help="ngày kết thúc YYYY-MM-DD (dữ liệu dừng trước 0 giờ ngày này); mặc định hôm nay",
    )
    history.add_argument(
        "--demo",
        action="store_true",
        help="thêm kịch bản Bãi tòa N1 hết xe 16–17 giờ ngày thường (luồng số riêng)",
    )
    trips = commands.add_parser(
        "seed-trips",
        help="Chuyến mẫu (is_seed) từ trình sinh lịch sử, kèm tuần vận hành; chạy lại không đổi",
    )
    trips.add_argument("--seed", type=int, default=None, help="mặc định 20261214, như seed-history")
    trips.add_argument("--days", type=int, default=None, help="số ngày gần nhất; mặc định 63")
    trips.add_argument(
        "--end", default=None, help="Chuyến kết thúc trước 0 giờ ngày YYYY-MM-DD; mặc định hôm nay"
    )
    trips.add_argument("--demo", action="store_true", help="như seed-history --demo")
    trips.add_argument("--reset", action="store_true", help="xóa mọi dữ liệu mẫu cũ rồi ghi lại")
    trips.add_argument(
        "--extend",
        action="store_true",
        help="chỉ thêm Chuyến mẫu từ sau Chuyến mẫu cuối tới hết hôm qua; không xóa, không sửa",
    )
    trips.add_argument(
        "--redraw",
        action="store_true",
        help="chỉ vẽ lại lộ trình Chuyến mẫu không khớp số km; không thêm, không xóa",
    )
    sync = commands.add_parser(
        "sync-vehicle-stations",
        help="đặt station_id của Xe theo Bãi chứa vị trí thật (Xe không có Chuyến đang mở)",
    )
    sync.add_argument("--apply", action="store_true", help="ghi CSDL; bỏ trống thì chỉ liệt kê")
    init = commands.add_parser(
        "demo-init",
        help="khởi tạo stack demo: migrate, danh mục, tài khoản, Chuyến mẫu, lịch sử, sáu mô hình",
    )
    init.add_argument("--skip-trips", action="store_true", help="không ghi Chuyến mẫu")
    init.add_argument(
        "--refresh-trips",
        action="store_true",
        help="xóa Chuyến mẫu cũ rồi ghi lại theo giờ chạy (như seed-trips --reset)",
    )
    init.add_argument("--skip-history", action="store_true", help="không sinh lại lịch sử hist_*")
    init.add_argument("--skip-models", action="store_true", help="không huấn luyện mô hình")
    check = commands.add_parser(
        "demo-check", help="gửi kịch bản đổ xe qua API Trình giả lập, chờ Cảnh báo đổ xe"
    )
    check.add_argument("--api", default="http://127.0.0.1:8000", help="gốc URL của api")
    check.add_argument("--vehicle", default=None, help="mã Xe ảo; mặc định Xe sẵn sàng đầu tiên")
    check.add_argument("--timeout", type=int, default=240, help="số giây chờ Cảnh báo tối đa")

    args = parser.parse_args(argv)
    if args.command == "create-admin":
        return create_admin(args.email, args.password, args.role, args.name)
    if args.command == "seed-accounts":
        seed_accounts()
        return 0
    if args.command == "export-openapi":
        export_openapi(args.out)
    elif args.command == "seed-catalog":
        seed_catalog(if_empty=args.if_empty, sync=args.sync)
    elif args.command == "export-seed-geo":
        export_seed_geo(args.campus, args.out)
    elif args.command == "wallet-credit":
        return wallet_credit(args.email, args.amount, args.reason)
    elif args.command == "stream-token":
        print_stream_token(args.role, args.user)
    elif args.command == "export-sim-routes":
        export_sim_routes(args.out)
    elif args.command == "seed-history":
        seed_history(args.profile, args.seed, args.end, args.demo)
    elif args.command == "seed-trips":
        if args.redraw:
            return redraw_trips()
        if args.extend:
            if args.reset or args.end or args.days:
                print("seed-trips: --extend không đi cùng --reset, --end, --days", file=sys.stderr)
                return 2
            return extend_trips(args.seed)
        return seed_trips(args.seed, args.days, args.end, demo=args.demo, reset=args.reset)
    elif args.command == "sync-vehicle-stations":
        return sync_vehicle_stations(apply=args.apply)
    elif args.command == "demo-init":
        from app import demo_init

        _utf8_console()
        return demo_init.run_init(
            trips=not args.skip_trips,
            refresh_trips=args.refresh_trips,
            history=not args.skip_history,
            models=not args.skip_models,
        )
    elif args.command == "demo-check":
        import asyncio

        from app import demo_init

        _utf8_console()
        return asyncio.run(
            demo_init.run_check(api=args.api, code=args.vehicle, timeout_s=args.timeout)
        )
    return 0


def _load_models() -> None:
    """Nạp đủ các model vào `Base.metadata` như `migrations/env.py`. Lệnh CLI chạy trong tiến trình
    riêng, không import `app.main`: thiếu bảng được khóa ngoại trỏ tới (ví dụ `wallet_txn.trip_id`
    → `trip`) thì lúc ghi SQLAlchemy báo `NoReferencedTableError`."""
    from app.core import audit  # noqa: F401
    from app.ml import history_models, results, runs  # noqa: F401
    from app.modules.accounts import models as _accounts  # noqa: F401
    from app.modules.catalog import models as _catalog  # noqa: F401
    from app.modules.discovery import models as _discovery  # noqa: F401
    from app.modules.fleet import models as _fleet  # noqa: F401
    from app.modules.maintenance import models as _maintenance  # noqa: F401
    from app.modules.support import models as _support  # noqa: F401
    from app.modules.trips import models as _trips  # noqa: F401
    from app.modules.wallet import models as _wallet  # noqa: F401


def wallet_credit(email: str, amount: int, reason: str) -> int:
    """Nạp thủ công qua `wallet.apply_txn` (khóa `manual:<uuid>`), có nhật ký thao tác."""
    import asyncio
    import uuid

    from app.core.db import dispose_engine, get_sessionmaker
    from app.core.enums import UserRole, WalletTxnKind
    from app.core.errors import AppError
    from app.modules.accounts import repo as accounts_repo
    from app.modules.accounts.service import normalize_email
    from app.modules.wallet import service as wallet

    _load_models()

    async def run() -> tuple[int, int]:
        try:
            async with get_sessionmaker()() as session, session.begin():
                user = await accounts_repo.get_by_email(session, normalize_email(email))
                if user is None or user.role != UserRole.RENTER:
                    raise AppError("RENTER_NOT_FOUND", "no renter with that email", status_code=404)
                txn = await wallet.apply_txn(
                    session,
                    user.id,
                    WalletTxnKind.MANUAL_TOPUP,
                    amount,
                    f"manual:{uuid.uuid4()}",
                    reason=reason,
                )
                return txn.balance_after, txn.debt_after
        finally:
            await dispose_engine()

    try:
        balance, debt = asyncio.run(run())
    except AppError as e:
        print(f"wallet-credit: {e.code}", file=sys.stderr)
        return 1
    print(f"wallet-credit: số dư {balance}đ, Nợ cước {debt}đ")
    return 0


def seed_catalog(*, if_empty: bool, sync: bool = False) -> None:
    import asyncio

    from app.core.config import get_settings
    from app.core.db import dispose_engine, get_sessionmaker
    from app.seed.catalog import StaleSeedError, seed_all

    # Chỉ đòi khóa khi thật sự nạp (CSDL trống hoặc không có --if-empty).
    key = get_settings().require_sim_provision_key

    async def run() -> dict[str, int] | None:
        try:
            return await seed_all(get_sessionmaker(), key, if_empty=if_empty, sync=sync)
        finally:
            await dispose_engine()

    try:
        added = asyncio.run(run())
    except StaleSeedError as e:
        print(f"seed-catalog: {e}", file=sys.stderr)
        raise SystemExit(1) from e
    if added is None:
        print("seed-catalog: CSDL đã có dữ liệu, bỏ qua")
    else:
        new = ", ".join(f"{k} {v}" for k, v in added.items() if not k.endswith("_doi"))
        print("seed-catalog: đã thêm " + new)
        if sync:
            print(
                "seed-catalog: đã đổi "
                + ", ".join(f"{k[:-4]} {v}" for k, v in added.items() if k.endswith("_doi"))
            )


def _utf8_console() -> None:
    # Cửa sổ lệnh Windows mặc định cp1252, in tiếng Việt sẽ lỗi.
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")


def create_admin(email: str, password: str | None, role: str, name: str | None) -> int:
    import asyncio
    import getpass

    from app.core import security
    from app.core.db import dispose_engine, get_sessionmaker
    from app.core.enums import UserRole
    from app.core.errors import AppError
    from app.modules.accounts import service

    _utf8_console()
    if password is None:
        password = getpass.getpass("Mật khẩu: ")
        if getpass.getpass("Nhập lại mật khẩu: ") != password:
            print("create-admin: hai lần nhập không khớp", file=sys.stderr)
            return 2
    try:
        security.check_password(password)
    except ValueError:
        print("create-admin: mật khẩu cần từ 8 ký tự và không quá 72 byte UTF-8", file=sys.stderr)
        return 2

    async def run() -> None:
        try:
            async with get_sessionmaker()() as session, session.begin():
                await service.create_account(
                    session, email=email, password=password, role=UserRole(role), full_name=name
                )
        finally:
            await dispose_engine()

    try:
        asyncio.run(run())
    except AppError as e:
        print(f"create-admin: {e.code}", file=sys.stderr)
        return 1
    print(f"create-admin: đã tạo {role} {service.normalize_email(email)}")
    return 0


def seed_accounts() -> None:
    import asyncio

    from app.core.db import dispose_engine, get_sessionmaker
    from app.seed.accounts import seed_accounts as run_seed

    _utf8_console()

    async def run() -> int:
        try:
            return await run_seed(get_sessionmaker())
        finally:
            await dispose_engine()

    print(f"seed-accounts: đã thêm {asyncio.run(run())} tài khoản mẫu")


def print_stream_token(role: str, user: str | None) -> None:
    import uuid

    from app.core.sse import sign_dev_token

    print(sign_dev_token(uuid.UUID(user) if user else uuid.uuid4(), role))


def seed_history(profile: str, seed: int | None, end: str | None, demo: bool = False) -> None:
    import asyncio
    from datetime import date

    from app.core.db import dispose_engine, get_sessionmaker
    from app.seed.history import DEFAULT_SEED, generate
    from app.seed.history_db import CatalogMissing, write_history

    history = generate(
        profile,
        DEFAULT_SEED if seed is None else seed,
        date.fromisoformat(end) if end else None,
        demo=demo,
    )

    async def run() -> dict[str, int]:
        try:
            async with get_sessionmaker()() as session, session.begin():
                return await write_history(session, history)
        finally:
            await dispose_engine()

    try:
        counts = asyncio.run(run())
    except CatalogMissing as e:
        print(f"seed-history: {e}", file=sys.stderr)
        raise SystemExit(1) from e
    span = f"{history.start:%d/%m/%Y} – {history.end:%d/%m/%Y}"
    print(
        f"seed-history: hồ sơ {profile}, seed {history.seed}, {span}" + (", demo" if demo else "")
    )
    print("seed-history: đã ghi " + ", ".join(f"{k} {v}" for k, v in counts.items()))


def seed_trips(
    seed: int | None, days: int | None, end: str | None, *, demo: bool, reset: bool
) -> int:
    """Story 5.9, B0: Chuyến mẫu từ trình sinh lịch sử, kèm tuần vận hành. Chạy ngoài api."""
    import asyncio
    from datetime import date

    from app.core import clock
    from app.core.db import dispose_engine, get_sessionmaker
    from app.seed import trips

    seed = trips.DEFAULT_SEED if seed is None else seed
    try:
        end_day = date.fromisoformat(end) if end else clock.now().astimezone(trips.TZ).date()
    except ValueError as e:
        print(f"seed-trips: --end {e}", file=sys.stderr)
        return 1

    async def run() -> tuple[dict[str, int], bool]:
        try:
            async with get_sessionmaker()() as session, session.begin():
                out = await trips.seed_trips(
                    session,
                    seed=seed,
                    end=end_day,
                    days=trips.DEFAULT_DAYS if days is None else days,
                    demo=demo,
                    reset=reset,
                )
                out["seed_total"] = await trips.count_seed_trips(session)
                same = await trips.history_matches(session, seed=seed, end=end_day, demo=demo)
                return out, same
        finally:
            await dispose_engine()

    try:
        counts, same = asyncio.run(run())
    except (trips.CatalogMissing, trips.SeedConflict, ValueError) as e:
        print(f"seed-trips: {e}", file=sys.stderr)
        return 1
    if counts["trips"] == 0:
        print(f"seed-trips: đã có {counts['skipped']} Chuyến mẫu của lần chạy này, không đổi gì")
    else:
        extra = ", ".join(
            f"{k} {v}" for k, v in counts.items() if k not in ("trips", "skipped", "seed_total")
        )
        print(f"seed-trips: thêm {counts['trips']} Chuyến mẫu; {extra}")
    if not same:
        flag = " --demo" if demo else ""
        print(
            f"seed-trips: hist_* chưa cùng lần sinh; chạy seed-history --seed {seed} "
            f"--end {end_day.isoformat()}{flag} để báo cáo và mô hình dùng cùng dữ liệu",
            file=sys.stderr,
        )
    return 0


def extend_trips(seed: int | None) -> int:
    """Nối Chuyến mẫu tới hết hôm qua (`trips.extend_trips`), kịch bản demo như demo-init."""
    import asyncio

    from app.core.db import dispose_engine, get_sessionmaker
    from app.seed import trips

    _utf8_console()
    _load_models()

    async def run() -> dict[str, int]:
        try:
            async with get_sessionmaker()() as session, session.begin():
                return await trips.extend_trips(
                    session, seed=trips.DEFAULT_SEED if seed is None else seed
                )
        finally:
            await dispose_engine()

    try:
        out = asyncio.run(run())
    except trips.CatalogMissing as e:
        print(f"seed-trips: {e}", file=sys.stderr)
        return 1
    if out["trips"] == 0:
        print(
            "seed-trips: Chuyến mẫu đã tới hết hôm qua (hoặc CSDL không có Chuyến mẫu), không thêm"
        )
    else:
        extra = ", ".join(f"{k} {v}" for k, v in out.items() if k != "trips")
        print(f"seed-trips: nối thêm {out['trips']} Chuyến mẫu tới hết hôm qua; {extra}")
    return 0


def redraw_trips() -> int:
    """Vẽ lại lộ trình Chuyến mẫu không khớp số km (`trips.redraw_tracks`)."""
    import asyncio

    from app.core.db import dispose_engine, get_sessionmaker
    from app.seed import trips

    _utf8_console()
    _load_models()

    async def run() -> dict[str, int]:
        try:
            async with get_sessionmaker()() as session, session.begin():
                return await trips.redraw_tracks(session)
        finally:
            await dispose_engine()

    out = asyncio.run(run())
    print("seed-trips: vẽ lại " + ", ".join(f"{k} {v}" for k, v in out.items()))
    return 0


def sync_vehicle_stations(*, apply: bool) -> int:
    import asyncio

    from app.core.db import dispose_engine, get_sessionmaker
    from app.modules.fleet import parking

    _utf8_console()
    _load_models()

    async def run() -> list[tuple[str, str, str]]:
        try:
            async with get_sessionmaker()() as session, session.begin():
                return await parking.sync_all_stations(session, apply=apply)
        finally:
            await dispose_engine()

    changed = asyncio.run(run())
    for code, old, new in changed:
        print(f"sync-vehicle-stations: {code} {old or '(không bãi)'} -> {new}")
    verb = "đã đổi" if apply else "sẽ đổi (chạy lại với --apply để ghi)"
    print(f"sync-vehicle-stations: {verb} {len(changed)} Xe")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
