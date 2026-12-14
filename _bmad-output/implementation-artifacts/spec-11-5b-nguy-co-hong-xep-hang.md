# Spec 11.5b: Nguy cơ hỏng là thứ hạng, không ghi phần trăm từng Xe

Sửa sau khi soát bản xem thử ngày 14/12/2026. Ba Xe đầu hiện 98%, 98%, 97% "khả năng có Báo hỏng trong 7 ngày". Con số này không bảo vệ được. Phủ FR-49, story 11.5.

## Intent

Mô hình dùng để xếp Xe cần kiểm tra trước, và việc đó nó làm tốt. Nhưng điểm từng Xe không phải xác suất đáng tin.

- Cân lớp (`balanced`) khiến mô hình học như thể nửa đội Xe hỏng mỗi tuần, nên điểm thô bị đẩy lên.
- Đã thử bốn cách hiệu chỉnh trên 4 tổ hợp seed và ngày kết thúc, 7 mốc cuốn chiếu mỗi tổ hợp: hiệu chỉnh tiên nghiệm, hồi quy logistic không cân lớp, Platt và isotonic trên tuần có nhãn gần nhất. Không cách nào cho xác suất đáng tin:
  - Brier chỉ ngang dự báo bằng tỉ lệ nền (BSS 0–0,25).
  - Nhóm điểm 0,8–1,0 chỉ hỏng thật khoảng 55–60%.
  - Isotonic còn ra 1,0 ở vài seed.
- 50 Xe với vài tuần nhãn không đủ để hiệu chỉnh xác suất từng Xe.

Vậy nên chọn: màn hình ghi hạng và tỉ lệ trúng đo được của nhóm 10 Xe đầu, không ghi phần trăm từng Xe.

## Tasks

- [x] `NonNegativeLogit.fit`: cộng log-odds tỉ lệ nền vào hệ số chặn (hiệu chỉnh tiên nghiệm, King và Zeng 2001). Thứ hạng không đổi, Brier giảm ở mọi seed thử, ví dụ seed 20261214 giảm từ 0,265 còn 0,202.
- [x] `risk.evaluate` thêm hai chỉ số:
  - Brier của điểm so với dự báo bằng tỉ lệ nền của dữ liệu học;
  - "10 Xe đầu: điểm trung bình so với tỉ lệ hỏng thật".
- [x] `FailureRiskItemOut.risk`: mô tả đổi thành "điểm xếp hạng, không phải xác suất đã hiệu chỉnh". Chạy lại `npm run gen:api`; chỉ đổi dòng mô tả.
- [x] Docstring `risk.py` ghi lý do chọn.

## AC

1. Thứ hạng và `top10_hits` không đổi: seed 20261214 vẫn 5,71 Xe, luật N km 4,14.
2. Trên dữ liệu học, điểm trung bình gần tỉ lệ nền (sai lệch < 3 điểm %). Bản cân lớp không gần. Có test.
3. `python -m app.ml.eval risk --no-db` in Brier và khoảng cách điểm so với tỉ lệ hỏng thật.

## Verification

- `uv run pytest -q tests/test_ml_models.py tests/test_ml_risk_api.py tests/test_ml_runs.py tests/test_ml_jobs.py`: 27 test qua.
- `python -m app.ml.eval risk --no-db` (seed 20261214):
  - 10 Xe đầu có 5,71 Xe hỏng thật; luật N km 4,14; chọn ngẫu nhiên 2,8.
  - AUC 0,75.
  - Brier 0,20, bằng mốc tỉ lệ nền 0,20.
  - 10 Xe đầu có điểm trung bình 88,6% nhưng chỉ 57,1% hỏng thật.
- Sau sửa, ba Xe đầu vẫn có điểm 0,96; 0,96; 0,92. Hồ sơ demo: 0,91; 0,88; 0,86. Điểm đã thấp hơn nhưng vẫn không nên ghi thành phần trăm.
- Script so cách hiệu chỉnh (chỉ đọc): `scratchpad/risk/calib*.py`. Đã nêu số ở Intent.

## Việc của phiên chính (giao diện)

- Màn Nguy cơ hỏng (QT-08): bỏ cột hay chữ "khả năng … %" của từng Xe, ghi hạng (`rank`). Đầu trang ghi tỉ lệ trúng đo được, ví dụ: "10 xe đầu: trung bình 5,7 xe có báo hỏng trong 7 ngày (luật kiểm tra theo km: 4,1; chọn ngẫu nhiên: 2,8)". Số lấy từ `evaluation.top10_hits`, `baseline_hits`, `base_rate × 10`.
- Nếu muốn giữ một thang trực quan thì dùng nhóm theo hạng ("10 xe đầu", "10 xe tiếp theo"), không dùng phần trăm.

## Hoãn

- Hiệu chỉnh xác suất từng Xe cần nhiều Xe hơn hoặc nhiều tháng nhãn. Có dữ liệu thật thì thử lại isotonic theo thời gian và báo cáo đường tin cậy.
