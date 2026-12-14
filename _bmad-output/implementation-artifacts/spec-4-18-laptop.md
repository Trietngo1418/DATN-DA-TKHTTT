---
title: 'Story 4.18: App người thuê trên laptop'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '298a0c6'
---

## Intent

Người thuê ngồi ở laptop (từ 1024px) xem bản đồ, thẻ xe, Ví, lịch sử và mở khóa bằng nhập mã xe
(UX-DR27, UX-DR11, UX-DR28; mockup `app-desktop.html` khung A–D). Menu ảnh đại diện thành thanh bên
trái; chọn xe thì thẻ xe đặt cạnh bản đồ, danh sách xe thu thành dải hẹp; kết thúc chuyến phải làm
trên điện thoại vì cần chụp ảnh xe trong bãi. Dưới 1024px giữ nguyên bản điện thoại.

## Tasks

- [x] `RenterRail`: thẻ trắng bo lớn cố định bên trái (tên dịch vụ, Bản đồ xe, các mục menu, Ví kèm
      số dư hoặc nợ, "Đang đi · N-05" lên đầu khi có chuyến, mục đang ở tô mực, ô người dùng mở Hồ
      sơ và nút Đăng xuất). Chỉ Người thuê thấy; dưới 1024px ẩn.
- [x] Góc trên chỉ còn chuông từ 1024px (ảnh đại diện mở menu ẩn vì thanh bên đã có).
- [x] `AppPage` (Ví, Lịch sử, Chi tiết chuyến, Khiếu nại, Bảng giá, Trợ giúp, Hồ sơ, Thông báo, Nạp
      tiền, Báo hỏng): thêm thanh bên và lề trái; nút "Về bản đồ xe" ẩn trên laptop, nút quay lại
      của màn con vẫn giữ.
- [x] Bản đồ xe: bản đồ trong khung bo 28px cạnh thanh bên. Cột trái nổi trên bản đồ: số xe sẵn
      sàng cỡ lớn, bộ lọc Loại xe, danh sách xe gom theo Bãi (pin %, quãng còn đi được), đáy là ô
      "Mã in trên xe" + "Mở khóa" (đang có chuyến thì "Về chuyến đang đi"). Mở thẻ xe thì cột thu
      thành dải "Đang xem N-05 · Hiện danh sách". Thẻ xe nằm bên phải dưới chuông; nút chính là ô
      nhập mã in trên xe; nút phóng to lùi sang trái thẻ khi thẻ mở.
- [x] Chuyến đang chạy: thanh bên, bản đồ trong khung, thẻ chữ bên trái; nút "Kết thúc chuyến" chỉ
      có trên điện thoại, laptop thay bằng khối "Kết thúc chuyến trên điện thoại" kèm địa chỉ màn
      chuyến và email tài khoản để mở trên điện thoại.
- [x] Kết thúc chuyến: thanh bên, nội dung trong thẻ trắng trên nền xám.
- [x] Ví và Chi tiết chuyến: hai cột từ 1280px (1024–1279 có thanh bên nên xếp một cột, hết cuộn
      ngang ở 1024).
- [x] Hàm thuần có test: `vehicleGroups` (gom, xếp xe theo bãi), `railActive` (mục đang ở).
- [x] Kiểm thử e2e trên khổ laptop 1366 mở khóa bằng ô nhập mã (`unlockFromCard`, `isLaptop`).

## Acceptance Criteria

- Từ 1024px, `/app`: menu thành thanh bên trái; chọn xe thì thẻ đặt cạnh bản đồ, danh sách thu
  thành dải hẹp; nút chính của thẻ là "Mở khóa" bằng ô nhập mã xe.
- Đang có chuyến trên laptop: màn nói phải kết thúc trên điện thoại vì cần chụp ảnh xe trong bãi,
  có địa chỉ và email để mở cùng tài khoản trên điện thoại.
- Ở 390px mọi màn như cũ, không cuộn ngang ở 360px; ở 1024 và 1440 không cuộn ngang.

## Verification

- `npx tsc -b`, `npx vitest run`, `npx biome check src`, `npm run lint:copy`.
- `npx playwright test` (khổ laptop-1366 và phone-360).
- Ảnh: `shots/4-18-laptop/` ở 390, 1024, 1440 (bản đồ, thẻ xe, có chuyến, chuyến đang chạy, Ví,
  lịch sử, chi tiết, kết thúc chuyến, trợ giúp).

## Hoãn

- Ô tìm bãi xe, tòa nhà trong thanh trên của mockup khung A: chưa có API tìm kiếm.
- Mã QR mở màn chuyến trên điện thoại: chưa có thư viện sinh QR, dùng địa chỉ chữ.
- Lịch sử chuyến dạng hai cột danh sách và chi tiết (mockup khung D): giữ hai màn như bản điện
  thoại, Chi tiết chuyến đã hai cột.
