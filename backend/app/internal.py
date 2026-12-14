"""Cổng nội bộ của api (AD-6): ứng dụng FastAPI riêng chỉ có `/internal/*`, nghe `INTERNAL_PORT`
(8001 trong compose) trong cùng tiến trình với api (AD-1).

Caddy không proxy cổng này, compose không mở nó ra máy; EMQX gọi `http://api:8001` kèm header
`X-Internal-Token`. Không có Swagger.
"""

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator, Iterator

import uvicorn
from fastapi import FastAPI

from app.core.config import get_settings
from app.core.errors import install_error_handlers
from app.modules.fleet.router import internal as fleet_internal

log = logging.getLogger(__name__)


def create_internal_app() -> FastAPI:
    app = FastAPI(title="internal", docs_url=None, redoc_url=None, openapi_url=None)
    install_error_handlers(app)
    app.include_router(fleet_internal)
    return app


class _EmbeddedServer(uvicorn.Server):
    """Server uvicorn chạy như một tác vụ trong vòng của api: không giành tín hiệu của server
    chính (api tắt thì `lifespan` đóng server này)."""

    @contextlib.contextmanager
    def capture_signals(self) -> Iterator[None]:
        yield


@contextlib.asynccontextmanager
async def serve() -> AsyncIterator[None]:
    port = get_settings().internal_port
    if not port:
        yield
        return
    if not get_settings().internal_token_ok(get_settings().internal_api_token):
        log.error("INTERNAL_API_TOKEN thiếu hoặc ngắn hơn 32 ký tự: EMQX sẽ bị từ chối")
    config = uvicorn.Config(
        create_internal_app(),
        host="0.0.0.0",
        port=port,
        lifespan="off",
        log_config=None,
        access_log=False,
    )
    server = _EmbeddedServer(config)
    task = asyncio.create_task(server.serve())
    try:
        yield
    finally:
        server.should_exit = True
        await task
