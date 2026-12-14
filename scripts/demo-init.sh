#!/bin/sh
# Khởi tạo stack demo bằng một lệnh: bật stack, migrate, danh mục, tài khoản mẫu, lịch sử học máy,
# Chuyến mẫu 63 ngày, huấn luyện năm mô hình, rồi kiểm kịch bản đổ xe có mở Cảnh báo. Chạy lại an toàn.
# Dùng: sh scripts/demo-init.sh [tham số của demo-init, ví dụ --refresh-trips --skip-models]
# Biến: COMPOSE (mặc định "docker compose"), SKIP_CHECK=1 để bỏ bước kiểm đổ xe.
# Cách dùng: docs/demo/khoi-tao.md
set -eu
cd "$(dirname "$0")/.." || exit 2
command -v docker >/dev/null || { echo "thiếu lệnh docker (cài Docker Desktop)"; exit 2; }
COMPOSE="${COMPOSE:-docker compose}"

echo "== 1/3 bật stack, dựng lại ảnh nếu mã đổi (docker compose up -d --build --wait)"
$COMPOSE up -d --build --wait || {
	echo "stack chưa lên: xem $COMPOSE logs api; kiểm SIM_PROVISION_KEY, INTERNAL_API_TOKEN trong .env" >&2
	exit 1
}

# python -u: in từng dòng ngay, không chờ lệnh chạy xong.
echo "== 2/3 dữ liệu mẫu và mô hình học máy (python -m app.cli demo-init $*)"
$COMPOSE exec -T api python -u -m app.cli demo-init "$@"

if [ "${SKIP_CHECK:-0}" = 1 ]; then
	echo "== 3/3 bỏ bước kiểm đổ xe (SKIP_CHECK=1)"
	exit 0
fi
echo "== 3/3 kiểm kịch bản đổ xe (python -m app.cli demo-check)"
$COMPOSE exec -T api python -u -m app.cli demo-check
