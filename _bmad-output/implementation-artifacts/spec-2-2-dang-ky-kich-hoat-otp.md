---
title: 'Story 2.2: Đăng ký bằng email trường và kích hoạt bằng mã OTP'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'bcfb5d4'
---

## Intent

Khách đăng ký bằng email trường, đồng ý điều khoản và cho phép vị trí, nhận mã OTP qua thư
(Mailpit khi phát triển) rồi kích hoạt; loại Người thuê suy từ đuôi email (FR-01, FR-02, NFR-05).

## Tasks

- [x] Bảng `otp_code` (migration `0005`): mã băm SHA-256 theo tài khoản, hạn, `used_at`, số lần sai.
- [x] Cổng thư `app/integrations/email`: `SmtpSender` (smtplib trong thread), `FakeSender`,
      `deliver()` không làm hỏng thao tác chính; mẫu thư tiếng Việt `templates.activation_otp`.
- [x] `POST /auth/register`, `/auth/resend-otp`, `/auth/verify-otp` (đúng mã thì kích hoạt và
      đặt cookie phiên luôn). Hạn OTP đọc `catalog.settings` (`otp_ttl_minutes`).
- [x] Mã lỗi: `EMAIL_INVALID`, `EMAIL_NOT_UEH`, `EMAIL_TAKEN` (kèm `activated`),
      `TERMS_NOT_ACCEPTED`, `LOCATION_NOT_ALLOWED`, `OTP_INVALID` (kèm `attempts_left`),
      `OTP_EXPIRED`, `OTP_TOO_MANY_ATTEMPTS` (5 lần), `OTP_RESEND_TOO_SOON` (30 giây),
      `ALREADY_ACTIVATED`, `EMAIL_NOT_REGISTERED`; chữ tiếng Việt ở `web/src/copy/errors.ts`.
- [x] Web: `/app/dang-ky`, `/app/dieu-khoan`, `/app/kich-hoat`; `TextField`, `PasswordField`,
      `CheckboxField`; luật ở `web/src/lib/account.ts` (có test).
- [x] `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_STARTTLS`, `SMTP_FROM`; compose mở cổng SMTP
      `127.0.0.1:1025` của Mailpit cho backend chạy ở máy.

## AC

- Gmail bị từ chối `EMAIL_NOT_UEH`, màn nhắc dùng email trường, không tạo tài khoản.
- Email `st.ueh.edu.vn` thành Sinh viên, `ueh.edu.vn` thành Giảng viên/Nhân viên, trạng thái
  chờ kích hoạt; thiếu đồng ý điều khoản hoặc từ chối vị trí thì không gửi được và màn nói lý do;
  email đã đăng ký báo riêng.
- Thư có mã tới Mailpit; mã lưu băm, dùng một lần; gửi lại thì mã cũ hết hiệu lực; mã sai và mã
  hết hạn báo riêng; đúng mã thì kích hoạt, màn hiện loại tài khoản.

## Verification

- `uv run pytest -q tests/test_register_otp.py` (9 test); `npx vitest run src/lib/account.test.ts`.
- Thủ công: mở `/app/dang-ky`, đăng ký `ten@st.ueh.edu.vn`, xem thư ở http://127.0.0.1:8025,
  nhập mã ở `/app/kich-hoat`. Đã chạy bằng Playwright trên bản dev (360 và 1366 px).

## Hoãn

- Review của giám đốc thẩm mỹ trên bản chạy thật: để phiên chính gộp rồi chạy một lượt chung
  cho cả nhóm màn tài khoản.
- Thử với hộp thư UEH thật qua SMTP thật: kiểm tay lúc chuẩn bị demo (checklist).
