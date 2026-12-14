# Spec 5.5: Cảnh báo tự động theo ngưỡng, danh sách Cảnh báo, nhận việc và đóng (backend)

Gộp story 5.5 + 5.6 (epics.md dòng ~1760). Phủ FR-27 (bốn ngưỡng; quy trình trạng thái, người nhận việc, thời điểm), FR-30 (Cảnh báo ra khỏi Vùng hoạt động theo Loại xe), FR-55 (mốc mất kết nối); UC30; AD-10, AD-23, AD-19. Phần giao diện (màn Cảnh báo QT-03, thông báo nổi QT-04, chuông) thuộc agent quản trị.

## Intent

Hệ thống tự mở Cảnh báo khi Xe điện pin yếu, Xe mất kết nối, Xe di chuyển khi không có Chuyến hoặc ra khỏi Vùng hoạt động của Loại xe. Cùng một sự cố chỉ có một Cảnh báo. Nhân viên nhận việc rồi đóng; danh sách lưu người nhận việc và thời điểm từng lần đổi; Cảnh báo mới và mỗi lần đổi tới giao diện qua SSE.

## Tasks

- [x] Enum `AlertStatus` (`new`, `in_progress`, `resolved`), `AlertSource` (`threshold`, `ml`), `AlertSeverity` (`low`, `medium`, `high`) trong `core/enums.py`.
- [x] Migration 0060 `alert` (D14): CHECK cho bốn bộ mã và cho trạng thái khớp người nhận việc, mốc thời gian; partial unique `uq_alert_open_key` (mỗi `dedupe_key` tối đa một Cảnh báo chưa xử lý). Thêm `detail` (số liệu lúc phát hiện) và `cleared_at` (điều kiện đã hết).
- [x] `fleet/alerts.py`: `open_alert` là nơi duy nhất thêm dòng (khóa advisory theo `dedupe_key`, gộp thì cập nhật `last_seen_at`, nâng mức, thay `detail`); `clear`; `check_on_ingest`; `scan`; `run_scan` (luật ngưỡng rồi các bước đăng ký thêm, mỗi bước một giao dịch); `claim`, `resolve`.
- [x] `fleet/device.ingest_telemetry` gọi `check_on_ingest` sau hook bản tin, trước khi phát `fleet.telemetry_received`.
- [x] Job `alerts.scan` mỗi `ALERTS_SCAN_SECONDS` (mặc định 60) trong `jobs/registry.interval_jobs`; mất broker thì vẫn quét pin, bỏ kết luận mất kết nối.
- [x] Ra khỏi Vùng hoạt động dùng `catalog.service.in_operating_zone` (`ST_Covers`, Loại xe chưa có vùng thì coi là trong vùng).
- [x] API `GET /api/v1/staff/alerts` (lọc `status`, `kind` lặp được, `vehicle_id`; phân trang; quyền `fleet.view`), `POST …/{id}/claim`, `POST …/{id}/resolve` (quyền `alert.handle`).
- [x] SSE `fleet.alert_opened`, `fleet.alert_changed` (schema `AlertEvent`, `staff=True`).
- [x] `accounts.repo.names_by_id` cho tên người nhận việc.
- [x] `web/openapi.json`, `web/src/api/schema.d.ts` sinh lại.

## Quyết định

- Hai nơi kiểm, hai nhóm khóa: bản tin kiểm `moving_without_trip`, `out_of_zone`; job kiểm `low_battery`, `offline`. Không giao dịch nào giữ khóa của nhóm kia nên không khóa chéo.
- `moving_without_trip`: tốc độ > 2 km/h (cùng ngưỡng "chuyển động" của AD-7), không có Chuyến (nguồn `trips` đăng ký) và không có lệnh mở chuyến đang chờ. Mức `high`.
- `offline`: cùng hàm `status.is_offline` của AD-7 (đỗ 15 phút, đang chạy 1 phút, lấy từ cấu hình FR-55). Xe đang có Chuyến mức `high`, đang đỗ `medium`. `low_battery` mức `low`, `out_of_zone` mức `medium`.
- Cảnh báo không tự đóng. Điều kiện hết thì ghi `cleared_at` và phát `fleet.alert_changed`. Luật ngưỡng chỉ mở Cảnh báo mới cho khóa đã đóng khi điều kiện đã hết ít nhất một lần, để Xe vẫn pin yếu sau khi nhân viên đóng việc không hiện lại mỗi phút. Nguồn học máy không có điều kiện hết nên phát hiện sau khi đóng là Cảnh báo mới.
- Đóng phải qua nhận việc (mới → đang xử lý → đã xử lý); chỉ người đã nhận việc đóng được. Bấm lại cùng thao tác trả nguyên Cảnh báo.
- Xe đang bảo trì không sinh Cảnh báo ngưỡng (Xe đã nằm trong tay nhân viên).
- Lần gộp chỉ cập nhật `last_seen_at` thì không phát sự kiện (tránh mỗi phút 50 sự kiện).

## AC

- Cùng một Xe mất kết nối qua nhiều chu kỳ: một Cảnh báo chưa xử lý, các lần sau chỉ cập nhật `last_seen_at`.
- Xe đang đỗ chạy khi không có Chuyến: Cảnh báo `moving_without_trip` sinh ngay khi nhận bản tin.
- Xe đang có Chuyến im lặng quá 1 phút: `alerts.scan` sinh `offline`; Xe đang đỗ phải quá 15 phút.
- Xe điện pin dưới 20%: `low_battery`; xe đạp thường không.
- Scooter điện ra ngoài khuôn viên: `out_of_zone` (`ST_Covers` trên Vùng hoạt động của Loại xe); xe đạp, xe đạp điện trên tuyến giữa hai Cơ sở hoặc ở Cơ sở khác thì không.
- `GET /staff/alerts` lọc theo trạng thái, loại, Xe; nhận việc rồi đóng đổi trạng thái; danh sách hiện người nhận việc và thời điểm từng lần đổi; người khác không nhận lại, không đóng được (409 `ALERT_TAKEN`); Người thuê bị 403.
- `fleet.alert_opened`, `fleet.alert_changed` tới nhân viên qua SSE.

## Verification

- `cd backend && uv run ruff format app tests && uv run ruff check app tests && uv run pytest -q`: 387 passed (`test_fleet_alerts.py` 15).
- Kiểm thử bản tin đi qua đúng `telemetry_handler` của cầu nối MQTT với bytes như trên dây; mốc thời gian dùng đồng hồ giả.
- Không chạy thử trên stack compose: stack đang chạy là của bản gốc, migration 0060 sẽ đổi CSDL dùng chung.

## Hoãn

- Bước chấm Isolation Forest (FR-44): `ml` đăng ký bằng `alerts.register_scan_step(fn)` rồi gọi `fleet.alerts.open_alert(..., source="ml")` cho `fall`, `odd_route`, `odd_battery_drain`.
- `GET /staff/work-queue` (hàng việc gộp, story 5.7).
- Màn Cảnh báo, thông báo nổi, chuông: agent quản trị. Mã lỗi mới cần chữ tiếng Việt: `ALERT_NOT_FOUND`, `ALERT_TAKEN`, `ALERT_NOT_CLAIMED`, `ALERT_RESOLVED`.
- Spine (AD-33) chưa liệt kê bộ mã `AlertStatus`, `AlertSource`, `AlertSeverity`, cột `detail`, `cleared_at`: cần ghi bổ sung.
