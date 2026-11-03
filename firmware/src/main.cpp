#include <Arduino.h>
#include "pins.h"

// ============================================================
// Node e-scooter DATN — khung sườn firmware (tuần 3-4 hoàn thiện)
// Trạng thái hiện tại: chưa có linh kiện thật; skeleton này nạp được
// vào ESP32 trần để test chân GPIO + đọc ADC.
// ============================================================

enum class LockState { LOCKED, UNLOCKED };
volatile LockState lockState = LockState::LOCKED;
volatile uint32_t speedPulses = 0;

void IRAM_ATTR onSpeedPulse() { speedPulses++; }

float readBatteryVolt() {
  // analogReadMilliVolts đã dùng hiệu chuẩn eFuse của chip -> mV tại chân
  uint32_t mv = analogReadMilliVolts(PIN_VBAT_ADC);
  return (mv / 1000.0f) * VBAT_DIV_RATIO;
}

void setLocked(bool locked) {
  lockState = locked ? LockState::LOCKED : LockState::UNLOCKED;
  digitalWrite(PIN_RELAY_LOCK, locked ? LOW : HIGH);
  digitalWrite(PIN_BUZZER, HIGH);      // bíp xác nhận
  delay(locked ? 100 : 300);
  digitalWrite(PIN_BUZZER, LOW);
}

void setup() {
  Serial.begin(115200);

  pinMode(PIN_RELAY_LOCK, OUTPUT);
  pinMode(PIN_RELAY_SLOW, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_HEADLIGHT, OUTPUT);
  pinMode(PIN_BRAKE_SENSE, INPUT_PULLUP);
  pinMode(PIN_SPEED_PULSE, INPUT);
  pinMode(PIN_MPU_INT, INPUT);
  digitalWrite(PIN_RELAY_LOCK, LOW);   // mặc định sau reset: XE KHÓA (fail-safe)
  digitalWrite(PIN_RELAY_SLOW, LOW);

  attachInterrupt(digitalPinToInterrupt(PIN_SPEED_PULSE), onSpeedPulse, RISING);

  // TODO(tuần 3): Serial2.begin(115200, SERIAL_8N1, PIN_MODEM_RX, PIN_MODEM_TX)
  //               + nhịp PWRKEY bật EG800K, AT kiểm tra SIM, bật GNSS (AT+QGPS=1)
  // TODO(tuần 3): Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL) + init MPU6050,
  //               cấu hình wake-on-motion làm báo động trộm khi LOCKED
  // TODO(tuần 4): task MQTT qua AT+QMTOPEN/QMTSUB/QMTPUB:
  //               sub  sc/{id}/cmd   (unlock/lock/beep/slow_on/slow_off/reboot)
  //               pub  sc/{id}/tele  mỗi 30s khi UNLOCKED, 5 phút khi LOCKED
  //               pub  sc/{id}/evt   khi có sự kiện + LWT offline
  Serial.println("[boot] node e-scooter skeleton — LOCKED");
}

void loop() {
  static uint32_t t = 0;
  if (millis() - t >= 2000) {
    t = millis();
    Serial.printf("vbat=%.1fV pulses=%lu brake=%s state=%s\n",
                  readBatteryVolt(),
                  (unsigned long)speedPulses,
                  digitalRead(PIN_BRAKE_SENSE) == LOW ? "BOP" : "nha",
                  lockState == LockState::LOCKED ? "LOCKED" : "UNLOCKED");
  }
}
