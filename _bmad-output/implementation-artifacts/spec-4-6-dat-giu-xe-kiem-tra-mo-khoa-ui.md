---
title: 'Story 4.6 (phần giao diện): Đặt giữ Xe 10 phút và kiểm tra điều kiện mở khóa'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'e59dbe9'
---

## Intent

Backend của 4.6 đã có (`/me/reservations`, `/me/unlock-checks`). Phần này dựng giao diện: giữ xe
từ thẻ xe, panel Xe đang giữ đếm ngược theo mốc server và có lối hủy, hộp thoại Từ chối mở khóa
chỉ liệt kê điều kiện trượt, chia nhóm, mỗi nhóm một lối gỡ (FR-08, FR-10; NT-03, NT-07).

## Tasks

- [x] Hook `useCurrentReservation`, `useReserve`, `useCancelReservation`, `useUnlockCheck`
      (`web/src/api/renter.ts`); giữ hay hủy xong thì làm mới bản đồ công khai ngay.
- [x] Thẻ xe của Người thuê: "Giữ xe 10 phút" (nút viền) và "Mở khóa N-05" (nút chính); lỗi giữ
      (`RESERVATION_EXISTS`, `VEHICLE_UNAVAILABLE`) hiện ngay trong thẻ; giữ xong thẻ đóng.
- [x] Panel Xe đang giữ ở đáy bản đồ: mã xe, "còn 09:41" đếm mỗi giây theo `seconds_left` của server
      (không lệch khi đồng hồ máy sai), nút "Hủy giữ xe"; về 0 thì hỏi lại server và xe hiện lại.
      Trình đọc màn hình đọc "Đang giữ N-05 tới 10:15" một lần, không đọc lại mỗi giây.
- [x] Nút lớn ở đáy: "Quét để mở khóa" mở hộp nhập mã in trên xe ("n05" tự thành "N-05"); khi đang
      giữ xe thì nút thành "Mở khóa N-05".
- [x] Hộp thoại Từ chối mở khóa: nhóm "Tài khoản của bạn" (khóa tài khoản, đang có chuyến, nợ
      cước, số dư thấp) và nhóm "Xe N-03" (pin dưới 20%, báo hỏng nặng); câu có số thật (số dư,
      nợ, % pin); lối gỡ: Nạp tiền, Xem nợ cước, Hỏi trợ giúp, Chọn xe khác; một nút tô đầy.
      Chữ ở `copy/errors.ts` (`UNLOCK_REASON_TEXT`).
- [x] Đủ điều kiện: hộp thoại "N-05 đủ điều kiện mở khóa" (bước mở khóa thật ở story 4.8), có câu
      nhắc ảnh đội mũ với xe đạp điện. Mã xe không có: lỗi ngay ở ô nhập.

## AC

- Bấm "Giữ xe 10 phút" trên thẻ N-05: xe biến mất khỏi bản đồ, panel đếm ngược từ 10:00; bấm "Hủy
  giữ xe" thì xe hiện lại ngay.
- Người thuê số dư 0đ nhập N-03 (pin 14%): hộp thoại có đúng hai dòng "Số dư 0đ, cần từ 10.000đ để
  mở khóa." và "Pin N-03 còn 14%, …", nút "Nạp tiền" và "Chọn xe khác".
- Mỗi lý do có một câu riêng (test `lib/unlock.test.ts`).

## Verification

- `npx vitest run src/lib/reservation.test.ts src/lib/unlock.test.ts`.
- Ảnh ở `shots/4-6/` (390 × 844, 1440 × 900): thẻ xe có giữ và mở khóa, panel đang giữ, đủ điều
  kiện, hủy giữ, hộp nhập mã, từ chối pin yếu (Lan Anh), từ chối số dư và pin (Thu Hà), mã không có.

## Hoãn

- Lý do `HAS_DEBT` chưa chụp được trên dữ liệu dev (chưa có chuyến trừ cước); đã có test chữ.
- Chữ ghi chú bản quyền bản đồ (góc phải dưới) nằm sau khối đáy trên điện thoại.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
