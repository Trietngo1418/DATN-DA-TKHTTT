#!/bin/sh
# Khởi động api: đưa lược đồ lên bản mới nhất rồi chạy uvicorn (seed thêm ở story sau).
set -eu
alembic upgrade head
# Đúng 1 worker: SSE hub, MQTT consumer và scheduler sống trong một tiến trình (AD-1).
# Tắt access log của uvicorn: nó in cả query string (có thể chứa token); app tự ghi log request.
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1 --no-access-log
