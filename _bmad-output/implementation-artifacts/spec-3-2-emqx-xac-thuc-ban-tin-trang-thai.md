# Spec 3.2: EMQX xác thực Mã thiết bị, nhận bản tin và suy ra Trạng thái xe

Gộp story 3.2 + 3.3 (epics.md dòng ~920). Phủ NFR-14, FR-39 (phía nhận), FR-55 (mốc mất kết nối); AD-1, AD-6, AD-7.

## Intent

Broker chỉ nhận Xe có Mã thiết bị và khóa đúng, mỗi Xe chỉ chạm chủ đề của mình. Bản tin hợp lệ được lưu và Trạng thái xe luôn suy ra bằng một hàm, ưu tiên bảo trì > đang chạy > mất kết nối > đã đặt giữ > pin yếu > sẵn sàng.

## Tasks

- [x] `infra/emqx`: `emqx.conf` (authn CSDL tích hợp → HTTP, authz file → HTTP, `no_match = deny`, `deny_action = disconnect`), `acl.conf` (tài khoản `sim`), `entrypoint.sh` sinh cấu hình và tài khoản dịch vụ từ `.env`.
- [x] `compose.yaml`: `mqtt` dùng entrypoint và biến mới; `api` bật `MQTT_ENABLED`, `INTERNAL_PORT=8001`, `SCHEDULER_ENABLED`.
- [x] `app/internal.py`: ứng dụng FastAPI riêng nghe cổng nội bộ trong cùng tiến trình (uvicorn nhúng, không giành tín hiệu); `POST /internal/mqtt/auth`, `/internal/mqtt/acl` kiểm header `X-Internal-Token`.
- [x] `integrations/mqtt`: cổng `publisher()` + `RecordingPublisher`; `bridge.MqttBridge` (paho 2.2, luồng mạng riêng, tự nối lại, hàng đợi chia theo Mã thiết bị để giữ thứ tự từng Xe).
- [x] Migration 0015: `telemetry` (D4), `vehicle_status_history`, `maintenance_period` (D2, mở sẵn cho Xe nạp ở trạng thái bảo trì), cột `vehicle.lock_state`, `speed_kmh`.
- [x] `fleet/device.py`: chủ đề, ACL, xác thực, payload Pydantic, `ingest_telemetry` (bỏ `battery_pct` của xe đạp, ghi log payload sai, `v` lạ, mã lạ).
- [x] `fleet/status.py`: `derive_status` (thuần), `recompute_status` (khóa dòng, ghi lịch sử, phát sự kiện), nguồn Chuyến/Đặt giữ do mô-đun khác đăng ký, `scan_offline` có ân hạn từ lúc bắt đầu nghe MQTT.
- [x] `fleet/events.py`: điểm phát sự kiện sau commit gom một chỗ (thay bằng `core.events` khi gộp 1.5).
- [x] `jobs/registry.py`: APScheduler 3.11, job `fleet.status_scan` (10 giây, chỉ chạy khi đang nối broker).
- [x] `docs/api/device-contract.md` viết lại theo AD-6.

## AC

- Mã thiết bị lạ hoặc khóa sai bị từ chối ở CONNECT; đúng thì vào được.
- `dev-A` publish `v1/dev/dev-B/telemetry` bị ngắt, subscribe `v1/dev/dev-B/cmd` bị từ chối; chỉ `telemetry`, `ack` (publish) và `cmd` (subscribe) của chính mình.
- Tài khoản `backend`, `sim` nằm trong CSDL tích hợp của EMQX; hợp đồng ghi đủ chủ đề, QoS, payload, chu kỳ, cách tính khóa Xe ảo.
- Bản tin đúng hợp đồng lưu đủ trường theo Loại xe; Xe cập nhật vị trí, pin, lúc nghe; `fleet.telemetry_received` phát sau commit. Xe đạp gửi pin thì bỏ; sai định dạng, `v` lạ bị bỏ và ghi log.
- `recompute_status` là nơi duy nhất ghi `vehicle.status` (ngoài giá trị ban đầu của bộ nạp); đổi thì ghi `vehicle_status_history`, phát `fleet.vehicle_status_changed`; kiểm thử đơn vị phủ sáu trạng thái và mọi cặp chồng nhau.

## Verification

- `uv run pytest -q tests/test_fleet_status.py tests/test_fleet_telemetry.py tests/test_mqtt_internal.py`.
- Broker thật (đã chạy 14/12): EMQX riêng với cấu hình `infra/emqx` + api chạy ở máy; 12 trường hợp đạt: đúng khóa vào được, sai khóa/mã lạ/ẩn danh/client id khác bị từ chối, sub cmd của mình được, sub cmd xe khác bị từ chối, pub telemetry xe khác bị ngắt, bản tin vào bảng `telemetry`, `sim` không publish được `sim/control`, `backend` publish được.
- Kiểm chứng NFR-14 nhanh: `mosquitto_pub -u dev-000000000000 -P sai ...` trả "not authorised".

## Hoãn

- Nguồn "có Chuyến đang mở", "Đặt giữ còn hạn": `trips` gọi `status.register_trip_source`, `register_reservation_source` ở story 4.6, 4.8. Hiện chưa có nguồn nên không Xe nào thành "đang chạy"/"đã đặt giữ" qua đường này (lệnh mở chuyến đang chờ thêm ở 3.5).
- Sự kiện: tạm phát qua `fleet/events.py`; khi gộp 1.5 đổi thân `emit` sang `core.events` và khai báo schema SSE.
- `driving_event` (bảng riêng, story 10.4) đọc từ `telemetry.events`; story này chỉ lưu nguyên mảng.
- `vehicle.station_id` không đổi theo vị trí bản tin (việc của trips khi kết thúc Chuyến).
- Bỏ bản tin đến trễ không theo thứ tự (`device_ts` cũ hơn bản đã có): chưa cần ở quy mô demo.
