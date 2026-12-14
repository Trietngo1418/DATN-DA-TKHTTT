---
title: 'Story 8.2 (phần giao diện): Màn nạp tiền VNPay và màn kết quả nạp'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '2a56604'
---

## Intent

Backend nạp tiền đã có (`POST /me/topups`, `GET /me/topups/{id}`, IPN, return, cổng VNPay giả).
Phần này dựng màn Nạp tiền (NT-20) và Kết quả nạp tiền (NT-21) để Người thuê nạp bằng thẻ test
VNPay rồi quay về thấy số dư tăng (FR-16, UC19, UJ-1).

## Tasks

- [x] `lib/topup.ts`: mức có sẵn 20.000đ, 50.000đ, 100.000đ, 200.000đ; ô "Số khác" đọc "150.000",
      "150 000đ"; giới hạn 10.000đ đến 5.000.000đ khớp `TopupIn`; tách phần trả nợ và phần vào số
      dư theo đúng cách server cộng tiền; nhịp hỏi lại đơn 1,5 giây, tối đa 2 phút.
- [x] Hook `useCreateTopup`, `useTopup`, `refreshWallet` (`web/src/api/renter.ts`).
- [x] Màn `/app/vi/nap-tien`: số dư hiện có, chọn mức hoặc nhập số khác (lỗi ngay dưới ô), nút
      "Nạp 50.000đ qua VNPay" đổi theo số tiền; có Nợ cước thì khung nói rõ bao nhiêu trả nợ, bao
      nhiêu vào số dư; bấm thì server tạo đơn, app sang trang VNPay (`pay_url`). Quay lại từ trang
      VNPay bằng nút lùi thì nút mở lại.
- [x] Màn `/app/vi/nap-tien/ket-qua?don=<id>`: chỉ đọc trạng thái đơn ở server (không tin tham số
      return); còn chờ thì hỏi lại mỗi 1,5 giây, quá 2 phút thì đổi sang "Chưa có kết quả" và nút
      "Hỏi lại kết quả"; đã trả thì hiện số tiền nạp, số dư mới, còn nợ (nếu có), làm mới thẻ số dư
      trên bản đồ; thất bại thì nói không có tiền nào bị cộng, nút "Nạp lại"; thiếu hoặc sai mã đơn
      thì "Không tìm thấy đơn nạp".
- [x] Hai route thêm vào `router.tsx`, chặn bằng `requireRole("renter")`; thẻ số dư trên bản đồ và
      hộp thoại từ chối mở khóa (nút "Nạp tiền") đã trỏ tới `/app/vi/nap-tien`.
- [x] `docs/demo/checklist.md`: dòng FR-16 kèm thẻ test NCB của trang merchant sandbox.

## AC

- Chọn 100.000đ, bấm nạp, cổng giả trả thành công: màn "Đã nạp tiền" hiện 100.000đ và số dư mới;
  về bản đồ thì thẻ số dư đã tăng.
- Hủy thanh toán (`&ket_qua=huy` với cổng giả): màn "Chưa nạp được", số dư giữ nguyên.
- Thu Hà nợ 6.000đ chọn 50.000đ: khung "Bạn đang nợ cước 6.000đ" và "6.000đ trả nợ, 44.000đ vào
  số dư".
- Nhập 5.000 ở ô số khác: "Mỗi lần nạp ít nhất 10.000đ.", nút không gửi.

## Verification

- `npx vitest run src/lib/topup.test.ts` (10 test).
- Ảnh ở `shots/8-2/` (390 × 844, 1440 × 900): nạp tiền mặc định, số khác lỗi và hợp lệ, có nợ
  cước, kết quả thành công, thất bại, đang chờ, không có đơn, bản đồ sau khi nạp. Chụp bằng cổng
  VNPay giả trên một CSDL nháp riêng (không đụng CSDL dev).

## Hoãn

- Màn Ví (`/app/vi`) đang là màn trống của menu; làm ở phần ví của story 4.16 ngay sau story này.
- Thanh toán thật trên cổng sandbox VNPay qua tunnel chưa chạy (cần khóa merchant trong `.env`);
  bước kiểm nằm ở `docs/demo/checklist.md` dòng FR-16.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
