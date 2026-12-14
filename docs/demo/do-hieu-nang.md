# Đo hiệu năng (story 15.1)

Đo ngày 14/12/2026 trên một stack thử khởi tạo bằng `sh scripts/demo-init.sh`: 50 Xe giả lập,
1.013 Chuyến trong 60 ngày gần nhất, dữ liệu lịch sử cho học máy. Máy đo là máy bàn của người làm
đồ án (Windows 11, Docker Desktop, card NVIDIA RTX 3090 Ti), chưa phải laptop demo. Báo cáo đầy đủ
(Lighthouse, gói tải, khổ 360, quét chữ) ở `_bmad-output/implementation-artifacts/do-kiem-15-1.md`.

| Mã | Mốc | Đo được | Đạt |
| --- | --- | --- | --- |
| NFR-03 | Thuê, trả xe phản hồi ≤ 2 giây, không tính chờ Xe xác nhận | Mở khóa: trung vị 20 ms, lớn nhất 27 ms. Kết thúc Chuyến: trung vị 17 ms, lớn nhất 34 ms. Lần đo trước có một lần kết thúc mất 528 ms; lần đo lại tối 14/12 có một lần 1,05 giây, là lần đầu sau khi khởi động. Chờ Xe giả lập xác nhận thêm khoảng 0,2 giây | Đạt |
| NFR-07 | Vị trí Xe trên bản đồ quản trị trễ ≤ 10 giây | Từ lúc Xe gửi bản tin tới lúc luồng SSE của nhân viên nhận: trung vị 67 ms, lớn nhất 155 ms (49 bản tin của 49 Xe trong 60 giây). Mất SSE thì bản đồ hỏi lại mỗi 5 giây | Đạt |
| NFR-08 | Dashboard thống kê tải ≤ 3 giây với 1.000 Chuyến mẫu | API chậm nhất là báo cáo vận hành 60 ngày (1.013 Chuyến), 226 ms. Lighthouse khổ máy tính: trang Báo cáo thống kê hiện nội dung chính sau 1,3 giây. Đo lại API tối 14/12 với dữ liệu mẫu mới (5.964 Chuyến trong 60 ngày): báo cáo vận hành trung vị 1,2 giây, lớn nhất 1,3 giây, các API khác ≤ 22 ms. Thời gian báo cáo vận hành tăng gần tỉ lệ với số Chuyến. Lighthouse đo lại trang Báo cáo thống kê (mặc định 7 ngày): nội dung chính sau 1,3 giây, API báo cáo vận hành của trang mất khoảng 0,4 giây | Đạt |
| NFR-23 | Cảnh 3D ≥ 30 FPS với 50 Xe, tải xong ≤ 5 giây | Trên máy bàn: 290–305 khung hình/giây (Chrome headless, không khóa theo tần số màn hình). Tải cảnh 2,5 giây lần đầu, 0,9 giây các lần sau. Cảnh chỉ vẽ Xe của Cơ sở đang chọn: Cơ sở N có 37 xe | Chưa đo trên laptop |
| NFR-18 | Chatbot ≤ 5 giây; ba loại chấm ảnh ≤ 10 giây | Cần khóa AI thật, đo trong lượt kiểm lùi phần AI | Chưa đo |
| NFR-01 | Điện thoại thật 360 px: không cuộn ngang, nút bấm được, không còn chữ tiếng Anh | Giả lập 360 px đạt (39 trạng thái). Bước làm ở `docs/demo/kiem-dien-thoai.md` | Chưa kiểm trên máy thật |
| NFR-02 | Mở app tới mở khóa: ≤ 3 thao tác, xe đạp điện ≤ 4 | Scooter điện: … Xe đạp: … Xe đạp điện: … (điền sau buổi thử) | Chưa kiểm |

NFR-07 cộng hai đoạn: Xe gửi tới server nhận, đo bằng cùng đồng hồ của máy ảo Docker; server
nhận tới máy đo nhận, so đồng hồ máy đo với máy ảo. Hai đồng hồ lệch quá 2 giây thì lệnh đo báo
"không đo được". Lỗi này hay gặp sau khi máy ngủ; khởi động lại Docker Desktop rồi đo lại.

## Đo lại

Ba mốc phía server (NFR-03, NFR-07, NFR-08) đo bằng một lệnh:

```
cd backend
uv run python ../scripts/do-hieu-nang.py --base http://localhost:8080
```

Lệnh in bảng kết quả, thoát mã 1 khi có mốc trượt. Mật khẩu tài khoản mẫu lấy từ biến môi trường
`DEMO_PASSWORD`, mặc định là `ueh-demo-2026`.

Lệnh để lại dữ liệu thật, nên đo trên stack thử, không trên stack sắp demo:
- Người thuê mẫu `lananh.nguyen@st.ueh.edu.vn` đi 5 Chuyến ngắn trên một scooter điện đang rảnh.
- Mỗi Chuyến trừ phí mở khóa vào Ví và gửi một thông báo.
- 5 Chuyến này vào số liệu báo cáo của ngày đo.

Người thuê mẫu đang có Chuyến hoặc đang giữ Xe thì lệnh dừng và báo. Lệnh dừng giữa chừng thì tự
kết thúc Chuyến còn mở.

Lighthouse (cần `npm i lighthouse` ở một thư mục riêng, không trong repo):

```
node <thư mục>/node_modules/lighthouse/cli/index.js http://localhost:8080/app \
  --only-categories=performance,accessibility,best-practices \
  --extra-headers=hdr.json --output=json --output-path=app-ban-do.json
```

`hdr.json` chứa `{"Cookie": "ueh_session=..."}`, lấy cookie sau khi đăng nhập. Web quản trị thêm
`--preset=desktop`. Mỗi trang chạy 3 lần, lấy trung vị.

## Cảnh 3D trên laptop demo (NFR-23)

1. Cắm sạc, để chế độ hiệu năng cao. Chạy bằng pin thì card đồ họa có thể bị hạ xung.
2. Đăng nhập `quantri@ueh.edu.vn` ở `http://localhost:8080/admin` trước.
3. Mở `http://localhost:8080/admin?fps`. Mở thẳng địa chỉ này khi chưa đăng nhập thì sau bước
   đăng nhập trang mất `?fps`.
4. Bấm "Cảnh 3D", bấm giờ tới khi cảnh hiện đủ nhà và xe.
5. Đọc bộ đếm "khung hình/giây" ở mép trên cảnh trong 10 giây, xoay và phóng thử vài lần.
