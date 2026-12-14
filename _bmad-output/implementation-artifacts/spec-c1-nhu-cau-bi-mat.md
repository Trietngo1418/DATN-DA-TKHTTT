# C1. Ghi nhu cầu bị mất vì hết xe

Kế hoạch: `_bmad-output/planning-artifacts/research/mo-phong-va-du-bao-2026-12-14/sim-forecast-research.md`, mục B1 và C1.

## Intent

Trình sinh lịch sử bỏ qua yêu cầu không tìm được xe, nên số Chuyến là nhu cầu đã bị cắt bởi số xe. Mô hình dự báo học từ số Chuyến sẽ đoán thấp đúng ở chỗ thiếu xe. Cách sửa: ghi lại lượt mất mà không rút thêm số ngẫu nhiên, rồi đo dự báo so với nhu cầu thật (đã phục vụ + bị mất). Mọi số đã báo cáo giữ nguyên.

## Tasks

- `app/seed/history.py`: thêm `History.lost`. Trong `_trip`, khi `_choose` trả `None` thì ghi lúc, người thuê, kiểu người thuê, bãi đi, bãi đến. Không gọi RNG. Chuyến bị cắt vì chưa kịp trả trước cuối lịch sử không tính là lượt mất.
- `app/ml/data.py`: thêm khung `HistoryFrames.lost`, mặc định rỗng. `frames_from_history` điền khung này, `until` lọc nó theo mốc thời gian. Nguồn CSDL vẫn rỗng, nên không cần migration.
- `app/ml/models/forecast.py`:
  - tách `_per_cell`;
  - thêm `lost_counts(frames, cells)`;
  - `evaluate` thêm hai chỉ số khi biết lượt mất: `lost_share`, tức tỉ lệ mất ở tuần kiểm thử, và `mape_demand`, tức MAPE của mô hình và của mốc so với nhu cầu thật;
  - đọc từ CSDL thì không thêm hai chỉ số này, để màn hình không ghi "0% bị mất".

## AC

- Hash dữ liệu của hồ sơ `ml` và `report` không đổi: 6049 chuyến, `af46a7253f70aeca`; 1091 chuyến, `2c4bbf470e2e3193`.
- Mỗi lần gọi `_trip` cho đúng một kết quả: một Chuyến, một lượt mất, hoặc bị cắt ở 3 giờ cuối lịch sử.
- Seed 20261214: tỉ lệ mất trong khoảng 2–7%, đo được 3,98%. Bãi cổng chính B khung 6–9 giờ mất trên 30%, đo được 181/423, tức 42,8%.
- MAPE đã báo cáo vẫn là 17,8% cho mô hình và 22,2% cho mốc.

## Verification

`uv run python -m app.ml.eval forecast --no-db`, seed 20261214, tuần thử 07–13/12/2026:

| Chỉ số | Mô hình | Mốc |
|---|---|---|
| MAPE so với Chuyến đã phục vụ (ô ≥ 5 lượt) | 17,8% | 22,2% |
| Lượt thuê bị mất vì hết xe | 5,1% | |
| MAPE so với nhu cầu thật (ô ≥ 5 lượt) | 20,9% | 23,6% |

Tỉ lệ mất theo bãi và khung giờ trên cả 63 ngày:
- Bãi cổng chính B, 6–9 giờ: 42,8%.
- Bãi cổng chính A, 18–21 giờ: 26,4%.
- Bãi cổng chính A, 15–18 giờ: 12,2%.
- Các ô còn lại dưới 6%.

Đọc ra: sai số tăng khi đo với nhu cầu thật, nhất là ở ô thiếu xe. Luật gợi ý thêm/bớt xe dựa trên dự báo này không thấy phần nhu cầu bị cắt. C5 kiểm điều này.

Test trong `tests/test_ml_history.py`:
- `test_luot_mat_ghi_du_moi_yeu_cau_khong_xe`;
- `test_luot_mat_khoang_4_phan_tram_don_o_cong_b_buoi_sang`;
- `test_danh_gia_du_bao_bao_nhu_cau_that_khi_biet_luot_mat`;
- `test_luong_so_chinh_khong_doi_khi_them_kich_ban`, đã có từ trước và vẫn qua.

## Hoãn

- Hệ thống thật chưa ghi nhu cầu bị cắt. Hướng đi: ứng dụng ghi sự kiện "mở bản đồ, không có xe" làm đại diện (Paul và cộng sự, 2023). Đó là bảng và API mới, ngoài phạm vi đợt này.
- Bản đồ nhiệt bãi × khung về tỉ lệ mất để cho báo cáo đồ án. Số đã có ở mục Verification.
