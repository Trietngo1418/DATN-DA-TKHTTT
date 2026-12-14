# Hợp đồng MQTT giữa thiết bị và backend

Hợp đồng chung cho Xe thật (ESP32 + 4G) và Trình giả lập (AD-6, AD-30). Swagger không mô tả MQTT nên mọi chi tiết nằm ở đây. Payload là JSON UTF-8, luôn có `"v": 1`; đổi định dạng thì tăng `v` và backend nhận cả hai bản trong thời gian chuyển. Thời điểm viết ISO 8601 có múi giờ, ví dụ `"2026-11-27T01:12:05Z"`.

## Kết nối và xác thực

| Mục | Giá trị |
|---|---|
| Broker | EMQX 5.9, MQTT 3.1.1, cổng 1883 (`mqtt:1883` trong mạng compose) |
| Username | Mã thiết bị, dạng `dev-` + 12 ký tự `[a-z0-9]`, ví dụ `dev-8f3k2m9q1x7a` |
| Client id | Trùng username. Khác thì bị từ chối |
| Mật khẩu | Khóa bí mật của Xe |
| Keepalive | 30 giây khuyến nghị |

Khóa bí mật:

- Xe thật: khóa ngẫu nhiên cấp lúc thêm Xe, hiện đúng một lần trên màn thêm Xe (FR-28).
- Xe có cờ `is_simulated`: `HMAC-SHA256(SIM_PROVISION_KEY, mã thiết bị)` viết hex chữ thường, để Trình giả lập tự tính được.

```python
import hashlib, hmac
secret = hmac.new(SIM_PROVISION_KEY.encode(), b"dev-8f3k2m9q1x7a", hashlib.sha256).hexdigest()
```

CSDL chỉ lưu bản băm `sha256:` của khóa. EMQX hỏi backend qua `POST /internal/mqtt/auth` trên cổng nội bộ 8001 của `api` (header `X-Internal-Token`; Caddy không proxy, không ra tunnel). Mã không có trong CSDL, khóa sai hay client ẩn danh đều bị từ chối ngay ở bước CONNECT (`Not authorized`).

Tài khoản dịch vụ nằm trong CSDL tích hợp của EMQX (nạp từ `.env` lúc container `mqtt` khởi động, xem `infra/emqx/`):

| Tài khoản | Dùng cho | Quyền |
|---|---|---|
| `backend` | bộ nhận MQTT của `api` | superuser |
| `sim` | client điều khiển của Trình giả lập | subscribe `sim/control/#`, publish `sim/status`; không gì khác |

## Chủ đề và quyền

| Chủ đề | Chiều | QoS | Ai được |
|---|---|---|---|
| `v1/dev/<mã>/telemetry` | Xe → backend | 0 | thiết bị `<mã>` publish |
| `v1/dev/<mã>/ack` | Xe → backend | 1 | thiết bị `<mã>` publish |
| `v1/dev/<mã>/cmd` | backend → Xe | 1 | thiết bị `<mã>` subscribe |

Thiết bị chỉ chạm ba chủ đề của chính mình (`POST /internal/mqtt/acl`). Publish sai chủ đề thì broker ngắt kết nối; subscribe sai chủ đề (kể cả ký tự đại diện `+`, `#`) bị từ chối.

## Bản tin `telemetry`

```json
{
  "v": 1,
  "ts": "2026-11-27T01:12:05Z",
  "lat": 10.7101, "lon": 106.6745,
  "speed_kmh": 14.2,
  "lock": "unlocked",
  "accel": { "x": 0.12, "y": -0.31, "z": 9.79 },
  "tilt_deg": 4.0,
  "battery_pct": 82,
  "events": [ { "kind": "hard_brake", "ts": "2026-11-27T01:12:01Z", "lat": 10.7100, "lon": 106.6744 } ]
}
```

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `ts` | thời điểm | giờ thiết bị đọc cảm biến |
| `lat`, `lon` | số thực | WGS84 |
| `speed_kmh` | số thực ≥ 0 | quá tốc độ do server tính, thiết bị không báo |
| `lock` | `locked` \| `unlocked` | |
| `accel` | `{x, y, z}` m/s² | |
| `tilt_deg` | 0–180 | góc nghiêng so với phương thẳng đứng |
| `battery_pct` | 0–100 | chỉ Xe điện; xe đạp thường bỏ trường này (gửi thì backend bỏ qua) |
| `events` | danh sách, có thể rỗng | Sự kiện thiết bị tự phát hiện: `hard_brake`, `hard_accel`, `fall` |

Backend lưu mỗi bản tin hợp lệ vào bảng `telemetry`, cập nhật vị trí, pin, khóa, tốc độ, lúc nghe gần nhất của Xe, tính lại Trạng thái xe (AD-7) rồi phát `fleet.telemetry_received`. Payload không phải JSON, sai kiểu hay `v` lạ bị bỏ và ghi log.

### Chu kỳ gửi (FR-39)

| Tình huống | Chu kỳ |
|---|---|
| Đang chạy: đang mở khóa hoặc đang chuyển động | 10 giây |
| Đỗ yên | 5 phút (hồ sơ demo của Trình giả lập: 60 giây) |
| Có Sự kiện lái, đổ xe, bắt đầu chuyển động lúc đang khóa | gửi ngay |
| Vừa khởi động (mặc định khóa), vừa thực hiện một lệnh | gửi ngay |

Backend coi Xe mất kết nối khi không nghe quá mốc cấu hình FR-55: Xe đỗ 15 phút, Xe đang chạy 60 giây.

## Lệnh `cmd` và xác nhận `ack`

`cmd` (backend → Xe, QoS 1):

```json
{ "v": 1, "cmd_id": "5d0c…", "kind": "lock", "issued_at": "2026-11-27T01:12:05Z", "expires_at": "2026-11-27T01:12:35Z" }
```

`kind` là `lock`, `unlock` hoặc `beep`. Thiết bị bỏ lệnh đã quá `expires_at`, không thực hiện và không trả lời. Lệnh nhận lại (QoS 1 gửi trùng) thì trả lại đúng `ack` cũ, không làm lại.

`ack` (Xe → backend, QoS 1):

```json
{ "v": 1, "cmd_id": "5d0c…", "ok": true, "lock": "locked", "ts": "2026-11-27T01:12:07Z" }
```

Sau khi thực hiện, thiết bị gửi thêm một bản tin `telemetry` ngay (lệnh còi dùng để lấy vị trí mới khi trả xe). Backend giữ hạn 30 giây của lệnh (AD-8); chi tiết xử lý ở story 3.5.
