# Sao lưu và khôi phục CSDL (NFR-15)

## Cái gì đang chạy

Container `backup` trong `compose.yaml` chạy `infra/backup/backup.sh`:

- `pg_dump -Fc` CSDL `POSTGRES_DB` mỗi `BACKUP_INTERVAL_SECONDS` giây (mặc định 86400, tức hằng ngày).
- Giữ `BACKUP_KEEP` bản mới nhất (mặc định 7), bản cũ hơn tự xóa.
- Tệp nằm ở thư mục `backups/` của repo (không commit): `ueh_xe-<giờ UTC>.dump` kèm `.counts` là số dòng từng bảng lúc sao lưu.

Sao lưu không gồm ảnh tải lên (volume `media`) và tệp mô hình học máy (volume `ml-models`). Thư mục `backups/` nằm cùng máy; muốn an toàn khi hỏng ổ thì chép nó sang ổ khác hay lên mây.

Lệnh dưới đây chạy ở gốc repo. Trên Git Bash, thêm `MSYS_NO_PATHCONV=1` trước `docker compose`, không thì đường dẫn `/backup/...` bị đổi thành `C:/Program Files/Git/backup/...`. PowerShell không cần.

## Sao lưu ngay

```sh
docker compose exec backup sh /backup/backup.sh --once
```

## Thử khôi phục (không đụng CSDL đang chạy)

```sh
docker compose exec backup sh /backup/restore.sh
```

Lệnh tạo CSDL `ueh_xe_restore` từ bản mới nhất rồi so số dòng với tệp `.counts`. Đúng thì in `restore: khớp số dòng N bảng với lúc sao lưu`. Muốn dùng bản cũ hơn thì đưa đường dẫn:

```sh
docker compose exec backup sh /backup/restore.sh /backups/ueh_xe-20261214T020000Z.dump
```

## Khôi phục thật khi CSDL hỏng hay mất dữ liệu

1. Dừng mọi thứ nối vào CSDL, kể cả `backup`: nếu để chạy, nó tiếp tục sao lưu CSDL đã hỏng và xoay vòng xóa mất bản tốt.
   ```sh
   docker compose stop api sim backup
   ```
2. Chép thư mục `backups/` ra chỗ khác để giữ nguyên các bản tốt.
3. Chọn bản sao lưu có trước sự cố. Tên tệp ghi giờ UTC (giờ Việt Nam trừ 7); tệp `.counts` cùng tên cho biết số dòng từng bảng lúc đó.
   ```sh
   ls backups/
   ```
4. Khôi phục bản đã chọn sang CSDL phụ `ueh_xe_restore`, chờ dòng "khớp số dòng":
   ```sh
   docker compose run --rm --entrypoint sh backup /backup/restore.sh /backups/ueh_xe-20261214T020000Z.dump
   ```
5. Đưa bản khôi phục lên làm CSDL chính. CSDL hỏng không bị xóa mà đổi tên thành `ueh_xe_truoc_<ngày>_<giờ UTC>`:
   ```sh
   docker compose run --rm --entrypoint sh backup /backup/promote.sh
   ```
   Lệnh từ chối nếu còn kết nối vào CSDL, hoặc `ueh_xe_restore` chưa được `restore.sh` xác nhận khớp số dòng (khôi phục dở, lệch số dòng, CSDL thừa từ lần thử trước).
6. Chạy lại. `api` tự nâng lược đồ lên bản mới nhất nếu bản sao lưu cũ hơn mã:
   ```sh
   docker compose start api sim backup
   ```
7. Muốn quay lui về CSDL trước khi khôi phục: làm lại bước 1, rồi đưa tên ở bước 5 vào lệnh:
   ```sh
   docker compose run --rm --entrypoint sh backup /backup/promote.sh ueh_xe_truoc_20261214_090000
   ```
8. Kiểm tra web xong, khi chắc không cần nữa thì xóa CSDL cũ:
   ```sh
   docker compose exec db dropdb -U ueh ueh_xe_truoc_20261214_090000
   ```

Thay `ueh` bằng `POSTGRES_USER` trong `.env` nếu đã đổi.

## Đã thử

Ngày 14/12/2026 trên CSDL tạm (container PostGIS riêng, cổng 55432, không phải `ueh_xe`), 50 Xe và 100 Chuyến mẫu:

- Chu kỳ 4 giây, giữ 2 bản: sau 20 giây còn đúng 2 tệp `.dump` mới nhất kèm `.counts`.
- `restore.sh`: khớp số dòng 42 bảng, CSDL khôi phục ở phiên bản lược đồ 0074.
- Xóa hết Chuyến rồi chạy `promote.sh`: còn một kết nối, chưa có `_restore`, hay `_restore` không có dấu khớp số dòng thì lệnh từ chối; sau `restore.sh` thì CSDL chính về lại 100 Chuyến, CSDL hỏng giữ tên `_truoc_<ngày>_<giờ>`.
- Quay lui bằng `promote.sh <tên _truoc_>` rồi tiến lại: số Chuyến đổi đúng 0 rồi 100.
