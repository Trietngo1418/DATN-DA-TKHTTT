# Kịch bản demo năm hành trình

Năm hành trình UJ-1 tới UJ-5 của PRD, chạy trên stack đã khởi tạo bằng `sh scripts/demo-init.sh`.
Mỗi bước ghi ai làm, ở đâu, bấm gì, và thấy gì thì đạt. Chuyến có chọn điểm đến thì xe ảo tự
chạy tới bãi đó, không cần bấm gì thêm. Sự cố bấm ở màn `/admin/gia-lap` của Quản trị viên: bên
trái chọn xe (xe đang có chuyến xếp đầu và được chọn sẵn), bên phải bấm một nút là gửi ngay. Đi
hết mất khoảng 40 phút.

## Chuẩn bị

1. Sửa `.env` theo `docs/demo/khoi-tao.md`. Khoảng 30 phút trước buổi demo, chạy
   `sh scripts/demo-init.sh --refresh-trips` để ghi lại Chuyến mẫu theo giờ đó. Đạt khi dòng cuối
   là `demo-check: đạt, …`.
2. Khoảng 6 phút sau, Cảnh báo đổ xe do bước kiểm mở sẽ hiện "đã hết". Lúc đó mới bấm "Nhận việc"
   rồi "Đã xử lý" cho nó (lý do ở mục cuối của `docs/demo/khoi-tao.md`).
3. Mở mỗi vai trò ở một trình duyệt riêng, hay một cửa sổ ẩn danh. Cùng một địa chỉ thì các tab
   dùng chung phiên đăng nhập.

| Vai trò | Tài khoản | Mở ở |
| --- | --- | --- |
| Người thuê mới (Khoa) | tạo ở UJ-1 | Điện thoại qua tunnel `PUBLIC_BASE_URL/app`; không có tunnel thì cửa sổ Chrome hẹp `http://localhost:8080/app` |
| Người thuê sinh viên (Lan) | `lananh.nguyen@st.ueh.edu.vn` | Như trên |
| Người thuê giảng viên (Hà, vai Minh ở UJ-3) | `ha.pham@ueh.edu.vn` | Như trên, trình duyệt khác |
| Nhân viên vận hành (Hùng) | `vanhanh@ueh.edu.vn` | Edge `http://localhost:8080/admin` |
| Quản trị viên (Thảo) | `quantri@ueh.edu.vn` | Chrome `http://localhost:8080/admin`; tab thứ hai `/admin/gia-lap` |

Mật khẩu mọi tài khoản mẫu: `ueh-demo-2026`. Thư hệ thống gửi xem ở Mailpit `http://localhost:8025`.
Tên hiện trên màn và trong nhật ký: Lan là Nguyễn Lan Anh, Hà là Phạm Thu Hà, Hùng là Lê Hoàng
Hùng, Thảo là Trần Minh Quân.

4. Nạp trước 100.000đ cho Lan. Tài khoản mẫu mới tạo có Ví 0đ, dưới mức 10.000đ để mở khóa:

   ```
   docker compose exec api python -m app.cli wallet-credit lananh.nguyen@st.ueh.edu.vn 100000 "Nạp trước buổi demo"
   ```

5. Ảnh mẫu. Chưa có `ANTHROPIC_API_KEY` thì AI chạy bản giả. Ảnh đội mũ và ảnh trả xe chấm theo
   tên tệp, nên ảnh chụp bằng app luôn đạt. Để demo ca trượt, chép vào máy hai ảnh JPG bất kỳ,
   đặt đúng tên `khongmu.jpg` (viết liền) và `xe-nghieng.jpg`, rồi chọn bằng nút "Chọn ảnh có
   sẵn". Báo hỏng thì bản giả chấm theo lời mô tả: có "lốp" là lỗi lốp, có "nặng" là mức nặng.
   Có khóa thì chụp ảnh thật: không đội mũ, xe đổ nghiêng, lốp xẹp.
6. Xe ảo vừa mở khóa tự chạy: chuyến có điểm đến thì chạy đúng đường app vẽ cho người thuê tới bãi đó (đổi điểm
   đến giữa chuyến thì xe đổi hướng theo); chuyến không có điểm đến thì sau 5 giây chạy một tuyến
   ngẫu nhiên gần nó. Muốn xe tới một bãi khác, bấm tên bãi ở mục "Chạy tới" của màn giả lập.
7. Mã xe dưới đây chỉ là ví dụ. Chuyến mẫu đổi vị trí xe mỗi lần khởi tạo, nên chọn xe theo bãi
   và loại xe đang thấy trên bản đồ.

## Thứ tự trình diễn

Chuyến buổi chiều của UJ-2 dài khoảng 10 km. Bấm "Tua nhanh ×10" ở màn giả lập thì xe tới Cơ sở B
sau khoảng 4 phút, nên đi lần lượt UJ-1 tới UJ-5. Muốn chạy thời gian thật (khoảng 35 phút) thì
bỏ bước tua nhanh, để chuyến chạy nền trong lúc trình bày UJ-3 tới UJ-5, rồi quay lại bước 7.

## UJ-1 Khoa đăng ký và nạp 50.000đ

| # | Ai, ở đâu | Thao tác | Kết quả mong đợi |
| --- | --- | --- | --- |
| 1 | Khoa, app | Bản đồ xe khi chưa đăng nhập, mở "Bảng giá" | Thấy xe sẵn sàng và Bảng giá; bấm mở khóa thì app chuyển sang đăng nhập |
| 2 | Khoa, app | "Đăng ký" với `khoa.demo@gmail.com` | Báo "Hãy dùng email trường đuôi @st.ueh.edu.vn hoặc @ueh.edu.vn.", không tạo tài khoản |
| 3 | Khoa, app | Đổi email thành `khoa.demo@st.ueh.edu.vn`, mật khẩu từ 8 ký tự, đồng ý điều khoản và cho dùng vị trí, gửi | Sang màn Kích hoạt, chờ nhập mã |
| 4 | Khoa, Mailpit | Mở thư mới nhất, chép mã 6 số, nhập vào app | Tài khoản kích hoạt, vào thẳng bản đồ xe; Hồ sơ ghi loại Sinh viên |
| 5 | Khoa, app | Ví → "Nạp tiền" → chọn 50.000đ → "Nạp 50.000đ qua VNPay" | Có khóa sandbox: trang VNPay, trả bằng thẻ test ở dòng FR-16 của `docs/demo/checklist.md`. Không có khóa: cổng giả trả tiền ngay. Cả hai về màn "Đã nạp tiền", Ví 50.000đ |
| 6 | Khoa, app | Chạm một xe đạp ở Bãi ký túc xá → "Chọn điểm đến" → Bãi tòa N1 → mở khóa; ở màn ảnh đội mũ bấm "Bỏ qua, mở khóa luôn" | Sang Chuyến đang chạy |
| 7 | Khoa, app | Chờ, không bấm gì | Xe tự chạy trên bản đồ của Khoa, khoảng 1 phút thì dừng ở Bãi tòa N1 |
| 8 | Khoa, app | Xe dừng thì "Kết thúc chuyến", chụp ảnh trả xe | Màn kết thúc: Cước = 500đ + 100đ × số phút (làm tròn lên) + 200đ/km. Ví trừ đúng số đó |

## UJ-2 Lan đi học

Buổi sáng, scooter điện từ ký túc xá tới giảng đường:

| # | Ai, ở đâu | Thao tác | Kết quả mong đợi |
| --- | --- | --- | --- |
| 1 | Lan, app | Lọc "Scooter điện", chạm một xe ở Bãi ký túc xá | Thẻ xe có mã, % pin và quãng đường còn đi được |
| 2 | Lan, app | Ca lỗi: màn quét → "Nhập mã xe" → mã một xe đang pin yếu (Danh sách xe của web quản trị, lọc pin dưới 20%) | Hộp thoại từ chối mở khóa: "Pin … còn …%, xe điện cần từ 20% mới cho thuê." |
| 3 | Lan, app | Xe ở bước 1 → "Chọn điểm đến" → Bãi giảng đường → mở khóa | Thấy tuyến, thời gian và Cước ước tính; đang mở khóa lướt qua dưới 1 giây, sang Chuyến đang chạy |
| 4 | Lan, app | Chờ, không bấm gì | Xe tự chạy trên bản đồ của Lan và bản đồ đội xe, khoảng 1,5 phút thì dừng ở Bãi giảng đường |
| 5 | Lan, app | "Kết thúc chuyến", chụp ảnh trả xe | Cước = 2.000đ + 500đ × số phút + 1.000đ/km; có Điểm lái; chấm sao; Ví trừ đúng số đó |

Buổi chiều, xe đạp điện từ quảng trường sang Cơ sở B:

| # | Ai, ở đâu | Thao tác | Kết quả mong đợi |
| --- | --- | --- | --- |
| 1 | Lan, app | Chạm một xe đạp điện ở Bãi quảng trường → "Chọn điểm đến" → Bãi cổng chính B | Tuyến khoảng 10 km sang Cơ sở B, Cước ước tính; pin không đủ tới nơi thì app nhắc |
| 2 | Lan, app | Mở khóa. Ở màn ảnh đội mũ, "Chọn ảnh có sẵn" → `khongmu.jpg` | "Chưa thấy mũ bảo hiểm trong ảnh…", chưa mở khóa |
| 3 | Lan, app | "Chụp" một ảnh bình thường | Ảnh đạt, xe mở khóa, sang Chuyến đang chạy |
| 4 | Lan, app | Chờ, không bấm gì | Xe tự chạy khoảng 17 km/h về phía Cơ sở B |
| 5 | Quản trị viên, Trình giả lập | Xe của Lan nằm ở mục "Đang có chuyến" (chuyến mới nhất đứng đầu, được chọn sẵn). Bấm "Phanh gấp" | "Đã gửi "Phanh gấp" …"; Chuyến ghi một lần phanh gấp |
| 6 | Lan, app | Ca lỗi: bấm "Kết thúc chuyến" khi xe còn trên đường | Hộp thoại "Chưa trả xe ở đây được", nhãn "Ngoài bãi xe", nêu bãi gần nhất; bấm "Tiếp tục chuyến" |
| 6b | Quản trị viên, Trình giả lập | Bấm "Tua nhanh ×10" | Nút chuyển sang đang bật; xe vẫn báo khoảng 17 km/h nhưng tới Bãi cổng chính B sau khoảng 4 phút |
| 7 | Lan, app | Khi xe đã dừng ở Bãi cổng chính B: "Kết thúc chuyến". Ảnh trả xe chọn `xe-nghieng.jpg` ba lần | Hai lần đầu báo dựng lại xe rồi chụp lại; lần ba Chuyến vẫn kết thúc và bị gắn Cờ vi phạm |
| 8 | Lan, app | Xem màn kết thúc | Cước = 1.000đ + 250đ × số phút + 500đ/km; Điểm lái 92 (trừ 8 cho một lần phanh gấp); Ví trừ đúng số đó |

Ca lỗi báo hỏng nặng giữa chuyến nằm ở UJ-4, bước 8 tới 12.

## UJ-3 Minh khiếu nại Cước

Vai Minh do tài khoản giảng viên `ha.pham@ueh.edu.vn` đóng. Tài khoản này chưa có tiền.

| # | Ai, ở đâu | Thao tác | Kết quả mong đợi |
| --- | --- | --- | --- |
| 1 | Hà, app | Mở khóa một scooter điện | Từ chối: số dư dưới 10.000đ |
| 2 | Quản trị viên, web | "Người thuê" → tìm Phạm Thu Hà → hồ sơ → "Điều chỉnh số dư" → Nạp thủ công 100.000đ, lý do "Nạp tại phòng quản lý xe" | Ví của Hà 100.000đ; giao dịch "Nạp thủ công" có lý do |
| 3 | Hà, app | Chạm một scooter điện ở Bãi giảng đường → "Chọn điểm đến" → Bãi ký túc xá → mở khóa | Mở được |
| 4 | Hà, app | Chờ, không bấm gì | Xe tự tới Bãi ký túc xá sau khoảng 1,5 phút |
| 5 | Hà, app | "Kết thúc chuyến", chụp ảnh trả xe | Cước theo giá giảng viên: 2.400đ + 600đ × số phút + 1.200đ/km |
| 6 | Hà, app | Lịch sử chuyến → mở chuyến vừa đi → "Gửi khiếu nại cước": "GPS nhảy, quãng đường tính dài hơn tôi đi", mong hoàn 2.000đ | Mục Khiếu nại và báo hỏng có khiếu nại "Chờ xử lý" |
| 7 | Quản trị viên, web | "Tiền và khiếu nại" → mở khiếu nại của Hà | AI xếp vào loại "GPS nhiễu hoặc lộ trình sai", có tóm tắt và lộ trình chuyến trên bản đồ |
| 8 | Quản trị viên, web | "Chấp nhận", số tiền hoàn 2.000đ → "Chấp nhận, hoàn 2.000đ" | Hà nhận thông báo; Ví cộng 2.000đ "Hoàn khiếu nại"; khiếu nại ghi "Đã chấp nhận" |

## UJ-4 Hùng vận hành đội xe

| # | Ai, ở đâu | Thao tác | Kết quả mong đợi |
| --- | --- | --- | --- |
| 1 | Hùng, web | "Nguy cơ hỏng" | Danh sách xe xếp theo Nguy cơ, mỗi xe 1 tới 3 yếu tố viết bằng lời và việc nên kiểm |
| 2 | Hùng, web | Xe đứng đầu → "Vào bảo trì" | "Đã chuyển … vào bảo trì."; xe biến khỏi bản đồ người thuê |
| 3 | Quản trị viên, Trình giả lập | Mục "Xe khác" → bấm một scooter đang đỗ → "Di chuyển khi không có chuyến" | Vài giây sau, Hùng thấy Cảnh báo "Xe chạy khi không có chuyến" mức cao, chấm xe di chuyển trên bản đồ |
| 4 | Hùng, web | Bấm xe đó trên bản đồ | Panel ghi "khóa: đóng" mà xe vẫn có tốc độ, tức xe bị dắt đi; nút là "Mở khóa xe" và "Bật còi" |
| 5 | Hùng, web | "Bật còi" | "Đã bật còi …" sau khoảng 1 giây |
| 6 | Quản trị viên, Trình giả lập | Vẫn xe đó, bấm "Về bình thường". Hùng: Cảnh báo → "Nhận việc" → "Đã xử lý" | Xe đứng yên; Cảnh báo chuyển "Đã xử lý" |
| 7 | Hùng, web | "Cảnh 3D" → bấm một xe đang đỗ ở Cơ sở N → "Mở khóa xe". Năm giây sau Trình giả lập cho xe tự chạy, như xe bị mở mà không có chuyến. Bấm "Khóa xe" | Hỏi lại "Khóa … khi xe đang chạy … km/h?". Bấm hủy thì không có lệnh nào gửi đi. Bấm "Khóa …" thì "Đã khóa …" trong ≤ 10 giây (stack thử: dưới 1 giây) |
| 8 | Hà, app | Mở khóa một scooter điện. Đang đi: "Báo hỏng" → loại lỗi "Lốp" → "Chụp ảnh" → "Mô tả thêm": "Lốp xẹp nặng" → "Gửi báo hỏng" | Mục Khiếu nại và báo hỏng có phiếu mới |
| 9 | Hùng, web | "Báo hỏng" → mở phiếu mới | AI đoán lỗi lốp, mức nặng; xe đã vào bảo trì theo mức nặng |
| 10 | Hà, app | Xem Chuyến đang chạy | Màn yêu cầu trả xe vì xe hỏng nặng |
| 11 | Quản trị viên, Trình giả lập; Hà, app | Xe của Hà (mục "Đang có chuyến", gõ mã xe vào ô tìm nếu có nhiều xe) → bấm bãi gần nhất ở mục "Chạy tới"; xe dừng thì Hà "Kết thúc chuyến" | Chuyến kết thúc; xe vẫn ở bảo trì |
| 12 | Hùng, web | Phiếu đó: "Xác nhận và nhận việc" → "Đóng phiếu". Bản đồ đội xe → bấm xe → "Ra bảo trì" | Hà nhận thông báo phiếu đã xong; xe về "Sẵn sàng" và hiện lại trên bản đồ người thuê |
| 13 | Hùng, web | "Chuyến" → lọc "Chờ xét vi phạm" → mở chuyến chiều của Lan → "Xác nhận vi phạm" | Hỏi lại; xác nhận xong vi phạm ghi vào hồ sơ Lan, không phạt tiền hay khóa tài khoản |

Ca lỗi khóa thất bại, làm sau bước 7:

| # | Ai, ở đâu | Thao tác | Kết quả mong đợi |
| --- | --- | --- | --- |
| 1 | Hùng, web | Mở khóa một xe đang đỗ khác từ panel, chờ xe tự chạy | Panel có "Khóa xe" |
| 2 | Quản trị viên, Trình giả lập | Tìm mã xe đó → bấm "Mất kết nối 2 phút" | Xe ngừng gửi bản tin |
| 3 | Hùng, web | "Khóa xe" → xác nhận | Sau 30 giây: "Chưa khóa được …: xe chưa xác nhận sau 30 giây. Ra tận nơi kiểm tra xe." |
| 4 | Hùng, web | Chờ xe nối lại (2 phút), khóa lần nữa | "Đã khóa …" |

## UJ-5 Thảo quản trị

| # | Ai, ở đâu | Thao tác | Kết quả mong đợi |
| --- | --- | --- | --- |
| 1 | Quản trị viên, web | "Báo cáo thống kê" → tab "Nhóm hành vi" | Có các nhóm "Đi liên cơ sở giờ cao điểm", "Đi ngắn trong khuôn viên", "Dùng cuối tuần", mỗi nhóm có số người và đặc điểm |
| 2 | Quản trị viên, web | "Bãi xe, vùng, giá" → "Bảng giá" → "Thêm dòng giá": Sinh viên, Scooter điện, 1.500đ mở khóa, 400đ/phút, 800đ/km, hiệu lực từ 0 giờ ngày mai | "Đã thêm dòng giá."; dòng mới "Chờ tới ngày"; Bảng giá trong app vẫn là giá cũ |
| 3 | Quản trị viên, web | "Báo cáo thống kê" → tab "Vận hành" | Biểu đồ lượt thuê thực tế cạnh dự báo, tuần trước và khoảng dự báo 80%; bảng Bãi xe gợi ý thêm xe hay bớt xe |
| 4 | Quản trị viên, web | "Bản đồ đội xe" | Khối "Trước cao điểm" nêu bãi thiếu xe ở khung cao điểm kế tiếp và bãi nên lấy xe sang. Dữ liệu mẫu có nhóm tan lớp lấy xe ở Bãi tòa N1 lúc 16–17 giờ ngày thường |
| 5 | Quản trị viên, web | "Danh sách xe" → "Thêm xe": Xe đạp, mã `N-90`, Bãi giảng đường, chọn "Xe giả lập" → "Lưu". Làm năm lần, mã `N-90` tới `N-94` | Mỗi lần: "Đã thêm xe …", hiện Mã thiết bị và mã QR in được; xe giả lập không có khóa bí mật. Trong khoảng 1 phút Trình giả lập nhận xe mới, xe hiện trên bản đồ |
| 6 | Quản trị viên, web | "Báo cáo thống kê" → tab "Doanh thu" → "Xuất Excel …" | Tải về tệp `.xlsx`, mở được, số khớp màn |
| 7 | Quản trị viên, web | "Tài khoản, nhật ký" → "Nhật ký thao tác" | Có dòng thêm dòng giá, nạp thủ công, xử lý khiếu nại, xét vi phạm, thêm xe; không có nút sửa hay xóa |

## Sau buổi demo

- Xe ảo còn đang chạy kịch bản hay đang tua nhanh (dòng xe có ghi kịch bản đang chạy) thì bấm "Về
  bình thường".
- Muốn đưa dữ liệu mẫu về như mới: `sh scripts/demo-init.sh --refresh-trips`. Tài khoản Khoa, năm
  xe mới và các Chuyến vừa đi vẫn còn, vì lệnh không xóa dữ liệu người dùng tạo.
