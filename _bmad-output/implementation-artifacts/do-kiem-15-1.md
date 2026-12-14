# Đo kiểm story 15.1 (phần đo được không cần điện thoại thật)

Ngày 14/12/2026, đợt IoT 3. Đo trên stack thử riêng (compose project `iot-scratch`, CSDL
`iot_demo`), khởi tạo bằng `sh scripts/demo-init.sh`: 50 Xe giả lập, 1.000 Chuyến mẫu, dữ liệu
lịch sử, năm mô hình học máy. Máy đo là máy bàn Windows 11 (Docker Desktop, RTX 3090 Ti).

Lighthouse xếp điểm hiệu năng ≥ 90 là tốt, 50–89 là cần cải thiện, dưới 50 là kém.

## Kết luận

1. **Ba màn có bản đồ của app người thuê chậm trên điện thoại tầm trung.**
   - Điểm hiệu năng 42–51 (kém hoặc sát kém).
   - Chữ đầu tiên hiện sau 3,3–5,0 giây, nội dung chính sau 5,9–6,6 giây.
   - Màn bản đồ không vẽ gì tới khi tải xong MapLibre: khoảng 300 KB nén, 1 MB mã phải dịch.
   - Sửa ở mã màn app người thuê nên chỉ ghi lại (mục "Ghi cho agent app người thuê").
2. **Màn không có bản đồ ở mức cần cải thiện, web quản trị tốt.** Quét mã 88, Ví 83; web quản
   trị 94–96.
3. **Đã sửa ba chỗ hạ tầng và gói tải, một lỗi backend.**
   - Lần mở màn bản đồ đầu tiên tải bớt 300 KB (giảm 24%). Các lần sau glyph đã nằm trong bộ
     nhớ đệm của trình duyệt.
   - Lần cài app đầu tiên tải bớt 550 KB nén.
   - Ảnh web nhẹ đi 27 MB.
   - Lệnh nạp tiền thủ công `wallet-credit` chạy được lại.

   Điểm Lighthouse không đổi quá độ dao động giữa các lần đo (bảng dưới). Điểm do thời gian dịch
   mã MapLibre quyết định chứ không do lượng tải.
4. **Khổ 360 giả lập: không màn nào cuộn ngang, không còn chữ tiếng Anh.**
   - Chụp 39 trạng thái, phủ 20/22 màn, 2/2 panel, 1/3 hộp thoại (NT-07) và các màn tài khoản.
   - "Scooter điện" là thuật ngữ PRD.
   - Chưa kiểm được: hai hộp thoại NT-11, NT-12, và hai màn chờ NT-09, NT-14 (xe giả lập xác
     nhận dưới 1 giây nên màn chỉ lướt qua). Để lại kiểm trên điện thoại.
5. **NFR-03, NFR-07, NFR-08 đạt, còn dư nhiều.** NFR-23 mới đo trên máy bàn, NFR-18 chờ khóa
   AI. Bảng số ở `docs/demo/do-hieu-nang.md`.

## Lighthouse

Lighthouse 12.8.2, Chrome 158 headless, mỗi trang 3 lần, lấy trung vị.
- App người thuê đo ở khổ điện thoại mặc định của Lighthouse: Moto G Power rộng 412 px, CPU chậm
  4 lần, mạng 4G chậm 1,6 Mbps, trễ 150 ms.
- Web quản trị đo ở khổ máy tính (`--preset=desktop`).
- Trang cần đăng nhập gửi kèm cookie phiên.
- Màn Chuyến đang chạy đo khi `lananh.nguyen@st.ueh.edu.vn` đang đi scooter điện N-02.

Số sau khi sửa, kèm điểm hiệu năng và lượng tải trước khi sửa:

| Trang | Hiệu năng (trước) | Truy cập | Thực hành tốt | Chữ đầu tiên | Nội dung chính | Chặn luồng chính | Dịch bố cục | Tải (trước) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bản đồ xe (khách) `/app` | 45 (49) | 100 | 93 | 5,0 s | 5,9 s | 938 ms | 0,002 | 923 KB (1.226 KB) |
| Bản đồ xe (đã đăng nhập) `/app` | 42 (47) | 100 | 93 | 5,0 s | 6,4 s | 1.058 ms | 0,019 | 971 KB (1.274 KB) |
| Chuyến đang chạy `/app/chuyen` | 51 (54) | 100 | 100 | 3,3 s | 6,6 s | 764 ms | 0,010 | 984 KB (1.287 KB) |
| Quét mã `/app/quet` | 88 (89) | 100 | 100 | 2,8 s | 3,2 s | 0 ms | 0 | 283 KB (283 KB) |
| Ví `/app/vi` | 83 (83) | 100 | 100 | 3,1 s | 3,6 s | 0 ms | 0,071 | 341 KB (341 KB) |
| Bản đồ đội xe `/admin` | 94 (94) | 100 | 100 | 0,7 s | 1,4 s | 119 ms | 0,015 | 1.065 KB (1.406 KB) |
| Báo cáo thống kê `/admin/bao-cao` | 96 (96) | 100 | 100 | 0,9 s | 1,3 s | 0 ms | 0,019 | 775 KB (815 KB) |

Chặn luồng chính của màn bản đồ dao động 430–1.100 ms giữa các lần đo trên cùng một bản build,
nên điểm của ba màn bản đồ lệch vài điểm giữa hai đợt đo là do dao động, không do bản sửa.

Màn bản đồ xe tải gì, sau khi sửa (số byte đi qua mạng, Caddy nén):
- JS 525 KB, trong đó MapLibre 307 KB.
- Glyph chữ bản đồ 257 KB, trước sửa 548 KB.
- Phông 121 KB, ô bản đồ 30 KB.
- API 4 KB, trước sửa 17 KB.

Cách chạy lại ở `docs/demo/do-hieu-nang.md`.

## Gói tải

Build `vite build` của nhánh này. Kích thước gốc và nén gzip mức 6 (Caddy gửi zstd, số thật qua
mạng chênh vài phần trăm):

| Gói | Gốc | Nén | Ai tải |
| --- | --- | --- | --- |
| `Fleet-*.js` (three.js và cảnh 3D) | 1.427 KB | 466 KB | Trang mở đầu, cảnh 3D quản trị (tải lười) |
| `maplibre-gl-*.js` | 1.056 KB | 291 KB | Mọi màn có bản đồ; cả web quản trị |
| `maplibre-gl-worker-*.mjs` | 544 KB | 158 KB | Worker của bản đồ |
| `index-*.js` (gói vào) | 402 KB | 127 KB | Mọi trang |
| `admin-*.js` | 312 KB | 84 KB | Web quản trị |
| Tổng 83 tệp JS | 4.285 KB | 1.322 KB | |

| Hạng mục | Trước | Sau |
| --- | --- | --- |
| Service worker app người thuê lưu sẵn | 97 tệp, 3.911 KB gốc, 1.313 KB nén | 94 tệp, 2.171 KB gốc, 762 KB nén |
| Thư mục web trong ảnh Docker | khoảng 47 MB (gồm 27 MB mô hình thử) | 19,7 MB |
| Glyph, mô hình 3D, API JSON gửi đi | không nén | nén zstd hoặc gzip |

## Đã sửa

1. **Caddy nén thêm** (`infra/caddy/Caddyfile`).
   - API JSON được nén, trừ luồng SSE `/api/v1/stream`: SSE giữ nguyên để sự kiện tới ngay, đã
     kiểm header.
   - Glyph `.pbf` và mô hình `.glb` được nén. Hai loại tệp này được đặt sẵn Content-Type để
     encode nhận, vì bảng kiểu tệp của Caddy không có `.pbf`.
   - Swagger và `openapi.json` cũng được nén.
   - PMTiles `/tiles` tách riêng, không nén, vì đọc theo Range và ô đã nén sẵn. Đã kiểm vẫn trả
     206; tệp thiếu vẫn trả 404.
2. **Service worker chỉ lưu sẵn đúng các gói app người thuê nạp** (`web/vite.config.ts`,
   `web/src/lib/precache.ts`).
   - Trước đây lọc theo tên tệp. Rollup đặt tên gói dùng chung theo một module bất kỳ trong gói:
     gói three.js mang tên `Fleet`, nên mẫu loại trừ cũ (`three`, `Scene`…) bỏ sót.
   - Hậu quả: mỗi lần cài app, điện thoại tải thêm 1,4 MB cảnh 3D và 0,3 MB web quản trị mà app
     không dùng.
   - Lọc theo tên còn có lỗi ngược: nếu màn app import một gói tên `landing`, gói đó bị bỏ khỏi
     danh sách và app mất mạng không mở được.
   - Nay lần theo đồ thị import trong manifest build của Vite, từ `index.html` và các màn
     `/app`, tài khoản. Có test Vitest cho cả hai chiều.
3. **Ảnh web không chứa `web/public/models/thu`** (`.dockerignore`). Đó là 27 MB mô hình của các
   trang thử `/dev`, và các trang này chỉ có khi chạy dev.
4. **`wallet-credit` hỏng khi chạy bằng `docker compose exec`** (`NoReferencedTableError` ở khóa
   ngoại `wallet_txn.trip_id`). Lệnh CLI chạy trong tiến trình riêng, không import `app.main`,
   nên thiếu model `trip`.
   - Sửa: nạp đủ model như `migrations/env.py`.
   - Thêm test chạy lệnh trong tiến trình con: không có bản sửa thì test trượt.
   - Đã thử `create-admin` trong container: không lỗi.
5. **Thêm `scripts/do-hieu-nang.py`** đo NFR-03, NFR-07, NFR-08 bằng một lệnh.
   - Thêm `docs/demo/do-hieu-nang.md` (bảng số, cách đo lại) và `docs/demo/kiem-dien-thoai.md`
     (bước kiểm trên điện thoại thật).
   - Thêm các dòng NFR-01, NFR-02, NFR-23 và một dòng NFR-03, NFR-08 vào `docs/demo/checklist.md`.

## Khổ 360

Playwright giả lập điện thoại 360×800 (chạm, tỉ lệ điểm ảnh 2, vị trí ở Cơ sở N), tài khoản khách
và `lananh.nguyen@st.ueh.edu.vn`. Mỗi màn ghi lại bốn thứ:
- độ rộng cuộn;
- phần tử bấm được nhỏ hơn 44×44;
- lỗi console, phản hồi 4xx;
- toàn bộ chữ trên màn.

Ảnh và kịch bản chụp nằm ở thư mục tạm của phiên đo, không đưa vào repo.

| Màn | Trạng thái đã chụp |
| --- | --- |
| NT-01 Bản đồ xe | khách; đã đăng nhập; đã đăng nhập không có Chuyến |
| NT-02 Thẻ xe | xe rảnh; xe khác khi đang có Chuyến |
| NT-03 Xe đang giữ | đang giữ N-04, đếm ngược 9:56 |
| NT-04 Bảng giá | khách; đã đăng nhập |
| NT-05 Chọn điểm đến | N-04 |
| NT-06 Quét QR | không có máy ảnh, hiện ô nhập mã |
| NT-07 Từ chối mở khóa | nhập N-03 pin 14% |
| NT-08 Ảnh đội mũ | xe đạp điện A-04 |
| NT-09 Đang mở khóa | xe giả lập xác nhận dưới 1 giây nên ảnh là màn kế tiếp |
| NT-10 Chuyến đang chạy | N-02 |
| NT-13 Chụp ảnh trả xe | máy ảnh |
| NT-14 Đang khóa xe | như NT-09, qua dưới 1 giây |
| NT-15 Kết thúc chuyến | có đánh giá sao |
| NT-16, NT-17 | lịch sử, chi tiết Chuyến |
| NT-18 Khiếu nại cước | |
| NT-19 đến NT-21 | Ví, nạp tiền, kết quả nạp |
| NT-22 Báo hỏng | N-04 |
| NT-23 | danh sách, chi tiết khiếu nại |
| NT-24 Trợ giúp (chatbot) | |
| NT-25 Thông báo | |
| NT-26, NT-27 | hồ sơ, đổi mật khẩu |
| Đăng nhập, đăng ký, kích hoạt, quên mật khẩu, đặt lại mật khẩu, điều khoản | gồm cả đăng nhập sai, liên kết đặt lại hỏng |

Chưa kiểm được:
- **NT-11 Chưa trả xe được.** Chạy "Chạy theo tuyến" 3 phút mà xe vẫn được tính trong bãi.
- **NT-12 Yêu cầu trả xe.** Cần nhân viên đặt phiếu Báo hỏng là nặng giữa Chuyến.
- **NT-09 Đang mở khóa, NT-14 Đang khóa xe.** Ảnh chụp ra màn kế tiếp, như bảng trên.

Cách gọi từng màn ở `docs/demo/kiem-dien-thoai.md`.

Kết quả:
- **Cuộn ngang:** 0/39 màn; độ rộng cuộn đúng 360 ở mọi màn.
- **Vùng chạm nhỏ hơn 44×44**, sắp theo mức đáng sửa:
  - Màn đăng ký: ô tích 20×20; giữa ô tích và chữ có khe 12 px bấm không ăn. Liên kết "điều
    khoản sử dụng" nằm trong nhãn, cao 18 px. Chú thích trong `CheckboxField` ghi "cả hàng là
    vùng chạm 44px" nhưng thực tế không phải.
  - Ví: tên giao dịch "Cước chuyến" là liên kết cao 20 px.
  - Mọi màn bản đồ: liên kết ghi công "Protomaps" 59×14, "OpenStreetMap" 86×14 của MapLibre.
  - Các input 1×1 của chọn sao, chọn loại lỗi, chọn ảnh bị ẩn sau nhãn lớn hơn: không phải lỗi.
- **Lỗi console:** chỉ do API trả 4xx theo đúng hợp đồng, không có lỗi JavaScript.
  - 401 `/me/profile` khi là khách.
  - 404 `/me/trips/current`, `/me/reservations/current` khi không có Chuyến hay Xe đang giữ.
  - 422 khi liên kết đặt lại mật khẩu hỏng, 409 khi từ chối mở khóa.

  Lighthouse tính các dòng này là lỗi console, nên điểm "Thực hành tốt" của màn bản đồ còn 93.

## Quét chữ

- **App người thuê:** đã đọc toàn bộ chữ của 39 trạng thái. Không có câu tiếng Anh, không có mã
  lỗi thô kiểu `UNLOCK_REFUSED`. Chữ Latin còn lại là tên riêng, đơn vị, mã xe và "Scooter điện"
  (thuật ngữ PRD).
- **Web quản trị:** 21 màn ở khổ 1366×768 với quyền quản trị viên. Không màn nào cuộn ngang, không
  có lỗi console. Chữ Latin còn lại đều là từ quen dùng hoặc dữ liệu: Excel, OTP, GPS, QR, Email,
  "dock sạc" (thuật ngữ PRD), đường dẫn QR, mã thiết bị.
- **`npm run lint:copy`:** 268 tệp, 0 lỗi, 65 cảnh báo.
  - 48 cảnh báo là "thuật ngữ PRD trên trang quảng cáo", áp sai cho màn app và quản trị.
  - Còn lại là gợi ý văn phong (hai vế đối xứng, bộ ba). Không cảnh báo nào là chữ tiếng Anh.
- **Mã lỗi backend chưa có chữ tiếng Việt:** 6 mã, đều không tới màn người thuê và đều rơi về câu
  chung `FALLBACK_ERROR_TEXT`. Gồm `AUDIT_LOG_NOT_FOUND`, `BAD_COORDINATES`, `BAD_PERIOD`,
  `ML_RUN_NOT_FOUND`, `VNPAY_BAD_SIGNATURE`, `WALLET_AMOUNT_INVALID`.

## Mốc hiệu năng theo NFR

Bảng và cách đo lại ở `docs/demo/do-hieu-nang.md`, tóm tắt:

| Mã | Đo được | Đạt |
| --- | --- | --- |
| NFR-03 | Mở khóa trung vị 20 ms, lớn nhất 27 ms; kết thúc Chuyến trung vị 17 ms, lớn nhất 34 ms (5 lần). Lần đo trước có một lần kết thúc 528 ms. Chờ Xe giả lập xác nhận thêm khoảng 0,2 s | Đạt |
| NFR-07 | Bản tin tới luồng SSE nhân viên: trung vị 67 ms, lớn nhất 155 ms (49 bản tin) | Đạt |
| NFR-08 | API dashboard chậm nhất 226 ms (báo cáo vận hành 60 ngày, 1.013 Chuyến); Lighthouse trang Báo cáo thống kê hiện nội dung chính sau 1,3 s | Đạt |
| NFR-23 | Máy bàn RTX 3090 Ti: 290–305 khung hình/giây, tải cảnh 2,5 s lần đầu, 0,9 s các lần sau | Chưa đo trên laptop |
| NFR-18 | Cần khóa AI | Chờ lượt kiểm lùi phần AI |

Cảnh 3D đội xe chỉ vẽ Xe của Cơ sở đang chọn (Cơ sở N: 37 xe), không vẽ cả 50 xe một lúc.

## Ghi cho agent app người thuê

Chưa sửa: các chỗ dưới đây nằm trong mã màn app người thuê.

1. **Màn bản đồ không vẽ gì tới khi tải xong MapLibre.** Đây là lý do chính làm chữ đầu tiên hiện
   sau 5,0 s, so với 2,8 s ở màn Quét mã.
   - `routes/app/index.tsx` import thẳng `MapView`, nên gói của màn phải chờ `maplibre-gl`
     (khoảng 300 KB nén).
   - Hướng sửa: vẽ trước thanh trên, chip lọc, thẻ số dư; nạp `MapView` bằng `lazy` với nền màu
     bản đồ trong lúc chờ.
   - `Trip.tsx` và `TripDetail.tsx` cũng vậy.
2. **Glyph chữ nghiêng.** Kiểu bản đồ dùng thêm bộ glyph `Noto Sans Italic`: 2 dải, 103 KB nén ở
   lần mở bản đồ đầu tiên. Bỏ chữ nghiêng (tên sông, kênh) thì bớt được phần này.
3. **Chữ 11 px trên điện thoại.** Lighthouse báo chỉ 57% chữ của màn bản đồ đạt cỡ dễ đọc
   (≥ 12 px). Gồm `text-label-mono-sm` 11 px (23% chữ), dòng ghi công bản đồ (16%) và
   `text-[11px]` (4%).
4. **Vùng chạm nhỏ:** ô tích màn đăng ký và liên kết điều khoản; liên kết tên giao dịch ở Ví (xem
   mục Khổ 360).
5. **Nhãn đọc màn hình không chứa chữ hiển thị** (Lighthouse `label-content-name-mismatch`).
   - Nút ảnh đại diện hiện "LA" nhưng nhãn là "Mở menu tài khoản của Nguyễn Lan Anh".
   - Web quản trị cũng có một chỗ: chuông "Cảnh báo".
6. **Web quản trị tải MapLibre ở mọi màn**, kể cả Báo cáo thống kê (307 KB). `admin/index.tsx`
   import thẳng `FleetMap`, `Stations`, `Zones`. Ảnh hưởng nhỏ vì máy tính nhanh (điểm 96); ghi
   cho agent quản trị.

## Kiểm trên điện thoại thật (người dùng tự làm)

Bước làm ở `docs/demo/kiem-dien-thoai.md`, ghi kết quả theo các dòng NFR-01, NFR-02, NFR-23 của
`docs/demo/checklist.md`:
- đi hết 22 màn, 2 panel, 3 hộp thoại trên điện thoại rộng 360 px qua tunnel HTTPS, có cách đo độ
  rộng và cách gọi NT-11, NT-12;
- đếm số thao tác từ mở app tới mở khóa cho ba loại xe;
- đo cảnh 3D trên laptop demo theo `docs/demo/do-hieu-nang.md`.

## Chưa làm trong đợt này

- **NFR-18** (chatbot, ba loại chấm ảnh): đo trong lượt kiểm lùi phần AI.
- **Review của giám đốc thẩm mỹ cho toàn app người thuê** (AC thứ hai của phần 15.2): làm sau khi
  agent app người thuê sửa xong các mục ở trên.
