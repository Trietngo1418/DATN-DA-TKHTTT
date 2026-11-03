# Sơ đồ đấu dây — in ra mang theo khi lắp ráp

Phần cứng: bánh Roboct 8" **36V** (1635D) · controller 350W 24/36/48V tự học pha · tay ga có ổ khóa + LCD · pin 36V 10Ah BMS · node IoT ESP32.

## 0. An toàn — đọc trước khi cầm mỏ hàn

1. **KHÔNG bao giờ cắm sạc 42V vào pin TATTU 4S** — chỉ dành cho pin 36V 10S. TATTU sạc bằng sạc balance drone như cũ.
2. Luôn **rút pin** trước khi hàn/đổi đấu nối. Không để 2 đầu dây pin chạm nhau dù "chỉ 1 giây".
3. Cầu chì 20A nằm **sát pin nhất có thể** trên dây (+).
4. Lần đầu cấp điện: **kê bánh khỏi mặt đất**, đứng tránh hướng bánh quay.
5. Mối hàn xong phải bọc co nhiệt; giắc thừa không dùng phải quấn băng keo điện — đặc biệt dây reverse.
6. Quy tắc giắc nguồn: đầu **cái (2 lỗ, chấu chìm)** luôn nằm ở **phía pin** (nguồn sống được che), đầu **đực (2 chấu lộ)** ở phía controller.

## 1. Bảng giắc controller (đối chiếu sơ đồ GKP + 2 dây phát sinh)

| Giắc trên controller | Đấu với | Ghi chú |
|---|---|---|
| **Power supply** (đỏ+đen to) | Pin 36V qua cầu chì 20A + XT60 | Hàn XT60 đực vào controller: đỏ→dấu (+), đen→dấu (−) đúc trên giắc |
| **Motor line** (3 bullet) | 3 bullet pha của bánh | Cứ màu-theo-màu; sai cũng không hỏng — bước tự học sẽ chỉnh |
| **Motor hall** (giắc trắng 5 dây) | Giắc trắng 5 dây của bánh | Đỏ=5V, đen=GND, 3 dây còn lại = tín hiệu |
| **Turn handle** (3 dây) | Giắc ga của cụm tay ga | Đỏ=5V, đen=GND, còn lại = tín hiệu 1.1–4.2V |
| **Instrument line** | Giắc LCD của cụm tay ga | Cấp nguồn cho volt kế; nếu % pin lệch → LCD là bản 48V, chỉ cosmetic |
| **Low battery brake** (2 dây) | Công tắc tay thắng (2 dây) | Tem controller ghi "Brake level: Low" → dùng cổng **Low** |
| **High battery brake** | — bỏ trống | Chỉ cho tay thắng loại xuất +V |
| **Three speed** (3 dây) | → relay **K2** của node IoT | Để trống = số giữa. Test bench: chập từng cặp tìm cặp cho tốc **chậm** → ghi lại, K2 sẽ đóng cặp đó khi vào slow-zone |
| **Learning line** (2 dây trắng, giắc đen) | Cắm 1 lần lúc setup rồi **rút hẳn** | Xem mục 3 bước 8 |
| **Cruise wire** | — bỏ trống | Định tốc, không dùng |
| **Burglar alarm** (giắc đỏ nhiều chân) | — bỏ trống (nghiên cứu sau) | Một số bản cho phép khóa cứng bánh qua giắc này — bonus giai đoạn sau |
| **Anti-theft power supply** | → đầu vào buck của node IoT (sau khi đo xác nhận) | Xem mục 4.1 |
| **PAS** (vàng/đỏ/đen) | — bỏ trống, quấn băng keo | Cảm biến bàn đạp — scooter không có |
| **Back a car / reverse** (xám+đen) | — bỏ trống, **quấn kỹ nhất** | Chập xám–đen = bánh quay NGƯỢC. Tuyệt đối không để chạm khi chạy |

## 2. Cụm tay ga — nhận diện 3 giắc

Cụm tay ga của bạn có 3 giắc: **ga** (3 dây) · **ổ khóa chìa** (2 dây) · **LCD** (2–3 dây).
Phân biệt ổ khóa bằng đồng hồ đo thông mạch: cặp dây nào **thông khi vặn chìa ON, đứt khi OFF** = 2 dây ổ khóa. Vai trò: 1 dây nhận B+ từ pin, dây kia trả về **dây khóa điện** của controller (tìm ở mục 3 bước 7).

## 3. Giai đoạn 1 — checklist hệ động lực (tuần 1–2)

1. Chuẩn bị: pin 36V (sạc lưng lửng ~50%), cặp XT60, hộp cầu chì + cầu chì 20A, mỏ hàn + thiếc, co nhiệt, băng keo điện, đồng hồ vạn năng, kê/đôn chắc chắn.
2. (Chưa cắm pin) Hàn XT60 **đực** vào dây đỏ/đen to của controller. Co nhiệt từng chấu.
3. Lắp hộp cầu chì 20A nối tiếp dây (+) phía pin; đầu ra pin kết thúc bằng XT60 **cái** (nếu pin mua về ra giắc khác → hàn chuyển về XT60 cái, giữ quy tắc an toàn ở mục 0.6).
4. Kiểm tra: đồng hồ thang DC-V, chọc 2 lỗ XT60 cái phía pin → đọc **36–42V**, que đỏ vào lỗ (+) phải ra số dương. Sai cực = dừng, kiểm tra lại.
5. Cắm motor: 3 bullet pha màu-theo-màu + giắc hall trắng.
6. Cắm tay ga vào **Turn handle**, tay thắng vào **Low battery brake**, LCD vào **Instrument line**.
7. **Tìm dây khóa điện** (30 giây): cắm pin (qua cầu chì). Trong bó dây nguồn/instrument có 1 dây **đỏ nhỏ** đơn. Chạm nhẹ nó vào B+ (chấu + sau cầu chì) → hệ thống thức dậy (LCD sáng) = đúng dây khóa. Đấu: `B+ → dây 1 ổ khóa chìa → dây 2 ổ khóa → dây khóa điện controller`. Giờ vặn chìa = mở máy.
8. **Tự học pha**: kê bánh lên · vặn chìa ON · cắm giắc **Learning line** · vặn ga nhẹ → bánh quay và controller tự dò. Bánh quay **ngược chiều tiến**? → rút giắc learning, cắm lại lần nữa (mỗi lần cắm nó đảo chiều), thử lại. Đúng chiều rồi → **rút hẳn giắc learning**, quấn băng keo. Controller nhớ vĩnh viễn.
9. Test an toàn trên kê: vặn ga từ từ — bánh mượt, không giật/hú · đang ga bóp thắng → motor cắt ngay · nhả ga → bánh tự do.
10. Test giắc **Three speed**: lần lượt chập từng cặp trong 3 dây, vặn ga, so tốc độ → ghi lại **cặp cho tốc chậm nhất** (dành cho relay K2). Xong để trống lại.
11. Quấn băng keo: PAS, cruise, reverse (kỹ nhất), burglar alarm, High brake.
12. Hạ xe, chạy thử sân trống, tốc thấp, có mũ bảo hiểm.

## 4. Giai đoạn 2 — node IoT (tuần 3–4)

### 4.1 Nguồn cho node

- Đo giắc **Anti-theft power supply** khi chìa **OFF**: còn ~36–42V → là nguồn luôn-on, lấy làm đầu vào buck. Nếu OFF mất điện → câu trực tiếp từ B+ (sau cầu chì chính) qua **cầu chì phụ 1A** riêng cho node.
- Buck **LM2596HVS**: cấp nguồn vào, vặn biến trở chỉnh ra **5.00V bằng đồng hồ TRƯỚC KHI** nối vào ESP32/relay/EG800K. EG800K lúc phát 4G ăn dòng xung lớn → hàn thêm tụ 470–1000µF ở ngõ ra buck.
- Nguồn test bàn (chưa có pin 36V): TATTU 4S → buck → 5V, chạy được toàn bộ node IoT trên bàn.

### 4.2 GPIO map (đã chốt — trùng `firmware/include/pins.h`)

| Kết nối | Chân ESP32 | Ghi chú |
|---|---|---|
| EG800K TX/RX (UART2) | GPIO16 (RX) / GPIO17 (TX) | + PWRKEY → GPIO4; TX ESP nối RX modem và ngược lại |
| I2C: MPU6050 (+ INA226 nếu dùng) | SDA=21, SCL=22 | INT của MPU6050 → GPIO34 |
| Relay K1 — khóa điện | GPIO25 | Tiếp điểm NO mắc **song song ổ khóa chìa** (app HOẶC chìa đều mở được; chìa = chế độ bảo trì) |
| Relay K2 — slow zone | GPIO26 | Tiếp điểm NO đóng "cặp dây chậm" của giắc Three speed (mục 3.10) |
| Còi buzzer | GPIO27 | |
| Đọc trạng thái thắng | GPIO33 | Câu song song 2 dây cổng Low brake (chung GND với controller) |
| Xung tốc độ | GPIO32 | Câu 1 dây tín hiệu hall motor qua chia áp 10k(trên)/20k(dưới): 5V→3.3V |
| Đo áp pin | GPIO36 (ADC) | Chia áp **100kΩ / 6.8kΩ** từ B+ (42V→2.67V) + tụ 100nF song song 6.8k |
| Đo dòng ACS712-30A | GPIO39 (ADC) | Mắc nối tiếp dây (+) trước controller; ngõ OUT qua chia áp 2:3 (5V→3.3V) |
| Đèn pha (qua MOSFET AOD4184) | GPIO13 | Tùy chọn |
| RC522 (SPI, tùy chọn) | SCK=18, MISO=19, MOSI=23, SS=5, RST=14 | Mở khóa bằng thẻ nhân viên |

**Lưu ý mức kích relay:** module relay 2 kênh hshop có jumper High/Low — đặt **High-trigger** để khi ESP32 reset (GPIO về 0) xe mặc định **khóa** (fail-safe).

**Chung GND:** GND của node IoT, GND controller và cực (−) pin là một — nối chung, nếu không mọi tín hiệu câu (thắng, hall, ADC) đều đọc sai.

### 4.3 Sơ đồ khối tổng

```
PIN 36V ──[cầu chì 20A]──┬────────────────► Controller B+/B−  ──► 3 pha + hall ──► BÁNH 36V
                         │                        ▲ dây khóa điện
                         │                 ┌──────┴──────┐
                         │            Ổ KHÓA CHÌA ∥ RELAY K1  ◄─ GPIO25
                         │
                         └─[cầu chì 1A]─► BUCK LM2596HV → 5V ─► ESP32 ─UART2─► EG800K (SIM D30)
                                                            │        ─I2C──► MPU6050
TATTU 4S (test bàn/backup) ─► buck → 5V ────────────────────┘        ─GPIO─► K2 slow-zone, còi,
                                                                            thắng, xung tốc, ADC V/I
```

## 5. Khắc phục sự cố nhanh

| Hiện tượng | Kiểm tra |
|---|---|
| Vặn chìa không lên nguồn | Cầu chì? Cực XT60? Dây khóa đã về đúng dây đỏ nhỏ? |
| Ga không ăn | Giắc ga đúng cổng Turn handle? Thắng đang bóp/kẹt (Low brake chạm GND)? |
| Bánh giật cục, hú | Chưa tự học xong — làm lại mục 3.8; kiểm tra giắc hall lỏng |
| Bánh quay ngược | Cắm lại Learning line một lần nữa |
| ESP32 tự reset khi 4G phát | Thiếu tụ đầu ra buck / buck quá yếu — xem 4.1 |
