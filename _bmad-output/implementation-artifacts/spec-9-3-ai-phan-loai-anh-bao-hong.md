# Spec 9.3: AI phân loại ảnh Báo hỏng

Phủ FR-42, NFR-18 (≤ 10 giây), NFR-20 (sửa loại lỗi); UC32; AD-20, AD-21. Phần backend. Khối gợi ý AI "chỉ để tham khảo" trên màn QT-10 thuộc agent web quản trị (API đã trả `ai_category`, `ai_severity` từ story 7.1).

## Intent

Phiếu Báo hỏng có sẵn gợi ý loại lỗi và mức độ từ ảnh. Nhân viên xử lý nhanh hơn và vẫn sửa được khi AI đoán sai. AI lỗi không chặn Xe.

## Tasks

- [x] `backend/app/modules/maintenance/damage_ai.py`:
  - Nghe `maintenance.damage_report_created` (phát sau commit của `damage.submit`); mỗi phiếu một task nền.
  - Đọc ảnh đầu tiên của phiếu từ kho ảnh, gọi `classify_damage_photo` kèm lời mô tả, ngoài giao dịch (timeout 10 giây).
  - Giao dịch ghi riêng, khóa phiếu, kiểm lại: ghi `ai_category`, `ai_severity`. Phiếu chưa xong thì chép sang cột chính thức từng trường (loại, mức) mà chưa nhân viên nào sửa; nhận việc hay ghi chú không tính là sửa. Có chép thì ghi một dòng `damage_report_change` với `actor_id = NULL` (hệ thống). Mỗi lần ghi đổi `updated_at` và phát `maintenance.damage_report_changed` cho màn quản trị.
  - Phiếu thành "nặng, chưa xong" thì gọi `damage.on_major` (luật story 7.3): Xe vào bảo trì, Người thuê đang đi Xe đó được yêu cầu trả xe.
  - AI lỗi hay quá hạn: `ai_*` để trống ("chưa phân loại"), Xe không bị chặn. Phiếu đã có gợi ý thì bỏ qua.
  - Kho ảnh không giữ tên tệp gốc; tên gửi đi dựng từ lời mô tả để `FakeLlm` (chấm theo tên) cho kết quả có nghĩa khi demo mất mạng. Từ giả lỗi của `FakeLlm` ("lỗi", "chậm") bị bỏ khỏi tên. Model thật không nhận tên tệp.
- [x] `app/main.py`: `damage_ai.install()` trong lifespan, hủy và dừng task khi app tắt.

## AC

1. Phiếu "Lốp xẹp" (Người thuê chọn loại phanh): trong ≤ 10 giây `ai_category = tire`, `ai_severity = minor`, cột chính thức chép theo; lịch sử ghi lần chép của hệ thống.
2. Phiếu "Khung gãy, hỏng nặng": mức nặng, Xe vào bảo trì với ghi chú `damage:<id>`.
3. Nhân viên đổi loại: cột chính thức đổi, `ai_*` giữ nguyên. Nhân viên đã đặt mức trước khi AI xong: mức giữ của nhân viên, Xe không vào bảo trì theo gợi ý; loại chưa sửa vẫn chép từ AI. Nhân viên chỉ bấm nhận việc trong lúc AI chạy: AI vẫn chép, mức nặng vẫn đưa Xe vào bảo trì. Phiếu đã xong: AI chỉ ghi `ai_*`.
4. AI lỗi: `ai_*` trống, phiếu giữ loại Người thuê chọn, Xe vẫn cho thuê.
5. Người thuê không thấy cột `ai_*` (AD-21): `GET /me/cases` và `/me/cases/damage/{id}` không có khóa `ai_` ở tầng nào.

## Verification

- `cd backend && uv run pytest -q tests/test_damage_ai.py tests/test_damage_reports.py`

## Hoãn và lệch

- Script đánh giá `uv run python -m app.ml.eval.llm --task damage` đã có từ story 9.1 nhưng chưa có 30 ảnh Báo hỏng (chụp thật hay vẽ tổng hợp). Bộ vẽ `synth_photos.py` mới có Ảnh đội mũ và Ảnh trả xe; thêm cảnh Báo hỏng theo `damage.csv` là việc còn lại để đo NFR-21 cho story này.
- Khối gợi ý AI trên màn chi tiết phiếu và review giám đốc thẩm mỹ thuộc agent web quản trị (không sửa `web/src/routes/admin/**`).
- Chỉ ảnh đầu tiên của phiếu được gửi AI.
- Tiến trình chết giữa chừng thì phiếu giữ "chưa phân loại"; chưa có job quét lại.
- Lệch AD-21 cần main session quyết: `/me/cases` hiện `result.category` là cột chính thức, nên khi AI đã chép, Người thuê thấy loại AI đoán thay cho loại mình chọn. Sửa đúng là cho `damage._case` (story 7.1) hiện loại Người thuê gửi (giá trị `from` của dòng lịch sử hệ thống) hoặc thêm cột `reported_category`; chưa làm vì nằm trong mô-đun của nhóm khác.
- `damage_ai` gọi hàm nội bộ `damage._major_open`, `_emit`, `_vehicle_code`; khi gộp có thể dời phần "áp gợi ý AI" vào `damage.py` cạnh `update()`.
- Chưa có test hủy task khi app tắt; `FakeLlm` vẫn hiểu "không nặng" là nặng (chấm theo từ khóa), chỉ ảnh hưởng demo mất mạng.
