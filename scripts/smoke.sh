#!/bin/sh
# Kiểm nhanh sau `docker compose up`: health, ba khu web, /internal bị chặn, Swagger, đủ 7 dịch vụ.
# Dùng: sh scripts/smoke.sh [gốc URL, mặc định http://localhost:8080]
set -u
cd "$(dirname "$0")/.." || exit 2
BASE="${1:-http://localhost:8080}"
BASE="${BASE%/}"
command -v curl >/dev/null || { echo "thiếu lệnh curl"; exit 2; }
command -v docker >/dev/null || { echo "thiếu lệnh docker (cài Docker Desktop)"; exit 2; }
fail=0

check() {
	got=$(curl -s --max-time 10 -o /dev/null -w '%{http_code}' "$BASE$1")
	if [ "$got" = "$2" ]; then echo "đạt   $1 -> $got"; else echo "TRƯỢT $1 -> $got (cần $2)"; fail=1; fi
}

check /api/v1/health 200
check / 200
check /app 200
check /admin 200
check /app/x/abc 200
check /assets/khong-co.js 404
check /internal/health 404
check /openapi.json 200
# API công khai cho Khách (không token): bản đồ, Bảng giá, Xe theo mã.
check /api/v1/public/map 200
check /api/v1/public/tariffs 200
check /api/v1/public/vehicles/N-01 200
check /api/v1/public/vehicles/N-99 404
# Tài nguyên bản đồ tự phục vụ: PMTiles đọc theo Range (206), glyph có thật, tệp thiếu thì 404.
got=$(curl -s --max-time 10 -o /dev/null -w '%{http_code}' -H 'Range: bytes=0-99' "$BASE/tiles/ueh.pmtiles")
if [ "$got" = 206 ]; then echo "đạt   /tiles/ueh.pmtiles (Range) -> 206"; else echo "TRƯỢT /tiles/ueh.pmtiles (Range) -> $got (cần 206)"; fail=1; fi
check "/glyphs/Noto%20Sans%20Regular/0-255.pbf" 200
check /glyphs/khong-co.pbf 404
check /models/probe.glb 200

# /docs phải là Swagger của backend, không phải trang web trả về index.html.
if curl -s --max-time 10 "$BASE/docs" | grep -qi "swagger-ui"; then
	echo "đạt   /docs là Swagger"
else
	echo "TRƯỢT /docs không phải Swagger"; fail=1
fi
if curl -s --max-time 10 "$BASE/redoc" | grep -qi "redoc"; then
	echo "đạt   /redoc là ReDoc"
else
	echo "TRƯỢT /redoc không phải ReDoc"; fail=1
fi

# api đã chạy alembic tới head: có bảng alembic_version, extension postgis và pgcrypto.
# Biến POSTGRES_* có sẵn trong container db nên không cần đọc .env ở đây.
db_check=$(docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA' <<'SQL' 2>/dev/null | tr -d '\r'
select (select count(*) from alembic_version) || ',' ||
       (select count(*) from pg_extension where extname in ('postgis', 'pgcrypto'));
SQL
)
if [ "$db_check" = "1,2" ]; then
	echo "đạt   CSDL có alembic_version, postgis, pgcrypto"
else
	echo "TRƯỢT CSDL chưa migrate (alembic_version,extension = ${db_check:-không đọc được})"; fail=1
fi

# Không tính tunnel (profile tùy chọn, story 1.11): bật hay tắt đều không làm trượt.
running=$(docker compose ps --status running --services 2>/dev/null | grep -vx tunnel | wc -l | tr -d ' ')
if [ "$running" = "7" ]; then echo "đạt   7/7 dịch vụ đang chạy"; else echo "TRƯỢT $running/7 dịch vụ đang chạy"; fail=1; fi
if docker compose ps --status running --services 2>/dev/null | grep -qx tunnel; then
	echo "      tunnel đang chạy; kiểm qua tên miền công khai: sh scripts/smoke.sh <PUBLIC_BASE_URL>"
fi

exit $fail
