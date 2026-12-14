# Spec 5.8: Danh sách Xe, chi tiết Xe và thêm, sửa, xóa Xe với QR và Mã thiết bị tự sinh

## Intent

Nhân viên lọc nhanh các Xe cần sạc hay cần kiểm tra và mở chi tiết một Xe: thông tin, bản tin gần nhất, lệnh khóa, mở, bật còi, nhãn QR, lịch sử Chuyến. Danh sách cũng là danh mục Xe: Quản trị viên thêm Xe mới và nhận ngay nhãn QR in được cùng Mã thiết bị, sửa hoặc xóa Xe; Nhân viên vận hành chỉ xem.

## Tasks

- [x] Backend `fleet/vehicles.py`, `fleet/vehicles_api.py`, `fleet/vehicle_schemas.py` (tệp mới, tag `vehicles`):
  - `GET /staff/vehicles` (`vehicles.view`): lọc `vehicle_type`, `status`, `battery_gte`, `battery_lt` (có lọc pin thì bỏ xe đạp), `campus`, `station_id`, `q` (mã xe), phân trang 20, tối đa 50, theo mã xe.
  - `GET /staff/vehicles/{id}`: thông tin, Mã thiết bị, `qr_url`, khóa, đang bảo trì, đang có Chuyến, bản tin gần nhất (bảng `telemetry`). Không bao giờ trả bản băm khóa.
  - `GET /staff/vehicles/{id}/qr.svg` (`?download=1` thì tải về): SVG vẽ bằng `segno` từ `PUBLIC_BASE_URL/app/x/<qr_token>`.
  - `POST /staff/vehicles` (`catalog.manage`): sinh `qr_token` 20 ký tự, `dev-` + 12 ký tự, khóa bí mật. Xe thật: khóa ngẫu nhiên trả về đúng một lần (`device_secret`). Xe giả lập: khóa = HMAC(`SIM_PROVISION_KEY`, Mã thiết bị), trả `null`. CSDL chỉ lưu `sha256:` bản băm. Vị trí ban đầu ở tâm Bãi, pin 100, tính lại trạng thái (AD-7).
  - `PATCH /staff/vehicles/{id}`: mã xe, Loại xe (đổi sang xe đạp thì pin 100), Bãi (Xe chưa có bản tin thì dời vị trí về bãi mới). Không đổi gì thì không ghi nhật ký.
  - `DELETE /staff/vehicles/{id}`: xóa bản tin, lịch sử trạng thái, kỳ bảo trì, lệnh, Cảnh báo rồi xóa Xe trong savepoint; còn Chuyến, Đặt giữ trỏ tới thì 409 `VEHICLE_HAS_HISTORY`.
  - Xe đang có Chuyến (hoặc lệnh mở chuyến đang chờ): sửa, xóa trả 409 `VEHICLE_IN_TRIP`. Mã trùng: 409 `VEHICLE_CODE_TAKEN` tại ô `code`. Bãi không có: 422 tại ô `station_id`. Thiếu `SIM_PROVISION_KEY` khi thêm Xe giả lập: 409 `SIM_KEY_MISSING`.
  - Thêm, sửa, xóa ghi nhật ký `vehicle.create`, `vehicle.update`, `vehicle.delete` (AD-17), Xe giả lập thì phát `fleet.catalog_changed` để simcontrol phát lại `sim/control/fleet`.
- [x] `GET /staff/trips` thêm lọc `vehicle_id` (router `staff` chung trong `trips/router.py`, không đụng `rides.py`).
- [x] Thư viện `segno` (thêm vào `backend/pyproject.toml`, `uv.lock`).
- [x] Màn QT-05 `/admin/xe`: ô tìm mã, bốn ô lọc (Loại xe, trạng thái, mức pin: dưới 20%, 20–50%, từ 50%, Bãi), đếm số xe, bảng mã (nhãn "Xe thật" cho xe không giả lập), Loại xe, trạng thái, pin (dưới 20% tô đỏ, xe đạp "Không có pin"), Bãi, bản tin gần nhất; phân trang; bộ lọc trên URL. Nút "Thêm xe" chỉ Quản trị viên.
- [x] Hộp thoại QT-06: Loại xe, mã xe, Bãi (nhóm theo Cơ sở), "Xe giả lập" (chỉ khi thêm). Sai ô nào báo ô đó. Thêm xong hiện nhãn QR (tải về, in nhãn A6), Mã thiết bị, khóa bí mật của xe thật kèm nút chép và lời nhắc chỉ hiện một lần.
- [x] Màn QT-07 `/admin/xe/:id`: thẻ thông tin (Sửa xe, Xóa xe hỏi lại tại chỗ, chỉ Quản trị viên), Điều khiển từ xa (Khóa xe, Mở khóa, Bật còi; chờ xe xác nhận 30 giây, đếm ngược, báo xong, xe từ chối hoặc quá hạn; khóa xe đang chạy thì hỏi lại theo EXPERIENCE), nhãn QR, bản tin gần nhất, lịch sử Chuyến (chung linh kiện `trips/TripHistory.tsx` với Hồ sơ người thuê; cột Cước chỉ Quản trị viên), Báo hỏng (rỗng tới Epic 7).

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Lọc "pin < 20%" chỉ ra Xe điện pin dưới 20%, không có xe đạp; phân trang 20, tối đa 50 | `test_loc_pin_duoi_20_chi_ra_xe_dien_phan_trang_va_chi_tiet`; ảnh `/admin/xe?pin=low` |
| Chi tiết có thông tin, trạng thái, bản tin gần nhất, lịch sử Chuyến phân trang, mục Báo hỏng, nút lệnh; Nhân viên vận hành không thấy thêm, sửa, xóa | Ảnh admin và operator 1366×768, 1440×900 |
| Thêm Xe sinh `qr_token`, `dev-` + 12 ký tự, khóa; xe thật thấy khóa một lần; CSDL chỉ lưu bản băm; QR `PUBLIC_BASE_URL/app/x/<qr_token>` tải về, in được | `test_them_xe_that_thay_khoa_mot_lan_va_chi_luu_ban_bam`; ảnh hộp thoại sau khi thêm N-90 |
| Xe giả lập dùng khóa HMAC và phát lại danh sách cho Trình giả lập | `test_them_xe_gia_lap_dung_khoa_hmac_va_bao_trinh_gia_lap` (bắt `fleet.catalog_changed`) |
| Xe đang có Chuyến: sửa, xóa bị chặn kèm lý do; mọi thao tác ghi nhật ký; operator POST/PATCH/DELETE 403 | `test_sua_xoa_bi_chan_khi_dang_co_chuyen_xoa_xe_moi_ghi_nhat_ky`, test 403 trong test thêm xe; ảnh lỗi xóa A-01 |

## Verification

- Backend: `uv run ruff format`, `ruff check`, `pytest -q` (4 test mới; `test_openapi_cli` nhận thêm schema `image/svg+xml`).
- Web: `npm run gen:api`, `npx tsc -b`, `npx vitest run` (`vehicleData.test.ts`), `npx biome check src`, `npm run lint:copy` (0 lỗi).
- Chạy thật trên CSDL `ueh_agent_admin`: thêm N-90 (xe thật), lỗi mã trùng tại ô, sửa với mã rỗng báo tại ô, xóa N-90 rồi GET trả 404, xóa A-01 (có Chuyến) báo lý do, Bật còi đếm ngược, khóa xe đang chạy 12 km/h hỏi lại.

## Hoãn

- Nút vào, ra bảo trì trên Chi tiết xe: chờ API bảo trì của story 5.4 (chưa có `POST /staff/vehicles/{id}/maintenance`). Thẻ thông tin đã hiện "Xe đang bảo trì." khi có kỳ bảo trì mở.
- Kết quả lệnh nghe SSE: hiện hỏi lại `GET /staff/commands/{id}` mỗi giây tới khi xe xác nhận hoặc quá hạn (đúng mô tả fallback của endpoint).
- Cột "Xe nằm không" (K6, EXPERIENCE) trong danh sách xe: cần thời điểm Chuyến gần nhất theo Xe, làm cùng story báo cáo.
- Mục Báo hỏng của Xe: rỗng tới Epic 7.
- Mở `/app/x/<qr_token>` trong app người thuê (route deep link QR) thuộc phía app người thuê; backend `rent_vehicle(qr_token=…)` đã có.
