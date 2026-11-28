# Hợp đồng MQTT giữa thiết bị và backend

Bản nháp chuyển nguyên văn từ `backend/README.md` cũ (kế hoạch 07/2026). Story 3.3 đến 3.5 viết lại theo AD-6 của spine kiến trúc.

| Topic | Chiều | Nội dung |
|---|---|---|
| `sc/{id}/tele` | node → server | JSON: `{lat, lng, spd, vbat, soc, amp, locked, ts}` — 30s khi mở khóa, 5 phút khi khóa. QoS 1 |
| `sc/{id}/evt` | node → server | `unlock_ok, lock_ok, theft, fall, low_batt, geofence_exit` |
| `sc/{id}/cmd` | server → node | `unlock, lock, beep, slow_on, slow_off, reboot, ota{url}` |
| LWT `sc/{id}/status` | broker | `offline` khi node mất sóng |

## Ghi chú giữ lại từ kế hoạch 07/2026

- API dự kiến lúc đó: `POST /auth/otp` · `POST /rides/start` (từ QR chứa `{id}`) · `POST /rides/end` (chỉ khi GPS trong geofence trạm, PostGIS `ST_Contains`) · `GET /stations` · `GET /wallet` (mock nạp MoMo) · WS `/ops` cho dashboard. Đã thay bằng API trong spine kiến trúc (REST `/api/v1`, SSE, VNPay sandbox).
- Chứng minh scale (cho báo cáo DATN): `simulator/` spawn N xe ảo publish telemetry song song với xe thật, đo throughput broker và độ trễ lệnh, đưa số liệu vào báo cáo.
