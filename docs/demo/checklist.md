# Kịch bản demo thủ công

Story 1.11 thêm bước kiểm HTTPS qua tunnel; story 15.3 hoàn thiện kịch bản demo trên máy mới.

Mỗi dòng có mã yêu cầu là một kiểm tra thủ công mà `scripts/trace.py` tính vào bảng truy vết
(AD-32). Chỉ ghi việc máy không kiểm được; việc kiểm được thì viết kiểm thử.

| Mã | Bước kiểm | Đạt khi |
| --- | --- | --- |
| NFR-16 | Trên máy mới: clone repo, chép `.env.example` thành `.env`, chạy `docker compose up -d`, rồi `sh scripts/smoke.sh` | Mọi dòng của smoke báo "đạt", đủ 7 dịch vụ |
| NFR-15 | Đặt `BACKUP_INTERVAL_SECONDS=60`, `BACKUP_KEEP=3` trong `.env`, chạy `docker compose up -d backup`, chờ 4 phút; rồi chạy `docker compose exec backup sh /backup/restore.sh` | Thư mục `backups/` có đúng 3 tệp `.dump` mới nhất kèm `.counts`; lệnh khôi phục in "khớp số dòng … bảng với lúc sao lưu" và CSDL `ueh_xe_restore` mở được |
