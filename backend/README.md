# Backend — hệ sinh thái chia sẻ xe

Stack: **EMQX** (MQTT broker) + **FastAPI** (Python, sẽ tạo ở tuần 5) + **PostgreSQL/PostGIS** (geofence trạm/zone) + **Redis** (phiên thuê đang chạy).

## Chạy hạ tầng

Cài Docker Desktop rồi:

```
docker compose up -d
```

- EMQX dashboard: http://localhost:18083 (đăng nhập lần đầu `admin` / `public`)
- Postgres: `localhost:5432`, db `scooter`, user/pass `datn`/`datn`

## Hợp đồng MQTT (node ↔ backend)

| Topic | Chiều | Nội dung |
|---|---|---|
| `sc/{id}/tele` | node → server | JSON: `{lat, lng, spd, vbat, soc, amp, locked, ts}` — 30s khi mở khóa, 5 phút khi khóa. QoS 1 |
| `sc/{id}/evt` | node → server | `unlock_ok, lock_ok, theft, fall, low_batt, geofence_exit` |
| `sc/{id}/cmd` | server → node | `unlock, lock, beep, slow_on, slow_off, reboot, ota{url}` |
| LWT `sc/{id}/status` | broker | `offline` khi node mất sóng |

## API dự kiến (tuần 5)

`POST /auth/otp` · `POST /rides/start` (từ QR chứa `{id}`) · `POST /rides/end` (chỉ khi GPS trong geofence trạm — PostGIS `ST_Contains`) · `GET /stations` · `GET /wallet` (mock nạp MoMo) · WS `/ops` cho dashboard.

## Chứng minh scale (tuần 7)

`simulator/` — script Python spawn N xe ảo (paho-mqtt) publish telemetry song song với xe thật → đo throughput broker + độ trễ lệnh, đưa số liệu vào báo cáo.
