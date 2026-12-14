# Spec 7.1 + 7.3: Báo hỏng kèm ảnh, xử lý phiếu, phiếu nặng chặn thuê, yêu cầu trả xe (backend)

Gộp story 7.1 + 7.2 và 7.3 + 7.4 (epics.md dòng ~2207, ~2264). Phủ FR-19, NFR-24, FR-26, FR-20 (`damage_resolved`, `return_requested`), FR-10 (`MAJOR_DAMAGE_OPEN`); UC31, UC33; AD-7, AD-9, AD-21, AD-24. Phần giao diện (NT-22 màn báo hỏng, NT-02 ghi chú thẻ xe, NT-12 hộp thoại trả xe, QT-09, QT-10) thuộc agent người thuê và agent quản trị.

## Intent

Người thuê báo hỏng một Xe với loại lỗi, mô tả và 1–3 ảnh. Nhân viên nhận việc, đặt loại lỗi, mức, trạng thái, ghi chú rồi đóng; mỗi lần sửa có người và thời điểm, người báo nhận đúng một thông báo khi xong. Phiếu nặng chưa xong đưa Xe vào bảo trì, chặn mở khóa và yêu cầu người đang đi trả xe; phiếu nhẹ để Xe vẫn thuê được kèm ghi chú trên thẻ xe.

## Tasks

- [x] Enum `DamageStatus` (`new`, `in_progress`, `resolved`).
- [x] Migration 0061 `damage_report` (D8), `damage_report_change` (lịch sử sửa). Bảng phiếu giữ `claimed_at` và `closed_at` cho báo cáo K10. CHECK: bộ mã, `closed_at` khớp `resolved`, `assignee_id` khớp `claimed_at`, tối đa 3 ảnh. Partial index phiếu nặng chưa xong, GIN trên `media_keys`.
- [x] `maintenance/damage.py`: `submit` (ảnh qua `integrations/media.save_upload`, lỗi giữa chừng thì xóa ảnh đã lưu), `search`, `get`, `history`, `update`, `due_at` (nặng 48 giờ, còn lại 7 ngày).
- [x] `maintenance.service.has_open_major` truy vấn thật; `open_minor_categories` cho ghi chú thẻ xe.
- [x] `fleet/periods.py`: `open_period`, `close_period` (khóa Xe, gọi `recompute_status`); 5.3 dùng lại.
- [x] `fleet.service.register_damage_notes`, `damage_notes`; `PublicVehicleOut.damage_notes` ở `/public/vehicles/{code}`, `/public/map`.
- [x] `trips.service.check_unlock`: Xe không thuê được và còn phiếu nặng thì `UNLOCK_REFUSED` lý do `MAJOR_DAMAGE_OPEN`.
- [x] Đăng ký chủ ảnh với `core/media_api.register_media_access`, nguồn `damage` với `support.cases` (mục "Khiếu nại và báo hỏng" của Người thuê).
- [x] API `POST /api/v1/me/damage-reports` (multipart, quyền `damage.report`, 201, không trả trường `ai_*`, ghi chú nội bộ, người xử lý); `GET /api/v1/staff/damage-reports` (lọc `status`, `severity` lặp được, `unclassified`, `vehicle_id`, phân trang), `GET …/{id}` (kèm lịch sử), `PATCH …/{id}` (quyền `damage.handle`).
- [x] SSE `maintenance.damage_report_created`, `maintenance.damage_report_changed` (schema `DamageReportEvent`, `staff=True`).
- [x] `web/openapi.json`, `web/src/api/schema.d.ts` sinh lại.

## Quyết định

- Mức để trống tới khi nhân viên đặt; cột `ai_category`, `ai_severity` để trống cho story 9.3 điền (AD-21).
- Gửi phiếu trong Chuyến đang mở của Xe đó thì tự gắn Chuyến; `trip_id` gửi kèm phải là Chuyến của chính người báo trên Xe đó (khác thì 404 `TRIP_NOT_FOUND`).
- Sửa phiếu phải nhận việc trước; chỉ người đã nhận sửa được (`DAMAGE_REPORT_TAKEN`). Trạng thái chỉ đi tới (`DAMAGE_STATUS_BACKWARD`); đóng phiếu cần đã đặt mức (`DAMAGE_SEVERITY_REQUIRED`); phiếu đã xong không sửa (`DAMAGE_REPORT_CLOSED`). Mỗi lần `PATCH` một dòng lịch sử với giá trị cũ và mới.
- Phiếu chuyển sang "nặng, chưa xong" (đặt mức hoặc nâng mức): mở kỳ bảo trì `note = "damage:<id>"` nếu Xe chưa bảo trì, gọi `rides.request_return(..., "major_damage")`. Hàm đó ghi `return_requested_at` một lần mỗi Chuyến nên nâng mức lần nữa không sinh thêm thông báo.
- Phiếu xong không tự đưa Xe ra bảo trì: nhân viên bấm "Ra bảo trì" (story 5.3), bị chặn khi còn phiếu nặng chưa xong.
- Ghi chú thẻ xe gồm phiếu nhẹ và phiếu chưa đặt mức chưa xong (người sau nên biết lỗi vừa được báo), không trùng, theo thứ tự gửi.
- Thứ tự khóa: phiếu → Xe → Chuyến, cùng chiều bản tin và ack.

## AC

- Người thuê gửi phiếu kèm ảnh: phiếu trạng thái mới, `ai_*` trống; ảnh lưu ở kho riêng; chủ phiếu và nhân viên xem được ảnh, người thuê khác 403.
- Thiếu ảnh, quá 3 ảnh, loại lỗi sai, ảnh hỏng, mã xe sai: bị từ chối, không để lại ảnh mồ côi hay phiếu.
- Danh sách bên quản trị hiện phiếu kèm ảnh, hạn theo mức; lọc theo trạng thái, mức, Xe.
- Nhận việc, đặt loại, mức, chuyển "đang xử lý", ghi chú, "đã xong": lịch sử ghi đủ người, thời điểm; người báo nhận đúng một `damage_resolved`.
- Phiếu nặng chưa xong: Xe vào bảo trì, biến khỏi bản đồ; `has_open_major` là `true`; `unlock-checks` trả `MAJOR_DAMAGE_OPEN`. Phiếu xong: `has_open_major` là `false`, Xe vẫn bảo trì.
- Phiếu nhẹ: Xe vẫn sẵn sàng, thẻ xe và bản đồ có `damage_notes`.
- Nâng mức nặng giữa Chuyến: `return_requested_at` ghi một lần, một thông báo `return_requested`; hạ rồi nâng lại không thêm; trả xe ở bãi thì Chuyến đóng, Cước tính tới lúc trả, Xe vẫn bảo trì.

## Verification

- `cd backend && uv run ruff format app tests migrations && uv run ruff check app tests migrations && uv run pytest -q`: 407 passed (`test_damage_reports.py` 6).
- Kiểm thử Chuyến đi qua lệnh mở khóa, ack và bản tin như cầu nối MQTT (`RecordingPublisher` thay broker); ảnh dùng `LocalMediaStore` trong thư mục tạm.
- Không chạy thử trên stack compose: stack đang chạy là của bản gốc, migration 0061 sẽ đổi CSDL dùng chung.

## Hoãn

- Hàng việc gộp của màn giám sát (story 5.7) lấy phiếu chưa xong và `due_at` từ `GET /staff/damage-reports`.
- Mục Báo hỏng trong chi tiết Xe và nút "Ra bảo trì": story 5.3.
- Phân loại AI (`ai_category`, `ai_severity`): story 9.3.
- Xóa ảnh theo hạn lưu (`media.retention`): job dùng `integrations.media.delete_media(key)`.
- Màn NT-22, NT-02, NT-12, QT-09, QT-10: agent người thuê và agent quản trị. Mã lỗi mới cần chữ tiếng Việt: `DAMAGE_PHOTO_REQUIRED`, `DAMAGE_TOO_MANY_PHOTOS`, `DAMAGE_REPORT_NOT_FOUND`, `DAMAGE_REPORT_CLOSED`, `DAMAGE_REPORT_TAKEN`, `DAMAGE_REPORT_NOT_CLAIMED`, `DAMAGE_STATUS_BACKWARD`, `DAMAGE_SEVERITY_REQUIRED`, `MEDIA_INVALID`, `MEDIA_TOO_LARGE`; lý do mở khóa `MAJOR_DAMAGE_OPEN`.
- Spine (AD-33) chưa liệt kê `DamageStatus`, bảng `damage_report_change`, cột `claimed_at`, `internal_note`: cần ghi bổ sung.

---

# Phần giao diện quản trị: màn Báo hỏng QT-09, QT-10

Theo `mockups/admin-desktop.html` màn 2.

## Intent

Nhân viên mở `/admin/bao-hong`, thấy phiếu chưa xong, quá hạn hoặc đã xong. Chọn một phiếu thì xem ảnh, mô tả, xe, người báo, hạn, rồi nhận việc, đặt loại lỗi và mức, chuyển trạng thái, ghi chú nội bộ, đóng phiếu. Lịch sử phiếu ghi ai làm gì lúc nào.

## Tasks

- [x] `routes/admin/damage/DamageReports.tsx`: toolbar "Chưa xong · N | Quá hạn · N | Đã xong"; bảng Phiếu, Xe, Loại · mức, Tuổi / hạn, Trạng thái; chi tiết: ảnh (chọn ảnh nhỏ, mở ảnh lớn), mô tả, xe, ở đâu, người báo, trạng thái xe, hạn, người xử lý; gợi ý AI khi có `ai_category`; loại lỗi, mức, bậc trạng thái chỉ đi tới, ghi chú nội bộ, nút chính; lịch sử.
- [x] `damageData.ts` (thuần, có test): bộ lọc URL, mã phiếu ngắn, quá hạn, tuổi phút/giờ/ngày, việc tiếp theo, thân PATCH chỉ trường đổi, đọc lịch sử.
- [x] `queries.ts`: phiếu chưa xong (tối đa 200, đếm quá hạn ở máy), phiếu đã xong phân trang 50, chi tiết, PATCH; SSE `maintenance.damage_report_created`/`_changed` qua `adminStream`.
- [x] `routes/admin/index.tsx`: một dòng route thay `Pending`. `adminStream.ts`: thêm hai tên sự kiện. Panel xe nghe thêm hai sự kiện này cho đúng xe.
- [x] `copy/damage.ts`: `DAMAGE_TEXT`.

## Quyết định

- Mã phiếu hiện "#BH-" và 4 ký tự cuối của id (id ngẫu nhiên, không có số thứ tự).
- Cột thứ ba là "Loại · mức" theo dữ liệu thật; gợi ý AI chỉ hiện ở chi tiết khi story 9.3 điền `ai_*`.
- "Xác nhận và nhận việc" gửi một PATCH: `claim`, loại và mức vừa chọn, chuyển "mới" sang "đang xử lý".
- Đã nhận thì nút là "Lưu thay đổi"; chọn "Đã xong" thì nút thành "Đóng phiếu". Chưa có mức thì báo tại ô, không gửi.
- Người khác giữ phiếu hoặc phiếu đã đóng: chi tiết chỉ đọc.
- Chưa chọn phiếu thì mở phiếu đầu danh sách; `?phieu=` mở thẳng phiếu (link "Mở phiếu" ở panel xe), kể cả phiếu không nằm trong bộ lọc.
- Dưới 1400px chi tiết một cột, phần xử lý ngay dưới ảnh, khối nút dính đáy thẻ; từ 1400px hai cột như mockup.
- Phiếu quá hạn lên đầu "Chưa xong" (hạn sớm nhất trước), chip "Quá hạn" có dấu cảnh báo.
- Chưa có mức thì chọn sẵn mức AI gợi ý (khi story 9.3 có dữ liệu).
- Bấm nút chính thì ghim `?phieu=` lên URL: đóng phiếu xong chi tiết ở lại, không nhảy sang phiếu kế.
- Bậc trạng thái dựng trên Radix ToggleGroup (phím mũi tên, vai radio), bậc đã qua bị tắt.

## AC

- Danh sách đúng bộ lọc; số trên nút lọc khớp; phiếu quá hạn có chữ đỏ "quá hạn …".
- Nhận việc, đặt mức nặng (kèm câu hậu quả), lưu ghi chú, đóng phiếu: chi tiết và lịch sử cập nhật; lỗi backend hiện bằng chữ tiếng Việt.
- Đóng phiếu chưa có mức: câu "Chọn mức độ trước khi đóng phiếu." tại ô Mức độ.
- Rỗng, lỗi tải, đang tải đều có trạng thái riêng.

## Verification

- `cd web && npx tsc -b && npx vitest run && npx biome check src && npm run lint:copy`.
- Chụp 1366x768 và 1440x900; dữ liệu phiếu và ảnh giả bằng `page.route` (CSDL xem thử chưa có phiếu, không ghi vào).

## Hoãn

- Số phiếu chưa nhận trên mục "Báo hỏng" của thanh bên: vỏ quản trị là tệp chung.
- Lọc theo mức, theo xe trên màn (API có sẵn `severity`, `vehicle_id`).

# Sửa lệch AD-21: loại Người thuê chọn

## Intent

AI phân loại ảnh (story 9.3) chép `ai_category` sang cột chính thức `category`, nên `/me/cases` hiện cho Người thuê loại AI đoán thay cho loại họ chọn. AD-21 cấm Người thuê thấy loại AI.

## Tasks

- [x] Migration 0074 (sau 0073): cột `damage_report.reported_category` NOT NULL, CHECK theo enum. Phiếu cũ lấy giá trị "from" của lần đổi `category` sớm nhất trong `damage_report_change` (cùng `at` thì dòng của hệ thống trước), không có thì `category`.
- [x] `submit` ghi `reported_category`; model có mặc định lấy `category` cho dữ liệu mẫu, kiểm thử dựng `DamageReport(...)` thẳng.
- [x] Người thuê thấy `reported_category` ở `/me/cases`, phản hồi `POST /me/damage-reports`, thông báo đóng phiếu.
- [x] Ghi chú trên thẻ xe (công khai): phiếu chưa ai nhận lấy `reported_category`, đã nhận lấy `category` (nhân viên đã xác nhận).
- [x] Spine: D8 thêm cột, AD-21 thêm một câu.

## Verification

- `test_nguoi_thue_van_thay_loai_minh_chon_sau_khi_ai_va_nhan_vien_doi_loai`: chọn phanh, AI ra lốp, nhân viên sửa thành khác; `/me/cases` vẫn ra phanh.
- `test_migration_0074.py`: điền từ lần đổi loại sớm nhất, bỏ dòng lịch sử không đổi loại, có CHECK, hạ được.

## Hoãn

- Đã làm 14/12/2026: API nhân viên (danh sách, chi tiết) trả thêm `reported_category`, màn Báo hỏng của web quản trị hiện dòng "Loại lỗi lúc gửi"; đã sinh lại `openapi.json`.
