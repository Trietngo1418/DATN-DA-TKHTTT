# Yêu cầu FR và NFR – Hệ thống chia sẻ xe hai bánh UEH

> Nguồn: doc "Yêu cầu FR và NFR" trên claude.ai (https://claude.ai/artifact/DYALXt66wRMtxEjMn31kaB), xuất ra ngày 03/11/2026.
> Bối cảnh: đồ án môn Hệ thống thông tin. Giảng viên trừ điểm mỗi yêu cầu đã liệt kê mà không làm được, và cần tối thiểu 20 yêu cầu.

> Cập nhật 03/11/2026 (khi viết PRD): mở rộng từ chỉ scooter điện sang 3 loại xe hai bánh (scooter điện, xe đạp điện, xe đạp thường) do pháp lý và hạ tầng; thêm FR-47, FR-48, NFR-24 (ảnh trả xe, ảnh đội mũ, quyền riêng tư ảnh); chốt công thức cước, nợ cước, ngưỡng mất kết nối và làm rõ cách kiểm chứng. Yêu cầu đã chỉnh được đánh dấu ⟳. PRD đầy đủ: `_bmad-output/planning-artifacts/prds/prd-ueh-escooter-sharing-2026-11-03/prd.md`.

> Cập nhật 10/11/2026: thêm FR-49 (bảo trì dự đoán), FR-50 (phân loại và tóm tắt khiếu nại cước), FR-51 (phân cụm hành vi người thuê), FR-52 (điểm lái); chỉnh FR-44 (bỏ "va chạm"). Mỗi tính năng mới nằm gọn trong một dòng để rút được riêng. Yêu cầu mới ghi **(mới)**.

> Cập nhật 28/11/2026 (theo UX lần 4): sau bước UX, thêm FR-53, FR-54, FR-55 (danh sách chuyến bên quản trị, theo dõi khiếu nại và báo hỏng, cấu hình); sửa FR-04, FR-05, FR-13, FR-20, FR-24, FR-26, FR-27, FR-32, FR-34, FR-46, NFR-02 theo quyết định giao diện; sửa ma trận quyền và cột "Vai trò dùng" của FR-43, FR-44, FR-45.

Hệ thống quản lý 3 loại xe hai bánh: scooter điện, xe đạp điện và xe đạp thường ("xe điện" là cách gọi chung cho scooter điện và xe đạp điện) tại 3 cơ sở A, B, N của UEH. Hệ thống có 55 yêu cầu chức năng (trong đó 10 tính năng AI và 1 cảnh 3D) và 24 yêu cầu phi chức năng, phục vụ 4 nhóm người dùng: khách, người thuê, nhân viên vận hành và quản trị viên. Muốn thu gọn phạm vi thì bỏ trước các yêu cầu có độ khó "Khó".

## Người dùng và phân quyền

Hệ thống có 4 vai trò người dùng và 5 hệ thống ngoài. Mỗi tài khoản chỉ có một vai trò. Quản trị viên có toàn bộ quyền của nhân viên vận hành, cộng thêm quyền về tiền, giá, tài khoản và cấu hình.

| Vai trò | Ai sử dụng | Cách có tài khoản | Giao diện |
| --- | --- | --- | --- |
| Khách | Bất kỳ ai chưa đăng nhập | Không cần | Trang mở đầu và phần chưa đăng nhập của app người thuê (PWA), trên laptop hoặc điện thoại |
| Người thuê | Sinh viên (@st.ueh.edu.vn), giảng viên và nhân viên UEH (@ueh.edu.vn). Quyền như nhau, chỉ khác bảng giá | Tự đăng ký bằng email trường | App người thuê (web trên điện thoại, PWA) |
| Nhân viên vận hành | Đội vận hành, bảo trì xe tại các cơ sở | Quản trị viên tạo; nhân viên nhận email có link đặt mật khẩu | Web quản trị |
| Quản trị viên | Đơn vị quản lý dịch vụ | Tạo sẵn khi cài đặt hệ thống | Web quản trị |
| Thiết bị IoT trên xe *(hệ thống ngoài)* | Xe hoặc trình giả lập xe | Quản trị viên cấp mã thiết bị khi thêm xe | API |
| Cổng thanh toán (VNPay sandbox) *(hệ thống ngoài)* | Xử lý nạp tiền | Cấu hình khóa sandbox | API |
| Dịch vụ tìm đường *(hệ thống ngoài)* | Vẽ tuyến gợi ý, ước tính thời gian | Khóa API | API |
| Dịch vụ AI *(hệ thống ngoài)* | Chatbot, chấm ảnh, phân loại và tóm tắt khiếu nại | Khóa API lưu ở server | API |
| Dịch vụ email *(hệ thống ngoài)* | Thư mã OTP, đặt lại và đặt mật khẩu | Tài khoản SMTP | SMTP |

### Ma trận quyền

| Chức năng | Khách | Người thuê | Nhân viên vận hành | Quản trị viên |
| --- | --- | --- | --- | --- |
| Xem bản đồ xe, bảng giá | ✓ | ✓ | ✓ | ✓ |
| Thuê xe, đặt giữ, kết thúc chuyến | — | ✓ | — | — |
| Nạp tiền, xem giao dịch | — | Của mình | — | Của từng người thuê (trong hồ sơ), nạp/hoàn thủ công |
| Báo hỏng xe | — | Gửi | Xử lý | Xử lý |
| Khiếu nại cước, hoàn tiền | — | Gửi | — | Duyệt |
| Theo dõi khiếu nại, báo hỏng | — | Của mình | — | — |
| Bản đồ đội xe, cảnh báo | — | — | ✓ | ✓ |
| Khóa/mở xe từ xa, chuyển bảo trì | — | — | ✓ | ✓ |
| Danh sách, chi tiết chuyến của mọi người thuê | — | — | Xem, không thấy cước | ✓ |
| Thêm/sửa/xóa xe, bãi, vùng hoạt động | — | — | Xem danh sách xe; thấy bãi và vùng trên bản đồ | ✓ |
| Quản lý người thuê (khóa tài khoản) | — | — | Xem | ✓ |
| Quản lý tài khoản nhân viên | — | — | — | ✓ |
| Sửa bảng giá | — | — | — | ✓ |
| Thống kê | — | — | Vận hành (không có doanh thu) | Đầy đủ, xuất Excel |
| Nhật ký thao tác | — | — | — | ✓ |
| Cấu hình hệ thống | — | — | — | ✓ |
| Chatbot hỗ trợ (AI) | — | ✓ | — | — |
| Phân loại ảnh báo hỏng (AI) | — | Gửi ảnh | Xác nhận, sửa | Xác nhận, sửa |
| Ảnh trả xe, ảnh đội mũ (AI) | — | Gửi | Xem, xác nhận cờ vi phạm | Xem, xác nhận cờ vi phạm |
| Dự báo nhu cầu thuê xe (AI) | — | — | Xem dự báo và gợi ý | ✓ |
| Phát hiện bất thường (AI) | — | — | Nhận cảnh báo, xử lý | Nhận cảnh báo, xử lý |
| Dự đoán quãng đường còn đi được (AI) | Xem | Xem | Xem | Xem |
| Nguy cơ hỏng, bảo trì dự đoán (AI) | — | — | Xem, chuyển bảo trì | Xem, chuyển bảo trì |
| Phân loại, tóm tắt khiếu nại cước (AI) | — | Gửi khiếu nại | — | Xem, sửa loại |
| Nhóm hành vi người thuê (AI) | — | — | — | ✓ |
| Điểm lái | — | Của mình | Xem | Xem |
| Cảnh 3D cơ sở N | — | — | ✓ | ✓ |

Nguyên tắc phân quyền: nhân viên vận hành làm việc với xe nhưng không đụng tới tiền và giá. Mọi thao tác của quản trị viên liên quan đến tiền, giá, tài khoản và cấu hình đều ghi vào nhật ký.

## Giả định triển khai

- **Dữ liệu xe đến từ trình giả lập.** Một script gửi vị trí, tốc độ, trạng thái khóa, gia tốc, góc nghiêng (và % pin với xe điện) qua API, cho cả 3 loại xe. Khi xe thật hoàn thiện, thiết bị trên xe gọi cùng API đó. Trình giả lập có bảng điều khiển kịch bản cho quản trị viên dùng khi demo; đây là công cụ của trình giả lập, không thuộc danh sách yêu cầu.
- **Sự kiện lái phát hiện ngay trên xe.** Phanh gấp, tăng tốc gấp, đổ xe do thiết bị (trong môn học là trình giả lập) tự phát hiện rồi gửi kèm bản tin, vì chu kỳ gửi 10 giây quá thưa để bắt một lần phanh gấp; quá tốc độ do hệ thống tính từ tốc độ xe gửi lên.
- **Vùng chạy theo loại xe.** Scooter điện chỉ được chạy trong khuôn viên từng cơ sở (Luật TTATGT 36/2024, NĐ 168/2024); xe đạp điện và xe đạp thường được chạy giữa các cơ sở A, B và N. Ra khỏi vùng thì hệ thống cảnh báo cho nhân viên và nhắc người thuê quay lại, không chặn bằng phần cứng.
- **Công thức cước:** cước = phí mở khóa + đơn giá/phút × số phút thực tế + đơn giá/km × km tính cước. Km tính cước bằng độ dài tuyến gợi ý nếu đi đúng tuyến và trả xe ở bãi tại điểm đến; còn lại (lệch tuyến, đi một vòng rồi trả lại bãi cũ, trả ở bãi khác) dùng km thực tế. Lệch tuyến là cách tuyến gợi ý hơn 100 m liên tục quá 60 giây.
- **Số dư và nợ cước.** Cần tối thiểu 10.000đ để mở khóa. Cước vượt số dư thì số dư về 0, phần thiếu ghi thành nợ cước; còn nợ thì không thuê được, lần nạp sau trả nợ trước.
- **Thanh toán dùng VNPay môi trường sandbox**, không dùng tiền thật. Nếu tích hợp không kịp, quản trị viên nạp tiền thủ công (FR-33).
- **Loại người thuê xác định từ đuôi email**: @st.ueh.edu.vn là Sinh viên, @ueh.edu.vn là Giảng viên/Nhân viên.
- **App người thuê là web chạy trên trình duyệt điện thoại (PWA)**, dùng camera và GPS của trình duyệt; web quản trị chạy trên laptop. Chưa đăng nhập thì thấy trang mở đầu (chạy cả laptop lẫn điện thoại); QR trên xe mở thẳng vào app; đăng nhập xong rẽ sang app người thuê hoặc web quản trị theo vai trò.
- **Tìm đường dùng dịch vụ có sẵn** (OSRM hoặc OpenRouteService), không tự viết thuật toán.
- **Bãi xe là tọa độ + bán kính; vùng hoạt động là một hoặc nhiều đa giác** vẽ trên bản đồ (FR-30).
- **Các mốc thời gian là giá trị cấu hình** (10 phút đặt giữ, 15 phút khóa đăng nhập, 15 phút mất kết nối, 30 ngày lưu ảnh, sao lưu hằng ngày); khi demo dùng giá trị rút gọn. Các giá trị trong danh sách của FR-55 thì quản trị viên chỉnh trên màn cấu hình; các giá trị còn lại đặt trong tệp cấu hình khi triển khai.
- **AI dùng dịch vụ có sẵn khi có thể.** Chatbot, các tính năng chấm ảnh (báo hỏng, ảnh trả xe, ảnh đội mũ) và phân loại khiếu nại gọi API mô hình ngôn ngữ. Năm mô hình học máy (FR-43, FR-44, FR-45, FR-49, FR-51) huấn luyện trên vài nghìn chuyến sinh từ trình giả lập vì chưa có dữ liệu thật; trình giả lập phải mô phỏng thêm hao mòn xe và nhiều kiểu người thuê.
- **Cảnh 3D dựng cho cơ sở N.** Cơ sở A, B làm thêm nếu kịp, không tính vào yêu cầu.
- **Cảnh 3D dùng React Three Fiber (three.js) và drei.** Tòa nhà dựng từ footprint OpenStreetMap, xe và cây dùng model low-poly miễn phí. Tọa độ GPS quy đổi tuyến tính sang tọa độ cảnh theo một điểm gốc giữa cơ sở N. Giao diện người thuê vẫn dùng bản đồ 2D cho nhẹ.

## 1. Người thuê (và khách)

Phía người thuê có 23 FR và 6 NFR, xoay quanh luồng đăng ký, thuê xe, trả xe, thanh toán.

### FR – Tài khoản

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-01 | Đăng ký bằng email UEH và mật khẩu; loại người thuê tự gán theo đuôi email | Dễ | Gmail bị từ chối; email UEH hiện đúng loại |
| FR-02 | Xác thực email bằng mã OTP trước khi kích hoạt tài khoản | Vừa | Chưa nhập OTP thì không đăng nhập được |
| FR-03 ⟳ | Đăng nhập, đăng xuất | Dễ | Sai mật khẩu báo lỗi; sau khi đăng xuất, mở lại trang cần đăng nhập thì bị chuyển về màn hình đăng nhập |
| FR-04 ⟳ | Quên mật khẩu: đặt lại qua email; dùng chung cho người thuê, nhân viên vận hành và quản trị viên | Vừa | Link đặt lại đến hộp thư, đăng nhập bằng mật khẩu mới; thử với cả một tài khoản nhân viên vận hành |
| FR-05 ⟳ | Người thuê xem, sửa hồ sơ cá nhân; mọi vai trò có tài khoản (gồm nhân viên vận hành và quản trị viên) đổi được mật khẩu | Dễ | Thông tin mới được lưu; sau khi đổi mật khẩu, mật khẩu cũ không đăng nhập được |
| FR-06 ⟳ | Khách chưa đăng nhập xem được bản đồ xe và bảng giá | Dễ | Ở chế độ ẩn danh vẫn thấy bản đồ xe và bảng giá; bấm thuê thì bị chuyển sang đăng nhập |

### FR – Thuê xe

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-07 ⟳ | Bản đồ xe sẵn sàng và bãi xe, biểu tượng và bộ lọc theo loại xe; chạm vào xe xem mã xe, loại xe, và với xe điện thì thêm % pin, quãng đường còn đi được | Dễ | Xe hiện đúng vị trí trình giả lập gửi; lọc "xe đạp thường" chỉ còn xe đạp thường |
| FR-08 | Đặt giữ xe trong 10 phút, quá hạn tự hủy | Vừa | Xe đã giữ biến mất với người khác, hết hạn thì hiện lại |
| FR-09 | Mở khóa bằng quét QR hoặc nhập mã xe | Vừa | Quét QR in sẵn, xe chuyển sang "đang chạy" |
| FR-10 ⟳ | Từ chối mở khóa khi: số dư dưới 10.000đ; có nợ cước; xe điện có pin dưới 20%; xe có báo hỏng mức nặng chưa xong; đang có chuyến khác; tài khoản bị khóa | Dễ | Thử từng tình huống, mỗi tình huống có thông báo riêng |
| FR-11 ⟳ | Chọn điểm đến (bắt buộc trước khi mở khóa), hiện tuyến gợi ý kèm thời gian và cước ước tính | Khó | Không có điểm đến thì không mở khóa được; tuyến vẽ trên bản đồ kèm thời gian; cước ước tính khớp công thức với độ dài tuyến gợi ý |
| FR-12 ⟳ | Xem chuyến đang chạy: thời gian, quãng đường, cước tạm tính, vị trí xe; hiện thông báo nhắc khi cước tạm tính đạt 80% số dư | Vừa | Các số tăng dần, xe di chuyển trên bản đồ; nạp ít tiền rồi đi lâu thì thông báo nhắc hiện ra |
| FR-13 ⟳ | Kết thúc chuyến khi xe ở trong bán kính bãi; ngoài bán kính thì báo lỗi kèm bãi gần nhất; hệ thống khóa xe, tính cước, trừ ví | Vừa | Ngoài bãi báo lỗi và chỉ bãi gần nhất; trong bãi thì số dư giảm đúng số cước tính tay theo công thức |
| FR-14 ⟳ | Tính cước theo tuyến gợi ý; lệch tuyến thì tính theo km thực tế | Khó | Giả lập 2 chuyến cùng điểm đi, điểm đến (đúng tuyến và lệch tuyến): cước mỗi chuyến khớp công thức tính tay |
| FR-15 | Đánh giá chuyến đi (1–5 sao, nhận xét) | Dễ | Đánh giá hiện trong chi tiết chuyến bên quản trị |
| FR-52 (mới) | Điểm lái 0–100 cho mỗi chuyến. Thiết bị tự phát hiện phanh gấp, tăng tốc gấp, đổ xe và gửi kèm dữ liệu xe (FR-39); hệ thống tính thêm quá tốc độ từ tốc độ xe gửi lên. Điểm lái = max(0, 100 − 8 × phanh gấp − 5 × tăng tốc gấp − 10 × quá tốc độ − 20 × đổ xe), trọng số cấu hình được. Người thuê xem điểm kèm danh sách sự kiện (loại, thời điểm, vị trí) khi kết thúc chuyến và trong lịch sử chuyến; nhân viên và quản trị viên xem điểm trung bình 10 chuyến gần nhất trong hồ sơ người thuê, để tham khảo khi cân nhắc khóa tài khoản thủ công. Cạnh điểm lái, hệ thống so số lần phanh gấp, tăng tốc gấp, quá tốc độ trong 30 ngày với mức thường của những chuyến cùng loại xe, quãng đường và thời lượng (mức thường do mô hình học máy học từ lịch sử chuyến); phần so sánh không đổi điểm. Ngoài ba vai trò này không ai xem được điểm lái của một người thuê. Không làm thay đổi cước, hệ thống không tự khóa tài khoản | Vừa | Trình giả lập chạy một chuyến gài sẵn 2 lần phanh gấp và 1 lần tăng tốc gấp: 3 sự kiện được lưu đúng loại và thời điểm, điểm lái bằng 79, màn kết thúc chuyến và lịch sử chuyến liệt kê đúng 3 sự kiện; chuyến không có sự kiện được 100 điểm; hồ sơ người thuê bên quản trị hiện điểm trung bình khớp tính tay; đổi ID trong API sang người thuê khác để xem điểm lái bị từ chối |

### FR – Ví và hỗ trợ

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-16 | Nạp tiền vào ví qua VNPay sandbox | Khó | Thanh toán bằng thẻ test, số dư tăng |
| FR-17 | Xem số dư và lịch sử giao dịch | Dễ | Giao dịch mới hiện đầu danh sách |
| FR-18 | Xem lịch sử chuyến và xem lại lộ trình trên bản đồ | Vừa | Lộ trình khớp đường đi của trình giả lập |
| FR-19 | Báo hỏng xe: loại lỗi, mô tả, ảnh chụp | Vừa | Báo cáo kèm ảnh hiện bên quản trị |
| FR-20 ⟳ | Thông báo trong app, 6 loại: chuyến kết thúc; số dư dưới 10.000đ; báo hỏng đã xử lý; cước tạm tính đạt 80% số dư; kết quả khiếu nại cước (chấp nhận hoặc từ chối); yêu cầu trả xe khi xe bị xếp báo hỏng mức nặng giữa chuyến. Chuông hiện số chưa đọc; mở thông báo thì đánh dấu đã đọc | Vừa | Tạo lần lượt 6 tình huống, mỗi tình huống sinh đúng một thông báo; chuông hiện số chưa đọc, mở một thông báo thì số giảm 1 |
| FR-21 | Gửi khiếu nại cước, yêu cầu hoàn tiền cho một chuyến | Vừa | Yêu cầu hiện trong danh sách chờ duyệt (FR-34) |
| FR-54 (mới) | Người thuê theo dõi khiếu nại cước và báo hỏng của mình: một danh sách gồm các khiếu nại cước (chờ xử lý; đã chấp nhận kèm số tiền hoàn; đã từ chối) và các phiếu báo hỏng (mới, đang xử lý, đã xong) do chính người thuê gửi, mới nhất trước. Mở một mục thì xem lại nội dung đã gửi và kết quả. Người thuê không thấy loại, mức độ hay tóm tắt do AI gợi ý, ghi chú nội bộ và tên người xử lý; chỉ xem được mục của chính mình | Dễ | Gửi một khiếu nại và một báo hỏng: cả hai hiện ngay, trạng thái "chờ xử lý" và "mới"; quản trị viên chấp nhận hoàn 1.600đ và nhân viên đóng phiếu thì hai mục đổi thành "đã chấp nhận · hoàn 1.600đ" và "đã xong"; không mục nào hiện loại hay mức AI gợi ý; đổi ID trong API sang mục của người thuê khác bị từ chối |

### NFR – Người thuê

| ID | Nhóm | Yêu cầu | Độ khó | Cách kiểm chứng |
| --- | --- | --- | --- | --- |
| NFR-01 ⟳ | Dễ sử dụng | Dùng được trên điện thoại rộng từ 360 px; toàn bộ bằng tiếng Việt | Dễ | Trên điện thoại thật rộng 360 px: không có thanh cuộn ngang, mọi nút bấm được, không còn chữ tiếng Anh |
| NFR-02 ⟳ | Dễ sử dụng | Từ lúc mở app đến lúc mở khóa xe không quá 3 thao tác; riêng xe đạp điện không quá 4 thao tác (thêm bước chụp ảnh đội mũ). Bước xem tuyến gợi ý trước khi mở khóa là tùy chọn, không tính vào số thao tác | Dễ | Đếm số lần chạm khi demo |
| NFR-03 ⟳ | Hiệu năng | Thao tác thuê, trả xe phản hồi ≤ 2 giây, không tính thời gian chờ xe xác nhận lệnh (FR-40) và thời gian AI chấm ảnh (NFR-18) | Dễ | Tab Network của trình duyệt |
| NFR-04 ⟳ | Toàn vẹn | Số dư ví không bao giờ âm (phần thiếu ghi thành nợ cước); bấm kết thúc chuyến nhiều lần chỉ trừ tiền 1 lần; một giao dịch nạp chỉ cộng tiền 1 lần dù VNPay gọi lại nhiều lần | Vừa | Bấm liên tiếp, xem lịch sử giao dịch; chuyến có cước lớn hơn số dư thì số dư về 0 và hiện nợ cước |
| NFR-05 | Quyền riêng tư | Phải đồng ý điều khoản và quyền vị trí khi đăng ký; người thuê chỉ xem được dữ liệu của chính mình | Dễ | Đổi ID trong API sang người khác bị từ chối |
| NFR-06 ⟳ | Bảo mật | Sai mật khẩu 5 lần liên tiếp thì bị khóa đăng nhập tạm thời 15 phút | Dễ | Nhập sai 5 lần |

## 2. Nhân viên vận hành

Nhân viên vận hành có 8 FR, tập trung vào xe: theo dõi, điều khiển, bảo trì, xem lại chuyến.

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-22 ⟳ | Bản đồ đội xe 2D, màu theo trạng thái: sẵn sàng / đã đặt giữ / đang chạy / pin yếu / bảo trì / mất kết nối, biểu tượng theo loại xe; tự làm mới mỗi 10 giây | Vừa | Xe đổi màu khi trình giả lập đổi trạng thái |
| FR-23 ⟳ | Danh sách xe lọc theo loại xe, trạng thái, mức pin, bãi; xem chi tiết xe (lịch sử chuyến, báo hỏng) | Dễ | Lọc "pin < 20%" ra đúng danh sách |
| FR-24 ⟳ | Khóa hoặc mở xe từ xa, bật còi để tìm xe; khóa một xe đang di chuyển hoặc đang có chuyến thì giao diện hỏi lại trước khi gửi lệnh | Vừa | Trạng thái xe đổi trong ≤ 10 giây; khóa một xe đang chạy thì hiện bước hỏi lại, bấm hủy thì không có lệnh nào được gửi |
| FR-25 | Chuyển xe sang hoặc ra khỏi trạng thái bảo trì | Dễ | Xe bảo trì không hiện trên app người thuê |
| FR-26 ⟳ | Xử lý báo hỏng: nhận việc, cập nhật trạng thái mới / đang xử lý / đã xong, ghi chú. Xe có báo hỏng mức nặng chưa xong thì không cho thuê; nếu lúc đó xe đang có chuyến thì người thuê nhận yêu cầu trả xe ở bãi gần nhất, chuyến vẫn tiếp tục, cước tính tới lúc trả. Mức nhẹ vẫn cho thuê và hiện ghi chú | Vừa | Người báo nhận thông báo khi xong (FR-20); xe có báo hỏng nhẹ vẫn thuê được và hiện ghi chú; nâng một phiếu của xe đang có chuyến lên mức nặng: người thuê nhận yêu cầu trả xe, trả xong xe vẫn ở bảo trì |
| FR-27 ⟳ | Cảnh báo tự động: xe điện có pin < 20%; mất kết nối (xe đang đỗ không gửi dữ liệu quá 15 phút, hoặc xe đang chạy không gửi dữ liệu quá 1 phút); xe di chuyển khi không có chuyến (nghi bị trộm); xe ra khỏi vùng hoạt động của loại xe đó. Mỗi cảnh báo, kể cả cảnh báo của FR-44, có trạng thái mới / đang xử lý / đã xử lý; nhân viên nhận việc và đóng cảnh báo; hệ thống lưu người nhận việc và thời điểm đổi trạng thái | Vừa | Cho trình giả lập di chuyển xe đang đỗ: cảnh báo hiện ra; tắt trình giả lập của xe đang chạy: sau 1 phút có cảnh báo mất kết nối; nhận việc rồi đóng một cảnh báo: danh sách hiện đúng trạng thái, người nhận và thời điểm |
| FR-46 ⟳ | Cảnh 3D cơ sở N: tòa nhà, bãi xe, dock sạc và xe (model theo loại xe) hiển thị dạng 3D, xe di chuyển theo dữ liệu thời gian thực. Bấm vào xe hoặc bãi để xem trạng thái và thao tác (khóa/mở xe, bật còi, chuyển bảo trì). Chuyển qua lại được với bản đồ 2D (FR-22) | Khó | Bấm vào một xe trong cảnh 3D, khóa xe từ panel, xe đổi trạng thái |
| FR-53 (mới) | Danh sách và chi tiết chuyến bên quản trị: nhân viên vận hành và quản trị viên xem danh sách mọi chuyến, lọc theo khoảng thời gian, loại xe, người thuê và cờ vi phạm (chưa xét, đã xác nhận, đã bỏ). Chi tiết một chuyến gồm lộ trình trên bản đồ, thời gian, quãng đường, đánh giá, sự kiện lái và điểm lái, ảnh trả xe kèm kết quả AI, ảnh đội mũ, cờ vi phạm và kết quả xét cờ; xét cờ (xác nhận hoặc bỏ) làm ngay trong chi tiết. Chỉ quản trị viên thấy cước và tiền hoàn; nhân viên vận hành không nhận hai trường này ở cả giao diện lẫn API. Chỉ để xem, không sửa được dữ liệu chuyến | Dễ | Lọc "cờ vi phạm chưa xét" ra đúng các chuyến của kịch bản ảnh xe đổ nghiêng; mở một chuyến đã đánh giá thì thấy đúng số sao và nhận xét; đăng nhập nhân viên thì không có cột cước, gọi API chi tiết chuyến bằng token nhân viên thì không có trường cước; đăng nhập quản trị viên thì cước khớp giao dịch trừ cước trong ví người thuê |

## 3. Quản trị viên

Quản trị viên có toàn bộ quyền của nhân viên vận hành (FR-22 đến FR-27, FR-46 và FR-53), cộng thêm 12 FR về danh mục, tiền, giá, tài khoản, cấu hình và báo cáo. Phần này có 6 NFR áp dụng cho cả web quản trị.

### FR – Quản trị viên

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-28 ⟳ | Quản lý xe: thêm, sửa, xóa, chọn loại xe; tự sinh mã QR và mã thiết bị | Dễ | QR của xe mới quét được bằng app |
| FR-29 | Quản lý bãi xe: thêm, sửa, xóa (tọa độ, bán kính, sức chứa) | Dễ | Bãi mới hiện trên bản đồ app |
| FR-30 ⟳ | Vẽ vùng hoạt động (gán theo loại xe) và vùng cấm đỗ trên bản đồ; chặn kết thúc chuyến trong vùng cấm đỗ | Khó | Kết thúc chuyến trong vùng cấm bị từ chối; scooter điện chạy ra ngoài khuôn viên cơ sở thì có cảnh báo, còn xe đạp đi tới cơ sở khác thì không |
| FR-31 ⟳ | Quản lý người thuê: tìm kiếm, xem lịch sử (gồm vi phạm đã xác nhận), khóa hoặc mở khóa tài khoản | Dễ | Tài khoản bị khóa không thuê được xe |
| FR-32 ⟳ | Quản lý tài khoản nhân viên: tạo (hệ thống gửi email có link đặt mật khẩu tới nhân viên mới), gán vai trò, vô hiệu hóa | Dễ | Nhân viên mới nhận email, đặt mật khẩu qua link rồi đăng nhập được, chỉ thấy menu vận hành |
| FR-33 | Nạp hoặc hoàn tiền thủ công vào ví người thuê, bắt buộc ghi lý do | Dễ | Số dư trong app thay đổi, giao dịch có lý do |
| FR-34 ⟳ | Chấp nhận khiếu nại cước kèm số tiền hoàn (toàn bộ hoặc một phần) hoặc từ chối; chấp nhận thì tự cộng đúng số tiền đó vào ví | Vừa | Chấp nhận hoàn một phần: số dư tăng đúng số đó; từ chối: số dư giữ nguyên; cả hai trường hợp người thuê nhận thông báo kết quả |
| FR-35 ⟳ | Cấu hình bảng giá theo loại người thuê và loại xe (phí mở khóa, đơn giá/phút, đơn giá/km), có ngày hiệu lực | Vừa | Chuyến sau ngày hiệu lực tính theo giá mới; cùng quãng đường, xe đạp thường và scooter điện ra cước khác nhau |
| FR-36 ⟳ | Dashboard thống kê: số chuyến, doanh thu theo ngày, giờ cao điểm, tỉ lệ sử dụng xe, công suất bãi; lọc theo loại xe | Vừa | Số trên biểu đồ khớp số tính tay từ dữ liệu mẫu; tỉ lệ sử dụng xe = tổng phút có chuyến / tổng phút xe không bảo trì hay mất kết nối; công suất bãi = số xe đang đỗ / sức chứa |
| FR-37 ⟳ | Xuất báo cáo chuyến đi và doanh thu ra Excel | Dễ | Mở được file Excel vừa xuất, số dòng khớp số chuyến trong khoảng thời gian đã chọn |
| FR-38 | Xem nhật ký thao tác của nhân viên và quản trị viên, lọc theo người và thời gian | Vừa | Đổi giá xong, nhật ký hiện ai đổi, lúc nào |
| FR-55 (mới) | Cấu hình hệ thống: quản trị viên xem và sửa trên một màn các giá trị sau: thời hạn mã OTP; thời gian đặt giữ; thời gian khóa đăng nhập tạm thời; mốc mất kết nối (xe đang đỗ, xe đang chạy); trọng số điểm lái; tốc độ giới hạn theo loại xe. Các con số ghi trong yêu cầu khác (10 phút, 15 phút, 1 phút, trọng số 8/5/10/20) là giá trị mặc định. Mỗi giá trị có miền hợp lệ; ngoài miền thì không lưu và báo ngay tại ô sai. Giá trị mới áp dụng từ lần tính kế tiếp, không tính lại dữ liệu cũ. Mỗi lần sửa ghi nhật ký kèm giá trị cũ và mới. Chỉ quản trị viên xem và sửa được, kiểm tra cả ở API | Vừa | Đổi thời gian đặt giữ từ 10 xuống 2 phút: lượt giữ mới tự hủy sau 2 phút; đổi trọng số phanh gấp từ 8 lên 10: chuyến mới có 1 lần phanh gấp được 90 điểm, chuyến cũ giữ 92 điểm; nhập trọng số âm bị từ chối; nhật ký hiện đúng giá trị cũ và mới; token nhân viên gọi API cấu hình bị từ chối (403) |

### NFR – Web quản trị (nhân viên và quản trị viên)

| ID | Nhóm | Yêu cầu | Độ khó | Cách kiểm chứng |
| --- | --- | --- | --- | --- |
| NFR-07 | Hiệu năng | Vị trí xe trên bản đồ trễ ≤ 10 giây so với dữ liệu xe gửi lên | Vừa | Đổi vị trí trong trình giả lập và bấm giờ |
| NFR-08 | Hiệu năng | Dashboard thống kê tải ≤ 3 giây với 1.000 chuyến mẫu | Vừa | Tab Network của trình duyệt |
| NFR-09 ⟳ | Bảo mật | Phân quyền kiểm tra ở cả API, không chỉ ẩn menu: nhân viên gọi API sửa bảng giá hay API doanh thu bị từ chối (403) | Dễ | Gọi API bằng Postman với token nhân viên |
| NFR-10 | Truy vết | Mọi thao tác đổi giá, đổi tiền, khóa tài khoản đều ghi nhật ký; nhật ký không sửa, xóa được từ giao diện | Vừa | Không có nút sửa/xóa, API sửa bị từ chối |
| NFR-11 | Dễ sử dụng | Tối ưu cho màn hình laptop từ 1366 px; danh sách trên 50 dòng có phân trang | Dễ | Mở danh sách 1.000 chuyến mẫu |
| NFR-23 | Hiệu năng | Cảnh 3D chạy ≥ 30 FPS trên laptop với 50 xe; tải xong cảnh ≤ 5 giây | Vừa | Bật bộ đếm FPS (stats) khi demo |

## 4. Toàn hệ thống

Phần này gồm 2 FR giao tiếp với xe và 6 NFR áp dụng cho mọi vai trò.

### FR – Tích hợp IoT

| ID | Yêu cầu | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- |
| FR-39 ⟳ | Nhận dữ liệu từ xe: vị trí, tốc độ, trạng thái khóa, gia tốc và góc nghiêng; với xe điện thì thêm % pin. Gửi 10 giây/lần khi xe chạy, 5 phút/lần khi xe đỗ | Vừa | Dữ liệu trình giả lập gửi lên có trong CSDL, đủ các trường theo loại xe |
| FR-40 | Gửi lệnh xuống xe (khóa, mở, bật còi) và nhận xác nhận; sau 30 giây không có xác nhận thì báo thất bại | Vừa | Tắt trình giả lập rồi gửi lệnh, giao diện báo thất bại |

### NFR – Chung

| ID | Nhóm | Yêu cầu | Độ khó | Cách kiểm chứng |
| --- | --- | --- | --- | --- |
| NFR-12 | Bảo mật | Mật khẩu lưu dạng băm (bcrypt), không lưu bản gốc | Dễ | Mở bảng người dùng trong CSDL |
| NFR-13 | Bảo mật | Toàn bộ hệ thống chạy qua HTTPS khi triển khai | Dễ | Link demo có biểu tượng ổ khóa |
| NFR-14 | Bảo mật | Mỗi xe xác thực bằng mã thiết bị riêng; dữ liệu gửi từ mã lạ bị từ chối | Vừa | Gửi dữ liệu bằng mã sai |
| NFR-15 ⟳ | Tin cậy | Sao lưu CSDL tự động mỗi ngày và khôi phục được từ bản sao lưu | Vừa | Có tệp sao lưu mới sau mỗi chu kỳ; khôi phục bản sao lưu sang CSDL trống thành công |
| NFR-16 | Triển khai | Đóng gói bằng Docker, khởi chạy toàn bộ hệ thống bằng một lệnh docker-compose | Vừa | Chạy trên máy mới |
| NFR-17 | Bảo trì | Tài liệu API tự sinh theo chuẩn OpenAPI (Swagger) | Dễ | Mở trang /docs |

## 5. Tính năng AI

Hệ thống có 10 tính năng AI, vai trò nào cũng được hưởng lợi. FR-41, FR-42, FR-47, FR-48 và FR-50 gọi API mô hình ngôn ngữ có sẵn. FR-43, FR-44, FR-45, FR-49 và FR-51 là mô hình học máy tự huấn luyện trên dữ liệu sinh từ trình giả lập. Điểm lái (FR-52) tính bằng công thức nên không xếp vào nhóm AI; riêng phần so với mức thường đứng cạnh điểm dùng mô hình học máy.

### FR – AI

| ID | Yêu cầu | Vai trò dùng | Độ khó | Cách kiểm chứng khi demo |
| --- | --- | --- | --- | --- |
| FR-41 | Chatbot hỗ trợ: trả lời về giá cước, cách thuê và trả xe; tra số dư và lịch sử chuyến của chính người hỏi; hướng dẫn tạo báo hỏng | Người thuê | Dễ | Hỏi "Số dư của tôi bao nhiêu?", bot trả lời đúng số dư trong ví |
| FR-42 ⟳ | Tự phân loại ảnh báo hỏng: AI gợi ý loại lỗi (lốp, phanh, tay lái, xích/bàn đạp, gãy vỡ, khác) và mức độ nhẹ/nặng. Báo hỏng mức nặng tự chuyển xe sang bảo trì | Người thuê gửi, nhân viên xác nhận | Dễ | Gửi ảnh lốp xẹp: phiếu hiện loại lỗi "Lốp"; gửi ảnh gãy khung: mức "nặng" và xe chuyển sang bảo trì |
| FR-43 ⟳ | Dự báo số lượt thuê theo bãi và khung giờ cho 7 ngày tới; gợi ý bãi cần thêm hoặc bớt xe | Nhân viên vận hành, quản trị viên | Khó | Biểu đồ dự báo đặt cạnh dữ liệu thực của tập kiểm thử; bãi có lượt thuê dự báo lớn hơn số xe đang đỗ được gợi ý "thêm xe", bãi có số xe từ gấp đôi lượt thuê dự báo trở lên được gợi ý "bớt xe" |
| FR-44 ⟳ | Phát hiện bất thường bằng học máy (Isolation Forest) trên dữ liệu xe: xe bị đổ (từ góc nghiêng, kể cả khi đang đỗ), lộ trình lạ, và với xe điện thì thêm hao pin bất thường. Tạo cảnh báo kèm mức độ, bổ sung cho cảnh báo theo ngưỡng ở FR-27 | Nhân viên vận hành, quản trị viên | Vừa | Chạy kịch bản giả lập xe đổ, cảnh báo hiện trong ≤ 1 phút |
| FR-45 ⟳ | Dự đoán quãng đường còn đi được của từng xe điện từ % pin và lịch sử hao pin (mô hình hồi quy). Kết quả hiện trên bản đồ (FR-07); nhắc người thuê khi pin không đủ đến điểm đến đã chọn (FR-11) | Khách, người thuê (trên bản đồ); nhân viên, quản trị viên xem | Vừa | So quãng đường dự đoán với quãng đường xe giả lập đi được thực tế |
| FR-47 | Ảnh trả xe: khi kết thúc chuyến, người thuê chụp ảnh xe; GPS phải nằm trong bán kính bãi (FR-13) và AI chấm xe đỗ ngay ngắn. Không đạt thì chụp lại tối đa 2 lần; vẫn không đạt thì chuyến vẫn kết thúc nhưng bị gắn cờ vi phạm để nhân viên vận hành xác nhận, vi phạm đã xác nhận ghi vào hồ sơ người thuê | Người thuê gửi, nhân viên xác nhận cờ | Vừa | Chụp ảnh xe đổ nghiêng: AI báo không đạt, chuyến vẫn kết thúc, cờ vi phạm hiện bên quản trị; xác nhận xong thì vi phạm hiện trong hồ sơ người thuê (FR-31) |
| FR-48 | Ảnh đội mũ trước khi mở khóa: bắt buộc với xe đạp điện (theo luật), có thể bỏ qua với xe đạp thường, không có với scooter điện. AI không thấy mũ bảo hiểm thì từ chối mở khóa và cho chụp lại | Người thuê | Vừa | Ảnh không đội mũ bị từ chối mở khóa xe đạp điện; ảnh có đội mũ thì mở được; scooter điện không có bước chụp |
| FR-49 (mới) | Bảo trì dự đoán: mỗi ngày, mô hình học máy tính nguy cơ phát sinh báo hỏng trong 7 ngày tới của từng xe, từ km và số chuyến kể từ lần bảo trì gần nhất; số lần phanh gấp, tăng tốc gấp, quá tốc độ; số lần xe bị đổ (theo FR-44, gồm cả khi đỗ); lịch sử báo hỏng; số ngày kể từ khi xe được thêm vào hệ thống; tốc độ hao pin (xe điện). Chạy mỗi ngày, quản trị viên bấm chạy lại ngay được. Hiện danh sách xe xếp theo nguy cơ, mỗi xe kèm 1–3 yếu tố đóng góp nhiều nhất; nhân viên tự chọn xe để chuyển bảo trì, hệ thống không tự chuyển. Khác FR-44: FR-44 phát hiện sự cố đang xảy ra và gửi cảnh báo, FR-49 chỉ hiện danh sách xếp hạng | Nhân viên vận hành, quản trị viên | Khó | Bấm chạy lại: danh sách xếp theo nguy cơ giảm dần, mỗi xe có yếu tố đóng góp; xe giả lập chạy nhiều km và đổ nhiều lần nằm trong 10 xe đầu và vẫn sẵn sàng cho tới khi nhân viên chuyển. Trên tập kiểm thử: trong 10 xe nguy cơ cao nhất, ít nhất 5 xe thực sự phát sinh báo hỏng trong 7 ngày sau đó, cao hơn luật "kiểm tra sau mỗi N km" trên cùng tập; bảng kết quả ghi cả tỉ lệ nền |
| FR-50 (mới) | Phân loại và tóm tắt khiếu nại cước: AI gợi ý loại khiếu nại (GPS nhiễu hoặc lộ trình sai, tính sai thời gian, xe hỏng giữa chuyến, không kết thúc được chuyến, trừ tiền trùng, khác) và viết tóm tắt 2–3 câu từ nội dung khiếu nại và dữ liệu của chính chuyến đó (thời gian, quãng đường, cước, báo hỏng người thuê gửi trong chuyến; có FR-11, FR-14 thì thêm lệch tuyến và cước ước tính). Chỉ gửi cho dịch vụ AI dữ liệu của chuyến bị khiếu nại; xong trong ≤ 10 giây. Danh sách chờ duyệt (FR-34) hiện loại và tóm tắt, lọc theo loại; quản trị viên sửa được loại và vẫn tự quyết định hoàn tiền | Người thuê gửi, quản trị viên duyệt | Dễ | Gửi khiếu nại "xe hỏng phanh giữa đường nên phải dắt về" cho một chuyến có báo hỏng gửi trong lúc đi: trong ≤ 10 giây phiếu hiện loại "xe hỏng giữa chuyến" và tóm tắt nêu đúng báo hỏng đó; lọc theo loại thì phiếu hiện ra; đổi loại bằng tay thì loại mới được lưu. Trên 30 khiếu nại mẫu gán nhãn tay: đúng ≥ 70%, không tóm tắt nào nêu dữ kiện trái với dữ liệu chuyến |
| FR-51 (mới) | Phân cụm hành vi người thuê: mỗi tuần (quản trị viên bấm chạy lại ngay được), gom người thuê có từ 3 chuyến trong 30 ngày thành các nhóm bằng K-means (đặc trưng: tỉ lệ chuyến giữa các cơ sở, quãng đường và thời gian trung bình, tỉ lệ chuyến giờ cao điểm, tỉ lệ chuyến cuối tuần, số ngày có chuyến; số nhóm chọn theo silhouette). Mỗi nhóm có tên gợi ý như "đi liên cơ sở giờ cao điểm", "đi ngắn trong khuôn viên", "dùng cuối tuần", quản trị viên đổi tên được. Dashboard của quản trị viên (FR-36) thêm biểu đồ số người thuê, số chuyến và doanh thu theo nhóm, lọc theo loại người thuê và loại xe; nhân viên vận hành không thấy. Biểu đồ chỉ hiện số liệu tổng hợp, không có tên hay mã người thuê, nhóm dưới 5 người gộp vào "Khác"; chỉ để tham khảo khi đặt bảng giá | Quản trị viên | Vừa | Trình giả lập sinh chuyến cho 3 kiểu người thuê gài sẵn, mỗi kiểu ≥ 20 người có từ 3 chuyến trong 30 ngày. Bấm chạy lại: 3 kiểu rơi vào 3 nhóm khác nhau, mỗi nhóm chứa ≥ 80% người của kiểu tương ứng; tên gợi ý khớp đặc điểm kiểu đã gài; đổi tên nhóm được lưu; số trên biểu đồ khớp tính tay, lọc theo loại xe thì số đổi đúng; tài khoản nhân viên không thấy biểu đồ; thêm một kiểu chỉ 3 người thì hiện nhóm "Khác" |

### NFR – AI

| ID | Nhóm | Yêu cầu | Độ khó | Cách kiểm chứng |
| --- | --- | --- | --- | --- |
| NFR-18 ⟳ | Hiệu năng | Chatbot phản hồi ≤ 5 giây; phân loại ảnh báo hỏng, chấm ảnh trả xe và chấm ảnh đội mũ mỗi loại ≤ 10 giây | Dễ | Bấm giờ khi demo |
| NFR-19 | Bảo mật | Chatbot chỉ truy cập dữ liệu của người đang chat; khóa API (API key) của dịch vụ AI chỉ lưu ở server, không nằm trong mã nguồn app | Dễ | Hỏi số dư của người khác bị từ chối |
| NFR-20 ⟳ | Kiểm soát | Kết quả AI chỉ là gợi ý: nhân viên sửa được loại lỗi AI đề xuất và xác nhận hoặc bỏ cờ vi phạm; chatbot không tự thực hiện giao dịch tiền. Ngoại lệ duy nhất: AI được chặn mở khóa xe đạp điện khi không thấy mũ (FR-48), vì lúc đó chưa phát sinh tiền | Dễ | Sửa loại lỗi trên phiếu báo hỏng; bỏ một cờ vi phạm |
| NFR-21 ⟳ | Độ chính xác | Mô hình dự báo có sai số MAPE ≤ 30% trên tập kiểm thử; phân loại ảnh báo hỏng, chấm ảnh trả xe và chấm ảnh đội mũ mỗi loại đúng ≥ 70% trên 30 ảnh mẫu | Vừa | Bảng kết quả đánh giá trong báo cáo |
| NFR-22 | Độ chính xác | Phát hiện đúng ≥ 8/10 tình huống bất thường giả lập (đổ xe, lộ trình lạ, hao pin bất thường); dự đoán quãng đường sai số trung bình ≤ 20% | Vừa | Chạy bộ kịch bản giả lập, bảng kết quả trong báo cáo |
| NFR-24 | Quyền riêng tư | Ảnh trả xe và ảnh đội mũ chỉ chính người thuê, nhân viên vận hành và quản trị viên xem được. Ảnh đội mũ tự xóa sau 30 ngày; ảnh trả xe tự xóa sau 30 ngày, trừ khi chuyến bị gắn cờ vi phạm hoặc có khiếu nại | Dễ | Đổi ID ảnh trong API sang người khác bị từ chối; ảnh quá hạn không còn trong kho lưu, ảnh của chuyến có cờ vi phạm vẫn còn |

## Ngoài phạm vi

| Hạng mục | Lý do |
| --- | --- |
| Gắn xe thật (ESP32 + 4G của đồ án tốt nghiệp) | Môn học dùng trình giả lập; xe thật gọi cùng API ở giai đoạn sau |
| Thông báo đẩy qua Firebase (FCM) | Đã có thông báo trong app (FR-20) |
| Giới hạn tốc độ, vùng giảm tốc | Phụ thuộc phần cứng trên xe |
| Tạm dừng chuyến, mã khuyến mãi, điều chuyển xe giữa các bãi | Không nằm trên luồng chính, làm tăng số yêu cầu phải bảo vệ |
| Hệ quả tự động của vi phạm, điểm lái hay nhóm hành vi (phạt tiền, đổi giá, tự khóa tài khoản) | Không làm: hồ sơ vi phạm và điểm lái chỉ để xem, nhóm hành vi chỉ để tham khảo khi đặt giá; quản trị viên tự quyết khóa tài khoản (FR-31) |
| Cảnh 3D cơ sở A và B | Làm thêm nếu kịp, không tính vào yêu cầu |
| Uptime 99%, 200 người dùng đồng thời, test coverage 60% | Khó chứng minh trong buổi bảo vệ |
