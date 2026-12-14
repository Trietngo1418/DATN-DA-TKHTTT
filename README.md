# DATN — E-Scooter thông minh & hệ sinh thái chia sẻ xe

Đồ án tốt nghiệp: thiết kế **1 node e-scooter IoT hoàn chỉnh** (phần cứng + firmware) và **kiến trúc hệ sinh thái** (backend + app + dashboard) có thể scale từ 1 xe lên cả đội xe — mô hình tham chiếu: xe đạp công cộng TNGo (VN) + chuẩn vận hành của Lime/Segway IoT (thế giới).

## Kiến trúc 3 tầng

```
┌─────────────────────────┐     MQTT/4G      ┌──────────────────────┐    REST/WS    ┌───────────────┐
│  NODE XE (firmware/)    │ ───────────────► │  BACKEND (backend/)  │ ────────────► │  APP (app/)   │
│  ESP32 + EG800K 4G+GPS  │  sc/{id}/tele    │  EMQX broker         │               │  Flutter:     │
│  MPU6050, relay khóa,   │  sc/{id}/evt     │  FastAPI + PostGIS   │               │  quét QR, map │
│  đo V/I, còi, slow-zone │ ◄─────────────── │  Redis               │               │  ví, chuyến   │
│  + hệ động lực 36V      │  sc/{id}/cmd     │  + simulator N xe ảo │               │  + Dashboard  │
└─────────────────────────┘                  └──────────────────────┘               └───────────────┘
```

## Cấu trúc thư mục

| Thư mục | Nội dung |
|---|---|
| `docs/wiring.md` | **Tài liệu đấu dây chi tiết** — in ra mang theo khi lắp ráp |
| `docs/bom.md` | Danh sách linh kiện + giá + shop (khảo sát 07/2026) |
| `docs/sao-luu-khoi-phuc.md` | Sao lưu CSDL hằng ngày, thử khôi phục và khôi phục thật |
| `docs/tunnel.md` | Mở hệ thống qua HTTPS tên miền cố định (ngrok) và các biến cần đặt |
| `docs/demo/khoi-tao.md` | Khởi tạo stack demo bằng một lệnh: dữ liệu mẫu, năm mô hình học máy, kiểm đổ xe |
| `firmware/` | PlatformIO, ESP32 Arduino framework — pin map đã chốt trong `include/pins.h` |
| `backend/` | API FastAPI (project uv) của hệ thống chia sẻ xe UEH |
| `simulator/` | Trình giả lập đội xe, chỉ nói MQTT |
| `web/` | App Vite duy nhất: trang mở đầu `/`, app người thuê `/app`, web quản trị `/admin` |
| `infra/` | Cấu hình Caddy, EMQX, sao lưu |
| `app/` | Kế hoạch Flutter 07/2026, không dùng nữa (app người thuê đã chốt là PWA trong `web/`) |

## Chạy hệ thống chia sẻ xe UEH

Cần Docker Desktop (Windows dùng WSL2). Ở gốc repo:

```
cp .env.example .env
docker compose up --build
```

Trước khi bật, sửa trong `.env` hai khóa mà giá trị mẫu bị từ chối: `SIM_PROVISION_KEY` (64 ký tự
hex, để mẫu thì api không khởi động) và `INTERNAL_API_TOKEN` (ít nhất 32 ký tự, để mẫu thì EMQX
từ chối mọi Xe ảo). Lệnh sinh ghi ngay trên mỗi dòng của `.env.example`.

| Địa chỉ | Là gì |
|---|---|
| http://localhost:8080 | Trang mở đầu; `/app` app người thuê, `/admin` web quản trị |
| http://localhost:8080/api/v1/health | Kiểm tra backend sống |
| http://localhost:8025 | Mailpit, xem thư hệ thống gửi |
| http://localhost:18083 | Bảng điều khiển EMQX |

Đưa stack mới tinh tới trạng thái trình diễn (Chuyến mẫu 63 ngày, lịch sử, năm mô hình học máy,
kiểm kịch bản đổ xe): `sh scripts/demo-init.sh`, xem `docs/demo/khoi-tao.md`.

Phát triển web ở máy cần Node 26 LTS: `npm install`, `npm run dev`, `npm run lint`.
Vite chuyển `/api`, `/docs` tới backend ở `http://127.0.0.1:8000`; cổng đó bận thì đặt
`API_PROXY=http://127.0.0.1:8080` để đi qua Caddy của compose.

## Phần cứng đã chốt (22/07/2026)

| Khối | Thiết bị | Trạng thái |
|---|---|---|
| Bánh/motor | Roboct hub 8" lốp đặc, tem **36V 1635D** — 3 pha + hall 5 dây, ~25 km/h | ✅ có sẵn |
| Controller | "Electric Bicycle Controller" 24/36/48V 350W, tự học pha, brake low | ✅ có sẵn (hàn thêm XT60) |
| Tay ga | Tay xoay + ổ khóa chìa + LCD volt kế | ✅ có sẵn |
| Sạc | 42V DC 2A (chuẩn 10S) | ✅ có sẵn |
| Pin động lực | Li-ion 36V 10Ah có BMS, cổng sạc DC5.5 | 🛒 cần mua (~1,6–1,8tr) |
| Node IoT | ESP32 + EG800K (4G+GNSS) + MPU6050 + relay ×2 + buck LM2596HV + ACS712 | 🛒 cần mua (~750k) |
| Pin phụ | TATTU 4S 10Ah (đồ cũ drone) — nguồn test bàn / backup node IoT. **CẤM cắm sạc 42V vào pin này** | ✅ có sẵn |

## Lộ trình 8 tuần

1–2: hệ động lực chạy được → 3–4: node IoT lên MQTT qua 4G → 5–6: backend + app, mở khóa QR end-to-end → 7: geofence, chống trộm, telemetry pin, simulator scale → 8: đo đạc + viết báo cáo.

## Bối cảnh pháp lý (định vị đề tài)

Luật TTATGT 36/2024 + NĐ 168/2024: kick-scooter điện **không được lưu thông trên đường công cộng** (phạt 200–250k) → đề tài định vị triển khai trong **campus / khu đô thị khép kín / resort**; xe giới hạn 25 km/h. VN hiện chưa có dịch vụ kick-scooter sharing công khai → khoảng trống thị trường của đề tài.
