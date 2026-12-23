---
title: "PRD – Hệ thống chia sẻ xe hai bánh UEH"
status: final
created: 2026-11-03
updated: 2026-12-13
---

# PRD – Hệ thống chia sẻ xe hai bánh UEH

*Tên tạm, cần xác nhận. [ASSUMPTION: đổi từ "xe scooter điện" sang "xe hai bánh" theo phạm vi mới.]*

*Bản cập nhật 28/11/2026 theo UX lần 4: thêm FR-53, FR-54, FR-55; sửa FR-04, FR-05, FR-13, FR-20, FR-24, FR-26, FR-27, FR-32, FR-34, FR-46, NFR-02, ma trận quyền, hành trình UJ-2 đến UJ-5 và chỉ số thành công. Trình giả lập có bảng điều khiển kịch bản để demo, ghi là công cụ, không phải yêu cầu (§4.12).*

*Bản cập nhật 13/12/2026 (correct course sau buổi trình 2/12): thêm Bãi ký túc xá ở Cơ sở N, khuôn viên Cơ sở N gồm cả khu ký túc xá Green Living Hub; sửa UJ-2, UJ-5, SM-3. Không thêm, không bớt yêu cầu.*

## 0. Mục đích tài liệu

Tài liệu này mô tả sản phẩm phần mềm của đồ án môn Hệ thống thông tin. Người đọc là giảng viên chấm điểm và chính người làm đồ án; các bước sau (thiết kế UX, kiến trúc, chia epic/story) dùng PRD này làm đầu vào.

PRD được dựng từ `docs/yeu-cau-he-thong.md`, danh sách yêu cầu nộp cho giảng viên. Hai tài liệu dùng chung số hiệu: FR-01…FR-46 và NFR-01…NFR-23 giữ theo bản gốc; yêu cầu thêm sau mang số tiếp theo (FR-47 đến FR-55, NFR-24) và ghi **(mới)**. Yêu cầu đã chỉnh so với bản gốc được đánh dấu **⟳**. Thuật ngữ dùng đúng theo §3. Chỗ suy luận chưa được xác nhận gắn thẻ `[ASSUMPTION]` và được liệt kê lại ở §12. Chi tiết kỹ thuật nằm ở `addendum.md`.

**Quy tắc chấm điểm chi phối toàn bộ tài liệu:** giảng viên trừ điểm mỗi yêu cầu đã liệt kê mà không làm được, và danh sách phải có tối thiểu 20 yêu cầu. Vì vậy mỗi yêu cầu trong PRD là một cam kết phải demo được, và yêu cầu nào cũng kèm điều kiện đạt khi demo. Phạm vi hiện tại: 55 FR + 24 NFR, yêu cầu nào cũng là cam kết, không chia tầng bắt buộc/mở rộng (xem §8.1).

## 1. Tầm nhìn

Sinh viên, giảng viên và nhân viên UEH thường phải đi những quãng ngắn: giữa các tòa nhà trong một Cơ sở, từ ký túc xá tới giảng đường, hoặc giữa các Cơ sở A, B và N. Đi bộ thì chậm, còn xe máy cá nhân không hợp với những quãng ngắn như vậy. Với hệ thống này, người thuê tìm chiếc xe hai bánh gần nhất trên bản đồ, quét QR để mở khóa, đi tới bãi gần điểm đến rồi trả xe; tiền cước tự trừ vào ví.

Sản phẩm quản lý chung ba loại xe: scooter điện, xe đạp điện và xe đạp thường. Lý do là pháp luật hiện hành (Luật TTATGT 36/2024, NĐ 168/2024) không cho scooter điện chạy trên đường công cộng, còn hạ tầng Việt Nam chưa có làn riêng cho xe đạp. Hệ thống nhiều loại xe vừa đúng luật, vừa giới hạn được từng loại xe trong vùng mà loại đó được phép chạy: scooter điện chỉ chạy trong khuôn viên từng Cơ sở, còn xe đạp điện và xe đạp thường được chạy giữa các Cơ sở.

So với các dịch vụ xe đạp công cộng hiện có như TNGo, người thuê được hai lợi ích. Thứ nhất, họ biết trước cước ước tính trước khi đi; nếu đi đúng tuyến gợi ý thì phần quãng đường được tính theo tuyến đó, không bị đội lên vì GPS nhiễu. Thứ hai, xe luôn được theo dõi: đội vận hành nhận cảnh báo khi xe hết pin, bị đổ hay bị dắt đi bất thường, nên xe trên bản đồ là xe dùng được. Ngoài ra, hệ thống có mười tính năng AI (FR-41 đến FR-45, FR-47 đến FR-51) và một cảnh 3D để theo dõi đội xe theo thời gian thực. Trong phạm vi môn học, dữ liệu xe đến từ trình giả lập. Sau này xe thật của đồ án tốt nghiệp (ESP32 + 4G) sẽ gọi đúng API đó, nên không phải viết lại phần mềm.

## 2. Người dùng

### 2.1 Công việc người dùng cần làm (JTBD)

- **Người thuê:** "Tôi cần tới tòa nhà khác trong 5 phút mà không phải đi bộ hay chờ xe đưa đón." Họ cũng cần biết trước chi phí, tin rằng ví bị trừ đúng số tiền, và báo được xe hỏng mà không tốn công.
- **Khách:** "Tôi muốn xem quanh đây có xe không và giá bao nhiêu trước khi đăng ký."
- **Nhân viên vận hành:** "Tôi cần biết ngay xe nào hết pin, xe nào hỏng, xe nào đang bị dắt đi bất thường, và xử lý được từ xa mà không phải chạy ra tận nơi."
- **Quản trị viên:** "Tôi cần đặt giá, kiểm soát dòng tiền, biết bãi nào thiếu hay thừa xe, biết người thuê nào hay lái ẩu, và truy được ai đã đổi cái gì."
- **Người làm đồ án:** cần một hệ thống thông tin hoàn chỉnh, đủ ấn tượng để bảo vệ, trong đó yêu cầu nào đã liệt kê cũng demo được.

### 2.2 Không phục vụ trong phiên bản này

- Người không có email UEH: không đăng ký được tài khoản người thuê, chỉ xem với tư cách Khách.
- Người muốn đi ra ngoài Vùng hoạt động, ví dụ về nhà hay đi nơi khác trong thành phố. Hệ thống chỉ phục vụ việc đi lại trong và giữa các Cơ sở UEH.

### 2.3 Hành trình người dùng chính

Năm hành trình dưới đây đã được người làm đồ án xác nhận theo `EXPERIENCE.md` (28/11/2026). UJ-2 và UJ-5 sửa theo correct course 13/12/2026.

- **UJ-1. Khoa, tân sinh viên, đăng ký và nạp tiền lần đầu.**
  Khoa mới nhập học, thấy mã QR trên một chiếc xe ở cổng trường. Quét QR là mở thẳng vào app; chưa cần đăng nhập, Khoa đã xem được bản đồ xe và bảng giá. Khoa đăng ký bằng email @st.ueh.edu.vn, đồng ý điều khoản và cấp quyền vị trí. Mã OTP được gửi về hộp thư; nhập xong, tài khoản hiện loại "Sinh viên". Khoa nạp 50.000đ qua VNPay sandbox; số dư tăng và giao dịch hiện ở đầu lịch sử. **Tình huống lỗi:** đăng ký bằng Gmail thì bị từ chối, kèm lời nhắc dùng email trường.

- **UJ-2. Lan, sinh viên năm hai ở ký túc xá, đi học buổi sáng và sang Cơ sở B buổi chiều.**
  Lan đã đăng nhập từ trước. Buổi sáng, còn ít phút nữa vào tiết đầu, Lan ra Bãi ký túc xá trước cửa ký túc xá Green Living Hub, chọn nơi đến là Bãi giảng đường, chọn một scooter điện rồi mở khóa, đi theo đường nội bộ qua cầu tới Bãi giảng đường (khoảng 0,3 km, khoảng 2 phút; đi bộ quãng này mất chừng 4 phút) rồi kết thúc chuyến. Trước khi mở khóa, app báo giá chừng 3.300đ; suốt chuyến màn hình hiện cước tạm tính; ví bị trừ đúng số tiền màn hình hiện lúc xe khóa: 3.300đ, gồm 2.000đ mở khóa, 1.000đ cho 2 phút và 300đ cho 0,3 km. Buổi chiều, Lan có tiết ở Cơ sở B. Scooter điện chỉ chạy trong khuôn viên, nên ở Bãi quảng trường Lan chạm vào một xe đạp điện: pin 82%, còn đi được khoảng 33 km. Lan chọn điểm đến là Cơ sở B; trước cả khi mở khóa, app vẽ tuyến gợi ý 8,1 km kèm thời gian chừng 35 phút và cước ước tính 13.800đ (1.000đ mở khóa, 8.750đ cho 35 phút, 4.050đ cho 8,1 km, theo giá sinh viên của xe đạp điện). Lan quét QR, chụp ảnh đang đội mũ bảo hiểm; AI xác nhận có mũ, xe mở khóa và chuyển sang "đang chạy". Trong lúc đi, màn hình chuyến hiện cước tạm tính cỡ lớn, thời gian và quãng đường. Tới bãi ở Cơ sở B, Lan bấm kết thúc chuyến và chụp ảnh xe đã dựng ngay ngắn: xe tự khóa. Lan đi đúng tuyến gợi ý nên phần km tính theo 8,1 km của tuyến, và chuyến hết đúng 35 phút: ví bị trừ 13.800đ, đúng số app báo trước khi mở khóa. Màn kết thúc chuyến hiện điểm lái 92/100 vì một lần phanh gấp, chỗ phanh được đánh dấu trên lộ trình. **Tình huống lỗi:** nếu Lan dừng ngoài bán kính bãi hoặc trong vùng cấm đỗ, app từ chối kết thúc và chỉ đường tới bãi gần nhất. Nếu Lan quên đội mũ, app không cho mở khóa xe đạp điện và nhắc chụp lại. Nếu xe bị xếp báo hỏng nặng giữa chuyến, app yêu cầu Lan trả xe ở bãi gần nhất.

- **UJ-3. Giảng viên Minh khiếu nại một chuyến bị tính cước cao.**
  Minh được tính theo bảng giá Giảng viên/Nhân viên. Sau một chuyến, hệ thống ghi nhận Minh đi lệch tuyến nên tính phần quãng đường theo km thực tế, trong khi Minh cho rằng GPS bị nhiễu. Minh mở lịch sử chuyến, xem lại lộ trình trên bản đồ rồi gửi khiếu nại cước, ghi vài dòng rằng GPS nhảy lung tung. Trong danh sách khiếu nại chờ xử lý, khiếu nại của Minh đã được AI xếp vào loại "GPS nhiễu hoặc lộ trình sai". Đoạn tóm tắt kèm theo nêu chuyến bị ghi lệch tuyến hai lần và cước cao hơn cước ước tính. Quản trị viên đọc tóm tắt, xem lộ trình, chấp nhận và hoàn một phần tiền; ví của Minh tự được cộng tiền và Minh nhận thông báo kết quả. Khiếu nại trong mục Khiếu nại và báo hỏng của Minh chuyển sang đã chấp nhận.

- **UJ-4. Hùng, nhân viên vận hành ca sáng, xử lý xe nghi bị trộm, xe hỏng và một lần đỗ sai.**
  Hùng mở web quản trị trên laptop. Đầu ca, Hùng xem danh sách xe có nguy cơ hỏng trong 7 ngày tới. Chiếc xe đạp điện đứng đầu đã chạy hơn 150 km từ lần bảo trì trước và bị đổ ba lần, nên Hùng chuyển xe sang bảo trì để kiểm tra phanh. Giữa ca, một cảnh báo hiện ra: có scooter điện đang di chuyển trong khi không có chuyến nào. Hùng chuyển sang cảnh 3D cơ sở N, bấm vào chiếc xe và chọn khóa xe từ panel. Vì xe đang chạy, panel hỏi lại trước khi gửi lệnh; Hùng xác nhận, trạng thái xe đổi trong vòng 10 giây và cảnh báo chuyển sang đang xử lý. Tiếp theo, Hùng mở một phiếu báo hỏng có ảnh lốp xẹp. AI đã gợi ý loại lỗi "Lốp", mức "nặng", và xe đã tự chuyển sang bảo trì. Hùng xác nhận gợi ý, nhận việc, sửa xong thì đóng phiếu và đưa xe ra khỏi bảo trì; người báo hỏng nhận được thông báo. Cuối ca, Hùng lọc danh sách chuyến theo cờ vi phạm, mở chi tiết một chuyến có ảnh trả xe cho thấy xe đổ nghiêng; Hùng xác nhận vi phạm và vi phạm hiện trong hồ sơ người thuê. **Tình huống lỗi:** sau 30 giây xe không xác nhận lệnh khóa thì giao diện báo thất bại, Hùng biết phải ra tận nơi.

- **UJ-5. Thảo, quản trị viên, chuẩn bị cho học kỳ mới.**
  Thảo xem biểu đồ nhóm hành vi người thuê trên dashboard và thấy nhóm đi liên cơ sở giờ cao điểm tuy ít người nhưng chiếm phần lớn số chuyến xe đạp điện. Dựa vào đó, Thảo tạo bảng giá mới cho Sinh viên, có hiệu lực từ ngày đầu học kỳ. Thảo xem dự báo số lượt thuê 7 ngày tới theo bãi và khung giờ, thấy gợi ý nên thêm xe ở Bãi ký túc xá trong khung 6:45–7:30, lúc sinh viên rời ký túc xá đi học. Thảo thêm 5 xe đạp thường; mã QR và mã thiết bị được sinh tự động. Cuối tháng, Thảo xuất báo cáo chuyến đi và doanh thu ra Excel, rồi xem nhật ký thao tác để chắc chắn chỉ có mình đã đổi giá.

### 2.4 Vai trò và quyền

Hệ thống có bốn vai trò và năm hệ thống ngoài. Mỗi tài khoản có đúng một vai trò; Quản trị viên có toàn bộ quyền của Nhân viên vận hành, cộng thêm quyền về tiền, giá, tài khoản và cấu hình.

| Vai trò hoặc hệ thống ngoài | Ai sử dụng | Cách có tài khoản | Giao diện |
| --- | --- | --- | --- |
| Khách | Bất kỳ ai chưa đăng nhập | Không cần | Trang mở đầu và phần chưa đăng nhập của app người thuê (PWA), trên laptop hoặc điện thoại |
| Người thuê | Sinh viên (@st.ueh.edu.vn), Giảng viên/Nhân viên (@ueh.edu.vn); quyền như nhau, chỉ khác Bảng giá | Tự đăng ký bằng email trường | App người thuê (PWA) trên điện thoại |
| Nhân viên vận hành | Đội vận hành, bảo trì xe | Quản trị viên tạo; nhân viên nhận email có link đặt mật khẩu | Web quản trị |
| Quản trị viên | Đơn vị quản lý dịch vụ | Tạo sẵn khi cài đặt | Web quản trị |
| Thiết bị IoT *(hệ thống ngoài)* | Xe hoặc Trình giả lập | Quản trị viên cấp Mã thiết bị khi thêm Xe | API |
| Cổng thanh toán (VNPay sandbox) *(hệ thống ngoài)* | Xử lý nạp tiền | Cấu hình khóa sandbox | API |
| Dịch vụ tìm đường *(hệ thống ngoài)* | Vẽ Tuyến gợi ý, ước tính thời gian | Khóa API | API |
| Dịch vụ AI *(hệ thống ngoài)* | Chatbot, chấm ảnh, phân loại và tóm tắt khiếu nại | Khóa API lưu ở server | API |
| Dịch vụ email *(hệ thống ngoài)* | Thư mã OTP, đặt lại và đặt mật khẩu | Tài khoản SMTP | SMTP |

**Ma trận quyền**

| Chức năng | Khách | Người thuê | Nhân viên vận hành | Quản trị viên |
| --- | --- | --- | --- | --- |
| Xem bản đồ xe, Bảng giá | ✓ | ✓ | ✓ | ✓ |
| Thuê xe, Đặt giữ, kết thúc Chuyến | — | ✓ | — | — |
| Nạp tiền, xem Giao dịch | — | Của mình | — | Của từng Người thuê (trong hồ sơ); nạp/hoàn thủ công |
| Báo hỏng | — | Gửi | Xử lý | Xử lý |
| Khiếu nại Cước, hoàn tiền | — | Gửi | — | Duyệt |
| Theo dõi khiếu nại, Báo hỏng | — | Của mình | — | — |
| Bản đồ đội xe, Cảnh báo, cảnh 3D | — | — | ✓ | ✓ |
| Lệnh xe, chuyển bảo trì | — | — | ✓ | ✓ |
| Danh sách, chi tiết Chuyến của mọi Người thuê | — | — | Xem, không thấy Cước | ✓ |
| Danh mục Xe, Bãi xe, vùng | — | — | Xem danh sách Xe; thấy Bãi xe và vùng trên bản đồ | ✓ |
| Quản lý Người thuê (Khóa tài khoản) | — | — | Xem | ✓ |
| Quản lý tài khoản nhân viên | — | — | — | ✓ |
| Sửa Bảng giá | — | — | — | ✓ |
| Thống kê | — | — | Vận hành (không có doanh thu) | Đầy đủ, xuất Excel |
| Nhật ký thao tác | — | — | — | ✓ |
| Cấu hình hệ thống | — | — | — | ✓ |
| Chatbot (AI) | — | ✓ | — | — |
| Phân loại ảnh Báo hỏng (AI) | — | Gửi ảnh | Xác nhận, sửa | Xác nhận, sửa |
| Ảnh trả xe, Ảnh đội mũ (AI) | — | Gửi | Xem, xác nhận Cờ vi phạm | Xem, xác nhận Cờ vi phạm |
| Dự báo nhu cầu (AI) | — | — | Xem dự báo và gợi ý | ✓ |
| Phát hiện bất thường (AI) | — | — | Nhận Cảnh báo, xử lý | Nhận Cảnh báo, xử lý |
| Dự đoán quãng đường còn đi được (AI) | Xem | Xem | Xem | Xem |
| Nguy cơ hỏng, bảo trì dự đoán (AI) | — | — | Xem, chuyển bảo trì | Xem, chuyển bảo trì |
| Phân loại, tóm tắt khiếu nại Cước (AI) | — | Gửi khiếu nại | — | Xem, sửa loại |
| Nhóm hành vi (AI) | — | — | — | ✓ |
| Điểm lái | — | Của mình | Xem | Xem |

## 3. Thuật ngữ

Từ §3 trở đi, tài liệu chỉ dùng các thuật ngữ dưới đây, viết hoa đúng như trong danh sách và không dùng từ đồng nghĩa. Phần tầm nhìn và hành trình người dùng (§1, §2.1–§2.3) viết theo lối kể chuyện nên dùng chữ thường.

**Địa điểm**
- **Cơ sở:** một trong ba cơ sở A, B, N của UEH. "Khuôn viên Cơ sở" là phần bên trong ranh giới một Cơ sở. Khuôn viên Cơ sở N gồm cả khu ký túc xá Green Living Hub phía nam rạch, nối với khu giảng đường bằng đường nội bộ có cầu.
- **Bãi xe:** nơi trả Xe, gồm tọa độ, bán kính và sức chứa, thuộc một Cơ sở. Chuyến chỉ kết thúc được khi Xe nằm trong bán kính của một Bãi xe.
- **Dock sạc:** vị trí sạc dành cho Xe điện, đặt tại Bãi xe; là dữ liệu nạp sẵn khi cài đặt, không có màn quản lý riêng.
- **Vùng hoạt động:** một hoặc nhiều đa giác trên bản đồ giới hạn nơi Xe được phép chạy, gán theo Loại xe. Vùng hoạt động của scooter điện là khuôn viên từng Cơ sở; của xe đạp điện và xe đạp thường gồm cả các tuyến giữa các Cơ sở.
- **Vùng cấm đỗ:** đa giác mà trong đó không được kết thúc Chuyến.

**Xe**
- **Xe:** một phương tiện hai bánh trong đội xe. Mỗi Xe có đúng một Loại xe, một mã xe, một mã QR và một Mã thiết bị.
- **Loại xe:** một trong ba giá trị *scooter điện*, *xe đạp điện*, *xe đạp thường*.
- **Xe điện:** tên gọi chung cho scooter điện và xe đạp điện, tức các Xe có pin động lực. Chỉ Xe điện mới có % pin, quãng đường còn đi được và Dock sạc.
- **Trạng thái xe:** một trong *sẵn sàng*, *đã đặt giữ*, *đang chạy*, *pin yếu*, *bảo trì*, *mất kết nối*.
- **Khóa xe:** trạng thái khóa/mở do Thiết bị IoT báo lên và điều khiển qua Lệnh xe. Với Xe điện, đây là khóa điện: ngắt nguồn bộ điều khiển động cơ, nên Xe đã khóa vẫn dắt đi được. Đây là lý do cần Cảnh báo "Xe di chuyển khi không có Chuyến" (FR-27). Khi Thiết bị IoT khởi động lại, Xe mặc định ở trạng thái khóa.
- **Thiết bị IoT:** bộ phận trên Xe gửi dữ liệu và nhận Lệnh xe qua API, xác thực bằng **Mã thiết bị**. Trong môn học, vai trò Thiết bị IoT do **Trình giả lập** đảm nhận.
- **Lệnh xe:** lệnh hệ thống gửi xuống Xe (khóa, mở, bật còi), chờ Xe xác nhận tối đa 30 giây.

**Chuyến và tiền**
- **Chuyến:** một lượt thuê, tính từ lúc mở khóa đến lúc kết thúc, gồm lộ trình, quãng đường, thời gian và Cước.
- **Đặt giữ:** giữ một Xe cho một Người thuê trong 10 phút trước khi mở khóa.
- **Tuyến gợi ý:** tuyến tối ưu từ vị trí Xe tới điểm đến Người thuê chọn, lấy từ dịch vụ tìm đường.
- **Lệch tuyến:** Xe cách Tuyến gợi ý hơn 100 m liên tục quá 60 giây.
- **Cước:** số tiền của một Chuyến, tính theo công thức ở §4.3.
- **Bảng giá:** bộ đơn giá (phí mở khóa, đơn giá/phút, đơn giá/km) theo loại Người thuê và Loại xe, có ngày hiệu lực.
- **Ví:** số dư trả trước của một Người thuê. Mọi thay đổi số dư là một **Giao dịch**.
- **Số dư tối thiểu:** 10.000đ, mức số dư cần có để mở khóa.
- **Nợ cước:** phần Cước vượt quá số dư khi kết thúc Chuyến. Số dư Ví không bao giờ âm; phần thiếu được ghi riêng thành Nợ cước.

**Vận hành**
- **Báo hỏng:** phiếu Người thuê gửi về một Xe (loại lỗi, mô tả, ảnh), có mức độ *nhẹ* hoặc *nặng* và các trạng thái *mới*, *đang xử lý*, *đã xong*.
- **Cảnh báo:** thông báo tự động gửi Nhân viên vận hành và Quản trị viên, sinh ra từ ngưỡng (FR-27) hoặc từ mô hình phát hiện bất thường (FR-44); có trạng thái *mới*, *đang xử lý*, *đã xử lý*.
- **Ảnh trả xe:** ảnh Người thuê chụp Xe tại Bãi xe khi kết thúc Chuyến, để AI chấm xe đỗ ngay ngắn (FR-47).
- **Ảnh đội mũ:** ảnh Người thuê chụp mình đang đội mũ bảo hiểm trước khi mở khóa (FR-48).
- **Cờ vi phạm:** dấu AI gắn lên một Chuyến khi Ảnh trả xe không đạt; Nhân viên vận hành xác nhận hoặc bỏ cờ.
- **Sự kiện lái:** một lần phanh gấp, tăng tốc gấp, đổ xe hoặc chạy quá tốc độ giới hạn của Loại xe trong một Chuyến. Ba loại đầu do Thiết bị IoT tự phát hiện và gửi lên kèm dữ liệu Xe; quá tốc độ do hệ thống tính từ tốc độ Xe gửi lên (FR-52).
- **Điểm lái:** điểm từ 0 đến 100 của một Chuyến, tính bằng công thức trừ điểm theo các Sự kiện lái (FR-52).
- **Nguy cơ hỏng:** khả năng một Xe phát sinh Báo hỏng trong 7 ngày tới, do mô hình bảo trì dự đoán tính (FR-49).
- **Nhóm hành vi:** nhóm Người thuê có cách đi giống nhau, do phân cụm K-means tạo ra (FR-51).

**Người dùng và tài khoản**
- **Khách / Người thuê / Nhân viên vận hành / Quản trị viên:** bốn vai trò, xem §2.4. Người thuê có hai loại: *Sinh viên* (@st.ueh.edu.vn) và *Giảng viên/Nhân viên* (@ueh.edu.vn).
- **Khóa tài khoản:** Quản trị viên khóa thủ công một tài khoản Người thuê (FR-31); mở lại cũng thủ công.
- **Khóa đăng nhập tạm thời:** tự động chặn đăng nhập 15 phút sau 5 lần sai mật khẩu liên tiếp (NFR-06).

## 4. Tính năng

**Nền tảng.** App người thuê là web chạy trên trình duyệt điện thoại (PWA): Khách vào từ trang mở đầu (mặt ngoài của cùng PWA, chạy cả laptop lẫn điện thoại) hoặc quét QR trên Xe để mở thẳng vào app; đăng nhập xong rẽ sang app người thuê hoặc web quản trị theo vai trò. App dùng camera để quét QR và chụp ảnh, dùng GPS của trình duyệt. Web quản trị chạy trên laptop. Hai giao diện dùng chung một backend và một API.

**Cách đọc bảng.** Độ khó gồm **Dễ / Vừa / Khó**. Cột "Kiểm chứng" là điều kiện để coi là đạt khi demo. **⟳** đánh dấu yêu cầu đã chỉnh so với bản gốc, **(mới)** là yêu cầu thêm sau. Các mốc thời gian (10 phút đặt giữ, 15 phút khóa đăng nhập, 15 phút mất kết nối, 30 ngày lưu ảnh, sao lưu hằng ngày, chu kỳ chạy của FR-49 và FR-51, cửa sổ 7 ngày của FR-49 và 30 ngày của FR-51) là giá trị cấu hình; khi demo được dùng giá trị rút gọn. Các giá trị nằm trong danh sách của FR-55 thì Quản trị viên chỉnh trên màn Cấu hình; các giá trị còn lại đặt trong tệp cấu hình khi triển khai.

**Tra theo số hiệu.** FR-01–06 ở §4.1; FR-07–10, 45, 48 ở §4.2; FR-11–15, 47, 52 ở §4.3; FR-16, 17, 21, 33, 34, 50 ở §4.4; FR-18, 20, 53, 54 ở §4.5; FR-41 ở §4.6; FR-19, 25, 26, 42, 49 ở §4.7; FR-22–24, 27, 44, 46 ở §4.8; FR-28–30 ở §4.9; FR-31, 32, 38, 55 ở §4.10; FR-35–37, 43, 51 ở §4.11; FR-39, 40 ở §4.12. NFR ở §5: NFR-01, 02, 11 (dễ sử dụng); NFR-03, 07, 08, 18, 23 (hiệu năng); NFR-04, 10 (toàn vẹn); NFR-05, 06, 09, 12, 13, 14, 19, 24 (bảo mật); NFR-15–17 (tin cậy); NFR-20–22 (AI).

### 4.1 Tài khoản và truy cập

Khách xem được bản đồ và Bảng giá mà không cần tài khoản. Người thuê tự đăng ký bằng email trường; loại Người thuê suy ra từ đuôi email và quyết định Bảng giá áp dụng. Phục vụ UJ-1.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-01 | Đăng ký bằng email UEH và mật khẩu; loại Người thuê tự gán theo đuôi email | Dễ | Gmail bị từ chối; email UEH hiện đúng loại |
| FR-02 | Xác thực email bằng mã OTP trước khi kích hoạt tài khoản | Vừa | Chưa nhập OTP thì không đăng nhập được |
| FR-03 ⟳ | Đăng nhập, đăng xuất | Dễ | Sai mật khẩu thì báo lỗi; sau khi đăng xuất, mở lại trang cần đăng nhập thì bị chuyển về màn hình đăng nhập |
| FR-04 ⟳ | Quên mật khẩu: đặt lại qua email; dùng chung cho Người thuê, Nhân viên vận hành và Quản trị viên | Vừa | Link đặt lại đến hộp thư; đăng nhập được bằng mật khẩu mới; thử với cả một tài khoản Nhân viên vận hành |
| FR-05 ⟳ | Người thuê xem, sửa hồ sơ cá nhân; mọi vai trò có tài khoản đổi được mật khẩu | Dễ | Thông tin mới được lưu; sau khi đổi mật khẩu, mật khẩu cũ không đăng nhập được |
| FR-06 ⟳ | Khách chưa đăng nhập xem được bản đồ xe và Bảng giá | Dễ | Ở chế độ ẩn danh vẫn thấy bản đồ xe và Bảng giá; bấm thuê thì bị chuyển sang đăng nhập |

### 4.2 Tìm và thuê xe

Người thuê thấy các Xe sẵn sàng và các Bãi xe trên bản đồ 2D, lọc được theo Loại xe. Với Xe điện, hệ thống hiện thêm % pin và quãng đường còn đi được do mô hình AI dự đoán. Người thuê mở khóa bằng QR hoặc mã xe; hệ thống chặn mở khóa khi không đủ điều kiện. Với xe đạp điện, Người thuê phải chụp Ảnh đội mũ trước khi mở khóa. Phục vụ UJ-2.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-07 ⟳ | Bản đồ Xe sẵn sàng và Bãi xe, biểu tượng theo Loại xe, lọc theo Loại xe. Chạm vào Xe để xem mã xe, Loại xe; với Xe điện xem thêm % pin và quãng đường còn đi được | Dễ | Xe hiện đúng vị trí Trình giả lập gửi; lọc "xe đạp thường" thì chỉ còn xe đạp thường |
| FR-08 | Đặt giữ Xe trong 10 phút, quá hạn tự hủy | Vừa | Xe đã giữ biến mất với người khác, hết hạn thì hiện lại |
| FR-09 | Mở khóa bằng quét QR hoặc nhập mã xe | Vừa | Quét QR in sẵn, Xe chuyển sang "đang chạy" |
| FR-10 ⟳ | Từ chối mở khóa khi: số dư dưới Số dư tối thiểu; Người thuê có Nợ cước; Xe điện có pin dưới 20%; Xe có Báo hỏng mức nặng chưa xong; Người thuê đang có Chuyến khác; Người thuê bị Khóa tài khoản | Dễ | Thử từng tình huống, mỗi tình huống có thông báo riêng |
| FR-48 (mới) | *(AI)* Ảnh đội mũ trước khi mở khóa: bắt buộc với xe đạp điện (theo luật), có thể bỏ qua với xe đạp thường, không có với scooter điện. AI không thấy mũ bảo hiểm thì từ chối mở khóa và cho chụp lại | Vừa | Ảnh không đội mũ bị từ chối mở khóa xe đạp điện; ảnh có đội mũ thì mở được; scooter điện không có bước chụp |
| FR-45 ⟳ | *(AI)* Dự đoán quãng đường còn đi được của từng Xe điện từ % pin và lịch sử hao pin (mô hình hồi quy). Kết quả hiện ở FR-07; nhắc Người thuê khi pin không đủ đến điểm đến đã chọn ở FR-11 | Vừa | So quãng đường dự đoán với quãng đường Xe giả lập đi được thực tế |

### 4.3 Chuyến đi và tính cước

Người thuê phải chọn điểm đến trước khi mở khóa, để nhận Tuyến gợi ý kèm thời gian và Cước ước tính; đang đi vẫn đổi được. Muốn đi một vòng thì chọn chính bãi đang đứng. Chuyến chỉ kết thúc khi Xe ở trong bán kính Bãi xe và ngoài Vùng cấm đỗ. Khi kết thúc, Người thuê chụp Ảnh trả xe; AI chấm xe đỗ ngay ngắn nhưng không chặn việc kết thúc Chuyến, vì Cước vẫn đang chạy và AI có thể chấm nhầm. Sau mỗi Chuyến, Người thuê thấy Điểm lái kèm lý do trừ điểm. Phục vụ UJ-2, UJ-3.

**Công thức Cước**

> Cước = phí mở khóa + đơn giá/phút × số phút thực tế + đơn giá/km × km tính cước

- Đơn giá lấy từ Bảng giá đang hiệu lực, theo loại Người thuê và Loại xe.
- **Km tính cước** bằng độ dài Tuyến gợi ý nếu Người thuê đi đúng tuyến và trả xe tại Bãi xe ở điểm đến. Các trường hợp còn lại (Lệch tuyến, đi một vòng rồi trả lại bãi cũ, trả xe ở Bãi xe khác điểm đến) dùng km thực tế.
- Thứ tự làm (§8.1): ở bước 1, Cước tính theo km thực tế; FR-14 làm sau, chỉ thay phần km tính cước, không đổi luồng tiền.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-11 ⟳ | Chọn điểm đến (bắt buộc trước khi mở khóa); hiện Tuyến gợi ý kèm thời gian và Cước ước tính | Khó | Không có điểm đến thì không mở khóa được; Tuyến được vẽ trên bản đồ kèm thời gian; Cước ước tính khớp công thức với độ dài Tuyến gợi ý |
| FR-12 ⟳ | Xem Chuyến đang chạy: thời gian, quãng đường, Cước tạm tính, vị trí Xe; hiện thông báo nhắc khi Cước tạm tính đạt 80% số dư | Vừa | Các số tăng dần, Xe di chuyển trên bản đồ; nạp ít tiền rồi đi lâu thì thông báo nhắc hiện ra |
| FR-13 ⟳ | Kết thúc Chuyến khi Xe ở trong bán kính Bãi xe; ngoài bán kính thì báo lỗi kèm Bãi xe gần nhất; hệ thống khóa Xe, tính Cước, trừ Ví | Vừa | Ngoài bãi thì báo lỗi và chỉ Bãi xe gần nhất; trong bãi thì số dư giảm đúng số Cước tính tay theo công thức |
| FR-47 (mới) | *(AI)* Ảnh trả xe: khi kết thúc Chuyến, Người thuê chụp ảnh Xe; GPS phải nằm trong bán kính Bãi xe (FR-13) và AI chấm xe đỗ ngay ngắn. Không đạt thì cho chụp lại tối đa 2 lần; vẫn không đạt thì Chuyến vẫn kết thúc nhưng bị gắn Cờ vi phạm để Nhân viên vận hành xác nhận. Vi phạm đã xác nhận được ghi vào hồ sơ Người thuê | Vừa | Chụp ảnh xe đổ nghiêng: AI báo không đạt, Chuyến vẫn kết thúc, Cờ vi phạm hiện bên quản trị; xác nhận xong thì vi phạm hiện trong hồ sơ Người thuê (FR-31) |
| FR-14 ⟳ | Tính Cước theo Tuyến gợi ý; Lệch tuyến thì tính theo km thực tế | Khó | Giả lập 2 Chuyến cùng điểm đi, điểm đến (đúng tuyến và Lệch tuyến): Cước của mỗi Chuyến khớp công thức tính tay |
| FR-15 | Đánh giá Chuyến (1–5 sao, nhận xét) | Dễ | Đánh giá hiện trong chi tiết Chuyến bên quản trị |
| FR-52 (mới) | Điểm lái: Thiết bị IoT tự phát hiện phanh gấp, tăng tốc gấp, đổ xe và gửi các Sự kiện lái này kèm dữ liệu Xe (FR-39); riêng quá tốc độ do hệ thống tính từ tốc độ Xe gửi lên. Khi Chuyến kết thúc, hệ thống tính Điểm lái theo công thức dưới bảng. Người thuê xem Điểm lái kèm danh sách Sự kiện lái (loại, thời điểm, vị trí trên lộ trình) ở màn kết thúc Chuyến và trong lịch sử Chuyến (FR-18). Nhân viên vận hành và Quản trị viên xem Điểm lái trung bình của 10 Chuyến gần nhất trong hồ sơ Người thuê (FR-31), để tham khảo khi cân nhắc Khóa tài khoản thủ công. Cạnh Điểm lái, hệ thống so số lần phanh gấp, tăng tốc gấp, quá tốc độ trong 30 ngày của Người thuê đó với mức thường của những Chuyến cùng Loại xe, quãng đường và thời lượng; mức thường do mô hình học máy học từ lịch sử Chuyến, dưới 5 Chuyến thì không so. Phần so sánh không đổi Điểm lái. Chỉ chính Người thuê đó, Nhân viên vận hành và Quản trị viên xem được Điểm lái và Sự kiện lái của một Người thuê. Điểm lái không làm thay đổi Cước; hệ thống không tự Khóa tài khoản | Vừa | Trình giả lập chạy một Chuyến gài sẵn 2 lần phanh gấp và 1 lần tăng tốc gấp: 3 Sự kiện lái được lưu đúng loại và thời điểm, Điểm lái bằng 79 theo trọng số mặc định, màn kết thúc Chuyến và lịch sử Chuyến liệt kê đúng 3 Sự kiện lái; Chuyến không có Sự kiện lái được 100 điểm; hồ sơ Người thuê bên quản trị hiện điểm trung bình khớp tính tay; đổi ID trong API sang Người thuê khác để xem Điểm lái thì bị từ chối |

**Công thức Điểm lái**

> Điểm lái = max(0, 100 − 8 × số lần phanh gấp − 5 × số lần tăng tốc gấp − 10 × số lần quá tốc độ − 20 × số lần đổ xe)

- Trọng số là giá trị cấu hình; số trên là mặc định. Một lần quá tốc độ tính từ lúc tốc độ vượt giới hạn của Loại xe tới lúc xuống lại dưới giới hạn.
- Ví dụ: 1 lần phanh gấp được 92 điểm (UJ-2); 2 lần phanh gấp và 1 lần tăng tốc gấp được 79 điểm.
- Phát hiện quá tốc độ chỉ để tính Điểm lái, khác với việc giới hạn tốc độ trên Xe (ngoài phạm vi, §8.2).

[ASSUMPTION: Điểm lái tính bằng công thức minh bạch, không dùng học máy, để Người thuê hiểu vì sao bị trừ điểm. Vì vậy FR-52 không gắn nhãn AI. Học máy (hồi quy Poisson) chỉ dùng cho phần so với mức thường, vì Điểm lái không tính quãng đường nên người đi xa bị trừ nhiều hơn dù lái như nhau; quyết định 23/12/2026. Trọng số mặc định do PRD đề xuất; tốc độ giới hạn của từng Loại xe là giá trị cấu hình, chưa chốt số. Điểm lái không chia theo quãng đường vì phần lớn Chuyến ngắn.]

### 4.4 Ví, thanh toán và hoàn tiền

Người thuê nạp tiền vào Ví qua VNPay sandbox (không dùng tiền thật). Nếu tích hợp VNPay không kịp, Quản trị viên nạp tiền thủ công (FR-33) làm phương án dự phòng. Khi Cước vượt số dư, hệ thống trừ số dư về 0 và ghi phần thiếu thành Nợ cước; lần nạp tiếp theo trả Nợ cước trước rồi mới cộng vào số dư. Người thuê gửi khiếu nại Cước. AI phân loại và tóm tắt từng khiếu nại để Quản trị viên duyệt nhanh hơn; Quản trị viên vẫn tự quyết định duyệt hay từ chối. Phục vụ UJ-1, UJ-3.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-16 | Nạp tiền vào Ví qua VNPay sandbox | Khó | Thanh toán bằng thẻ test, số dư tăng |
| FR-17 | Xem số dư và lịch sử Giao dịch | Dễ | Giao dịch mới hiện đầu danh sách |
| FR-21 | Gửi khiếu nại Cước, yêu cầu hoàn tiền cho một Chuyến | Vừa | Yêu cầu hiện trong danh sách chờ duyệt (FR-34) |
| FR-33 | Quản trị viên nạp hoặc hoàn tiền thủ công vào Ví, bắt buộc ghi lý do | Dễ | Số dư trong app thay đổi; Giao dịch có ghi lý do |
| FR-34 ⟳ | Quản trị viên chấp nhận khiếu nại Cước kèm số tiền hoàn (toàn bộ hoặc một phần) hoặc từ chối; chấp nhận thì tự cộng đúng số tiền đó vào Ví | Vừa | Chấp nhận hoàn một phần: số dư tăng đúng số đó; từ chối: số dư giữ nguyên; cả hai trường hợp người thuê nhận thông báo kết quả |
| FR-50 (mới) | *(AI)* Phân loại và tóm tắt khiếu nại Cước: khi Người thuê gửi khiếu nại (FR-21), AI gợi ý loại khiếu nại (GPS nhiễu hoặc lộ trình sai, tính sai thời gian, Xe hỏng giữa Chuyến, không kết thúc được Chuyến, trừ tiền trùng, khác) và viết tóm tắt 2–3 câu. Tóm tắt dựa trên nội dung khiếu nại và dữ liệu của chính Chuyến đó, gồm thời gian, quãng đường, Cước và Báo hỏng mà Người thuê gửi về Xe trong Chuyến; khi FR-11 và FR-14 đã làm thì thêm Lệch tuyến và Cước ước tính. Hệ thống chỉ gửi cho dịch vụ AI dữ liệu của Chuyến bị khiếu nại. Phân loại và tóm tắt xong trong ≤ 10 giây. Danh sách chờ duyệt (FR-34) hiện loại và tóm tắt, lọc được theo loại; Quản trị viên sửa được loại và vẫn tự quyết định hoàn tiền | Dễ | Gửi khiếu nại "xe hỏng phanh giữa đường nên phải dắt về" cho một Chuyến có Báo hỏng gửi trong lúc đi: trong ≤ 10 giây phiếu hiện loại "Xe hỏng giữa Chuyến" và tóm tắt nêu đúng Báo hỏng đó; lọc theo loại này thì phiếu hiện ra; đổi loại bằng tay thì loại mới được lưu. Trên 30 khiếu nại mẫu gán nhãn tay: phân loại đúng ≥ 70%, không tóm tắt nào nêu dữ kiện trái với dữ liệu Chuyến |

[ASSUMPTION: danh sách 6 loại khiếu nại do PRD đề xuất; chưa có danh mục chuẩn cho dịch vụ xe chia sẻ (`research-landscape.md`).]

**Rủi ro VNPay:** xem §7 và NFR-04.

### 4.5 Lịch sử chuyến và thông báo

Phục vụ UJ-2, UJ-3, UJ-4.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-18 | Xem lịch sử Chuyến và xem lại lộ trình trên bản đồ | Vừa | Lộ trình khớp đường đi của Trình giả lập |
| FR-20 ⟳ | Thông báo trong app, 6 loại: Chuyến kết thúc; số dư dưới Số dư tối thiểu; Báo hỏng đã xử lý; Cước tạm tính đạt 80% số dư; kết quả khiếu nại Cước (chấp nhận hoặc từ chối); yêu cầu trả xe khi Xe bị xếp Báo hỏng mức nặng giữa Chuyến. Chuông hiện số chưa đọc; mở thông báo thì đánh dấu đã đọc | Vừa | Tạo lần lượt 6 tình huống, mỗi tình huống sinh đúng một thông báo; chuông hiện số chưa đọc, mở một thông báo thì số giảm 1 |
| FR-53 (mới) | Danh sách và chi tiết Chuyến bên quản trị. Nhân viên vận hành và Quản trị viên xem danh sách mọi Chuyến, lọc theo khoảng thời gian, Loại xe, Người thuê và Cờ vi phạm (chưa xét, đã xác nhận, đã bỏ). Chi tiết một Chuyến gồm lộ trình trên bản đồ, thời gian, quãng đường, đánh giá, Sự kiện lái và Điểm lái, Ảnh trả xe kèm kết quả AI, Ảnh đội mũ, Cờ vi phạm và kết quả xét cờ; xét cờ (xác nhận hoặc bỏ) làm ngay trong chi tiết. Chỉ Quản trị viên thấy Cước và tiền hoàn; Nhân viên vận hành không nhận hai trường này ở cả giao diện lẫn API. Danh sách và chi tiết chỉ để xem, không sửa được dữ liệu Chuyến | Dễ | Lọc "Cờ vi phạm chưa xét" thì ra đúng các Chuyến của kịch bản ảnh xe đổ nghiêng; mở một Chuyến đã đánh giá thì thấy đúng số sao và nhận xét; đăng nhập Nhân viên vận hành thì không có cột Cước, gọi API chi tiết Chuyến bằng token nhân viên thì không có trường Cước; đăng nhập Quản trị viên thì Cước khớp Giao dịch trừ cước trong Ví của Người thuê |
| FR-54 (mới) | Người thuê theo dõi khiếu nại Cước và Báo hỏng của mình. Một danh sách gồm các khiếu nại Cước (chờ xử lý; đã chấp nhận kèm số tiền hoàn; đã từ chối) và các phiếu Báo hỏng (mới, đang xử lý, đã xong) do chính Người thuê gửi, mới nhất trước. Mở một mục thì xem lại nội dung đã gửi và kết quả. Người thuê không thấy loại, mức độ hay tóm tắt do AI gợi ý, ghi chú nội bộ và tên người xử lý; chỉ xem được mục của chính mình | Dễ | Gửi một khiếu nại và một Báo hỏng: cả hai hiện ngay, trạng thái "chờ xử lý" và "mới"; Quản trị viên chấp nhận hoàn 1.600đ và Nhân viên vận hành đóng phiếu thì hai mục đổi thành "đã chấp nhận · hoàn 1.600đ" và "đã xong"; không mục nào hiện loại hay mức AI gợi ý; đổi ID trong API sang mục của Người thuê khác thì bị từ chối |

**Ghi chú FR-20:** 3 trong 6 loại thông báo sinh từ FR-12 (Cước tạm tính đạt 80%), FR-34 (kết quả khiếu nại) và FR-26 (yêu cầu trả xe); rút một FR đó thì bỏ loại tương ứng ở đây.

### 4.6 Hỗ trợ người thuê bằng chatbot

Chatbot trả lời câu hỏi về giá, cách thuê và trả xe, và tra dữ liệu của chính người hỏi. Chatbot chỉ đọc dữ liệu, không bao giờ tự thực hiện Giao dịch. Không gắn với hành trình nào ở §2.3; đây là kênh hỗ trợ dùng được ở mọi bước.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-41 | *(AI)* Chatbot trả lời về Bảng giá, cách thuê và trả xe; tra số dư và lịch sử Chuyến của chính người hỏi; hướng dẫn tạo Báo hỏng | Dễ | Hỏi "Số dư của tôi bao nhiêu?", bot trả lời đúng số dư trong Ví |

### 4.7 Báo hỏng và bảo trì

Người thuê gửi Báo hỏng kèm ảnh. AI gợi ý loại lỗi và mức độ; Nhân viên vận hành xác nhận hoặc sửa. Báo hỏng mức nặng tự chuyển Xe sang bảo trì và chặn thuê cho tới khi xử lý xong. Báo hỏng mức nhẹ không chặn thuê; Người thuê tiếp theo thấy ghi chú về lỗi khi chạm vào Xe. Nhờ vậy một Người thuê không thể chặn một Xe chỉ bằng cách gửi Báo hỏng nhẹ. Ngoài Báo hỏng do Người thuê gửi, hệ thống còn ước tính Nguy cơ hỏng của từng Xe để Nhân viên vận hành kiểm tra trước khi Xe hỏng thật. Phục vụ UJ-4.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-19 | Báo hỏng Xe: loại lỗi, mô tả, ảnh chụp | Vừa | Báo hỏng kèm ảnh hiện bên quản trị |
| FR-42 ⟳ | *(AI)* Tự phân loại ảnh Báo hỏng: gợi ý loại lỗi (lốp, phanh, tay lái, xích/bàn đạp, gãy vỡ, khác) và mức độ nhẹ/nặng. Báo hỏng mức nặng tự chuyển Xe sang bảo trì | Dễ | Gửi ảnh lốp xẹp: phiếu hiện loại lỗi "Lốp"; gửi ảnh gãy khung: mức "nặng" và Xe chuyển sang bảo trì |
| FR-25 | Chuyển Xe sang hoặc ra khỏi trạng thái bảo trì | Dễ | Xe bảo trì không hiện trên app người thuê |
| FR-26 ⟳ | Xử lý Báo hỏng: nhận việc, cập nhật trạng thái mới / đang xử lý / đã xong, ghi chú. Xe có Báo hỏng mức nặng chưa xong thì không cho thuê; nếu lúc đó Xe đang có Chuyến thì Người thuê nhận yêu cầu trả xe ở Bãi xe gần nhất, Chuyến vẫn tiếp tục, Cước tính tới lúc trả. Mức nhẹ vẫn cho thuê và hiện ghi chú | Vừa | Người báo nhận thông báo khi xong (FR-20); Xe có Báo hỏng nhẹ vẫn thuê được và hiện ghi chú; nâng một phiếu của Xe đang có Chuyến lên mức nặng: người thuê nhận yêu cầu trả xe; trả xong Xe vẫn ở bảo trì |
| FR-49 (mới) | *(AI)* Bảo trì dự đoán: mô hình học máy ước tính Nguy cơ hỏng của từng Xe. Đặc trưng: km và số Chuyến kể từ lần gần nhất Xe ra khỏi bảo trì; số lần phanh gấp, tăng tốc gấp, quá tốc độ; số lần Xe bị đổ (theo FR-44, gồm cả khi đang đỗ); lịch sử Báo hỏng; số ngày kể từ khi Xe được thêm vào hệ thống (FR-28); riêng Xe điện thêm tốc độ hao pin. Mô hình chạy mỗi ngày; Quản trị viên bấm chạy lại ngay được. Web quản trị hiện danh sách Xe xếp theo Nguy cơ hỏng, mỗi Xe kèm 1–3 yếu tố đóng góp nhiều nhất. Nhân viên vận hành chọn Xe để chuyển sang bảo trì kiểm tra (FR-25); hệ thống không tự chuyển | Khó | Bấm chạy lại: danh sách hiện đủ Xe, xếp theo Nguy cơ hỏng giảm dần, mỗi Xe có yếu tố đóng góp; Xe được giả lập chạy nhiều km và đổ nhiều lần nằm trong 10 Xe đầu danh sách và vẫn ở trạng thái sẵn sàng cho tới khi Nhân viên vận hành chuyển. Trên tập kiểm thử giả lập: trong 10 Xe có Nguy cơ hỏng cao nhất, ít nhất 5 Xe thực sự phát sinh Báo hỏng trong 7 ngày sau đó, và kết quả này cao hơn luật "kiểm tra sau mỗi N km" trên cùng tập; bảng kết quả ghi cả tỉ lệ nền (tỉ lệ Xe phát sinh Báo hỏng trong 7 ngày nếu chọn ngẫu nhiên) |

**Ranh giới với FR-44:** FR-44 phát hiện sự cố đang xảy ra và gửi Cảnh báo ngay. FR-49 ước tính Nguy cơ hỏng trong 7 ngày tới, chỉ hiện danh sách xếp hạng và không gửi Cảnh báo.

[ASSUMPTION: chân trời dự đoán 7 ngày, chạy mỗi ngày. Chưa có lịch sử bảo trì thật nên mô hình học trên dữ liệu hao mòn do Trình giả lập sinh ra (§6).]

### 4.8 Giám sát đội xe

Nhân viên vận hành theo dõi toàn bộ đội xe trên bản đồ 2D hoặc cảnh 3D, nhận Cảnh báo, nhận việc và đóng Cảnh báo, gửi Lệnh xe từ xa. Phục vụ UJ-4.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-22 ⟳ | Bản đồ đội xe 2D: màu theo Trạng thái xe (sẵn sàng / đã đặt giữ / đang chạy / pin yếu / bảo trì / mất kết nối), biểu tượng theo Loại xe; tự làm mới mỗi 10 giây | Vừa | Xe đổi màu khi Trình giả lập đổi trạng thái |
| FR-23 ⟳ | Danh sách Xe lọc theo Loại xe, Trạng thái xe, mức pin, Bãi xe; xem chi tiết Xe (lịch sử Chuyến, Báo hỏng) | Dễ | Lọc "pin < 20%" ra đúng danh sách |
| FR-24 ⟳ | Khóa hoặc mở Xe từ xa, bật còi để tìm xe; khóa một Xe đang di chuyển hoặc đang có Chuyến thì giao diện hỏi lại trước khi gửi lệnh | Vừa | Trạng thái Xe đổi trong ≤ 10 giây; khóa một Xe đang chạy thì hiện bước hỏi lại, bấm hủy thì không có Lệnh xe nào được gửi |
| FR-27 ⟳ | Cảnh báo tự động: Xe điện có pin < 20%; mất kết nối (Xe đang đỗ không gửi dữ liệu quá 15 phút, hoặc Xe đang chạy không gửi dữ liệu quá 1 phút); Xe di chuyển khi không có Chuyến (nghi bị trộm); Xe ra khỏi Vùng hoạt động của Loại xe đó. Mỗi Cảnh báo, kể cả Cảnh báo của FR-44, có trạng thái mới / đang xử lý / đã xử lý; Nhân viên vận hành nhận việc và đóng Cảnh báo; hệ thống lưu người nhận việc và thời điểm đổi trạng thái | Vừa | Cho Trình giả lập di chuyển một Xe đang đỗ: Cảnh báo hiện ra; tắt Trình giả lập của một Xe đang chạy: sau 1 phút có Cảnh báo mất kết nối; nhận việc rồi đóng một Cảnh báo: danh sách hiện đúng trạng thái, người nhận và thời điểm |
| FR-44 ⟳ | *(AI)* Phát hiện bất thường bằng học máy (Isolation Forest) trên dữ liệu Xe: Xe bị đổ (từ góc nghiêng, kể cả khi đang đỗ), lộ trình lạ; riêng Xe điện thêm hao pin bất thường. Tạo Cảnh báo kèm mức độ, bổ sung cho Cảnh báo theo ngưỡng ở FR-27 | Vừa | Chạy kịch bản giả lập xe đổ, Cảnh báo hiện trong ≤ 1 phút |
| FR-46 ⟳ | Cảnh 3D Cơ sở N: tòa nhà, Bãi xe, Dock sạc và Xe (model theo Loại xe) hiển thị dạng 3D, Xe di chuyển theo dữ liệu thời gian thực. Bấm vào Xe hoặc Bãi xe để xem trạng thái và thao tác (khóa/mở, bật còi, chuyển bảo trì). Chuyển qua lại được với bản đồ 2D (FR-22) | Khó | Bấm vào một Xe trong cảnh 3D, khóa Xe từ panel, Xe đổi trạng thái |

**Ghi chú:** cảnh 3D cam kết cho Cơ sở N; Cơ sở A và B xem §8.2.

### 4.9 Danh mục xe, bãi xe và vùng

Quản trị viên quản lý danh mục; Nhân viên vận hành chỉ được xem. Phục vụ UJ-5.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-28 ⟳ | Quản lý Xe: thêm, sửa, xóa, chọn Loại xe; tự sinh mã QR và Mã thiết bị | Dễ | QR của Xe mới quét được bằng app |
| FR-29 | Quản lý Bãi xe: thêm, sửa, xóa (tọa độ, bán kính, sức chứa) | Dễ | Bãi mới hiện trên bản đồ app |
| FR-30 ⟳ | Vẽ Vùng hoạt động (gán theo Loại xe) và Vùng cấm đỗ trên bản đồ; chặn kết thúc Chuyến trong Vùng cấm đỗ | Khó | Kết thúc Chuyến trong Vùng cấm đỗ bị từ chối; scooter điện chạy ra ngoài khuôn viên Cơ sở thì sinh Cảnh báo, còn xe đạp đi tới Cơ sở khác thì không |

[ASSUMPTION: Xe chạy ra ngoài Vùng hoạt động sinh Cảnh báo cho Nhân viên vận hành và nhắc Người thuê quay lại, không tự khóa xe, vì giới hạn tốc độ và ngắt động cơ phụ thuộc phần cứng.]

### 4.10 Quản lý người dùng, nhật ký và cấu hình

Nguyên tắc: Nhân viên vận hành làm việc với Xe nhưng không đụng tới tiền và giá; mọi thao tác về tiền, giá, tài khoản và cấu hình đều được ghi vào nhật ký. Vai trò và ma trận quyền ở §2.4. Phục vụ UJ-4, UJ-5.


| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-31 | Quản lý Người thuê: tìm kiếm, xem lịch sử (gồm vi phạm đã xác nhận), Khóa tài khoản hoặc mở khóa | Dễ | Người thuê bị Khóa tài khoản không thuê được Xe |
| FR-32 ⟳ | Quản lý tài khoản nhân viên: tạo (hệ thống gửi email có link đặt mật khẩu tới nhân viên mới), gán vai trò, vô hiệu hóa | Dễ | Nhân viên mới nhận email, đặt mật khẩu qua link rồi đăng nhập được, chỉ thấy menu vận hành |
| FR-38 | Xem nhật ký thao tác của Nhân viên vận hành và Quản trị viên, lọc theo người và thời gian | Vừa | Đổi giá xong, nhật ký hiện ai đổi, lúc nào |
| FR-55 (mới) | Cấu hình hệ thống. Quản trị viên xem và sửa trên một màn các giá trị sau: thời hạn mã OTP; thời gian Đặt giữ; thời gian Khóa đăng nhập tạm thời; mốc mất kết nối (Xe đang đỗ, Xe đang chạy); trọng số Điểm lái; tốc độ giới hạn theo Loại xe. Các con số ghi trong yêu cầu khác (10 phút, 15 phút, 1 phút, trọng số 8/5/10/20) là giá trị mặc định. Mỗi giá trị có miền hợp lệ; ngoài miền thì không lưu và báo ngay tại ô sai. Giá trị mới áp dụng từ lần tính kế tiếp, không tính lại dữ liệu cũ. Mỗi lần sửa ghi nhật ký thao tác kèm giá trị cũ và mới. Chỉ Quản trị viên xem và sửa được, kiểm tra cả ở API | Vừa | Đổi thời gian Đặt giữ từ 10 xuống 2 phút: lượt giữ mới tự hủy sau 2 phút; đổi trọng số phanh gấp từ 8 lên 10: Chuyến mới có 1 lần phanh gấp được 90 điểm, Chuyến cũ giữ 92 điểm; nhập trọng số âm thì bị từ chối; nhật ký thao tác hiện đúng giá trị cũ và mới; token Nhân viên vận hành gọi API cấu hình thì bị từ chối (403) |

### 4.11 Giá, thống kê và dự báo

Phục vụ UJ-5.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-35 ⟳ | Cấu hình Bảng giá theo loại Người thuê và Loại xe (phí mở khóa, đơn giá/phút, đơn giá/km), có ngày hiệu lực | Vừa | Chuyến sau ngày hiệu lực tính theo giá mới; cùng quãng đường thì xe đạp thường và scooter điện ra Cước khác nhau |
| FR-36 ⟳ | Dashboard thống kê: số Chuyến, doanh thu theo ngày, giờ cao điểm, tỉ lệ sử dụng Xe, công suất Bãi xe; lọc theo Loại xe | Vừa | Số trên biểu đồ khớp số tính tay từ dữ liệu mẫu, với: tỉ lệ sử dụng Xe = tổng phút có Chuyến / tổng phút Xe không ở trạng thái bảo trì hay mất kết nối; công suất Bãi xe = số Xe đang đỗ / sức chứa |
| FR-37 | Xuất báo cáo Chuyến và doanh thu ra Excel | Dễ | Mở được file Excel vừa xuất, số dòng khớp số Chuyến trong khoảng thời gian đã chọn |
| FR-43 ⟳ | *(AI)* Dự báo số lượt thuê theo Bãi xe và khung giờ cho 7 ngày tới; gợi ý Bãi xe cần thêm hoặc bớt Xe | Khó | Biểu đồ dự báo đặt cạnh dữ liệu thực của tập kiểm thử; Bãi xe có lượt thuê dự báo lớn hơn số Xe đang đỗ được gợi ý "thêm xe", Bãi xe có số Xe từ gấp đôi lượt thuê dự báo trở lên được gợi ý "bớt xe" |
| FR-51 (mới) | *(AI)* Phân cụm hành vi Người thuê: hệ thống gom các Người thuê có từ 3 Chuyến trở lên trong 30 ngày gần nhất thành các Nhóm hành vi bằng K-means. Đặc trưng: tỉ lệ Chuyến giữa các Cơ sở, quãng đường và thời gian trung bình mỗi Chuyến, tỉ lệ Chuyến giờ cao điểm, tỉ lệ Chuyến cuối tuần, số ngày có Chuyến. Số nhóm chọn theo chỉ số silhouette. Mô hình chạy mỗi tuần; Quản trị viên bấm chạy lại ngay được. Mỗi nhóm có tên do hệ thống gợi ý từ đặc điểm nổi bật (ví dụ "đi liên cơ sở giờ cao điểm", "đi ngắn trong khuôn viên", "dùng cuối tuần"); Quản trị viên đổi tên được. Dashboard của Quản trị viên (FR-36) thêm biểu đồ số Người thuê, số Chuyến và doanh thu theo nhóm, lọc theo loại Người thuê và Loại xe; Nhân viên vận hành không thấy biểu đồ này. Biểu đồ chỉ hiện số liệu tổng hợp, không có tên hay mã Người thuê; nhóm có dưới 5 Người thuê được gộp vào "Khác". Biểu đồ chỉ để tham khảo khi đặt Bảng giá; FR-35 không đổi | Vừa | Trình giả lập sinh Chuyến cho 3 kiểu Người thuê gài sẵn (đi liên cơ sở giờ cao điểm, đi ngắn trong khuôn viên, dùng cuối tuần), mỗi kiểu ≥ 20 người, ai cũng có từ 3 Chuyến trong 30 ngày. Bấm chạy lại: 3 kiểu rơi vào 3 nhóm khác nhau, mỗi nhóm chứa ≥ 80% Người thuê của kiểu tương ứng; tên gợi ý khớp đặc điểm kiểu đã gài; đổi tên nhóm thì tên mới được lưu; số trên biểu đồ khớp số tính tay, lọc theo Loại xe thì số đổi đúng; tài khoản Nhân viên vận hành không thấy biểu đồ; thêm một kiểu chỉ có 3 người thì biểu đồ hiện nhóm "Khác" |

[ASSUMPTION: chỉ Quản trị viên xem biểu đồ Nhóm hành vi vì biểu đồ có doanh thu và phục vụ việc đặt giá. Ngưỡng 3 Chuyến trong 30 ngày, chu kỳ mỗi tuần, 20 người mỗi kiểu khi kiểm chứng và mức gộp dưới 5 người do PRD đề xuất.]

### 4.12 Tích hợp thiết bị IoT

Trình giả lập gửi dữ liệu qua đúng API mà xe thật sẽ dùng sau này. Mỗi Xe xác thực bằng Mã thiết bị riêng. Phục vụ UJ-2, UJ-4.

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-39 ⟳ | Nhận dữ liệu từ Xe: vị trí, tốc độ, trạng thái khóa, gia tốc và góc nghiêng; riêng Xe điện thêm % pin. Gửi 10 giây/lần khi Xe chạy, 5 phút/lần khi Xe đỗ | Vừa | Dữ liệu Trình giả lập gửi lên có trong CSDL, đủ các trường theo Loại xe |
| FR-40 | Gửi Lệnh xe (khóa, mở, bật còi) và nhận xác nhận; sau 30 giây không có xác nhận thì báo thất bại | Vừa | Tắt Trình giả lập rồi gửi lệnh, giao diện báo thất bại |

**Ghi chú:** trong môn học, Trình giả lập đóng vai Thiết bị IoT cho cả 3 Loại xe. Thiết bị khóa cho xe đạp thường chưa được thiết kế; theo dõi pin của nó nằm ngoài phạm vi. Chi tiết phần cứng ở `addendum.md`. Trình giả lập có bảng điều khiển kịch bản (cho Xe chạy, tụt pin, phanh gấp, mất kết nối, đổ xe) chỉ Quản trị viên mở được, dùng khi demo. Đây là công cụ của Trình giả lập, không thuộc danh sách yêu cầu.

## 5. Yêu cầu phi chức năng

Các NFR được nhóm theo thuộc tính chất lượng; số hiệu giữ theo bản gốc. Với NFR, ngưỡng đạt nằm ở cột Yêu cầu; cột Kiểm chứng ghi cách đo khi demo.

**Dễ sử dụng**

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| NFR-01 ⟳ | App người thuê dùng được trên điện thoại rộng từ 360 px; toàn bộ bằng tiếng Việt | Dễ | Trên điện thoại thật rộng 360 px: không có thanh cuộn ngang, mọi nút bấm được, không còn chữ tiếng Anh trên giao diện |
| NFR-02 ⟳ | Từ lúc mở app đến lúc mở khóa Xe không quá 3 thao tác; riêng xe đạp điện không quá 4 thao tác (thêm bước chụp Ảnh đội mũ). Bước xem Tuyến gợi ý trước khi mở khóa là tùy chọn, không tính vào số thao tác | Dễ | Đếm số lần chạm khi demo |
| NFR-11 | Web quản trị tối ưu cho màn hình laptop từ 1366 px; danh sách trên 50 dòng có phân trang | Dễ | Mở danh sách 1.000 Chuyến mẫu |

**Hiệu năng**

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| NFR-03 ⟳ | Thao tác thuê, trả xe phản hồi ≤ 2 giây, không tính thời gian chờ Xe xác nhận Lệnh xe (FR-40) và thời gian AI chấm ảnh (NFR-18) | Dễ | Tab Network của trình duyệt |
| NFR-07 | Vị trí Xe trên bản đồ quản trị trễ ≤ 10 giây so với dữ liệu Xe gửi lên | Vừa | Đổi vị trí trong Trình giả lập và bấm giờ |
| NFR-08 | Dashboard thống kê tải ≤ 3 giây với 1.000 Chuyến mẫu | Vừa | Tab Network |
| NFR-18 ⟳ | Chatbot phản hồi ≤ 5 giây; phân loại ảnh Báo hỏng, chấm Ảnh trả xe và chấm Ảnh đội mũ mỗi loại ≤ 10 giây | Dễ | Bấm giờ khi demo |
| NFR-23 | Cảnh 3D chạy ≥ 30 FPS trên laptop với 50 Xe; tải xong cảnh ≤ 5 giây | Vừa | Bật bộ đếm FPS khi demo |

**Toàn vẹn và truy vết**

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| NFR-04 ⟳ | Số dư Ví không bao giờ âm (phần thiếu ghi thành Nợ cước); bấm kết thúc Chuyến nhiều lần chỉ trừ tiền 1 lần; một Giao dịch nạp tiền chỉ cộng tiền 1 lần dù VNPay gọi lại nhiều lần | Vừa | Bấm liên tiếp, xem lịch sử Giao dịch; đi Chuyến có Cước lớn hơn số dư thì số dư về 0 và hiện Nợ cước |
| NFR-10 | Mọi thao tác đổi giá, đổi tiền, Khóa tài khoản đều ghi nhật ký; nhật ký không sửa, xóa được từ giao diện | Vừa | Không có nút sửa/xóa; API sửa bị từ chối |

**Bảo mật và quyền riêng tư**

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| NFR-05 | Phải đồng ý điều khoản và cấp quyền vị trí khi đăng ký; Người thuê chỉ xem được dữ liệu của chính mình | Dễ | Đổi ID trong API sang người khác thì bị từ chối |
| NFR-06 | Sai mật khẩu 5 lần liên tiếp thì bị Khóa đăng nhập tạm thời 15 phút | Dễ | Nhập sai 5 lần |
| NFR-09 ⟳ | Phân quyền kiểm tra ở cả API, không chỉ ẩn menu: Nhân viên vận hành gọi API sửa Bảng giá hay API doanh thu thì bị từ chối (403) | Dễ | Gọi API bằng Postman với token nhân viên |
| NFR-12 | Mật khẩu lưu dạng băm (bcrypt), không lưu bản gốc | Dễ | Mở bảng người dùng trong CSDL |
| NFR-13 | Toàn bộ hệ thống chạy qua HTTPS khi triển khai | Dễ | Link demo có biểu tượng ổ khóa |
| NFR-14 | Mỗi Xe xác thực bằng Mã thiết bị riêng; dữ liệu gửi từ mã lạ bị từ chối | Vừa | Gửi dữ liệu bằng mã sai |
| NFR-19 | Chatbot chỉ truy cập dữ liệu của người đang chat; khóa API (API key) của dịch vụ AI chỉ lưu ở server, không nằm trong mã nguồn app | Dễ | Hỏi số dư của người khác thì bị từ chối |
| NFR-24 (mới) | Ảnh trả xe và Ảnh đội mũ chỉ chính Người thuê, Nhân viên vận hành và Quản trị viên xem được. Ảnh đội mũ tự xóa sau 30 ngày; Ảnh trả xe tự xóa sau 30 ngày, trừ khi Chuyến bị gắn Cờ vi phạm hoặc có khiếu nại | Dễ | Đổi ID ảnh trong API sang người khác thì bị từ chối; ảnh quá hạn không còn trong kho lưu, ảnh của Chuyến có Cờ vi phạm vẫn còn |
**Tin cậy, triển khai, bảo trì**

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| NFR-15 ⟳ | Sao lưu CSDL tự động mỗi ngày và khôi phục được từ bản sao lưu | Vừa | Có tệp sao lưu mới sau mỗi chu kỳ; khôi phục bản sao lưu sang CSDL trống thành công |
| NFR-16 | Đóng gói bằng Docker, khởi chạy toàn bộ hệ thống bằng một lệnh docker-compose | Vừa | Chạy trên máy mới |
| NFR-17 | Tài liệu API tự sinh theo chuẩn OpenAPI (Swagger) | Dễ | Mở trang /docs |

**Kiểm soát và độ chính xác của AI**

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| NFR-20 ⟳ | Kết quả AI chỉ là gợi ý: Nhân viên vận hành sửa được loại lỗi AI đề xuất và xác nhận hoặc bỏ Cờ vi phạm; chatbot không tự thực hiện Giao dịch. Ngoại lệ duy nhất: AI được chặn mở khóa xe đạp điện khi không thấy mũ (FR-48), vì lúc đó chưa phát sinh tiền | Dễ | Sửa loại lỗi trên phiếu Báo hỏng; bỏ một Cờ vi phạm |
| NFR-21 ⟳ | Mô hình dự báo có sai số MAPE ≤ 30% trên tập kiểm thử; phân loại ảnh Báo hỏng, chấm Ảnh trả xe và chấm Ảnh đội mũ mỗi loại đúng ≥ 70% trên 30 ảnh mẫu | Vừa | Bảng kết quả đánh giá trong báo cáo |
| NFR-22 | Phát hiện đúng ≥ 8/10 tình huống bất thường giả lập (đổ xe, lộ trình lạ, hao pin bất thường); dự đoán quãng đường sai số trung bình ≤ 20% | Vừa | Chạy bộ kịch bản giả lập, bảng kết quả trong báo cáo |

## 6. Ràng buộc

- **Pháp lý.** Scooter điện chỉ được chạy trong khu vực khép kín (Luật TTATGT 36/2024, NĐ 168/2024); xe đạp và xe đạp điện được đi trên đường công cộng, và người đi xe đạp điện phải đội mũ bảo hiểm. Hệ thống thể hiện các ràng buộc này bằng Vùng hoạt động theo Loại xe (FR-30) và Ảnh đội mũ (FR-48); ra khỏi Vùng hoạt động thì chỉ sinh Cảnh báo, không dùng phần cứng để chặn.
- **Tiền.** Chỉ dùng VNPay sandbox; không có tiền thật trong suốt môn học.
- **Dữ liệu.** Chưa có dữ liệu vận hành thật. Sáu mô hình học máy (FR-43, FR-44, FR-45, FR-49, FR-51 và phần so với mức thường của FR-52) được huấn luyện trên vài nghìn Chuyến sinh từ Trình giả lập, nên độ chính xác đo được chỉ có giá trị trên dữ liệu giả lập. Để có dữ liệu cho FR-49 và FR-51, Trình giả lập phải mô phỏng thêm hao mòn Xe (khả năng phát sinh Báo hỏng tăng theo km và số Sự kiện lái, kể cả đổ xe) và nhiều kiểu Người thuê có cách đi khác nhau.
- **Thiết bị.** Phanh gấp, tăng tốc gấp và đổ xe phải được phát hiện ngay trên Xe (FR-52), vì chu kỳ gửi 10 giây quá thưa để bắt một lần phanh gấp. Trong môn học, Trình giả lập đóng vai này; yêu cầu cho xe thật ở `addendum.md`.
- **Quyền riêng tư.** Vị trí của Xe trong một Chuyến gắn với Người thuê nên là dữ liệu cá nhân; chỉ chính Người thuê đó, Nhân viên vận hành và Quản trị viên được xem (NFR-05). Ảnh đội mũ có mặt người, Ảnh trả xe gắn với một Chuyến cụ thể; cả hai đều là dữ liệu cá nhân và có thời hạn lưu (NFR-24). Điểm lái gắn với một Người thuê nên cũng là dữ liệu cá nhân (FR-52); Nhóm hành vi chỉ hiện ở dạng tổng hợp (FR-51).
- **Chi phí.** Năm tính năng gọi API mô hình ngôn ngữ, trả phí theo lượt: chatbot (FR-41), phân loại ảnh Báo hỏng (FR-42), chấm Ảnh trả xe (FR-47), chấm Ảnh đội mũ (FR-48) và phân loại, tóm tắt khiếu nại Cước (FR-50). Mỗi Chuyến xe đạp điện tốn ít nhất 2 lượt chấm ảnh (1 Ảnh đội mũ, 1 Ảnh trả xe); riêng Ảnh trả xe tối đa 3 lượt nếu phải chụp lại. Mỗi khiếu nại tốn 1 lượt. Tìm đường dùng dịch vụ có sẵn. [ASSUMPTION: với lượng Chuyến của demo, chi phí AI nằm trong gói miễn phí hoặc vài chục nghìn đồng cho cả kỳ.]
- **Nhân lực.** Một người làm cùng Claude; chưa có ngày demo cụ thể.

## 7. Rủi ro

| Rủi ro | Ảnh hưởng | Cách giảm |
| --- | --- | --- |
| 55 FR và 24 NFR cho một người, yêu cầu nào không làm được cũng bị trừ điểm | Mất điểm hàng loạt nếu trễ. FR-49, FR-51, FR-52 còn cần mở rộng Trình giả lập (Sự kiện lái, hao mòn Xe, kiểu Người thuê), nên khối lượng thật lớn hơn số dòng | Làm Dễ/Vừa trước, Khó sau (§8.1); nếu phải thu gọn thì bỏ yêu cầu Khó trước, và rút khỏi danh sách nộp trước hạn |
| Sau khi thanh toán, VNPay gọi ngược về server (IPN) qua URL công khai có HTTPS, và có thể gọi lặp lại tới 10 lần | FR-16 không demo được trên máy cá nhân; cộng tiền trùng | Triển khai lên máy chủ có HTTPS hoặc dùng tunnel; xử lý idempotent (NFR-04); dự phòng bằng FR-33 |
| Email OTP và đặt lại mật khẩu bị chặn hoặc vào spam | FR-02, FR-04 trượt khi demo | Dùng dịch vụ SMTP có sẵn, thử trước với email UEH thật |
| Mô hình AI chỉ đúng trên dữ liệu giả lập | Giảng viên hỏi về giá trị thực tế | Nói rõ giới hạn trong báo cáo; NFR-21, NFR-22 đo trên tập giả lập |
| AI chấm ảnh sai khi demo (ánh sáng, góc chụp) | FR-47, FR-48 trượt trước mặt giảng viên | Chuẩn bị sẵn ảnh mẫu đạt và không đạt; FR-47 không chặn kết thúc Chuyến |
| Cảnh 3D tốn công và nặng máy | Chiếm thời gian của luồng chính; trượt NFR-23 | Làm sau cùng; dùng model low-poly; bản đồ 2D luôn là phương án chính |
| Bảo trì dự đoán và phân cụm chỉ học lại đúng luật mà Trình giả lập đã gài sẵn | Giảng viên hỏi mô hình thực sự học được gì | Ghi rõ luật sinh dữ liệu trong báo cáo; so FR-49 với luật đơn giản "kiểm tra sau mỗi N km" để thấy mô hình hơn được bao nhiêu |
| Điểm lái trừ nhầm (ổ gà, dốc, cảm biến nhiễu) | Người thuê thấy bất công | Hiện từng Sự kiện lái kèm vị trí; Điểm lái không dẫn tới phạt hay tự Khóa tài khoản (FR-52, §9) |
| Trang mở đầu làm lại lần năm chiếm thời gian của luồng chính | Yêu cầu của luồng chính chưa demo được khi tới hạn, bị trừ điểm (SM-1) | Build xen kẽ như đã chốt ở correct course 13/12: một đơn vị trang mở đầu, rồi một đơn vị luồng chính; trang mở đầu chỉ mang FR-06, rút gọn trước tiên khi trễ (SM-C3) |

## 8. Phạm vi

### 8.1 Trong phạm vi

Toàn bộ 55 FR và 24 NFR ở §4–§5, khớp với danh sách trong `docs/yeu-cau-he-thong.md`. Không chia tầng "bắt buộc / mở rộng": yêu cầu nào cũng là cam kết. Nếu phải thu gọn thì bỏ các yêu cầu Khó trước. Thứ tự làm:

1. Luồng chính trên bản đồ 2D: tài khoản, thuê, trả, Ví với công thức Cước tính theo km thực tế, IoT với Trình giả lập, danh mục, phân quyền (các yêu cầu Dễ và Vừa của luồng chính); cấu hình hệ thống (FR-55) làm sớm để các mô-đun đọc giá trị cấu hình ngay từ đầu.
2. Vận hành và các tính năng AI không xếp Khó: Báo hỏng, Cảnh báo, chatbot, phân loại ảnh, Ảnh trả xe, Ảnh đội mũ, dự đoán quãng đường, phân loại khiếu nại, Điểm lái, phân cụm Người thuê, thống kê, nhật ký, danh sách Chuyến bên quản trị (FR-53), theo dõi khiếu nại và Báo hỏng (FR-54); kèm các kịch bản Trình giả lập mà FR-49, FR-51, FR-52 cần (Sự kiện lái, hao mòn Xe, kiểu Người thuê).
3. Các yêu cầu Khó: FR-11, FR-14, FR-16, FR-30, FR-43, FR-46, FR-49.

[ASSUMPTION: thứ tự trên là đề xuất, dựa theo ý "làm trước phần khả thi" của người làm đồ án.]

`[NOTE FOR PM]` 79 yêu cầu là gần gấp bốn lần mức tối thiểu 20, trong khi chưa có ngày demo. Khi biết ngày demo, rà lại danh sách nộp. Yêu cầu nào chắc chắn không kịp thì rút khỏi `docs/yeu-cau-he-thong.md` trước hạn nộp, để không bị trừ điểm. Đợt 10/11/2026 thêm 4 FR (FR-49 đến FR-52) theo yêu cầu của người làm đồ án. Việc này đi ngược chỉ số đối trọng SM-C1. Để giảm rủi ro đó, mỗi tính năng mới nằm gọn trong một dòng, rút được riêng mà không phải sửa dòng nào khác. Theo quy tắc chung bỏ yêu cầu Khó trước, FR-49 là FR mới được rút đầu tiên. Nếu vẫn phải rút thêm thì rút FR-52 và FR-51, vì không yêu cầu nào khác dựa vào chúng. Đợt 28/11/2026 thêm FR-53 đến FR-55 sau bước UX, mỗi tính năng một dòng. Nếu phải rút: FR-55 trước (Vừa, chạm nhiều mô-đun), rồi FR-54; FR-53 rút sau cùng vì kiểm chứng của FR-15 và NFR-11 dựa vào nó.

### 8.2 Ngoài phạm vi

| Hạng mục | Lý do |
| --- | --- |
| Gắn Xe thật (ESP32 + 4G của đồ án tốt nghiệp) | Môn học dùng Trình giả lập; xe thật gọi cùng API ở giai đoạn sau |
| Thông báo đẩy qua Firebase (FCM) | Đã có thông báo trong app (FR-20) |
| Giới hạn tốc độ, vùng giảm tốc, tự ngắt động cơ khi ra khỏi vùng | Phụ thuộc phần cứng trên xe |
| Tạm dừng Chuyến, mã khuyến mãi, điều chuyển Xe giữa các Bãi xe | Không nằm trên luồng chính, lại làm tăng số yêu cầu phải bảo vệ |
| Cảnh 3D Cơ sở A và B | Làm thêm nếu kịp, không tính vào yêu cầu nộp |
| Uptime 99%, 200 người dùng đồng thời, test coverage 60% | Khó chứng minh trong buổi bảo vệ |

## 9. Không làm (định hướng sản phẩm)

- Không xử lý tiền thật, không xuất hóa đơn (§6).
- Không cho scooter điện chạy trên đường công cộng; không phục vụ chuyến đi ra ngoài Vùng hoạt động hay người ngoài UEH (§2.2, §6).
- Không thay thế phần mềm bảo trì hay quản lý kho phụ tùng; Báo hỏng chỉ dừng ở mức phiếu xử lý.
- Không để AI hay hệ thống tự quyết việc liên quan tới tiền hay Khóa tài khoản (NFR-20). Cờ vi phạm không tự dẫn tới phạt tiền hay Khóa tài khoản; hồ sơ vi phạm chỉ để Quản trị viên tham khảo khi dùng FR-31.
- Không dùng Điểm lái hay Nhóm hành vi để tự đặt giá, phạt tiền hay Khóa tài khoản. Điểm lái dùng để Người thuê tự điều chỉnh cách lái và để Quản trị viên tham khảo khi cân nhắc Khóa tài khoản thủ công. Nhóm hành vi dùng để Quản trị viên tham khảo khi đặt Bảng giá.

## 10. Chỉ số thành công

**Chính**
- **SM-1. Tỉ lệ yêu cầu demo đạt:** số yêu cầu đạt đúng cột "Kiểm chứng" chia cho tổng số yêu cầu trong `docs/yeu-cau-he-thong.md` tại thời điểm nộp (hiện là 55 FR + 24 NFR). Mục tiêu 100%. `[NOTE FOR PM]` Mẫu số thay đổi nếu rút bớt yêu cầu theo ghi chú ở §8.1.
- **SM-2. Luồng chính chạy trọn với cả 3 Loại xe:** đăng ký → nạp tiền → thuê → kết thúc Chuyến → Ví bị trừ đúng Cước tính tay theo công thức ở §4.3, mỗi Loại xe một lần, không lỗi. Kiểm chứng FR-01, FR-09, FR-13, FR-16 (hoặc FR-33), FR-35.

**Phụ**
- **SM-3. Mô phỏng vận hành:** hệ thống chạy với 50 Xe giả lập và 1.000 Chuyến mẫu mà vẫn đạt NFR-07, NFR-08, NFR-23. Cơ sở N có 37 Xe ở 4 Bãi xe (Ký túc xá, Giảng đường, Tòa N1, Quảng trường), 13 Xe còn lại chia cho A và B.
- **SM-4. Độ chính xác AI:** đạt ngưỡng của NFR-21 và NFR-22, có bảng kết quả trong báo cáo.
- **SM-5. Vận hành trên dữ liệu giả lập:** độ sẵn sàng giờ cao điểm ≥ 90%; thời gian nhận việc và sửa xong (mốc 2 giờ, 48 giờ); số phút bãi trống trong cao điểm ≤ 60; chuyến mỗi xe mỗi ngày theo Loại xe; công thức FR-36 khớp tính tay trên một ngày mẫu.

**Chỉ số đối trọng (không cố tối đa hóa)**
- **SM-C1. Số lượng yêu cầu** *(nguyên tắc, không phải chỉ số đo)*: không thêm yêu cầu chỉ để danh sách dài hơn, vì mỗi yêu cầu thêm là thêm một chỗ có thể bị trừ điểm. Đối trọng với SM-1.
- **SM-C2. Độ chính xác trên dữ liệu giả lập:** mỗi mô hình học máy phải tốt hơn một mốc đơn giản trên cùng tập kiểm thử: FR-43 so với "cùng khung giờ tuần trước", FR-49 so với "kiểm tra sau mỗi N km". Không chỉnh mô hình cho khớp riêng Trình giả lập đến mức mất ý nghĩa thực tế. Đối trọng với SM-4.
- **SM-C3. Độ ấn tượng của cảnh 3D** *(nguyên tắc, không phải chỉ số đo)*: không lấy thời gian của luồng chính để làm đẹp cảnh 3D. Đối trọng với SM-3.

## 11. Câu hỏi mở

1. **Ngày demo/bảo vệ**, để sắp lịch theo §8.1 và rà lại danh sách nộp.
2. **Bảng giá mẫu** để demo (ví dụ sinh viên có được miễn phí chuyến ngắn như một số trường ở Mỹ không). FR-35 cấu hình được, nhưng cần số liệu cụ thể trước khi làm FR-35.
3. **Điểm lái có nên làm bằng AI không** (FR-52). Hiện Điểm lái tính bằng công thức. Phương án AI là mô hình phân loại kiểu lái (cẩn thận / bình thường / ẩu) học từ dữ liệu giả lập. Khi đó độ khó tăng lên Khó và cột Kiểm chứng của FR-52 phải thêm ngưỡng độ chính xác. Nếu chọn AI thì sửa thêm §1, §2.4, §3, §6 và §12 (số tính năng AI, số mô hình học máy). Người làm đồ án sẽ hỏi giảng viên. **Chốt 23/12/2026:** giữ công thức, thêm phần so với mức thường bằng học máy đứng cạnh điểm; không phân loại người lái.

**Đã chốt trong quá trình viết:** các Cơ sở phục vụ (A, B, N); danh sách nộp giảng viên (`docs/yeu-cau-he-thong.md`) đã được cập nhật theo PRD; ngưỡng Lệch tuyến (> 100 m liên tục > 60 giây); công thức Cước; cách xử lý Cước vượt số dư; nền tảng app người thuê (PWA). Đợt cập nhật 10/11/2026: phạm vi vẫn là ba Cơ sở A, B, N (tuyến A–E–B trong yêu cầu ban đầu của người làm đồ án chỉ là ví dụ); biểu đồ Nhóm hành vi chỉ để tham khảo; ai được xem Điểm lái; phanh gấp, tăng tốc gấp và đổ xe được phát hiện trên Thiết bị IoT; mỗi tính năng mới nằm gọn trong một FR. Đợt cập nhật 28/11/2026: cảm giác sản phẩm đã chốt ở `DESIGN.md` và `EXPERIENCE.md`; năm hành trình người dùng đã được xác nhận; thêm FR-53, FR-54, FR-55; Trình giả lập có bảng điều khiển kịch bản nhưng là công cụ demo, không phải yêu cầu; yêu cầu trả xe giữa Chuyến ghi ở FR-26; bước hỏi lại khi khóa Xe đang chạy ghi ở FR-24; Quản trị viên xem Giao dịch trong hồ sơ từng Người thuê, không có màn Giao dịch của mọi Ví. Đợt cập nhật 13/12/2026: thêm lại bãi ký túc xá (đảo quyết định D3 của cổng 1) vì trang mở đầu kể chuyến từ ký túc xá Green Living Hub; khuôn viên Cơ sở N gồm cả khu ký túc xá; UJ-2 kể hai chuyến: buổi sáng đi scooter điện từ ký túc xá tới giảng đường; buổi chiều đi xe đạp điện sang Cơ sở B (cổng UX 13/12/2026 bỏ chuyến giảng đường → tòa N1, vì hai bãi chỉ cách nhau chừng 100 m).

## 12. Danh sách giả định

- Tiêu đề: đổi tên sản phẩm thành "Hệ thống chia sẻ xe hai bánh UEH".
- §2.1: nhu cầu "biết người thuê nào hay lái ẩu" của Quản trị viên do PRD thêm cùng FR-52.
- §3, SM-3: vị trí ký túc xá Green Living Hub (phía nam N1, bên kia rạch, đi qua cầu nhỏ) đo trên ảnh vệ tinh Esri; người làm đồ án xác nhận không có lối tắt, và đường qua cầu là đường nội bộ khép kín (13/12/2026), nên scooter điện chạy hợp lệ.
- UJ-2, chặng ký túc xá → giảng đường: bước UX ngày 13/12/2026 đo theo đường nội bộ qua cầu trên ảnh vệ tinh Esri, được 284–300 m tùy chỗ đặt Bãi ký túc xá. Scooter đi chừng 1 phút 15 giây; cước tính 2 phút. Đi bộ ước tính 4 phút. Cước 3.300đ ứng với đúng 300 m, vì giá sinh viên là 1.000đ/km, tức 1đ mỗi mét. Story 3.7 đặt tâm Bãi ký túc xá sao cho tuyến dài 300 m.
- UJ-2, chuyến chiều sang Cơ sở B: quãng 8,1 km là độ dài tuyến xe đạp điện dựng trong `tools/models/data/routes-abn.json` (đường ngắn nhất trên lưới đường lớn của OpenStreetMap). Thời gian 35 phút giả định tốc độ trung bình chừng 14 km/h; con số thật do cách ước tính thời gian của FR-11 quyết. Chuyến cũ giảng đường → tòa N1 (0,5 km, 3.500đ) đã bỏ ở cổng UX 13/12/2026: trên mặt bằng thật hai bãi chỉ cách nhau chừng 100 m, còn số 0,5 km đo trên bản thử khối xám, vốn to gấp 1,7 lần thật.
- §4.9: Xe chạy ra ngoài Vùng hoạt động chỉ sinh Cảnh báo, không tự khóa.
- §6: chi phí API AI nằm trong gói miễn phí hoặc rất thấp.
- §8.1: thứ tự làm luồng chính → vận hành và AI → các yêu cầu Khó.
- FR-49: chân trời dự đoán 7 ngày, chạy mỗi ngày; ngưỡng ít nhất 5 trong 10 Xe có Nguy cơ hỏng cao nhất.
- FR-50: danh sách 6 loại khiếu nại; ngưỡng phân loại đúng ≥ 70%.
- FR-51: chỉ phân cụm Người thuê có từ 3 Chuyến trong 30 ngày, chạy mỗi tuần; chỉ Quản trị viên xem biểu đồ; ngưỡng 80%, 20 người mỗi kiểu khi kiểm chứng, gộp nhóm dưới 5 người.
- FR-52: Điểm lái tính bằng công thức, không dùng học máy, nên không gắn nhãn AI; học máy chỉ dùng cho phần so với mức thường; trọng số mặc định (8, 5, 10, 20); tốc độ giới hạn theo Loại xe chưa chốt số; không chia theo quãng đường.
- FR-53: Nhân viên vận hành không thấy Cước và tiền hoàn của Chuyến, ở cả giao diện lẫn API.
- FR-54: Người thuê không thấy kết quả AI (loại, mức độ, tóm tắt), ghi chú nội bộ và tên người xử lý.
- FR-55: danh sách cấu hình đóng, 6 nhóm; ngưỡng pin 20% (FR-10, FR-27) và các ngưỡng KPI giả định của dashboard không chỉnh được trên màn Cấu hình.
