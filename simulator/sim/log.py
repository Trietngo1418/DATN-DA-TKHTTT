"""Log JSON một dòng ra stdout (docker compose logs sim)."""

import json
import sys
from datetime import UTC, datetime
from typing import Any


def log(msg: str, **fields: Any) -> None:
    entry = {"at": datetime.now(UTC).isoformat(), "msg": msg, **fields}
    sys.stdout.write(json.dumps(entry, ensure_ascii=False, default=str) + "\n")
    sys.stdout.flush()
