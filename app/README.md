# App người thuê + Dashboard vận hành

Sẽ scaffold bằng `flutter create` ở tuần 5–6 (làm sau khi backend chạy).

## App người thuê (Flutter)

Màn hình theo flow TNGo: **Bản đồ trạm** (số xe + % pin từng xe) → **Quét QR** (`mobile_scanner`) → **Đang thuê** (đồng hồ phút + nút khóa tạm giữa chuyến) → **Trả xe** (chỉ cho phép trong geofence trạm) → **Ví** (mock nạp MoMo/ZaloPay) → Lịch sử chuyến.

Packages dự kiến: `mobile_scanner`, `flutter_map` (OSM, khỏi cần API key) hoặc `google_maps_flutter`, `dio`, `web_socket_channel`.

## Dashboard vận hành (web)

Bản đồ toàn đội xe realtime (subscribe MQTT qua WebSocket EMQX), cảnh báo trộm/pin yếu/mất sóng, lệnh khóa-mở-hú còi từ xa, log chuyến. Làm bằng 1 trang React/Next đơn giản hoặc Grafana nếu thiếu thời gian.
