# Kiểm app người thuê trên điện thoại thật (NFR-01, NFR-02)

Bản giả lập 360 px trên máy tính đã đạt: không màn nào cuộn ngang, không còn chữ tiếng Anh (story
15.1, `_bmad-output/implementation-artifacts/do-kiem-15-1.md`). Còn phải kiểm trên máy thật ba thứ:
cảm giác bấm bằng ngón tay, máy ảnh, và số thao tác.

## Chuẩn bị

1. Đặt khóa trong `.env` theo `docs/demo/khoi-tao.md`, chạy `sh scripts/demo-init.sh`.
2. Bật tunnel HTTPS theo `docs/tunnel.md`. Máy ảnh của trình duyệt chỉ mở trên HTTPS, nên dùng
   địa chỉ tunnel, không dùng địa chỉ mạng LAN.
3. Điện thoại Android dùng 4G, mở `PUBLIC_BASE_URL/app` bằng Chrome.
4. Kiểm độ rộng màn hình:
   - Bật gỡ lỗi USB trên điện thoại, cắm cáp vào laptop.
   - Trên laptop mở `chrome://inspect`, chọn tab của điện thoại, gõ `innerWidth` trong Console.
   - Ra 360 là đúng. Ra số lớn hơn thì tăng "Cỡ hiển thị" trong Cài đặt của điện thoại rồi đo lại.
5. Laptop mở `http://localhost:8080/admin/gia-lap` bằng `quantri@ueh.edu.vn` để bấm kịch bản
   Trình giả lập. Mật khẩu mẫu của mọi tài khoản là `ueh-demo-2026`.

## Đi hết các màn

Đăng nhập `lananh.nguyen@st.ueh.edu.vn`. Ở mỗi màn: vuốt ngang thử, bấm mọi nút bằng ngón cái,
đọc hết chữ.

| Màn | Cách tới |
| --- | --- |
| NT-01 Bản đồ xe, NT-02 Thẻ xe | Mở app; chạm một chấm xe |
| NT-03 Xe đang giữ | Trên thẻ xe bấm "Giữ xe 10 phút"; xong bấm "Hủy giữ xe" |
| NT-04 Bảng giá | Menu ảnh đại diện → Bảng giá |
| NT-05 Chọn điểm đến | Thẻ xe → "Chọn điểm đến" |
| NT-06 Quét QR | Nút "Quét QR", cho phép máy ảnh. Nhãn QR in từ web quản trị: Danh sách xe → mở xe → "In nhãn" |
| NT-07 Từ chối mở khóa | Màn quét → "Nhập mã xe" → mã một xe đang "Pin yếu" (xem ở Danh sách xe của web quản trị) |
| NT-08 Ảnh đội mũ | Quét một xe đạp điện |
| NT-09 Đang mở khóa, NT-10 Chuyến đang chạy | Mở khóa một scooter điện. Xe giả lập xác nhận dưới 1 giây nên NT-09 chỉ lướt qua |
| NT-11 Chưa trả xe được | Đang đi: ở Trình giả lập chọn xe đó, chạy "Mất kết nối" với 180 giây. Chờ hơn 1 phút cho vị trí xe cũ đi, rồi bấm "Kết thúc chuyến" trên điện thoại. Xong bấm "Về bình thường" |
| NT-12 Yêu cầu trả xe | Đang đi: màn Chuyến đang chạy → Báo hỏng, gửi một ảnh. Trên web quản trị đăng nhập `vanhanh@ueh.edu.vn`: Báo hỏng → mở phiếu → "Xác nhận và nhận việc" → đặt mức "Nặng" |
| NT-13 đến NT-15 | "Kết thúc chuyến" khi xe ở trong bãi: chụp ảnh trả xe, đang khóa (lướt qua như NT-09), kết thúc |
| NT-16 đến NT-27 | Menu ảnh đại diện: Lịch sử chuyến (mở một Chuyến, gửi khiếu nại cước), Ví (Nạp tiền), Khiếu nại và báo hỏng, Trợ giúp, Hồ sơ và đổi mật khẩu. Chuông ở góc trên mở Thông báo |
| Màn tài khoản | Đăng xuất rồi xem Đăng nhập (thử sai mật khẩu), Đăng ký, Quên mật khẩu, Điều khoản |

Đạt khi:
- không màn nào cuộn ngang;
- nút nào cũng bấm trúng ngay lần đầu;
- không có chữ tiếng Anh hay mã lỗi; "Scooter điện" là thuật ngữ PRD;
- máy ảnh mở được ở màn quét mã, ảnh đội mũ, ảnh trả xe.

Bản giả lập đã thấy ba chỗ vùng chạm nhỏ, nên thử kỹ: ô tích ở màn Đăng ký, liên kết "điều khoản
sử dụng" cạnh ô tích, tên giao dịch "Cước chuyến" trong Ví.

## Đếm thao tác (NFR-02)

1. Từ bản đồ xe vừa mở app, mở khóa lần lượt một scooter điện, một xe đạp, một xe đạp điện.
2. Đếm mọi lần chạm. Lần quét mã QR tính một thao tác. Bước xem tuyến gợi ý không tính.
3. Kết thúc từng Chuyến trước khi thử xe sau.

Đạt khi scooter điện và xe đạp ≤ 3 thao tác, xe đạp điện ≤ 4 (thêm bước chụp ảnh đội mũ). Ghi số
đếm được vào dòng NFR-02 của bảng trong `docs/demo/do-hieu-nang.md`.
