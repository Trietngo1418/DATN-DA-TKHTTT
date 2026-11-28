---
reviewer: rubric walker (độc lập, không sửa spine)
target: ../ARCHITECTURE-SPINE.md (bản draft 28/11/2026, 750 dòng)
inputs: prd.md (55 FR + 24 NFR), addendum.md, EXPERIENCE.md, docs/uml/src/uc-model.md (49 UC), docs/dfd/src/model.py (D1–D18)
date: 2026-11-28
---

# Review theo checklist "good spine"

## Kết luận

Nền móng tốt: 32 AD phần lớn có Rule thực thi được, ranh giới mô-đun và luồng tiền chặt. Tuy vậy spine **chưa đủ để giao cho hai người dựng song song**. Còn một lỗi critical (Chuyến được kết thúc theo vị trí của ai: điện thoại hay xe) và chín lỗi high. Gốc của các lỗi này là hợp đồng thiết bị còn hở (nhịp gửi, lệnh quá hạn, khóa bí mật của Trình giả lập), luật vùng đường dẫn tự mâu thuẫn, Khóa tài khoản trái với PRD, chưa có chỗ lưu Ảnh đội mũ, Bảng giá sửa được tại chỗ, các bộ mã enum chưa chốt, URL công khai không cố định, và tệp cổng 2 được dẫn tới nhưng không tồn tại.

| Tiêu chí | Đánh giá | Ghi chú ngắn |
| --- | --- | --- |
| (1) Cố định đủ các điểm có thể lệch | Đạt một phần | Thiếu: nguồn vị trí lúc trả xe, liên kết ảnh đội mũ → mở khóa, định nghĩa "chạy/đỗ" của thiết bị, lệnh quá hạn phía thiết bị, cấp khóa bí mật cho Trình giả lập, bộ mã enum (thông báo, loại lỗi, loại khiếu nại, loại cảnh báo, mã lỗi API), URL công khai, cách tính KPI |
| (2) Rule thực thi được và chặn được Prevents | Đạt phần lớn | AD-13 (Bảng giá PATCH được), AD-16 (vùng `/me/*`), AD-6 (endpoint nội bộ lộ ra ngoài), AD-3 (thiếu khóa idempotent cho việc tạo Chuyến) chưa chặn được đúng divergence mà chính AD nêu |
| (3) Deferred không gây lệch | Đạt một phần | "Chi tiết prompt và schema đầu ra" và "cách tính 1–3 yếu tố" kéo theo bộ mã dùng chung giữa AI, CSDL, frontend nên không hoãn được |
| (4) Phủ capability PRD | Đạt phần lớn | FR-15, FR-21, FR-23, FR-28, FR-31, NFR-02 không nằm trong Binds của AD nào. Một số yêu cầu "lặng" có chỗ ở nhưng chưa có luật: FR-20, FR-26, FR-45 nhắc pin, FR-12 nhắc 80% |
| (5) Chiều vận hành đã quyết, đã hoãn hoặc là câu hỏi mở | Đạt một phần | Chưa chọn nhà cung cấp tunnel và SMTP (cloudflared không có trong Stack), chưa có URL gốc cố định, thứ tự khởi tạo lần đầu, quan hệ `APP_PROFILE=demo` với cấu hình FR-55, đường MQTT từ ngoài vào cho xe thật |
| (6) Mâu thuẫn với PRD/UX/UC | Có | AD-15 với FR-10/FR-31/UX (Khóa tài khoản); AD-13 làm tròn với số ở UX Flow 3; AD-16 vùng `/me/*` với FR-05 và chính bảng API; thứ tự kiểm điều kiện mở khóa so với UC11 |

---

## Phát hiện chi tiết

Mức: **Critical** = theo đúng spine thì một yêu cầu trên luồng chính trượt khi demo, hoặc hai người dựng chắc chắn ra hai thứ không ghép được. **High** = divergence hoặc mâu thuẫn rõ ràng, sửa ở story thì tốn. **Medium** = nên chốt trước khi chia story. **Low** = ghi chú.

### R-01 · Critical · Kết thúc Chuyến kiểm vị trí bằng GPS nào? (AD-9, AD-11)

- **Chỗ:** AD-9 Rule (dòng 195): "kiểm vị trí (trong bán kính Bãi xe, ngoài Vùng cấm đỗ)", không nói nguồn. AD-11 chỉ cấm *app tự tính quãng đường* từ GPS điện thoại. PRD FR-47 (dòng 209) viết "GPS phải nằm trong bán kính Bãi xe", và người dựng màn chụp ảnh trả xe trên điện thoại rất dễ hiểu đó là GPS của điện thoại.
- **Vì sao lệch:** người dựng `trips` có thể dùng `vehicle.last_location`, còn người dựng màn chụp ảnh gửi tọa độ điện thoại. Khi demo, Xe là Trình giả lập đang ở Cơ sở N, còn điện thoại nằm trong phòng bảo vệ. Nếu dùng GPS điện thoại thì FR-13, FR-30 (vùng cấm đỗ) và SM-2 không demo được. Nếu tin tọa độ client gửi lên thì người thuê giả GPS được.
- **Sửa:** thêm vào AD-9: "Vị trí dùng để kết thúc Chuyến là `vehicle.last_location` từ bản tin của Xe (D4), không nhận tọa độ từ client. Nếu bản tin cuối cũ hơn X giây thì gửi lệnh yêu cầu bản tin mới hoặc báo `LOCATION_STALE`". Ghi tương tự cho kiểm Lệch tuyến và Vùng hoạt động. GPS điện thoại chỉ dùng để hiện chấm "bạn ở đây".

### R-02 · High · AD-15 tăng `token_version` khi Khóa tài khoản, trái với FR-10/FR-31/UX và làm kẹt Chuyến đang chạy

- **Chỗ:** AD-15 Rule (dòng 247): "đổi mật khẩu, đặt lại mật khẩu, **Khóa tài khoản**, vô hiệu hóa nhân viên đều tăng `token_version`".
- **Mâu thuẫn:** PRD FR-10 (dòng 188) coi "Người thuê bị Khóa tài khoản" là một lý do từ chối mở khóa, mỗi lý do có thông báo riêng. UX State Patterns (dòng 131) liệt kê "tài khoản bị khóa" trong hộp thoại từ chối mở khóa. Cả hai ngầm hiểu người bị khóa vẫn đăng nhập được, chỉ là không thuê được. Theo AD-15 thì người thuê bị đá ra ngoài, nên không bao giờ thấy hộp thoại đó, và kiểm chứng "mỗi tình huống có thông báo riêng" của FR-10 trượt.
- **Hậu quả tiền:** nếu Quản trị viên khóa một Người thuê đang có Chuyến thì người đó mất phiên, không bấm kết thúc được. Theo AD-9, Chuyến vẫn mở và Cước vẫn chạy.
- **Sửa:** Khóa tài khoản (`account_locked`) **không** tăng `token_version`. Nó chỉ chặn tạo Đặt giữ và mở khóa (mã `ACCOUNT_LOCKED` trong `details.reasons`), vẫn cho kết thúc Chuyến, xem Ví, nạp tiền, gửi khiếu nại. Chỉ đổi mật khẩu, đặt lại mật khẩu và vô hiệu hóa nhân viên mới tăng `token_version`. Nên thêm FR-31 vào Binds của AD-15.

### R-03 · High · Hợp đồng thiết bị: "chạy/đỗ" chưa định nghĩa, sự kiện chờ tới bản tin kế tiếp (AD-6, hợp đồng bản tin)

- **Chỗ:** dòng 640, "Chu kỳ: 10 giây khi chạy, 5 phút khi đỗ". AD-6 (dòng 153): "Sự kiện lái … đi kèm trong bản tin `telemetry` kế tiếp".
- **Vì sao lệch:** "chạy" có thể hiểu là "đang mở khóa / có Chuyến" hoặc "đang di chuyển". Nếu người dựng Trình giả lập gắn chu kỳ với trạng thái khóa, thì một Xe đã khóa mà bị dắt đi (đúng tình huống PRD §3 "Khóa xe" nêu làm lý do cho FR-27) chỉ gửi 5 phút/lần. Khi đó Cảnh báo "di chuyển khi không có Chuyến" tới muộn tới 5 phút, trong khi UX K3 đòi nhận việc trong 5 phút và NFR-07 đòi trễ ≤ 10 giây. Tương tự, FR-44 đòi Cảnh báo đổ xe "≤ 1 phút, kể cả khi đang đỗ" (PRD dòng 288), nhưng với Xe đỗ thì góc nghiêng chỉ lên server sau tối đa 5 phút.
- Ngưỡng "di chuyển" (bao nhiêu mét so với vị trí đỗ để không báo nhầm vì GPS trôi) cũng chưa có chỗ, nên Trình giả lập và luật cảnh báo sẽ tự chọn mỗi bên một số.
- **Sửa:** ghi vào hợp đồng thiết bị:
  - "chạy" = cảm biến thấy chuyển động hoặc tốc độ > 0, không phụ thuộc trạng thái khóa;
  - thiết bị gửi bản tin **ngay** khi có Sự kiện lái, khi đổi trạng thái khóa, khi bắt đầu chuyển động, khi góc nghiêng vượt ngưỡng đổ;
  - ngưỡng khoảng cách của "di chuyển khi không có Chuyến" nằm trong `.env`, có tên khóa cụ thể.

### R-04 · High · Lệnh xe quá hạn vẫn có thể được thực thi trên xe; chưa có QoS (AD-6, AD-8)

- **Chỗ:** AD-8 (dòng 169) xử lý xác nhận tới muộn ở server ("chỉ ghi `late_ack_at`"). Payload `cmd` (dòng 640) có `issued_at` nhưng không có luật nào bắt thiết bị bỏ lệnh cũ. QoS, clean session và retained của ba chủ đề cũng chưa được ghi.
- **Kịch bản hỏng:** Xe mất 4G 40 giây. Server đóng lệnh mở thành thất bại, nên không tạo Chuyến. Broker giữ lệnh (QoS 1 với persistent session), xe nối lại thì nhận lệnh và **mở khóa thật**. Kết quả là một Xe mở mà không có Chuyến, không ai trả tiền, rồi sinh Cảnh báo trộm giả. Người dựng Trình giả lập và người dựng `fleet` sẽ chọn QoS khác nhau.
- **Sửa:** `cmd` mang `deadline_at`; thiết bị bỏ lệnh đã quá hạn và trả `ack {ok:false, reason:"expired"}`. Chốt QoS: `cmd` và `ack` QoS 1 với `clean_session = true` hoặc message expiry; `telemetry` QoS 0 hoặc 1; không dùng retained cho `cmd`. Bổ sung luật bù: nếu nhận `late_ack` của lệnh mở thì server tự gửi lệnh khóa `purpose = bù`.

### R-05 · High · Trình giả lập lấy khóa bí mật của 50 Xe từ đâu; Xe thêm lúc chạy thì sao (AD-6, AD-30, FR-28)

- **Chỗ:** AD-6: mật khẩu MQTT "chỉ lưu dạng băm". AD-30: "mỗi Xe ảo là một client MQTT với Mã thiết bị thật trong CSDL", và Trình giả lập "không import mã backend". Không chỗ nào nói Trình giả lập biết khóa bí mật bằng cách nào. Tài khoản MQTT của bộ điều khiển kịch bản (`sim/control/#`) cũng chưa có.
- **Vì sao lệch:** người làm seed và người làm Trình giả lập phải tự chế cách truyền khóa: in ra tệp, ghi vào volume, hay sinh tất định. UJ-5 có bước Thảo thêm 5 xe đạp lúc đang demo, và Trình giả lập không có cách nào biết có Xe mới cùng khóa của chúng. Thêm nữa, bộ nhận MQTT của backend khởi động trong `lifespan`, tức là trước khi uvicorn nhận request. Nếu EMQX xác thực *chính backend* bằng HTTP authn gọi về `/internal/mqtt/auth` thì lần nối đầu sẽ thất bại.
- **Sửa:** chốt một cơ chế, ví dụ:
  - khóa của Xe ảo = HMAC(`SIM_MASTER_KEY`, device_code), chỉ dùng khi `APP_PROFILE ≠ prod`;
  - hoặc lệnh `sim/control/add_vehicle {device_code, secret}` do backend phát ngay sau FR-28.

  Tài khoản dịch vụ của backend và của bộ điều khiển Trình giả lập xác thực bằng authn tích hợp của EMQX (tệp hoặc built-in DB), không qua HTTP callout. Ghi khóa bí mật chỉ hiện một lần cho Quản trị viên khi thêm Xe.

### R-06 · High · Luật "ba vùng đường dẫn" mâu thuẫn với chính bảng API (AD-16)

- **Chỗ:** AD-16 (dòng 255): `/api/v1/me/*` "chỉ Người thuê", và đường dẫn "chia ba vùng". Bảng API lại có:
  - `POST /me/password` "mọi vai trò có tài khoản" (dòng 596);
  - `GET /me/permissions` dùng cho web quản trị ẩn menu (dòng 618);
  - các tiền tố ngoài ba vùng: `/auth/*`, `/payments/vnpay/*`, `/internal/mqtt/*`, `/media/*`, `/stream`, `/health`.
- **Vì sao lệch:** người dựng `core.permissions` làm dependency theo vùng (`/me/*` → `require_role(renter)`) thì Nhân viên không đổi được mật khẩu (FR-05 kiểm chứng "mọi vai trò"), web quản trị không lấy được ma trận quyền. Người khác lại nới lỏng `/me/*`.
- **Sửa:** viết lại luật vùng thành danh sách đủ:
  - `public`;
  - `auth`;
  - `me` (mọi tài khoản đã đăng nhập, luôn lọc theo `current_user`; endpoint nghiệp vụ Người thuê thêm `require(Perm.RENT)`);
  - `staff`;
  - `payments` (chỉ VNPay, kiểm chữ ký);
  - `internal` (xem R-07);
  - `media` / `stream` / `health`.

  Mỗi router mặc định chặn, endpoint nào cũng phải khai quyền.

### R-07 · High · `/api/v1/internal/mqtt/*` lộ ra Internet qua Caddy và tunnel (AD-6, AD-29)

- **Chỗ:** AD-6: auth/acl "chỉ mở trong mạng Docker". Mục API (dòng 592): "mọi đường dẫn có tiền tố `/api/v1`". AD-29: Caddy "proxy `/api` tới `api`", profile tunnel trỏ vào `web`.
- **Vấn đề:** Rule không thực thi được. Caddy chuyển mọi `/api/*`, nên endpoint xác thực thiết bị nghe được từ URL công khai. Đó là chỗ để dò khóa bí mật của Xe, trái NFR-14.
- **Sửa:** chọn một trong hai cách:
  - (a) Caddyfile chặn `/api/v1/internal/*` và trả 404, có kiểm thử chứng minh;
  - (b) chạy endpoint nội bộ trên cổng riêng chỉ bind trong mạng Docker.

  Ghi luật vào AD-29, kèm một kiểm tra trong AD-32 (gọi qua tunnel thì nhận 404).

### R-08 · High · Ảnh đội mũ không có chỗ lưu trước khi có Chuyến; server không buộc phải có ảnh đạt (AD-9, AD-21, AD-24, mô hình dữ liệu)

- **Chỗ:** ER (dòng 549): `trip ||--o{ trip_photo : "đội mũ, trả xe"`, nghĩa là Ảnh đội mũ là `trip_photo` thuộc một Chuyến. AD-9 lại chỉ tạo Chuyến khi Xe xác nhận mở. API (dòng 600): `POST /me/helmet-checks` rồi mới `POST /me/unlocks`, nhưng không có gì nối hai lời gọi.
- **Hậu quả:**
  - (a) Ảnh được chụp khi chưa có `trip_id`. Lần mở khóa thất bại thì ảnh không thuộc Chuyến nào, nên kiểm quyền ảnh "chủ Chuyến" (AD-24) và hạn lưu NFR-24 không áp được.
  - (b) client gọi thẳng `/me/unlocks` là bỏ qua được FR-48, tức ngoại lệ "AI tự quyết" duy nhất của NFR-20 không được thực thi ở server.
  - (c) FR-10 chỉ được kiểm ở `/me/unlocks`, tức **sau** khi đã chụp ảnh và tốn một lượt AI. UC11 (dòng 42) kiểm điều kiện trước rồi mới gọi UC12.
- **Sửa:**
  - Thêm bảng `helmet_check` (renter_id, vehicle_id, media_key, ai_verdict, created_at, used_by_trip_id) do `trips` sở hữu.
  - `POST /me/unlocks` với Xe đạp điện bắt buộc có `helmet_check_id` đạt, cùng người, cùng Xe, tạo trong vòng N phút; thiếu thì trả `HELMET_REQUIRED`.
  - `helmet-checks` chạy kiểm FR-10 trước rồi mới gọi AI, hoặc có `POST /me/unlock-checks` riêng.
  - Ảnh đội mũ gắn vào Chuyến khi Chuyến được tạo; hạn lưu tính từ `created_at`.

### R-09 · High · `PATCH /staff/tariffs` phá lời hứa của AD-13

- **Chỗ:** AD-13 (dòng 229): "chép `tariff_id` lên Chuyến; đổi Bảng giá sau đó không ảnh hưởng Chuyến đang chạy". Bảng API (dòng 613): `POST/PATCH/DELETE … /tariffs`.
- **Vấn đề:** nếu dòng Bảng giá sửa tại chỗ được thì Chuyến đang chạy (đang trỏ `tariff_id`) đổi giá theo. Dòng cách tính ở chi tiết Chuyến và tóm tắt khiếu nại (FR-50) tính lại từ `tariff_id` cũng sai so với Cước đã trừ. Rule không ngăn được đúng divergence mà Prevents đặt ra.
- **Sửa:**
  - Dòng `tariff` bất biến khi `effective_from ≤ now`; chỉ sửa hoặc xóa được dòng chưa tới hiệu lực.
  - Đổi giá = tạo dòng mới. Có ràng buộc duy nhất (renter_kind, vehicle_type, effective_from).
  - Hoặc chép luôn ba đơn giá lên `trip` lúc mở khóa.

  Cũng nên chốt việc xóa danh mục, xem R-15.

### R-10 · High · Các bộ mã dùng chung chưa có trong từ điển; Deferred đang hoãn đúng chỗ đó (Consistency Conventions, Deferred)

- **Chỗ:** từ điển (dòng 397) có mã cho trạng thái xe, Sự kiện lái, Cờ vi phạm. Các bộ sau thì **chưa có**:
  - 6 loại thông báo FR-20 (D9 chỉ ghi "kind (6 loại FR-20)");
  - 6 loại lỗi FR-42 và mức độ;
  - 6 loại khiếu nại FR-50 cùng giá trị "chưa phân loại";
  - loại Cảnh báo (4 ngưỡng + 3 kiểu bất thường của FR-44), vốn nằm trong `dedupe_key = <xe>:<loại>`;
  - trạng thái Báo hỏng, khiếu nại, đơn nạp;
  - danh mục `error.code`: AD-26 mới cho ví dụ `BALANCE_LOW`, `HAS_DEBT`, chưa có danh sách hay nơi khai báo;
  - mã yếu tố đóng góp trong `failure_risk.top_factors`.

  Deferred (dòng 733, 735) hoãn "cách tính 1–3 yếu tố" và "schema đầu ra của từng hàm AI" về story của từng FR.
- **Vì sao lệch:** cùng một mã đi qua adapter AI, `FakeLlm`, cột CSDL, bộ lọc trên web quản trị, `copy/errors.ts` và bộ 30 mẫu đánh giá. Hoãn về từng story là hai người sẽ đặt hai bộ tên. Tiêu chí (3) không đạt ở hai mục Deferred này.
- **Sửa:** thêm vào Conventions một bảng enum đóng cho từng bộ mã ở trên. Danh mục mã lỗi khai báo trong `backend/app/core/errors.py` (enum, xuất ra OpenAPI) và là nguồn của `errors.ts`. Ở Deferred chỉ để lại phần prompt và thuật toán, ghi rõ "schema và bộ mã đã cố định ở Conventions".

### R-11 · High · Không có URL gốc công khai cố định; chưa chọn nhà cung cấp tunnel và SMTP (AD-29, Stack)

- **Chỗ:** AD-29 nói có "container tunnel" nhưng không nói của nhà cung cấp nào. Stack (dòng 415–470) không có cloudflared hay ngrok, dù `.memlog.md` đã tra cloudflared 2026.11.2. Không có biến `PUBLIC_BASE_URL`.
- **Vì sao quan trọng:** ba thứ cần một host ổn định:
  - mã QR in dán lên Xe: FR-28 sinh QR mở `/app/x/<mã>` và phải là URL tuyệt đối;
  - link trong email đặt lại mật khẩu và đặt mật khẩu lần đầu (FR-04, FR-32);
  - IPN URL đăng ký với VNPay và `vnp_ReturnUrl` (FR-16).

  Tunnel kiểu "quick" đổi URL mỗi lần chạy, nên QR đã in, email đã gửi và cấu hình VNPay hỏng sau mỗi lần khởi động. Nhà cung cấp SMTP (FR-02 "thư OTP tới hộp thư UEH thật", rủi ro spam ở PRD §7) cũng chưa được chọn hay đưa lên cổng 2.
- **Sửa:** thêm vào AD-29:
  - tunnel có tên miền cố định (cloudflared named tunnel hoặc tương đương), ghi phiên bản vào Stack;
  - một biến `PUBLIC_BASE_URL` duy nhất dùng cho QR, email và VNPay;
  - QR mã hóa đường dẫn *tương đối với host cố định*, hoặc chỉ mã hóa mã xe để in lại được khi đổi host.

  Đưa nhà cung cấp SMTP thành câu hỏi mở hoặc quyết định.

### R-12 · High · Tệp companion cổng 2 không tồn tại; AD-28 dẫn tới tiêu chí không có

- **Chỗ:** front matter (dòng 23) `companions: ../../gate2-architecture-questions.md`, tức `planning-artifacts/gate2-architecture-questions.md`. Tệp này không có trong repo (đã tìm `**/gate2*`, không thấy). Bảy AD có nhãn `[CỔNG 2]`, Câu hỏi mở 1 (dòng 745) và AD-28 ("sau khi bản thử … đạt tiêu chí ở câu Q5 cổng 2", dòng 355) đều trỏ vào đó.
- **Vì sao quan trọng:** Rule của AD-28 về WebGPU không thực thi được vì tiêu chí không được ghi ở đâu. Người làm đồ án cũng không có chỗ để chốt Q1–Q6.
- **Sửa:** tạo tệp cổng 2 trước khi duyệt spine, hoặc chép tiêu chí Q5 (FPS, thời gian tải, trình duyệt nào) thẳng vào AD-28.

### R-13 · Medium · FR-20, FR-26, FR-12: sáu loại thông báo chưa có luật gộp và nơi phát

- **Chỗ:** AD-2 chỉ ghi "thông báo do mọi mô-đun phát nhưng chỉ ghi qua `support.notify()`". D6 (dòng 575) không có cột đánh dấu đã nhắc 80% hay đã yêu cầu trả xe.
- **Vì sao lệch:** kiểm chứng FR-20 là "mỗi tình huống sinh **đúng một** thông báo". Nhưng có những chỗ dễ thành hai:
  - Nhắc 80% (FR-12) được kiểm trên mỗi bản tin 10 giây. Không có cờ "đã nhắc" thì mỗi 10 giây sinh một thông báo.
  - Yêu cầu trả xe (FR-26) có thể sinh hai lần: một lần khi AI xếp nặng (UC32), một lần khi nhân viên xác nhận nặng (UC33). Màn chuyến cũng phải hiện lại hộp thoại chen ngang sau khi tải lại app, nên cần trạng thái trên Chuyến chứ không chỉ một sự kiện SSE.
  - "Số dư dưới Số dư tối thiểu" phát sau mọi giao dịch trừ, hay chỉ sau trừ cước?
- **Sửa:** thêm một bảng nhỏ trong Structural Seed cho sáu loại, mỗi loại ghi: mã, mô-đun phát, điều kiện, khóa gộp. Ví dụ `fare_80pct:<trip>`, `return_request:<trip>`, `trip_ended:<trip>`, `complaint_result:<complaint>`, `damage_done:<report>`, `low_balance:<wallet_txn>`. `notification` có `dedupe_key` duy nhất. Thêm `trip.return_requested_at` và `trip.fare_warned_at`. `GET /me/trips/current` trả `return_requested`.

### R-14 · Medium · Luồng tiền dựa vào sự kiện trong bộ nhớ nhưng chưa có khóa idempotent cho việc tạo Chuyến (AD-3, AD-9)

- **Chỗ:** AD-3 (dòng 127) phát sự kiện sau commit, trong bộ nhớ. AD-9: `trips` tạo Chuyến khi nhận `fleet.command_succeeded`.
- **Vấn đề:**
  - (a) `ack` MQTT QoS 1 có thể tới hai lần. Rule không nói chỉ phát sự kiện khi `UPDATE … WHERE status='chờ'` thật sự đổi một dòng.
  - (b) D6 không có `unlock_command_id` duy nhất, nên hai lần xử lý tạo hai Chuyến.
  - (c) tiến trình chết sau commit lệnh nhưng trước handler thì Xe đã mở mà không có Chuyến (và ngược lại với lệnh khóa: Chuyến không đóng, không trừ tiền). Tác vụ AI chạy nền (FR-42, FR-50, "nền, sau khi lưu") cũng chưa nói chạy bằng gì (`create_task`, bus, hay job) và mất khi khởi động lại.
- **Sửa:**
  - Thêm `trip.unlock_command_id UNIQUE` và `trip.lock_command_id`.
  - Sự kiện lệnh chỉ phát khi đổi trạng thái thật.
  - Thêm job đối soát `commands.reconcile`: lệnh mở thành công mà không có Chuyến → tạo Chuyến; lệnh đóng chuyến thành công mà Chuyến còn mở → đóng và trừ tiền.
  - Bản ghi có kết quả AI được tạo với trạng thái `ai_status = pending`; job quét `pending` quá 10 giây thì đặt "chưa phân loại".

### R-15 · Medium · Xóa danh mục (Xe, Bãi xe, Bảng giá) chưa có ngữ nghĩa

- **Chỗ:** API (dòng 613) có `DELETE /staff/vehicles`, `…/stations`, `…/tariffs`. UC36 và UC37 chỉ chặn xóa khi đang có Chuyến hoặc còn xe đỗ.
- **Vì sao lệch:** Xe có Chuyến cũ, bản tin, Giao dịch và `failure_risk`. Xóa cứng với `ON DELETE CASCADE` sẽ xóa luôn doanh thu của FR-36 và FR-37. Một người làm xóa mềm, người kia xóa cứng thì báo cáo lệch nhau.
- **Sửa:** chốt xóa mềm (`retired_at`) cho `vehicle`, `station`, `zone`, `tariff`; mọi khóa ngoại tới các bảng này là `RESTRICT`. Danh sách và bản đồ lọc `retired_at IS NULL`. Mã thiết bị của Xe đã xóa bị từ chối ở authn.

### R-16 · Medium · Điểm đến chọn giữa Chuyến, khóa từ xa Xe đang có Chuyến: chưa có luật (AD-9, AD-11, AD-13, FR-24, UC09)

- **Chỗ:** AD-13 dùng "độ dài Tuyến gợi ý" khi đúng tuyến. UC09 (dòng 38) cho chọn điểm đến *trong lúc* đang có Chuyến, và Tuyến gợi ý khi đó tính từ vị trí hiện tại, nên chỉ phủ một phần chuyến đi. AD-11 nói `off_route` "không đặt lại", nhưng chưa nói chuyện gì xảy ra khi đổi điểm đến. `POST /me/unlocks` (dòng 600) chưa nhận điểm đến chọn trước, nên ai gọi tìm đường lúc tạo Chuyến (UC11: "gắn tuyến gợi ý nếu đã chọn điểm đến trước") cũng chưa rõ.
- FR-24 cho khóa từ xa một Xe đang có Chuyến. AD-9 chỉ xử lý lệnh có `purpose = đóng chuyến`, nên sau khi khóa từ xa, Chuyến vẫn mở và Cước vẫn tính trên một Xe đã bị ngắt động cơ.
- **Sửa:**
  - `POST /me/unlocks` nhận `destination_station_id`; `trips` gọi tìm đường từ vị trí Xe khi nhận xác nhận.
  - Chọn điểm đến giữa chuyến thì km tính cước = `actual_m` tới lúc chọn + độ dài tuyến, hoặc đơn giản là luôn tính km thực tế. Chọn một và ghi ra.
  - Đổi điểm đến lần hai thì tính lại Tuyến gợi ý và giữ `off_route = true` nếu đã lệch.
  - Lệnh khóa `từ xa` trên Xe có Chuyến: không đóng Chuyến, chỉ gửi thông báo cho Người thuê. Hoặc chặn hẳn với mã `VEHICLE_IN_TRIP` mà PRD vẫn cho phép. Đưa lên câu hỏi mở nếu chưa chọn được.

### R-17 · Medium · Sự kiện lái tới sau lệnh khóa thì không vào Điểm lái (AD-6, AD-9, FR-52)

- **Chỗ:** AD-6: sự kiện đi kèm bản tin kế tiếp, cách tối đa 10 giây. AD-9: tính Điểm lái ngay khi Xe xác nhận khóa.
- **Kịch bản:** phanh gấp lúc vào bãi, người thuê bấm kết thúc ngay. `ack` khóa tới trước bản tin mang sự kiện, nên Điểm lái chốt 100 thay vì 92 (kiểm chứng FR-52 và UJ-2). Sự kiện tới muộn sẽ gắn vào đâu?
- **Sửa:** hợp đồng bắt thiết bị gửi hết hàng đợi sự kiện trước, hoặc kèm luôn trong `ack` của lệnh khóa. Server gán sự kiện vào Chuyến theo `ts` trong [`started_at`, `ended_at`]. Sự kiện tới sau khi đã chốt điểm thì bị bỏ, hoặc tính lại điểm trong một khoảng ân hạn ngắn. Chọn một.

### R-18 · Medium · Điều kiện mở khóa phải đọc sự kiện gốc, không đọc `vehicle.status` (AD-7, FR-10)

- **Chỗ:** AD-7: thứ tự ưu tiên "đã đặt giữ > pin yếu". Định nghĩa "cho thuê được" = `status = sẵn sàng`. UC11 lại cho mở Xe "đã đặt giữ bởi chính người này".
- **Vì sao lệch:** Xe đang giữ mà pin tụt dưới 20% vẫn hiện "đã đặt giữ". Người làm `/me/unlocks` kiểm theo `status IN (available, reserved_by_me)` sẽ cho mở một Xe pin yếu, trái FR-10. Ngược lại, Xe có Chuyến mà bị chuyển bảo trì giữa chuyến (FR-42 nặng) sẽ hiện "bảo trì", nên phút có Chuyến bị loại khỏi mẫu số của tỉ lệ sử dụng (FR-36) và tỉ lệ có thể vượt 100%.
- **Sửa:** thêm một hàm duy nhất `fleet.rentability(vehicle_id, renter_id) -> list[Reason]`, đọc pin, Báo hỏng nặng, bảo trì, mất kết nối, Đặt giữ. Hàm này dùng chung cho bản đồ, Đặt giữ và mở khóa. Ghi cách tính FR-36 dựa trên `vehicle_status_history` cùng Chuyến, không dựa trên nhãn trạng thái.

### R-19 · Medium · KPI và hạn xử lý của màn giám sát chưa có chủ (EXPERIENCE "Dashboard và KPI", AD-18)

- **Chỗ:** UX có 12 KPI (K1–K12) và bảng hạn K3. Spine chỉ có `GET /staff/reports/*`, `/staff/fleet`, `/staff/work-queue` (dòng 608–614). AD-18 đặt "ngưỡng KPI giả định" trong `.env`, nhưng frontend không đọc được `.env`.
- **Vì sao lệch:** dải số trên màn giám sát và tab Vận hành do hai người làm. K1, K2, K9 có thể bị tính một lần ở frontend từ ảnh chụp đội xe và một lần ở `reports`. Màu ngưỡng cũng có thể bị gõ cứng ở hai nơi.
- K2 ("bãi hết xe bao nhiêu phút") và K6 ("xe nằm không") cần lịch sử trạng thái kèm Bãi xe, mà `vehicle_status_history` chưa ghi `station_id`. Excel FR-37 và dashboard FR-36 cũng chưa có chung định nghĩa "Chuyến trong khoảng" (theo `started_at` hay `ended_at`, giờ Việt Nam, có tính `is_seed` không).
- **Sửa:**
  - Mọi KPI tính ở `reports`, trả kèm `threshold` và `level`.
  - Có `GET /staff/kpi/monitor` cho dải số và khối "Trước cao điểm".
  - Hạn K3 nằm trong cấu hình `.env`, được trả về trong `work-queue`.
  - `vehicle_status_history` ghi thêm `station_id`.
  - Một định nghĩa "Chuyến thuộc kỳ" dùng chung cho FR-36, FR-37, FR-51.
  - Nói rõ `is_seed` để làm gì. Nếu báo cáo vẫn tính dữ liệu seed (NFR-08 cần 1.000 Chuyến mẫu) thì ghi "không lọc `is_seed` ở báo cáo".

### R-20 · Medium · Giả định làm tròn của AD-13 trái với số trong UX

- **Chỗ:** AD-13 `[ASSUMPTION]` làm tròn tổng lên bội 100đ. EXPERIENCE Flow 3 (dòng 308, 314) ghi Cước 20.550đ = 1.000đ + 13.000đ + 6.550đ, và 18.950đ theo tuyến. Cả hai số đều không phải bội 100.
- **Sửa:** bỏ làm tròn tổng, giữ phút làm tròn lên và km tính theo mét (khớp 6.550đ cho 13,1 km). Hoặc sửa số ở UX và màn mẫu. Phải chốt cùng lúc với câu hỏi mở 3, vì kiểm chứng FR-13 và FR-14 so với số tính tay.

### R-21 · Medium · Nội dung mã QR: `qr_token` hay mã xe (FR-09, FR-28, AD-25)

- **Chỗ:** D2 (dòng 571) có cột `qr_token`. AD-25 lại ghi "QR trên xe mở `/app/x/<mã xe>`". `GET /public/vehicles/<mã>`.
- **Vì sao lệch:** người làm FR-28 (sinh QR) dùng token, người làm màn quét dùng mã xe.
- **Sửa:** chốt QR = `${PUBLIC_BASE_URL}/app/x/<code>`. Bỏ `qr_token`, hoặc nói rõ token để làm gì. Màn quét trong app nhận được cả URL lẫn mã xe gõ tay.

### R-22 · Medium · Khởi tạo lần đầu trên máy mới (NFR-16, FR-45, AD-22, AD-29)

- **Chỗ:** AD-29: "seed nếu CSDL trống" nhưng không nói seed những gì. AD-22: FR-45 "chấm từ mô hình đã nạp sẵn". `ml.range.train` chạy hằng ngày.
- **Vấn đề:** lần đầu `docker compose up` thì chưa có `model_run` nào.
  - `/public/map` và route-estimate (nhắc pin FR-45) phải xử lý trường hợp không có mô hình, nhưng spine không nói cách lùi (ẩn quãng đường, hay dùng công thức tuyến tính theo % pin).
  - Thứ tự `create-admin` → `seed-catalog` → `seed-history` → huấn luyện lần đầu chưa được ghi. PRD nói Quản trị viên "tạo sẵn khi cài đặt", nhưng tài khoản đó lấy email và mật khẩu từ đâu?
  - Tệp PMTiles và GLB (AD-27, AD-28) commit vào repo hay sinh trong Dockerfile của `web`? "Chạy trên máy mới" (NFR-16) phụ thuộc vào câu trả lời.
- **Sửa:**
  - Thêm mục "Khởi tạo" vào Structural Seed: lệnh `bootstrap` chạy các bước trên, có thể chạy lại.
  - `ADMIN_EMAIL` và `ADMIN_PASSWORD` trong `.env`.
  - Không có mô hình thì FR-45 trả `range_m = null` và frontend ẩn dòng quãng đường.
  - Ghi nguồn của PMTiles (script cắt vùng, hay tệp tải về có checksum) và việc `tools/models` chạy trong bước build.

### R-23 · Medium · `APP_PROFILE=demo` "rút ngắn các mốc thời gian" có chạm vào giá trị FR-55 không? (AD-18)

- **Vấn đề:** nếu hồ sơ demo ghi đè hạn Đặt giữ hay mốc mất kết nối thì màn Cấu hình hiện số khác với số đang chạy, và kiểm chứng FR-55 ("đổi từ 10 xuống 2 phút") mất ý nghĩa.
- **Sửa:** ghi rõ hồ sơ demo chỉ đổi giá trị ở `.env` (hạn lưu ảnh, chu kỳ ML, sao lưu, hạn K3). Giá trị FR-55 khi demo được đặt bằng seed cấu hình qua `catalog.settings` và có ghi nhật ký.

### R-24 · Medium · Giới hạn `page_size ≤ 50` va với ảnh chụp đội xe (Conventions, NFR-11)

- **Chỗ:** dòng 402: danh sách luôn `{items, page, page_size, total}`, tối đa 50. SM-3 có 50 Xe, và UJ-5 thêm 5 xe đạp nên đội xe thành 55.
- **Vì sao lệch:** người làm `/staff/fleet`, `/public/map` theo đúng quy ước sẽ cắt ở 50, và 5 Xe mới không hiện trên bản đồ và cảnh 3D.
- **Sửa:** ghi ngoại lệ: các endpoint ảnh chụp bản đồ (`/public/map`, `/staff/fleet`) trả đủ, không phân trang. NFR-11 chỉ áp cho danh sách dạng bảng.

### R-25 · Medium · Bản đồ người thuê và bản đồ của Khách cập nhật bằng gì (AD-19)

- **Chỗ:** AD-19 mở SSE "mỗi phiên đăng nhập". Người thuê "chỉ nhận sự kiện của Chuyến, lệnh, thông báo của mình".
- **Vì sao lệch:** Khách không có phiên, và Người thuê không nhận vị trí của đội xe. Vậy FR-07 ("Xe hiện đúng vị trí Trình giả lập gửi") và FR-08 ("Xe đã giữ biến mất với người khác") cập nhật bằng gì? Chưa có chỗ nào nói, nên mỗi người làm một kiểu (hỏi lại, SSE công khai, không cập nhật).
- **Sửa:** ghi rõ bản đồ người thuê và Khách hỏi lại `/public/map` mỗi N giây, có ETag. Hoặc mở một luồng SSE công khai, chỉ mang Xe cho thuê được.

### R-26 · Low–Medium · Hoàn tiền khi đang có Nợ cước (AD-12, UC24)

- AD-12 chỉ nói "Nạp tiền trả `debt` trước". UC24 (dòng 58) lại cho hoàn thủ công "đi thẳng" vào số dư. Hoàn khiếu nại (FR-34) thì chưa nói. Cần một dòng: hoàn tiền (khiếu nại và thủ công) cộng vào số dư hay trả nợ trước. Nên thêm luật số tiền hoàn ≤ Cước − tổng đã hoàn.

### R-27 · Low–Medium · Phạm vi PWA `/app/` và các màn đăng nhập ở `/` (AD-25)

- PWA cài lên màn hình chính có `scope: /app/`, nhưng màn đăng nhập nằm ở cây `/`. Khi JWT 8 giờ hết hạn, app chuyển tới màn đăng nhập ngoài phạm vi. Trên iOS, PWA chạy riêng có kho cookie tách khỏi Safari, nên có thể vướng vòng đăng nhập. Đề xuất: đặt `scope: /`, chỉ `start_url: /app`. Hoặc cho các màn tài khoản thêm một bản trong `/app/auth/*`. Cần thử trên Safari iOS.

### R-28 · Low · Các ghi chú khác

- **Mô-đun và DFD:** spine ghi "ánh xạ một-một với 9 tiến trình DFD mức 1" (dòng 34) nhưng thực tế có 11 mô-đun.
  - `fleet` giữ UC36 (DFD 7.1), trong khi DFD vẽ tiến trình 7 ghi D2.
  - `ml` trải trên tiến trình 6 và 8.
  - `discovery` ghi "(chỉ đọc)" nhưng sở hữu `route_cache` (dòng 588).
  - Cây thư mục (dòng 489) không có `modules/ml`, nên endpoint `/staff/failure-risk`, `/staff/forecasts`, `/staff/behavior-clusters` thuộc router nào cũng chưa rõ.

  Nên ghi bảng lệch so với DFD để lúc bảo vệ truy vết được.
- **UC45:** sơ đồ hoạt động có bước "kiểm tra câu hỏi có hỏi dữ liệu người khác → từ chối, không gọi AI". AD-20 chỉ giới hạn dữ liệu đưa vào. Hoặc thêm bước kiểm tra trước, hoặc sửa UC45 cho khớp.
- **Addendum:** đầu ra sai định dạng thì để loại "khác". Spine và UC22 dùng "chưa phân loại". Nên sửa addendum cho khớp (theo quy tắc "lệch thì sửa tài liệu").
- **Store vị trí:** AD-19 nói vị trí ghi vào cache TanStack Query và "bản đồ và cảnh 3D đọc chung một store". Conventions thì nói "store Zustand duy nhất cho mỗi cảnh". Cần nói store nào là nguồn vị trí; 3D nội suy ở 60 FPS không nên đọc qua React Query.
- **Đăng xuất:** `POST /auth/logout` chỉ xóa cookie hay tăng `token_version`? Có cấm frontend lưu JWT từ body vào `localStorage` không? Nên ghi "frontend chỉ dùng cookie; token trong body chỉ để dùng với Swagger và Postman".
- **NFR-05:** chưa có chỗ lưu việc đồng ý điều khoản (`terms_accepted_at`, phiên bản) trong D1.
- **AD-24:** job xóa ảnh xóa tệp nhưng giữ dòng `trip_photo`. Chi tiết Chuyến (FR-53) cần hiện "ảnh đã hết hạn lưu" thay vì ảnh hỏng. Thu nhỏ ảnh (Pillow) là việc nặng CPU, nên đưa vào danh sách `run_in_threadpool` của AD-1.
- **Sao lưu:** container `backup` chỉ dump CSDL. Volume `media` và `models` không được sao lưu. Đúng phạm vi NFR-15, nhưng nên ghi ra để không ai tưởng khôi phục được cả ảnh.
- **Xe thật:** sơ đồ vẽ "MQTT qua 4G" tới EMQX trên laptop, nhưng tunnel chỉ trỏ vào `web` và không có MQTT/TLS 8883. Nên thêm vào Deferred: "đường MQTT công khai có TLS cho xe thật".
- **AD-17:** xác nhận hoặc bỏ Cờ vi phạm (ghi vào hồ sơ Người thuê) không nằm trong danh sách ghi nhật ký. PRD không bắt buộc, nhưng FR-38 có nhắc "nhật ký của Nhân viên vận hành", nên cân nhắc thêm.
- **FR-51:** mỗi tuần chạy lại tạo nhóm mới nên tên Quản trị viên đã đổi mất. Chấp nhận được, nhưng nên ghi ra.

---

## Đi qua từng FR/NFR (tiêu chí 4)

Cột "AD" là AD có FR/NFR đó trong Binds, hoặc chi phối trực tiếp. "—" là không AD nào nêu tên. Cột "Ghi chú" chỉ ghi khi có lỗ hổng.

| Mã | Ở đâu | AD | Ghi chú |
| --- | --- | --- | --- |
| FR-01 | accounts | 15 | |
| FR-02 | accounts, email | 15, 31 | Chưa chọn nhà cung cấp SMTP (R-11) |
| FR-03 | accounts | 15 (dải FR-01–05) | Ngữ nghĩa đăng xuất (R-28) |
| FR-04 | accounts, email | 15, 31 | Link cần `PUBLIC_BASE_URL` (R-11) |
| FR-05 | accounts | 15 | `/me/password` mâu thuẫn vùng `/me` (R-06) |
| FR-06 | discovery, `/public` | 27 | Cách cập nhật vị trí cho Khách (R-25) |
| FR-07 | discovery | 7, 27 | Ghi chú Báo hỏng nhẹ trên thẻ xe lấy từ đâu (mô tả của người báo hay `category`) chưa nói |
| FR-08 | trips | 7, 23 | Chuyển bảo trì thì hủy Đặt giữ: qua sự kiện nào (UC10) |
| FR-09 | trips, fleet | 8, 9 | Nội dung QR (R-21) |
| FR-10 | trips | 7 | Kiểm sự kiện gốc (R-18); Khóa tài khoản (R-02); bộ mã lý do (R-10) |
| FR-11 | discovery, catalog.pricing | 13, 27, 31 | Làm tròn (R-20) |
| FR-12 | trips | 9, 11, 19 | Nhắc 80% gộp một lần (R-13) |
| FR-13 | trips, wallet | 9, 12, 13 | Nguồn vị trí (R-01) |
| FR-14 | trips | 9, 11, 13 | Điểm đến giữa chuyến (R-16) |
| FR-15 | trips | — | Nhỏ; chỉ có endpoint. Đánh giá một hay nhiều lần chưa nói |
| FR-16 | wallet, vnpay | 12, 14, 29 | IPN cần URL cố định (R-11) |
| FR-17 | wallet | 12 | |
| FR-18 | trips (đọc D4 qua fleet) | 27 | |
| FR-19 | maintenance, media | 24 | |
| FR-20 | support | 19 | Thiếu mã loại, khóa gộp, nơi phát (R-10, R-13) |
| FR-21 | wallet | — | Một khiếu nại đang chờ mỗi Chuyến (UC21) chưa có ràng buộc duy nhất |
| FR-22 | fleet, web map | 7, 19 | |
| FR-23 | fleet | — | Nhỏ; chỉ là lọc danh sách. Lịch sử Chuyến trong chi tiết Xe phải ẩn Cước với Nhân viên (mở rộng luật schema theo vai trò của AD-16) |
| FR-24 | fleet, UI | 8 | Khóa từ xa Xe đang có Chuyến (R-16) |
| FR-25 | fleet | 7 | |
| FR-26 | maintenance, trips | 7 | Yêu cầu trả xe chưa có trạng thái trên Chuyến (R-13) |
| FR-27 | fleet | 10, 18, 19, 23 | Nhịp gửi khi bị dắt (R-03) |
| FR-28 | fleet | — (chỉ nhắc trong AD-2, AD-6) | Khóa bí mật cho Trình giả lập, Xe thêm lúc chạy (R-05); xóa (R-15) |
| FR-29 | catalog | 5 | Xóa (R-15) |
| FR-30 | catalog, fleet | 5, 10, 27 | |
| FR-31 | accounts | — (chỉ trong bảng capability) | Trái với AD-15 (R-02) |
| FR-32 | accounts, email | 15 | |
| FR-33 | wallet | 12, 17 | |
| FR-34 | wallet | 12, 17 | Hoàn khi có nợ, giới hạn số hoàn (R-26) |
| FR-35 | catalog | 13 | Bảng giá bất biến (R-09) |
| FR-36 | reports | 13 | Nơi tính KPI, định nghĩa kỳ (R-19); tỉ lệ sử dụng (R-18) |
| FR-37 | reports | 13 | Cùng định nghĩa "Chuyến trong khoảng" với FR-36 (R-19); xuất trong threadpool (AD-1) đã có |
| FR-38 | reports, core.audit | 17 | |
| FR-39 | fleet, simulator | 6, 11, 30 | Định nghĩa chạy/đỗ, QoS (R-03, R-04) |
| FR-40 | fleet | 8, 23 | Lệnh quá hạn phía thiết bị (R-04) |
| FR-41 | support, ai | 20 | Lịch sử hội thoại do client hay server giữ chưa nói; UC45 (R-28) |
| FR-42 | maintenance, ai | 20, 21, 24 | Tác vụ nền (R-14); mã loại lỗi (R-10) |
| FR-43 | ml | 22, 23 | |
| FR-44 | ml, fleet | 10, 22, 23 | Đổ xe khi đỗ ≤ 1 phút (R-03) |
| FR-45 | ml, discovery | 22 | Nhắc pin: trường nào trong `route-estimates` và `PUT …/destination` chưa nói; khi chưa có mô hình (R-22) |
| FR-46 | web/three | 19, 27, 28 | |
| FR-47 | trips, ai, media | 9, 20, 21, 24 | Nguồn GPS (R-01); lần chụp sau khi khóa thất bại có tính lại không chưa nói |
| FR-48 | trips, ai | 20, 21, 24 | Liên kết ảnh và mở khóa, chỗ lưu (R-08) |
| FR-49 | ml | 22, 23 | Mã yếu tố (R-10) |
| FR-50 | wallet, ai | 20, 21 | Tác vụ nền (R-14); mã loại (R-10) |
| FR-51 | ml, reports | 22, 23 | Tên đã đổi mất khi chạy lại (R-28) |
| FR-52 | trips, fleet | 11, 18 | Sự kiện tới sau khóa (R-17) |
| FR-53 | trips, reports | 16 | Sự kiện SSE gửi Nhân viên không được mang `fare` (AD-19 chỉ nói "có id") |
| FR-54 | support | 16, 21 | |
| FR-55 | catalog.settings | 18 | Hồ sơ demo (R-23) |
| NFR-01 | web | 25, 26 | Chữ trong email và thông báo từ backend nằm ngoài luật "mọi chữ ở frontend" của AD-25. Nên ghi: thông báo hiện bằng frontend từ `kind` và `payload`; mẫu email qua lint |
| NFR-02 | web | — | Chỉ có trong bảng kiểm thử; R-08 ảnh hưởng số lần chạm |
| NFR-03 | trips | 8, 9 | |
| NFR-04 | wallet | 9, 12, 14 | Thêm khóa duy nhất cho việc tạo Chuyến (R-14) |
| NFR-05 | core.permissions | 15, 16 | Lưu việc đồng ý điều khoản (R-28) |
| NFR-06 | accounts | 15 | |
| NFR-07 | fleet, SSE | 19, 30 | Phụ thuộc R-03 |
| NFR-08 | reports | 30 | |
| NFR-09 | core.permissions | 15, 16 | |
| NFR-10 | core.audit | 12, 17 | |
| NFR-11 | Conventions | 25, 30 | Ngoại lệ cho ảnh chụp bản đồ (R-24) |
| NFR-12 | accounts | 15 | |
| NFR-13 | infra | 25, 29 | Laptop vẫn dùng `http://localhost`. Ghi rõ demo bằng URL tunnel nếu cần ổ khóa |
| NFR-14 | EMQX, fleet | 6 | Endpoint nội bộ lộ ra ngoài (R-07) |
| NFR-15 | backup | 23, 29 | Không sao lưu media và models (R-28); N bản chưa có số mặc định |
| NFR-16 | compose | 29 | Khởi tạo lần đầu (R-22) |
| NFR-17 | backend | 4, 26 | |
| NFR-18 | ai | 20 | Model mặc định có kịp 5 giây không (câu hỏi mở 4) |
| NFR-19 | ai, support | 16, 20 | |
| NFR-20 | ai | 20, 21 | |
| NFR-21 | ml/eval | 20, 22 | |
| NFR-22 | ml/eval, simulator | 22, 30 | |
| NFR-23 | web/three | 28, 30 | Tiêu chí Q5 không có (R-12) |
| NFR-24 | media | 16, 23, 24 | Ảnh đội mũ chưa có chủ trước khi có Chuyến (R-08) |

Sáu yêu cầu không nằm trong Binds của AD nào: FR-15, FR-21, FR-23, FR-28, FR-31, NFR-02. FR-15, FR-23, NFR-02 vô hại. FR-28 và FR-31 thì không vô hại, xem R-05 và R-02.

## Deferred (tiêu chí 3)

| Mục | Có gây lệch không |
| --- | --- |
| Thư viện quét QR | Không, nếu chốt nội dung QR (R-21) |
| Cách tính 1–3 yếu tố FR-49 | Thuật toán thì hoãn được. **Mã yếu tố và schema `top_factors` thì không** (R-10) |
| Thuật toán FR-43, FR-45 | Không, vì bảng đầu ra đã cố định. FR-45 cần thêm chữ ký hàm `predict_range` và cách lùi khi chưa có mô hình (R-22) |
| Prompt và schema đầu ra từng hàm AI | Prompt hoãn được. **Schema và danh mục loại thì không** (R-10) |
| Giới hạn tốc độ, ngưỡng KPI | Giá trị hoãn được, nhưng nơi tính và nơi frontend đọc ngưỡng chưa có (R-19) |
| Nhiều worker | Không |
| Máy ảo | Không, nếu có `PUBLIC_BASE_URL` (R-11) |
| Firmware | Không, với điều kiện hợp đồng AD-6 bổ sung R-03, R-04, R-17 |
| 3D Cơ sở A, B | Không |
| CI ngoài | Không |

## Chiều vận hành (tiêu chí 5)

| Chiều | Tình trạng |
| --- | --- |
| Nơi chạy | Đã quyết: laptop, Compose (AD-29); máy ảo hoãn có lý do |
| Môi trường | Đã có `dev`, `test`, `demo` (dòng 693); quan hệ hồ sơ demo với FR-55 chưa rõ (R-23) |
| Nhà cung cấp | AI, VNPay, ORS, tile đã quyết. **Tunnel và SMTP chưa** (R-11) |
| URL và tên miền | **Chưa có** (R-11) |
| Bí mật | `.env`, `.env.example`, băm khóa thiết bị: tốt. Thiếu quy trình phát khóa Xe cho Trình giả lập (R-05) và tài khoản MQTT dịch vụ |
| Sao lưu, khôi phục | Đã quyết (container `backup`, `restore.sh`); phạm vi chỉ CSDL (R-28) |
| Khởi tạo, nâng cấp lược đồ | Alembic có; thứ tự bootstrap chưa có (R-22) |
| Nhật ký và giám sát | Log JSON, `/health`; chưa có restart policy cho container (nhỏ) |
| Mạng | Endpoint nội bộ lộ ra ngoài (R-07); xe thật không có đường MQTT vào (R-28) |

## Mâu thuẫn với PRD, UX, use case (tiêu chí 6)

1. AD-15 với PRD FR-10, FR-31 và UX State Patterns "Từ chối mở khóa": Khóa tài khoản đá người dùng ra (R-02).
2. AD-16 "`/me/*` chỉ Người thuê" với FR-05 và chính bảng API (`/me/password`, `/me/permissions`) (R-06).
3. AD-13 làm tròn bội 100đ với EXPERIENCE Flow 3 (20.550đ, 18.950đ) (R-20).
4. Thứ tự API mở khóa (chụp ảnh đội mũ rồi mới kiểm FR-10) với UC11 (kiểm điều kiện trước, rồi mới gọi UC12) (R-08).
5. UC45 có bước từ chối trước khi gọi AI; AD-20 không có (R-28).
6. Addendum ghi "khác" với spine và UC22 ghi "chưa phân loại" (R-28). Spine đúng theo UC; nên sửa addendum.
7. Ma trận quyền PRD §2.4 khớp với AD-16 và bảng API: Quản trị viên là tập trên của Nhân viên; Nhân viên không có Cước, doanh thu, khiếu nại, Bảng giá, cấu hình, nhật ký; Khách xem được quãng đường còn đi được. Không thấy lệch.
8. UC14 khớp AD-9: kiểm vị trí → ảnh trả xe tối đa 3 lần → AI lỗi coi như đạt → khóa → `ended_at` lúc xác nhận → còn phiếu nặng thì giữ bảo trì → trừ tiền → Điểm lái. UC11 khớp AD-9 ở phần "Chuyến chỉ tạo khi Xe xác nhận".
9. Xử lý khi AI lỗi (bảng dòng 644–650) khớp UC12, UC14, UC22, UC32, UC45 và EXPERIENCE "AI chậm hoặc lỗi", "Không thấy mũ", "Ảnh trả xe chưa đạt".

## Điểm mạnh nên giữ

- AD-7 (trạng thái suy ra bằng một hàm), AD-8 (hạn 30 giây ở server, xác nhận muộn không lật kết quả), AD-12 (sổ cái với khóa idempotent theo nghiệp vụ), AD-16 (schema tách theo vai trò, không dùng `null`), AD-18 (chép giá trị cấu hình lên bản ghi) và AD-21 (cặp cột `ai_*` và cột chính thức) là những Rule thực thi được và chặn đúng divergence.
- Bảng dự phòng khi AI lỗi và bảng job là loại nội dung spine nên có. Mở rộng đúng kiểu này cho thông báo (R-13) và bộ mã (R-10).
- AD-32 gắn kiểm thử với cột Kiểm chứng và có `trace.py` đếm 79 yêu cầu, khớp quy tắc chấm điểm.
