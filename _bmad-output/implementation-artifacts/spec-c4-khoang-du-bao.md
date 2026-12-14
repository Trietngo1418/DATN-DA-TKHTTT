# C4. Khoảng dự báo 80% và độ phủ

Kế hoạch: `_bmad-output/planning-artifacts/research/mo-phong-va-du-bao-2026-12-14/sim-forecast-research.md`, mục B3 và C4.

## Intent

Màn dự báo hiện chỉ có một con số cho mỗi khung, ví dụ "4,1 lượt". Người vận hành không biết số đó chắc đến đâu. C4 thêm khoảng 80% cho từng khung, ví dụ "2–7 lượt", và đo trên tập kiểm thử xem khoảng có phủ đúng như hứa không. Phiên này chỉ làm backend và schema. Giao diện do phiên chính làm.

## Tasks

- `app/ml/results.py`: thêm `poisson_interval(mean, level)` và `FORECAST_INTERVAL = 0.8`.
  - Hàm trả phân vị 10% và 90% của Poisson(mean).
  - Cách tính là cộng dồn xác suất từ 0, cho kết quả trùng `scipy.stats.poisson.ppf` mà không phải nạp scipy vào tiến trình API.
- `GET /staff/forecasts`: mỗi khung thêm `predicted_low` và `predicted_high` (số nguyên), tính ngay khi gọi, không thêm cột.
- `evaluation` thêm `interval_coverage` và `interval_nominal`. Cả hai là null với lần chạy cũ.
- `app/ml/models/forecast.py`:
  - `interval`, `coverage` (độ phủ thực và danh nghĩa), `pit` (PIT ngẫu nhiên hóa, Czado và cộng sự 2009);
  - `evaluate` thêm hai chỉ số `interval_coverage` và `interval_nominal`;
  - mỗi tuần của `backtest` có độ phủ.
- `app/ml/eval/backtest.py`: báo cáo C2 thêm mục "Khoảng dự báo 80%" gồm độ phủ trung bình 30 tuần và bảng PIT 10 khoảng.
- `web/openapi.json`, `web/src/api/schema.d.ts`: sinh lại bằng `npm run gen:api`. Chỉ thêm trường mới.

## AC

- `predicted_low ≤ lượt dự báo làm tròn ≤ predicted_high` ở mọi khung. Luật gợi ý cũng dùng lượt làm tròn.
- `poisson_interval` trùng scipy trên lưới trung bình 0–60, bước 0,05, ở mức 80% và 90%.
- Dự báo dưới khoảng 0,105 lượt cho khoảng 0–0, vì riêng P(0 lượt) đã quá 90%. NaN hay `level` sai thì báo lỗi; trung bình rất lớn vẫn khớp scipy và không làm vòng lặp chạy mãi.
- Với dữ liệu đúng là Poisson, PIT đều (KS p > 0,01) và độ phủ thực lệch danh nghĩa dưới 3 điểm.

## Verification

Seed 20261214, tuần thử 07–13/12, chạy `python -m app.ml.eval forecast --no-db`:
- 98,0% số ô có số thật nằm trong khoảng 80%;
- độ phủ danh nghĩa là 92,7%.

Trên 30 tuần thử của lệnh C2:
- độ phủ thực 96,6%, danh nghĩa 92,5%;
- PIT dồn ở giữa: 12–14% ở các khoảng 0,3–0,7, chỉ 6–7% ở hai đầu.

Đọc ra: khoảng rộng hơn cần, vì trình sinh cho số lượt dao động ít hơn Poisson (C3 đo điều này). Danh nghĩa trên 80% vì số lượt là số nguyên và nhiều ô có dự báo nhỏ. Kế hoạch dự kiến độ phủ 94–98%; số đo nằm trong khoảng đó.

Test:
- `tests/test_ml_forecast_interval.py`: khớp scipy, chứa số làm tròn, PIT đều với dữ liệu Poisson, `evaluate` có độ phủ;
- `tests/test_ml_forecast_api.py`: thêm kiểm tra trường mới trong API.

Lượt review gộp (một agent đọc mã):
- `poisson_interval` khớp scipy trên 350 nghìn giá trị ngẫu nhiên trong 0–500;
- tiến trình API không nạp scipy hay sklearn;
- `tsc -b` của web vẫn qua; không chỉ số cũ nào đổi.

Đã sửa theo review:
- vòng lặp treo khi lượt dự báo là NaN hoặc `level` ngoài (0, 1): nay báo lỗi;
- trung bình trên 500 cho kết quả sai: nay cộng từ mu − 10√mu, vòng lặp có giới hạn;
- thêm test cho lần chạy cũ trả null;
- câu chữ "độ phủ lý thuyết", "rộng hơn mức cần".

## Việc của phiên chính (giao diện)

- Màn dự báo hiện "khoảng 2–7 lượt" bằng `predicted_low`–`predicted_high`, cạnh hoặc thay cho `predicted_rentals`.
- Có thể ghi chú độ phủ đo được: "98% khung thật nằm trong khoảng" (`evaluation.interval_coverage`).

## Hoãn

- Nhị thức âm cho khoảng hẹp hơn. Dữ liệu sinh đang phân tán dưới mức Poisson nên nhị thức âm không giúp; chỉ cần khi dữ liệu thật phân tán quá mức (C3 với ngày mưa cho thấy điều này có thể xảy ra).
- Biểu đồ PIT dạng hình cho báo cáo đồ án. Bảng số đã có trong `c2-backtest-du-bao.md`.
