"""Trình giả lập đội Xe (AD-30): `python -m sim`.

Mỗi Xe ảo là một client MQTT riêng với Mã thiết bị thật; danh sách Xe lấy từ tin giữ lại
`sim/control/fleet` do backend phát. Dừng bằng Ctrl+C hoặc SIGTERM (docker compose stop).
"""

import asyncio
import contextlib
import signal
import sys

from sim.config import Config, ConfigError
from sim.fleet import Fleet
from sim.log import log
from sim.routes import RouteBook


async def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    try:
        cfg = Config.from_env()
    except ConfigError as exc:
        log("cấu hình sai, trình giả lập không chạy", loi=str(exc))
        return 2
    routes = RouteBook.load()
    log(
        "trình giả lập khởi động",
        ho_so=cfg.profile,
        chu_ky_chay_s=cfg.moving_interval_s,
        chu_ky_do_s=cfg.parked_interval_s,
        tuyen=len(routes.routes),
        chi_xe=sorted(cfg.only) if cfg.only else None,
    )
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        # Windows không hỗ trợ add_signal_handler: Ctrl+C khi đó rơi về KeyboardInterrupt.
        with contextlib.suppress(NotImplementedError, RuntimeError):
            loop.add_signal_handler(sig, stop.set)
    await Fleet(cfg, routes).run(stop)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(asyncio.run(main()))
    except KeyboardInterrupt:
        sys.exit(0)
