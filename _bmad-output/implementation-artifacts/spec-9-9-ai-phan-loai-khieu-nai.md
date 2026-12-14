# Spec 9.9: AI phân loại và tóm tắt khiếu nại

Phủ FR-50, NFR-20; UC22; AD-20, AD-21. Phần backend. Khối loại và tóm tắt trên màn QT-17, QT-18 thuộc agent web quản trị (đọc `ai_category`, `ai_summary` qua `GET /staff/complaints`).

## Intent

Mỗi khiếu nại có sẵn loại gợi ý và tóm tắt 2–3 câu, dựng từ nội dung khiếu nại và dữ liệu của đúng Chuyến đó. Quản trị viên duyệt nhanh hơn nhưng vẫn tự quyết hoàn tiền. AI lỗi không chặn gì.

## Tasks

- [x] `backend/app/modules/wallet/complaint_ai.py`:
  - Nghe `wallet.complaint_submitted` (sự kiện nội bộ phát sau commit của `complaints.submit`); mỗi khiếu nại một task nền.
  - Giao dịch đọc: nội dung và `TripFacts` của đúng Chuyến (loại xe, giờ, phút, quãng đường, Cước, Lệch tuyến). Báo hỏng chỉ lấy phiếu gắn Chuyến đó và gửi trong khoảng bắt đầu, kết thúc; tối đa 5 phiếu, mỗi lời mô tả cắt còn 300 ký tự. Không gửi mã người dùng, email hay Chuyến khác.
  - Gọi `LlmPort.triage_complaint` ngoài giao dịch (≤ 10 giây).
  - Giao dịch ghi riêng (khóa dòng, kiểm lại): `ai_category`, `ai_summary`. `category` chỉ nhận loại AI khi còn `unclassified` và khiếu nại còn chờ duyệt. Quản trị viên chọn loại hay quyết định trong lúc AI đang chấm thì giữ của người.
  - AI lỗi hay sai schema: giữ `unclassified`, không tóm tắt, ghi một dòng log không có nội dung.
  - Khiếu nại đã có tóm tắt thì bỏ qua (chạy lại không đè).
- [x] `app/main.py`: `complaint_ai.install()` trong lifespan, hủy và dừng task khi app tắt.
- [x] Lọc theo loại, đổi loại bằng tay (giữ `ai_category`) và quyết định hoàn tiền đã có từ story 8.4; test ở đây kiểm cùng luồng.
- [x] Script đánh giá 30 khiếu nại mẫu (`app/ml/eval/llm.py --task complaint`) đã có từ story 9.1: tỉ lệ đúng, kiểm mọi con số trong tóm tắt có trong dữ liệu Chuyến hoặc lời khiếu nại, ghi `model_run`.

## AC

1. Người thuê gửi "xe hỏng phanh giữa đường nên phải dắt về" cho Chuyến có Báo hỏng "Phanh sau bị kẹt": trong ≤ 10 giây phiếu có loại "Xe hỏng giữa Chuyến", tóm tắt nêu Báo hỏng đó cùng số phút, Cước của đúng Chuyến; không nêu gì của Chuyến khác.
2. Lọc `?category=broken_mid_trip` ra phiếu. Quản trị viên đổi loại: `category` mới được lưu, `ai_category` giữ nguyên.
3. Danh sách khiếu nại của Người thuê không có trường `ai_*` (AD-21).
4. AI lỗi thì `unclassified`, không tóm tắt. Quản trị viên chọn loại trước khi AI xong thì giữ loại của người.
5. Script đánh giá: ≥ 70% đúng và không tóm tắt nào có số lạ; với `FakeLlm` đạt 30/30.

## Verification

- `cd backend && uv run pytest -q tests/test_complaint_ai.py tests/test_complaints.py tests/test_ml_eval_llm.py`
- `uv run python -m app.ml.eval.llm --task complaint` (có `ANTHROPIC_API_KEY` thì chấm bằng model thật, ghi `model_run`)

## Hoãn và lệch

- Khối loại và tóm tắt trên màn xử lý khiếu nại, cùng review giám đốc thẩm mỹ, thuộc agent web quản trị (không sửa `web/src/routes/admin/**`).
- `TripFacts.estimated_fare` để trống: Chuyến chưa lưu Cước ước tính lúc chọn điểm đến. Khi trips lưu số này thì điền ở `trip_facts`.
- Tiến trình chết giữa chừng thì khiếu nại giữ "chưa phân loại"; chưa có job quét lại (Quản trị viên tự chọn loại).
- `PATCH /staff/complaints/{id}` vẫn nhận `unclassified` (schema của story 8.4). Quản trị viên chủ động đặt lại `unclassified` trước khi AI xong thì loại AI được gán. Muốn chặn thì bỏ giá trị này khỏi `ComplaintCategoryIn`.
- Chưa có test chạy cả lifespan để thấy handler được đăng ký (lifespan bật MQTT, cổng nội bộ); test gọi `install` trực tiếp.
