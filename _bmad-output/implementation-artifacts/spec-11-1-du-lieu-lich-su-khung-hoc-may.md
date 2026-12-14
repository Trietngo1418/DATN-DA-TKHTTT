# Spec 11.1: Dữ liệu lịch sử và khung học máy

Gộp 11.1 + 11.2 (correct course 13/12/2026). `ui: false`. Phủ dữ liệu cho FR-43, FR-44, FR-45, FR-49, FR-51, FR-52; PRD §6; AD-22, AD-23, AD-30; NFR-21, NFR-22 (hạ tầng đo).

## Intent

Có vài nghìn Chuyến lịch sử giả lập, tất định theo seed, đủ để năm mô hình ở 11.3–11.7 học và chấm đạt mục tiêu, và đủ cho dashboard Epic 12. Mọi lần huấn luyện, chấm, đánh giá ghi `model_run` cùng tệp joblib, chạy ở tiến trình riêng, theo lịch APScheduler, chạy lại cùng chu kỳ không sinh dòng đôi.

## Tasks

- [x] `app/seed/history.py`: bộ sinh thuần, tất định (numpy seed, id uuid5), hồ sơ `ml` (63 ngày, 159 Người thuê) và `report` (21 ngày, 80 Người thuê); kiểu Người thuê gài sẵn, hao pin theo km, Sự kiện lái, Báo hỏng theo km và Sự kiện lái từ lần bảo trì gần nhất, bảo trì, đổ xe khi đỗ, 10 tình huống bất thường ở tuần cuối.
- [x] Bảng `hist_renter`, `hist_vehicle`, `hist_trip`, `hist_driving_event`, `hist_damage_report`, `hist_maintenance` (`app/ml/history_models.py`, migration `0021`); chỉ trỏ tới `vehicle`, `station`, `tariff`.
- [x] `app/seed/history_db.py` + lệnh `seed-history [--profile ml|report] [--seed] [--end]`: ghi đè trong một transaction, khóa tư vấn, báo lỗi rõ khi thiếu danh mục; Bảng giá chọn theo `effective_from` lúc bắt đầu Chuyến.
- [x] `app/ml/data.py`: `HistoryFrames` là cửa đọc duy nhất của mô hình; đọc từ CSDL hoặc từ bộ sinh trong bộ nhớ.
- [x] `app/ml/features.py`: đặc trưng FR-49 (mã yếu tố = tên đặc trưng, kèm chữ tiếng Việt) và FR-51.
- [x] `app/ml/models/`: bản đầu của năm mô hình, mỗi mô hình có `fit` và `evaluate` (tập kiểm thử 7 ngày cuối, mốc đơn giản bắt buộc): hồi quy tuyến tính (range), Isolation Forest (anomaly), hồi quy logistic + yếu tố đóng góp (risk), gradient boosting Poisson (forecast), K-means chọn k theo silhouette + tên gợi ý (cluster).
- [x] `app/ml/store.py`: `<ML_MODELS_DIR>/<mô hình>/<run_id>.joblib`, ghi tệp tạm rồi thay.
- [x] `app/ml/runner.py`: `run_model` ghi `running`, huấn luyện trong `ProcessPoolExecutor` (spawn), ghi `succeeded` kèm chỉ số hoặc `failed` kèm lý do; upsert theo `run_id`.
- [x] `app/jobs/registry.py`: `AsyncIOScheduler`, job `ml.range.train`, `ml.anomaly.train`, `ml.risk.run`, `ml.forecast.run` (hằng ngày, `ML_DAILY_AT`), `ml.cluster.run` (hằng tuần, `ML_WEEKLY_DAY`), `max_instances=1`, `coalesce=True`, `run_id` theo chu kỳ giờ Việt Nam; bật trong lifespan khi `SCHEDULER_ENABLED=true`.
- [x] `uv run python -m app.ml.eval <mô hình|all> [--source seed|db] [--seed] [--end] [--no-db]`: bảng có cột mốc, seed cố định, ghi `model_run` kind `eval`.
- [x] `docs/du-lieu-lich-su-hoc-may.md`: luật sinh, bảng kết quả, rủi ro "mô hình học lại đúng luật gài sẵn", chỗ nối khi có dữ liệu thật.
- [x] README backend, `.env.example`, compose (volume `ml-models`, `SCHEDULER_ENABLED` cho `api`), `.gitignore` `backend/models/`.

## AC

1. `seed-history` hồ sơ `ml` sinh khoảng 6.000 Chuyến có Sự kiện lái, hao pin theo quãng đường cho Xe điện, Báo hỏng tăng theo km và Sự kiện lái (kể cả đổ xe khi đỗ) kể từ lần bảo trì gần nhất.
2. Ba kiểu gài sẵn mỗi kiểu ≥ 20 người, ai cũng ≥ 3 Chuyến trong 30 ngày; thêm kiểu 3 người rơi vào nhóm < 5 người ("Khác").
3. Cùng seed, cùng ngày kết thúc thì ra cùng dữ liệu; luật sinh ghi ở `docs/`.
4. `model_run` + `models/<mô hình>/<run_id>.joblib`; huấn luyện trong `ProcessPoolExecutor`, `/health` trả ≤ 200 ms trong lúc học.
5. Năm job đăng ký với `max_instances=1`, `coalesce=True`; chạy lại cùng chu kỳ chỉ ghi đè một dòng.
6. `python -m app.ml.eval <mô hình>` in bảng kèm mốc đơn giản, seed cố định; năm mô hình đạt mục tiêu trên bộ số mặc định (range 6,1% ≤ 20%; anomaly 10/10; risk 6 > mốc 4; forecast MAPE 17,8% < mốc 22,2%; cluster 100%).

## Verification

- `uv run pytest -q tests/test_ml_history.py tests/test_ml_models.py tests/test_ml_jobs.py tests/test_migrations.py` (26 test mới; cả bộ 203 passed).
- `uv run python -m app.ml.eval all --no-db` in năm bảng, dòng cuối mỗi bảng "Đạt mọi mục tiêu: có".
- Trên CSDL đã `seed-catalog`: `uv run python -m app.cli seed-history` rồi `uv run python -m app.ml.eval risk --source db`.

## Hoãn và lệch

- AC gốc ghi "sinh Chuyến qua service miền với đồng hồ giả". Service Chuyến (Epic 4) đang làm song song nên bộ sinh không gọi service đó; nó dùng chung hàm Cước `compute_fare`, danh mục và trọng số Điểm lái của `settings_registry`, ghi vào bảng `hist_*` riêng. Khi gộp, nối bảng thật trong `app/ml/data.py` (`load_frames`), mô hình không phải sửa.
- Bảng kết quả D15 `failure_risk`, D16 `demand_forecast`, D17 `behavior_cluster`/`cluster_member` và API "Chạy lại" thuộc 11.5–11.7. Job ở đây đã tính sẵn kết quả trong tệp joblib (`scores`, `forecast`, `centers`/`members`) để các story đó ghi bảng.
- Nguy cơ hỏng đạt trên bộ số mặc định nhưng chỉ 6/9 khi đổi seed hoặc ngày kết thúc (ba lần còn lại bằng hoặc kém luật N km một Xe). Story 11.5 chọn mô hình và cách chấm ổn định hơn (ví dụ trung bình nhiều mốc chụp), ghi memlog.
- Thuật toán dự báo, hồi quy quãng đường, cách tính yếu tố đóng góp: bản đầu chọn theo kết quả đánh giá ở đây; 11.3, 11.5, 11.6 chốt và ghi memlog.
- MAPE dự báo tính trên ô có ≥ 5 lượt thật (ô ít lượt làm phần trăm vô nghĩa), kèm WAPE trên mọi ô. 11.6 chốt định nghĩa nếu cần khác.
- Chu kỳ job lấy từ `.env` theo giờ trong ngày (`ML_DAILY_AT`, `ML_WEEKLY_DAY`); chưa có hồ sơ demo chạy theo phút.
