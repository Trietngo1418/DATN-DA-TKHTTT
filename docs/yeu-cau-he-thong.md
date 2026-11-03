# Yêu cầu FR và NFR – Hệ thống chia sẻ xe scooter điện UEH

> Nguồn: doc "Yêu cầu FR và NFR" trên claude.ai (https://claude.ai/artifact/DYALXt66wRMtxEjMn31kaB), xuất ra ngày 03/11/2026.
> Bối cảnh: đồ án môn Hệ thống thông tin. Giảng viên trừ điểm mỗi yêu cầu đã liệt kê mà không làm được, và cần tối thiểu 20 yêu cầu.

Hệ thống có 46 yêu cầu chức năng (trong đó 5 tính năng AI và 1 cảnh 3D) và 23 yêu cầu phi chức năng, phục vụ 4 nhóm người dùng: khách, người thuê, nhân viên vận hành và quản trị viên. Muốn thu gọn phạm vi thì bỏ trước các yêu cầu có độ khó "Khó".

## Người dùng và phân quyền

Hệ thống có 4 vai trò người dùng và 2 hệ thống ngoài. Mỗi tài khoản chỉ có một vai trò. Quản trị viên có toàn bộ quyền của nhân viên vận hành, cộng thêm quyền về tiền, giá, tài khoản và cấu hình.

| Vai trò | Ai sử dụng | Cách có tài khoản | Giao diện |
| --- | --- | --- | --- |
| Khách | Bất kỳ ai chưa đăng nhập | Không cần | App/web người thuê |
| Người thuê | Sinh viên (@st.ueh.edu.vn), giảng viên và nhân viên UEH (@ueh.edu.vn). Quyền như nhau, chỉ khác bảng giá | Tự đăng ký bằng email trường | App/web người thuê (điện thoại) |
| Nhân viên vận hành | Đội vận hành, bảo trì xe tại campus | Quản trị viên tạo | Web quản trị |
| Quản trị viên | Đơn vị quản lý dịch vụ | Tạo sẵn khi cài đặt hệ thống | Web quản trị |
| Thiết bị IoT trên xe *(hệ thống ngoài)* | Xe hoặc trình giả lập xe | Quản trị viên cấp mã thiết bị khi thêm xe | API |
| Cổng thanh toán VNPay *(hệ thống ngoài)* | Xử lý nạp tiền | Cấu hình khóa sandbox | API |

### Ma trận quyền

| Chức năng | Khách | Người thuê | Nhân viên vận hành | Quản trị viên |
| --- | --- | --- | --- | --- |
| Xem bản đồ xe, bảng giá | ✓ | ✓ | ✓ | ✓ |
| Thuê xe, đặt giữ, kết thúc chuyến | — | ✓ | — | — |
| Nạp tiền, xem giao dịch | — | Của mình | — | Tất cả, nạp/hoàn thủ công |
| Báo hỏng xe | — | Gửi | Xử lý | Xử lý |
| Khiếu nại cước, hoàn tiền | — | Gửi | — | Duyệt |
| Bản đồ đội xe, cảnh báo | — | — | ✓ | ✓ |
| Khóa/mở xe từ xa, chuyển bảo trì | — | — | ✓ | ✓ |
| Thêm/sửa/xóa xe, bãi, vùng hoạt động | — | — | Xem | ✓ |
| Quản lý người thuê (khóa tài khoản) | — | — | Xem | ✓ |
| Quản lý tài khoản nhân viên | — | — | — | ✓ |
| Cấu hình bảng giá | — | — | — | ✓ |
| Thống kê | — | — | Vận hành (không có doanh thu) | Đầy đủ, xuất Excel |
| Nhật ký thao tác | — | — | — | ✓ |
| Chatbot hỗ trợ (AI) | — | ✓ | — | — |
| Phân loại ảnh báo hỏng (AI) | — | Gửi ảnh | Xác nhận, sửa | Xác nhận, sửa |
| Dự báo nhu cầu thuê xe (AI) | — | — | Xem gợi ý | ✓ |
| Phát hiện bất thường (AI) | — | — | Nhận cảnh báo, xử lý | Nhận cảnh báo, xử lý |
| Dự đoán quãng đường còn đi được (AI) | Xem | Xem | Xem | Xem |
| Cảnh 3D campus | — | — | ✓ | ✓ |

Nguyên tắc phân quyền: nhân viên vận hành làm việc với xe nhưng không đụng tới tiền và giá. Mọi thao tác của quản trị viên liên quan đến tiền, giá và tài khoản đều ghi vào nhật ký.

## Giả định triển khai

- **Dữ liệu xe đến từ trình giả lập.** Một script gửi vị trí, % pin, trạng thái khóa qua API mỗi 10 giây. Khi xe thật hoàn thiện, thiết bị trên xe gọi cùng API đó.
- **Thanh toán dùng VNPay môi trường sandbox**, không dùng tiền thật. Nếu tích hợp không kịp, quản trị viên nạp tiền thủ công (FR-33).
- **Loại người thuê xác định từ đuôi email**: @st.ueh.edu.vn là Sinh viên, @ueh.edu.vn là Giảng viên/Nhân viên.
- **Tìm đường dùng dịch vụ có sẵn** (OSRM hoặc OpenRouteService), không tự viết thuật toán.
- **Bãi xe là tọa độ + bán kính; vùng hoạt động là đa giác** vẽ trên bản đồ (FR-30).
- **AI dùng dịch vụ có sẵn khi có thể.** Chatbot và phân loại ảnh gọi API mô hình ngôn ngữ. Ba mô hình học máy (FR-43, FR-44, FR-45) huấn luyện trên vài nghìn chuyến sinh từ trình giả lập vì chưa có dữ liệu thật.
- **Cảnh 3D dùng React Three Fiber (three.js) và drei.** Tòa nhà dựng từ footprint OpenStreetMap, xe và cây dùng model low-poly miễn phí. Tọa độ GPS quy đổi tuyến tính sang tọa độ cảnh theo một điểm gốc giữa campus. Giao diện người thuê vẫn dùng bản đồ 2D cho nhẹ.

## 1. Người thuê (và khách)

Phía người thuê có 21 FR và 6 NFR, xoay quanh luồng đăng ký, thuê xe, trả xe, thanh toán.

### FR – Tài khoản

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-01 | Đăng ký bằng email UEH và mật khẩu; loại người thuê tự gán theo đuôi email | Dễ | Gmail bị từ chối; email UEH hiện đúng loại |
| FR-02 | Xác thực email bằng mã OTP trước khi kích hoạt tài khoản | Vừa | Chưa nhập OTP thì không đăng nhập được |
| FR-03 | Đăng nhập, đăng xuất | Dễ | Sai mật khẩu báo lỗi |
| FR-04 | Quên mật khẩu: đặt lại qua email | Vừa | Link đặt lại đến hộp thư, đăng nhập bằng mật khẩu mới |
| FR-05 | Xem, sửa hồ sơ cá nhân; đổi mật khẩu | Dễ | Thông tin mới được lưu |
| FR-06 | Khách chưa đăng nhập xem được bản đồ xe và bảng giá | Dễ | Mở app ở chế độ ẩn danh |

### FR – Thuê xe

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-07 | Bản đồ xe sẵn sàng và bãi xe; chạm vào xe xem mã xe, % pin, quãng đường còn đi được | Dễ | Xe hiện đúng vị trí trình giả lập gửi |
| FR-08 | Đặt giữ xe trước 10 phút, quá hạn tự hủy | Vừa | Xe đã giữ biến mất với người khác, sau 10 phút hiện lại |
| FR-09 | Mở khóa bằng quét QR hoặc nhập mã xe | Vừa | Quét QR in sẵn, xe chuyển sang "đang chạy" |
| FR-10 | Từ chối mở khóa khi số dư dưới mức tối thiểu, pin dưới 20%, đang có chuyến khác hoặc tài khoản bị khóa | Dễ | Thử từng tình huống, mỗi tình huống có thông báo riêng |
| FR-11 | Chọn điểm đến, hiện tuyến gợi ý kèm thời gian và cước ước tính | Khó | Tuyến vẽ trên bản đồ |
| FR-12 | Xem chuyến đang chạy: thời gian, quãng đường, cước tạm tính, vị trí xe | Vừa | Các số tăng dần, xe di chuyển trên bản đồ |
| FR-13 | Kết thúc chuyến khi xe ở trong bán kính bãi; hệ thống khóa xe, tính cước, trừ ví | Vừa | Ngoài bãi báo lỗi; trong bãi thì số dư giảm đúng số cước |
| FR-14 | Tính cước theo tuyến tối ưu; đi lệch tuyến thì tính theo quãng đường thực tế | Khó | Giả lập 2 chuyến: đúng tuyến và lệch tuyến, so sánh cước |
| FR-15 | Đánh giá chuyến đi (1–5 sao, nhận xét) | Dễ | Đánh giá hiện trong chi tiết chuyến bên quản trị |

### FR – Ví và hỗ trợ

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-16 | Nạp tiền vào ví qua VNPay sandbox | Khó | Thanh toán bằng thẻ test, số dư tăng |
| FR-17 | Xem số dư và lịch sử giao dịch | Dễ | Giao dịch mới hiện đầu danh sách |
| FR-18 | Xem lịch sử chuyến và xem lại lộ trình trên bản đồ | Vừa | Lộ trình khớp đường đi của trình giả lập |
| FR-19 | Báo hỏng xe: loại lỗi, mô tả, ảnh chụp | Vừa | Báo cáo kèm ảnh hiện bên quản trị |
| FR-20 | Thông báo trong app: chuyến kết thúc, số dư thấp, báo hỏng đã xử lý | Vừa | Biểu tượng chuông hiện số thông báo mới |
| FR-21 | Gửi khiếu nại cước, yêu cầu hoàn tiền cho một chuyến | Vừa | Yêu cầu hiện trong danh sách chờ duyệt (FR-34) |

### NFR – Người thuê

| ID | Nhóm | Yêu cầu | Độ khó | Cách kiểm chứng |
| --- | --- | --- | --- | --- |
| NFR-01 | Dễ sử dụng | Dùng tốt trên điện thoại rộng từ 360 px; toàn bộ bằng tiếng Việt | Dễ | Mở trên điện thoại thật |
| NFR-02 | Dễ sử dụng | Từ lúc mở app đến lúc mở khóa xe không quá 3 thao tác | Dễ | Đếm số lần chạm khi demo |
| NFR-03 | Hiệu năng | Thao tác thuê, trả xe phản hồi ≤ 2 giây | Dễ | Tab Network của trình duyệt |
| NFR-04 | Toàn vẹn | Số dư ví không bao giờ âm; bấm kết thúc chuyến nhiều lần chỉ trừ tiền 1 lần | Vừa | Bấm liên tiếp, xem lịch sử giao dịch |
| NFR-05 | Quyền riêng tư | Phải đồng ý điều khoản và quyền vị trí khi đăng ký; người thuê chỉ xem được dữ liệu của chính mình | Dễ | Đổi ID trong API sang người khác bị từ chối |
| NFR-06 | Bảo mật | Sai mật khẩu 5 lần liên tiếp thì tài khoản bị khóa 15 phút | Dễ | Nhập sai 5 lần |

## 2. Nhân viên vận hành

Nhân viên vận hành có 7 FR, tập trung vào xe: theo dõi, điều khiển, bảo trì.

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-22 | Bản đồ đội xe 2D, màu theo trạng thái: sẵn sàng / đang chạy / pin yếu / bảo trì / mất kết nối; tự làm mới mỗi 10 giây | Vừa | Xe đổi màu khi trình giả lập đổi trạng thái |
| FR-23 | Danh sách xe lọc theo trạng thái, mức pin, bãi; xem chi tiết xe (lịch sử chuyến, báo hỏng) | Dễ | Lọc "pin < 20%" ra đúng danh sách |
| FR-24 | Khóa hoặc mở xe từ xa, bật còi để tìm xe | Vừa | Trạng thái xe đổi trong ≤ 10 giây |
| FR-25 | Chuyển xe sang hoặc ra khỏi trạng thái bảo trì | Dễ | Xe bảo trì không hiện trên app người thuê |
| FR-26 | Xử lý báo hỏng: nhận việc, cập nhật trạng thái mới / đang xử lý / đã xong, ghi chú. Xe chưa xử lý xong không cho thuê | Vừa | Người báo nhận thông báo khi xong (FR-20) |
| FR-27 | Cảnh báo tự động: pin < 20%, mất kết nối > 5 phút, xe di chuyển khi không có chuyến (nghi bị trộm) | Vừa | Cho trình giả lập di chuyển xe đang đỗ, cảnh báo hiện ra |
| FR-46 | Cảnh 3D campus: tòa nhà, bãi xe, dock sạc và xe hiển thị dạng 3D, xe di chuyển theo dữ liệu thời gian thực. Bấm vào xe hoặc bãi để xem trạng thái và thao tác (khóa/mở xe, chuyển bảo trì). Chuyển qua lại được với bản đồ 2D (FR-22) | Khó | Bấm vào một xe trong cảnh 3D, khóa xe từ panel, xe đổi trạng thái |

## 3. Quản trị viên

Quản trị viên có toàn bộ quyền của nhân viên vận hành (FR-22 đến FR-27 và FR-46), cộng thêm 11 FR về danh mục, tiền, giá, tài khoản và báo cáo. Phần này có 6 NFR áp dụng cho cả web quản trị.

### FR – Quản trị viên

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-28 | Quản lý xe: thêm, sửa, xóa; tự sinh mã QR và mã thiết bị | Dễ | QR của xe mới quét được bằng app |
| FR-29 | Quản lý bãi xe: thêm, sửa, xóa (tọa độ, bán kính, sức chứa) | Dễ | Bãi mới hiện trên bản đồ app |
| FR-30 | Vẽ vùng hoạt động và vùng cấm đỗ trên bản đồ; chặn kết thúc chuyến trong vùng cấm đỗ | Khó | Kết thúc chuyến trong vùng cấm bị từ chối |
| FR-31 | Quản lý người thuê: tìm kiếm, xem lịch sử, khóa hoặc mở khóa tài khoản | Dễ | Tài khoản bị khóa không thuê được xe |
| FR-32 | Quản lý tài khoản nhân viên: tạo, gán vai trò, vô hiệu hóa | Dễ | Nhân viên mới đăng nhập được, chỉ thấy menu vận hành |
| FR-33 | Nạp hoặc hoàn tiền thủ công vào ví người thuê, bắt buộc ghi lý do | Dễ | Số dư trong app thay đổi, giao dịch có lý do |
| FR-34 | Duyệt hoặc từ chối yêu cầu hoàn tiền; duyệt thì tự cộng tiền vào ví | Vừa | Người thuê nhận thông báo kết quả |
| FR-35 | Cấu hình bảng giá theo loại người thuê (phí mở khóa, đơn giá/phút, đơn giá/km), có ngày hiệu lực | Vừa | Chuyến sau ngày hiệu lực tính theo giá mới |
| FR-36 | Dashboard thống kê: số chuyến, doanh thu theo ngày, giờ cao điểm, tỉ lệ sử dụng xe, công suất bãi | Vừa | Biểu đồ khớp dữ liệu mẫu |
| FR-37 | Xuất báo cáo chuyến đi và doanh thu ra Excel | Dễ | Mở file Excel vừa xuất |
| FR-38 | Xem nhật ký thao tác của nhân viên và quản trị viên, lọc theo người và thời gian | Vừa | Đổi giá xong, nhật ký hiện ai đổi, lúc nào |

### NFR – Web quản trị (nhân viên và quản trị viên)

| ID | Nhóm | Yêu cầu | Độ khó | Cách kiểm chứng |
| --- | --- | --- | --- | --- |
| NFR-07 | Hiệu năng | Vị trí xe trên bản đồ trễ ≤ 10 giây so với dữ liệu xe gửi lên | Vừa | Đổi vị trí trong trình giả lập và bấm giờ |
| NFR-08 | Hiệu năng | Dashboard thống kê tải ≤ 3 giây với 1.000 chuyến mẫu | Vừa | Tab Network của trình duyệt |
| NFR-09 | Bảo mật | Phân quyền kiểm tra ở cả API, không chỉ ẩn menu: nhân viên gọi API bảng giá hay doanh thu bị từ chối (403) | Dễ | Gọi API bằng Postman với token nhân viên |
| NFR-10 | Truy vết | Mọi thao tác đổi giá, đổi tiền, khóa tài khoản đều ghi nhật ký; nhật ký không sửa, xóa được từ giao diện | Vừa | Không có nút sửa/xóa, API sửa bị từ chối |
| NFR-11 | Dễ sử dụng | Tối ưu cho màn hình laptop từ 1366 px; danh sách trên 50 dòng có phân trang | Dễ | Mở danh sách 1.000 chuyến mẫu |
| NFR-23 | Hiệu năng | Cảnh 3D chạy ≥ 30 FPS trên laptop với 50 xe; tải xong cảnh ≤ 5 giây | Vừa | Bật bộ đếm FPS (stats) khi demo |

## 4. Toàn hệ thống

Phần này gồm 2 FR giao tiếp với xe và 6 NFR áp dụng cho mọi vai trò.

### FR – Tích hợp IoT

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-39 | Nhận dữ liệu từ xe: vị trí, % pin, tốc độ, trạng thái khóa. Gửi 10 giây/lần khi xe chạy, 5 phút/lần khi xe đỗ | Vừa | Dữ liệu trình giả lập gửi lên có trong CSDL |
| FR-40 | Gửi lệnh xuống xe (khóa, mở, bật còi) và nhận xác nhận; sau 30 giây không có xác nhận thì báo thất bại | Vừa | Tắt trình giả lập rồi gửi lệnh, giao diện báo thất bại |

### NFR – Chung

| ID | Nhóm | Yêu cầu | Độ khó | Cách kiểm chứng |
| --- | --- | --- | --- | --- |
| NFR-12 | Bảo mật | Mật khẩu lưu dạng băm (bcrypt), không lưu bản gốc | Dễ | Mở bảng người dùng trong CSDL |
| NFR-13 | Bảo mật | Toàn bộ hệ thống chạy qua HTTPS khi triển khai | Dễ | Link demo có biểu tượng ổ khóa |
| NFR-14 | Bảo mật | Mỗi xe xác thực bằng mã thiết bị riêng; dữ liệu gửi từ mã lạ bị từ chối | Vừa | Gửi dữ liệu bằng mã sai |
| NFR-15 | Tin cậy | Sao lưu CSDL tự động mỗi ngày và khôi phục được từ bản sao lưu | Vừa | Khôi phục bản sao lưu sang CSDL trống |
| NFR-16 | Triển khai | Đóng gói bằng Docker, khởi chạy toàn bộ hệ thống bằng một lệnh docker-compose | Vừa | Chạy trên máy mới |
| NFR-17 | Bảo trì | Tài liệu API tự sinh theo chuẩn OpenAPI (Swagger) | Dễ | Mở trang /docs |

## 5. Tính năng AI

Hệ thống có 5 tính năng AI, vai trò nào cũng được hưởng lợi. FR-41 và FR-42 gọi API mô hình ngôn ngữ có sẵn. FR-43, FR-44, FR-45 là mô hình học máy tự huấn luyện trên dữ liệu sinh từ trình giả lập.

### FR – AI

| ID | Yêu cầu | Vai trò dùng | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- | --- |
| FR-41 | Chatbot hỗ trợ: trả lời về giá cước, cách thuê và trả xe; tra số dư và lịch sử chuyến của chính người hỏi; hướng dẫn tạo báo hỏng | Người thuê | Dễ | Hỏi "Số dư của tôi bao nhiêu?", bot trả lời đúng số dư trong ví |
| FR-42 | Tự phân loại ảnh báo hỏng: AI gợi ý loại lỗi (lốp, phanh, tay lái, gãy vỡ, khác) và mức độ nhẹ/nặng. Báo hỏng mức nặng tự chuyển xe sang bảo trì | Người thuê gửi, nhân viên xác nhận | Dễ | Gửi ảnh lốp xẹp, phiếu hiện loại lỗi "Lốp" |
| FR-43 | Dự báo số lượt thuê theo bãi và khung giờ cho 7 ngày tới; gợi ý bãi cần thêm hoặc bớt xe | Quản trị viên (nhân viên xem gợi ý) | Khó | Biểu đồ dự báo đặt cạnh dữ liệu thực của tập kiểm thử |
| FR-44 | Phát hiện bất thường bằng học máy (Isolation Forest) trên dữ liệu xe: xe bị đổ hoặc va chạm, lộ trình lạ, hao pin bất thường. Tạo cảnh báo kèm mức độ, bổ sung cho cảnh báo theo ngưỡng ở FR-27 | Nhân viên vận hành | Vừa | Chạy kịch bản giả lập xe đổ, cảnh báo hiện trong ≤ 1 phút |
| FR-45 | Dự đoán quãng đường còn đi được của từng xe từ % pin và lịch sử hao pin (mô hình hồi quy). Kết quả hiện trên bản đồ (FR-07); cảnh báo khi pin không đủ đến điểm đến đã chọn (FR-11) | Người thuê | Vừa | So quãng đường dự đoán với quãng đường xe giả lập đi được thực tế |

### NFR – AI

| ID | Nhóm | Yêu cầu | Độ khó | Cách kiểm chứng |
| --- | --- | --- | --- | --- |
| NFR-18 | Hiệu năng | Chatbot phản hồi ≤ 5 giây; phân loại ảnh ≤ 10 giây | Dễ | Bấm giờ khi demo |
| NFR-19 | Bảo mật | Chatbot chỉ truy cập dữ liệu của người đang chat; khóa API AI chỉ lưu ở server, không nằm trong mã nguồn app | Dễ | Hỏi số dư của người khác bị từ chối |
| NFR-20 | Kiểm soát | Kết quả AI chỉ là gợi ý: nhân viên sửa được loại lỗi AI đề xuất; chatbot không tự thực hiện giao dịch tiền | Dễ | Sửa loại lỗi trên phiếu báo hỏng |
| NFR-21 | Độ chính xác | Mô hình dự báo có sai số MAPE ≤ 30% trên tập kiểm thử; phân loại ảnh đúng ≥ 70% trên 30 ảnh mẫu | Vừa | Bảng kết quả đánh giá trong báo cáo |
| NFR-22 | Độ chính xác | Phát hiện đúng ≥ 8/10 tình huống bất thường giả lập (đổ xe, lộ trình lạ, hao pin bất thường); dự đoán quãng đường sai số trung bình ≤ 20% | Vừa | Chạy bộ kịch bản giả lập, bảng kết quả trong báo cáo |

## Ngoài phạm vi

| Hạng mục | Lý do |
| --- | --- |
| Thông báo đẩy qua Firebase (FCM) | Đã có thông báo trong app (FR-20) |
| Giới hạn tốc độ, vùng giảm tốc | Phụ thuộc phần cứng trên xe |
| Tạm dừng chuyến, mã khuyến mãi, điều chuyển xe giữa các bãi | Không nằm trên luồng chính, làm tăng số yêu cầu phải bảo vệ |
| Uptime 99%, 200 người dùng đồng thời, test coverage 60% | Khó chứng minh trong buổi bảo vệ |
