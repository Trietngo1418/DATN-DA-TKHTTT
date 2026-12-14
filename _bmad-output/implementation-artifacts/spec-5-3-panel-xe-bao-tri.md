# Spec 5.3: Panel xe, Lệnh xe từ xa và chuyển Xe vào, ra bảo trì (backend)

Gộp story 5.3 + 5.4 (epics.md dòng ~1694). Phủ FR-24 (dữ liệu cho bước hỏi lại), FR-25, FR-23 (phần chi tiết Xe dùng lại panel); UC27–UC29; AD-7, AD-8. Lệnh khóa, mở, còi và hạn 30 giây đã có từ story 3.5 (`POST /staff/vehicles/{id}/commands`). Phần giao diện (panel QT-02, bước hỏi lại, nút bảo trì) thuộc agent quản trị.

## Intent

Nhân viên bấm một Xe thì panel có đủ trạng thái, Chuyến hiện tại, tốc độ, pin, bản tin gần nhất, lệnh đang chờ, Cảnh báo và Báo hỏng chưa xong. Nút bảo trì đưa Xe vào hoặc ra bảo trì; Xe có Chuyến thì không vào được, còn Báo hỏng nặng chưa xong thì không ra được, kèm lý do.

## Tasks

- [x] Enum `MaintenanceAction` (`enter`, `exit`), `MaintenanceBlock` (`VEHICLE_IN_TRIP`, `MAJOR_DAMAGE_OPEN`).
- [x] `maintenance/manual.py`: `enter_blockers`, `exit_blockers`, `apply` (khóa dòng Xe trước khi xét, rồi `fleet.periods.open_period` / `close_period`, cả hai gọi `recompute_status`).
- [x] `fleet.periods.lock_vehicle` công khai.
- [x] `maintenance.service.open_reports` (nặng trước, mới nhất trước); `due_at` chuyển từ `damage.py` sang `service.py`.
- [x] `maintenance/panel_api.py`: `GET /api/v1/staff/vehicles/{id}` (quyền `fleet.view`), `POST /api/v1/staff/vehicles/{id}/maintenance` (quyền `fleet.command`, body `{"action": "enter"|"exit", "note"?}`, trả panel mới).
- [x] `web/openapi.json`, `web/src/api/schema.d.ts` sinh lại.

## Quyết định

- Panel đặt ở `maintenance` vì gom dữ liệu fleet, trips, maintenance; fleet không import trips (AD-3), còn maintenance đã phụ thuộc cả hai.
- `lock_needs_confirm` = `fleet.status.is_moving` (mở khóa, tốc độ > 2 km/h, hoặc có Chuyến hay lệnh mở chuyến đang chờ). Giao diện mở bước hỏi lại khi cờ này bật; bấm "Hủy" thì không gọi API nên không có dòng `vehicle_command` (AD-8).
- Chuyến trong panel không có Cước (Nhân viên vận hành không có quyền `trips.fare`).
- Vào bảo trì bị chặn khi có Chuyến hoặc lệnh mở chuyến đang chờ (409 `MAINTENANCE_BLOCKED`, `details.reasons`). Báo hỏng nặng vẫn đưa Xe vào bảo trì giữa Chuyến, theo đường riêng của story 7.3.
- Ra bảo trì bị chặn khi còn Báo hỏng nặng chưa xong; Xe về trạng thái suy ra (sẵn sàng, pin yếu, mất kết nối…), không đặt tay.
- Bấm lại cùng thao tác (giao diện chưa làm mới) trả 200 với panel hiện tại, không thêm khoảng bảo trì.
- Panel đọc `trips.repo.open_trip_for_vehicle` (chỉ đọc) và `fleet.alerts_api.search`; Cảnh báo đọc trong giao dịch riêng sau phần còn lại.

## AC

- Panel Xe sẵn sàng: trạng thái, pin, tốc độ, khóa, vị trí, `last_seen_at`, Bãi xe; không có Chuyến, lệnh chờ, Cảnh báo, Báo hỏng; nút bảo trì là "vào", không bị chặn.
- Xe chạy khi không có Chuyến: `lock_needs_confirm` bật, Cảnh báo `moving_without_trip` hiện trong panel; lệnh khóa vừa gửi hiện ở `pending_command`.
- Vào bảo trì: Xe sang bảo trì, mất khỏi bản đồ người thuê, panel hiện người và ghi chú; bấm lại không thêm dòng. Ra bảo trì: Xe về pin yếu hoặc sẵn sàng theo bản tin, hiện lại trên bản đồ.
- Xe có lệnh mở chuyến đang chờ hoặc Chuyến đang chạy: vào bảo trì 409 `VEHICLE_IN_TRIP`; panel hiện Chuyến (tên Người thuê, không có Cước).
- Báo hỏng nặng chưa xong: panel hiện phiếu và lý do chặn; ra bảo trì 409 `MAJOR_DAMAGE_OPEN`; phiếu xong thì ra được.
- Người thuê gọi hai endpoint bị 403; Xe không tồn tại 404.

## Verification

- `cd backend && uv run ruff format app tests migrations && uv run ruff check app tests migrations && uv run pytest -q`: 411 passed (`test_vehicle_panel.py` 4).
- Bản tin, lệnh mở chuyến và ack đi qua handler của cầu nối MQTT với bytes như trên dây.
- Không chạy thử trên stack compose (stack đang chạy là của bản gốc).

## Hoãn

- Giao diện panel QT-02, bước hỏi lại, vòng chờ 30 giây, nút bảo trì: agent quản trị. Mã lỗi mới cần chữ tiếng Việt: `MAINTENANCE_BLOCKED` với lý do `VEHICLE_IN_TRIP`, `MAJOR_DAMAGE_OPEN`.
- Story 5.8 (chi tiết Xe) dùng lại `GET /staff/vehicles/{id}`, thêm lịch sử Chuyến phân trang.
- Đặt giữ còn hạn khi Xe vào bảo trì: giữ nguyên tới khi hết hạn (Người thuê mở khóa bị từ chối); muốn hủy kèm thông báo thì cần loại thông báo mới.

---

# Phần giao diện: panel xe QT-02

Theo `mockups/admin-desktop.html` màn 1 và EXPERIENCE.md (panel nổi, bước hỏi lại tại chỗ).

## Intent

Bấm chấm xe trên bản đồ đội xe thì panel nổi bên phải hiện đủ thông tin xe, nút khóa hoặc mở, bật còi, vào hoặc ra bảo trì. Khóa xe đang chạy phải qua câu hỏi "Khóa N-08 khi xe đang chạy 11 km/h?". Lệnh chờ xe xác nhận tối đa 30 giây rồi báo kết quả. Panel chỉ nhận `vehicleId` và `onClose`, nên cảnh 3D dùng lại được.

## Tasks

- [x] `web/src/routes/admin/fleet/VehiclePanel.tsx`: panel, khung chờ khi tải, lỗi và 404, dòng Chuyến, Tốc độ · pin, Bản tin gần nhất (giây, trạng thái khóa), Bãi, Bảo trì; nút lệnh (chỉ khi có quyền `fleet.command`); bước hỏi lại; dòng trạng thái lệnh (`aria-live`); lý do chặn bảo trì; Cảnh báo và Báo hỏng chưa xong, link "Mở phiếu" khi có quyền `damage.handle`.
- [x] `panelData.ts` (thuần, có test): chọn khóa hay mở, khi nào hỏi lại, pha của lệnh (chờ, xong, hết hạn, xe từ chối), lý do chặn từ lỗi 409, tốc độ dấu phẩy.
- [x] `panelQueries.ts`: tải panel mỗi 5 giây, gửi lệnh, theo dõi lệnh mỗi giây khi còn chờ, vào và ra bảo trì; SSE qua `adminStream` (`fleet.command_succeeded`, `fleet.command_failed`, `fleet.vehicle_status_changed`).
- [x] `adminStream.ts`: thêm hai tên sự kiện lệnh vào `ADMIN_EVENTS`.
- [x] `FleetMap.tsx`: chỉ đổi chỗ gọi `VehicleSummary` sang `VehiclePanel` (bỏ hàm cũ và import thừa); khung panel chừa chỗ cho nút phóng to, thu nhỏ.
- [x] `copy/vehiclePanel.ts`, `copy/damage.ts`; `copy/errors.ts` thêm `VEHICLE_NOT_FOUND`, `COMMAND_PENDING`, `MAINTENANCE_BLOCKED`, `RENTER_NOT_FOUND`, `DAMAGE_*`, `MEDIA_*`.

## Quyết định

- Bước hỏi lại mở khi backend báo `lock_needs_confirm`; câu hỏi có tốc độ khi xe chạy trên 2 km/h, còn không thì hỏi "khi xe đang mở khóa". Hủy không gọi API.
- Lệnh hết 30 giây không có `acked_at` là "chưa xác nhận", có `acked_at` là "xe báo không làm được"; cả hai bảo ra tận nơi kiểm tra.
- Lệnh đang chờ do người khác gửi (`pending_command`) cũng hiện vòng chờ.
- Nút bảo trì tắt khi `blocked_reasons` có lý do, câu lý do hiện ngay dưới hàng nút (`aria-describedby`). Lỗi 409 làm panel tải lại nên lý do lấy từ máy chủ; 409 không kèm lý do thì báo câu chung.
- Nút tắt bằng `aria-disabled` (vẫn nhận tiêu điểm, đọc được lý do); đóng bước hỏi lại thì tiêu điểm về nút Khóa xe.
- Còi đang chờ không chặn nút khóa (backend chỉ chặn chồng lệnh khóa với mở). Gửi lệnh gặp 409 `COMMAND_PENDING` thì theo dõi luôn lệnh đang chờ.
- Câu hỏi lại giữ đúng chữ đã duyệt ở EXPERIENCE.md; xe đạp thường thay "Động cơ ngắt ngay." bằng "Bánh xe khóa lại ngay.", hàng "Tốc độ · pin" thành "Tốc độ".
- Esc trong bước hỏi lại chỉ hủy câu hỏi: `lib/useEscapeWithin` đánh dấu lớp, chỉ lớp trong cùng chứa tiêu điểm phản ứng (sửa chung cho mọi `InlineConfirm` trong `FloatingPanel`).
- Đổi xe thì panel dựng lại từ đầu (`key`), không mang bước hỏi lại sang xe khác.

## AC

- Xe đang chạy 11 km/h không có chuyến: dòng Chuyến đỏ, bấm "Khóa xe" hiện câu hỏi lại, "Khóa N-08" gửi lệnh, "Hủy" đóng câu hỏi.
- Gửi lệnh: vòng chờ "Đang khóa N-08 · Chờ xe xác nhận, tối đa 30 giây"; xong thì "Đã khóa N-08."; hết hạn thì hộp đỏ.
- Xe có chuyến: "Vào bảo trì" tắt, câu "Xe đang có chuyến nên chưa vào bảo trì được…". Xe bảo trì do báo hỏng nặng: dòng Bảo trì "từ 17:20 · tên · Do báo hỏng nặng", "Ra bảo trì" tắt kèm lý do.
- Nhân viên không có `fleet.command` không thấy hàng nút.

## Verification

- `cd web && npx tsc -b && npx vitest run && npx biome check src && npm run lint:copy`.
- Chụp 1366x768 và 1440x900 trên API xem thử (127.0.0.1:8001) với vite riêng; các trạng thái xe chạy, có chuyến, bảo trì, chờ lệnh, hết hạn, xe đạp, lỗi, đang tải dựng bằng `page.route` (không gửi lệnh thật).

## Hoãn

- Panel trong cảnh 3D: phiên chính gắn `VehiclePanel` vào cảnh.
- Thông báo thành công khi vào hoặc ra bảo trì: hiện chỉ đổi chip trạng thái và nhãn nút.
- Vị trí panel: giữ góc trên phải như thẻ cũ; mockup đặt góc dưới phải vì góc trên là hàng việc, chỗ này để người làm hàng việc xếp lại.
- Cảnh 3D: panel cần QueryClient, quyền (`usePerms`) và Router, nên đặt làm lớp DOM đè ngoài `Canvas`.
- `FLEET_TEXT.panel` trong `copy/admin.ts` không còn chỗ dùng; chưa xóa vì tệp chung.
