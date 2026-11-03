# BOM — danh sách mua (khảo giá 22/07/2026, TP.HCM)

Giá và tồn kho thay đổi theo tuần — tìm theo đúng **tên sản phẩm** trên site của shop.

## Nhóm 1 — Node IoT (bắt buộc, ~750k)

| # | Món | Sản phẩm | Giá | Shop |
|---|---|---|---|---|
| 1 | MCU | Kit ESP32 NodeMCU-32S CH340 Ai-Thinker | 190.000đ | hshop.vn |
| 2 | 4G + GPS | Module Quectel **EG800K** 4G GPS đã ra chân TDM2404 (Cat-1, GNSS tích hợp) | 239.000đ | linhkienthuduc.com |
| 3 | IMU | MPU6050 GY-521 | 75.000đ | hshop.vn |
| 4 | Relay | Mạch 2 relay opto cách ly 5VDC (chọn kích High) | 22.000đ | hshop.vn |
| 5 | Buck | **LM2596HVS** 3A input 5–55V (bắt buộc bản HV — bản thường max 40V không an toàn với 42V) ×2 cái (1 cho TATTU test bàn) | 130.000đ | hshop.vn |
| 6 | Đo dòng | ACS712-30A (27k) — hoặc INA226 I2C 65k @ icdayroi nếu muốn chính xác | 27.000đ | hshop.vn |
| 7 | Còi | Buzzer active 5V | 3.000đ | hshop.vn |
| 8 | Giắc | Dây XT60H đực+cái hàn sẵn + 1 cặp XT60H rời | 80.000đ | icdayroi.com |
| 9 | Cầu chì | Hộp cầu chì inline + cầu chì dẹt 20A (+ đế 1A cho nhánh IoT) | ~30.000đ | icdayroi.com / Nhật Tảo |
| 10 | Linh tinh | Trở 100k, 6.8k, 10k, 20k; tụ 100nF + 470µF; dây silicon 14AWG; co nhiệt; JST | ~80.000đ | chợ Nhật Tảo (Q.10) |

## Nhóm 2 — Hệ động lực

| Món | Sản phẩm | Giá | Nguồn |
|---|---|---|---|
| **Pin 36V 10Ah** Li-ion 10S, có BMS, cổng sạc DC5.5 | tương thích sạc 42V có sẵn | 1,6–1,8tr | Ắc Quy Duy Phát — 343A Lũy Bán Bích, Tân Phú (0935.77.22.55) hoặc pinxedien.net |
| SIM 4G | Viettel gói **D30** (30k/tháng, 2.5GB) | 30k/th | cửa hàng Viettel |

## Nhóm 3 — Tùy chọn

| Món | Giá | Shop |
|---|---|---|
| RC522 + thẻ RFID (mở bằng thẻ nhân viên) | ~40.000đ | hshop.vn |
| DFPlayer Mini + loa 3W (phát giọng nói như Lime) | ~62.000đ | icdayroi.com + hshop.vn |
| Đèn pha LED 36–48V xe điện | ~105.000đ | Shopee |
| IC điều tốc 36–48V 350W (sơ cua) | 150–295k | Shopee |

## Địa chỉ shop (TP.HCM)

- **hshop.vn** — 269/20 Lý Thường Kiệt, Q.11 (gần ĐH Bách Khoa) — 028.6670.4455
- **icdayroi.com** — 04 Đường số 7, KP3, Linh Trung, Thủ Đức — 028.62700104
- **linhkienthuduc.com** — 7A Tân Hòa 2, Tăng Nhơn Phú, Thủ Đức
- **nshopvn.com** — 1 Bùi Xuân Phái, Tây Thạnh, Tân Phú
- **thegioiic.com** — 939/1A Kha Vạn Cân, Linh Tây, Thủ Đức
- **Chợ Nhật Tảo** (Nhật Tảo–Lý Thường Kiệt–Vĩnh Viễn, Q.10) — dây, giắc, co nhiệt, cầu chì rẻ nhất, gần hshop

**Tổng dự toán:** node IoT ~750k + pin ~1,7tr + tùy chọn ~200k ≈ **2,5–2,7 triệu** (+30k/tháng SIM).

## Ghi chú kỹ thuật đã chốt

- 2G VN tắt hoàn toàn **15/9/2026** → cấm dùng SIM800L/SIM900; EG800K là 4G Cat-1 + GNSS, có sẵn stack MQTT nội bộ (AT+QMT*).
- Pin TATTU 4S 10Ah: chỉ dùng test bàn / backup node IoT. **Không cắm sạc 42V.**
