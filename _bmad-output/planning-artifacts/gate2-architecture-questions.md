---
title: "Cổng duyệt 2 – Sáu lựa chọn kiến trúc"
created: 2026-11-28
updated: 2026-11-28
spine: architecture/architecture-ueh-escooter-sharing-2026-11-28/ARCHITECTURE-SPINE.md
---

# Cổng duyệt 2: sáu lựa chọn kiến trúc

Bản kiến trúc đã soạn trọn theo khuyến nghị bên dưới, nên không câu nào chặn việc đọc tài liệu. Mỗi câu ứng với một quyết định có nhãn `[CỔNG 2]` trong spine. Nếu bạn chọn khác khuyến nghị, AD tương ứng sẽ được sửa và ghi vào `.memlog.md` của thư mục kiến trúc, mã AD giữ nguyên.

Trả lời nhanh: ghi "Q1 A, Q2 A, …". Nếu đồng ý cả sáu khuyến nghị, chỉ cần ghi "theo khuyến nghị".

## Q1. Backend viết bằng gì? (AD-4)

| Lựa chọn | Ưu | Nhược |
| --- | --- | --- |
| **A. FastAPI (Python 3.13)** | Swagger có sẵn ở `/docs` (NFR-17). Cùng ngôn ngữ với scikit-learn, nên 5 mô hình học máy chạy chung tiến trình. Khung DATN 07/2026 đã định FastAPI. Claude viết Python tốt | Frontend viết TypeScript, nên dự án có hai ngôn ngữ. Kiểu dữ liệu chung đi qua OpenAPI sinh tự động |
| B. NestJS (Node, TypeScript) | Một ngôn ngữ cho cả frontend và backend. Cũng có Swagger | Học máy vẫn phải viết bằng Python, tức thêm một dịch vụ thứ hai và một kênh gọi giữa hai bên. Nhiều tầng decorator, khó đọc với người mới |
| C. Django + DRF | Có sẵn trang admin, ORM chín | Nặng, async kém hơn cho MQTT và SSE. Swagger phải cài thêm |

**Khuyến nghị: A.** Đây là cách duy nhất giữ được một tiến trình backend mà vẫn đủ 5 mô hình học máy.

## Q2. Cơ sở dữ liệu nào? (AD-5)

| Lựa chọn | Ưu | Nhược |
| --- | --- | --- |
| **A. PostgreSQL 18 + PostGIS** | Bãi xe (bán kính), vùng (đa giác), tuyến và lộ trình đều là dữ liệu không gian, PostGIS có sẵn hàm. Chịu được ghi đồng thời từ MQTT, lịch chạy và API. Chạy bằng Docker, khung DATN đã có ảnh này. Sao lưu bằng `pg_dump` (NFR-15) | Phải chạy thêm một container, nặng hơn SQLite một chút |
| B. SQLite + SpatiaLite | Một tệp, không cần server | Ghi đồng thời yếu: bản tin 50 xe, lịch chạy và người dùng ghi cùng lúc. Cài SpatiaLite trên Windows khó. Nếu sau này đổi sang Postgres thì phải viết lại truy vấn không gian |
| C. PostgreSQL không có PostGIS, xử lý hình học bằng Shapely | Bỏ được phần mở rộng | Muốn tìm bãi gần nhất hay kiểm xe trong vùng thì phải kéo hết dữ liệu lên Python. Hai cách tính khoảng cách dễ lệch nhau |

**Khuyến nghị: A.** Đây là lựa chọn nhàm chán nhất cho dữ liệu bản đồ, và chi phí thêm chỉ là một dòng trong `compose.yaml`.

## Q3. Demo chạy ở đâu? (AD-29)

Chỗ khó là ba thứ cần một URL HTTPS công khai có tên miền cố định:

- camera và GPS trên điện thoại chỉ chạy qua HTTPS;
- VNPay gọi IPN tới URL đặt cố định theo terminal trong trang merchant sandbox;
- mã QR in dán lên xe phải trỏ tới một địa chỉ không đổi.

| Lựa chọn | Ưu | Nhược |
| --- | --- | --- |
| **A. Laptop chạy Docker Compose + ngrok miễn phí (dev domain cố định)** | 0đ. Tên miền không đổi sau mỗi lần khởi động. Có SSE. Toàn bộ dữ liệu nằm trên laptop, thầy xem trực tiếp | Gói miễn phí giới hạn 1 GB và 20.000 request mỗi tháng. Lần đầu mở trên trình duyệt có trang cảnh báo của ngrok. Laptop phải bật trong buổi demo |
| B. Laptop + Cloudflare quick tunnel | 0đ, không cần tài khoản | Tên miền đổi mỗi lần chạy, nên mỗi buổi phải sửa IPN trong VNPay và in lại QR. Quick tunnel không hỗ trợ SSE, nên bản đồ và màn chuyến trên điện thoại mất cập nhật tức thì |
| C. Máy ảo miễn phí (ví dụ Oracle Cloud Always Free) + tên miền miễn phí (DuckDNS) + Caddy tự cấp HTTPS | URL ổn định lâu dài, không giới hạn băng thông kiểu ngrok, laptop tắt vẫn chạy | Đăng ký thường cần thẻ, có lúc hết máy trống. Phải học SSH, triển khai lại mỗi lần sửa. Thêm một chỗ có thể hỏng ngay trước buổi demo |

**Khuyến nghị: A**, giữ C làm phương án khi gần ngày bảo vệ mà ngrok vượt hạn mức. `compose.yaml` không đổi giữa A và C. Khi không có tunnel, FR-33 (nạp tiền thủ công) vẫn demo được luồng tiền.

## Q4. Xe nói chuyện với hệ thống bằng gì? (AD-6, AD-8)

Trình giả lập phải dùng đúng giao thức mà xe thật (ESP32 + EG800K 4G) sẽ dùng sau này. Theo kế hoạch đồ án tốt nghiệp, xe thật nói MQTT bằng lệnh AT.

| Lựa chọn | Ưu | Nhược |
| --- | --- | --- |
| **A. MQTT qua EMQX 5.9 (chạy một nút, miễn phí)** | Lệnh khóa được đẩy xuống ngay cả khi xe đỗ chỉ gửi 5 phút/lần, nên FR-24 đạt mốc ≤ 10 giây. EG800K có sẵn MQTT. EMQX kiểm Mã thiết bị bằng cách gọi backend (NFR-14). Đây đúng là kiến trúc README của DATN đã vẽ | Thêm một broker cần hiểu. Swagger không mô tả MQTT, nên phải viết riêng tệp hợp đồng thiết bị. EMQX từ 5.9 theo giấy phép BSL, vẫn miễn phí cho một nút |
| B. HTTP: xe POST bản tin, xe hỏi lệnh định kỳ | Đơn giản nhất. Swagger mô tả được tất cả | Muốn lệnh tới trong 10 giây thì xe đỗ phải hỏi liên tục, tốn 4G và pin trên xe thật. Khác hẳn kế hoạch firmware |
| C. MQTT qua Mosquitto | Broker nhẹ, giấy phép mở | Muốn thêm Mã thiết bị lúc chạy (FR-28) thì phải bật plugin dynamic security và đồng bộ từ backend. Nhiều việc tay hơn EMQX |

**Khuyến nghị: A.** Chỉ có lựa chọn này giữ được lời hứa "xe thật gắn sau qua cùng API".

## Q5. Đẩy 3D tới mức WebGPU tới đâu? (AD-28)

Nghiên cứu 3D đề xuất thử WebGPU cho hình đẹp hơn (TRAA, GTAO). Tuy vậy, `Text` của drei và `@react-three/postprocessing` chưa chạy với WebGPU, còn R3F 10 (WebGPU mặc định) vẫn đang alpha.

| Lựa chọn | Ưu | Nhược |
| --- | --- | --- |
| A. Chỉ WebGL ở mọi nơi | Ổn định nhất. Bản thử đã chạy. Hậu kỳ dùng SMAA và N8AO có sẵn | Cạnh mảnh có thể còn răng cưa khi máy quay nhích; hình kém "điện ảnh" hơn một bậc |
| **B. WebGL là đường chính; trang mở đầu thử WebGPU sau một spike có tiêu chí** | Giữ an toàn cho giám sát 3D (NFR-23) và các điểm nhấn trong app. Trang mở đầu có cơ hội đẹp hơn mà vẫn tự lùi về WebGL | Tốn thêm thời gian spike. Phải giữ hai đường vẽ cho trang mở đầu |
| C. WebGPU ở mọi nơi | Hình đẹp nhất | Rủi ro cao trên máy chấm. Mất drei `Text` và postprocessing. Giám sát 3D phải đạt ≥ 30 FPS với 50 xe trên một trình vẽ còn mới |

**Khuyến nghị: B**, kèm tiêu chí spike:

- chỉ làm sau luồng chính;
- tối đa 2 ngày, trên đúng cảnh xe trong studio;
- đạt khi: chạy trên Chrome của laptop demo ≥ 50 FPS; TRAA hết nhấp nháy cạnh; khởi tạo dưới 2 giây; tự lùi về WebGL đúng khi tắt WebGPU.

Không đạt thì quay về A.

## Q6. Tổ chức repo và frontend thế nào? (AD-25, cây thư mục ở Structural Seed)

| Lựa chọn | Ưu | Nhược |
| --- | --- | --- |
| **A. Một repo (thư mục DATN). Một ứng dụng Vite `web/` có ba cây route (`/`, `/app`, `/admin`) cạnh `backend/`, `simulator/`, `tools/models/`** | Khớp quyết định UX "một web app, bốn bề mặt". Một origin nên cookie đăng nhập, PWA và SSE đơn giản. Dùng chung linh kiện, mô hình 3D, bản đồ mà không cần gói nội bộ. Ít cấu hình nhất | Một bản build chứa cả ba bề mặt (đã tải lười theo route). Phải giữ kỷ luật để mã admin không lọt vào chunk của trang mở đầu |
| B. Một repo, hai ứng dụng Vite (`apps/public` gồm trang mở đầu và app người thuê, `apps/admin`) + gói dùng chung `packages/ui`, `packages/three` | Tách bản build rõ, chunk nhỏ hơn | Thêm cấu hình workspace và gói nội bộ. Đăng nhập phải chia sẻ giữa hai đường dẫn. Phải đổi quyết định UX "một web app" |
| C. Tách repo cho backend, frontend, simulator | Ranh giới cứng | Một người làm mà phải đồng bộ ba repo. Kiểu API sinh từ OpenAPI phải chép qua lại |

**Khuyến nghị: A.** Nếu sau này bản build trang mở đầu quá nặng, chuyển sang B mà không đổi ranh giới backend.

## Không cần quyết ở cổng 2, nhưng nên biết

- **Model AI:** mặc định `claude-opus-5-5`, đổi được bằng biến `AI_MODEL`. Model này không tắt được thinking, nên mốc 5 giây của chatbot có rủi ro. Story AI đầu tiên sẽ đo độ trễ thật. Đổi sang model rẻ hơn là quyết định của bạn.
- **Làm tròn Cước:** đang giả định phút làm tròn lên, phần km làm tròn tới đồng, không làm tròn tổng. Chốt cùng bảng giá mẫu (PRD §11 câu 2).
- **Khóa tài khoản không đá người đang có chuyến ra khỏi app;** chỉ chặn giữ xe và mở khóa. Cách này khớp FR-10, FR-31 và UX.
