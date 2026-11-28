#!/bin/sh
# Container sao lưu. Story 1.12 thêm pg_dump -Fc theo chu kỳ, giữ BACKUP_KEEP bản, và restore.sh.
set -eu

echo "backup: container sẵn sàng, giữ ${BACKUP_KEEP:-7} bản; lịch pg_dump bật ở story 1.12"
while true; do
	sleep 3600
done
