"""Trình giả lập: bản khung giữ container chạy. Story 3.4 thêm 50 Xe gửi bản tin MQTT."""

import asyncio
import json
import os
import sys
from datetime import UTC, datetime


def log(msg: str) -> None:
    print(json.dumps({"at": datetime.now(UTC).isoformat(), "msg": msg}, ensure_ascii=False))


async def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    log(f"trình giả lập khởi động, broker {os.environ.get('MQTT_HOST', 'mqtt')}")
    while True:
        log("chưa có xe nào được giả lập")
        await asyncio.sleep(60)


if __name__ == "__main__":
    asyncio.run(main())
