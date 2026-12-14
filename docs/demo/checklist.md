# Kịch bản demo thủ công

Story 1.11 thêm bước kiểm HTTPS qua tunnel; story 15.3 hoàn thiện kịch bản demo trên máy mới.

Mỗi dòng có mã yêu cầu là một kiểm tra thủ công mà `scripts/trace.py` tính vào bảng truy vết
(AD-32). Chỉ ghi việc máy không kiểm được; việc kiểm được thì viết kiểm thử.

| Mã | Bước kiểm | Đạt khi |
| --- | --- | --- |
| NFR-16 | Trên máy mới: clone repo, chép `.env.example` thành `.env`, chạy `docker compose up -d`, rồi `sh scripts/smoke.sh` | Mọi dòng của smoke báo "đạt", đủ 7 dịch vụ |
| NFR-13 | Làm theo `docs/tunnel.md`: đặt `COMPOSE_PROFILES=tunnel`, `TUNNEL_TOKEN`, `TUNNEL_DOMAIN`, `PUBLIC_BASE_URL=https://<TUNNEL_DOMAIN>` trong `.env`, chạy `docker compose up -d`. Trên điện thoại dùng 4G mở `PUBLIC_BASE_URL`, qua trang cảnh báo của ngrok một lần, đăng nhập tài khoản vận hành và mở bản đồ đội xe; trên máy tính mở bản đồ đội xe ở `localhost:8080`. Khóa một xe đang rảnh từ panel xe trên máy tính. Chạy `docker compose restart tunnel` rồi mở lại trên điện thoại. Chạy `sh scripts/smoke.sh <PUBLIC_BASE_URL>` | Thanh địa chỉ có ổ khóa, trang web khung hiện; chấm xe trên điện thoại đổi trạng thái chậm hơn trên máy tính không quá 2 giây (luồng SSE không bị giữ lại); tên miền giữ nguyên sau khi khởi động lại; smoke báo đạt. Hạn mức gói miễn phí của ngrok (14/12/2026): 1 GB dữ liệu ra và 20.000 yêu cầu HTTP mỗi tháng, 1 dev domain; trang cảnh báo hiện trước lần mở đầu tiên của mỗi trình duyệt |
| NFR-15 | Đặt `BACKUP_INTERVAL_SECONDS=60`, `BACKUP_KEEP=3` trong `.env`, chạy `docker compose up -d backup`, chờ 4 phút; rồi chạy `docker compose exec backup sh /backup/restore.sh` | Thư mục `backups/` có đúng 3 tệp `.dump` mới nhất kèm `.counts`; lệnh khôi phục in "khớp số dòng … bảng với lúc sao lưu" và CSDL `ueh_xe_restore` mở được |
| FR-16 | Đặt `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` của merchant sandbox trong `.env`, mở tunnel `PUBLIC_BASE_URL` và đặt IPN URL `<PUBLIC_BASE_URL>/api/v1/payments/vnpay/ipn` ở trang merchant. Đăng nhập `lananh.nguyen@st.ueh.edu.vn`, vào Ví, Nạp tiền, chọn 50.000đ, bấm "Nạp 50.000đ qua VNPay". Trên trang VNPay chọn ngân hàng NCB, thẻ test `9704198526191432198`, chủ thẻ `NGUYEN VAN A`, ngày phát hành `07/15`, OTP `123456` (bộ thẻ test trên trang merchant sandbox VNPay; đối chiếu lại trang merchant trước buổi demo) | Về màn "Đã nạp tiền", số dư tăng 50.000đ, thẻ số dư trên bản đồ ghi số mới, giao dịch nạp nằm đầu lịch sử Ví. Làm lại và bấm "Hủy thanh toán" trên trang VNPay thì màn "Chưa nạp được" nói không có tiền nào bị cộng, số dư giữ nguyên |
