# Spec 9.1: Cổng AI dùng chung, đo độ trễ thật và bộ đánh giá

Gộp 9.1 + 9.2 (correct course 13/12/2026). `ui: false`. Phủ NFR-18 (đo), NFR-19 (khóa ở server), NFR-21 (phần chấm ảnh), FR-50 (bộ 30 khiếu nại); AD-20, AD-22, AD-32.

## Intent

Mọi lời gọi mô hình ngôn ngữ đi qua `LlmPort` (AD-20): một chỗ đặt timeout, đầu ra có cấu trúc, kết quả dự phòng theo bảng "Gọi mô hình ngôn ngữ" của spine. Không có khóa API thì tự dùng `FakeLlm`, nên demo và kiểm thử chạy được khi mất mạng. Có script đo độ trễ và script đánh giá ghi vào `model_run`.

## Tasks

- [x] `app/integrations/ai/port.py`: `LlmPort` (5 hàm), kiểu vào/ra, bảng timeout, kết quả dự phòng; lớp `GuardedLlm` gom timeout, bắt lỗi, ghi log không có nội dung.
- [x] `app/integrations/ai/anthropic_llm.py`: Anthropic SDK async, `AI_MODEL` (mặc định `claude-opus-5-5`), `output_config.effort = low`, JSON schema theo enum của `core/enums.py`, `max_retries = 0`, timeout riêng từng hàm; `stop_reason = refusal`, sai schema, hết `max_tokens` đều là lỗi. Bật server-side fallback (`fallbacks="default"`) khi `AI_FALLBACKS=default`.
- [x] `app/integrations/ai/fake.py`: `FakeLlm` tất định theo tên tệp ảnh mẫu và nội dung khiếu nại mẫu; ghi lại mọi lời gọi (kiểm NFR-19 ở story 9.8).
- [x] `get_llm()`: `AI_PROVIDER=auto|anthropic|fake`; `auto` dùng Anthropic khi có `ANTHROPIC_API_KEY`, không thì `FakeLlm`.
- [x] Prompt ở `backend/prompts/*.md`, đầu tệp có `version`; phiên bản ghi vào kết quả.
- [x] Migration `0020`: bảng `model_run` (run_id, mô hình, loại, trạng thái, nguồn, tham số, seed, chỉ số, tệp mô hình, thời điểm).
- [x] Bộ mẫu `tests/fixtures/ai/`: 30 khiếu nại gán nhãn tay kèm dữ liệu Chuyến, 20 câu hỏi chatbot, danh sách 30 ảnh mỗi loại (tên tệp mang nhãn) và `CREDITS.md`.
- [x] `python -m app.ml.eval.llm --task damage|return|helmet|complaint`: in bảng đúng/sai từng mẫu, tỉ lệ đúng, kiểm số liệu trong tóm tắt khiếu nại, ghi `model_run` kèm phiên bản prompt và model.
- [x] `python -m app.integrations.ai.latency`: 20 câu chatbot + 10 ảnh mẫu, in trung vị và p95 so với mốc 5 và 10 giây, `--memlog` ghi vào memlog kiến trúc.
- [x] README backend: cách đặt khóa, chế độ thay thế, cách chạy hai script. `.env.example` thêm biến AI.

## AC

1. `LlmPort` có `chat`, `classify_damage_photo`, `check_return_photo`, `check_helmet_photo`, `triage_complaint`; timeout 5 giây cho `chat`, 10 giây cho bốn hàm còn lại; `max_retries = 0`; enum đầu ra lấy từ `core/enums.py`; refusal hoặc sai schema trả kết quả dự phòng đúng bảng spine.
2. Kết quả ghi phiên bản prompt, model, nhà cung cấp, độ trễ; log không chứa nội dung hỏi đáp hay ảnh.
3. `AI_PROVIDER=fake` (hoặc không có khóa): cả năm hàm trả kết quả tất định.
4. Script đánh giá chạy bằng một lệnh, ghi `model_run`; với `FakeLlm` ra 100%.
5. Khóa API chỉ đọc từ biến môi trường của server; mã `web/src` không nhắc tới khóa.

## Verification

- `uv run pytest -q tests/test_ai_*.py tests/test_ml_runs.py`
- `AI_PROVIDER=fake uv run python -m app.ml.eval.llm --task complaint` in bảng 30 dòng, 100%.
- `AI_PROVIDER=fake uv run python -m app.integrations.ai.latency --allow-fake` in bảng trung vị, p95.

## Hoãn

- Đo độ trễ thật và chạy đánh giá với model thật: máy build không có `ANTHROPIC_API_KEY`. Người làm đồ án đặt khóa rồi chạy `uv run python -m app.integrations.ai.latency --memlog` và `uv run python -m app.ml.eval.llm --task <tên>`; nếu p95 của `chat` vượt 5 giây thì đo lại với `--model` khác và quyết `AI_MODEL` (cổng 3 đã chốt: chatbot đổi sang model nhanh hơn).
- 90 ảnh mẫu (30 Báo hỏng, 30 Ảnh trả xe, 30 Ảnh đội mũ): chưa có tệp ảnh. Đã có danh sách cảnh cần chụp kèm nhãn trong `tests/fixtures/ai/{damage,return,helmet}.csv` và mẫu ghi nguồn `CREDITS.md`; ảnh tự chụp xe thật là nguồn tốt nhất cho demo. Script đánh giá báo số ảnh còn thiếu và chỉ chấm ảnh đã có.
- `ChatLink` (lối mở màn từ chatbot) đặt trong `port.py`, chưa đưa vào `core/enums.py` vì thêm bộ mã là việc của spine (AD-33); story 9.8 quyết khi dựng API `/me/chat`.
