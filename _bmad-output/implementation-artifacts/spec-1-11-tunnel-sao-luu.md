# Story 1.11: HTTPS công khai qua tunnel tên miền cố định và sao lưu CSDL hằng ngày

## Intent

Điện thoại mở hệ thống qua một URL HTTPS không đổi (camera, GPS, QR in sẵn, IPN VNPay). CSDL được sao lưu theo chu kỳ, khôi phục được sang CSDL trống, và có đường khôi phục thật khi CSDL chính hỏng. Phần sao lưu cơ bản đã có ở commit e84e0bb (backup.sh, restore.sh, counts.sh, service `backup`, dòng NFR-15); đợt này làm nốt khôi phục thật, tài liệu và tunnel.

## Tasks

- [x] `infra/backup/promote.sh`: đưa CSDL đã khôi phục lên làm CSDL chính. Đổi tên trong một giao dịch, CSDL cũ giữ tên `<db>_truoc_<ngày>_<giờ>` kèm dấu để quay lui; từ chối khi còn kết nối hoặc khi CSDL chưa được `restore.sh` xác nhận.
- [x] `restore.sh`: khớp số dòng thì ghi `COMMENT ON DATABASE ... 'restore-ok <tệp>'`.
- [x] `docs/sao-luu-khoi-phuc.md`: sao lưu ngay, thử khôi phục, khôi phục thật (dừng `backup` trước, chọn bản trước sự cố), quay lui.
- [x] Service `tunnel` trong `compose.yaml`: profile `tunnel`, ảnh `ngrok/ngrok:3.39.13-alpine`, `infra/tunnel/tunnel.sh`. Thiếu biến thì nằm chờ, PUBLIC_BASE_URL lệch tên miền thì cảnh báo.
- [x] `.env.example`: `TUNNEL_TOKEN`, `TUNNEL_DOMAIN`, gợi ý `COMPOSE_PROFILES=tunnel`.
- [x] `PUBLIC_BASE_URL`: validator (chỉ scheme và host, bỏ "/" cuối); test QR, return URL VNPay (cổng thật, cổng giả), link đặt mật khẩu đều theo biến.
- [x] `scripts/smoke.sh` không tính tunnel vào 7 dịch vụ; `docs/demo/checklist.md` dòng NFR-13; `docs/tunnel.md`.
- [x] PWA: manifest tải kèm cookie (`useCredentials`), để qua được trang cảnh báo của ngrok gói miễn phí.

## Quyết định

- Tag trần `ngrok/ngrok:3.39.13` không có trên Docker Hub; dùng `3.39.13-alpine` (có `/bin/sh` cho script).
- Bật tunnel bằng biến môi trường: `COMPOSE_PROFILES=tunnel` trong `.env` (hoặc `--profile tunnel`). Không bật thì không có container nào, `docker compose up` như cũ.
- Thiếu token, tên miền: container nằm chờ chứ không thoát, vì thoát thì `restart: unless-stopped` khởi động lại liên tục.
- Khôi phục thật không bao giờ xóa CSDL nào; người dùng tự `dropdb` CSDL cũ sau khi kiểm.

## Verification

- Container PostGIS tạm (`iot-scratch-db`, cổng 55432, không phải `ueh_xe`), 50 Xe, 100 Chuyến mẫu: chu kỳ 4 giây giữ 2 bản còn đúng 2 tệp; restore khớp 42 bảng; promote từ chối khi còn kết nối, khi chưa có `_restore`, khi `_restore` không có dấu; khôi phục về 100 Chuyến; quay lui rồi tiến lại.
- `tunnel.sh` trong ảnh ngrok: thiếu biến thì ghi một dòng và nằm chờ, `docker stop` dừng ngay; token giả ra `ERR_NGROK_105`; PUBLIC_BASE_URL lệch thì có cảnh báo. `docker compose config` hợp lệ, có profile thì thêm `tunnel`.
- `uv run pytest tests/test_public_base_url.py tests/test_core_clock_config.py tests/test_trace.py`.
- Chưa kiểm qua ngrok thật (chưa có token, tên miền): người dùng làm theo dòng NFR-13 của checklist.

## Hoãn

- Sao lưu ảnh (volume `media`) và tệp mô hình (volume `ml-models`): chưa nằm trong pg_dump.
- Chép bản sao lưu ra ngoài máy.
