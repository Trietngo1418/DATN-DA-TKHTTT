# Mở hệ thống qua HTTPS tên miền cố định (NFR-13)

Điện thoại cần HTTPS để dùng camera (quét QR, chụp ảnh) và GPS trình duyệt. VNPay cần một địa chỉ công khai cố định để gọi IPN. Container `tunnel` dùng ngrok (ảnh `ngrok/ngrok:3.39.13-alpine`) mở `web` ra một tên miền không đổi giữa các lần chạy.

Mặc định tunnel tắt: `docker compose up` chạy 7 dịch vụ như cũ.

## Cần chuẩn bị một lần

1. Tạo tài khoản miễn phí ở https://dashboard.ngrok.com.
2. Lấy authtoken ở mục "Your Authtoken".
3. Lấy dev domain cố định của tài khoản ở mục "Domains", dạng `ten-gi-do.ngrok-free.app`. Gói miễn phí có đúng một tên miền này.

Có token và tên miền rồi thì chạy `python scripts/cai-khoa.py ngrok`: script ghi bốn biến dưới đây, dựng lại stack và thử mở qua tên miền. Các mục sau dành cho lúc làm tay.

## Các biến cần đặt trong `.env`

| Biến | Giá trị |
| --- | --- |
| `COMPOSE_PROFILES` | `tunnel` (bật container tunnel) |
| `TUNNEL_TOKEN` | authtoken ở bước 2 |
| `TUNNEL_DOMAIN` | dev domain ở bước 3, ví dụ `ten-gi-do.ngrok-free.app` |
| `PUBLIC_BASE_URL` | `https://` cộng `TUNNEL_DOMAIN`, ví dụ `https://ten-gi-do.ngrok-free.app`, không có `/` cuối |

`PUBLIC_BASE_URL` là gốc của mọi URL tuyệt đối: link QR trên nhãn xe, link đặt mật khẩu trong thư, return URL gửi sang VNPay. Đặt sai thì container tunnel ghi cảnh báo trong log. Backend từ chối khởi động nếu giá trị có đường dẫn hay thiếu `http://`, `https://`.

Rồi chạy (không muốn đặt `COMPOSE_PROFILES` thì dùng `docker compose --profile tunnel up -d`):

```sh
docker compose up -d
docker compose logs tunnel
```

Log có dòng `tunnel: https://... -> web:80` và `started tunnel` là xong. Nếu thiếu token hoặc tên miền, log ghi `tunnel tắt` và container nằm chờ, các dịch vụ khác vẫn chạy.

Lỗi thường gặp trong log:

- `ERR_NGROK_105`, `ERR_NGROK_107`: token sai. Container thoát và tự chạy lại liên tục tới khi sửa `TUNNEL_TOKEN`.
- `ERR_NGROK_108`, `ERR_NGROK_334`: tên miền đang mở ở một phiên ngrok khác (máy khác, cửa sổ khác). Tắt phiên kia.

## Khi tunnel đang bật

- App người thuê phải mở qua `PUBLIC_BASE_URL`, kể cả trên máy tính. Nạp tiền và return URL của VNPay chuyển trình duyệt sang tên miền tunnel; người đang dùng app ở `localhost:8080` sẽ sang một địa chỉ không có phiên đăng nhập.
- Trang mở đầu và web quản trị nên mở ở `localhost:8080`: trang mở đầu tải khoảng 9 MB mô hình 3D mỗi lần, web quản trị hỏi lại máy chủ vài giây một lần, đi qua tunnel thì nhanh hết hạn mức.

## Sau khi đổi tên miền

- In lại nhãn QR của các xe (Chi tiết xe trong web quản trị), vì QR chứa `PUBLIC_BASE_URL`.
- Có khóa VNPay sandbox: đặt IPN URL `<PUBLIC_BASE_URL>/api/v1/payments/vnpay/ipn` ở trang merchant sandbox.

## Kiểm tra

```sh
sh scripts/smoke.sh https://ten-gi-do.ngrok-free.app
```

Trên điện thoại (4G, không dùng Wi-Fi của máy) mở `PUBLIC_BASE_URL`: thanh địa chỉ có ổ khóa. Bước kiểm đầy đủ ở dòng NFR-13 của `docs/demo/checklist.md`.

## Giới hạn của gói miễn phí

Theo trang giá và tài liệu ngrok ngày 14/12/2026:

- Mỗi tháng 1 GB dữ liệu ra và 20.000 yêu cầu HTTP. Chỉ bật tunnel khi demo, và chỉ điện thoại đi qua tunnel.
- Một dev domain, không chọn được tên.
- Trình duyệt mở tên miền lần đầu sẽ gặp trang cảnh báo của ngrok, bấm "Visit Site" một lần. PWA cài lên màn hình chính trên iPhone có kho cookie riêng nên gặp lại trang này một lần. Theo tài liệu ngrok, máy gọi không phải trình duyệt (như VNPay gọi IPN) không gặp trang này; kiểm bằng một lần nạp sandbox rồi `docker compose logs api`, phải thấy yêu cầu `/api/v1/payments/vnpay/ipn`.

- Safari trên iPhone (gặp ở bản 26.6, ngày 15/12/2026) gửi cookie của trang cảnh báo lúc mở trang nhưng không gửi lúc tải JS, CSS và gọi API. Ngrok khi đó trả trang cảnh báo với mã 200 thay cho tệp, nên màn hình trắng, còn nhật ký của container tunnel không ghi gì. `infra/caddy/Caddyfile` đã đặt lại cookie này cho khách đã bấm "Visit Site". Gặp lại màn trắng thì xem phản hồi của tệp JS có header `Ngrok-Error-Code: ERR_NGROK_6024` hay không.

## Tắt tunnel

Chạy `python scripts/cai-khoa.py --tunnel tat` (bật lại: `--tunnel bat`). Làm tay thì:

1. Trong `.env`: bỏ `COMPOSE_PROFILES=tunnel`, đổi lại `PUBLIC_BASE_URL=http://localhost:8080`. Không đổi thì QR, link thư và cả cổng VNPay giả vẫn trỏ về tên miền tunnel.
2. Chạy:
   ```sh
   docker compose stop tunnel
   docker compose up -d
   ```
   Lệnh sau tạo lại `api`, `sim` với `PUBLIC_BASE_URL` mới.
