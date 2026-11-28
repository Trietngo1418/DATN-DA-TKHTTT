# Backend FastAPI

Project uv, Python 3.13. Chạy cả hệ thống bằng `docker compose up` ở gốc repo (xem README gốc). Hợp đồng MQTT nằm ở `docs/api/device-contract.md`.

Phát triển ở máy:

```
uv sync
uv run uvicorn app.main:app --reload --port 8000
uv run ruff check
uv run pytest
```
