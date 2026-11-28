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

    args = parser.parse_args(argv)
    if args.command == "export-openapi":
        export_openapi(args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
