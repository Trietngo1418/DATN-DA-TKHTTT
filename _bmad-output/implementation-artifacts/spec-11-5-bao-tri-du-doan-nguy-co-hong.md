# Spec 11.5: Bảo trì dự đoán, danh sách Nguy cơ hỏng

`ui: true` (phần backend và API ở đây; màn QT-08 do agent quản trị dựng). Phủ FR-49, một phần FR-25; UC35; AD-22, AD-23.

## Intent

Đầu ca, Nhân viên vận hành mở danh sách Xe xếp theo Nguy cơ hỏng trong 7 ngày, mỗi Xe có 1–3 yếu tố bằng chữ tiếng Việt. Quản trị viên bấm "Chạy lại" để chấm ngay. Mô hình phải ổn định hơn bản đầu ở 11.1, bản đó chỉ đạt 6/9 khi đổi seed.

## Tasks

- [x] `app/ml/models/risk.py`: hồi quy logistic cân lớp với **hệ số không âm** (`NonNegativeLogit`, L-BFGS-B có cận), đánh giá **cuốn chiếu** trung bình 7 mốc 0 giờ liên tiếp, mỗi mốc chỉ học từ nhãn đã kết thúc trước mốc. `fit` trả `outputs` gồm mọi Xe, Nguy cơ, 1–3 yếu tố và giá trị đặc trưng.
- [x] Yếu tố đóng góp = hệ số × giá trị chuẩn hóa, lấy 1–3 yếu tố dương lớn nhất. Mã yếu tố là tên đặc trưng; chữ và đơn vị nằm ở `app/ml/factors.py`, tệp này không nạp pandas.
- [x] Bảng D15 `failure_risk` (`app/ml/results.py`, migration `0070`, `down_revision = "0016"`): khóa (`run_id`, `vehicle_id`), `rank`, `risk` ∈ [0, 1], `top_factors`, `features`.
- [x] `runner.run_model` ghi bảng kết quả qua `PUBLISHERS` trong cùng giao dịch với lúc `model_run` thành `succeeded`. Chạy lại cùng `run_id` thì xóa rồi ghi lại.
- [x] `app/ml/manual.py`: chạy tay ghi dòng `running` trước, chạy nền trên cùng engine, mỗi mô hình một lần cùng lúc (409 `ML_RUN_IN_PROGRESS`, giữ chỗ trước mọi `await` nên hai lần bấm cùng lúc cũng chỉ chạy một).
- [x] Sau review: màn hình đọc lần chạy thành công mới nhất **đã ghi bảng** và bỏ qua dòng `eval`. Học xong mà ghi bảng lỗi thì lần chạy thành `failed`, lỗi CSDL chỉ ghi tên lỗi. Tắt app giữa lúc học thì ghi `failed`. Dòng `running` quá 30 phút thì API báo `failed` (chỉ suy ra khi đọc). Pool học máy luôn đóng khi tắt app. Ghi 0 dòng khớp danh mục thì coi là lỗi. Yếu tố dự phòng của Xe Nguy cơ thấp là hệ số × giá trị gốc.
- [x] `app/ml/api.py`: `GET /staff/failure-risk`, `POST /staff/failure-risk/runs` (202), `GET /staff/ml/runs/{run_id}`; thêm router vào `main.py` (chỉ thêm dòng).
- [x] Tài liệu: README backend, `docs/du-lieu-lich-su-hoc-may.md` (bảng kết quả), memlog kiến trúc (cách tính yếu tố, lý do chọn mô hình).

## AC

1. Job `ml.risk.run` hoặc nút "Chạy lại" ghi `failure_risk` đủ 50 Xe. Mỗi Xe có Nguy cơ và 1–3 yếu tố, mã nằm trong `RISK_FEATURES`.
2. `GET /staff/failure-risk` xếp giảm dần, yếu tố có chữ tiếng Việt, đơn vị và giá trị. Trả lần chạy thành công mới nhất kèm `data_end` và chỉ số đánh giá. Chưa có lần chạy thì `run_id = null`, `items = []`.
3. Xe chạy nhiều km và Xe bị dùng mạnh (đổ nhiều) nằm trong 10 Xe đầu. Trạng thái Xe không đổi sau khi chấm, vì hệ thống không tự chuyển bảo trì.
4. Nhân viên vận hành xem được. Chỉ Quản trị viên chạy lại được: token Nhân viên vận hành nhận 403, token Người thuê gọi danh sách nhận 403.
5. Script đánh giá: trung bình 7 mốc là 5,71 Xe hỏng thật trong 10 Xe đầu, luật N km được 4,14, tỉ lệ nền 28%, có ghi trong bảng. Trên 12 tổ hợp seed × ngày kết thúc, mô hình đạt 12/12.

## Verification

- `uv run pytest -q tests/test_ml_risk_api.py tests/test_ml_models.py tests/test_ml_jobs.py tests/test_migrations.py`
- `uv run python -m app.ml.eval risk --no-db`: bảng có cột mốc và tỉ lệ nền, dòng cuối là "Đạt mọi mục tiêu: có".
- Trên CSDL đã `seed-catalog` và `seed-history`, chạy với token Quản trị viên: `POST /api/v1/staff/failure-risk/runs`, hỏi `GET /api/v1/staff/ml/runs/{run_id}` tới khi trả `succeeded`, rồi gọi `GET /api/v1/staff/failure-risk`.

## Hoãn và lệch

- Màn QT-08 và lượt review thẩm mỹ thuộc agent quản trị (`web/src/routes/admin/**`). API đã trả đủ dữ liệu cho màn: chữ yếu tố, đơn vị, trạng thái Xe, `running_run_id` để hiện "đang chạy lại".
- Nút "chuyển bảo trì" trên danh sách (FR-25) gọi endpoint chuyển trạng thái của story 5.3. Ở 71cae4e chưa có endpoint này nên màn sẽ nối sau khi gộp.
- Không có quyền riêng cho "chạy lại mô hình". Hiện dùng `forecast.view` + `settings.manage`, tức chỉ Quản trị viên. Nếu muốn quyền riêng (ví dụ `ml.run`) thì thêm vào `core/permissions.py` khi gộp.
- Mô hình chấm tại cuối lịch sử `hist_*`, không chấm tại "bây giờ" (`data_end` ghi rõ mốc này). Khi có Chuyến, Sự kiện lái và Báo hỏng thật, nối bảng thật trong `app/ml/data.py`.
- Lần chạy tay chỉ chặn trùng trong một tiến trình `api` (bộ nhớ). Job theo lịch và lần chạy tay có thể chạy cùng lúc; tiến trình học máy chỉ có một worker nên hai lần học vẫn nối đuôi nhau.
