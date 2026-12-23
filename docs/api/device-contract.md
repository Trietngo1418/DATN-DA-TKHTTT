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

Sau khi thực hiện, thiết bị gửi thêm một bản tin `telemetry` ngay (lệnh còi dùng để lấy vị trí mới khi trả xe). `ok: false` nghĩa là thiết bị không làm được lệnh.

### Backend giữ hạn 30 giây (AD-8, FR-40)

- Mỗi lệnh là một dòng `vehicle_command` (`kind`, `purpose` `trip_start` | `trip_end` | `remote` | `compensate`, `status` `pending` | `succeeded` | `failed`, `sent_at`, `deadline_at = sent_at + 30 giây`, `acked_at`, `late_ack_at`). Dòng được commit trước, `cmd` publish sau; `cmd_id` là id của dòng.
- Mỗi Xe tối đa một lệnh khóa/mở đang chờ (partial unique index); gửi thêm trả 409 `COMMAND_PENDING`. Lệnh còi không giới hạn.
- `ack` đổi lệnh bằng `UPDATE … WHERE status = 'pending' RETURNING`: `ok: true` thành `succeeded`, `ok: false` thành `failed`; phát `fleet.command_succeeded` hoặc `fleet.command_failed`. Ack trùng bị bỏ.
- Job `commands.expire` mỗi giây: lệnh chờ quá `deadline_at` thành `failed`. Ack tới sau đó chỉ ghi `late_ack_at`; nếu là ack mở (`lock: unlocked`) thì server gửi ngay lệnh khóa bù (`purpose = compensate`).
- Lần đầu nối broker sau khi api khởi động, `fleet.reconcile()` đóng lệnh quá hạn và gửi lệnh khóa bù cho Xe báo `unlocked` mà không có Chuyến.
- Nhân viên: `POST /api/v1/staff/vehicles/{id}/commands` (`{"kind": "lock"}`, trả 202 và lệnh đang chờ), `GET /api/v1/staff/commands/{id}` (hỏi lại mỗi giây khi mất SSE).

## Điều khiển Trình giả lập (AD-30)

Trình giả lập (`simulator/`) là tiến trình riêng, không import mã backend, không chạm CSDL. Mỗi Xe ảo là một client MQTT với Mã thiết bị thật và khóa tự tính bằng HMAC, nói đúng hợp đồng ở trên. Client điều khiển `ueh-sim` (tài khoản `sim`) chỉ nghe `sim/control/#` và báo `sim/status`; chỉ backend được publish vào `sim/control/#`.

### `sim/control/fleet`: danh sách Xe ảo

Backend phát (QoS 1, giữ lại) khi nối broker, mỗi phút (job `sim.publish_fleet`) và sau commit của giao dịch gọi `fleet.service.catalog_changed` (thêm, sửa, xóa Xe):

```json
{ "v": 1, "at": "2026-12-14T09:59:34Z", "vehicles": [
  { "code": "N-01", "device_code": "dev-0123456789ab", "vehicle_type": "e_scooter", "lat": 10.7040, "lon": 106.6412, "battery_pct": 54 }
] }
```

Tin không chứa khóa. Trình giả lập nối Xe mới trong danh sách (giãn 50 ms mỗi client), ngắt Xe không còn trong danh sách; Xe đã chạy giữ nguyên trạng thái khi danh sách phát lại. Vị trí, pin chỉ là điểm xuất phát lúc Xe ảo khởi động.

### `sim/status`: Trình giả lập báo sống

Mỗi 10 giây: `{ "v": 1, "at": "…", "vehicles": 50, "connected": 50, "moving": 3, "active": { "N-04": ["fall"] } }`.

### Hành vi Xe ảo

- Khởi động lại: khóa, đứng yên, gửi một bản tin ngay; chu kỳ như bảng FR-39.
- Xe đi tới một Bãi trong Cơ sở N (cả ba loại) do người thuê tự lái trong app: Chuyến vừa bắt đầu thì backend gửi `sim/control/drive_end`, Xe đứng yên tới khi có khung lái, đổi sang Bãi khác trong Cơ sở N cũng không tự chạy. Các ý dưới đây áp dụng cho Chuyến sang Cơ sở khác (xe đạp, xe đạp điện), Xe ở Cơ sở khác và khách mô phỏng. Đang tự chạy sang Cơ sở khác mà đổi điểm đến về Cơ sở N khi Xe còn trong sân trường thì Xe dừng lại, chờ người lái.
- Mở khóa: sau 5 giây Xe tự chạy theo một tuyến lưu sẵn (`simulator/sim/routes/routes.json`, sinh bằng `uv run python -m app.cli export-sim-routes --out ../simulator/sim/routes/routes.json`) xuất phát cách Xe dưới 80 m: scooter điện khoảng 13 km/h, xe đạp điện 17 km/h, xe đạp 12 km/h. Xe điện hao pin theo quãng đường (4 và 2,5 %/km). Không gọi dịch vụ tìm đường.
- Khóa: dừng ngay. Hết tuyến: dừng ở Bãi xe đích, vẫn mở khóa tới khi có lệnh khóa.

### `sim/control/<kịch bản>`: kịch bản cho một Xe ảo (story 3.5)

Quản trị viên gọi `POST /api/v1/staff/sim/scenarios`; backend kiểm Xe (có, là Xe ảo, đúng Loại) rồi publish (QoS 1, không giữ lại):

```json
{ "v": 1, "id": "3f1c…", "at": "2026-12-14T10:16:07Z", "code": "N-03", "device_code": "dev-0123456789ab", "params": {} }
```

| Kịch bản | `params` | Xe ảo làm gì |
|---|---|---|
| `route` | `route` (tên tuyến, tùy chọn) | chạy theo tuyến lưu sẵn (tuyến gần nhất nếu bỏ trống) |
| `battery_drop` | `battery_pct` (mặc định 15) | pin còn mức này; chỉ Xe điện |
| `hard_brake`, `hard_accel` | | sự kiện vào `events` của bản tin kế tiếp, gửi ngay; gia tốc dọc −6,5 / +4,5 m/s² |
| `fall` | | đổ: dừng, nghiêng 85°, sự kiện `fall`, gửi ngay; nằm đó tới khi `reset` hay chạy lại |
| `disconnect` | `seconds` (mặc định 120, tối đa 3600) | ngắt MQTT rồi tự nối lại; trong lúc ngắt vẫn di chuyển, không nhận lệnh |
| `move_without_trip` | | vẫn khóa mà di chuyển chậm (khoảng 6 km/h) theo tuyến gần hay đường thẳng 120 m |
| `reset` | | về bình thường: dừng, dựng xe, nối lại nếu đang ngắt |

Tin trùng `id` (QoS 1 gửi lại) bị bỏ; `device_code` không khớp Xe ảo thì bỏ. Mọi thay đổi tới backend chỉ qua `telemetry` như xe thật, Trình giả lập không chạm CSDL. `GET /api/v1/staff/sim/status` trả bản `sim/status` mới nhất, thêm `active` (kịch bản đang có hiệu lực theo mã xe) và `online` (báo trong 30 giây gần nhất).

### `sim/control/place`: dời xe sang chỗ mới (22/12)

Nhân viên kéo xe sang bãi khác hoặc tới một điểm trên bản đồ (`POST /api/v1/staff/vehicles/{id}/move`): backend ghi `last_location`, Bãi xe, Cơ sở và nhật ký thao tác. Xe giả lập thì sau commit backend publish thêm (QoS 1):

```json
{ "v": 1, "id": "…", "at": "…", "code": "N-05", "device_code": "dev-0123456789ab", "lon": 106.6405, "lat": 10.7059 }
```

Xe ảo đứng yên ở chỗ mới và gửi `telemetry` ngay. Xe thật không nhận gì: GPS trên xe vẫn là nguồn đúng, bản tin kế tiếp ghi đè vị trí nhân viên nhập. Xe có Chuyến (`409 VEHICLE_IN_TRIP`) hoặc đang được giữ chỗ (`409 VEHICLE_RESERVED`) thì không dời được; mất kết nối broker thì `503 MQTT_UNAVAILABLE` và không ghi gì.

### `sim/control/drive`, `sim/control/drive_end`: lái xe trong app (21/12, chuyển sang người thuê 22/12)

Màn lái xe của Người thuê (`/app/chuyen/lai`, chỉ Xe ảo ở Cơ sở N đi tới Bãi trong Cơ sở N, chỉ Xe của Chuyến đang mở) gửi khoảng 4 khung mỗi giây qua `POST /api/v1/me/trips/current/drive`; backend kiểm (Chuyến của người gửi, Xe ảo, trong 700 m quanh tâm Cơ sở N, các trường trong khoảng), bỏ khung tới sát khung trước dưới 100 ms (trừ khung có sự kiện) rồi publish:

```json
{ "v": 1, "id": "…", "at": "…", "code": "N-05", "device_code": "dev-0123456789ab",
  "frame": { "lon": 106.6405, "lat": 10.7059, "heading": 92.0, "speed_kmh": 12.4, "ax": -7.1, "ay": 0.4, "tilt_deg": 6.5, "events": ["hard_brake"] } }
```

Lúc mở màn, `POST /api/v1/me/trips/current/drive/start` gửi một khung tốc độ 0 tại chỗ để giữ Xe cho phiên lái này.

Khung thường QoS 0, khung có sự kiện QoS 1 (Trình giả lập bỏ tin trùng `id`). Xe ảo nhận khung thì thôi tự chạy, đứng đúng vị trí, tư thế trong khung, gửi `telemetry` mỗi giây và gửi ngay khi có sự kiện; `accel.x` của bản tin là gia tốc dọc lớn nhất (theo trị tuyệt đối), `tilt_deg` là góc nghiêng lớn nhất từ bản tin trước (đổ rồi dựng ngay vẫn vào bản tin). `POST /api/v1/me/trips/current/drive/end` publish `sim/control/drive_end` (QoS 1): Xe đứng yên tại chỗ, nghiêng từ 60° trở lên thì coi như đang nằm (85°). Không còn khung nào trong 10 giây thì Xe ảo tự thôi lái như vậy. Khi đang lái, `sim/status` có thẻ `manual` cho Xe.

Ngưỡng màn lái dùng (`GET /api/v1/me/trips/current/drive`): phanh gấp −6,5 m/s², tăng tốc gấp +4,5 m/s² (như kịch bản trên); đổ khi góc nghiêng vượt phân vị 99 của đặc trưng `max_tilt_deg` trong mô hình bất thường đang dùng (mặc định 20°). Sự kiện vẫn đi theo `events` của `telemetry` nên Điểm lái và Cảnh báo đổ xe là của hệ thống thật.

Lái chung: mỗi lần nhận khung, backend trả danh sách người khác đang ở gần (`others`: mã Xe, vị trí, hướng, tốc độ, `walker` khi người đó đã xuống xe đi bộ, `away` khi người đó thoát giữa chừng và Xe còn nằm lại, tối đa 30 phút), lượt vẫy tay (`waves`) và `out_of_zone`. Bình thường 4 khung mỗi giây, có người khác trong 25 m thì 8 khung mỗi giây. Danh sách không có tên hay thông tin cá nhân.

Ảnh trả xe chụp trong cảnh 3D mà Xe chồng lên một xe khác thì bị từ chối `409 PARKING_SPOT_TAKEN`, không gọi AI và không mất lượt chụp.

Phiên lái gắn với người lái: mỗi khung mang `session_id` do trình duyệt tạo; khung của tài khoản hay phiên khác trong 10 giây sau khung cuối bị từ chối `409 DRIVE_BUSY`. Backend bỏ khung có vị trí suy ra tốc độ quá 40 km/h so với khung nhận trước, gạt sự kiện cùng loại lặp lại trong 1 giây. Không lái Xe đang bảo trì (`409 DRIVE_MAINTENANCE`) hay Xe đang trong Chuyến của người thuê khác tài khoản demo `lananh.nguyen@st.ueh.edu.vn` (`409 DRIVE_TRIP_OTHER`); `GET` trả lý do ở trường `blocked`.
