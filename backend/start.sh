#!/bin/sh
# Khởi động api: đưa lược đồ lên bản mới nhất, nạp danh mục nếu CSDL trống (AD-29), rồi chạy uvicorn.
set -eu
alembic upgrade head
python -m app.cli seed-catalog --if-empty
# Tài khoản mẫu cho ba vai trò (mật khẩu trong backend/README.md); đã có thì bỏ qua.
python -m app.cli seed-accounts
# Đúng 1 worker: SSE hub, MQTT consumer và scheduler sống trong một tiến trình (AD-1).
# Tắt access log của uvicorn: nó in cả query string (có thể chứa token); app tự ghi log request.
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1 --no-access-log
