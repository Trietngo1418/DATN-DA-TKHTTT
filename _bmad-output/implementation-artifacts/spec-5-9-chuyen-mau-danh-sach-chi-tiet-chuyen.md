# Spec 5.9: 1.000 Chuyến mẫu và danh sách, chi tiết Chuyến bên quản trị

## Intent

Có sẵn 1.000 Chuyến đi qua đúng hàm Cước và sổ cái Ví để kiểm phân trang, báo cáo, hiệu năng trên dữ liệu đáng tin. Nhân viên vận hành và Quản trị viên lọc mọi Chuyến, mở chi tiết để xem lộ trình, đánh giá, ảnh và xét Cờ vi phạm có căn cứ; riêng Cước chỉ Quản trị viên thấy.

## Tasks

- [x] `app/seed/trips.py` + lệnh `uv run python -m app.cli seed-trips [--count 1000] [--seed 20261215] [--days 45] [--end YYYY-MM-DD]`:
  - Tạo 30 Người thuê sinh viên `sv.mauNN@st.ueh.edu.vn`, 10 giảng viên, nhân viên `gv.mauNN@ueh.edu.vn` (không mật khẩu) nếu chưa có.
  - Mỗi Chuyến chọn Xe, một tuyến của Trình giả lập (`sim_routes()`, bỏ vòng tròn) bắt đầu ở Bãi cùng Cơ sở và cho phép Loại xe đó; giờ đi dồn vào giờ cao điểm, trải trên `--days` ngày kết thúc trước 0 giờ ngày `--end` (mặc định hôm nay theo `clock`).
  - Cước qua `select_tariff` + `compute_fare`; Ví qua `wallet.apply_txn` (nạp mẫu `seed:topup:<id>` khi thiếu, trừ cước `trip:<id>`), đồng hồ giả `FakeClock(ended)` cho từng lời gọi rồi `reset_clock()`. Bản tin vị trí dọc tuyến mỗi 25 m (tối đa 60 điểm), `received_at` = giờ trên xe. ORM, không SQL thô.
  - `is_seed = true`; khoảng 55% có đánh giá (kèm nhận xét ngẫu nhiên), khoảng 2% Cờ vi phạm chờ xét, 1% đã xác nhận, 1% đã bỏ. Không sinh Cảnh báo, thông báo. Cùng seed ra cùng id (uuid từ `random.Random(seed)`): chạy lại bỏ qua Chuyến đã có.
- [x] `GET /staff/trips` thêm `q` (email Người thuê hoặc mã xe, không phân biệt hoa thường) bên cạnh `from`, `to`, `vehicle_type`, `renter_id`, `vehicle_id`, `violation_status`, phân trang 20, tối đa 50.
- [x] `GET /staff/trips/{trip_id}` (`trips.view`, `trips/staff_detail.py`): Người thuê (email, tên, loại), Xe, thời gian, quãng đường đi và tính cước, tính theo lộ trình hay bản tin, lệch lộ trình, Bãi đích, Bãi trả, số sao, nhận xét, Cờ vi phạm và lúc xét, Điểm lái, lộ trình từ bảng `telemetry`. Quản trị viên (`trips.fare`) nhận `AdminTripDetail` thêm `fare`, `fare_breakdown`, `charged` (tổng giao dịch trừ cước), `refunded`; Nhân viên vận hành nhận `StaffTripDetail`, các trường này bị bỏ hẳn. Không có thì 404 `TRIP_NOT_FOUND`.
- [x] Màn QT-11 `/admin/chuyen`: tìm email hoặc mã xe, lọc Loại xe, vi phạm (chờ xét, đã xác nhận, đã bỏ cờ, không bị đánh dấu), từ ngày, đến ngày (ngày cuối trước ngày đầu thì báo tại ô và không gửi truy vấn); bộ lọc và trang trên URL; số Chuyến trên thanh công cụ; bảng Bắt đầu, Người thuê (kèm loại), Xe (kèm Loại xe), quãng đường, thời lượng, đánh giá, vi phạm (chờ xét tô đỏ), Cước chỉ khi có `trips.fare`; bấm dòng mở chi tiết.
- [x] Màn QT-12 `/admin/chuyen/:id`: bản đồ lộ trình (`money/TrackMap.tsx` dùng lại, điểm đầu xanh, điểm cuối mực) cùng dải Bắt đầu, Kết thúc, Thời lượng, Quãng đường; thẻ Chuyến (liên kết Hồ sơ người thuê, Chi tiết xe, Bãi đích, Bãi trả, lệch lộ trình); Đánh giá (sao và nhận xét); Vi phạm (trạng thái, lúc xét, Ảnh trả xe và Ảnh đội mũ từ `GET /staff/trips/{id}/photos` kèm kết quả AI, ghi "Kết quả AI chỉ để tham khảo."); Cước chỉ Quản trị viên (tổng, cách tính, đã trừ ví, đã hoàn); Cách lái và điểm lái ("Chưa có" tới story 10.6).
- [x] Phần giao diện xét cờ của story 9.5 (theo điều phối 14/12) làm ở QT-12: Cờ vi phạm chờ xét và người xem có `violation.review` thì có "Xác nhận vi phạm", "Bỏ cờ", hỏi lại tại chỗ (`InlineConfirm`), gọi `POST /staff/trips/{id}/violation-review`; xong thì tải lại chi tiết và danh sách. Cờ vừa có người xét (`VIOLATION_NOT_PENDING`) thì báo và tải lại. Khi đóng 9.5, đối chiếu phần này.
- [x] Lịch sử Chuyến trong Hồ sơ người thuê và Chi tiết xe (`trips/TripHistory.tsx`): bấm dòng mở Chi tiết chuyến.
- [x] `FilterSelect` chuyển từ `vehicles/Vehicles.tsx` sang `ui.tsx` để hai màn danh sách dùng chung. `TrackMap` để lề phải rộng hơn để điểm đầu, cuối không nằm dưới nút phóng to.

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Lệnh sinh 1.000 Chuyến kết thúc trước "bây giờ" trải nhiều ngày, giờ, ba Loại xe, hai loại Người thuê; Cước, giao dịch qua `compute_fare`, `wallet.apply_txn`; `is_seed`; không Cảnh báo, thông báo; chạy lại cùng seed ra cùng dữ liệu | `test_chuyen_mau_qua_ham_cuoc_va_so_cai_vi_chay_lai_khong_trung` (NFR-11); chạy thật trên `ueh_agent_admin`: 1.000 Chuyến, 19.012 bản tin trong 9,8 giây, chạy lại "thêm 0, bỏ qua 1000" |
| Danh sách lọc thời gian, Loại xe, Người thuê, Cờ vi phạm; 20 dòng, tối đa 50; không lag ở 1366 px | `test_chi_tiet_chuyen_nhan_vien_khong_co_cuoc_quan_tri_khop_vi` (lọc `q`, phân trang); ảnh `/admin/chuyen` 1366×768 và 1440×900, mỗi trang trả trong khoảng 20 ms trên 1.003 Chuyến |
| Chi tiết: lộ trình, thời gian, quãng đường, số sao và nhận xét; khối Sự kiện lái, Điểm lái, ảnh, Cờ vi phạm có chỗ và hiện "chưa có"; màn chỉ để xem dữ liệu Chuyến | Ảnh Chuyến 4a3373b3 (4 sao, "Xe chạy êm, phanh ăn.") admin và operator |
| Nhân viên vận hành không có cột Cước; body API không có `fare`, tiền hoàn (bỏ hẳn, không null); Quản trị viên thấy Cước khớp giao dịch trừ cước | Test trên kiểm khóa `fare`, `fare_breakdown`, `charged`, `refunded` không có trong body operator và `charged == fare`; ảnh `trips-op` không có cột Cước |
| (9.5) Xét cờ trong chi tiết, lưu người xét, thời điểm | Chạy thật: operator xác nhận Chuyến fd690611, thẻ hiện "Đã xác nhận vi phạm." kèm "Xét lúc …"; backend có test riêng của 9.5 |

## Verification

- Backend: `uv run ruff format`, `ruff check`, `pytest -q` → 414 đạt (2 test mới trong `tests/test_seed_trips.py`).
- Web: `npm run gen:api`, `npx tsc -b`, `npx vitest run` → 223 đạt (`trips/tripData.test.ts` 7 test), `npx biome check src`, `npm run lint:copy` 0 lỗi.
- Ảnh tự soát (1440×900, 1366×768): danh sách admin, operator, lọc "Chờ xét vi phạm" + khoảng ngày, khoảng ngày ngược báo tại ô; chi tiết admin, operator, Chuyến chờ xét với hỏi lại "Xác nhận vi phạm cho chuyến này?"; bấm dòng lịch sử ở Chi tiết xe mở đúng Chi tiết chuyến.

## Hoãn

- Tên lệnh: AC ghi `seed-history --trips 1000`; theo điều phối làm lệnh riêng `seed-trips --count 1000` (`seed-history` đã dùng cho dữ liệu lịch sử của mô hình dự báo).
- Sự kiện lái và Điểm lái: hiện "Chưa có" (hoặc `driving_score` nếu có) tới khi story 10.4, 10.6 có API sự kiện lái.
- Liên kết ảnh trong khối Vi phạm dùng `/api/v1/media/<key>`; Chuyến mẫu không có ảnh nên hiện "Chưa có".
- `--help` của `app.cli` lỗi mã hóa trên console Windows cp1252 khi chữ trợ giúp có dấu (có từ trước, chạy với `PYTHONIOENCODING=utf-8` thì được).
