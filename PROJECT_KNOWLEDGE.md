# E-Scooter DATN — Tài liệu tổng hợp tri thức dự án (bản bàn giao)

> Mục đích: file duy nhất, tự đứng độc lập, chứa toàn bộ những gì đã nghiên cứu – chẩn đoán – quyết định trong dự án tính đến **22/07/2026**. Dùng để đưa vào Claude Cowork (project knowledge) cho đồng đội và Claude ở phiên làm việc khác tiếp tục công việc mà không cần đọc lại hội thoại cũ.

---

## 1. Dự án là gì

- **Đồ án tốt nghiệp** (sinh viên UEH, TP.HCM): thiết kế **1 node e-scooter thông minh hoàn chỉnh** (phần cứng + firmware) và **kiến trúc hệ sinh thái chia sẻ xe** (backend + app + dashboard) có thể scale từ 1 xe lên cả đội xe.
- Mô hình tham chiếu: xe đạp công cộng **TNGo** (Việt Nam) + chuẩn vận hành **Lime / Segway IoT** (thế giới).
- Scope demo: **1 xe thật + N xe giả lập** (simulator MQTT) để chứng minh kiến trúc chịu tải cả đội xe.
- Thư mục làm việc: `Desktop/DATN` — đã có sẵn khung dự án (xem mục 9).
- Chủ dự án: sinh viên, **chưa vững điện tử/embedded** → mọi hướng dẫn phải từng bước, tiếng Việt, an toàn đặt trước tiên.

## 2. Bối cảnh thị trường & pháp lý (kết quả research 07/2026)

### TNGo (Tập đoàn Trí Nam) — dịch vụ tham chiếu chính
- Hiện hoạt động: **Hà Nội, TP.HCM, Vũng Tàu** (đã dừng Quy Nhơn 12/2024, Hải Phòng 5/2025, Đà Nẵng 11/2025). TP.HCM sụt từ ~320k chuyến (2022) còn ~80k (2024).
- Hướng đi 2025–2026: **xe đạp điện trợ lực pin tháo rời** (90 km/lần sạc, giới hạn 25 km/h, đổi pin tại trạm), kế hoạch 5.000 xe/130 trạm ở Hà Nội, TP.HCM thêm 50→500 xe điện.
- App: KYC bằng CCCD + ảnh khuôn mặt + OTP; **ví điểm trả trước** nạp qua MoMo/ZaloPay/thẻ/QR/ShopeePay; vé lượt 10k/60' (xe cơ) – 20k/60' (xe điện), vé ngày/tháng; thuê 5:00–20:00, trả 24/7 **tại trạm bất kỳ** (station-based); có **khóa xe tạm giữa chuyến**; app hiển thị % pin từng xe.
- Khóa thông minh của họ: GPS + 2G/3G/4G + Bluetooth, **pin năng lượng mặt trời**, QR dán trên khóa, hỗ trợ RFID.

### Các mô hình khác ở VN
- **GCOO** (Gbike, Hàn Quốc): pilot ~20 xe đạp điện trợ lực ở **Huế** (khu Đại Nội), định hướng trạm đổi pin, ~20k/giờ.
- **Ecopark**: MBI Sharing 56 trạm/700+ xe trong khu đô thị khép kín.
- **Chưa có dịch vụ kick-scooter sharing công khai nào ở VN** → khoảng trống thị trường của đề tài.

### Pháp lý (rất quan trọng cho định vị đề tài)
- **Luật TTATGT 36/2024/QH15** (hiệu lực 1/1/2025): xe scooter điện đứng **không được công nhận là phương tiện giao thông đường bộ** → không được chạy đường công cộng.
- **NĐ 168/2024/NĐ-CP, điểm b khoản 2 Điều 12**: phạt 200.000–250.000đ nếu chạy scooter/ván trượt điện trên phần đường xe chạy.
- Xe đạp điện **trợ lực ≤25 km/h** = xe thô sơ, hợp pháp, không cần bằng lái (mô hình TNGo/GCOO). Mô tô điện cần biển số + GPLX A1.
- **Hệ quả thiết kế**: triển khai trong **campus / khu đô thị khép kín / resort**, xe giới hạn 25 km/h. Đây là luận điểm định vị của đồ án.

### Benchmark tính năng "chuyên nghiệp" (Lime/Bird/Tier/Beam/Neuron/Segway)
- IoT box chuẩn ngành: 4G + GNSS đa hệ + BLE 5.0 + IMU (phát hiện đổ/nhấc xe) + **pin backup ~1000mAh** + IPX7 (OMNI, Teltonika, Comodule). SIM tiêu ~5–30MB/tháng.
- Segway Gen-3 IoT: 103 tham số telemetry; lệnh lock/unlock, giới hạn tốc độ, OTA, phát âm thanh.
- Tính năng chuẩn: remote immobilizer, geofence (no-ride / slow / no-park zone, speed cap theo zone), heartbeat GPS theo trạng thái, chống trộm IMU + còi, ảnh xác nhận đỗ xe, pin swap chuẩn hóa, OTA, chuẩn dữ liệu mở GBFS/MDS.

## 3. Kiểm kê phần cứng & chẩn đoán (đã chốt)

| Món | Chi tiết | Kết luận |
|---|---|---|
| Khung xe | có sẵn | ✅ |
| **Bánh/motor** | Roboct (Hangzhou RoboCT) hub **8 inch lốp đặc 200×50**, tem **"36V 1635D 25c"** → cuộn dây **36V**; 3 dây pha (bullet 3.5mm) + giắc trắng hall 5 dây (đỏ 5V, đen GND, 3 tín hiệu); rated 650 RPM → **~25 km/h**, tải ~120 kg, moment 8–12 N.m | ✅ cắm thẳng vào controller |
| **Controller** | "Electric Bicycle Controller" 24/36/48V **350W** (dòng ~15–18A), **tự học pha**, throttle 1.1–4.2V, **brake low-level**, date 02/2026 | ✅ GIỮ LẠI — chỉ hàn thêm XT60 + cầu chì 20A vào dây nguồn |
| Tay ga | tay xoay + **ổ khóa chìa** (2 dây) + LCD volt kế; 3 giắc: ga (3 dây), khóa, LCD | ✅ (nếu % pin lệch → LCD bản 48V, chỉ cosmetic) |
| Tay thắng | công tắc 2 dây thường-mở | ✅ cắm cổng **Low** brake |
| Sạc | Li-ion model 4220, **42V DC 2A**, jack DC5.5 | ✅ đúng sạc cho pin 36V (10S) |
| **Pin TATTU 4S 10Ah 25C XT60** (đồ drone cũ) | 14,8V danh định / 16,8V đầy — **DƯỚI ngưỡng LVC (~20V) của controller → KHÔNG làm pin động lực được** | Dùng làm **nguồn test bàn / backup cho node IoT** qua buck. **TUYỆT ĐỐI KHÔNG cắm sạc 42V vào pin này (cháy nổ)** — sạc bằng sạc balance drone |
| Pin động lực | **cần mua**: Li-ion 36V 10Ah (10S) có BMS, cổng sạc DC5.5, ~1,6–1,8 triệu | 🛒 |

**Lý do chốt hệ 36V**: bánh cuộn 36V + sạc 42V có sẵn + 350W là sweet spot của controller — ba thứ tự khớp nhau, chỉ thiếu đúng cục pin.

## 4. Nhật ký quyết định kỹ thuật (decision log)

| Quyết định | Lý do |
|---|---|
| Module 4G: **Quectel EG800K** (bản ra chân TDM2404, ~239k @ linhkienthuduc.com) | **2G VN tắt hoàn toàn 15/9/2026** → SIM800L/SIM900 là đồ bỏ. EG800K = 4G Cat-1 **+ GNSS tích hợp** (khỏi mua GPS rời) + **stack MQTT nội bộ qua lệnh AT (AT+QMTOPEN/QMTPUB, AT+QGPSLOC)** → không cần TinyGSM/PPP, hợp người mới |
| MCU: ESP32 NodeMCU-32S (WROOM-32) | WiFi + BLE có sẵn (BLE unlock là hướng phase 2), đủ UART/I2C/ADC, tài liệu nhiều |
| Khóa xe từ xa: **relay K1 mắc SONG SONG ổ khóa chìa**, chen vào dây khóa điện của controller | App mở HOẶC chìa mở đều được (chìa = chế độ bảo trì). Fail-safe: relay đặt jumper **High-trigger** → ESP32 reset (GPIO=0) thì xe **khóa** |
| Slow-zone: **relay K2 đóng "cặp dây chậm" của giắc Three-speed** trên controller | Giới hạn tốc độ bằng phần cứng khi vào vùng geofence giảm tốc (giống Lime). Cặp dây nào "chậm" phải test bench mới biết (mục 5) |
| Buck: **LM2596HVS** (input 5–55V) ×2 | Pin đầy 42V — bản LM2596 thường (max 40V) **không an toàn**. Thêm tụ 470–1000µF ngõ ra vì EG800K ăn dòng xung khi phát 4G |
| Đo pin: chia áp **100kΩ/6.8kΩ** vào GPIO36 (ratio 15,7); đo dòng ACS712-30A (hoặc INA226 I2C) | 42V → 2,67V, an toàn cho ADC 3,3V |
| SIM: Viettel gói **D30** (30k/tháng, 2.5GB) | MQTT telemetry chỉ tốn 5–30MB/tháng |
| Toàn hệ **chung GND** (pin − , controller, node IoT) | Không chung GND thì mọi tín hiệu câu (thắng, hall, ADC) đọc sai |
| Backend: EMQX + FastAPI + PostgreSQL/**PostGIS** + Redis; App: **Flutter**; Dashboard: React hoặc Grafana | PostGIS `ST_Contains` cho geofence trạm/zone; stack phổ biến, dễ viết báo cáo |

## 5. Tri thức đấu dây (đúc kết từ sơ đồ controller GKP + thực tế đồ có)

### Bảng giắc controller → đấu với gì

| Giắc | Đấu với |
|---|---|
| Power supply (đỏ+đen to) | Pin 36V qua **cầu chì 20A** + giắc XT60 (hàn mới; quy tắc: đầu **cái** luôn ở phía pin) |
| Motor line (3 bullet) | 3 bullet pha của bánh — màu-theo-màu, sai cũng không hỏng vì có tự học |
| Motor hall (giắc trắng 5 dây) | Giắc trắng của bánh |
| Turn handle (3 dây) | Giắc ga tay ga (đỏ 5V, đen GND, tín hiệu) |
| Instrument line | Giắc LCD tay ga |
| **Low** battery brake (2 dây) | Công tắc tay thắng (tem controller ghi "Brake level: Low") |
| **Three speed** (3 dây) | Relay **K2** node IoT — để trống = số giữa; test chập từng cặp tìm **cặp cho tốc chậm** rồi ghi lại |
| Learning line (2 dây trắng) | Chỉ cắm lúc setup tự học pha rồi **rút hẳn** |
| Anti-theft power supply | Đầu vào buck của node IoT — **cần đo xác nhận còn 36–42V khi tắt chìa**; nếu mất điện khi OFF thì câu thẳng từ B+ qua cầu chì phụ 1A |
| High brake, Cruise, Burglar alarm, **PAS (vàng/đỏ/đen)**, **Reverse/"back a car" (xám+đen)** | **Bỏ trống, quấn băng keo.** PAS = cảm biến bàn đạp (scooter không có). Reverse: chập xám–đen = bánh quay NGƯỢC — quấn kỹ nhất, cấm chạm khi chạy |

### Các quy trình then chốt
1. **Tìm dây khóa điện** (điểm chen relay K1): cắm pin → trong bó dây có 1 dây **đỏ nhỏ** đơn; chạm nhẹ vào B+ mà hệ thống thức (LCD sáng) = đúng nó. Đấu: `B+ → ổ khóa chìa → dây khóa điện`; K1 song song ổ khóa.
2. **Tự học pha**: kê bánh khỏi đất → chìa ON → cắm Learning line → vặn ga nhẹ → bánh tự dò. Quay ngược chiều tiến → rút-cắm lại Learning line (mỗi lần cắm là đảo chiều). Đúng chiều → **rút hẳn**, controller nhớ vĩnh viễn.
3. **Nhận diện 2 dây ổ khóa trên cụm tay ga**: đo thông mạch — cặp nào thông khi chìa ON, đứt khi OFF.
4. Chi tiết checklist 12 bước + khắc phục sự cố: xem `docs/wiring.md` trong repo.

### GPIO map ESP32 (đã chốt — trùng `firmware/include/pins.h`)

| Kết nối | Chân | Ghi chú |
|---|---|---|
| EG800K UART2 | RX=16, TX=17, PWRKEY=4 | TX ESP nối RX modem và ngược lại |
| I2C (MPU6050 + INA226) | SDA=21, SCL=22; MPU INT=34 | INT dùng wake chống trộm khi khóa |
| Relay K1 khóa điện | 25 | High-trigger, fail-safe locked |
| Relay K2 slow-zone | 26 | |
| Còi buzzer | 27 | |
| Đọc thắng | 33 | câu song song cổng Low brake |
| Xung tốc độ | 32 | 1 dây hall motor qua chia áp 10k/20k (5V→3.3V) |
| ADC áp pin | 36 | chia áp 100k/6.8k + tụ 100nF |
| ADC dòng (ACS712) | 39 | OUT qua chia áp 2:3 |
| Đèn pha (MOSFET) | 13 | tùy chọn |
| RC522 SPI | 18/19/23/5, RST=14 | tùy chọn — thẻ nhân viên |

## 6. BOM & nơi mua (khảo giá TP.HCM 22/07/2026)

**Node IoT (~750k):** ESP32 NodeMCU-32S 190k (hshop.vn) · EG800K TDM2404 239k (linhkienthuduc.com) · MPU6050 GY-521 75k (hshop) · relay 2 kênh opto 22k (hshop) · LM2596HVS ×2 130k (hshop) · ACS712-30A 27k (hshop; INA226 65k @ icdayroi) · buzzer 3k · XT60 + dây hàn sẵn 80k (icdayroi) · cầu chì 20A + 1A ~30k · trở/tụ/dây silicon 14AWG/co nhiệt ~80k (chợ Nhật Tảo Q.10).

**Hệ động lực:** pin 36V 10Ah BMS ~1,6–1,8tr (Ắc Quy Duy Phát — 343A Lũy Bán Bích, Tân Phú, 0935.77.22.55; hoặc pinxedien.net) · SIM Viettel D30 30k/tháng.

**Tùy chọn:** RC522 ~40k · DFPlayer Mini + loa 3W ~62k · đèn LED 36–48V ~105k (Shopee) · controller sơ cua 36–48V 350W 150–295k (Shopee).

**Địa chỉ shop:** hshop.vn — 269/20 Lý Thường Kiệt Q.11 · icdayroi.com — Linh Trung, Thủ Đức · linhkienthuduc.com — Tăng Nhơn Phú, Thủ Đức · nshopvn.com — Tây Thạnh, Tân Phú · thegioiic.com — Kha Vạn Cân, Thủ Đức · chợ Nhật Tảo Q.10 (dây/giắc/cầu chì rẻ nhất).

**Tổng dự toán: ~2,5–2,7 triệu VND** (+30k/tháng SIM).

## 7. Danh sách tính năng của node (mapping từ benchmark)

1. **Mở khóa QR**: app quét QR (chứa ID xe) → REST → server publish MQTT → node đóng K1 + bíp còi.
2. **Immobilizer + khóa tạm giữa chuyến**: ngắt K1 (controller mất nguồn khóa).
3. **GPS live + heartbeat**: telemetry 30s khi mở khóa / 5 phút khi khóa.
4. **Chống trộm**: khi khóa, MPU6050 wake-on-motion → hú còi + event `theft` + tăng tần suất GPS.
5. **Geofence**: server check PostGIS; ra khỏi vùng cho phép → cảnh báo/ngắt K1; vào slow-zone → đóng K2.
6. **Telemetry pin**: V (ADC) + dòng (ACS712) → % pin, ước lượng km còn lại.
7. **Trả xe theo trạm**: app chỉ cho "Trả xe" khi GPS trong geofence trạm.
8. **OTA**: tải firmware qua HTTP trên nền 4G.
9. Phase 2: BLE unlock khi mất sóng 4G, loa TTS (DFPlayer), khóa cứng bánh qua giắc burglar alarm.

## 8. Kiến trúc phần mềm

### Hợp đồng MQTT (node ↔ backend)
- `sc/{id}/tele` (node→server, QoS1): `{lat, lng, spd, vbat, soc, amp, locked, ts}`
- `sc/{id}/evt`: `unlock_ok | lock_ok | theft | fall | low_batt | geofence_exit`
- `sc/{id}/cmd` (server→node): `unlock | lock | beep | slow_on | slow_off | reboot | ota{url}`
- LWT `sc/{id}/status` = `offline` khi node mất sóng.

### Backend
- **EMQX 5.8** (ports 1883 MQTT / 8083 WS / 18083 dashboard, login đầu `admin/public`) + **PostGIS 16-3.4** (db `scooter`, user/pass `datn/datn`) + **Redis 7** — đã có `backend/docker-compose.yml`, chạy bằng `docker compose up -d`.
- **FastAPI** (tuần 5): `POST /auth/otp` · `POST /rides/start` · `POST /rides/end` (check `ST_Contains` geofence trạm) · `GET /stations` · `GET /wallet` (mock MoMo) · WS `/ops`.
- **Simulator** (tuần 7): script Python paho-mqtt spawn N xe ảo → đo throughput/độ trễ, lấy số liệu cho báo cáo "khả năng scale".

### App & dashboard
- **Flutter**: Bản đồ trạm (số xe + % pin) → Quét QR (`mobile_scanner`) → Đang thuê (đồng hồ phút, khóa tạm) → Trả xe (trong geofence) → Ví mock → Lịch sử. Map dùng `flutter_map` (OSM, khỏi API key).
- **Dashboard vận hành**: bản đồ đội xe realtime (MQTT qua WebSocket), cảnh báo trộm/pin yếu/offline, lệnh khóa-mở-hú còi, log chuyến. React đơn giản hoặc Grafana nếu thiếu thời gian.

## 9. Trạng thái hiện tại & cấu trúc repo (22/07/2026)

```
DATN/
├── README.md                  # tổng quan, kiến trúc, lộ trình, pháp lý
├── PROJECT_KNOWLEDGE.md       # file này
├── docs/
│   ├── wiring.md              # TÀI LIỆU ĐẤU DÂY đầy đủ — checklist 12 bước, in ra khi lắp
│   └── bom.md                 # danh sách mua + giá + địa chỉ shop
├── firmware/                  # PlatformIO, ESP32 Arduino
│   ├── platformio.ini
│   ├── include/pins.h         # GPIO map CHÍNH THỨC (đổi chân phải sửa cả wiring.md)
│   └── src/main.cpp           # skeleton nạp được: khóa fail-safe, đo VBAT, đếm xung tốc độ
├── backend/
│   ├── docker-compose.yml     # EMQX + PostGIS + Redis
│   └── README.md              # hợp đồng MQTT + API dự kiến
└── app/README.md              # kế hoạch màn hình Flutter
```

- **Đã xong**: toàn bộ research, chẩn đoán phần cứng, chốt hệ 36V, chốt BOM, GPIO map, scaffold repo.
- **Đang chờ**: đặt mua linh kiện theo `docs/bom.md`; cài VSCode + PlatformIO + Docker Desktop.
- **Lộ trình 8 tuần**: 1–2 hệ động lực chạy → 3–4 node IoT lên MQTT qua 4G → 5–6 backend + app, mở khóa QR end-to-end → 7 geofence + chống trộm + simulator → 8 đo đạc + viết báo cáo.

## 10. Quy tắc an toàn (không thương lượng)

1. **KHÔNG cắm sạc 42V vào pin TATTU 4S** — chỉ cho pin 36V 10S. TATTU sạc bằng sạc balance drone.
2. Rút pin trước khi hàn/đổi đấu nối; cầu chì 20A sát pin; nhánh IoT có cầu chì 1A riêng.
3. Lần đầu cấp điện và khi tự học pha: **kê bánh khỏi mặt đất**.
4. Chỉnh buck ra đúng 5.00V **trước khi** nối vào ESP32/EG800K.
5. Mối hàn bọc co nhiệt; giắc không dùng quấn băng keo — dây **reverse quấn kỹ nhất**.
6. Chạy thử ngoài sân trống, tốc thấp, có mũ bảo hiểm; xe chỉ dùng trong khuôn viên riêng (xem pháp lý mục 2).

## 11. Hướng dẫn cho Claude/đồng đội tiếp tục công việc

- Giao tiếp **tiếng Việt**; chủ dự án cần hướng dẫn **từng bước một** (chưa vững điện tử) — khi hướng dẫn thao tác phần cứng luôn nhắc an toàn trước.
- `firmware/include/pins.h` và `docs/wiring.md` mục 4.2 là **một cặp phải đồng bộ** — sửa bên này phải sửa bên kia.
- Bước tiếp theo theo lộ trình: khi linh kiện về → làm checklist Giai đoạn 1 trong `docs/wiring.md` (hàn XT60 → tự học pha → tìm dây khóa → test three-speed); sau đó tuần 3–4 viết firmware thật (trình tự PWRKEY EG800K, AT+QMT* lên EMQX, MPU6050 wake-on-motion).
- Hằng số cần **hiệu chuẩn thực tế** khi có đồ: `SPEED_POLE_PAIRS` (đếm xung/vòng bánh), ratio ADC (đo đối chiếu đồng hồ), ngưỡng báo động IMU.
- Giá linh kiện là khảo sát 22/07/2026 — kiểm tra lại trước khi tư vấn mua thêm.
- Những thứ **chưa xác minh, cần đo khi có đồ**: (1) giắc Anti-theft power có luôn-on không; (2) cặp dây "chậm" của Three-speed; (3) LCD tay ga bản 36V hay 48V; (4) khả năng khóa cứng bánh qua giắc burglar alarm (bonus, chưa ưu tiên).

## 12. Nguồn trích dẫn chính (cho báo cáo)

- TNGo: tngo.vn (giá vé, trạm, usermanual) · tienphong.vn (xe đạp điện pin tháo rời Hà Nội) · vnexpress.net "xe đạp công cộng ở TP.HCM ế khách" · tuoitre.vn/PLO (cấu tạo khóa GPS + pin mặt trời).
- Pháp lý: Luật 36/2024/QH15 và NĐ 168/2024/NĐ-CP (thuvienphapluat.vn, xaydungchinhsach.chinhphu.vn).
- 2G shutdown: mst.gov.vn (lộ trình tắt sóng 2G — tắt hẳn 15/9/2026) · vtv.vn.
- Benchmark IoT: flespi.com/devices/segway-scooter-iot-3rd-gen (103 tham số) · li.me blog (geofencing) · omnismartiot.com · atommobility.com (hardware overview) · github.com/openmobilityfoundation/mobility-data-specification.
- Bánh Roboct: vn.roboct-tech.com (dòng BLDC hub 4–15 inch).
