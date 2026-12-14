---
title: 'Story 4.8 (giao diện): màn quét QR hoặc nhập mã xe và màn Đang mở khóa, cả thất bại'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '7eb1f94'
---

## Intent

Người thuê quét QR in trên xe (hoặc nhập mã) rồi chờ xe thật sự mở mới vào Chuyến (FR-09, FR-40
phía người thuê, NFR-02, NFR-03; NT-06, NT-09; UC11). Backend đã có `POST /me/unlock-checks`,
`POST /me/unlocks` (202 kèm `command_id`), `GET /me/unlocks/{id}` và SSE `trips.trip_started`,
`trips.unlock_failed`. App không tự đếm 30 giây: chỉ đổi sang thất bại khi server trả
`status=failed`.

## Tasks

- [x] Chọn thư viện quét QR: `qr-scanner` 1.4.2 (nimiq, MIT, ghim đúng bản). BarcodeDetector trên
      Chrome Android, Web Worker đi kèm trên Safari iOS; đèn pin qua ràng buộc `torch` (Safari iOS
      chưa có nên nút đèn báo lý do). Ghi một dòng quyết định vào `.memlog.md` của kiến trúc.
- [x] `lib/trip.ts`: đọc chữ quét được (`…/app/x/<qr_token>` qua http/https, còn lại coi là mã xe
      và chuẩn hóa), nhịp hỏi lại lệnh (mất SSE thì mỗi giây, còn SSE thì 3 giây làm lưới an toàn,
      hết `pending` thì thôi), đồng hồ chuyến, bảng cước, đọc chi tiết lỗi trả xe ngoài bãi (dùng ở
      các màn chuyến sau). 10 test.
- [x] `api/trips.ts`: hook gửi lệnh mở, hỏi lệnh, Chuyến đang mở (404 thành `null`), trả xe, lịch
      sử chuyến, đánh giá.
- [x] Màn `/app/quet` (NT-06): máy ảnh sau toàn màn nền tối, khung ngắm, "Đưa mã QR trên xe vào
      khung", nút đóng, nút đèn pin, nút "Nhập mã xe" mở hộp thoại nhập mã sẵn có. Các trạng thái:
      đang mở máy ảnh, bị từ chối quyền, không có máy ảnh, không phải https, mất mạng (dừng quét).
      Quét trùng một mã trong 4 giây thì bỏ qua. QR có token thì hỏi `public/qr` lấy mã và pin rồi
      gọi `unlock-checks`; trượt thì hộp thoại từ chối của story 4.6.
- [x] `UnlockDialogs`: kiểm đạt thì gửi `POST /me/unlocks` ngay rồi sang `/app/mo-khoa/<command_id>`
      (bỏ hộp thoại "đạt" tạm của story 4.6).
- [x] Màn `/app/mo-khoa/:commandId` (NT-09): vòng chờ, "Đang mở khóa N-05", "Xe mở xong mới tính
      tiền, có khi phải chờ tới 30 giây.", không có nút bấm lại. Nghe SSE `trips.trip_started` và
      `trips.unlock_failed` của đúng lệnh; mất SSE thì hỏi lệnh mỗi giây. `succeeded` thì sang
      `/app/chuyen`; `failed` thì "Chưa mở khóa được N-05" với "Thử lại" (gửi lệnh mới cho cùng xe)
      và "Chọn xe khác" (về bản đồ).
- [x] `StatusScreen` dùng chung cho các màn chờ lệnh (mở khóa, khóa xe ở story sau).
- [x] Bản đồ: đang có Chuyến thì nút đáy thành "Về chuyến đang đi · N-05"; mất mạng thì nút quét và
      nút mở khóa trên thẻ xe bị khóa, kèm câu "Đang mất mạng nên chưa mở khóa được.".
- [x] Kiểm thử Playwright `e2e/unlock-taps.spec.ts` đếm số lần chạm từ bản đồ tới lúc gửi lệnh.
- [x] Route `/app/quet`, `/app/mo-khoa/:commandId` (chặn `requireRole("renter")`).

## AC

- Từ bản đồ tới `POST /me/unlocks`: 2 lần chạm với scooter điện và xe đạp (chấm xe, "Mở khóa
  N-05"), 1 lần chạm và quét với nút "Quét để mở khóa", 3 lần chạm khi nhập mã; Playwright đếm ở
  cả 360 px và 1366 px.
- Quét QR `PUBLIC_BASE_URL/app/x/<qr_token>` của N-02 bằng máy ảnh giả: sang màn Đang mở khóa N-02.
- Lệnh quá hạn (job `commands.expire` đổi lệnh thành `failed`): màn chuyển sang "Chưa mở khóa được
  N-02" với đúng câu của AC, "Thử lại" và "Chọn xe khác".
- Thu Hà còn nợ 3.000đ quét xe: hộp thoại từ chối "Bạn còn nợ cước 3.000đ…" với lối "Xem nợ cước".
- Mất mạng: nút quét khóa kèm lý do.

## Verification

- `npx vitest run src/lib/trip.test.ts` (10 test); tổng web 242 test.
- `npm run build && npx playwright test e2e/unlock-taps.spec.ts` (6 test: 3 ca × 2 khổ).
- Ảnh ở `shots/4-8/` (390 × 844, 1440 × 900): `ban-do-nut-quet`, `quet` (máy ảnh giả dạng vân),
  `quet-nhap-ma`, `ban-do-mat-mang`, `quet-ra-ma-mo-khoa` (quét QR thật trong video y4m),
  `mo-khoa-that-bai`, `quet-tu-choi`. Chụp trên CSDL nháp riêng của agent, xe giả qua script gọi
  thẳng bộ xử lý MQTT (ngoài tiến trình API nên không có SSE, app tự hỏi lại lệnh).

## Hoãn

- Thử quét trên máy Safari iOS và Chrome Android thật qua tunnel HTTPS (mới thử trên Chromium với
  máy ảnh giả); nếu Safari iOS lỗi thì đổi thư viện trước buổi demo.
- Xe đạp điện: bước Ảnh đội mũ (story 9.4) chưa có, `helmet_required` đang bị bỏ qua nên mở khóa
  thẳng như AC tạm cho phép.
- Màn chuyển thành công (xe mở, vào Chuyến) chụp cùng màn Chuyến đang chạy của story 4.10.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
