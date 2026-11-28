# Addendum – PRD Hệ thống chia sẻ xe hai bánh UEH

Nội dung chưa thuộc thân PRD nhưng cần giữ cho các giai đoạn sau. Thuật ngữ viết hoa (Loại xe, Bãi xe, Lệnh xe, Trình giả lập…) dùng theo §3 của PRD.

## Cho giai đoạn UX (bmad-ux)

- **Cảm giác sản phẩm:** đã chốt ở `DESIGN.md` và `EXPERIENCE.md` (28/11/2026).
- **Công cụ thiết kế:** người làm đồ án muốn dựng một nhóm agent có gu thẩm mỹ, kèm harness dùng được các skill thiết kế như Impeccable (đã cài trong dự án) và TasteSkill (chưa có trong danh sách skill hiện tại, cần kiểm tra lại nguồn). Đây là cách làm, không phải yêu cầu của sản phẩm.

## Ghi chú kỹ thuật (cho giai đoạn kiến trúc)

Các mục dưới đây lấy từ phần "Giả định triển khai" của `docs/yeu-cau-he-thong.md`. Trừ mục nền tảng app người thuê (đã chốt), các mục còn lại là gợi ý, chưa phải quyết định kiến trúc cuối cùng.

### Đã chốt

- **Nền tảng app người thuê (chốt 03/11/2026):** web chạy trên trình duyệt điện thoại (PWA), không dùng Flutter cho môn HTTT. Lý do:
  - dùng chung code và API với web quản trị;
  - demo chỉ cần gửi link;
  - camera (quét QR, chụp ảnh) và GPS đều dùng được qua trình duyệt.

  Lưu ý: camera và GPS trên trình duyệt chỉ hoạt động qua HTTPS (khớp NFR-13).
- **Trang mở đầu (chốt 27/11/2026):** là mặt ngoài của cùng PWA. Chưa đăng nhập thì thấy trang mở đầu, chạy cả laptop lẫn điện thoại; QR trên xe mở thẳng vào app; đăng nhập xong rẽ theo vai trò.

### Gợi ý công nghệ

- **Trình giả lập xe:** script gửi dữ liệu qua API theo chu kỳ của FR-39; sau này xe thật sẽ gọi cùng API đó. Trình giả lập cần sinh dữ liệu cho cả 3 Loại xe (xe đạp thường không có % pin) và các kịch bản bất thường cho FR-44 (đổ xe, lộ trình lạ, hao pin bất thường). Thêm từ 10/11/2026:
  - sinh Sự kiện lái trực tiếp (phanh gấp, tăng tốc gấp, đổ xe) theo kịch bản, gửi kèm bản tin như thiết bị thật; quá tốc độ do server tính từ tốc độ trong bản tin (FR-52);
  - mô phỏng hao mòn: khả năng phát sinh Báo hỏng tăng theo km và số Sự kiện lái (kể cả đổ xe) kể từ lần bảo trì gần nhất (FR-49);
  - sinh Chuyến theo 3 kiểu Người thuê gài sẵn, mỗi kiểu ≥ 20 người (đi liên cơ sở giờ cao điểm, đi ngắn trong khuôn viên, dùng cuối tuần) để kiểm tra FR-51.
  - có bảng điều khiển kịch bản cho Quản trị viên (chạy theo tuyến, tụt pin, phanh gấp, tăng tốc gấp, mất kết nối, đổ xe, di chuyển khi không có Chuyến), dùng khi demo; là một phần của Trình giả lập, không thuộc danh sách yêu cầu (PRD §4.12). Bảng này chỉ ra lệnh cho Trình giả lập, không ghi thẳng vào CSDL; Trình giả lập vẫn gửi dữ liệu qua đúng API của FR-39.
- **Thanh toán (VNPay sandbox):**
  - Đăng ký tài khoản dev tại https://pay.vnpaytest.vn/dev-registration để nhận TmnCode và HashSecret.
  - IPN (Instant Payment Notification) là request GET từ server VNPay tới server của hệ thống, nên cần URL công khai dùng HTTPS. Hệ thống phải kiểm chữ ký HMAC-SHA512 và trả JSON gồm `RspCode` và `Message`. VNPay thử lại tối đa 10 lần, mỗi lần cách nhau 5 phút.
  - Khi dev trên máy cá nhân cần tunnel (ví dụ ngrok). Số thẻ test chưa xác nhận; xem trong cổng quản lý merchant sandbox sau khi đăng ký.
- **Tìm đường:** OSRM hoặc OpenRouteService, dùng profile xe đạp cho cả 3 Loại xe.
- **Bãi xe và vùng:** Bãi xe được lưu bằng tọa độ và bán kính; Vùng hoạt động và Vùng cấm đỗ được lưu bằng đa giác (PostGIS phù hợp với kiểu dữ liệu này).
- **AI:**
  - Gọi API mô hình ngôn ngữ có khả năng đọc ảnh: chatbot (FR-41), phân loại ảnh Báo hỏng (FR-42), chấm Ảnh trả xe (FR-47), chấm Ảnh đội mũ (FR-48).
  - Huấn luyện trên dữ liệu sinh từ Trình giả lập: dự báo nhu cầu (FR-43), phát hiện bất thường bằng Isolation Forest (FR-44), dự đoán quãng đường bằng hồi quy (FR-45).
  - Nên chuẩn bị sẵn bộ 30 ảnh mẫu cho mỗi loại chấm ảnh, vừa để đo NFR-21 vừa để demo.
  - Phân loại và tóm tắt khiếu nại (FR-50): gọi API mô hình ngôn ngữ kiểu few-shot, ép đầu ra JSON theo danh sách loại cố định; đầu ra sai định dạng thì để loại "khác" cho Quản trị viên chọn. Nghiên cứu US DOT (2025) cho thấy LLM few-shot đúng khoảng 80% ở nhóm lớn; Uber COTA gợi ý top-3 cho nhân viên chọn. Chuẩn bị 30 khiếu nại mẫu gán nhãn tay để đo ngưỡng trong Kiểm chứng của FR-50.
  - Bảo trì dự đoán (FR-49): cách đơn giản là bài toán phân loại "có Báo hỏng trong 7 ngày tới không" (ví dụ gradient boosting); yếu tố đóng góp lấy từ feature importance hoặc SHAP. Phương án nâng cao là mô hình sống còn (Cox, Random Survival Forest) dự đoán số ngày tới lần sửa kế tiếp, như nghiên cứu Bicing Barcelona (2024). Mốc so sánh bắt buộc theo Kiểm chứng của FR-49 là luật "kiểm tra sau mỗi N km hoặc N chuyến" (Dott Paris kiểm tra mỗi 10 chuyến).
  - Phân cụm (FR-51): chuẩn hóa đặc trưng trước khi chạy K-means, chọn k bằng silhouette như nghiên cứu Chicago (TRR 2019, 6 nhóm từ 4 biến). Tên nhóm gợi ý bằng luật trên tâm cụm (ví dụ tỉ lệ Chuyến giữa các Cơ sở cao và tỉ lệ giờ cao điểm cao thì gọi "đi liên cơ sở giờ cao điểm").
  - Sự kiện lái (FR-52): phanh gấp, tăng tốc gấp và đổ xe được phát hiện bằng ngưỡng ngay trên thiết bị, không cần học máy; quá tốc độ tính trên server từ tốc độ trong bản tin FR-39. Điểm lái tính trên server bằng công thức ở §4.3 của PRD.
- **Cảnh 3D:** React Three Fiber (three.js) + drei. Tòa nhà dựng từ footprint OpenStreetMap; xe và cây dùng model low-poly miễn phí, mỗi Loại xe một model. Tọa độ GPS được quy đổi tuyến tính sang tọa độ cảnh, lấy điểm gốc ở giữa cơ sở N. App người thuê vẫn dùng bản đồ 2D cho nhẹ; 3D chỉ là điểm nhấn nhỏ (dùng lại mô hình xe của trang mở đầu ở thẻ xe, màn mở khóa, màn kết thúc chuyến).

### Phần cứng (tham khảo, ngoài phạm vi môn HTTT)

- Thiết kế hiện có (`docs/wiring.md`) dành cho Xe điện: node ESP32 + 4G/GPS lấy nguồn từ pin xe, khóa điện qua relay mắc song song ổ khóa chìa (ESP32 khởi động lại thì xe mặc định khóa), cảm biến MPU6050 cho gia tốc và góc nghiêng.
- Xe đạp thường không có pin xe nên cần thiết bị khóa riêng có pin riêng; phần cứng này chưa được thiết kế.
- Ghi đông có giá kẹp điện thoại, để người thuê xem màn chuyến (cước tạm tính) trong lúc đi.
- Sự kiện lái trên xe thật: ESP32 đọc MPU6050 ở tần số từ khoảng 20 Hz trở lên, phát hiện phanh gấp và tăng tốc gấp theo ngưỡng gia tốc dọc, đổ xe theo góc nghiêng, rồi xếp Sự kiện lái vào hàng đợi và gửi kèm bản tin kế tiếp. Nghiên cứu phát hiện ngã cho thấy khoảng 20 Hz là đủ; See.Sense ở Helsinki ghi tới 800 mẫu/giây. Các hãng như Tier cũng chạy phần phát hiện ngay trên module IoT. Nguồn ở `research-landscape.md`.

### Việc cần quyết định ở giai đoạn kiến trúc

- **Dùng lại khung backend của DATN hay không:** thư mục dự án đã có khung backend docker-compose (EMQX, PostGIS, Redis) và kế hoạch app Flutter từ 07/2026. Giai đoạn kiến trúc cần quyết định môn HTTT có dùng lại khung backend này không.
- **Đường gửi Lệnh xe xuống xe:** MQTT qua EMQX hay cách khác. FR-24 chỉ yêu cầu trạng thái Xe đổi trong ≤ 10 giây.

## Nghiên cứu nền

Xem `research-landscape.md`: giá cho sinh viên ở các chương trình campus tại Mỹ, chỉ số tham chiếu (e-scooter khoảng 1,4–1,6 chuyến/xe/ngày, chuyến trung bình 5–14 phút), và tình hình ở Việt Nam (chưa thấy trường đại học nào có xe điện chia sẻ nội bộ).
