---
title: 'Story 4.16 (phần ví): màn Ví với số dư, Nợ cước và lịch sử giao dịch'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'dc836e5'
---

## Intent

Người thuê xem số dư, Nợ cước tách riêng và mọi giao dịch Ví (nạp, cước, hoàn, điều chỉnh thủ
công) mới nhất trước, có lối sang màn nạp tiền (FR-17, NT-19, mockup `app-desktop.html` khung C).
Dữ liệu từ `GET /me/wallet` và `GET /me/wallet/transactions` đã có.

## Tasks

- [x] `lib/wallet.ts`: chiều tiền theo loại (chỉ Cước chuyến là tiền ra, "−3.500đ", còn lại
      "+50.000đ"), phần đụng tới Nợ cước của từng giao dịch, trạng thái số dư (có nợ, dưới
      10.000đ, đủ), số trang và đọc `?trang=` an toàn.
- [x] Hook `useTransactions(page)` (20 dòng một trang, giữ trang cũ khi chờ trang mới).
- [x] Màn `/app/vi`: thẻ số dư nền mực, số lớn; có nợ thì khối "Nợ cước" đỏ riêng bên dưới và câu
      "Nạp tiền thì trả nợ trước"; nút "Nạp tiền". Danh sách giao dịch: tên loại, mốc giờ, phần
      thành nợ hoặc phần trả nợ, số dư sau giao dịch, lý do của điều chỉnh thủ công; giao dịch có
      Chuyến thì tên là link tới chi tiết chuyến. "Trang trước", "Trang sau" khi quá 20 dòng.
- [x] Laptop: hai cột (thẻ số dư đứng yên khi cuộn, giao dịch bên phải); `AppPage` thêm tùy chọn
      `wide` (mặc định giữ nguyên 560px).
- [x] Route `/app/vi` (chặn `requireRole("renter")`) thay màn trống của menu; `menu.test.ts` cập
      nhật.

## AC

- Lan Anh: số dư lớn, "Không có nợ cước, đủ mở khóa (từ 10.000đ).", giao dịch nạp mới nhất ở đầu.
- Thu Hà sau một chuyến thiếu tiền: số dư 0đ, Nợ cước 3.000đ màu đỏ; dòng cước ghi "3.000đ thành
  nợ cước"; 22 giao dịch chia 2 trang.

## Verification

- `npx vitest run src/lib/wallet.test.ts`.
- Ảnh ở `shots/4-16/` (390 × 844, 1440 × 900): ví Lan Anh, ví Thu Hà có nợ trang 1 và trang 2.
  Giao dịch mẫu tạo trên CSDL nháp riêng của agent (mốc giờ lùi lại nên số dư sau giao dịch không
  khớp thứ tự thời gian, chỉ là dữ liệu chụp).

## Hoãn

- Lọc giao dịch theo loại (mockup có "Tất cả, Nạp, Cước, Hoàn"): API chưa có tham số lọc.
- Tên giao dịch cước chưa có mã xe và bãi đi, bãi đến như mockup (`WalletTxnOut` chỉ có `trip_id`).
- Lịch sử chuyến, chi tiết chuyến và xem lại lộ trình: làm cùng các màn chuyến.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
