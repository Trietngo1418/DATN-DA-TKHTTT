#!/bin/sh
# Kiểm nhanh sau `docker compose up`: health, ba khu web, /internal bị chặn, đủ 7 dịch vụ đang chạy.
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

running=$(docker compose ps --status running --services 2>/dev/null | wc -l | tr -d ' ')
if [ "$running" = "7" ]; then echo "đạt   7/7 dịch vụ đang chạy"; else echo "TRƯỢT $running/7 dịch vụ đang chạy"; fail=1; fi

exit $fail
