# Spec 6.4: Tài khoản nhân viên

## Intent

Quản trị viên tạo tài khoản cho nhân viên mới bằng email và vai trò; nhân viên nhận thư có link đặt mật khẩu một lần, đặt ở màn Đặt mật khẩu mới sẵn có rồi đăng nhập, chỉ thấy menu đúng vai trò. Khi cần, Quản trị viên đổi vai trò hoặc vô hiệu hóa: phiên đang mở của người đó bị đăng xuất ngay, đăng nhập lại bị từ chối. Mọi thao tác ghi nhật ký.

## Tasks

- [x] Backend `accounts/staff_accounts.py` (service) và `accounts/staff_accounts_api.py` (tag `staff-accounts`, `staff.manage`), theo bảng API của ARCHITECTURE-SPINE (`GET/POST/PATCH /staff/staff-accounts`):
  - `GET /staff/staff-accounts`: mọi Nhân viên vận hành, Quản trị viên (hoạt động, chờ đặt mật khẩu, vô hiệu), kèm `invite_expires_at` khi link đặt mật khẩu còn dùng được. Không trả bản băm.
  - `POST /staff/staff-accounts` `{email, full_name?, role}`: tài khoản `pending`, không mật khẩu; link `set_password` một lần hạn 72 giờ (`/app/dat-mat-khau?token=…`), thư "Đặt mật khẩu tài khoản nhân viên" gửi sau commit; trả `email_sent`. Email trùng 409 `EMAIL_TAKEN`, sai dạng 422 `EMAIL_INVALID`, cả hai tại ô `email`.
  - `PATCH /staff/staff-accounts/{id}` `{full_name?, role?, status?: active|disabled}`: đổi vai trò hay vô hiệu hóa thì `token_version` tăng (JWT cũ bị từ chối ở `current_user`). Bật lại tài khoản chưa có mật khẩu thì về `pending`. Tự đổi vai trò, tự vô hiệu chính mình: 409 `STAFF_SELF_CHANGE` tại ô (nên luôn còn ít nhất một Quản trị viên). Người thuê, id lạ: 404 `STAFF_NOT_FOUND`. Không đổi gì thì không ghi nhật ký.
  - `POST /staff/staff-accounts/{id}/invite`: gửi lại thư mời khi còn chờ (link cũ hết dùng được); đã đặt mật khẩu thì 409 `STAFF_NOT_PENDING`.
  - Nhật ký: `staff.create`, `staff.invite`, `staff.role_change`, `staff.update`, `staff.disable`, `staff.enable` (đối tượng `user_account`, chỉ các trường đã đổi).
- [x] Mẫu thư `templates.staff_invite` (giọng EXPERIENCE: gọi "bạn", không chấm than).
- [x] `service.reset_password`: nhân viên đang chờ mà dùng "Quên mật khẩu" (thư mời hết hạn) thì đặt xong cũng được kích hoạt; Người thuê chờ kích hoạt vẫn qua OTP như cũ.
- [x] Màn QT-27 `/admin/tai-khoan/nhan-vien` (tab đầu của "Tài khoản, nhật ký", `/admin/tai-khoan` chuyển tới đây): bảng Nhân viên (họ tên, email, nhãn "Bạn"), Vai trò, Trạng thái (Hoạt động, Chờ đặt mật khẩu kèm "Link dùng tới …", Thư mời đã hết hạn tô đỏ, Vô hiệu), Ngày tạo, nút Sửa (không có ở dòng của chính mình); số tài khoản trên thanh công cụ.
  - Hộp thoại Thêm nhân viên: Email, Họ tên, Vai trò (hai lựa chọn kèm một câu tả quyền); sai ô nào báo ô đó; xong thì báo đã gửi thư mời hoặc đã tạo nhưng máy chủ thư chưa nhận.
  - Hộp thoại Sửa tài khoản: Họ tên, Vai trò (đổi thì nhắc người đó sẽ bị đăng xuất); khối Quyền truy cập: Gửi lại thư mời (khi chờ), Vô hiệu hóa hỏi lại tại chỗ, Bật lại tài khoản (khi vô hiệu).
- [x] Nhật ký thao tác (QT-28) có nhãn tiếng Việt cho các thao tác mới của đợt này (Xe, Chuyến, khiếu nại, Người thuê, nhân viên) và hiện vai trò bằng tên.

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Tạo tài khoản với email và vai trò Nhân viên vận hành → thư có link đặt mật khẩu một lần, có hạn; đặt mật khẩu ở MĐ-06, đăng nhập, chỉ thấy menu vận hành | `test_tao_nhan_vien_gui_thu_moi_dat_mat_khau_roi_chi_thay_menu_van_hanh` (thư, link, đặt mật khẩu, đăng nhập vai trò operator, quyền không có `staff.manage`, `trips.fare`); chạy thật: link mời của `nv.moi@ueh.edu.vn` mở `/app/dat-mat-khau`, đặt mật khẩu, đăng nhập API trả vai trò operator |
| Vô hiệu hóa nhân viên đang đăng nhập → `token_version` tăng, phiên bị đăng xuất, đăng nhập lại bị từ chối | `test_vo_hieu_hoa_dang_xuat_phien_dang_mo_doi_vai_tro_ghi_nhat_ky` (token cũ 401, đăng nhập `ACCOUNT_DISABLED`); chạy thật: vô hiệu `vanhanh@ueh.edu.vn` rồi mở `/admin` bằng phiên của người đó → chuyển tới `/app/dang-nhap?next=%2Fadmin` |
| Tạo, gán vai trò, vô hiệu hóa đều ghi nhật ký; token Nhân viên vận hành gọi API này trả 403 | Hai test trên (danh sách nhật ký đúng thứ tự, giá trị cũ, mới; operator GET/POST/PATCH 403) |
| Gửi lại thư mời, link hết hạn | `test_gui_lai_thu_moi_link_cu_het_dung_va_link_het_han` |

## Verification

- Backend: `ruff format`, `ruff check`, `pytest -q` → 417 đạt (3 test mới).
- Web: `npm run gen:api`, `npx tsc -b`, `npx vitest run` → 228 đạt (`people/staffData.test.ts`), `npx biome check src`, `npm run lint:copy` 0 lỗi.
- Ảnh tự soát 1440×900, 1366×768: danh sách (Bạn, chờ đặt mật khẩu kèm hạn link), lỗi "Email này đã có tài khoản." tại ô, thêm xong, sửa kèm hỏi lại vô hiệu hóa, tài khoản vô hiệu có nút Bật lại; Nhân viên vận hành mở `/admin/tai-khoan/nhan-vien` bị đưa về `/admin`.

## Hoãn

- Thư chạy thật cần `SMTP_HOST` tới được Mailpit hay SMTP thật; API chạy ngoài Docker trong lúc tự soát không tới được Mailpit (chỉ mở cổng web 8025) nên màn báo "máy chủ thư chưa nhận" đúng như thiết kế; link đã thử bằng mã sinh trực tiếp.
- Màn MĐ-06 dùng chung chữ "Đã đổi mật khẩu" cho cả lần đặt đầu của nhân viên mới (AC cho dùng lại màn, không thêm màn).
- Luồng SSE đang mở của người bị vô hiệu không bị cắt ngay; lần gọi API kế tiếp trả 401 và vỏ quản trị chuyển về màn đăng nhập.
