# Khởi tạo stack demo bằng một lệnh

Một lệnh đưa stack mới tinh tới trạng thái trình diễn được: có danh mục, tài khoản mẫu, lịch sử
cho học máy, khoảng 6.400 Chuyến mẫu trong 63 ngày kèm một tuần vận hành, đủ sáu mô hình đã học, và
đã thử kịch bản đổ xe mở Cảnh báo. Chạy lại nhiều lần vẫn an toàn.

Ở gốc repo (Windows: mở Git Bash):

```
cp .env.example .env          # chỉ lần đầu, rồi sửa .env theo bên dưới
sh scripts/demo-init.sh
```

Bắt buộc sửa trong `.env`, vì giá trị mẫu bị từ chối:

- `SIM_PROVISION_KEY`: đúng 64 ký tự hex thường. Để giá trị mẫu thì api không khởi động được.
- `INTERNAL_API_TOKEN`: ít nhất 32 ký tự. Để giá trị mẫu thì api vẫn chạy nhưng EMQX từ chối cả 50
  Xe ảo, bản đồ không có Xe nào.

Nên đổi:

- `JWT_SECRET`: 64 ký tự hex. Bỏ trống thì mỗi lần api khởi động lại, mọi người phải đăng nhập lại.
- Các mật khẩu `POSTGRES_PASSWORD`, `MQTT_BACKEND_PASSWORD`, `MQTT_SIM_PASSWORD`,
  `EMQX_DASHBOARD_PASSWORD` (giá trị mẫu chạy được ở máy cá nhân, nhưng hai mật khẩu MQTT không được
  bỏ trống: thiếu thì container mqtt không khởi động).

Sinh khóa: `python -c "import secrets; print(secrets.token_hex(32))"`. Git Bash không có Python thì
dùng `openssl rand -hex 32`. Cả hai cho 64 ký tự hex thường, dùng được cho cả ba khóa trên.

## Khóa của dịch vụ ngoài

Thiếu khóa thì stack vẫn chạy: AI và VNPay dùng bản giả, bản đồ không vẽ tuyến gợi ý, điện thoại chưa
mở được vì không có HTTPS. Có tài khoản rồi thì chạy ở gốc repo:

```
python scripts/cai-khoa.py                  # hỏi lần lượt, Enter để bỏ qua mục chưa có
python scripts/cai-khoa.py vnpay ors        # chỉ hỏi vài mục
python scripts/cai-khoa.py --tunnel tat     # tắt tunnel, đưa địa chỉ gốc về localhost
python scripts/cai-khoa.py --tunnel bat     # bật lại bằng token và tên miền đã lưu
```

Script mở trang đăng ký, đưa sẵn nội dung cần điền, thử khóa với dịch vụ thật, sao lưu `.env` rồi mới
ghi, dựng lại stack và kiểm `/api/v1/health`. Đăng ký, đồng ý điều khoản và captcha do người làm.

| Mục | Để làm gì | Đăng ký ở đâu |
| --- | --- | --- |
| `ngrok` | HTTPS cho điện thoại, địa chỉ VNPay gọi về (`docs/tunnel.md`) | https://dashboard.ngrok.com |
| `vnpay` | Nạp Ví qua VNPay sandbox; cần tên miền ngrok trước | https://pay.vnpaytest.vn/dev-registration |
| `ors` | Tuyến gợi ý theo đường thật | https://account.heigit.org/signup |
| `anthropic` | Đọc ảnh hư hỏng, trợ lý hỏi đáp, tóm tắt | https://platform.claude.com |
| `hotline` | Số ở màn Trợ giúp, thay số mẫu | không cần |

Gói Claude Max, Ultra hay Team có credit API hằng tháng. Nhận ở claude.ai > Settings > Billing > API
credits: liên kết một tổ chức Console rồi tạo khóa trong đúng tổ chức đó. Tổ chức đã liên kết thì
không tự đổi được.

## Lệnh làm gì

Script in ba chặng (1/3 tới 3/3); chặng 2 là lệnh `demo-init`, in sáu bước (1/6 tới 6/6). Bảng
dưới gộp lại thành tám bước.

| Bước | Việc | Chạy lại lần nữa |
| --- | --- | --- |
| 1 | `docker compose up -d --build --wait`: dựng ảnh, bật stack, chờ các dịch vụ khỏe | Ảnh không đổi thì không dựng lại, container đang chạy giữ nguyên |
| 2 | `alembic upgrade head` | Lược đồ đã mới nhất thì không làm gì |
| 3 | `seed-catalog --if-empty`: 3 Cơ sở, 6 Bãi xe, 50 Xe, Bảng giá | CSDL đã có danh mục thì bỏ qua |
| 4 | `seed-accounts`: tài khoản mẫu ba vai trò | Tài khoản đã có giữ nguyên, kể cả mật khẩu đã đổi |
| 5 | `seed-history --profile ml --demo`: lịch sử 9 tuần trong các bảng `hist_*`, thêm nhóm "tan lớp ở tòa N1" lấy xe lúc 16–17 giờ ngày thường | Ghi đè các bảng `hist_*`; cùng ngày chạy ra cùng dữ liệu |
| 6 | `seed-trips --demo`: Chuyến mẫu 63 ngày từ cùng trình sinh với bước 5, kèm một tuần vận hành tính theo lúc chạy (bảo trì, Báo hỏng, khiếu nại, cờ vi phạm, Xe pin yếu, Xe mất kết nối) | Cùng ngày thì không đổi gì. Mẫu của ngày khác, hay 1.000 Chuyến mẫu của bản trước, thì xóa dữ liệu mẫu rồi ghi lại và tính lại Ví |
| 7 | Huấn luyện sáu mô hình: quãng đường còn lại (`range`), bất thường (`anomaly`), nguy cơ hỏng (`risk`), dự báo nhu cầu (`forecast`), nhóm hành vi (`cluster`), mức lái thường gặp (`riding`) | Mỗi lần thêm một lần chạy mới; màn hình dùng lần chạy thành công mới nhất |
| 8 | `demo-check`: chờ Xe ảo nối EMQX, gửi kịch bản "Đổ xe" cho Xe ảo sẵn sàng đầu tiên qua đúng API của màn Trình giả lập, chờ bản tin đổ nghiêng và Cảnh báo đổ xe, rồi gửi "Về bình thường" | Cảnh báo đổ xe còn mở của Xe đó được cập nhật, không mở trùng. Cảnh báo đã xử lý thì xem mục cuối |

Lệnh không xóa dữ liệu người dùng tạo ra (tài khoản, Chuyến, phiếu). Bước 5 ghi đè các bảng
`hist_*`; bước 6 chỉ xóa dữ liệu mẫu (Chuyến mẫu và các dòng đi kèm).

Tuần vận hành tính theo lúc chạy lệnh: các mốc "24 giờ qua", "nằm không quá 48 giờ" trôi dần. Ngay
trước buổi demo, chạy `sh scripts/demo-init.sh --refresh-trips` để ghi lại Chuyến mẫu theo giờ đó.

Đo trên máy phát triển ngày 14/12/2026, ảnh đã dựng sẵn, CSDL còn 1.000 Chuyến mẫu của bản trước:
cả script chạy 2 phút, bước 2 tới 7 mất 43 giây (ghi 6.433 Chuyến mẫu), bước 8 thấy Cảnh báo sau
55 giây. Chạy lại ngay sau đó: 52 giây, bước 2 tới 7 mất 7 giây. `--refresh-trips` thêm khoảng 35
giây. Lần dựng ảnh đầu tiên mất thêm vài phút.

Kết thúc đạt thì dòng cuối là:

```
demo-check: đạt, Cảnh báo đổ xe cho A-01 sau 40 giây (nguồn ml, mức high); đã gửi "về bình thường"
```

Lệnh thoát mã 0 khi đạt, khác 0 khi có bước lỗi, nên dùng được trong script khác.

## Tùy chọn

```
sh scripts/demo-init.sh --refresh-trips       # ghi lại Chuyến mẫu theo giờ chạy
sh scripts/demo-init.sh --skip-trips          # không đụng Chuyến mẫu
sh scripts/demo-init.sh --skip-history        # giữ nguyên các bảng hist_*
sh scripts/demo-init.sh --skip-models         # không huấn luyện lại
SKIP_CHECK=1 sh scripts/demo-init.sh          # bỏ bước kiểm đổ xe

# Chạy từng phần trên stack đang chạy:
docker compose exec api python -m app.cli demo-init
docker compose exec api python -m app.cli demo-check --vehicle N-05 --timeout 300
```

Biến `COMPOSE` đổi lệnh compose mà script gọi, ví dụ
`COMPOSE="docker compose -p ueh-thu -f compose.yaml -f thu.yaml" sh scripts/demo-init.sh` để thử
trên một bản stack riêng. Bản riêng vẫn mở cổng 18083, 8025, 1025 viết cứng trong `compose.yaml`,
nên tệp `thu.yaml` phải bỏ hay đổi các cổng đó (8080, 5432, 1883 đổi được bằng `WEB_PORT`,
`POSTGRES_PORT`, `MQTT_HOST_PORT`). Dịch vụ api, sim, backup luôn đọc `.env`, nên mọi khóa phải
khớp với `.env`.

## Khi bước kiểm đổ xe trượt

- "stack chưa lên": thường do `SIM_PROVISION_KEY` còn giá trị mẫu. Xem `docker compose logs api`.
- "Trình giả lập chưa báo tin", "chưa Xe ảo nào nối được EMQX" hay "chưa Xe ảo sẵn sàng nào gửi
  bản tin trong 6 phút qua": container `sim` chưa chạy, hoặc EMQX từ chối các Xe ảo. Xem
  `docker compose logs sim`: có dòng "mqtt bị từ chối" thì kiểm `INTERNAL_API_TOKEN` đủ 32 ký tự,
  sửa `.env` rồi chạy lại script. Lệnh tự chờ tới 90 giây cho Xe ảo nối lại sau khi bật stack.
- "không đăng nhập được quantri@ueh.edu.vn": `.env` không có `JWT_SECRET`, nên lệnh đăng nhập tài
  khoản mẫu qua API, mà mật khẩu tài khoản này đã bị đổi. Đặt `JWT_SECRET` rồi chạy lại script.
  Đừng chạy lại nhiều lần khi chưa sửa: sai 5 lần thì tài khoản quantri bị khóa đăng nhập tạm.
- Hết giờ chờ mà chưa có Cảnh báo: Cảnh báo đổ xe do mô hình bất thường mở, job quét chạy mỗi
  phút và api nạp mô hình mới mỗi phút. Kết quả `demo-init` phải có dòng
  `mô hình anomaly: succeeded`; biến `SCHEDULER_ENABLED` của api trong `compose.yaml` phải là
  `true`. Xem `docker compose logs api` tìm lỗi của job `alerts.scan`, rồi chạy lại
  `docker compose exec api python -m app.cli demo-check --timeout 400`.

## Dọn Cảnh báo sau khi kiểm

Cảnh báo đổ xe do lệnh kiểm mở vẫn nằm trong danh sách Cảnh báo. Mô hình ghi "đã hết" khi bản tin
đứng yên của Xe lọt vào một lượt quét, thường trong khoảng 6 phút sau khi gửi "Về bình thường".
Trước buổi demo, chờ Cảnh báo đó hiện "đã hết" rồi mới xử lý trên web quản trị. Xử lý sớm hơn thì
mô hình coi như nhân viên đã đóng việc mà sự cố chưa hết, và không mở lại Cảnh báo đổ xe cho Xe đó
cho tới khi hết; chạy `demo-check` trong lúc ấy sẽ hết giờ. Muốn kiểm ngay thì chọn Xe khác bằng
`--vehicle`.
