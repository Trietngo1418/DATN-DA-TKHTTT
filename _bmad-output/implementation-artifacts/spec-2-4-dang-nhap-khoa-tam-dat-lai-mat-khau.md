---
title: 'Story 2.4: Đăng nhập, đăng xuất, rẽ theo vai trò, khóa đăng nhập tạm thời, quên và đặt lại mật khẩu'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '5b73ef1'
---

## Intent

Một màn Đăng nhập chung cho cả ba vai trò, đăng nhập xong rẽ thẳng tới bề mặt của mình; sai mật
khẩu nhiều lần thì Khóa đăng nhập tạm thời; quên mật khẩu thì tự đặt lại qua link trong thư
(FR-03, FR-04, NFR-06, FR-55 thời gian khóa).

## Tasks

- [x] `POST /auth/login`, `/auth/logout`; bộ đếm `failed_logins`, `login_locked_until` trên
      `user_account`; thời gian khóa đọc `catalog.settings` (`login_lock_minutes`).
- [x] Bảng `auth_token` (migration `0006`): link một lần lưu băm, `purpose` `reset_password` hoặc
      `set_password` (để story 6.4 dùng lại qua `service.issue_password_token`).
- [x] `POST /auth/password/forgot`, `/auth/password/check`, `/auth/password/reset`; thư
      `templates.password_reset` có link dựng từ `PUBLIC_BASE_URL`; hạn `PASSWORD_RESET_TTL_MINUTES`.
- [x] `GET /me/profile` (cần `ACCOUNT_SELF`) làm nguồn phiên cho web.
- [x] Mã lỗi: `INVALID_CREDENTIALS`, `LOGIN_LOCKED` (429, `retry_after_s`, header `Retry-After`),
      `ACCOUNT_NOT_ACTIVATED` (kèm `email`), `ACCOUNT_DISABLED`, `RESET_TOO_SOON`,
      `RESET_LINK_INVALID`, `RESET_LINK_EXPIRED` (kèm `email`).
- [x] Web: `/app/dang-nhap` (thay màn giữ chỗ), `/app/quen-mat-khau`, `/app/dat-mat-khau`;
      `sessionQuery`, `useLogin`, `useLogout`; loader chặn `web/src/routes/guards.ts`
      (`requireRole`, `requireStaff` gắn cho mọi route `/admin…`, `skipIfSignedIn`);
      nút `SignOutButton` (đặt tạm ở khung khu quản trị).

## AC

- Sai mật khẩu và email không tồn tại trả cùng một lỗi.
- Sai 5 lần liền thì lần thứ 6, kể cả đúng mật khẩu, bị khóa 15 phút; màn nói còn bao nhiêu phút
  và nút đếm ngược; hết hạn thì đăng nhập được, bộ đếm về 0 sau lần đúng.
- `renter` vào `/app`, `operator` và `admin` vào `/admin` (hoặc `next` cùng khu).
- Đăng xuất xóa cookie; mở lại `/admin` thì về màn Đăng nhập.
- Quên mật khẩu: thư có link tới Mailpit, màn hiện đã gửi; email chưa đăng ký báo riêng. Đặt mật
  khẩu mới xong: mật khẩu mới vào được, mật khẩu cũ bị từ chối, `token_version` tăng, link không
  dùng lại được; link hết hạn báo hết hạn và có lối gửi lại. Nhân viên vận hành cùng luồng vào
  `/admin`.

## Verification

- `uv run pytest -q tests/test_login_reset.py` (9 test); `npx vitest run src/routes/guards.test.ts
  src/lib/account.test.ts`.
- Playwright trên bản dev (360 và 1366 px): chặn `/admin`, sai mật khẩu, operator vào `/admin`,
  đăng xuất, renter vào `/app`, khóa tạm "Thử lại sau 15:00", quên mật khẩu, lấy link từ API
  Mailpit, đặt mật khẩu mới, mật khẩu cũ bị từ chối, link dùng lại bị từ chối: 17/17 đạt.

## Hoãn

- Review của giám đốc thẩm mỹ trên bản chạy thật: phiên chính chạy một lượt chung cho nhóm màn
  tài khoản sau khi gộp.
- Màn Đăng nhập chưa giới hạn số lần thử theo IP (chỉ khóa theo tài khoản như AC).
- Token Bearer đã cấp không bị thu hồi khi đăng xuất (chỉ xóa cookie); đổi hoặc đặt lại mật khẩu
  thì thu hồi qua `token_version`.
