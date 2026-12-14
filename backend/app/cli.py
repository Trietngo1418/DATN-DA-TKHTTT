"""Lệnh quản trị. Dùng: `uv run python -m app.cli export-openapi [--out PATH]`,
`seed-catalog [--if-empty | --sync]`, `export-seed-geo [--campus N] [--out PATH]`,
`stream-token --role admin [--user UUID]` (token thử của luồng SSE, tới story 2.1).

Các lệnh create-admin, seed-history đến ở các story sau.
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

    token = commands.add_parser(
        "stream-token", help="in token thử cho GET /api/v1/stream (ký bằng STREAM_DEV_KEY)"
    )
    token.add_argument("--role", default="admin", choices=["renter", "operator", "admin"])
    token.add_argument("--user", help="uuid người dùng; bỏ trống thì sinh ngẫu nhiên")

    args = parser.parse_args(argv)
    if args.command == "export-openapi":
        export_openapi(args.out)
    elif args.command == "seed-catalog":
        seed_catalog(if_empty=args.if_empty, sync=args.sync)
    elif args.command == "export-seed-geo":
        export_seed_geo(args.campus, args.out)
    elif args.command == "stream-token":
        print_stream_token(args.role, args.user)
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


def print_stream_token(role: str, user: str | None) -> None:
    import uuid

    from app.core.sse import sign_dev_token

    print(sign_dev_token(uuid.UUID(user) if user else uuid.uuid4(), role))


if __name__ == "__main__":
    raise SystemExit(main())
