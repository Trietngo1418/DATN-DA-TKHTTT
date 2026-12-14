---
title: 'Story 2.1: Phiên đăng nhập JWT và ma trận quyền ở API'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '2afe4b8'
---

## Intent

Ma trận quyền PRD §2.4 nằm một chỗ (`core/permissions.py`), mọi endpoint ngoài `/public`, `/auth`,
`/payments` khai báo `Depends(require(Perm.…))`, JWT nhận từ Bearer hoặc cookie httpOnly và bị thu
hồi khi `token_version` tăng. Là nền cho mọi nhóm khác gắn quyền vào router (AD-15, AD-16).

## Tasks

- [x] `UserRole`, `AccountStatus` vào `core/enums.py` (tên theo từ điển spine).
- [x] Mô-đun `accounts`: model `user_account` (D1), repo, service `create_account`, router `/me`.
- [x] Migration `0004` (down_revision `0003`).
- [x] `core/security.py`: luật mật khẩu (8 ký tự, ≤ 72 byte UTF-8, kiểu `Password` cho schema),
      bcrypt, JWT HS256 8 giờ mang `sub`, `role`, `tv`; hạn kiểm bằng `core.clock`.
- [x] `core/permissions.py`: enum `Perm`, `ROLE_PERMS` (admin ⊇ operator), `current_user`,
      `require(*perms)`, docstring hướng dẫn gắn vào router.
- [x] `GET /api/v1/me/permissions`.
- [x] CLI `create-admin`, `seed-accounts`; `start.sh` tự chạy `seed-accounts`.
- [x] `JWT_SECRET`, `SESSION_COOKIE_SECURE` vào `config.py` và `.env.example`; README backend.

## AC

- Mật khẩu lưu bcrypt; dài hơn 72 byte UTF-8 hoặc ngắn hơn 8 ký tự bị 422 (CLI trả mã 2).
- Quét router báo lỗi khi endpoint ngoài vùng mở thiếu `require`; endpoint thử chỉ cho Quản trị
  viên gọi bằng token `operator` trả 403, không token trả 401.
- `token_version` tăng thì token cũ 401; `GET /me/permissions` trả tập quyền của người gọi.

## Verification

- `uv run pytest -q tests/test_permissions.py` (10 test).
- Swagger `/docs`: nút Authorize nhận token; `GET /api/v1/me/permissions` trả vai trò và quyền.
- `uv run python -m app.cli create-admin --email x@ueh.edu.vn` rồi xem `user_account.password_hash`
  bắt đầu bằng `$2b$`.

## Hoãn

- FK `audit_log.actor_id → user_account.id`: test nhật ký đang ghi actor giả; thêm khi có màn
  Nhật ký (6.5).
- Thu hồi token Bearer khi đăng xuất: đăng xuất chỉ xóa cookie (spine không có danh sách đen).
