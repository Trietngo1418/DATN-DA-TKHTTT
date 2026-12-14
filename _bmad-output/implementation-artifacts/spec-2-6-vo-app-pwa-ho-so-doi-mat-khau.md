---
title: 'Story 2.6: Vỏ app người thuê, PWA, hồ sơ cá nhân và đổi mật khẩu'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '064834d'
---

## Intent

Người thuê có một vỏ app: chuông và ảnh đại diện mở menu 7 mục, cài được lên màn hình chính và
vẫn mở khi mất mạng; xem, sửa hồ sơ và đổi mật khẩu (UX-DR25, UX-DR27–29, AD-25, FR-05).

## Tasks

- [x] `PATCH /me/profile` (quyền `PROFILE_EDIT`, chỉ Người thuê): họ tên, số điện thoại chuẩn hóa
      về 10 số (`PHONE_INVALID`, `NAME_TOO_LONG`); `POST /me/password` (mọi vai trò):
      `WRONG_PASSWORD`, `PASSWORD_UNCHANGED`, `token_version` tăng, cấp lại phiên cho máy đang đổi.
- [x] `AccountBar` ở thanh trên bản đồ xe: Khách thấy "Đăng nhập", Người thuê thấy chuông (số chưa
      đọc tạm 0) và ảnh đại diện; nhân viên thấy lối sang web quản trị.
- [x] Menu toàn màn (Radix Dialog, có nút đóng, Esc): Lịch sử chuyến · Ví · Khiếu nại và báo hỏng ·
      Bảng giá · Trợ giúp · Hồ sơ, đổi mật khẩu · Đăng xuất. Từ 768 px menu là tấm bên trái.
- [x] Đường dẫn menu ở `web/src/routes/app/menu.ts`; mục chưa có màn rơi vào `/app/:section`
      (trạng thái rỗng, lối quay lại bản đồ); nhóm khác thêm route tĩnh cùng đường dẫn là thay.
- [x] `/app/ho-so` (Người thuê), `/app/doi-mat-khau` (mọi vai trò), loader chặn theo vai trò.
- [x] PWA bằng `vite-plugin-pwa` 2.0.0: manifest `scope`/`start_url` `/app/`, biểu tượng sinh từ
      dấu dịch vụ (`scripts/gen-pwa-icons.mjs`), service worker chỉ lưu sẵn index.html, JS, CSS,
      phông, biểu tượng (bỏ gói cảnh 3D của trang mở đầu); không lưu đệm API; đăng ký khi vào /app.
- [x] Dải báo mất mạng (`useOnline`), thanh trên lùi xuống theo biến `--offline-gap`.

## AC

- 360 px: không cuộn ngang; menu 7 mục đúng thứ tự, có nút đóng; mục chưa có màn ra trạng thái
  rỗng có lối quay lại; chuông có mặt.
- Cài lên màn hình chính rồi tắt mạng: vỏ app vẫn mở, có dải báo; API không lưu đệm.
- Sửa họ tên, số điện thoại rồi lưu: tải lại vẫn còn; email, loại Người thuê chỉ xem.
- Đổi mật khẩu: mật khẩu cũ bị từ chối, mới thì được, phiên khác thoát; token Nhân viên vận hành
  đổi được; `PATCH /me/profile` bằng token nhân viên trả 403.

## Verification

- `uv run pytest -q tests/test_profile_password.py` (4 test); `npx vitest run
  src/routes/app/menu.test.ts src/routes/guards.test.ts`.
- Playwright trên bản build (`vite preview`, có service worker): 19/19 kiểm đạt, gồm menu, mục
  rỗng, hồ sơ sau tải lại, đổi mật khẩu (máy khác 401), service worker phạm vi `/app/`, tắt mạng
  rồi tải lại vẫn mở vỏ app và hiện dải báo, nhân viên mở `/app/ho-so` bị đưa về `/admin`.

## Hoãn

- Review của giám đốc thẩm mỹ trên bản chạy thật (gộp một lượt chung cho nhóm màn tài khoản).
- Laptop: menu chưa thành thanh bên trái cố định như DESIGN.md (đang là tấm trượt từ trái); điểm
  chuyển 1024 px còn là giả định ở cổng 1.
- Số dư ví trong menu, số chưa đọc thật trên chuông: chờ epic ví và thông báo.
- Mất mạng mà chưa có phiên trong bộ nhớ thì góc trên để trống (không lưu phiên ra đĩa).
