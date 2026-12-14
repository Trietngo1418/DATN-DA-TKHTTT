# Spec 9.8: Chatbot hỗ trợ người thuê

Phủ FR-41, NFR-18 (≤ 5 giây), NFR-19, NFR-20; UC45; màn NT-24; UX-DR24 (AI chậm). Dựa trên cổng AI của story 9.1 (`LlmPort.chat`, `ChatContext`, `FakeLlm`, prompt `backend/prompts/chat.md`).

## Intent

Người thuê mở Trợ giúp từ menu và hỏi về giá, cách thuê, trả xe, số dư, Nợ cước và Chuyến gần đây. Server tự lấy số liệu của chính người hỏi rồi gọi dịch vụ AI. Chatbot chỉ trả lời: không có công cụ ghi, không tạo Giao dịch hay phiếu. AI lỗi hay quá 5 giây thì màn báo "tạm bận".

## Tasks

- [x] `backend/app/modules/support/chat.py`: `POST /api/v1/me/chat` (quyền `chatbot`).
  - Đọc trong một giao dịch ngắn: Bảng giá đang hiệu lực theo loại Người thuê, số dư Ví, Nợ cước và 5 Chuyến đã kết thúc gần nhất. Đóng kết nối CSDL trước khi chờ AI.
  - `ChatContext` không có mã người dùng, email hay dữ liệu người khác.
  - Gửi kèm tối đa 6 lượt gần nhất do app giữ. Server không lưu cuộc trò chuyện.
  - Trả `{reply, link}`; `reply = null` khi AI lỗi hay quá 5 giây.
  - Mỗi Người thuê tối đa 12 câu mỗi phút (429 `CHAT_RATE_LIMITED`), vì mỗi câu là một lời gọi dịch vụ AI tính tiền.
  - Không log nội dung: cổng AI chỉ log meta, middleware không log thân request.
- [x] Màn `web/src/routes/app/Help.tsx` ở `/app/tro-giup` (mục Trợ giúp của menu):
  - Bốn câu hỏi hay gặp khi chưa hỏi gì.
  - Bong bóng hỏi và đáp; câu trả lời có lối mở màn (Ví, Bảng giá, Lịch sử chuyến, bản đồ xe, Khiếu nại và báo hỏng).
  - AI lỗi, quá 5 giây ở server, mất mạng, lỗi 5xx hay quá 8 giây ở app đều thành lượt "Chatbot đang tạm bận"; chỉ lượt cuối có nút "Hỏi lại câu này". Hỏi quá nhanh (429) hay câu không hợp lệ thì báo lỗi và trả câu hỏi về ô nhập.
  - Lượt cũ gửi kèm bỏ lượt tạm bận cùng câu hỏi của nó; adapter Anthropic còn chuẩn hóa lại để danh sách luôn bắt đầu bằng câu hỏi và xen kẽ hỏi, đáp (luật của Messages API).
  - Trình đọc màn hình chỉ nghe câu trả lời mới nhất qua một vùng `status` ẩn; tiêu điểm về danh sách lượt sau khi bấm câu hỏi hay gặp hoặc nút hỏi lại.
  - Chữ ở `web/src/copy/help.ts`, hook ở `web/src/api/chat.ts`.

## AC

1. Hỏi "Số dư của tôi bao nhiêu?" thì bot trả đúng số dư trong Ví, kèm lối mở Ví, trong ≤ 5 giây.
2. Hỏi số dư của người khác thì bot từ chối. Dữ liệu gửi tới AI (bản ghi lời gọi của `FakeLlm`) chỉ có số liệu của người đang chat, không có mã hay email của ai.
3. "Báo hỏng thế nào", "Trả xe ở đâu" được hướng dẫn kèm lối mở màn. Hỏi xong không thêm dòng Giao dịch, nhật ký hay Chuyến nào.
4. AI quá hạn thì `reply = null`, màn hiện "Chatbot đang tạm bận"; câu hỏi không có trong log.
5. Khách 401, Nhân viên 403, câu rỗng hay dài quá 500 ký tự 422, câu thứ 13 trong một phút 429.

## Verification

- `cd backend && uv run pytest -q tests/test_chatbot.py`
- `cd web && npx vitest run src/routes/app/Help.test.ts src/routes/app/helpChat.test.ts`
- `cd backend && uv run pytest -q tests/test_ai_port.py -k xen_ke` (thứ tự lượt gửi tới Anthropic)
- Chụp màn 360 px và 1366 px với API giả (đã chụp khi dựng: trạng thái trống, có trả lời, tạm bận).

## Hoãn và lệch

- Lối "Mở Khiếu nại và báo hỏng" dẫn tới `/app/ho-tro` (mục menu). Màn Báo hỏng riêng (story 7.x) chưa có route; khi có thì đổi `LINK_PATHS.damage_report` trong `Help.tsx`.
- Chatbot chưa biết Chuyến đang chạy (AC chỉ cần Chuyến gần đây). Muốn thêm thì mở rộng `ChatContext` ở cổng AI.
- Giới hạn 12 câu mỗi phút đếm trong bộ nhớ của tiến trình `api` (một worker).
- Mã lỗi `CHAT_RATE_LIMITED` có chữ riêng trong `copy/help.ts`; khi gộp có thể thêm vào `copy/errors.ts`.
- Lối vào chatbot từ màn Chuyến đang chạy (NT-10) thuộc agent dựng màn đó: chỉ cần một link tới `/app/tro-giup`.
