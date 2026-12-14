# Spec 5.12: Màn điều khiển Trình giả lập

## Intent

Khi demo, Quản trị viên chọn một Xe ảo và một kịch bản ngay trên web quản trị (QT-30 `/admin/gia-lap`), bấm gửi rồi chuyển sang bản đồ đội xe xem Xe đổi hành vi, Cảnh báo và Sự kiện lái hiện ra. Màn ghi rõ đây là công cụ demo, chỉ tác động lên xe giả lập. Nhân viên vận hành không thấy mục này (quyền `simulator.control` chỉ thuộc Quản trị viên).

## Tasks

- [x] Backend, chỉ thêm, không đổi luồng có sẵn của story 3.5:
  - `GET /api/v1/staff/sim/routes` (`simcontrol/router.py`, cùng `require(SIMULATOR_CONTROL)` của router): danh sách tuyến giả lập để chọn, mỗi tuyến có `name`, `campus` (tuyến liên cơ sở là `*`), `from_station`, `from_campus`, `to_station`, `types`, `length_m`; không trả dãy tọa độ. Tính một lần (`lru_cache`) từ `sim_routes()` và bãi trong `catalog_seed()`.
  - `GET /api/v1/staff/vehicles?simulated=true|false` (`fleet/vehicles.py`, `vehicles_api.py`): lọc xe giả lập để ô chọn Xe chỉ có xe ảo.
- [x] Màn QT-30 (`web/src/routes/admin/simulator/`):
  - Thanh công cụ: tên màn, trạng thái máy giả lập (Đang chạy/Đang tắt), link "Mở bản đồ đội xe"; dưới là câu "Công cụ demo: kịch bản chỉ tác động lên xe giả lập, không đụng tới xe thật."
  - Khối Gửi kịch bản: chọn Xe (nhóm theo cơ sở, kèm Loại xe, trạng thái), 8 ô kịch bản kèm một câu tả tác dụng (chạy theo tuyến, tụt pin, phanh gấp, tăng tốc gấp, đổ xe, mất kết nối, di chuyển khi không có chuyến, về bình thường). Chạy theo tuyến có ô Tuyến (tuyến xuất phát từ cơ sở của xe, hợp Loại xe, tuyến trong cơ sở trước, ngắn trước; bỏ trống thì máy giả lập tự chọn tuyến gần). Tụt pin có ô mức pin 0–100 (bỏ trống dùng 15), mất kết nối có ô số giây 5–3600 (bỏ trống dùng 120). Xe đạp không có pin nên ô Tụt pin bị khóa; đổi sang xe đạp khi đang chọn Tụt pin thì về kịch bản đầu.
  - Nút gửi ghi rõ `Gửi "<kịch bản>" cho <mã xe>`, gọi `POST /staff/sim/scenarios` chỉ với tham số của kịch bản đang chọn; xong báo giờ gửi, lỗi API hiện bằng chữ tiếng Việt (`VEHICLE_NOT_SIMULATED`, `SCENARIO_NOT_APPLICABLE`, `MQTT_UNAVAILABLE`); sai ô nào báo ô đó.
  - Cột phải: Trạng thái máy giả lập (`GET /staff/sim/status` hỏi lại mỗi 3 giây: đang chạy hay tắt, lần báo tin cuối, máy chủ chưa nối kênh điều khiển, số xe ảo, đang nối, đang chạy); Kịch bản đang chạy theo từng xe, mỗi dòng có nút "Về bình thường"; Đã gửi trong phiên này (20 lần gần nhất).
- [x] Menu: mục "Trình giả lập" trong nhóm Quản trị viên, route bọc `gate(["simulator.control"])`, Nhân viên vận hành mở thẳng URL bị đưa về `/admin`.

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Chọn Xe và kịch bản → màn gọi `POST /staff/sim/scenarios`, hiện trạng thái từ `GET /staff/sim/status` | `simData.test.ts` (thân lệnh chỉ mang tham số của kịch bản đang chọn, kiểm ô pin, số giây, chọn tuyến theo cơ sở và Loại xe, khóa Tụt pin cho xe đạp); API 3.5 đã có test riêng; chạy thật: gửi "Chạy theo tuyến" cho N-05 gọi đúng API, máy chủ không nối MQTT nên trả 503 và màn báo "Máy chủ chưa nối được kênh điều khiển xe…" |
| Xe trên bản đồ đội xe đổi hành vi | Chưa kiểm được trên máy tự soát (không chạy EMQX và máy giả lập), xem Hoãn |
| Mục này không có trong thanh bên của Nhân viên vận hành; màn ghi rõ là công cụ demo | `test_sim_screen_api.py` (operator gọi `/staff/sim/routes` 403); ảnh `sim-op`: thanh bên của Nhân viên vận hành không có mục, mở `/admin/gia-lap` bị đưa về bản đồ đội xe; câu công cụ demo dưới tiêu đề |
| Tuyến, lọc xe giả lập | `test_sim_screen_api.py` (tuyến liên cơ sở có `campus` `*`, tuyến không mang tọa độ, không có tuyến cho Loại xe sai; `simulated=true/false` tách đúng) |

## Verification

- Backend: `ruff format`, `ruff check`, `pytest -q` → 418 đạt (test mới `tests/test_sim_screen_api.py`).
- Web: `npm run gen:api`, `npx tsc -b`, `npx vitest run` → 233 đạt, `npx biome check src`, `npm run lint:copy` 0 lỗi.
- Ảnh tự soát 1440×900, 1366×768: màn trống, chọn N-05 và tuyến (độ dài dưới 1 km ghi theo mét), lỗi 503 khi máy chủ chưa nối MQTT, lỗi ô mức pin "Nhập số nguyên từ 0 đến 100.", Nhân viên vận hành không thấy mục.

## Hoãn

- Hiệu ứng thật trên bản đồ đội xe (Xe chạy theo tuyến, Cảnh báo đổ xe, mất kết nối) cần EMQX và tiến trình máy giả lập chạy; phiên chính kiểm lại sau khi gộp, bằng Docker compose đầy đủ.
- Trạng thái máy giả lập hỏi lại REST mỗi 3 giây; chưa nghe SSE vì story 3.5 chưa phát sự kiện riêng cho trạng thái máy giả lập.
- Ở 1366×768, thanh bên của Quản trị viên dài hơn màn hình nên khối tên người dùng, Đăng xuất phải cuộn thanh bên mới thấy (thanh bên cuộn được, không mất chức năng).
