"""Lệnh quản trị. Dùng: `uv run python -m app.cli export-openapi [--out PATH]`.

Các lệnh create-admin, seed-catalog, seed-history đến ở các story sau.
"""

import argparse
import json
import sys
from pathlib import Path


def export_openapi(out: str | None) -> None:
    from app.main import app

    text = json.dumps(app.openapi(), ensure_ascii=False, indent=2) + "\n"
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


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="app.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    export = commands.add_parser("export-openapi", help="ghi tài liệu OpenAPI ra stdout hoặc tệp")
    export.add_argument("--out", help="đường dẫn tệp đích; bỏ trống thì in ra stdout")

    seed = commands.add_parser(
        "seed-catalog", help="nạp Cơ sở, Bãi xe, Dock sạc, vùng, Bảng giá, 50 Xe"
    )
    seed.add_argument("--if-empty", action="store_true", help="bỏ qua nếu CSDL đã có dữ liệu")

    args = parser.parse_args(argv)
    if args.command == "export-openapi":
        export_openapi(args.out)
    elif args.command == "seed-catalog":
        seed_catalog(if_empty=args.if_empty)
    return 0


def seed_catalog(*, if_empty: bool) -> None:
    import asyncio

    from app.core.config import get_settings
    from app.core.db import dispose_engine, get_sessionmaker
    from app.seed.catalog import seed_all

    # Chỉ đòi khóa khi thật sự nạp (CSDL trống hoặc không có --if-empty).
    key = get_settings().require_sim_provision_key

    async def run() -> dict[str, int] | None:
        try:
            return await seed_all(get_sessionmaker(), key, if_empty=if_empty)
        finally:
            await dispose_engine()

    added = asyncio.run(run())
    if added is None:
        print("seed-catalog: CSDL đã có dữ liệu, bỏ qua")
    else:
        print("seed-catalog: đã thêm " + ", ".join(f"{k} {v}" for k, v in added.items()))


if __name__ == "__main__":
    raise SystemExit(main())
