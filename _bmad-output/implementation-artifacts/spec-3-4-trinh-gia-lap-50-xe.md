# Spec 3.4: Trình giả lập 50 Xe gửi bản tin đúng chu kỳ

Story 3.4 (epics.md dòng ~971). Phủ FR-39 (phía gửi); AD-30; addendum Trình giả lập. Phụ thuộc 3.2.

## Intent

Một tiến trình Python riêng đóng vai Thiết bị IoT cho cả ba Loại xe, nói đúng hợp đồng MQTT của xe thật, để mọi chức năng xe chạy được không cần phần cứng. Danh sách Xe lấy từ backend qua MQTT, không qua CSDL.

## Tasks

- [x] Backend `modules/simcontrol`: `fleet_message` (mã, Mã thiết bị, Loại xe, vị trí, pin; không có khóa), `publish_fleet` lên `sim/control/fleet` (QoS 1, giữ lại); phát khi nối broker, mỗi phút (job `sim.publish_fleet`) và sau commit khi có `fleet.catalog_changed`.
- [x] `fleet.service.catalog_changed(session)`: điểm phát cho story 5.8 (thêm, sửa, xóa Xe).
- [x] `app/mqtt.py`: gốc ghép cầu nối MQTT; `fleet/mqtt.py` và `simcontrol/mqtt.py` chỉ gắn chủ đề và móc nối của mình.
- [x] Tuyến lưu sẵn: `app/seed/sim_routes.py` (đồ thị lối đi Cơ sở N qua cầu ký túc xá, Dijkstra, tuyến liên Cơ sở và vòng ngắn ở A, B), lệnh `app.cli export-sim-routes`, tệp `simulator/sim/routes/routes.json` (18 tuyến).
- [x] `simulator/sim`: `config` (biến môi trường), `contract` (viết lại hợp đồng, không import backend), `geo`, `routes`, `vehicle` (Xe ảo thuần, thời gian truyền vào), `link` (paho, mỗi Xe một client), `fleet` (điều phối, vòng 1 giây, ack QoS 1, báo `sim/status`), `__main__`.
- [x] Kiểm thử: simulator 20 test (chu kỳ, pin, tuyến, lệnh, danh sách, không import CSDL); backend `test_simcontrol.py` (tin giữ lại, phát lại sau commit, tích hợp hai tiến trình).
- [x] `docs/api/device-contract.md` thêm phần điều khiển Trình giả lập; `.env.example` thêm biến tùy chọn `SIM_*`.

## AC

- `simulator/` không import mã backend; mỗi Xe ảo là client MQTT với Mã thiết bị thật, khóa HMAC tự tính; backend phát `sim/control/fleet` lúc khởi động và khi danh mục Xe đổi; nối đủ 50 Xe; Xe mới thêm lúc chạy được nhận.
- Đỗ yên gửi 5 phút một lần, đang mở khóa hay chuyển động 10 giây một lần (demo: đỗ 60 giây); xe đạp thường không gửi `battery_pct`.
- Khởi động lại mặc định khóa và gửi một bản tin ngay; kiểm thử tích hợp thấy dữ liệu cả ba Loại xe trong CSDL đủ trường.
- Đang mở khóa thì đi dọc tuyến lưu sẵn với tốc độ theo Loại xe, Xe điện hao pin theo quãng đường; không gọi dịch vụ tìm đường.

## Verification

- `cd simulator && uv run ruff check sim tests && uv run pytest -q`: 20 passed.
- `cd backend && uv run ruff format app tests && uv run ruff check app tests && uv run pytest -q`: 171 passed.
- Kiểm thử tích hợp `test_tich_hop_trinh_gia_lap_ca_ba_loai_xe_vao_csdl_du_truong`: backend phát danh sách 50 Xe từ dữ liệu nạp, mã Trình giả lập chạy ở tiến trình riêng (MQTT thay bằng stdin/stdout), backend xác thực đủ 50 khóa, nhận bản tin qua `telemetry_handler`; CSDL có bản tin cả ba Loại, xe đạp không có pin, Xe được mở khóa chạy > 2 km/h.
- Chạy thật với EMQX (cấu hình `infra/emqx`) và api ở máy: backend log `sim fleet published` 50; Trình giả lập log `danh sách Xe ảo` thêm 50; sau vài giây bảng `telemetry` có 20 scooter điện, 16 xe đạp điện, 14 xe đạp (xe đạp không pin), không Xe nào mất kết nối. Gửi `unlock` cho N-01: `ack` ngay, bản tin 10 giây một lần, tốc độ 13–14 km/h, vĩ độ tăng dọc tuyến, pin 54 → 53.

## Hoãn

- Kiểm thử tích hợp qua broker thật trong pytest: cần EMQX gọi ngược cổng nội bộ của tiến trình test; thay bằng tích hợp hai tiến trình qua ống và lần chạy thật ghi ở trên.
- Đồ thị lối đi chỉ có ở Cơ sở N; Cơ sở A, B dùng vòng ngắn quanh bãi và tuyến liên Cơ sở nối thẳng qua vài điểm (không theo đường phố thật).
- Xe ảo không tự khóa khi tới bãi đích: chờ lệnh khóa của luồng trả xe (story 4.x).
