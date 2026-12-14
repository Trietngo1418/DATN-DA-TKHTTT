---
title: "Cổng duyệt 3 – Danh sách story và thứ tự làm"
created: 2026-11-28
updated: 2026-11-28
epics: epics.md
counts: { epics: 15, stories: 119, ui_stories: 83, fr_uncovered: 0, nfr_uncovered: 0 }
---

# Cổng duyệt 3: danh sách story và thứ tự làm

Bản epic và story đã soạn trọn ở `epics.md` (15 epic, 119 story, 83 story có giao diện) theo đúng quy trình của skill `bmad-create-epics-and-stories`. Bốn bước kiểm của skill đều qua: 55/55 FR và 24/24 NFR có story, 40/40 yêu cầu UX (UX-DR) có story, không story nào phụ thuộc story đứng sau nó, bảng chỉ tạo khi story đầu tiên cần tới. Tệp để `status: draft` cho tới khi bạn duyệt ở đây.

Trả lời nhanh: ghi "Q1 A, Q2 A, …". Nếu đồng ý cả năm khuyến nghị và thứ tự làm, chỉ cần ghi "theo khuyến nghị".

## (a) Tóm tắt epic

| Epic | Tên | Story | Có giao diện | FR phủ |
| --- | --- | --- | --- | --- |
| 1 | Nền tảng chạy bằng một lệnh | 12 | 4 | FR-55 (sổ cấu hình) |
| 2 | Tài khoản và truy cập | 7 | 6 | FR-01, 02, 03, 04, 05 |
| 3 | Xe giả lập kết nối với hệ thống | 6 | 0 | FR-39, 40 (dữ liệu cho 07, 28, 29, 30) |
| 4 | Tìm xe, thuê và trả xe, trừ Ví | 18 | 16 | FR-06, 07, 08, 09, 10, 12, 13, 15, 17, 18, 20 (hạ tầng), 35 (hàm Cước) |
| 5 | Web quản trị giám sát và điều khiển đội xe | 12 | 10 | FR-22, 23, 24, 25, 27, 31, 53 |
| 6 | Danh mục, Bảng giá, nhân viên, nhật ký, cấu hình | 7 | 7 | FR-28, 29, 30, 32, 35, 38, 55 |
| 7 | Báo hỏng và bảo trì | 4 | 4 | FR-19, 26, 10 (lý do Báo hỏng nặng) |
| 8 | Nạp tiền, khiếu nại và hoàn tiền | 7 | 6 | FR-16, 20, 21, 33, 34, 54 |
| 9 | Trợ lý AI cho chuyến đi, báo hỏng, khiếu nại | 9 | 6 | FR-41, 42, 47, 48, 50 |
| 10 | Tuyến gợi ý, Cước theo tuyến và Điểm lái | 6 | 3 | FR-11, 14, 52 |
| 11 | Học máy trên dữ liệu giả lập | 7 | 2 | FR-43, 44, 45, 49, 51 |
| 12 | Báo cáo thống kê | 5 | 5 | FR-36, 37, 43 (hiển thị), 51 (biểu đồ) |
| 13 | Giám sát 3D Cơ sở N và mô hình xe | 7 | 6 | FR-46 |
| 14 | Trang mở đầu điện ảnh | 8 | 7 | FR-06 (mặt ngoài) |
| 15 | Sẵn sàng bảo vệ, đủ 79 kiểm chứng | 4 | 1 | kiểm chứng lại toàn bộ |
| **Tổng** | | **119** | **83** | **55/55 FR, 24/24 NFR** |

Ghi chú cách chia:

- **Ba spike bắt buộc của kiến trúc có story riêng:** 1.2 (GeoAlchemy2 + asyncpg, scikit-learn + pandas), 9.1 (đo độ trễ thật của chatbot so với mốc 5 giây, trước mọi tính năng AI), 14.1 (WebGPU tối đa 2 ngày, có tiêu chí đạt).
- **Trang mở đầu 3D và mô hình xe là story riêng:** mô hình scooter điện (13.2), xe đạp điện và xe đạp (13.3), Cơ sở N (13.4), điện thoại và studio (14.2), mặt nổi A–B–N (14.3); trang mở đầu chia máy quay (14.4) và ba cụm nhịp (14.5, 14.6, 14.7). Trang mở đầu bản tĩnh (4.3) dựng sớm để có lối vào app và làm đường lùi khi không có WebGL.
- **Mỗi story có giao diện** mang cờ `ui: true` và acceptance criterion cuối "Qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng", kèm tên tệp mockup cần đối chiếu (màn chỉ có spine thì ghi `mockups/sitemap.html`).
- **Luồng tiền làm một lần:** Epic 4 tính Cước theo km thực tế (PRD §8.1 bước 1); Epic 9 và 10 chèn Ảnh đội mũ, Ảnh trả xe, Tuyến gợi ý, Điểm lái vào đúng các bước đã có mà không đổi luồng tiền.

## (b) Thứ tự làm đề xuất và mốc demo

*Cập nhật 13/12/2026: thứ tự dưới đây là bản 28/11 theo số story gốc. Sau correct course 13/12/2026, thứ tự build theo `sprint-status.yaml`: xen kẽ một đơn vị trang mở đầu (Epic 14) với một đơn vị luồng chính, story 3.7 làm trước.*

Làm tuần tự theo số epic, trong epic theo số story (mọi story chỉ dựa vào story đứng trước). Thứ tự này theo đúng "làm phần khả thi trước" của PRD §8.1: các yêu cầu Khó (FR-11, 14, 16, 30, 43, 46, 49) nằm ở cuối epic của chúng hoặc ở epic sau.

| Sau epic | Demo được gì |
| --- | --- |
| 1 | `docker compose up` trên máy mới; mở `/docs` (Swagger); trang linh kiện đúng màu, phông của DESIGN.md; bản đồ nền chạy khi tắt mạng ngoài; mở hệ thống trên điện thoại qua HTTPS (ngrok) |
| 2 | Phần tài khoản của UJ-1: Gmail bị từ chối, email trường ra đúng loại, OTP trong Mailpit, đăng nhập rẽ đúng `/app` hay `/admin`, sai 5 lần bị khóa 15 phút, quên mật khẩu với cả tài khoản nhân viên; vỏ app cài lên màn hình chính |
| 3 | 50 Xe ảo gửi bản tin vào CSDL đủ trường theo Loại xe; mã thiết bị lạ bị từ chối; gửi lệnh khóa, mở qua Swagger; tắt Trình giả lập thì lệnh thất bại ở giây 30 |
| 4 | **Luồng chính SM-2 với cả ba Loại xe:** Khách xem bản đồ và Bảng giá ở chế độ ẩn danh; quét QR in sẵn mở thẳng thẻ xe; giữ xe 10 phút; sáu lý do từ chối mở khóa; Chuyến chỉ bắt đầu khi xe xác nhận; Cước tạm tính tăng dần, nhắc 80%; ngoài bãi bị từ chối kèm bãi gần nhất; bấm kết thúc 5 lần chỉ trừ 1 lần; Nợ cước; Ví, lịch sử, lộ trình, đánh giá. Tiền vào Ví bằng lệnh CLI cho tới Epic 8 |
| 5 | UJ-4 trên bản đồ 2D: bản đồ đội xe 6 màu trạng thái trễ ≤ 10 giây; Cảnh báo "xe di chuyển khi không có Chuyến", mất kết nối, pin yếu, ra khỏi vùng; nhận việc và đóng; khóa xe đang chạy có bước hỏi lại, bấm hủy thì không có lệnh; hàng việc và dải số K1–K3; danh sách 1.000 Chuyến, Nhân viên vận hành không thấy Cước ở cả giao diện lẫn API; khóa tài khoản; bảng điều khiển Trình giả lập |
| 6 | Phần danh mục của UJ-5: thêm 5 xe tự sinh QR quét được ngay; Bảng giá có ngày hiệu lực; nhân viên mới đặt mật khẩu qua email; nhật ký ai đổi giá; màn Cấu hình (giữ xe 2 phút); vẽ Vùng cấm đỗ chặn kết thúc Chuyến |
| 7 | UJ-4 phần Báo hỏng (chưa có AI): phiếu kèm ảnh, nhận việc, đóng phiếu, người báo nhận thông báo; phiếu nặng chặn thuê, phiếu nhẹ hiện ghi chú; yêu cầu trả xe giữa Chuyến |
| 8 | UJ-1 trọn với VNPay sandbox (IPN gọi lại nhiều lần chỉ cộng một lần); UJ-3 khi chưa có AI (khiếu nại, hoàn 1.600đ, theo dõi kết quả); đủ 6 loại thông báo |
| 9 | Năm tính năng AI: ảnh không đội mũ bị từ chối mở xe đạp điện; ảnh xe đổ nghiêng gắn Cờ vi phạm rồi xác nhận vào hồ sơ; chatbot trả đúng số dư; ảnh lốp xẹp ra "Lốp"; khiếu nại tự phân loại và tóm tắt. UJ-3 và phần AI của UJ-4 chạy trọn |
| 10 | **UJ-2 trọn:** chọn Bãi tòa N1, tuyến 0,5 km, ước tính 3.500đ trước khi mở khóa, đi đúng tuyến thì km theo tuyến, Điểm lái 92 với một lần phanh gấp; đổi trọng số thì Chuyến mới 90, cũ giữ 92 |
| 11 | Năm mô hình học máy chạy theo lịch, mỗi mô hình có bảng đánh giá thắng mốc đơn giản; màn Nguy cơ hỏng (đầu ca của Hùng); quãng đường còn đi được từ mô hình; Cảnh báo xe đổ trong ≤ 1 phút |
| 12 | **UJ-5 trọn:** tab Vận hành có dự báo và khối "Trước cao điểm"; tab Doanh thu; tab Nhóm hành vi; xuất Excel |
| 13 | UJ-4 trên cảnh 3D: 50 Xe ≥ 30 FPS, bấm xe khóa từ panel, panel bãi, cảnh báo cột sáng đỏ; xe 3D trong thẻ xe của app |
| 14 | Trang mở đầu điện ảnh bảy nhịp, khổ 1440 và 390, đường lùi không WebGL |
| 15 | `scripts/trace.py` báo 79/79; bảng hiệu năng; bảng kết quả AI và học máy cho báo cáo; kịch bản demo trên máy mới và điện thoại thật |

**Việc người làm đồ án nên làm song song từ bây giờ** (không phải story, nhưng story phụ thuộc):

1. Đăng ký ngrok dev domain (story 1.11) và tài khoản VNPay merchant sandbox để lấy TmnCode, HashSecret, đặt IPN URL (story 8.2, 8.3). Xem Q3.
2. Gom 30 ảnh mẫu cho mỗi loại chấm ảnh (Báo hỏng, Ảnh trả xe, Ảnh đội mũ) và 30 khiếu nại mẫu, có nguồn rõ ràng (story 9.2).
3. In thử vài mã QR dán lên xe khi đã có tên miền cố định (story 4.8, 6.1).

## (c) Bảng truy vết FR/NFR → story

Story in đậm là story chịu trách nhiệm kiểm chứng chính (gắn marker `req` của yêu cầu); các story còn lại dựng một phần hoặc dùng lại.

*Cập nhật 13/12/2026 (correct course, `sprint-change-proposal-2026-12-13.md` mục 4.7): 119 story gộp theo cách 1 còn 88 mục trong `epics.md`. Cột cuối ghi số đơn vị sau khi gộp; đơn vị gộp giữ số của story đầu. Thêm story 3.7 (Bãi ký túc xá) và 14.9–14.16 (trang mở đầu làm lại lần năm); 14.1 đóng không làm; 4.3 và 14.8 gộp vào 14.16; 4.4 chia thành phần Khách (đã xong) và phần Người thuê (4.5).*

**FR chưa phủ: 0. NFR chưa phủ: 0.**

| Mã | Yêu cầu (tóm tắt) | Story (số gốc 28/11) | Đơn vị sau gộp (13/12/2026) |
| --- | --- | --- | --- |
| FR-01 | Đăng ký email UEH, gán loại | **2.2** | **2.2** |
| FR-02 | Kích hoạt OTP | **2.3** | **2.2** |
| FR-03 | Đăng nhập, đăng xuất | **2.4** | **2.4** |
| FR-04 | Quên, đặt lại mật khẩu | **2.5** | **2.4** |
| FR-05 | Hồ sơ, đổi mật khẩu | **2.7**, 5.1 | **2.6**, 5.1 |
| FR-06 | Khách xem bản đồ, Bảng giá | 4.1, 4.3, **4.4**, **4.5**, 14.5, 14.7 | 4.1, **4.4**, **4.5**, 14.5, 14.7, 14.13, 14.15, 14.16 |
| FR-07 | Bản đồ Xe, lọc Loại xe, thẻ xe | 3.1, **4.4**, 11.3 | 3.1, 3.7, **4.4**, **4.5**, 11.3 |
| FR-08 | Đặt giữ 10 phút | **4.6** | **4.6** |
| FR-09 | Mở khóa QR hoặc mã xe | 4.8, **4.9** | **4.8** |
| FR-10 | Sáu lý do từ chối mở khóa | **4.7**, 5.11, 7.3 | **4.6**, 5.11, 7.3 |
| FR-11 | Điểm đến, Tuyến gợi ý, Cước ước tính | 10.1, **10.2**, 11.3 | **10.1**, 11.3 |
| FR-12 | Chuyến đang chạy, nhắc 80% | **4.11** | **4.10** |
| FR-13 | Kết thúc trong bán kính bãi, khóa, trừ Ví | 4.12, **4.13**, 4.14, 6.7 | **4.12**, 4.14, 6.2 |
| FR-14 | Cước theo Tuyến gợi ý, Lệch tuyến | 10.1, **10.3** | 10.1, **10.3** |
| FR-15 | Đánh giá Chuyến | 4.15, **5.10** | 4.14, **5.9** |
| FR-16 | Nạp VNPay sandbox | 8.2, **8.3** | **8.2** |
| FR-17 | Số dư, lịch sử Giao dịch | 4.2, **4.16** | 4.2, **4.16** |
| FR-18 | Lịch sử Chuyến, lộ trình | **4.17** | **4.16** |
| FR-19 | Báo hỏng kèm ảnh | 7.1, **7.2** | **7.1** |
| FR-20 | Sáu loại thông báo, chuông | 4.10, 4.11, 4.13, 7.2, 7.4, 8.5, **8.7** | 4.10, 4.12, 7.1, 7.3, 8.4, **8.6** |
| FR-21 | Gửi khiếu nại Cước | **8.4** | **8.4** |
| FR-22 | Bản đồ đội xe 2D | **5.2** | **5.1** |
| FR-23 | Danh sách, chi tiết Xe | **5.8**, 7.2 | **5.8**, 7.1 |
| FR-24 | Lệnh từ xa, bước hỏi lại | **5.3**, 13.6 | **5.3**, 13.5 |
| FR-25 | Vào, ra bảo trì | **5.4**, 7.3, 11.5, 13.6 | **5.3**, 7.3, 11.5, 13.5 |
| FR-26 | Xử lý Báo hỏng, chặn thuê, yêu cầu trả xe | 7.2, **7.3**, **7.4** | 7.1, **7.3** |
| FR-27 | Cảnh báo theo ngưỡng, quy trình | 3.6, **5.5**, **5.6**, 6.7, 13.6 | 3.5, **5.5**, 6.2, 13.5 |
| FR-28 | Quản lý Xe, sinh QR, Mã thiết bị | 3.1, **6.1** | 3.1, **5.8** |
| FR-29 | Quản lý Bãi xe | 3.1, **6.2** | 3.1, 3.7, **6.2** |
| FR-30 | Vẽ vùng, chặn đỗ | 3.1, 5.5, **6.7** | 3.1, 3.7, 5.5, **6.2** |
| FR-31 | Tra cứu Người thuê, Khóa tài khoản | **5.11**, 9.6, 10.6 | **5.11**, 9.5, 10.4 |
| FR-32 | Tài khoản nhân viên | **6.4** | **6.4** |
| FR-33 | Nạp, hoàn thủ công | **8.1** | **8.1** |
| FR-34 | Duyệt khiếu nại, hoàn tiền | **8.5** | **8.4** |
| FR-35 | Bảng giá có ngày hiệu lực | 4.1, 4.5, **6.3** | 4.1, 4.5, **6.3** |
| FR-36 | Dashboard thống kê | 5.9, **12.1**, **12.3** | 5.9, **12.1**, **12.3** |
| FR-37 | Xuất Excel | 5.9, **12.4** | 5.9, **12.3** |
| FR-38 | Nhật ký thao tác | **6.5** | **6.5** |
| FR-39 | Nhận bản tin thiết bị | **3.3**, **3.4** | **3.2**, **3.4** |
| FR-40 | Lệnh xe 30 giây | **3.5**, 4.9, 4.13, 5.3 | **3.5**, 4.8, 4.12, 5.3 |
| FR-41 | Chatbot | **9.8** | **9.8** |
| FR-42 | AI phân loại ảnh Báo hỏng | **9.3** | **9.3** |
| FR-43 | Dự báo lượt thuê | 11.1, **11.6**, **12.2**, 15.4 | 11.1, **11.6**, **12.1**, 15.3 |
| FR-44 | Phát hiện bất thường | 3.6, 11.1, **11.4**, 15.4 | 3.5, 11.1, **11.3**, 15.3 |
| FR-45 | Dự đoán quãng đường còn đi được | 11.1, **11.3**, 15.4 | 11.1, **11.3**, 15.3 |
| FR-46 | Cảnh 3D Cơ sở N | 13.4, **13.5**, **13.6** | 13.4, **13.5**, 14.9, 14.10 |
| FR-47 | Ảnh trả xe, Cờ vi phạm | **9.5**, **9.6** | **9.5** |
| FR-48 | Ảnh đội mũ | **9.4** | **9.4** |
| FR-49 | Bảo trì dự đoán | 11.1, **11.5**, 15.4 | 11.1, **11.5**, 15.3 |
| FR-50 | Phân loại, tóm tắt khiếu nại | 9.2, **9.9**, 15.4 | 9.1, **9.9**, 15.3 |
| FR-51 | Nhóm hành vi | 11.1, **11.7**, **12.5**, 15.4 | 11.1, **11.7**, **12.5**, 15.3 |
| FR-52 | Sự kiện lái, Điểm lái | 3.6, **10.4**, **10.5**, **10.6**, 11.1 | 3.5, **10.4**, 11.1 |
| FR-53 | Danh sách, chi tiết Chuyến bên quản trị | **5.10**, 9.6, 10.6 | **5.9**, 9.5, 10.4 |
| FR-54 | Theo dõi khiếu nại và Báo hỏng | **8.6** | **8.6** |
| FR-55 | Cấu hình hệ thống | 1.4, 2.3, 2.4, 3.3, 4.6, 5.5, **6.6**, 10.4, 10.5 | 1.4, 2.2, 2.4, 3.2, 4.6, 5.5, **6.5**, 10.4 |
| NFR-01 | 360 px, toàn tiếng Việt | 1.6, 4.4, 14.8, **15.2** | 1.6, 4.4, 4.5, 14.16, **15.1** |
| NFR-02 | ≤ 3 thao tác (xe đạp điện ≤ 4) | 4.8, 4.9, 9.4, 10.2, **15.2** | 4.8, 9.4, 10.1, **15.1** |
| NFR-03 | Thuê, trả ≤ 2 giây | 4.9, 4.13, **15.1** | 4.8, 4.12, **15.1** |
| NFR-04 | Ví không âm, trừ và cộng một lần | 4.2, **4.13**, 4.14, 8.1, **8.2** | 4.2, **4.12**, 4.14, 8.1, **8.2** |
| NFR-05 | Đồng ý điều khoản, chỉ dữ liệu của mình | 2.1, **2.2**, 4.17 | 2.1, **2.2**, 4.16 |
| NFR-06 | Khóa đăng nhập 15 phút | **2.4** | **2.4** |
| NFR-07 | Vị trí trễ ≤ 10 giây | **5.2**, 13.5, 15.1 | **5.1**, 13.5, 15.1 |
| NFR-08 | Dashboard ≤ 3 giây | 5.9, **12.1**, 12.3, 15.1 | 5.9, **12.1**, 12.3, 15.1 |
| NFR-09 | Phân quyền ở API (403) | **2.1**, 5.1, **6.3**, **12.1**, 12.3 | **2.1**, 5.1, **6.3**, **12.1**, 12.3 |
| NFR-10 | Nhật ký không sửa, xóa được | 1.4, 5.11, 6.3, 6.4, **6.5**, 6.6, 8.1, 8.5 | 1.4, 5.11, 6.3, 6.4, **6.5**, 8.1, 8.4 |
| NFR-11 | Laptop 1366, phân trang | 5.1, 5.8, 5.9, **5.10**, 6.5, 7.2 | 5.1, 5.8, **5.9**, 6.5, 7.1 |
| NFR-12 | bcrypt | **2.1** | **2.1** |
| NFR-13 | HTTPS | **1.11**, 15.2 | **1.11**, 15.1 |
| NFR-14 | Mã thiết bị riêng | **3.2** | **3.2** |
| NFR-15 | Sao lưu, khôi phục | **1.12** | **1.11** |
| NFR-16 | Docker compose một lệnh | **1.1**, 15.3 | **1.1**, 15.3 |
| NFR-17 | Swagger | **1.3**, 15.3 | **1.3**, 15.3 |
| NFR-18 | Chatbot ≤ 5 giây, chấm ảnh ≤ 10 giây | 9.1, 9.3, 9.4, 9.5, 9.8, **15.1** | 9.1, 9.3, 9.4, 9.5, 9.8, **15.1** |
| NFR-19 | Chatbot chỉ dữ liệu người chat, khóa ở server | 9.1, **9.8** | 9.1, **9.8** |
| NFR-20 | AI chỉ là gợi ý | 9.3, 9.4, **9.6**, 9.8, 9.9 | 9.3, 9.4, **9.5**, 9.8, 9.9 |
| NFR-21 | MAPE ≤ 30%, chấm ảnh ≥ 70% | 9.2, 9.3, 9.4, 9.5, 11.2, 11.6, **15.4** | 9.1, 9.3, 9.4, 9.5, 11.1, 11.6, **15.3** |
| NFR-22 | Bất thường ≥ 8/10, quãng đường ≤ 20% | 11.2, 11.3, 11.4, **15.4** | 11.1, 11.3, **15.3** |
| NFR-23 | 3D ≥ 30 FPS, tải ≤ 5 giây | 13.1, **13.5**, 15.1 | 13.1, **13.5**, 14.10, 15.1 |
| NFR-24 | Quyền xem và hạn lưu ảnh | 7.1, 9.4, 9.5, **9.7** | 7.1, 9.4, **9.5** |

Yêu cầu UX: UX-DR1 tới UX-DR40 (rút từ DESIGN.md, EXPERIENCE.md) đều có ít nhất một story; story ghi ở dòng **Phủ:** của từng story trong `epics.md`. Sáu hành trình UJ-1 tới UJ-5 có mốc chạy trọn ở bảng (b) và kịch bản demo ở story 15.3.

## (d) Câu hỏi cho cổng 3

### Q1. Model AI nếu chatbot không đạt 5 giây (story 9.1)

Spine đặt model mặc định `claude-opus-5-5` với effort thấp và ghi rủi ro trượt mốc 5 giây của NFR-18 (Câu hỏi mở 4). Story 9.1 đo độ trễ thật trước khi dựng tính năng AI.

| Lựa chọn | Ý nghĩa |
| --- | --- |
| **A. Cho story 9.1 tự chọn model theo số đo** | Chọn model nhanh nhất mà vẫn đạt cả mốc thời gian (NFR-18) lẫn ngưỡng đúng ≥ 70% của bộ mẫu (story 9.2); có thể dùng model khác nhau cho chatbot và cho chấm ảnh; ghi số đo và lý do vào memlog, không dừng lại hỏi |
| B. Giữ `claude-opus-5-5` cho mọi hàm | Chất lượng cao nhất, nhưng nếu chatbot trượt 5 giây thì NFR-18 bị trừ điểm; chi phí cao hơn mức "vài chục nghìn đồng" ở PRD §6 |
| C. Dừng lại hỏi sau khi đo | An toàn hơn về quyết định, nhưng chặn cả Epic 9 cho tới khi bạn trả lời |

**Khuyến nghị: A.** Mốc 5 giây và ngưỡng 70% là cam kết chấm điểm; số đo là căn cứ khách quan nhất, và đổi model chỉ là đổi biến `AI_MODEL`.

### Q2. Bảng giá mẫu, cách làm tròn và tốc độ giới hạn (story 4.1, 10.4)

PRD §11 câu 2 chưa có Bảng giá mẫu; AD-13 giả định cách làm tròn; tốc độ giới hạn theo Loại xe ở mục Deferred chưa chốt số. Story 4.1 và 10.4 cần các số này để kiểm thử "khớp tính tay".

| Lựa chọn | Ý nghĩa |
| --- | --- |
| **A. Dùng số ví dụ khớp UX** | Sinh viên: scooter điện 2.000đ mở khóa + 500đ/phút + 1.000đ/km (khớp "3.500đ · 2 phút · 0,5 km"); xe đạp điện 1.000đ + 400đ/phút + 800đ/km; xe đạp 500đ + 200đ/phút + 500đ/km (khớp "Mở khóa từ 500đ"). Giảng viên/Nhân viên cao hơn khoảng 20%. Làm tròn theo AD-13 (phút làm tròn lên, phần km làm tròn tới đồng, không làm tròn tổng). Tốc độ giới hạn: scooter điện 15 km/h trong khuôn viên, xe đạp điện 25 km/h, xe đạp 25 km/h. Mọi số ghi "giá ví dụ" và sửa được ở màn Bảng giá và màn Cấu hình |
| B. Bạn đưa bảng giá riêng | Đúng ý bạn hơn, nhưng story 4.1 chờ số liệu |
| C. Miễn phí chuyến ngắn cho sinh viên | Giống một số trường ở Mỹ (PRD §11), nhưng thêm luật chưa có trong FR-35, dễ thành yêu cầu mới |

**Khuyến nghị: A.** Các số khớp chữ đã chốt trên trang mở đầu và màn mẫu, nên không phải sửa lại UX; đổi sau chỉ là thêm dòng Bảng giá mới.

### Q3. Tài khoản ngoài cần đăng ký trước (story 1.11, 8.2, 8.3)

Ba thứ cần tên miền HTTPS cố định: camera và GPS trên điện thoại, IPN của VNPay (đặt cố định theo terminal ở trang merchant sandbox) và mã QR in trên xe. Đăng ký VNPay sandbox cần vài ngày để nhận TmnCode và HashSecret.

| Lựa chọn | Ý nghĩa |
| --- | --- |
| **A. Đăng ký ngrok dev domain và VNPay sandbox ngay bây giờ** | Story 1.11 chạy được từ Epic 1; khi tới Epic 8 đã có khóa sandbox và IPN URL trỏ đúng tên miền |
| B. Đăng ký khi tới Epic 8 | Không tốn công sớm, nhưng story 8.3 có thể phải chờ; QR in sớm có thể phải in lại nếu đổi tên miền |

**Khuyến nghị: A.** Đây là việc của bạn (cần email, có thể cần thông tin cá nhân), agent không tự đăng ký được. Trong lúc chờ, story 8.2 chạy với adapter VNPay giả và story 8.1 (nạp thủ công) là đường dự phòng của FR-16.

### Q4. Đường cắt nếu trễ hạn (chưa có ngày demo)

119 story là khối lượng lớn cho một người làm cùng Claude, và PRD §11 câu 1 chưa có ngày demo. Mỗi FR không làm được bị trừ điểm, nên cần biết bỏ gì trước.

| Lựa chọn | Ý nghĩa |
| --- | --- |
| **A. Cắt từ cuối theo thứ tự đã ghi trong PRD** | Thu gọn Epic 14 trước (không mang FR; giữ trang bản tĩnh 4.3 và cắt bớt nhịp); rồi theo ghi chú PRD §8.1: rút FR-49 (11.5), rồi FR-52 (10.4–10.6) và FR-51 (11.7, 12.5), rồi FR-55 (6.6), FR-54 (8.6); yêu cầu nào rút thì rút khỏi `docs/yeu-cau-he-thong.md` trước hạn nộp |
| B. Không cắt, làm đủ 119 story | Đúng cam kết hiện tại, nhưng không có kế hoạch khi trễ |
| C. Cắt cảnh 3D giám sát (Epic 13) trước | Tiết kiệm nhiều công nhất, nhưng FR-46 là yêu cầu đã nộp nên bị trừ điểm |

**Khuyến nghị: A**, và cho biết ngày demo khi có để sắp mốc theo bảng (b). Thứ tự epic đã đặt phần dễ cắt ở cuối, nên cắt không làm hỏng phần đã xong.

### Q5. Cách chạy review của giám đốc thẩm mỹ cho 83 story có giao diện

Chỉ đạo hiện tại là mọi story có giao diện qua review của giám đốc thẩm mỹ, sửa xong mới đóng. Với 83 story, review từng story một tốn thời gian nhất ở các story nhỏ (màn Bảng giá, đánh giá Chuyến, hộp thoại xuất Excel).

| Lựa chọn | Ý nghĩa |
| --- | --- |
| **A. Review từng story, có một lượt rà chéo cuối mỗi epic** | Giữ đúng chỉ đạo "sửa xong mới đóng" cho từng story; thêm một lượt xem cả epic để bắt chỗ lệch giữa các màn (chữ, khoảng cách, trạng thái rỗng) mà review từng màn dễ bỏ qua |
| B. Review từng story như hiện tại, không rà chéo | Đúng chỉ đạo, ít việc hơn A một chút; dễ lệch giữa các màn làm ở các ngày khác nhau |
| C. Gộp các story nhỏ cùng epic vào một lượt review | Nhanh hơn, nhưng story nhỏ đóng trước khi được review, trái chỉ đạo hiện tại |

**Khuyến nghị: A.** Chi phí thêm chỉ là 14 lượt rà (một lượt cho mỗi epic có giao diện), đổi lại các bề mặt nhìn như một sản phẩm, đúng yêu cầu "chuẩn sản phẩm chuyên nghiệp".

## Đã chốt ở cổng duyệt 3 (28/11/2026)

1. Duyệt 15 epic, 119 story và thứ tự làm. Giám đốc thẩm mỹ review từng story có giao diện, thêm một lượt rà chéo cuối mỗi epic có giao diện.
2. Bảng giá mẫu dùng giá đã chốt ngày 27/11, khớp các màn mẫu: scooter điện 2.000đ mở khóa + 500đ/phút + 1.000đ/km; xe đạp điện 1.000đ + 250đ/phút + 500đ/km; xe đạp 500đ + 100đ/phút + 200đ/km. Giảng viên/Nhân viên cao hơn khoảng 20%. Tốc độ giới hạn: scooter 15 km/h, xe đạp điện và xe đạp 25 km/h. Mọi số ghi "giá ví dụ" và sửa được trên màn cấu hình. KHÔNG dùng bảng giá agent đề xuất ở câu 2.
3. Chatbot vượt 5 giây: story 9.1 tự chọn model nhanh nhất mà vẫn đạt 5 giây và độ đúng ≥ 70%, ghi lý do vào memlog.
4. Khi trễ tiến độ: thu gọn Epic 14 trước, giữ trang tĩnh; rồi rút FR-49 → FR-52, FR-51 → FR-55, FR-54, và rút khỏi bản nộp trước hạn.
5. Người làm đồ án tự đăng ký ngrok dev domain và VNPay sandbox. Trong lúc chờ, dùng adapter giả và nạp thủ công.
