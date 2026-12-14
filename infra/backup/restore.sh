#!/bin/sh
# Khôi phục một bản sao lưu sang CSDL trống rồi so số dòng từng bảng với lúc sao lưu (NFR-15).
#
# Chạy trong container backup:
#   docker compose exec backup sh /backup/restore.sh [tệp.dump] [tên_csdl_đích]
# Mặc định: bản mới nhất trong /backups, CSDL đích "<PGDATABASE>_restore" (tạo mới, xóa nếu có).
# Không bao giờ ghi vào CSDL gốc.
set -eu

. /backup/counts.sh
DIR=/backups
SRC_DB=${PGDATABASE}
FILE=${1:-$(ls -1 "$DIR"/"${SRC_DB}"-*.dump 2>/dev/null | sort -r | head -n 1)}
TARGET=${2:-${SRC_DB}_restore}

if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
	echo "restore: không thấy tệp sao lưu trong $DIR" >&2
	exit 1
fi
if [ "$TARGET" = "$SRC_DB" ]; then
	echo "restore: không khôi phục đè lên CSDL gốc $SRC_DB" >&2
	exit 1
fi

echo "restore: $FILE → $TARGET"
dropdb --if-exists "$TARGET"
createdb "$TARGET"
pg_restore --no-owner --exit-on-error -d "$TARGET" "$FILE"

count_rows "$TARGET" >/tmp/khoiphuc.txt
if [ -f "$FILE.counts" ]; then
	expected="$FILE.counts"
	label="lúc sao lưu"
else
	count_rows "$SRC_DB" >/tmp/goc.txt
	expected=/tmp/goc.txt
	label="CSDL gốc hiện tại (bản sao lưu không có tệp .counts)"
fi
if diff -u "$expected" /tmp/khoiphuc.txt; then
	# promote.sh chỉ nhận CSDL có dấu này: khôi phục dở hay lệch số dòng thì không đưa lên được.
	psql -q -d postgres -v ON_ERROR_STOP=1 \
		-c "COMMENT ON DATABASE \"$TARGET\" IS 'restore-ok $(basename "$FILE")'"
	echo "restore: khớp số dòng $(wc -l </tmp/khoiphuc.txt) bảng với $label"
else
	echo "restore: số dòng lệch so với $label" >&2
	exit 2
fi
