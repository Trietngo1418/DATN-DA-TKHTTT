---
title: 'Story 9.4 (giao diện): màn chụp Ảnh đội mũ trước khi mở khóa'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '853ca36'
---

## Intent

Xe đạp điện chỉ mở khóa khi có Ảnh đội mũ đạt (FR-46, NT-08). Backend đã có
`POST /me/helmet-checks` (multipart `vehicle_code`, `file`; trả {id, status pass|fail|error,
passed, expires_at} sống 5 phút; scooter điện 409 `HELMET_NOT_NEEDED`) và `POST /me/unlocks` nhận
`helmet_check_id` (thiếu với xe đạp điện thì 409 `HELMET_CHECK_REQUIRED`, hết hạn hay đã dùng thì
409 `HELMET_CHECK_INVALID`). Xe đạp thường hiện bước chụp nhưng bỏ qua được; scooter điện không có
bước này.

## Tasks

- [x] Hộp kiểm điều kiện mở khóa: đạt mà xe không phải scooter điện thì sang `/app/mu/<mã xe>`
      thay vì gửi lệnh ngay; scooter giữ nguyên luồng cũ.
- [x] Màn `/app/mu/:code` dùng lại `PhotoShot` của story 9.5: máy ảnh trước, khung bầu dục nét
      đứt, nhãn "Mở khóa N-07", nút đóng "Hủy mở khóa" về bản đồ. Xe đạp điện: "Xe đạp điện cần
      ảnh đội mũ thì mới mở khóa."; xe đạp: câu không bắt buộc và nút "Bỏ qua, mở khóa luôn".
- [x] Ảnh đạt thì gửi `POST /me/unlocks` kèm `helmet_check_id` (và điểm đến `?den=` nếu có), sang
      màn Đang mở khóa; chưa thấy mũ hay AI lỗi thì câu hướng dẫn, nút thành "Chụp lại".
- [x] Màn Đang mở khóa: "Thử lại" bị từ chối vì ảnh mũ hết hạn hay đã dùng thì quay về màn chụp.
- [x] Hook `usePublicVehicle` (đọc loại xe cho câu bắt buộc hay không) và `helmet_check_id` trong
      thân lệnh mở khóa.
- [x] Kiểm thử Playwright đếm chạm: xe đạp điện ≤ 4 (`e2e/unlock-helmet.spec.ts`, máy ảnh giả của
      Chromium); xe đạp qua nút bỏ qua vẫn ≤ 3; phần giả lập API tách ra `e2e/renterStubs.ts`.

## AC

- N-07 (xe đạp điện): bản đồ → thẻ xe → "Mở khóa N-07" → màn chụp → "Chụp" là lần chạm thứ 3, app
  gửi lệnh mở khóa có `helmet_check_id`. Ảnh `mat-khongmu.jpg` (FakeLlm chấm không đạt) hiện câu
  "Chưa thấy mũ bảo hiểm…" và nút "Chụp lại".
- N-08 (xe đạp): màn chụp có "Bỏ qua, mở khóa luôn", bấm thì gửi lệnh không kèm ảnh.
- Scooter điện không qua màn này.

## Verification

- `npx playwright test e2e/unlock-taps.spec.ts e2e/unlock-helmet.spec.ts`: 8 qua (hai khổ).
- Ảnh ở `shots/9-4/` (390 × 844, 1440 × 900): `mu-xe-dap-dien`, `mu-chua-thay`,
  `mu-dat-mo-khoa`, `mu-xe-dap`. Backend chạy FakeLlm trên CSDL nháp.

## Hoãn

- Script đánh giá 30 ảnh đội mũ thật (≥ 70 %) thuộc phần backend và bộ ảnh mẫu, chưa làm ở đây.
- Thử máy ảnh trước trên Safari iOS và Chrome Android thật qua tunnel HTTPS.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
