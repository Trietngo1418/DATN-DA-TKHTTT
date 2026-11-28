---
review: tech-currency
target: ../ARCHITECTURE-SPINE.md (bảng Stack, AD-4, AD-5, AD-6, AD-14, AD-19, AD-20, AD-23, AD-25, AD-27, AD-28, AD-29, AD-31)
reviewer: độc lập, không sửa spine
date: 2026-11-28
method: tra registry.npmjs.org, pypi.org, hub.docker.com, nodejs.org/dist bằng curl ngày 28/11/2026; đọc tài liệu chính thức bằng WebFetch; đối chiếu package-lock.json của bản thử .working/landing
---

# Rà soát độ cập nhật công nghệ của spine

## Kết luận

Số phiên bản trong bảng Stack khớp registry ngày 28/11/2026 ở gần như mọi dòng. Ba chỗ phải sửa trước khi dựng: Cloudflare quick tunnel không hỗ trợ SSE, OpenRouteService đã bỏ host cũ, và `openapi-typescript` 7.13 không nhận TypeScript 6. Có thêm vài chỗ nên sửa nhỏ: FastAPI đã có SSE sẵn, Postgres 18 đổi đường dẫn volume, bcrypt 5 từ chối mật khẩu dài hơn 72 byte, và nên ghi rõ vì sao chọn EMQX 5.9 khi nhánh 6.3 đã ra.

## Bảng tóm tắt

| # | Hạng mục | Trạng thái |
| --- | --- | --- |
| 1 | Cloudflare quick tunnel cho SSE và IPN (AD-29, AD-19) | **cần sửa** (chặn) |
| 2 | OpenRouteService: host, hạn mức (AD-31) | **cần sửa** (chặn) |
| 3 | openapi-typescript 7.13 với TypeScript 6.0.3 (AD-26) | **cần sửa** |
| 4 | VNPay sandbox IPN: cấu hình ở đâu, có cần URL cố định | **cần sửa** (bổ sung vào AD-14/AD-29) |
| 5 | ngrok free làm đường thay thế | đã đúng nếu chọn, kèm giới hạn |
| 6 | sse-starlette 3.7.1 với FastAPI 0.165.0 | đã đúng về tương thích; **nên sửa** (FastAPI có SSE sẵn) |
| 7 | PostGIS `18-3.7` | đã đúng; **nên sửa** (đường dẫn volume PG18) |
| 8 | EMQX 5.9.4: HTTP authn/authz, placeholder, BSL một nút | đã đúng; **nên ghi rõ** lý do không lên 6.3 |
| 9 | bcrypt 5.0.0 | đã đúng; **nên sửa** (luật 72 byte) |
| 10 | Vite 8.4 + @vitejs/plugin-react 6.3 + vite-plugin-pwa 2.0 + @tailwindcss/vite 4.3.5 | đã đúng (theo khai báo peer), chưa chạy thử |
| 11 | React Router 8.5.3 chế độ data | đã đúng |
| 12 | R3F 9.8.2 + React 19.3.1 + three 0.187 + drei 10.7.9 | đã đúng (đã chạy trong bản thử) |
| 13 | @react-three/postprocessing 3.2.2 + postprocessing 6.39.6 + three 0.187 | đã đúng; trần three < 0.188 |
| 14 | maplibre-gl 5.24.1 + pmtiles 4.5.0 | đã đúng; PMTiles chưa thử trong bản thử |
| 15 | SQLAlchemy 2.1.9 + GeoAlchemy2 0.21.0 + asyncpg 0.32.0 | đã đúng một phần; cặp GeoAlchemy2 + asyncpg **không kiểm được** |
| 16 | APScheduler 3.11.3 AsyncIOScheduler | đã đúng; lưu ý ProcessPoolExecutor |
| 17 | aiomqtt 2.5.1 | đã đúng; lưu ý Windows |
| 18 | scikit-learn 1.9.1 + pandas 3.1.1 trên Python 3.13 | đã đúng về bản và wheel; tương thích pandas 3 **không kiểm được** chi tiết |
| 19 | anthropic SDK 2.14.0, `output_config`, `claude-opus-5-5` | đã đúng; độ trễ và chi phí nên đo |
| 20 | Các dòng còn lại của bảng Stack | đã đúng |

---

## 1. Cloudflare quick tunnel (AD-29, AD-19, memlog dòng "Triển khai")

- **Trạng thái:** cần sửa, mức chặn.
- **Bằng chứng:** Tài liệu Cloudflare (dateModified 2026-09-30) ghi nguyên văn: "Quick Tunnels do not support Server-Sent Events (SSE)." Cùng trang: "The hostname changes each time you create a Quick Tunnel.", "Each Quick Tunnel supports up to 200 in-flight requests. Additional requests return a `429` response.", "Quick Tunnels have no uptime guarantee." https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/ . Một bài hướng dẫn bên thứ ba tháng 09/2026 nói SSE vẫn chạy (https://flaviocopes.com/cloudflare-quick-tunnels/), nhưng tài liệu chính thức nói không hỗ trợ, nên không thể dựa vào đó cho buổi demo.
- **Ảnh hưởng:** AD-19 đặt mọi cập nhật đẩy (kết quả Lệnh xe, vị trí xe, Cảnh báo) lên một luồng SSE; AD-8 bắt giao diện chờ `fleet.command_succeeded` qua SSE. Điện thoại vào qua quick tunnel sẽ rơi xuống đường hỏi định kỳ (1 giây cho lệnh, 10 giây cho danh sách). Như vậy vẫn chạy được, nhưng NFR-07 sẽ sát mép và phần demo "thời gian thực" trên điện thoại hỏng. Lý do ở AD-19 ("đi qua Caddy, tunnel dễ") vì thế không đúng với quick tunnel. Hostname đổi mỗi lần chạy cũng xung đột với VNPay (mục 4).
- **Đề xuất:** Sửa AD-29: profile `tunnel` dùng một tunnel có **hostname cố định và hỗ trợ luồng dài**. Hai lựa chọn rẻ:
  1. ngrok free với dev domain cố định (mục 5).
  2. Cloudflare named tunnel (giới hạn SSE chỉ áp cho quick tunnel), cần một tên miền trỏ về Cloudflare.
  Giữ quick tunnel làm phương án cuối, và ghi rõ là khi đó app chạy ở chế độ hỏi định kỳ. Sửa câu lý do ở AD-19. Thêm một dòng vào `docs/demo/checklist.md`: mở app qua tunnel trên điện thoại thật và kiểm SSE nhận được `fleet.command_succeeded`.

## 2. OpenRouteService (AD-31)

- **Trạng thái:** cần sửa, mức chặn.
- **Bằng chứng:**
  - Hạn mức gói Standard miễn phí là 2.000 lượt/ngày và 40 lượt/phút cho Directions. Số này đúng với spine. Cửa sổ ngày tính 24 giờ kể từ lượt gọi đầu tiên, không theo ngày lịch. Hết hạn mức ngày trả 403, hết hạn mức phút trả 429. Nguồn: https://openrouteservice.org/plans/ (chuyển hướng 301 sang https://account.heigit.org/info/plans, trang này cần JS nên đọc qua kết quả tìm kiếm) và https://giscience.github.io/openrouteservice/frequently-asked-questions .
  - Host `api.openrouteservice.org` bị khai tử từ 28/04/2026. Từ 27/08/2026 host này chỉ còn 10% hạn mức, và thông báo hẹn tắt hẳn vào 02–06/11/2026. Thông báo ghi: "Using `api.heigit.org`, you of course have the full quota." https://ask.openrouteservice.org/t/reducing-the-quota-of-deprecated-api-api-openrouteservice-org/8013 , https://ask.openrouteservice.org/t/deprecating-api-openrouteservice-org-in-favour-of-api-heigit-org/7912
  - Đường dẫn mới là `https://api.heigit.org/openrouteservice/v2/directions/{profile}`, có thêm tiền tố `/openrouteservice` (theo bài thông báo thứ hai).
- **Ảnh hưởng:** Spine không ghi host. Thư viện `openrouteservice-py` và phần lớn ví dụ mẫu vẫn mặc định dùng host cũ, nên adapter viết theo mẫu sẽ hỏng ngay.
- **Đề xuất:** AD-31 ghi host `api.heigit.org/openrouteservice/v2/directions/cycling-regular`, đặt `ORS_BASE_URL` trong `.env`, và đọc header `x-ratelimit-remaining` để ghi log. Adapter coi 403/429 là "không có Tuyến gợi ý" như lỗi thường. Khi viết story, tra lại trang plans một lần nữa vì trang này không đọc tự động được.

## 3. openapi-typescript 7.13.0 với TypeScript 6.0.3 (AD-26, Stack)

- **Trạng thái:** cần sửa.
- **Bằng chứng:** Registry: `openapi-typescript@7.13.0` (11/02/2026, bản mới nhất) khai báo `peerDependencies: {"typescript": "^5.x"}`, và peer này không phải tùy chọn. `typescript@6.0.3` ra ngày 16/04/2026; `latest` hiện là 7.0.2. PR mở rộng peer sang `^6.x` vẫn đang mở: https://github.com/openapi-ts/openapi-typescript/pull/2818 . Dữ liệu npm: https://registry.npmjs.org/openapi-typescript/latest , https://registry.npmjs.org/typescript
- **Ảnh hưởng:** `npm install` với `typescript@6.0.3` ở gốc sẽ báo lỗi ERESOLVE về peer.
- **Đề xuất:** Chọn một trong ba hướng rồi ghi vào Stack:
  - (a) Giữ TS 6.0.3, thêm `"overrides": { "openapi-typescript": { "typescript": "$typescript" } }` vào `package.json` và chạy thử sinh `schema.d.ts`.
  - (b) Hạ xuống TS 5.9.3. Bản thử đang dùng bản này.
  - (c) Chờ bản openapi-typescript nhận TS 6.
  Hướng (a) ít đổi nhất. Cũng nên ghi rằng nhánh TS 6 chỉ có hai bản (6.0.2, 6.0.3) và đứng yên từ 04/2026.

## 4. VNPay sandbox IPN (AD-14, AD-29)

- **Trạng thái:** cần sửa (bổ sung thông tin còn thiếu).
- **Bằng chứng:**
  - Tài liệu chính thức: IPN dùng **GET**, URL IPN **bắt buộc có SSL (HTTPS)**. VNPay gọi lại khi merchant trả RspCode 01, 04, 97, 99 hoặc khi timeout, **tối đa 10 lần, mỗi lần cách 5 phút**. RspCode 00 hoặc 02 thì dừng. Chữ ký là HMAC SHA512 trên các tham số xếp theo tên. `vnp_ReturnUrl` là tham số gửi kèm trong URL thanh toán và chỉ để hiển thị. Merchant tự dựng IPN URL rồi "gửi lại VNPAY URL này khi thiết lập xong". https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html
  - Ở sandbox, IPN URL đặt tại trang cấu hình terminal của cổng merchant: `https://sandbox.vnpayment.vn/merchantv2/Account/TerminalEdit.htm` (Thông tin tài khoản → chọn website → sửa). Ở production phải liên hệ VNPay. https://vnpay.js.org/en/ipn/config-ipn
- **Ảnh hưởng:** IPN URL **không truyền theo từng giao dịch** mà gắn với terminal. Với quick tunnel, hostname đổi mỗi lần chạy, nên mỗi buổi demo phải vào cổng merchant sửa IPN URL. Spine hiện chỉ nói "IPN cần URL công khai HTTPS". Phần GET, RspCode 02 cho đơn đã xử lý và 10 lần gọi lại thì spine và addendum đã ghi đúng.
- **Đề xuất:** Thêm vào AD-14: "IPN URL đặt ở trang TerminalEdit của cổng merchant sandbox, cố định theo terminal; dùng hostname tunnel cố định (mục 1) để chỉ phải đặt một lần." Ghi trong checklist demo: kiểm IPN URL trước buổi demo. Ở trang kết quả, nút "kiểm tra lại" hỏi trạng thái đơn vì IPN gọi lại cách nhau 5 phút. Ngoài ra, adapter giả và FR-33 đã là đường dự phòng, như vậy là đủ.

## 5. ngrok free

- **Trạng thái:** đã đúng nếu chọn làm tunnel, nhưng phải ghi giới hạn.
- **Bằng chứng:** https://ngrok.com/docs/pricing-limits/free-plan-limits
  - Một dev domain cấp tự động (`*.ngrok-free.app`), "doesn't change when you restart the agent". Không có tên miền tùy chọn.
  - Mỗi tháng 1 GB dữ liệu ra, **20.000 HTTP request**, 5.000 kết nối TCP. Mỗi phút 4.000 HTTP request.
  - Trang cảnh báo trung gian chỉ hiện cho `GET` có User-Agent trình duyệt, kể cả `fetch` từ JS, trừ khi gửi header `ngrok-skip-browser-warning`. Sau khi bấm Visit, một cookie chặn trang này trong 7 ngày. Webhook và curl không bị chặn.
  - Endpoint miễn phí không bị ngắt theo thời gian.
- **Ảnh hưởng:** URL cố định giải được bài toán IPN. Trang cảnh báo không ảnh hưởng IPN của VNPay, vì đó là gọi giữa hai server. Với điện thoại, người dùng bấm Visit một lần, sau đó cookie cho phép `fetch` và `EventSource` cùng origin chạy qua. Riêng `EventSource` không gửi được header tùy chỉnh, nên phải dựa vào cookie này. Hạn mức 20.000 request/tháng có thể hết: PMTiles tải theo range request, GLB, các bundle JS, đường hỏi định kỳ khi mất SSE, mỗi thứ tính một request. 1 GB/tháng cũng sát nếu điện thoại tải lại tệp PMTiles TP.HCM và GLB nhiều lần.
- **Đề xuất:** Nếu chọn ngrok, ghi trong AD-29 các giới hạn trên. Cho Caddy đặt cache dài cho `/tiles/*`, `/models/*` và asset có hash. Chỉ bật tunnel khi demo hoặc khi thử trên điện thoại, còn phát triển hằng ngày thì dùng localhost. Chưa tự kiểm SSE qua ngrok free, nên cần chạy thử một lần (mục 1).

## 6. sse-starlette 3.7.1 và FastAPI 0.165.0 (AD-19, Stack)

- **Trạng thái:** đã đúng về tương thích; nên sửa lựa chọn.
- **Bằng chứng:**
  - PyPI: FastAPI 0.165.0 (18/11/2026) cần `starlette>=1.6.0`; sse-starlette 3.7.1 (22/11/2026) cần `starlette>=0.49.1`. Hai gói cài chung được. https://pypi.org/pypi/fastapi/json , https://pypi.org/pypi/sse-starlette/json
  - FastAPI có SSE sẵn từ 0.135.0: `from fastapi.sse import EventSourceResponse, ServerSentEvent`. Bản này tự gửi ping mỗi 15 giây, đặt `Cache-Control: no-cache` và `X-Accel-Buffering: no`, hỗ trợ `Last-Event-ID`, và khai báo vào OpenAPI. https://fastapi.tiangolo.com/tutorial/server-sent-events/ , https://fastapi.tiangolo.com/reference/sse/
- **Đề xuất:** Đổi AD-19 sang `fastapi.sse` và bỏ `sse-starlette` khỏi Stack: bớt một phụ thuộc, và `/stream` hiện trong Swagger (NFR-17). Trang FastAPI không nói cách xử lý khi client ngắt kết nối, nên trong `core/sse.py` vẫn phải bắt `asyncio.CancelledError` để gỡ đăng ký khỏi hub. Nếu giữ sse-starlette thì vẫn chạy được.

## 7. PostgreSQL 18 + PostGIS 3.7, ảnh `postgis/postgis:18-3.7` (AD-5)

- **Trạng thái:** đã đúng về phiên bản; nên sửa compose.
- **Bằng chứng:**
  - Docker Hub có tag `18-3.7` (24/11/2026). Tag `19-3.7` cũng có từ 24/11/2026, sau rc2 ngày 16/11, nên câu "19 mới ra, chưa dùng" trong memlog là hợp lý. https://hub.docker.com/r/postgis/postgis/tags
  - Từ 18, ảnh Postgres chính thức đổi `PGDATA` sang `/var/lib/postgresql/18/docker` và VOLUME sang `/var/lib/postgresql`. Mount vào `/var/lib/postgresql/data` như mẫu cũ thì container lỗi, hoặc dữ liệu rơi vào volume ẩn danh. Ảnh PostGIS đổi theo. https://github.com/docker-library/postgres/pull/1259 , https://github.com/docker-library/docs/pull/2582 , https://github.com/postgis/docker-postgis
- **Ảnh hưởng:** `backend/docker-compose.yml` cũ của khung DATN 07/2026 nhiều khả năng mount kiểu cũ. Lỗi này ảnh hưởng thẳng NFR-15 (sao lưu, khôi phục) và NFR-16.
- **Đề xuất:** Ghi vào AD-29 hoặc Structural Seed: volume `db` mount vào `/var/lib/postgresql`. Script `restore.sh` cũng phải dùng đúng đường dẫn này. Thêm một kiểm tra là `docker compose down && up` vẫn còn dữ liệu.

## 8. EMQX 5.9.4 (AD-6)

- **Trạng thái:** đã đúng; nên ghi rõ lý do chọn nhánh.
- **Bằng chứng:**
  - Docker Hub `emqx/emqx`: tag `5.9.4` ra ngày 27/11/2026. Hiện có ba nhánh song song: 5.9.x, 5.10.x (5.10.6-rc.4 ngày 20/11/2026) và 6.3.x (`latest` = `6` = `6.3.3`, 11/11/2026). https://hub.docker.com/r/emqx/emqx/tags
  - Giấy phép: từ 5.9.0, EMQX gộp thành một bản theo BSL 1.1. Additional Use Grant cho phép "run single-node (any size) instances of EMQX in production for free"; trừ trường hợp bán như dịch vụ hoặc nhúng vào sản phẩm bán cho bên thứ ba. Mỗi phiên bản chuyển sang Apache 2.0 sau 4 năm. Trang FAQ không đặt giới hạn số kết nối hay TPS cho gói miễn phí. Chạy cụm thì cần nạp license. https://www.emqx.com/en/content/license-faq , https://docs.emqx.com/en/emqx/latest/deploy/license.html . Giới hạn TPS trong license chỉ có từ 6.0, và vượt mức chỉ báo động chứ không chặn.
  - HTTP authn: placeholder `${username}`, `${password}`, `${clientid}`; khuyên dùng POST. Phản hồi JSON có `result` allow/deny/ignore, `is_superuser`; từ 5.8.0 có thêm `acl` và `expire_at`. Mã 4xx/5xx bị coi là `ignore`. https://docs.emqx.com/en/emqx/latest/access-control/authn/http.html
  - HTTP authz: placeholder `${username}`, `${clientid}`, `${topic}`, `${action}`, `${qos}`, `${retain}`... Mã 200 kèm `result` allow/deny/ignore, hoặc 204 là cho phép; mã khác là `ignore`. https://docs.emqx.com/en/emqx/latest/access-control/authz/http.html (trang này theo 6.3.x). Quy tắc ACL nhận placeholder `${username}` và `${clientid}` trong topic. https://docs.emqx.com/en/emqx/latest/access-control/authn/acl.html
  - Trên 6.0, mặc định khi không khớp luật authz đổi từ allow sang deny. https://docs.emqx.com/en/emqx/latest/changes/breaking-changes-6.0.0.html
- **Ảnh hưởng:** Thiết kế của AD-6 (Mã thiết bị làm username, ACL `v1/dev/<mã>/...`) chạy được trên 5.9. Đồ án không thương mại, chạy một nút, nên nằm trong grant. Tuy vậy spine chưa nói vì sao giữ 5.9 khi `latest` đã là 6.3, nên người dựng kéo `emqx/emqx:latest` sẽ nhận 6.3.
- **Đề xuất:**
  - Ghim `emqx/emqx:5.9.4` trong compose, không dùng `latest`, và ghi một câu lý do vào AD-6, ví dụ "tài liệu, ví dụ đã thử trên 5.x; 6.x đổi mặc định authz".
  - Đặt `authorization.no_match = deny` ngay cả trên 5.9, để kiểm chứng NFR-14 không phụ thuộc mặc định.
  - Có thể gộp `/internal/mqtt/acl` vào phản hồi authn bằng trường `acl` (5.8+), để mỗi lần publish không phải gọi một HTTP. Nếu giữ authz HTTP thì nên bật cache authz.
  - Tài khoản dịch vụ của backend (publish `sim/control/*`, subscribe `v1/dev/+/...`) trả `is_superuser` hoặc ACL riêng.

## 9. bcrypt 5.0.0 (AD-15)

- **Trạng thái:** đã đúng về phiên bản; nên sửa luật.
- **Bằng chứng:** Changelog trên PyPI: 5.0.0 "Passing `hashpw` a password longer than 72 bytes now raises a `ValueError`. Previously the password was silently truncated". https://pypi.org/project/bcrypt/5.0.0/ . Bản 5.0.0 ra 25/09/2025, vẫn là bản mới nhất, có wheel cp313 cho Linux và Windows.
- **Đề xuất:** Thêm luật vào AD-15 hoặc schema đăng ký: mật khẩu tối đa 72 byte UTF-8 (chữ có dấu tốn 2–3 byte mỗi ký tự), trả mã lỗi riêng. Không để `ValueError` biến thành 500.

## 10. Vite 8.4.0 + @vitejs/plugin-react 6.3.0 + vite-plugin-pwa 2.0.0 + Tailwind 4.3.5 (AD-25)

- **Trạng thái:** đã đúng theo khai báo peer, chưa chạy thử trong dự án.
- **Bằng chứng (registry):**
  - `@vitejs/plugin-react@6.3.0` (09/11/2026) peer `vite: ^8.0.0`, Node `^20.19 || >=22.12`.
  - `vite-plugin-pwa@2.0.0` (03/10/2026) peer `vite ... || ^8.0.0`, cần thêm `workbox-build`/`workbox-window ^7.4.1`.
  - `@tailwindcss/vite@4.3.5` peer `vite ^5.2 || ^6 || ^7 || ^8`.
  - `vitest@5.1.2` peer `vite ^6.4 || ^7 || ^8`.
  - Vite 8 dùng Rolldown và Oxc. plugin-react 6 bỏ Babel và bỏ tùy chọn `babel`; React Compiler phải đi qua `@rolldown/plugin-babel` hoặc `react({ compiler: true })` + `oxc-transform-react` (thử nghiệm). https://vite.dev/blog/announcing-vite8 , https://oxc.rs/blog/2026-08-18-react-compiler-support
- **Thực tế dự án:** `package-lock.json` của bản thử đang khóa vite 6.4.6, plugin-react 4.7.0, TypeScript 5.9.3. Spine nâng cả ba lên một major, và bản thử chưa chạy ở các bản này. `vite.config.ts` của bản thử không dùng tùy chọn `babel`, nên nâng cấp ít rủi ro.
- **Đề xuất:** Story khởi tạo `web/` chạy `vite build` với đúng bộ đã ghim, kèm vite-plugin-pwa và Tailwind, trước khi chuyển mã 3D từ bản thử sang. Không bật React Compiler lúc đầu.

## 11. React Router 8.5.3, chế độ data (AD-25)

- **Trạng thái:** đã đúng.
- **Bằng chứng:**
  - Registry: `react-router@8.5.3` (24/11/2026), peer `react >=19.2.7`, engines `node >=22.22.0`. Nhánh 7 vẫn ra bản vá (7.18.7).
  - Tài liệu trong chính gói 8.5.3 mô tả Data mode bằng `createBrowserRouter` + `<RouterProvider>`, import từ `"react-router"`, và nói Framework mode là Data mode bọc thêm Vite plugin. Như vậy SPA Vite không cần plugin. https://unpkg.com/react-router@8.5.3/docs/start/modes.md
- **Đề xuất:** Không có gì phải đổi. Node 26 thỏa `>=22.22`. Một số bài viết nói `RouterProvider` import từ `react-router/dom`; nên làm theo tài liệu trong gói.

## 12. @react-three/fiber 9.8.2 + React 19.3.1 + three 0.187.0 + drei 10.7.9 (AD-28)

- **Trạng thái:** đã đúng, và đã chạy thực tế.
- **Bằng chứng:**
  - Registry: R3F 9.8.2 (14/10/2026) peer `react >=19 <19.4`, `three >=0.156`. drei 10.7.9 peer `three >=0.159`, `@react-three/fiber ^9`. three 0.187.0 (30/10/2026) là `latest`. React 19.3.1 là `latest`.
  - R3F 10 vẫn ở alpha (`10.0.0-alpha.6`), khớp với "Đã loại: R3F 10 (alpha)".
  - Lockfile bản thử khóa đúng three 0.187.0, R3F 9.8.2, drei 10.7.9, React 19.3.1, và có thư mục `dist` đã build.
- **Đề xuất:** Ghi chú trong Stack rằng R3F 9.8 đặt trần `react <19.4`. Khi React 19.4 ra, phải chờ R3F nâng trần rồi mới nâng React.

## 13. @react-three/postprocessing 3.2.2 với three 0.187 (AD-28)

- **Trạng thái:** đã đúng; có trần.
- **Bằng chứng:**
  - Registry: `@react-three/postprocessing@3.2.2` peer `postprocessing ^6.36.0`, `@react-three/fiber >=9.7.0`, và có sẵn `n8ao ^2.0.0` (nên N8AO ở AD-28 không cần cài riêng). `postprocessing@6.39.6` (01/11/2026) peer `three >= 0.168.0 < 0.188.0`. postprocessing 7 vẫn beta.
  - Lockfile bản thử khóa postprocessing 6.39.6, chạy với three 0.187.0.
  - Ghi chú trong research-3d.md rằng postprocessing không chạy với WebGPURenderer vẫn đúng: postprocessing 6 là thư viện WebGL.
- **Đề xuất:** Ghim `three` chính xác `0.187.0`, không dùng `^`. Thêm `postprocessing 6.39.6` vào bảng Stack vì đây là peer bắt buộc mà spine chưa liệt kê. Không nâng three lên 0.188 cho tới khi postprocessing nới trần.

## 14. maplibre-gl 5.24.1 + pmtiles 4.5.0 + @protomaps/basemaps 5.7.2 (AD-27)

- **Trạng thái:** đã đúng; phần PMTiles chưa thử.
- **Bằng chứng:**
  - Registry: maplibre-gl `latest` = 6.20.0, có dist-tag `latest-5` = 5.24.1 (11/11/2026, bản vá sau bảy tháng không ra bản 5.x). Nhánh 6 ra từ 22/07/2026.
  - README pmtiles 4.5.0 hướng dẫn `maplibregl.addProtocol("pmtiles", protocol.tile)`, đúng API dạng promise của MapLibre từ v4.
  - Bản thử khóa maplibre-gl 5.24.1, nhưng nền bản đồ đang dùng `https://tiles.openfreemap.org/styles/positron` (MapReal.tsx dòng 19), chưa dùng PMTiles.
- **Đề xuất:**
  - Ghi rõ trong AD-27 là chọn nhánh 5 có chủ ý (bản thử đã chạy), và nhánh 5 nay chỉ còn bản vá thưa.
  - Story bản đồ đầu tiên phải thay OpenFreeMap bằng PMTiles tự phục vụ. Caddy phải trả `Accept-Ranges` và đúng `Content-Type` cho `.pmtiles`.
  - Ghi nguồn OSM (ODbL) và Protomaps trên bản đồ.

## 15. SQLAlchemy 2.1.9 + GeoAlchemy2 0.21.0 + asyncpg 0.32.0 (AD-4, AD-5)

- **Trạng thái:** đã đúng cho từng gói; **không kiểm được** cặp GeoAlchemy2 + asyncpg.
- **Bằng chứng:**
  - PyPI: SQLAlchemy 2.1.9 (16/11/2026, cần Python >=3.11), GeoAlchemy2 0.21.0 (04/11/2026, cần `SQLAlchemy>=1.4`), asyncpg 0.32.0 (06/10/2026). Cả ba có wheel cp313 manylinux x86_64 và win_amd64.
  - Changelog GeoAlchemy2: 0.20.0 "Feat: Compatibility for SQLAlchemy >= 2.1 (#606)"; 0.21.0 biến `wkb-wkt-converter` thành phụ thuộc tùy chọn (`geoalchemy2[wkb-wkt-converter]`). https://geoalchemy-2.readthedocs.io/en/latest/changelog.html
  - SQLAlchemy 2.1 chuyển mọi dialect asyncio, gồm asyncpg, sang một adapter chung. https://docs.sqlalchemy.org/en/21/changelog/changelog_21.html
  - Không tìm thấy tài liệu GeoAlchemy2 nói riêng về asyncpg.
- **Đề xuất:** Spike nhỏ ở story CSDL đầu tiên: bảng `station` có cột `Geography(POINT, 4326)`, migration Alembic tự sinh, truy vấn `ST_DWithin` qua `postgresql+asyncpg`. Nếu cần chuyển WKB sang Shapely thì thêm extra `[shapely]` hoặc `[wkb-wkt-converter]`. Nếu Alembic autogenerate sinh trùng index không gian, dùng các helper trong `geoalchemy2.alembic_helpers`.

## 16. APScheduler 3.11.3 AsyncIOScheduler (AD-23)

- **Trạng thái:** đã đúng.
- **Bằng chứng:**
  - PyPI: 3.11.3 ra 28/06/2026. Nhánh 4 vẫn ở `4.0.0a6` (27/04/2025) và không có bản mới hơn 18 tháng, khớp với "APScheduler 4 chưa ổn định".
  - Changelog 3.11.0: "Fixed `AsyncIOScheduler` inadvertently creating a defunct event loop at start" và "Changed `ProcessPoolExecutor` to spawn new subprocesses from scratch instead of forking on all platform". https://apscheduler.readthedocs.io/en/3.x/versionhistory.html
- **Đề xuất:** Gọi `scheduler.start()` trong `lifespan` sau khi vòng lặp đã chạy, và `shutdown()` khi thoát. Vì 3.11 spawn tiến trình con chứ không fork, job ML chạy qua `ProcessPoolExecutor` (AD-1, AD-22) phải là hàm cấp module, tham số pickle được, tự mở kết nối CSDL riêng và không dùng engine của tiến trình cha. Nên ghi điều này vào AD-22.

## 17. aiomqtt 2.5.1 (AD-6, AD-30)

- **Trạng thái:** đã đúng; có lưu ý môi trường.
- **Bằng chứng:**
  - PyPI: 2.5.1 (05/03/2026), cần `paho-mqtt>=2.1,<3`. Có `3.0.0a1` (04/2026) là alpha. Classifier ghi tới Python 3.13.
  - README: cần vòng lặp có `add_reader`; trên Windows phải dùng `SelectorEventLoop` thay cho Proactor mặc định. https://sources.debian.org/src/python-asyncio-mqtt/2.3.1-1/README.md , https://docs.python.org/3.13/library/asyncio-platforms.html
- **Đề xuất:** Trong Docker (Linux) không vướng. Nếu chạy `uv run` backend hoặc simulator thẳng trên Windows thì phải đặt selector loop. uvicorn trên Windows có cấu hình vòng lặp riêng, nên cần kiểm. Ghi một dòng vào README dev: chạy backend và simulator trong compose.

## 18. scikit-learn 1.9.1 + pandas 3.1.1 trên Python 3.13 (AD-22)

- **Trạng thái:** đã đúng về bản và wheel; không kiểm được chi tiết tương thích với pandas 3.
- **Bằng chứng:**
  - PyPI: scikit-learn 1.9.1 (10/09/2026, Python 3.11–3.14, phụ thuộc thêm `narwhals>=2.0.1`), pandas 3.1.1 (04/11/2026, cần `numpy>=2.0.2`), numpy 2.5.5 (cần Python >=3.12). Cả ba có wheel cp313 Linux và Windows.
  - Release highlights 1.9 không nói gì riêng về pandas 3. https://scikit-learn.org/stable/auto_examples/release_highlights/plot_release_highlights_1_9_0.html
- **Đề xuất:** pandas 3 bật Copy-on-Write và kiểu chuỗi mặc định. Code feature engineering không được gán qua chuỗi chỉ mục (`df[a][b] = …`). Script `ml/eval` nên chạy với `pd.options.mode` mặc định của bản 3 ngay từ đầu. Python 3.13 phù hợp; không cần lên 3.14.

## 19. anthropic Python SDK 2.14.0, `output_config`, model `claude-opus-5-5` (AD-20)

- **Trạng thái:** đã đúng; độ trễ và chi phí nên đo sớm.
- **Bằng chứng:**
  - PyPI: anthropic 2.14.0 (24/11/2026), cần Python >=3.10, phụ thuộc `httpx2` (bản fork của httpx), không phải `httpx`.
  - Tài liệu API: structured outputs đặt ở `output_config.format` (`type: "json_schema"`), đã GA. Effort đặt ở `output_config.effort` (low…max). https://platform.claude.com/docs/en/build-with-claude/structured-outputs
  - Theo tài liệu tham chiếu Claude API (bản cache 03/11/2026):
    - `claude-opus-5-5` là ID hợp lệ, giá $4/$20 cho mỗi triệu token vào/ra.
    - Trên Opus 5.5 không tắt được thinking; effort mặc định là `medium`, nên đặt `low` như spine là đúng.
    - `stop_reason = "refusal"` có `stop_details`.
    - Timeout và `max_retries` chỉnh theo từng lời gọi qua `client.with_options(timeout=…, max_retries=0)`.
    - SDK Python 2.x gửi API version `2026-10-21`; ở version này request gửi `temperature`/`top_p`/`top_k` bị từ chối 400.
    - Cùng bảng giá, Haiku 5.5 (`claude-haiku-5-5`) là $0.10/$0.50, Sonnet 5.5 là $2/$10.
- **Ảnh hưởng:** Spine đã tự nêu rủi ro này ở câu hỏi mở số 4. Bổ sung hai điểm. (1) Thinking luôn bật trên Opus 5.5 làm chatbot khó giữ mốc 5 giây (NFR-18), kể cả ở effort low. (2) Với ngân sách "vài chục nghìn đồng" (PRD §6), Haiku 5.5 rẻ hơn Opus 5.5 khoảng 40 lần.
- **Đề xuất:**
  - Giữ `AI_MODEL` là biến môi trường. Đo độ trễ p90 của `chat` và `check_helmet_photo` trên cả `claude-opus-5-5` và `claude-haiku-5-5` ở story AI đầu tiên, rồi mới chốt.
  - Không gửi `temperature`.
  - Dùng `client.with_options(timeout=5.0, max_retries=0)` cho từng hàm, như spine đã ghi.
  - Có thể bật tham số `fallbacks` (beta) cho trường hợp refusal. Nếu không bật thì giữ cách coi refusal là lỗi rồi trả kết quả dự phòng, như AD-20.
  - Nếu kiểm thử dùng `httpx.MockTransport` để giả SDK thì phải dùng lớp của `httpx2`. Spine đã có `FakeLlm` ở tầng port nên không vướng.

## 20. Các dòng còn lại của bảng Stack

Đều khớp registry ngày 28/11/2026 và còn được bảo trì:

| Gói | Đã ghim | Bằng chứng |
| --- | --- | --- |
| Python ảnh `python:3.13-slim` | 3.13 | Docker Hub `library/python` tag `3.13-slim` cập nhật 28/11/2026, nền Debian trixie |
| uv | 0.13.10 | PyPI 24/11/2026 |
| Pydantic | 2.14.4 | PyPI 19/11/2026 |
| Alembic | 1.20.1 | PyPI 22/10/2026 |
| uvicorn | 0.54.0 | PyPI 25/09/2026 |
| PyJWT | 2.15.1 | PyPI 28/09/2026 |
| openpyxl | 3.1.5 | PyPI 28/06/2024: vẫn là bản mới nhất, classifier chỉ ghi tới 3.11, nhưng là pure Python nên chạy được trên 3.13; gói ít được bảo trì |
| pytest | 9.2.0 | PyPI 27/10/2026 |
| httpx | 0.29.0 | PyPI 26/11/2026 |
| ruff | 0.17.6 | PyPI 19/11/2026 |
| Caddy | 2.11.9 | Docker Hub `library/caddy` 16/11/2026. Caddy tự xả buffer cho `text/event-stream`; spine ghi "tắt buffer cho SSE", nên thêm `flush_interval -1` cho chắc |
| Mailpit | 1.34.0 | Docker Hub `axllent/mailpit` `v1.34.0` 17/11/2026 (tag có tiền tố `v`) |
| cloudflared | 2026.11.2 | Docker Hub `cloudflare/cloudflared` 23/11/2026 (xem mục 1) |
| Node.js | 26.13.1 LTS | nodejs.org/dist/index.json: v26.13.1 ngày 10/11/2026, lts "Lithium"; Docker `node:26.13.1` |
| TypeScript | 6.0.3 | có trên npm, nhưng `latest` = 7.0.2 (xem mục 3) |
| @tanstack/react-query | 5.108.4 | npm latest, peer React ^19 |
| shadcn CLI | 4.23.1 | npm latest |
| Motion | 14.14.0 | npm latest, peer React ^19 |
| zod | 4.6.7 | npm latest |
| react-hook-form | 7.92.0 | npm latest |
| Recharts | 3.11.2 | npm latest, peer React ^19 |
| openapi-fetch | 0.17.0 | npm latest, không có peer |
| zustand | 5.1.0 | npm latest |
| manifold-3d | 3.5.5 | npm latest, peer `@gltf-transform/* ^4.2.0`, khớp 4.5.1 |
| @gltf-transform/core, functions | 4.5.1 | npm latest |
| Biome | 2.6.9 | npm latest |
| Vitest | 5.1.2 | npm latest, peer vite ^8 |
| Playwright | 1.65.1 | npm latest |

---

## Việc cần làm theo thứ tự ưu tiên

1. AD-29 và AD-19: đổi quick tunnel sang tunnel có hostname cố định và hỗ trợ SSE (ngrok dev domain hoặc Cloudflare named tunnel). Sửa câu lý do "đi qua tunnel dễ".
2. AD-31: ghi host `api.heigit.org/openrouteservice/...` và biến `ORS_BASE_URL`.
3. Stack: xử lý xung đột peer giữa openapi-typescript và TypeScript 6 (overrides hoặc hạ TS 5.9.3).
4. AD-14: ghi IPN URL đặt ở trang TerminalEdit của cổng merchant sandbox, cố định theo terminal, GET, HTTPS, gọi lại 10 lần cách 5 phút.
5. AD-19 và Stack: cân nhắc thay sse-starlette bằng `fastapi.sse`.
6. AD-29: volume Postgres 18 mount vào `/var/lib/postgresql`.
7. AD-15: giới hạn mật khẩu 72 byte theo bcrypt 5.
8. AD-6: ghim `emqx/emqx:5.9.4`, ghi lý do không lên 6.3, đặt `no_match = deny`.
9. Stack: thêm `postprocessing 6.39.6`, ghim `three` chính xác, ghi trần `react <19.4` của R3F 9.8.
10. AD-22: hàm job ML phải pickle được (APScheduler 3.11 spawn tiến trình con).
