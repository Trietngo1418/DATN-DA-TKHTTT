# C3. Thẩm định đầu vào trình sinh và độ nhạy theo ngày mưa

Kế hoạch: `_bmad-output/planning-artifacts/research/mo-phong-va-du-bao-2026-12-14/sim-forecast-research.md`, mục B3, B5 và C3.

## Intent

Mọi số của mô hình dự báo đều dựa trên một trình sinh. Repo chưa có phép kiểm nào cho biết dữ liệu sinh giống quá trình đến thật ở điểm nào, khác ở điểm nào. Cũng chưa có thí nghiệm "tăng nhiễu đầu vào thì đầu ra đổi đúng hướng". C3 thêm ba phép kiểm:

- (a) số lượt mỗi ô có phải Poisson không;
- (b) giờ đến buổi sáng có rải đều không;
- (c) độ nhạy của kết quả C2 khi có ngày mưa.

Dữ liệu mặc định giữ nguyên.

## Tasks

- `app/seed/history.py`:
  - thêm `Profile.rain_p`, mặc định 0, và `RAIN_KEEP = 0.6`;
  - ngày mưa giữ mỗi yêu cầu với xác suất 0,6, tức làm mỏng quá trình đến (Lewis và Shedler, 1979). Mọi lần rút lấy từ luồng riêng `default_rng([seed, 3])`;
  - `History.rain_days` ghi các ngày mưa; `generate(..., rain_p=...)` bật cờ.
- `app/ml/eval/backtest.py`: `run(..., rain_p=...)`.
- `app/ml/eval/input_check.py`: lệnh `uv run python -m app.ml.eval.input_check [--seed N] [--sensitivity] [--seeds 10] [--folds 3] [--out tệp.md]`.
  - (a) Chỉ số phân tán Σ(x − x̄)²/x̄ trên các ô Bãi xe × khung × thứ có trung bình từ 5 lượt. Cộng gộp mọi ô rồi kiểm theo χ²; mỗi ô chỉ có 9 tuần nên phải gộp mới đủ lực.
  - (b) Kiểm định KS so với phân phối đều cho giờ đến 6–9 giờ ngày thường.
  - (c) Chạy lại C2 với `rain_p` = 0; 0,3; 0,5. Báo MAPE, chênh, khoảng tin cậy, số tuần thắng mốc và độ phủ khoảng 80% (C4), tách ngày mưa và ngày khô.
  - Các câu kết luận rẽ nhánh theo số đo, không viết cứng.
  - Nhu cầu ở (a) và (b) là đã phục vụ cộng bị mất (C1).
- Kết quả: `_bmad-output/implementation-artifacts/c3-tham-dinh-dau-vao.md`.

## AC

- Cờ tắt thì dữ liệu y hệt. Hash của hồ sơ `ml` và `report` không đổi.
- Ngày mưa giữ 60% ± 5% yêu cầu. Tổng số yêu cầu ngày khô lệch dưới 5% so với không mưa. Từng yêu cầu ngày khô thì khác, vì bỏ bớt Chuyến làm luồng số chính lệch đi từ ngày mưa đầu tiên; mỗi mức mưa là một lần sinh mới.
- Có cờ thì phương sai chia trung bình ở các ô bận tăng, và MAPE của cả mô hình lẫn mốc đều tăng. Đây là hướng đúng.
- Lệnh với `--sensitivity` chạy dưới 2 phút. Đo được khoảng 60 giây.

## Verification

Seed 20261214:
- (a) 59 ô bận. Trung vị của phương sai chia trung bình là 0,24. Chỉ số phân tán gộp là 123,6 với 472 bậc tự do, P(χ² ≤ thống kê) < 0,001. Kết luận: bác bỏ Poisson theo hướng dao động ít hơn, đúng dự kiến của kế hoạch (0,15–0,24).
- (b) 1.424 lượt, D = 0,424, p < 0,001. 95% số lượt đến trong 6:30–7:40, trong khi phân phối đều chỉ cho 39%.

(c) Độ nhạy theo ngày mưa, kiểm thử cuốn chiếu trên 10 seed:

| rain_p | Phương sai / trung bình | MAPE mô hình | MAPE mốc | Mô hình hơn mốc | Khoảng tin cậy 95% | Thắng mốc | Ô trong khoảng 80% |
|---|---|---|---|---|---|---|---|
| 0 | 0,24 | 16,1% | 19,0% | 2,8 | 2,2 đến 3,5 | 27/30 | 96,6% |
| 0,3 | 0,65 | 27,8% | 30,8% | 3,1 | 0,3 đến 5,8 | 22/30 | 91,6% |
| 0,5 | 0,56 | 31,2% | 35,0% | 3,8 | 1,8 đến 5,9 | 23/30 | 90,7% |

Đọc ra:
- Kết luận "mô hình thắng mốc" bền với ngày mưa: chênh vẫn dương, khoảng tin cậy không chứa 0.
- Kết luận "đạt NFR-21 (MAPE ≤ 30%)" chưa bền. Ở rain_p = 0,3 và 0,5, MAPE là 27,8% và 31,2%; khoảng tin cậy 95% của cả hai chứa 30% (24,5–31,0 và 29,1–33,3). Mức này còn tùy giả định ngày mưa giữ 60% yêu cầu. Báo cáo phải ghi rõ: số 16–18% là trên nhu cầu đều đặn, cần chấm lại trên dữ liệu thật.
- Ở rain_p = 0,5, khoảng 80% phủ 92% ô ngày mưa và 90% ô ngày khô. Ngày khô lệch nhiều hơn vì mô hình không biết trời mưa, nên dự báo một mức ở giữa, thấp hơn ngày khô.
- Ngày mưa làm số lượt dao động hơn nhưng chưa vượt Poisson ở seed này. Làm mỏng ngẫu nhiên theo ngày cộng thêm phương sai tăng theo bình phương trung bình ô: ở rain_p = 0,5, tỉ số xấp xỉ 0,35 + 0,05 × trung bình. Tỉ số chỉ vượt 1 ở ô có trên khoảng 13 lượt. Các ô bận ở đây phần lớn nhỏ hơn thế. Trên 5 seed, tỉ số là 0,56–0,98.

Kế hoạch dự kiến phương sai chia trung bình vượt 1 khi có cờ. Số đo không vượt: chỉ tăng từ 0,24 lên 0,56–0,65 ở seed 20261214. Lý do là các ô bận còn nhỏ, như vừa giải thích.

Lượt review gộp (một agent đọc mã) xác nhận:
- cờ tắt không đổi dữ liệu;
- phép kiểm phân tán gộp đúng công thức (59 × 8 = 472 bậc tự do);
- KS dùng giờ đến của cả lượt phục vụ lẫn lượt mất, tức chưa bị cắt.

Đã sửa theo review:
- câu "ngày mưa nằm ngoài khoảng nhiều hơn" sai với số đo, nay tính tách ngày mưa, ngày khô;
- các kết luận viết cứng, nay rẽ nhánh theo số;
- câu "vượt ngưỡng NFR-21" nói quá, nay kèm khoảng tin cậy;
- kết luận giờ đến là tính chất của lịch gài sẵn, nay ghi là cần kiểm lại trên dữ liệu thật;
- giờ đến lấy đủ phần giây lẻ;
- chặn `--sensitivity --seeds 1`.

Test: `tests/test_ml_input_check.py`, cùng `test_luong_so_chinh_khong_doi_khi_them_kich_ban` đã có.

## Hoãn

- Hệ số bận theo ngày phân phối gamma để ô nhỏ cũng phân tán quá mức. Để dành, làm khi có dữ liệu thật để hiệu chỉnh mức dao động.
- Số lượt trong cùng một ngày không độc lập (cùng người thuê đi mỗi ngày), nên p của KS chỉ để tham khảo. Báo cáo đã ghi điều này.
- Đặc trưng thời tiết cho mô hình dự báo: trình sinh chưa có mưa ở hồ sơ mặc định. Thêm đặc trưng lúc này chỉ học lại luật gài sẵn.
