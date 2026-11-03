#pragma once
// Pin map chính thức của node — trùng với docs/wiring.md mục 4.2.
// Đổi chân ở đây thì phải cập nhật wiring.md và ngược lại.

// UART2 — module 4G+GNSS Quectel EG800K
#define PIN_MODEM_RX      16   // ESP32 nhận  <- EG800K TX
#define PIN_MODEM_TX      17   // ESP32 phát  -> EG800K RX
#define PIN_MODEM_PWRKEY  4

// I2C — MPU6050 (+ INA226 nếu dùng)
#define PIN_I2C_SDA       21
#define PIN_I2C_SCL       22
#define PIN_MPU_INT       34   // input-only: wake khi rung/nhấc xe lúc đang khóa

// Relay (module 2 kênh, jumper đặt High-trigger => reset ESP32 = xe khóa)
#define PIN_RELAY_LOCK    25   // K1: song song ổ khóa chìa -> cấp dây khóa điện controller
#define PIN_RELAY_SLOW    26   // K2: đóng "cặp dây chậm" của giắc Three-speed (slow-zone)

// Vào/ra khác
#define PIN_BUZZER        27
#define PIN_BRAKE_SENSE   33   // câu song song cổng Low brake (LOW = đang bóp thắng)
#define PIN_SPEED_PULSE   32   // 1 dây hall motor qua chia áp 10k/20k (5V -> 3.3V)
#define PIN_HEADLIGHT     13   // qua MOSFET AOD4184 (tùy chọn)

// ADC (chỉ dùng ADC1 vì WiFi/BLE chiếm ADC2)
#define PIN_VBAT_ADC      36   // chia áp 100k/6.8k từ B+ (42V -> 2.67V)
#define PIN_CURRENT_ADC   39   // ACS712-30A qua chia áp 2:3

// Hằng số hiệu chuẩn
#define VBAT_DIV_RATIO    15.7f   // (100k + 6.8k) / 6.8k
#define SPEED_POLE_PAIRS  15      // số cặp cực bánh 1635D — HIỆU CHỈNH thực tế khi đo
#define WHEEL_DIAMETER_MM 203.2f  // bánh 8 inch
