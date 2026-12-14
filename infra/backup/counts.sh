#!/bin/sh
# Hàm dùng chung cho backup.sh và restore.sh: in "<bảng> <số dòng>" cho mọi bảng của schema public.
# Đối số thứ hai (tùy chọn) là snapshot xuất từ pg_export_snapshot() để đếm đúng thời điểm sao lưu.

COUNT_SQL="SELECT table_name || ' ' || (xpath('/row/c/text()', query_to_xml(
  format('SELECT count(*) AS c FROM public.%I', table_name), false, true, '')))[1]::text
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'spatial_ref_sys'
ORDER BY table_name;"

count_rows() {
	db=$1
	snap=${2:-}
	if [ -n "$snap" ]; then
		psql -qAt -v ON_ERROR_STOP=1 -d "$db" <<SQL
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET TRANSACTION SNAPSHOT '$snap';
$COUNT_SQL
COMMIT;
SQL
	else
		psql -qAt -v ON_ERROR_STOP=1 -d "$db" -c "$COUNT_SQL"
	fi
}
