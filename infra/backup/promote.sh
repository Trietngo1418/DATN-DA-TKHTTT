#!/bin/sh
# Đưa CSDL đã khôi phục (restore.sh) lên làm CSDL chính khi CSDL gốc hỏng hay mất dữ liệu (NFR-15).
#
# Trước khi chạy: đã dừng mọi thứ nối vào CSDL gốc (docker compose stop api sim backup) và
# restore.sh đã in "khớp số dòng". Chạy (container backup đã dừng nên dùng `run`):
#   docker compose run --rm --entrypoint sh backup /backup/promote.sh [tên_csdl]
# Mặc định lấy "<PGDATABASE>_restore". Chỉ nhận CSDL restore.sh đã đánh dấu khớp số dòng, hoặc CSDL
# cũ do chính lệnh này giữ lại (để quay lui). CSDL chính hiện tại không bị xóa mà đổi tên thành
# "<PGDATABASE>_truoc_<ngày>_<giờ UTC>", xem lại hay xóa tay sau.
set -eu

SRC_DB=${PGDATABASE}
CANDIDATE=${1:-${SRC_DB}_restore}
OLD="${SRC_DB}_truoc_$(date -u +%Y%m%d_%H%M%S)"

if [ "$CANDIDATE" = "$SRC_DB" ]; then
	echo "promote: tên CSDL đưa lên trùng CSDL chính $SRC_DB" >&2
	exit 1
fi
until pg_isready -q; do sleep 2; done
q() {
	psql -qAt -d postgres -v ON_ERROR_STOP=1 -c "$1"
}
exists() {
	[ "$(q "SELECT 1 FROM pg_database WHERE datname = '$1'")" = "1" ]
}
if ! exists "$CANDIDATE"; then
	echo "promote: không thấy CSDL $CANDIDATE, hãy chạy restore.sh trước" >&2
	exit 1
fi
mark=$(q "SELECT coalesce(shobj_description(oid, 'pg_database'), '') FROM pg_database WHERE datname = '$CANDIDATE'")
case "$mark" in
"restore-ok "* | "promote-old "*) ;;
*)
	echo "promote: $CANDIDATE chưa được restore.sh xác nhận khớp số dòng; chạy lại restore.sh" >&2
	exit 1
	;;
esac
# Chỉ tính phiên của người dùng (bỏ autovacuum, tiến trình nền).
busy=$(q "SELECT count(*) FROM pg_stat_activity
	WHERE datname IN ('$SRC_DB', '$CANDIDATE') AND backend_type = 'client backend'
	AND pid <> pg_backend_pid()")
if [ "$busy" != "0" ]; then
	echo "promote: còn $busy kết nối vào $SRC_DB hoặc $CANDIDATE; dừng api, sim, backup rồi chạy lại" >&2
	exit 1
fi

echo "promote: đưa $CANDIDATE ($mark) lên làm $SRC_DB"
# Đổi tên và ghi dấu trong một giao dịch: lỗi giữa chừng thì không mất tên CSDL chính.
if exists "$SRC_DB"; then
	psql -q -d postgres -v ON_ERROR_STOP=1 -1 \
		-c "ALTER DATABASE \"$SRC_DB\" RENAME TO \"$OLD\"" \
		-c "COMMENT ON DATABASE \"$OLD\" IS 'promote-old $(date -u +%Y-%m-%dT%H:%M:%SZ)'" \
		-c "ALTER DATABASE \"$CANDIDATE\" RENAME TO \"$SRC_DB\"" \
		-c "COMMENT ON DATABASE \"$SRC_DB\" IS NULL"
	echo "promote: CSDL chính cũ giữ lại tên $OLD (quay lui: promote.sh $OLD)"
else
	psql -q -d postgres -v ON_ERROR_STOP=1 -1 \
		-c "ALTER DATABASE \"$CANDIDATE\" RENAME TO \"$SRC_DB\"" \
		-c "COMMENT ON DATABASE \"$SRC_DB\" IS NULL"
fi
echo "promote: xong; chạy lại: docker compose start api sim backup"
