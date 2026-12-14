#!/bin/sh
# Container tunnel (story 1.11; NFR-13, AD-29): ngrok mở web:80 ra HTTPS ở một tên miền cố định.
# Chỉ chạy khi bật profile `tunnel` (COMPOSE_PROFILES=tunnel trong .env). Biến, đọc từ .env:
#   TUNNEL_TOKEN     authtoken của tài khoản ngrok
#   TUNNEL_DOMAIN    dev domain cố định của tài khoản, ví dụ ten-cua-ban.ngrok-free.app
#   PUBLIC_BASE_URL  phải là https://<TUNNEL_DOMAIN>: QR, link thư, return URL VNPay dựng từ đây
# Thiếu token hay tên miền thì ghi một dòng hướng dẫn rồi nằm chờ, không khởi động lại liên tục;
# các dịch vụ khác vẫn chạy như không có tunnel. Xem docs/tunnel.md.
set -eu

TOKEN=${TUNNEL_TOKEN:-}
DOMAIN=${TUNNEL_DOMAIN:-}
# Nhận cả "ten.ngrok-free.app" lẫn "https://ten.ngrok-free.app/".
DOMAIN=${DOMAIN#https://}
DOMAIN=${DOMAIN#http://}
DOMAIN=${DOMAIN%/}

if [ -z "$TOKEN" ] || [ -z "$DOMAIN" ]; then
	echo "tunnel: chưa đặt TUNNEL_TOKEN hoặc TUNNEL_DOMAIN trong .env nên tunnel tắt (docs/tunnel.md)"
	# Nằm chờ thay vì thoát: thoát thì restart: unless-stopped khởi động lại liên tục.
	trap 'exit 0' TERM INT
	while :; do sleep 3600 & wait $!; done
fi

WANT="https://$DOMAIN"
if [ "${PUBLIC_BASE_URL:-}" != "$WANT" ] && [ "${PUBLIC_BASE_URL:-}" != "$WANT/" ]; then
	echo "tunnel: CẢNH BÁO PUBLIC_BASE_URL=${PUBLIC_BASE_URL:-<trống>} khác $WANT; QR, link thư và" \
		"return URL VNPay sẽ trỏ sai. Sửa .env rồi chạy lại docker compose up -d" >&2
fi

# Token qua biến môi trường của ngrok, không nằm trên dòng lệnh (ps không thấy).
export NGROK_AUTHTOKEN="$TOKEN"
echo "tunnel: $WANT -> web:80"
exec ngrok http web:80 --url "$WANT" --log stdout --log-format logfmt
