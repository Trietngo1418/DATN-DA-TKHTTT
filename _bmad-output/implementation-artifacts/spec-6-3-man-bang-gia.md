# Spec 6-3: Màn Bảng giá có ngày hiệu lực (QT-21)

Story 6.3 trong `epics.md`, phần màn quản trị. Backend `/api/v1/staff/tariffs` đã có từ trước (`catalog/tariffs.py`, `tests/test_tariffs_admin.py`), story này không đổi backend. Phủ FR-35, NFR-09, NFR-10; UC39; AD-13.

## Intent

Quản trị viên mở `/admin/danh-muc/bang-gia` thấy mọi dòng giá theo loại Người thuê và Loại xe, kèm trạng thái "Đang áp dụng", "Đã thay", "Chờ tới ngày". Thêm dòng mới có ngày hiệu lực ở tương lai; sửa, xóa được dòng chưa tới ngày. Dòng đã tới ngày không có nút sửa, xóa. Sai ô nào báo ngay dưới ô đó. Nhân viên vận hành chỉ xem.

## Tasks

- [x] Tab "Bãi xe | Vùng | Bảng giá" cạnh tiêu đề (`catalog/CatalogTabs.tsx`, `PillTabs` trong `routes/admin/ui.tsx`).
- [x] Bảng chia hai nhóm Sinh viên, Giảng viên nhân viên; trong nhóm xếp Scooter điện, Xe đạp điện, Xe đạp, mới nhất trước (`groupTariffs`). Trạng thái từ cờ `locked` của API (`tariffStates`).
- [x] Dòng `locked` chỉ có biểu tượng khóa (nhãn "Đã hiệu lực, không sửa được"); dòng chưa hiệu lực có "Sửa", "Xóa". Xóa hỏi lại tại chỗ bằng `InlineConfirm` ngay dưới dòng.
- [x] Form bên phải (chỉ khi có quyền `tariff.manage`): thêm dòng, hoặc sửa dòng đang chọn (loại Người thuê, Loại xe khóa lại vì `PATCH` không đổi được). Ô tiền nhận "2.500" hay "2500".
- [x] Kiểm ở máy trước khi gửi (`checkDraft`): giá âm, ô trống, ngày ở quá khứ. Lỗi backend: 422 `details.fields[].loc` → ô tương ứng (`fieldErrorTypes` trong `routes/admin/forms.ts`), 409 `TARIFF_DUPLICATE` → ô ngày hiệu lực, 409 `TARIFF_IMMUTABLE` → lời báo cấp form.
- [x] Lưu xong thì báo "Đã thêm dòng giá." (vùng `aria-live`), form trống lại, bảng tải lại.

## AC và cách kiểm

| AC | Kiểm |
| --- | --- |
| Thêm dòng Sinh viên × Scooter điện có ngày ở tương lai thì `POST` thêm dòng mới; ngày quá khứ, giá âm bị từ chối tại ô sai | `tariffData.test.ts` (kiểm ở máy, ánh xạ 422 theo `loc`); `tests/test_tariffs_admin.py` (backend); chụp màn: nhập −5 và ngày 01/01/2026 thì hai ô đỏ có lời báo, không gửi |
| Dòng đã hiệu lực không sửa, xóa được; dòng chưa hiệu lực sửa, xóa được | Bảng không có nút với dòng `locked`; chụp màn sửa giá km rồi xóa dòng chờ tới ngày |
| Trùng mốc hiệu lực báo tại ô ngày | Thêm hai lần cùng mốc, lần hai báo "Đã có dòng giá cùng loại bắt đầu đúng lúc này." dưới ô |
| Nhân viên vận hành chỉ xem (API trả 403 khi ghi) | Không có form, không có nút; `test_api_quan_tri_vien_them_sua_xoa_van_hanh_chi_xem` |
| Đổi giá ghi nhật ký kèm giá trị cũ và mới | Backend sẵn có; xem ở màn Nhật ký (story 6-5) |
| Không cuộn ngang ở 1366 | Ảnh 1440×900 và 1366×768, `scrollWidth` = bề ngang cửa sổ |

Kiểm nhanh: đăng nhập Quản trị viên, mở `/admin/danh-muc/bang-gia`, thêm dòng ngày 05/01/2027, thấy dòng "Chờ tới ngày" có Sửa, Xóa.

## Hoãn

- Gợi ý giá đang áp dụng khi chọn cặp loại trong form (điền sẵn) và nút "Mở bảng giá" từ tab Nhóm hành vi của báo cáo (story 7.x).
- Ô `datetime-local` hiện theo ngôn ngữ của trình duyệt (Chrome tiếng Anh hiện mm/dd/yyyy).
- Review thẩm mỹ gộp ở phiên chính.
