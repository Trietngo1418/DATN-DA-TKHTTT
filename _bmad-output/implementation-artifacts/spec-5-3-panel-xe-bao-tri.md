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
