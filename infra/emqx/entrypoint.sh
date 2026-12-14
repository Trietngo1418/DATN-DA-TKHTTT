#!/bin/sh
# Dựng cấu hình EMQX từ biến môi trường rồi chạy entrypoint gốc của ảnh (story 3.2, AD-6).
# - emqx.conf: thay địa chỉ cổng nội bộ của api và token bí mật EMQX gửi kèm.
# - auth-built-in-db-bootstrap.csv: tài khoản dịch vụ backend (superuser) và sim. EMQX chỉ nạp
#   tệp này khi CSDL tích hợp chưa có tài khoản đó; đổi mật khẩu trong .env thì xóa volume
#   emqx-data (docker compose down -v chỉ dịch vụ mqtt) hoặc đổi trên bảng điều khiển.
set -eu

fail() {
	echo "entrypoint: $1" >&2
	exit 1
}

[ -n "${INTERNAL_API_TOKEN:-}" ] || fail "thiếu INTERNAL_API_TOKEN trong .env (xem .env.example)"
[ -n "${MQTT_BACKEND_PASSWORD:-}" ] || fail "thiếu MQTT_BACKEND_PASSWORD trong .env"
[ -n "${MQTT_SIM_PASSWORD:-}" ] || fail "thiếu MQTT_SIM_PASSWORD trong .env"
case "$INTERNAL_API_TOKEN$MQTT_BACKEND_PASSWORD$MQTT_SIM_PASSWORD" in
*[!A-Za-z0-9_-]*) fail "token và mật khẩu MQTT chỉ dùng chữ, số, gạch ngang, gạch dưới" ;;
esac

BASE_URL="${EMQX_INTERNAL_BASE_URL:-http://api:8001}"
SRC=/opt/ueh
ETC=/opt/emqx/etc

sed -e "s|__INTERNAL_BASE_URL__|$BASE_URL|g" -e "s|__INTERNAL_API_TOKEN__|$INTERNAL_API_TOKEN|g" \
	"$SRC/emqx.conf" >"$ETC/emqx.conf"
cp "$SRC/acl.conf" "$ETC/acl.conf"
umask 077
printf 'user_id,password,is_superuser\nbackend,%s,true\nsim,%s,false\n' \
	"$MQTT_BACKEND_PASSWORD" "$MQTT_SIM_PASSWORD" >"$ETC/auth-built-in-db-bootstrap.csv"

exec /usr/bin/docker-entrypoint.sh "$@"
