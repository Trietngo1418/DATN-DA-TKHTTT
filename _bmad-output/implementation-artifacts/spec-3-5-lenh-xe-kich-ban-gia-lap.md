# Spec 3.5: Lệnh xe có hạn 30 giây và kịch bản Trình giả lập điều khiển qua backend

Gộp story 3.5 + 3.6 (epics.md dòng ~996). Phủ FR-40; AD-8, AD-3 (`fleet.reconcile()`); UC28; công cụ demo PRD §4.12; AD-30; phục vụ kiểm chứng FR-27, FR-44, FR-52.

## Intent

Mỗi Lệnh xe (khóa, mở, còi) có kết quả chắc chắn trong tối đa 30 giây, hạn do server giữ ở một chỗ. Quản trị viên điều khiển Trình giả lập bằng bảy kịch bản qua backend, Xe ảo đổi hành vi và backend chỉ thấy qua bản tin MQTT thường.

## Tasks

- [x] Migration 0016: `vehicle_command` (D13) với CHECK cho `kind`, `purpose`, `status`, partial unique index "mỗi Xe tối đa một lệnh khóa/mở đang chờ", index lệnh chờ theo hạn. Enum `CommandKind`, `CommandPurpose`, `CommandStatus`.
- [x] `fleet/commands.py`: `send_command` (ghi dòng trong savepoint, 409 `COMMAND_PENDING`, publish `cmd` QoS 1 sau commit), `ingest_ack` (`UPDATE … WHERE status='pending' RETURNING`, ack trùng bỏ, ack muộn ghi `late_ack_at` và khóa bù), `expire_overdue`, `reconcile`, callback theo `purpose` cho `trips` (AD-3).
- [x] `fleet/status.py`: lệnh mở chuyến đang chờ là "đang chạy".
- [x] `fleet/mqtt.py`: nghe `v1/dev/+/ack` (QoS 1); `reconcile` một lần khi nối broker lần đầu. Job `commands.expire` mỗi giây.
- [x] `fleet/events.py`: hook sau commit bỏ qua savepoint (`after_commit`/`after_rollback` của SQLAlchemy chạy cả khi nhả hay lùi savepoint).
- [x] API: `POST /api/v1/staff/vehicles/{id}/commands` (202), `GET /api/v1/staff/commands/{id}`; `POST /api/v1/staff/sim/scenarios` (202), `GET /api/v1/staff/sim/status`. Chưa gắn quyền (TODO gộp 2.1).
- [x] `simcontrol`: kiểm Xe ảo, publish `sim/control/<kịch bản>`; nghe `sim/status`.
- [x] Trình giả lập: bảy kịch bản và `reset`; bỏ tin trùng `id`; `disconnect` ngắt client rồi tự nối lại; báo `active` lên `sim/status`.
- [x] `compose.yaml`: `sim` chờ `api` sẵn sàng (EMQX hỏi api để xác thực Xe ảo).
- [x] `web/openapi.json`, `web/src/api/schema.d.ts` sinh lại; `docs/api/device-contract.md` thêm phần xử lý lệnh và kịch bản.

## AC

- Dòng lệnh ghi trước rồi mới publish `cmd` QoS 1 có `cmd_id`, `expires_at`; lệnh khóa/mở thứ hai khi đang chờ trả 409; còi không giới hạn.
- Ack cùng `cmd_id` chuyển thành công bằng `UPDATE … WHERE status='pending' RETURNING`, phát `fleet.command_succeeded`; ack trùng bị bỏ.
- Xe tắt: sau 30 giây job `commands.expire` cho thất bại, phát `fleet.command_failed`; ack muộn chỉ ghi `late_ack_at`, ack mở muộn thì gửi ngay lệnh khóa bù; api khởi động lại thì `reconcile` đóng lệnh quá hạn và khóa bù Xe `unlocked` không có Chuyến; kiểm thử dùng đồng hồ giả.
- `GET /api/v1/staff/commands/<id>` trả đúng chờ, thành công, thất bại.
- `POST /api/v1/staff/sim/scenarios` publish `sim/control/<lệnh>`; chỉ tài khoản `backend` publish được chủ đề này (ACL EMQX, kiểm ở story 3.2).
- Bảy kịch bản đổi hành vi Xe ảo, chỉ qua bản tin MQTT (Trình giả lập không có thư viện CSDL, kiểm bằng test); phanh gấp, tăng tốc gấp, đổ xe vào `events` của bản tin kế tiếp và gửi ngay.

## Verification

- `cd backend && uv run ruff format app tests && uv run ruff check app tests && uv run pytest -q`: 182 passed (`test_fleet_commands.py` 9, `test_simcontrol.py` 5).
- `cd simulator && uv run ruff check sim tests && uv run pytest -q`: 26 passed (`test_scenarios.py` 6).
- Chạy thật (EMQX theo `infra/emqx`, api ở máy, Trình giả lập 50 Xe): lệnh mở N-02 qua API thành công sau 17 ms, Xe chạy 13 km/h, bản tin 10 giây một lần; lệnh còi cho Xe đang `disconnect` thất bại sau 31,1 giây (FR-40); sáu kịch bản qua API: bản tin có `hard_brake`, `hard_accel`, `fall` (nghiêng 85°), pin 11% làm Xe thành pin yếu, Xe khóa mà chạy 6,3 km/h; `sim/status` báo 49/50 Xe nối và `active` đúng; khởi động lại api khi N-02 đang mở: `reconcile` gửi lệnh khóa bù, Xe xác nhận, `lock_state` về `locked`.

## Hoãn

- Kiểm vai trò (Nhân viên vận hành, Quản trị viên; token Nhân viên vận hành gọi kịch bản trả 403) và `requested_by` từ token: chờ gộp story 2.1, TODO ghi ở `fleet/router.py`, `simcontrol/router.py`, `main.py`.
- Đẩy `fleet.command_*` qua SSE: chờ gộp story 1.5 (`fleet/events.py` là điểm phát duy nhất; bus mới cũng phải bỏ qua savepoint).
- Callback `trips.on_unlock_confirmed`/`on_lock_confirmed`: đăng ký bằng `commands.register_callback` ở story 4.x.
- Lệnh gửi lúc Xe đang nối lại (phiên sạch) bị mất ở broker và thất bại sau 30 giây, đúng FR-40; không giữ phiên cho thiết bị.
- `requested_by` chưa có FK tới bảng tài khoản (chưa có bảng ở nhánh này).
