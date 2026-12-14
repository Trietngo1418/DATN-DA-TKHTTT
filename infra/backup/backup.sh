#!/bin/sh
# Container sao lưu (NFR-15, AD-23, AD-29): pg_dump -Fc theo chu kỳ, giữ BACKUP_KEEP bản mới nhất.
# Chu kỳ mặc định hằng ngày; hồ sơ demo rút ngắn bằng BACKUP_INTERVAL_SECONDS.
# Biến kết nối PGHOST, PGUSER, PGPASSWORD, PGDATABASE do compose đặt.
#
# Mỗi bản kèm tệp <bản>.counts: số dòng từng bảng đếm trên cùng snapshot với pg_dump, để
# restore.sh so khớp chính xác dù hệ thống vẫn ghi trong lúc sao lưu.
set -eu

DIR=/backups
KEEP=${BACKUP_KEEP:-7}
INTERVAL=${BACKUP_INTERVAL_SECONDS:-86400}
. /backup/counts.sh
mkdir -p "$DIR"

dump_once() {
	ts=$(date -u +%Y%m%dT%H%M%SZ)
	out="$DIR/${PGDATABASE}-$ts.dump"
	tmp="$DIR/.${PGDATABASE}-$ts.part"
	fifo=/tmp/snapctl.$$
	rm -f "$fifo" /tmp/snap.out
	mkfifo "$fifo"
	# Một phiên psql giữ giao dịch REPEATABLE READ mở và xuất snapshot cho pg_dump, phép đếm.
	psql -qAt -v ON_ERROR_STOP=1 <"$fifo" >/tmp/snap.out 2>&1 &
	holder=$!
	exec 3>"$fifo"
	echo "BEGIN ISOLATION LEVEL REPEATABLE READ; SELECT pg_export_snapshot();" >&3
	n=0
	until grep -qE '^[0-9A-F]+-[0-9A-F]+-[0-9]+$' /tmp/snap.out; do
		n=$((n + 1))
		if [ "$n" -gt 100 ]; then
			echo "backup: không lấy được snapshot" >&2
			exec 3>&-
			wait "$holder" || true
			rm -f "$fifo"
			return 1
		fi
		sleep 0.1
	done
	snap=$(grep -E '^[0-9A-F]+-[0-9A-F]+-[0-9]+$' /tmp/snap.out | head -n 1)
	ok=0
	if count_rows "$PGDATABASE" "$snap" >"$tmp.counts" &&
		pg_dump -Fc --no-owner --snapshot="$snap" -f "$tmp"; then
		ok=1
	fi
	echo "COMMIT;" >&3
	exec 3>&-
	wait "$holder" || true
	rm -f "$fifo"
	if [ "$ok" -ne 1 ]; then
		rm -f "$tmp" "$tmp.counts"
		echo "backup: pg_dump lỗi, giữ nguyên các bản cũ" >&2
		return 1
	fi
	# Đổi tên sau cùng: bản dở dang không bao giờ mang đuôi .dump.
	mv "$tmp.counts" "$out.counts"
	mv "$tmp" "$out"
	echo "backup: đã ghi $out ($(wc -c <"$out") byte, $(wc -l <"$out.counts") bảng)"
	# Giữ KEEP bản mới nhất (tên có dấu thời gian UTC nên sắp theo tên là theo thời gian).
	ls -1 "$DIR"/"${PGDATABASE}"-*.dump 2>/dev/null | sort -r | tail -n +"$((KEEP + 1))" |
		while read -r old; do
			rm -f "$old" "$old.counts"
			echo "backup: xóa bản cũ $old"
		done
}

if [ "${1:-}" = "--once" ]; then
	until pg_isready -q; do sleep 2; done
	dump_once
	exit $?
fi

echo "backup: chu kỳ ${INTERVAL}s, giữ $KEEP bản trong $DIR"
until pg_isready -q; do sleep 2; done
while true; do
	dump_once || true
	sleep "$INTERVAL"
done
