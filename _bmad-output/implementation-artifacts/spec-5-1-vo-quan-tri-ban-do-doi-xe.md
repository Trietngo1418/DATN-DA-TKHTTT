# Spec 5-1: Vỏ web quản trị theo vai trò và bản đồ đội xe 2D

Story 5.1 trong `epics.md` (gộp 5.1 + 5.2). Phủ NFR-09 (ẩn menu theo ma trận quyền), NFR-11 (khổ 1366), FR-22, NFR-07; màn QT-01.

## Intent

Nhân viên vận hành và Quản trị viên vào `/admin` thấy thanh bên chỉ có mục mình được dùng và màn đầu là bản đồ đội xe 2D: mọi Xe theo màu và dấu hình của 6 trạng thái, hình chấm theo Loại xe, ghim bãi đỗ trên sức chứa, chú thích góc dưới trái; lọc Cơ sở và Loại xe trên thanh công cụ.

## Tasks

- [x] Backend `GET /api/v1/staff/fleet` (quyền `fleet.view`): mọi Xe mọi trạng thái (id, mã, Loại xe, trạng thái, pin, Cơ sở, bãi, vị trí, bản tin gần nhất) và Bãi xe kèm số đang đỗ (trừ xe đang chạy). Tệp riêng `fleet/staff_api.py` để gộp dễ với story 3.2/3.5 cùng sửa fleet; `catalog.service.campus_codes()` cho mã Cơ sở.
- [x] Vỏ `/admin/*` (`web/src/routes/admin`): route con bằng `<Routes>` lồng nên `router.tsx` không đổi. Quyền từ `GET /me/permissions`; 401 ở bất kỳ truy vấn nào thì sang `/app/dang-nhap?next=<đường dẫn>`; Người thuê thì về `/app`; mục thiếu quyền ẩn hẳn, mở thẳng URL thì về `/admin`.
- [x] Thanh bên (`AdminRail`) ba nhóm theo mockup: Giám sát, Vận hành, Quản trị viên. Ô người dùng có "Đổi mật khẩu" và "Đăng xuất" (thêm prop tùy chọn `userActions` cho `AdminRail`).
- [x] Thanh công cụ `AdminToolbar`: công tắc 2D/3D, chọn Cơ sở, lọc Loại xe kèm số xe, giờ làm mới, chuông.
- [x] Bản đồ đội xe dùng `MapView` chế độ `admin`; thêm prop tùy chọn `fitCampus` (đổi Cơ sở thì bay tới Cơ sở đó; chỗ gọi cũ không đổi hành vi). Hỏi lại mỗi 5 giây. Bấm chấm mở thẻ tóm tắt xe.
- [x] Mục chưa dựng (cảnh báo, xe, báo hỏng…) có màn chờ chung `Pending` để thanh bên đủ cấu trúc.

## AC và cách kiểm

| AC | Kiểm |
| --- | --- |
| Operator mở `/admin` không thấy nhóm Quản trị viên (Tiền và khiếu nại; Bãi xe, vùng, giá; Tài khoản, nhật ký; Cấu hình; Trình giả lập); admin thấy đủ; Người thuê về `/app` | `web/src/routes/admin/nav.test.ts`; chụp màn bằng cookie `ueh_session` của từng vai trò |
| Thanh công cụ có 2D/3D, chọn Cơ sở, lọc Loại xe, giờ làm mới, chuông; ô người dùng có đổi mật khẩu, đăng xuất; không cuộn ngang ở 1366 | Ảnh 1440×900 và 1366×768, `scrollWidth` = bề ngang cửa sổ |
| Mọi Xe hiện với màu, dấu hình 6 trạng thái, hình chấm theo Loại xe; ghim bãi đỗ/sức chứa; chú thích góc dưới trái | `tests/test_staff_fleet.py` (50 xe mọi trạng thái, bãi 7/16 khi một xe đang chạy); `fleetData.test.ts` |
| Đổi trạng thái hoặc vị trí xe thì chấm đổi trong ≤ 10 giây | Hỏi lại mỗi 5 giây; test ghi độ trễ lần hỏi kế tiếp (`test_doi_trang_thai_va_vi_tri_hien_ngay_o_lan_hoi_ke_tiep`) |
| Chọn "Scooter điện" và Cơ sở N thì chỉ còn scooter điện của Cơ sở N | `fleetData.test.ts` |

## Đợt 3 (nối đăng nhập)

- [x] Ô người dùng đọc phiên chung `sessionQuery` (`@/api/account`, `GET /me/profile` có kiểu), bỏ fetch thường và khóa cache trùng.
- [x] "Đăng xuất" dùng `useLogout` chung (`POST /auth/logout`, xóa cache) rồi về `/app/dang-nhap`; nút khóa khi đang gửi.
- [x] 401: loader `requireStaff` của router chặn trước khi tải gói; trong phiên, truy vấn nào gặp 401 thì `useSignInOn401` chuyển `/app/dang-nhap?next=<màn đang mở>`.

## SSE đội xe (sau khi gộp 5323f6b)

- [x] `core/sse_events.py` đã có `fleet.telemetry_received`, `fleet.vehicle_status_changed`. `useFleetStream` (routes/admin/queries.ts) mở `openStream("/api/v1/stream")` bằng cookie phiên, vá thẳng cache ảnh chụp (`applyTelemetry`, `applyStatus` trong fleetData.ts, có test); đổi trạng thái thì tải lại ảnh chụp sau 2 giây (số đỗ ở bãi).
- [x] Luồng mở: hỏi lại thưa 30 giây, thanh công cụ ghi "Trực tiếp · giờ"; luồng rớt: về hỏi lại 5 giây, ghi "Làm mới 5 giây · giờ".
- [x] Chạy thật: giữ một xe bằng API Người thuê, chú thích trạng thái trên bản đồ đổi sau khoảng 10 ms (không chờ lần hỏi lại).

## Hoãn

- (Đã nối sau khi gộp 5323f6b, xem mục SSE bên trên.)
- **Cảnh 3D**: công tắc có, chọn "Cảnh 3D" hiện câu chờ và nút về 2D (cảnh giám sát thuộc epic 13).
- **Chuông** chưa có số (Cảnh báo ở story 5.5); dải KPI, hàng việc (5.7), panel lệnh xe (5.3) chưa có.
- Review thẩm mỹ gộp ở phiên chính.
