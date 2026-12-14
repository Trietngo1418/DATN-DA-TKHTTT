# Spec 6-5: Màn Nhật ký thao tác (QT-28) và Cấu hình hệ thống (QT-29)

Story 6.5 trong `epics.md` (gộp 6.5 + 6.6), phần màn quản trị. Backend `GET /staff/audit-logs` và `GET/PUT /staff/settings` đã có từ trước (`tests/test_audit_settings_admin.py`). Story này thêm hai chỗ nhỏ ở `app/core/audit_api.py` cho bộ lọc: tham số `entity` và `GET /staff/audit-facets`. Phủ FR-38, FR-55, NFR-10, NFR-11; UC44, UC49; AD-17, AD-18.

## Intent

Quản trị viên mở Nhật ký thao tác, lọc theo người, đối tượng, khoảng ngày và thấy ai làm gì, lúc nào, giá trị cũ, giá trị mới. Màn chỉ để xem, 50 dòng một trang. Ở màn Cấu hình, Quản trị viên sửa 12 giá trị trong 6 nhóm; sai ô nào báo ô đó, không lưu gì.

## Tasks

- [x] Backend: `GET /staff/audit-logs?entity=` lọc theo loại đối tượng (thêm tham số, không đổi hành vi cũ). `GET /staff/audit-facets` (quyền `audit.view`) trả danh sách người đã có thao tác (id, email, xếp theo email) và các loại đối tượng đã ghi, để làm ô chọn. Test `tests/test_audit_facets.py`.
- [x] `/admin/tai-khoan/nhat-ky`: tab "Tài khoản nhân viên | Nhật ký thao tác". Bộ lọc Người, Đối tượng, Từ ngày, Đến ngày nằm trên URL (`?actor=&entity=&from=&to=&page=`). Ngày cuối tính trọn ngày; ngày cuối trước ngày đầu thì báo ở ô "Đến ngày" và không gửi.
- [x] Bảng: Lúc, Người (email; dòng hệ thống ghi "Hệ thống"), Thao tác, Đối tượng, Giá trị cũ, Giá trị mới. Sửa thì chỉ hiện trường đã đổi; thêm, xóa thì hiện đủ trường. Mục cấu hình hiện tên mục. Không có nút sửa, xóa. Phân trang "Trang trước", "Trang sau".
- [x] `/admin/cau-hinh`: 6 thẻ nhóm (Mã OTP, Đặt giữ xe, Khóa đăng nhập, Mất kết nối, Điểm lái, Tốc độ giới hạn). Mỗi ô có đơn vị, miền và mặc định. Thanh dưới đếm số thay đổi chưa lưu, có "Bỏ thay đổi" và "Lưu cấu hình". Chỉ gửi mục đã đổi.
- [x] Kiểm ở máy (số nguyên, trong miền) rồi mới gửi; lỗi 422 `details.fields[].loc = ["body","values",<khóa>]` → đúng ô.
- [x] Route chặn theo quyền: nhật ký cần `audit.view`, cấu hình cần `settings.manage`; Nhân viên vận hành mở URL thì về `/admin`.

## AC và cách kiểm

| AC | Kiểm |
| --- | --- |
| Lọc theo người, khoảng thời gian; dòng có ai, gì, cũ, mới, lúc nào; trên 50 dòng thì có trang | `auditData.test.ts`; `test_bo_loc_nguoi_va_doi_tuong_loc_dung_dong`; chụp màn 58 dòng "Trang 1/2"; lọc "Cấu hình" còn 31 dòng |
| Không có nút sửa, xóa; `PUT`/`DELETE` trả 405; Nhân viên vận hành `GET` trả 403 | Màn không có nút; `test_nhat_ky_loc_theo_nguoi_va_thoi_gian_phan_trang_khong_sua_xoa` (sẵn có); facets cũng 403 với Nhân viên vận hành |
| Cấu hình đủ 6 nhóm, giá trị hiện hành và miền | Chụp màn 1440, 1366; `test_cau_hinh_du_6_nhom_sua_ghi_nhat_ky_sai_o_khong_luu` (sẵn có) |
| Đổi giữ xe 10 → 2 phút, lưu được, ghi nhật ký | Chụp màn: lưu xong báo "Đã lưu cấu hình.", nhật ký có dòng "Đổi cấu hình · Thời gian giữ xe 10 → 2" |
| Trọng số âm hay ngoài miền không lưu, báo tại ô | `settingsData.test.ts`; chụp màn 45 phút và −1 điểm báo dưới ô |
| Không cuộn ngang ở 1366 | `scrollWidth` = 1366 |

Kiểm nhanh: Quản trị viên mở `/admin/cau-hinh`, đổi "Thời gian giữ xe" sang 2, lưu; mở `/admin/tai-khoan/nhat-ky?entity=system_setting` thấy dòng vừa đổi ở đầu.

## Hoãn

- Đơn vị trong cột giá trị của nhật ký (nhật ký chỉ lưu số).
- Lọc theo tên thao tác (API chưa có `action`); hiện lọc theo đối tượng đủ cho bước "lọc thao tác đổi giá" trong Flow 5.
- Kiểm chứng "lượt giữ mới tự hủy sau 2 phút" và trọng số Điểm lái thuộc story giữ xe và 10.5.
- Tab "Tài khoản nhân viên" vẫn là màn chờ (story 6.4 của agent khác).
- Review thẩm mỹ gộp ở phiên chính.
