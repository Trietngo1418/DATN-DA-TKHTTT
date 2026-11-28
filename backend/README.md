# Backend FastAPI

Project uv, Python 3.13. Chạy cả hệ thống bằng `docker compose up` ở gốc repo (xem README gốc). Hợp đồng MQTT nằm ở `docs/api/device-contract.md`.

Phát triển ở máy (cần `.env` ở gốc repo và container `db` đang chạy):

```
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
uv run ruff check
REQUIRE_DB=1 uv run pytest   # bỏ REQUIRE_DB=1 thì test cần CSDL chỉ bị bỏ qua khi db tắt
```

Tài liệu API: `/docs` (Swagger), `/redoc`, `/openapi.json`. Xuất ra tệp:

```
uv run python -m app.cli export-openapi --out openapi.json
```

## Lõi dùng chung (`app/core/`)

- `config.py`: chỗ duy nhất đọc biến môi trường (`get_settings()`). Biến mới thêm vào `Settings` và `.env.example`.
- `clock.py`: `now()` trả giờ UTC có múi giờ. Không gọi `datetime.now()` ở chỗ khác. Kiểm thử dùng fixture `fake_clock`.
- `errors.py`: lỗi luôn có dạng `{"error": {"code", "message", "details"}}`. Lỗi nghiệp vụ thì `raise AppError("MA_LOI", "...", status_code=409, details={...})`.
- `logging.py`: log JSON một dòng có `request_id` (nhận từ header `X-Request-ID` hoặc tự sinh, trả lại trong header). Khóa như `password`, `otp`, `token`, `authorization`, `api_key` được ghi thành `***`.
- `db.py`: engine async và `async_sessionmaker`.

## Migration

Mọi thay đổi lược đồ đi qua Alembic (`migrations/versions/`). Container `api` tự chạy `alembic upgrade head` khi khởi động (`start.sh`). Tạo migration mới:

```
uv run alembic revision --rev-id 0002 -m "mô tả ngắn"
```

Đánh số revision liên tiếp (`0002`, `0003`...) bằng `--rev-id` để tên tệp xếp đúng thứ tự như `0001_baseline_extensions.py`.
