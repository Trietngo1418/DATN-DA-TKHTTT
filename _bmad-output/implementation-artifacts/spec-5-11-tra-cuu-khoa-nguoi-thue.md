# Spec 5.11: Tra cứu Người thuê và Khóa tài khoản (kèm phần giao diện story 8.1)

## Intent

Nhân viên tìm một Người thuê theo tên hoặc email, mở hồ sơ để xem tài khoản và lịch sử Chuyến. Quản trị viên khóa hoặc mở tài khoản: người bị khóa không giữ xe, không mở khóa được nhưng vẫn đăng nhập, xem Ví, trả xe đang đi. Hồ sơ có khối Ví và giao dịch cùng hộp thoại điều chỉnh số dư thủ công (story 8.1, API wallet có sẵn), chỉ Quản trị viên thấy.

## Tasks

- [x] Backend `accounts/staff_api.py`: `GET /staff/renters` (q theo họ tên hoặc email, không phân biệt hoa thường, ký tự `%`/`_` được thoát; 20 dòng, tối đa 50), `GET /staff/renters/{id}` (404 `RENTER_NOT_FOUND` với id nhân viên), `POST /staff/renters/{id}/lock`, `/unlock` (quyền `renters.lock`, ghi nhật ký `renter.lock`/`renter.unlock` cùng giao dịch, khóa lại khi đã khóa không ghi thêm).
- [x] Backend `trips/router.py` (router `staff` chung, sau khi gộp 5323f6b): `GET /staff/trips` lọc `renter_id`, `vehicle_type`, `violation_status`, `from`, `to`, phân trang 20/50. Quản trị viên nhận `AdminTripPage` có `fare`; Nhân viên vận hành nhận `StaffTripPage`, không có trường `fare` (AD-16). Không đụng `rides.py`.
- [x] FR-31 "không giữ xe": `trips/service.create_reservation` trả 403 `ACCOUNT_LOCKED` khi tài khoản bị khóa (mở khóa xe đã chặn sẵn ở FR-10).
- [x] Màn QT-13 `/admin/nguoi-thue`: ô tìm (gõ xong 300 ms), bảng họ tên, email, loại, điện thoại, trạng thái (Đã khóa tô đỏ), ngày đăng ký; không thấy thì "Không tìm thấy người thuê nào khớp …"; phân trang; từ khóa và trang trên URL.
- [x] Màn QT-14 `/admin/nguoi-thue/:id`: thẻ tài khoản, nút "Khóa tài khoản" hỏi lại tại chỗ (`InlineConfirm` nói hậu quả), "Mở khóa tài khoản"; số "Vi phạm đã xác nhận" (`photos.confirmed_violations`, trường `confirmed_violations` của hồ sơ), chỗ cho "Điểm lái trung bình" (hiện "Chưa có"); lịch sử Chuyến (cột Cước chỉ Quản trị viên).
- [x] Story 8.1 phần giao diện: khối "Ví và giao dịch" (số dư, nợ cước, bảng giao dịch phân trang) và hộp thoại "Điều chỉnh số dư thủ công" (Nạp/Hoàn thủ công, số tiền, lý do bắt buộc báo tại ô; khóa `manual:<uuid>` sinh khi mở hộp thoại, đổi loại thì sinh khóa mới). Chỉ hiện với quyền `wallet.manage`.

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Tìm người không tồn tại thì báo không tìm thấy | `test_tim_theo_ten_hoac_email_phan_trang_khong_thay_thi_rong`; ảnh `?q=khongco` |
| Hồ sơ có tài khoản, loại, lịch sử Chuyến; chỗ cho vi phạm và Điểm lái; Giao dịch và điều chỉnh chỉ Quản trị viên | Ảnh admin và operator 1366×768 |
| Khóa: không giữ xe, không mở khóa (`ACCOUNT_LOCKED`), vẫn đăng nhập, xem Ví; mở khóa thì thuê lại được; ghi nhật ký; operator gọi API khóa 403 | `test_khoa_thi_khong_giu_khong_mo_khoa_van_dang_nhap_mo_lai_thue_duoc` |
| Lịch sử Chuyến: nhân viên không có trường `fare` | `test_lich_su_chuyen_cua_mot_nguoi_thue_nhan_vien_khong_co_truong_cuoc` |
| 8.1: nạp 50.000đ kèm lý do ghi một giao dịch; thiếu lý do báo tại ô lý do | Chạy thật: hộp thoại báo "Ghi lý do điều chỉnh." tại ô; gửi đủ thì dòng "+50.000đ" và số dư 50.000đ; `renterData.test.ts` (`checkAdjust`, `adjustIssuesOf`, khóa) |

## Verification

- Backend: `uv run ruff format`, `ruff check`, `pytest -q` (3 test mới, cả bộ đạt).
- Web: `npm run gen:api`, `npx tsc -b`, `npx vitest run`, `npx biome check src`, `npm run lint:copy` (0 lỗi).
- Ảnh 1440×900, 1366×768: danh sách, hồ sơ admin và operator, hộp thoại lỗi lý do, hỏi lại trước khi khóa, sau khi khóa.

## Hoãn

- "Kết thúc được Chuyến đang chạy" khi bị khóa: luồng trả xe (`rides.py`) không đọc `account_locked`, nên không bị chặn; chưa có test trọn luồng vì cần lệnh xe qua MQTT.
- Bấm một dòng lịch sử Chuyến mở chi tiết Chuyến: làm ở story 5.9 (màn QT-12).
- Điểm lái trung bình: điền ở story 10.6.
- Review thẩm mỹ gộp ở phiên chính.
