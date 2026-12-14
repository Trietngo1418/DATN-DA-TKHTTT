# Bộ mẫu đánh giá AI (story 9.1, phần 9.2)

| Tệp | Nội dung | Nhãn |
| --- | --- | --- |
| `complaints.json` | 30 khiếu nại Cước viết tay, mỗi mẫu kèm dữ liệu Chuyến (Cước tính bằng hàm Cước thật, Bảng giá sinh viên) | `label`: 6 loại khiếu nại, 5 mẫu mỗi loại |
| `chat_questions.json` | 20 câu hỏi chatbot mẫu và dữ liệu một Người thuê mẫu, dùng cho script đo độ trễ | không gán nhãn |
| `damage.csv` | 30 ảnh Báo hỏng: 5 ảnh mỗi loại lỗi | `category`, `severity` |
| `return.csv` | 30 Ảnh trả xe: 15 đạt, 15 không đạt | `label` pass/fail |
| `helmet.csv` | 30 Ảnh đội mũ: 15 có mũ, 15 không | `label` pass/fail |

Khiếu nại và câu hỏi do người làm đồ án soạn, không lấy từ nguồn ngoài.

## Ảnh tổng hợp (khi chưa có ảnh chụp)

`app/ml/eval/synth_photos.py` vẽ 30 Ảnh đội mũ và 30 Ảnh trả xe bằng Pillow theo cột `mo_ta`,
đúng tên tệp trong CSV, không tải ảnh nào từ mạng. Script đánh giá dùng bộ này khi chạy với
`--synthetic`, ghi `params.dataset = "synthetic"` vào `model_run`. Đây là hình vẽ phẳng: số đo trên
bộ này chỉ kiểm khung, chưa thay được ảnh chụp thật trong khuôn viên.

## Ảnh

Ảnh đặt ở `images/<damage|return|helmet>/` đúng tên tệp trong tệp CSV. Tên tệp mang nhãn
(`d01-tire-minor.jpg`, `r16-fail.jpg`, `h16-no.jpg`) để `FakeLlm` chấm theo tên khi demo mất
mạng; đổi tên thì sửa cả CSV. Cột `mo_ta` là cảnh cần chụp. Ảnh có người phải được người đó đồng ý.

Ưu tiên ảnh tự chụp xe thật trong khuôn viên. Ảnh lấy từ nguồn ngoài chỉ dùng ảnh có giấy phép cho
phép dùng lại (CC BY, CC BY-SA, CC0, phạm vi công cộng) và ghi đủ vào bảng dưới: tác giả, nguồn,
giấy phép, đã sửa gì (cắt, thu nhỏ).

| Tệp | Nguồn | Tác giả | Giấy phép | Chỉnh sửa |
| --- | --- | --- | --- | --- |
| (chưa có ảnh) | | | | |
