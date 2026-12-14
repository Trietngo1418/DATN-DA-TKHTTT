# C2. Kiểm thử cuốn chiếu nhiều tuần, nhiều seed cho dự báo lượt thuê

Kế hoạch: `_bmad-output/planning-artifacts/research/mo-phong-va-du-bao-2026-12-14/sim-forecast-research.md`, mục B4 và C2.

## Intent

Số MAPE trong báo cáo đến từ một tuần kiểm thử của một seed. Hội đồng có thể hỏi con số đó có phải do may không. C2 lặp phép đo trên 10 lịch sử độc lập, mỗi lịch sử 3 tuần thử, rồi báo chênh MAPE giữa mô hình và mốc kèm khoảng tin cậy và kiểm định. Số đang báo cáo giữ nguyên: tuần thử cuối của seed 20261214 trùng `python -m app.ml.eval forecast`.

## Tasks

- `app/ml/models/forecast.py`:
  - tách phần học và dự báo thành `_score(grid, test_start, test_end, seed)`;
  - thêm `backtest(frames, seed, folds)`, cửa sổ học mở rộng, tuần thử nối tiếp nhau;
  - thêm độ lệch Poisson (`mean_poisson_deviance`, dự báo chặn dưới ở 0,1 vì mốc có ô bằng 0), cả trong `evaluate`;
  - khi biết lượt mất (C1), mỗi tuần thử có thêm tỉ lệ mất và MAPE so với nhu cầu thật.
- `app/ml/eval/backtest.py`: lệnh `uv run python -m app.ml.eval.backtest forecast --seeds 10 --folds 3 [--first-seed N] [--end YYYY-MM-DD] [--out tệp.md]`.
  - In bảng từng tuần.
  - Khoảng tin cậy t (`stats.t.interval`) và kiểm định t ghép cặp (`stats.ttest_rel`). Cả hai tính trên trung bình mỗi seed, vì ba tuần trong một seed dùng chung một lịch sử nên không độc lập.
  - Số tuần thắng mốc.
  - Số seed cần để nửa độ rộng khoảng tin cậy còn 0,5 điểm, tìm bằng cách lặp vì t phụ thuộc n.
  - Bảng trung bình từng seed, là dữ liệu mà khoảng tin cậy dùng.
  - Thiếu dữ liệu (ví dụ `--folds 6`) thì báo lỗi gọn và trả mã 2. Đầu ra ép UTF-8 để chạy được trên Windows khi chuyển hướng vào tệp.
- Kết quả: `_bmad-output/implementation-artifacts/c2-backtest-du-bao.md`.

## AC

- Mỗi tuần thử, ngày học cuối nhỏ hơn ngày thử đầu. Các tuần thử nối tiếp nhau, tuần cuối kết thúc ngày trước `end`.
- Tuần 3 của seed 20261214 cho 17,8% và 22,2%, trùng số đang báo cáo.
- Lệnh 10 seed × 3 tuần chạy dưới 2 phút. Đo được 12 giây.
- Thống kê gộp khớp `scipy` khi tính tay trên dữ liệu giả.

## Verification

Hồ sơ `ml`, seed 20261214–20261223, hết ngày 14/12/2026, 30 tuần thử:

| Chỉ số | Mô hình | Mốc |
|---|---|---|
| MAPE trung bình | 16,1% | 19,0% |
| Độ lệch Poisson trung bình mỗi ô | 0,48 | 0,66 |

- Mô hình tốt hơn mốc 2,8 điểm MAPE, khoảng tin cậy 95% [2,2; 3,5].
- Thắng mốc 27/30 tuần thử.
- Kiểm định t ghép cặp trên 10 seed: t = 9,72, p < 0,001.
- Độ lệch chuẩn của chênh giữa các seed là 0,93 điểm. Muốn nửa độ rộng khoảng tin cậy còn 0,5 điểm thì cần khoảng 16 seed.

So với nhu cầu thật, MAPE trung bình tăng 1,7 điểm với mô hình và 1,3 điểm với mốc. Mô hình vẫn thắng mốc ở 25/30 tuần.

Kế hoạch dự kiến chênh 2,2 điểm, khoảng [1,3; 3,0], thắng 26/30. Số đo thật cao hơn một chút. Kết luận không đổi: mô hình thắng mốc, và khoảng tin cậy không chứa 0.

Test trong `tests/test_ml_backtest.py`:
- `test_moi_tuan_thu_chi_hoc_cac_ngay_truoc_no`;
- `test_tuan_cuoi_trung_so_danh_gia_hien_tai`;
- `test_khoang_tin_cay_tinh_tren_trung_binh_moi_seed`;
- `test_so_seed_can_cho_nua_do_rong`;
- `test_cat_bo_du_lieu_sau_tuan_thu_khong_doi_ket_qua`, phép kiểm không nhìn trước bằng cách cắt dữ liệu;
- `test_mot_seed_hoac_chenh_bang_nhau_thi_khong_co_khoang_tin_cay`;
- `test_mo_hinh_kem_hon_thi_khoang_tin_cay_cung_chieu_voi_loi_ket`;
- `test_lenh_ghi_bang_markdown`.

Lượt review gộp (một agent đọc mã): không tìm thấy rò dữ liệu tương lai, và `evaluate` giữ nguyên mọi chỉ số cũ. Đã sửa:
- lỗi mã hóa đầu ra trên Windows;
- dấu của khoảng tin cậy khi mô hình kém hơn mốc;
- lỗi khi thiếu dữ liệu;
- thiếu bảng từng seed;
- ngày hết lịch sử bị lệch một ngày;
- nhãn cột và câu chữ trong báo cáo;
- trường hợp một seed, hoặc độ lệch chuẩn bằng 0, in ra "nan".

## Hoãn

- Biểu đồ chấm 30 tuần (MAPE mô hình và mốc) cho báo cáo đồ án. Số liệu đã có trong tệp kết quả.
- Màn quản trị ghi "thắng mốc 27/30 tuần thử" cạnh MAPE. Đây là việc giao diện của phiên chính. Số chỉ có từ lệnh, chưa lưu vào `model_run`.
