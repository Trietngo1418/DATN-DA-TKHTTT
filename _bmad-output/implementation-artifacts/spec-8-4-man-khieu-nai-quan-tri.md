# Spec 8.4 (phần quản trị): màn Khiếu nại cước QT-17, QT-18

## Intent

Quản trị viên mở "Tiền và khiếu nại", thấy khiếu nại chờ xử lý, mở một khiếu nại để đọc nội dung, Cước tách khoản và lộ trình Chuyến trên bản đồ, rồi chấp nhận (hoàn một phần hoặc toàn bộ) hoặc từ chối. Nút chính ghi số tiền ("Chấp nhận, hoàn 1.600đ"), không có bước hỏi lại. Backend đã có sẵn (`wallet/complaints.py`, nền d6100b3), story này chỉ dựng màn.

## Tasks

- [x] Route `/admin/tien` (gate `complaint.decide` + `wallet.manage`, Nhân viên vận hành không thấy mục và bị đưa về bản đồ).
- [x] Thanh công cụ: tiêu đề "Khiếu nại cước", ba tab trạng thái (tab chờ có số đếm), lọc loại. Bộ lọc và khiếu nại đang mở nằm trên URL (`status`, `category`, `id`).
- [x] Danh sách bên trái: tên (phần trước @ của email), mã ngắn, xe, ngày gửi, loại, thời gian chờ (tab chờ) hoặc ngày xử lý.
- [x] Cột phải: bản đồ lộ trình (`TrackMap`, vẽ thêm qua `onReady`, không đổi `MapView`), Cước đã trừ kèm dòng tách khoản (`formatFareBreakdown` chung), số mong hoàn, đã hoàn cho Chuyến.
- [x] Khối quyết định: nội dung khiếu nại, tóm tắt AI (chưa có thì "AI chưa phân loại"), ô đổi loại (PATCH, ghi nhật ký), Chấp nhận / Từ chối, ô số tiền điền sẵn min(mong hoàn, còn hoàn được), ghi chú nội bộ, nút ghi số tiền.
- [x] Lỗi tại ô: số tiền trống, bằng 0, vượt phần còn hoàn được (kiểm ở client và đọc `error.details.fields[].loc` của 422 `REFUND_EXCEEDS_FARE`, `REFUND_AMOUNT_INVALID`). 409 `COMPLAINT_DECIDED` báo cấp form và tải lại khiếu nại.
- [x] Xử lý xong thì khiếu nại vẫn mở ở cột phải với khối "Kết quả" (rời danh sách chờ).

## Acceptance Criteria

| AC (epics.md, phần 8.5) | Kiểm |
| --- | --- |
| Màn Khiếu nại chờ xử lý chỉ Quản trị viên; mở thấy nội dung, Cước tách khoản, lộ trình trên bản đồ; nút chính ghi số tiền, không hỏi lại | Ảnh 1440×900, 1366×768 (admin); operator mở `/admin/tien` về `/admin`; `nav.test.ts` |
| Chấp nhận hoàn 1.600đ: Ví cộng đúng, khiếu nại "đã chấp nhận", thông báo `complaint_result` | Chạy thật trên CSDL thử: bấm "Chấp nhận, hoàn 1.600đ", tab "Đã chấp nhận" hiện kết quả, "Đã hoàn cho chuyến" 1.600đ; phần Ví và thông báo do test backend của 8.4 phủ |
| Tổng hoàn vượt Cước trả 422 | Lỗi hiện tại ô số tiền: `complaintData.test.ts` (`amountProblem`, `amountProblemOf`), ảnh nhập 999.999đ |
| Từ chối: số dư giữ nguyên, vẫn có thông báo; quyết định ghi nhật ký | Chạy thật: chọn "Từ chối", lưu, khối Kết quả "Đã từ chối, không hoàn tiền" kèm ghi chú nội bộ |

## Verification

- `npx tsc -b`, `npx vitest run` (`complaintData.test.ts` 7 ca), `npx biome check src`, `npm run lint:copy` (0 lỗi).
- Chụp: `/admin/tien` (admin, operator), nhập vượt mức, chấp nhận, từ chối, tab đã chấp nhận.

## Hoãn

- Số đếm khiếu nại chờ trên mục thanh bên (mockup có huy hiệu "3"): cần truy vấn ở vỏ cho Quản trị viên, làm cùng huy hiệu Cảnh báo (story 5.5).
- Tên thật và loại Người thuê ("Minh · giảng viên") trong danh sách: `StaffComplaintOut` chỉ có email; cần backend thêm `renter_name`, `renter_kind` (mô-đun wallet).
- "Nếu tính theo tuyến" và đường tuyến gợi ý trên bản đồ (mockup): API chi tiết chưa trả `suggested_route_m` và hình tuyến gợi ý.
- Huy hiệu "Quá hạn": chưa có ngưỡng thời gian xử lý khiếu nại trong cấu hình.
- QT-16 Giao dịch và QT-15 Điều chỉnh số dư (story 8.1): đặt trong Hồ sơ người thuê (story 5.11), theo AC 8.1.
- Review thẩm mỹ gộp ở phiên chính.
