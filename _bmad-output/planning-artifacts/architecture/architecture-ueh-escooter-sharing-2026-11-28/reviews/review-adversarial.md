---
title: 'Review đối kháng — Architecture Spine hệ thống chia sẻ xe hai bánh UEH'
target: ../ARCHITECTURE-SPINE.md
reviewed: '2026-11-28'
method: 'Dựng hai đơn vị tầng dưới (story/epic do hai người khác nhau làm), mỗi bên tuân thủ từng chữ của AD, tìm chỗ hai bên vẫn ra thứ không khớp'
cross-checked: [prd.md, addendum.md, docs/uml/src/uc-model.md]
---

# Review đối kháng — Architecture Spine

## Kết luận

Spine chặt ở tầng ranh giới (mô-đun, chủ bảng, cổng AI, sổ cái), nhưng hở ở chỗ các bước của một luồng đi qua nhiều mô-đun. Lỗ lớn nhất nằm ở mối nối giữa "lệnh xe được xác nhận" và "Chuyến được tạo, đóng, trừ tiền". Bus sự kiện nằm trong bộ nhớ và mỗi service tự mở giao dịch riêng, nên một lần khởi động lại, một xác nhận bị gửi trùng hoặc một lệnh tới muộn đều đủ để có xe mở mà không có Chuyến, hoặc có Chuyến mà không ai trừ tiền. Tiền là chỗ hở thứ hai: chưa định nghĩa `wallet_txn.amount` khi có Nợ cước, hoàn tiền chưa có trần và chưa nói hoàn có trả nợ trước hay không, Bảng giá sửa tại chỗ được. Còn lại là các hợp đồng dữ liệu chưa có kiểu (payload SSE, enum Cảnh báo, liên kết Ảnh đội mũ với lệnh mở khóa) và vài chỗ AD tự mâu thuẫn với bảng API (`/me/*` "chỉ Người thuê" nhưng nhân viên cũng phải gọi).

Tổng: **7 critical, 14 high, 16 medium, 9 low**. Mỗi mục gồm: hai đơn vị, kịch bản cụ thể, AD liên quan, và đoạn để dán vào spine (AD mới đánh số từ AD-33, hoặc câu Rule siết lại cho AD cũ).

| Mức | Mã | Lỗ hổng | AD |
| --- | --- | --- | --- |
| critical | C1 | Bus sự kiện trong bộ nhớ, tách giao dịch: mất hoặc lặp sự kiện giữa "lệnh thành công" và "tạo/đóng Chuyến, trừ tiền" | AD-1, AD-3, AD-8, AD-9 |
| critical | C2 | "Mỗi service một giao dịch" đụng nhau khi service gọi service (trips → wallet, audit) | Conventions, AD-12, AD-17 |
| critical | C3 | Hai lệnh mở chờ cùng lúc (một Xe hai người, một người hai Xe), Đặt giữ chen vào lúc lệnh đang chờ | AD-7, AD-8, AD-9 |
| critical | C4 | Lệnh mở tới Xe muộn (MQTT 3.1.1 không có hạn tin nhắn): Xe mở mà không có Chuyến | AD-6, AD-8 |
| critical | C5 | Nghĩa của `wallet_txn.amount` khi có Nợ cước; hoàn tiền không trần, không trả nợ trước | AD-12, AD-13 |
| critical | C6 | Khóa tài khoản tăng `token_version` giữa Chuyến: Người thuê không kết thúc được, Cước chạy mãi | AD-15, AD-9 |
| critical | C7 | Ack và job hết hạn cùng chạm một lệnh: phát cả "thành công" lẫn "thất bại" | AD-8, AD-23 |
| high | H1 | Khóa từ xa Xe đang có Chuyến; kết thúc chuyến "trả lại lệnh đang chờ" của nhân viên | AD-8, AD-9 |
| high | H2 | Báo hỏng nặng giữa Chuyến và UC29 "đang có chuyến thì không vào bảo trì"; nguồn của "đang bảo trì" | AD-7, AD-21 |
| high | H3 | Trạng thái theo thời gian (mất kết nối, hết hạn giữ) không ai tính lại; "Xe đang chạy" hai nghĩa; hồ sơ demo đè FR-55 | AD-7, AD-10, AD-18, AD-30 |
| high | H4 | Đổi điểm đến giữa Chuyến làm km tính cước còn nửa tuyến; điểm đến chọn trước khi mở khóa không có chỗ lưu | AD-9, AD-11, AD-13 |
| high | H5 | Bảng giá sửa tại chỗ (`PATCH`), `effective_from` là ngày theo múi giờ nào | AD-13 |
| high | H6 | Công thức làm tròn chưa đủ để hai người ra cùng số; Cước tạm tính và nhắc 80% không có chủ | AD-11, AD-13 |
| high | H7 | Payload SSE không có kiểu, không lọc trường theo vai trò; UI thấy "thành công" trước khi Chuyến tồn tại | AD-19, AD-26, AD-16 |
| high | H8 | Trường Cước lọt qua schema nhúng (chi tiết Xe, hồ sơ Người thuê) | AD-16 |
| high | H9 | Ba vùng đường dẫn mâu thuẫn bảng API; `/internal/*` lộ qua Caddy và tunnel | AD-16, AD-6, AD-29 |
| high | H10 | Ảnh đội mũ không gắn với lệnh mở khóa; ảnh không có Chuyến; quyền xem ảnh không có bảng tra | AD-21, AD-24 |
| high | H11 | Sự kiện lái tới sau lệnh khóa bị mất, QoS 1 gửi trùng bị đếm đôi; trọng số chép hai chỗ | AD-11, AD-18 |
| high | H12 | Seed lịch sử đi qua service miền: lũ sự kiện, Cảnh báo, thông báo; đồng hồ giả toàn cục | AD-30, Conventions |
| high | H13 | Backend tự xác thực MQTT qua chính HTTP của mình lúc khởi động; Trình giả lập không có khóa bí mật | AD-6, AD-30 |
| high | H14 | Cảnh 3D: script sinh GLB và `geoToScene` dùng hai phép chiếu; Bãi xe nướng vào GLB | AD-27, AD-28 |
| medium | M1–M16 | xem mục Medium | |
| low | L1–L9 | xem mục Low | |

---

## Critical

### C1 — Bus trong bộ nhớ, tách giao dịch: xe mở mà không có Chuyến, xe khóa mà không ai trừ tiền

- **Đơn vị A (fleet, story "Nhận ack và đóng Lệnh xe"):** theo AD-3, nhận `ack`, cập nhật `vehicle_command.status = thành công` trong giao dịch của `fleet`, commit, rồi hook sau commit đẩy `fleet.command_succeeded` vào bus trong bộ nhớ.
- **Đơn vị B (trips, story "Tạo Chuyến khi xe xác nhận"):** theo AD-9, đăng ký nghe `fleet.command_succeeded`, mở giao dịch mới để tạo Chuyến. Với lệnh khóa thì đóng Chuyến và gọi `wallet.charge_trip`.
- **Kịch bản 1 (mất sự kiện):** `docker compose restart api`, hoặc tiến trình chết vì hết bộ nhớ khi `ml.risk.run` chạy, đúng lúc vừa commit lệnh mở và chưa kịp phát sự kiện. Kết quả: lệnh "thành công", Xe đã mở (scooter có điện), không có Chuyến, không tính Cước. App vẫn quay vòng chờ, rồi `GET /me/unlocks/<id>` trả `succeeded` nhưng `GET /me/trips/current` trả 404. Với lệnh khóa thì ngược lại: Xe đã khóa, Chuyến vẫn mở, `ended_at` không bao giờ được ghi, và Cước tạm tính tăng mãi.
- **Kịch bản 2 (lặp sự kiện):** EMQX giao `ack` theo QoS 1, tức là ít nhất một lần. Xe giả lập gửi lại `ack` khi PUBACK chậm. Nếu A chỉ kiểm `cmd_id` có tồn tại rồi ghi lại `thành công` và phát sự kiện, B sẽ tạo hai Chuyến cho một lần mở khóa. AD-9 chỉ chặn trường hợp bấm kết thúc nhiều lần, không chặn ack trùng.
- **Kịch bản 3 (handler của B lỗi):** B tạo Chuyến thì vướng ràng buộc, ví dụ Người thuê vừa bị gắn Nợ cước bởi một Chuyến khác vừa đóng. Lệnh đã "thành công" nên không có đường quay lại, và Xe vẫn mở.
- **AD liên quan:** AD-1 (bus trong bộ nhớ), AD-3 (phát sau commit, cấm gọi thẳng từ bộ nhận MQTT), AD-8, AD-9.
- **Đóng lỗ: thêm AD mới.**

> #### AD-33 — Xác nhận lệnh của Chuyến xử lý đồng bộ trong một giao dịch; sự kiện còn lại đi qua outbox
>
> - **Binds:** AD-3, AD-8, AD-9, FR-09, FR-13, NFR-04, D6, D13
> - **Prevents:** Xe mở mà không có Chuyến; Xe khóa mà Chuyến không đóng; hai Chuyến cho một lệnh; mất sự kiện khi tiến trình khởi động lại.
> - **Rule:** Khi `fleet` nhận `ack` của lệnh có `purpose` là `mở chuyến` hoặc `đóng chuyến`, nó gọi trực tiếp `trips.on_unlock_confirmed(command_id, acked_at)` hoặc `trips.on_lock_confirmed(command_id, acked_at)` **trong cùng đơn vị giao dịch** với việc cập nhật lệnh. Đây là ngoại lệ có tên của AD-3. Việc tạo hoặc đóng Chuyến, `wallet.apply_txn` và việc tính Điểm lái cùng commit hoặc cùng rollback với lệnh. `trip.unlock_command_id` và `trip.lock_command_id` có ràng buộc UNIQUE. Ack trùng (lệnh không còn ở `chờ`) bị bỏ qua và không phát sự kiện. Mọi sự kiện khác ghi vào bảng `domain_event` (outbox: `id`, `name`, `payload`, `created_at`, `dispatched_at`) trong cùng giao dịch. Một vòng phát trong `lifespan` đọc các dòng chưa phát, đẩy vào bus và SSE, rồi đánh dấu đã phát. Khi khởi động, vòng này phát tiếp các dòng còn sót. Handler phải idempotent theo `event.id`, vì sự kiện được giao ít nhất một lần.
> - **Đã loại:** bus thuần trong bộ nhớ cho luồng có tiền; Saga có bước bù trừ (quá nặng cho một tiến trình).

### C2 — "Mỗi lời gọi service là một giao dịch" đụng nhau khi service gọi service

- **Đơn vị A (trips):** theo Conventions, `trips.service.end_trip_on_lock()` mở `async with session.begin()`, đóng Chuyến, rồi gọi `wallet.charge_trip()`.
- **Đơn vị B (wallet):** theo AD-12, `apply_txn()` là "một giao dịch CSDL", và theo Conventions thì nó cũng mở `async with session.begin()`.
- **Kịch bản:** nếu dùng chung một session, SQLAlchemy báo lỗi `A transaction is already begun`, và chỉ thấy khi chạy thật. Nếu B tự mở session mới cho "an toàn", thì `SELECT … FOR UPDATE` của B chạy trong giao dịch riêng. Chuyến được commit là đã đóng, còn phần trừ tiền lỗi (ví dụ vướng CHECK) thì rollback riêng. Kết quả là Chuyến đóng mà không có Giao dịch, và FR-53 "Cước khớp Giao dịch trừ cước" trượt. `core.audit.record()` "trong cùng phiên" (AD-17) cũng gặp cùng câu hỏi: phiên nào?
- **AD liên quan:** Conventions "Thay đổi trạng thái", AD-12, AD-17, AD-33.
- **Đóng lỗ: siết lại dòng Conventions.**

> | Thay đổi trạng thái | Giao dịch chỉ mở ở **điểm vào**: handler của router, job, handler của ack MQTT, handler của sự kiện outbox. Điểm vào mở `async with uow() as tx` và truyền `tx` xuống. Hàm công khai của service nhận `tx` làm tham số đầu, không tự `begin()` hay `commit()`, và không mở session riêng. `wallet.apply_txn(tx, …)` khóa dòng ví bằng `FOR UPDATE` trong `tx` của bên gọi. `core.audit.record(tx, …)` cũng vậy. Một lời gọi từ điểm vào là một giao dịch, dù đi qua bao nhiêu mô-đun. Kiểm thử kiến trúc (`tests/unit/test_layers.py`) chặn `session.begin`/`commit` ngoài `core/db.py`. |

### C3 — Hai lệnh mở cùng chờ; Đặt giữ chen vào lúc lệnh đang chờ

- **Đơn vị A (trips, story "Mở khóa"):** kiểm FR-10 bằng cách đọc `vehicle.status = sẵn sàng`, Người thuê "không có Chuyến khác" (đọc bảng `trip`), rồi gọi `fleet.send_command(unlock)`.
- **Đơn vị B (fleet, story "Gửi Lệnh xe"):** áp luật AD-8 "mỗi Xe chỉ một lệnh khóa/mở chờ" bằng `SELECT … WHERE status='chờ'` rồi INSERT.
- **Kịch bản 1:** Hai Người thuê quét cùng `N-05` cách nhau 50 ms. Cả hai đều qua bước SELECT và cả hai đều INSERT được lệnh `chờ`. Xe trả hai `ack`, nên có hai Chuyến trên một Xe và hai lần trừ tiền.
- **Kịch bản 2:** Một Người thuê bấm mở `N-05`, rồi trong 30 giây chờ quét tiếp `N-07`. FR-10 chỉ kiểm "đang có Chuyến khác", mà Chuyến chỉ tồn tại sau khi có ack (AD-9), nên cả hai lệnh đều đi. Người này có hai Chuyến song song.
- **Kịch bản 3:** Trong lúc lệnh mở của X đang chờ, AD-7 không có "lệnh mở đang chờ" trong danh sách sự kiện gốc, nên Xe vẫn `sẵn sàng` trên bản đồ. Y bấm Đặt giữ và `trips` cho giữ. Ack của X tới, tạo Chuyến cho X, nhưng lượt giữ của Y vẫn `đang giữ` trên một Xe đang chạy. X trả xe xong thì Xe nhảy sang `đã đặt giữ` cho Y với lượt giữ có thể đã gần hết hạn.
- **AD liên quan:** AD-7, AD-8, AD-9, FR-08, FR-10.
- **Đóng lỗ: siết lại AD-8 và AD-7.**

> **AD-8, thêm vào Rule:** Ràng buộc nằm ở CSDL, không nằm trong mã: `CREATE UNIQUE INDEX ux_cmd_pending_lockunlock ON vehicle_command(vehicle_id) WHERE status='pending' AND kind IN ('lock','unlock')`; `CREATE UNIQUE INDEX ux_cmd_pending_unlock_renter ON vehicle_command(requested_by) WHERE status='pending' AND purpose='trip_start'`; `CREATE UNIQUE INDEX ux_trip_active_renter ON trip(renter_id) WHERE ended_at IS NULL`; `CREATE UNIQUE INDEX ux_trip_active_vehicle ON trip(vehicle_id) WHERE ended_at IS NULL`. Vi phạm index thì trả 409 `COMMAND_PENDING` hoặc `UNLOCK_REFUSED{reasons:["HAS_ACTIVE_TRIP"]}`.
>
> **AD-7, thêm sự kiện gốc:** "có lệnh mở chuyến đang chờ" được xếp cùng mức với `đã đặt giữ` (Xe không hiện cho người khác). `trips.create_reservation` và kiểm FR-10 đều gọi `fleet.has_pending_unlock(vehicle_id)`. Khi lệnh mở chuyến thành công, cùng giao dịch đó đặt lượt giữ của **mọi** Người thuê trên Xe đó thành `đã hủy` (của chính người mở thì `đã dùng`).

### C4 — Lệnh mở tới Xe sau khi đã báo thất bại

- **Đơn vị A (fleet):** publish `cmd` với QoS 1. Theo AD-8, sau 30 giây job đóng lệnh thành thất bại, còn ack tới muộn chỉ ghi `late_ack_at`.
- **Đơn vị B (simulator, sau này là firmware):** theo AD-6, dùng MQTT 3.1.1, phiên lưu (clean session = false) để không mất lệnh khi rớt 4G, nhận `cmd` thì làm theo.
- **Kịch bản:** Xe mất 4G 3 phút. Người thuê bấm mở và nhận "mở khóa thất bại" ở giây 30, rồi bỏ đi. Khi Xe nối lại, EMQX giao lệnh `unlock` đã lưu, Xe mở và gửi ack muộn. Server chỉ ghi `late_ack_at`, nên Xe điện đứng mở ở Bãi xe, ai cũng chạy được, không có Chuyến và không tính tiền. MQTT 3.1.1 không có Message Expiry, nên broker không tự bỏ lệnh cũ. Trường hợp ngược lại: ack bị rớt nhưng Xe đã mở, lệnh vẫn bị báo thất bại, Xe vẫn mở và không có Chuyến.
- **AD liên quan:** AD-6, AD-8, AD-9, FR-27 (Cảnh báo "di chuyển khi không có Chuyến" chỉ báo sau khi đã mất xe).
- **Đóng lỗ: siết lại AD-6 và AD-8.**

> **AD-6, thêm vào hợp đồng `cmd`:** `{ "v":1, "cmd_id", "kind", "issued_at", "expires_at" }`, với `expires_at = deadline_at`. Thiết bị **bỏ** lệnh có `expires_at` nhỏ hơn giờ của nó (giờ lấy từ mạng 4G hoặc NTP; Trình giả lập dùng giờ hệ thống) và không gửi ack. Backend publish `cmd` với QoS 1, `retain=false`.
>
> **AD-8, thêm vào Rule:** Ack muộn hoặc bản tin cho thấy `lock = unlocked` trên Xe không có Chuyến và không có lệnh `mở` từ xa còn hiệu lực trong N phút thì `fleet` tự gửi lệnh `lock` với `purpose = bù trừ` (giới hạn 1 lệnh mỗi 60 giây mỗi Xe) và mở Cảnh báo `unexpected_unlock`. Lệnh mở chuyến thất bại cũng gửi ngay một lệnh khóa `bù trừ`.

### C5 — `wallet_txn.amount` mang nghĩa gì khi có Nợ cước; hoàn tiền không trần

- **Đơn vị A (wallet, story "Trừ cước"):** theo AD-12, Cước 20.000đ, số dư 5.000đ, nên số dư về 0 và `debt` = 15.000đ. A ghi `amount = -5.000` (số tiền có dấu, đúng bằng phần số dư thay đổi), `balance_after = 0`, `debt_after = 15.000`.
- **Đơn vị B (reports, story "Doanh thu" và Excel FR-37):** tính doanh thu theo ngày bằng `SUM(-amount) WHERE kind = trừ cước`, nên ra 5.000đ. Story FR-53 cho Quản trị viên thì hiện `trip.fare = 20.000đ` và kiểm "Cước khớp Giao dịch trừ cước", vốn là -5.000. Một người hiểu "doanh thu" là cước đã chốt, người kia hiểu là tiền đã thu.
- **Kịch bản thêm (hoàn tiền):** Người thuê ở trên khiếu nại và được hoàn toàn bộ 20.000đ. Theo AD-12, chỉ "nạp" mới trả `debt` trước, nên story khiếu nại cộng thẳng 20.000đ vào số dư. Kết quả: số dư 20.000đ, Nợ cước vẫn 15.000đ, và Người thuê nhận về 15.000đ chưa bao giờ trả. Đồng thời FR-10 vẫn chặn mở khóa vì còn nợ. Không có luật nào cấm hoàn nhiều hơn Cước, cũng không cấm vừa hoàn qua khiếu nại vừa hoàn thủ công cho cùng một Chuyến.
- **AD liên quan:** AD-12, AD-13, FR-33, FR-34, FR-36, FR-53, NFR-04.
- **Đóng lỗ: thay đoạn Rule giữa của AD-12.**

> **AD-12, thay đoạn giữa của Rule:** Mỗi `wallet_txn` có ba cột số có dấu: `amount` (giá trị nghiệp vụ: Cước, số nạp, số hoàn), `balance_delta`, `debt_delta`, luôn có `amount = balance_delta − debt_delta` (CHECK trong CSDL). Ví dụ: Cước 20.000đ khi số dư 5.000đ cho `amount = -20.000`, `balance_delta = -5.000`, `debt_delta = +15.000`; nạp 20.000đ khi đang nợ 15.000đ cho `amount = +20.000`, `balance_delta = +5.000`, `debt_delta = -15.000`. **Mọi khoản cộng vào Ví** (nạp VNPay, nạp thủ công, hoàn khiếu nại, hoàn thủ công) đều trả `debt` trước rồi mới cộng số dư. Hoàn tiền theo Chuyến: `refund_amount ≤ trip.fare − tổng số đã hoàn cho Chuyến đó`, kiểm trong cùng giao dịch, khóa `FOR UPDATE` dòng Chuyến qua `trips.lock_for_refund(tx, trip_id)`. Hoàn thủ công có thể kèm `trip_id` và khi đó cũng chịu trần này.
>
> **Thêm định nghĩa vào AD-13:** *Doanh thu* (FR-36, FR-37, FR-51) = tổng `trip.fare` của Chuyến có `ended_at` thuộc ngày (giờ Việt Nam) − tổng tiền hoàn theo Chuyến có `wallet_txn.created_at` thuộc ngày. Excel ghi cả hai cột. Nợ cước chưa trả vẫn tính vào doanh thu. Tiền nạp không phải doanh thu.

### C6 — Khóa tài khoản giữa Chuyến

- **Đơn vị A (accounts, story FR-31):** theo AD-15, Khóa tài khoản thì tăng `token_version`, nên mọi token cũ hết hiệu lực.
- **Đơn vị B (trips, story "Kết thúc Chuyến"):** `POST /me/trips/current/end` cần `current_user`.
- **Kịch bản:** Quản trị viên khóa một Người thuê trong lúc người đó đang chạy, chẳng hạn sau khi xem Điểm lái thấp. App nhận 401 và đá về màn đăng nhập. Story đăng nhập (A) chặn đăng nhập với tài khoản bị khóa, trả `ACCOUNT_LOCKED`. Người thuê không còn đường nào để kết thúc Chuyến: Cước chạy mãi, Xe ở `đang chạy`, và Chuyến không bao giờ đóng. Ngược lại, story trips làm FR-10 có lý do "bị Khóa tài khoản" riêng, vì PRD đòi "mỗi tình huống một thông báo". Nhưng nếu tài khoản bị khóa không đăng nhập được thì Người thuê không bao giờ thấy thông báo đó. Hai story hiểu "Khóa tài khoản" theo hai cách: chặn đăng nhập, hoặc chặn thuê.
- **AD liên quan:** AD-15, AD-9, FR-10, FR-31.
- **Đóng lỗ: siết lại AD-15.**

> **AD-15, sửa câu về `token_version`:** Đổi mật khẩu, đặt lại mật khẩu và vô hiệu hóa nhân viên thì tăng `token_version`. **Khóa tài khoản không tăng `token_version` và không chặn đăng nhập.** Người thuê bị khóa vẫn đăng nhập, xem Ví và lịch sử, kết thúc Chuyến đang chạy và nạp tiền để trả Nợ cước. Họ bị chặn ở Đặt giữ, mở khóa (`UNLOCK_REFUSED{reasons:["ACCOUNT_LOCKED"]}`), chatbot và gửi khiếu nại mới. Màn Khóa tài khoản báo cho Quản trị viên nếu Người thuê đang có Chuyến; Chuyến đó vẫn tiếp tục.

### C7 — Ack và job hết hạn cùng chạm một lệnh

- **Đơn vị A (fleet, handler ack):** đọc lệnh, thấy `chờ`, đặt `thành công` và phát sự kiện.
- **Đơn vị B (job `commands.expire`, AD-23):** `UPDATE … SET status='thất bại' WHERE status='chờ' AND deadline_at < now()` và phát `fleet.command_failed`.
- **Kịch bản:** Ack tới ở giây 29,98. A đọc thấy `chờ` (theo kiểu đọc rồi sửa trong ORM), cùng lúc B chạy ở giây 30,00 và cập nhật thành thất bại. Sau đó A ghi đè thành `thành công`. Cả hai sự kiện đều được phát. App nhận "thất bại" trước, Người thuê bỏ đi, nhưng Chuyến đã được tạo (theo AD-33) và tính tiền. AD-23 chỉ bắt job dùng `WHERE status = 'chờ'`. Handler ack thì không bị bắt, và cũng không có luật nào nói ack đến đúng mốc `deadline_at` được tính là trong hạn hay ngoài hạn.
- **AD liên quan:** AD-8, AD-23.
- **Đóng lỗ: thêm vào AD-8.**

> **AD-8, thêm:** Mọi chuyển trạng thái lệnh là một câu `UPDATE vehicle_command SET status=:new … WHERE id=:id AND status='pending' [AND :received_at <= deadline_at] RETURNING id`. Chỉ bên nào nhận lại một dòng mới được phát sự kiện, hoặc gọi `trips` theo AD-33. Ack hợp lệ khi `received_at` (giờ server, `core.clock.now()` lúc bộ nhận MQTT nhận) ≤ `deadline_at`. Ack có `received_at` > `deadline_at` luôn là ack muộn, kể cả khi job chưa kịp chạy.

---

## High

### H1 — Khóa từ xa Xe đang có Chuyến; nút kết thúc "trả lại" lệnh của nhân viên

- **Đơn vị A (fleet, UC27):** nhân viên xác nhận ở bước hỏi lại (FR-24), backend tạo `lock` với `purpose = từ xa`, Xe khóa và ack thành công.
- **Đơn vị B (trips, AD-9):** chỉ đóng Chuyến khi lệnh `purpose = đóng chuyến` thành công. Lệnh `từ xa` thành công thì Chuyến vẫn mở và Cước vẫn tính.
- **Kịch bản 1:** Xe bị khóa giữa đường, cách Bãi xe 800 m. Người thuê không mở lại được vì app không có nút "mở lại", và không kết thúc được vì ngoài bán kính. Cước chạy cho tới khi nhân viên ra tận nơi. Nếu một story trips khác nghe mọi `command_succeeded` có `kind = lock` mà không lọc `purpose`, thì Chuyến bị đóng ngoài Bãi xe, trái với FR-13.
- **Kịch bản 2:** Lệnh khóa từ xa đang chờ. Người thuê bấm kết thúc, và AD-9 "đã có lệnh khóa đang chờ thì trả lại lệnh đó", nên trả về lệnh `từ xa`. Lệnh này thành công nhưng không đóng Chuyến. App quay vòng chờ rồi báo xong, trong khi Chuyến vẫn mở.
- **AD liên quan:** AD-8, AD-9, FR-24, FR-13.
- **Đóng lỗ: siết lại AD-9.**

> **AD-9, thêm:** "Trả lại lệnh đang chờ" chỉ áp dụng khi lệnh đó có `purpose = đóng chuyến` và `trip_id` bằng Chuyến hiện tại. Nếu lệnh đang chờ có purpose khác thì trả 409 `COMMAND_PENDING`. Khóa từ xa một Xe đang có Chuyến **không** đóng Chuyến. Nó đặt `trip.paused_by_staff_at`, và Cước tạm tính lẫn Cước chốt **không tính thời gian** từ lúc lệnh khóa từ xa thành công tới lúc Chuyến được mở lại bằng lệnh `mở` từ xa hoặc bị đóng. Quản trị viên có `POST /staff/trips/<id>/force-end` (ghi nhật ký thao tác, `ended_at` = lúc khóa từ xa thành công, km theo thực tế, không đòi Bãi xe). Bước hỏi lại của FR-24 ghi rõ hậu quả này.

### H2 — Báo hỏng nặng giữa Chuyến và UC29

- **Đơn vị A (fleet, story UC29):** `fleet.enter_maintenance(vehicle)` từ chối khi Xe có Chuyến, đúng UC29 "đang có chuyến thì báo không chuyển được". Ra khỏi bảo trì thì kiểm Báo hỏng nặng.
- **Đơn vị B (maintenance, story FR-42/UC32):** AI xếp mức nặng nên gọi `fleet.enter_maintenance()` (AD-21 "tự chuyển Xe sang bảo trì", UC32 "kể cả khi xe đang có chuyến").
- **Kịch bản:** Người thuê gửi ảnh gãy khung giữa Chuyến. B gọi A và bị từ chối. B nuốt lỗi hoặc trả 409, nên Xe không vào bảo trì. Khi Chuyến kết thúc, AD-7 đưa Xe về `sẵn sàng`, và bản đồ đội xe tô xanh một Xe gãy khung. Bản đồ người thuê ẩn được Xe này nhờ điều kiện "không có Báo hỏng nặng" của AD-7, nhưng FR-26 "trả xong Xe vẫn ở bảo trì" trượt, và FR-36 tính sai phút bảo trì. AD-7 có "đang bảo trì" là một sự kiện gốc nhưng không nói nguồn: `maintenance_period` đang mở, hay có Báo hỏng nặng chưa xong? Hai người sẽ chọn hai nguồn. Ngoài ra, thứ tự ưu tiên "bảo trì > đang chạy" làm Xe đang chở người hiện là `bảo trì`, nên nhân viên tưởng Xe đang đứng yên, và story `trips` nào đọc `vehicle.status` để quyết định việc gì cũng hỏng.
- **AD liên quan:** AD-7, AD-21, FR-25, FR-26, FR-42, UC29, UC32.
- **Đóng lỗ: siết lại AD-7.**

> **AD-7, thêm:** Nguồn duy nhất của "đang bảo trì" là một dòng `maintenance_period` có `ended_at IS NULL`. `fleet.open_maintenance(tx, vehicle_id, reason, actor, allow_during_trip)`: `allow_during_trip=false` cho nút UC29 (từ chối khi có Chuyến), `true` cho Báo hỏng nặng (FR-42, FR-26). `fleet.close_maintenance` gọi `maintenance.has_open_heavy(vehicle_id)` và từ chối nếu còn. Khi Xe vừa có Chuyến vừa đang bảo trì, `vehicle.status = in_trip` và cờ `vehicle.maintenance_pending = true`; Chuyến đóng thì giá trị tự thành `maintenance`. Thứ tự ưu tiên sửa thành **đang chạy > bảo trì > mất kết nối > đã đặt giữ > pin yếu > sẵn sàng**. Không mô-đun nào dùng `vehicle.status` để quyết luật nghiệp vụ: luật đọc sự kiện gốc qua service của `fleet`, còn `status` chỉ để hiển thị và lọc. Lúc đó "Xe cho thuê được" = `fleet.is_rentable(vehicle_id)`, một hàm duy nhất, dùng chung cho FR-07, FR-08, FR-10.

### H3 — Trạng thái theo thời gian không ai tính lại; "Xe đang chạy" có hai nghĩa; hồ sơ demo đè FR-55

- **Đơn vị A (fleet, story "recompute_status"):** gọi `recompute_status` khi có bản tin, lệnh, Chuyến hoặc lượt giữ đổi, đúng AD-7 "đổi sự kiện gốc qua service".
- **Đơn vị B (fleet/alerts, story `alerts.scan`):** theo AD-10, mở Cảnh báo mất kết nối, nhưng AD-10 không bắt gọi `recompute_status`.
- **Kịch bản 1:** Tắt giả lập của một Xe đang đỗ. Cảnh báo có, nhưng `vehicle.status` vẫn `sẵn sàng` mãi vì không có sự kiện nào kích hoạt `recompute_status`. FR-22 "Xe đổi màu" trượt với trạng thái `mất kết nối`. Lượt giữ quá hạn cũng vậy: `reservations.expire` chạy 15 giây một lần, nên trong tối đa 15 giây Xe vẫn `đã đặt giữ`. Story mở khóa nào đọc `status` sẽ cho chính người giữ mở bằng một lượt giữ đã hết hạn.
- **Kịch bản 2:** FR-27 có mốc riêng cho "Xe đang chạy". Story alerts hiểu là "có Chuyến"; story simulator (AD-30) hiểu "chạy" là `speed > 0` và chuyển sang chu kỳ 5 phút khi dừng đèn đỏ. Mọi Chuyến dừng quá 1 phút đều sinh Cảnh báo mất kết nối, kéo theo `status = offline`, rồi AD-7 lại xếp `đang chạy` lên trước. Đúng lúc demo FR-27, màn hình đầy Cảnh báo giả.
- **Kịch bản 3:** AD-18 có "hồ sơ `APP_PROFILE=demo` rút ngắn các mốc thời gian", trong khi các mốc đó (Đặt giữ, mất kết nối…) nằm trong `system_setting` do Quản trị viên sửa. Story settings đọc DB. Story config áp một hệ số rút ngắn khi đọc. Quản trị viên đặt Đặt giữ 2 phút (kiểm chứng FR-55), nhưng hồ sơ demo đã rút xuống 1 phút, nên kiểm chứng trượt. Nếu demo rút mốc mất kết nối khi đỗ xuống 2 phút trong lúc Trình giả lập vẫn gửi 5 phút một lần, cả đội xe chuyển sang `mất kết nối`.
- **AD liên quan:** AD-7, AD-10, AD-18, AD-30, FR-22, FR-27, FR-39, FR-55.
- **Đóng lỗ: siết lại AD-7, AD-18 và hợp đồng thiết bị.**

> **AD-7, thêm:** Điều kiện phụ thuộc thời gian (quá mốc mất kết nối, lượt giữ hết hạn) được tính lại bởi job `fleet.status_tick` (10 giây, trong `jobs/registry.py`). Job này gọi `recompute_status` cho các Xe có `last_seen_at` hoặc `reservation.expires_at` vừa vượt mốc. Mọi kiểm tra nghiệp vụ so trực tiếp với `expires_at > now()` và `last_seen_at`, không đọc `status`.
>
> **Hợp đồng thiết bị, thêm:** "Xe chạy" (chu kỳ 10 giây) nghĩa là `lock = unlocked`, bất kể tốc độ. "Xe đỗ" (5 phút) nghĩa là `lock = locked`. Mốc mất kết nối của FR-27 chọn theo cùng định nghĩa (`lock_state` gần nhất), không theo tốc độ hay việc có Chuyến hay không.
>
> **AD-18, thay câu về hồ sơ demo:** `APP_PROFILE=demo` không đổi giá trị FR-55 lúc đọc. Nó chỉ quyết định giá trị mặc định mà `cli seed-catalog` ghi vào `system_setting` khi bảng còn trống. Giá trị trong `system_setting` luôn thắng. `settings_registry` có ràng buộc chéo: mốc mất kết nối khi đỗ ≥ 2 × `DEVICE_PARKED_PERIOD_S`, khi chạy ≥ 3 × `DEVICE_RUNNING_PERIOD_S`. Hai biến chu kỳ này nằm ở `.env` chung cho `api` và `sim`.

### H4 — Đổi điểm đến giữa Chuyến; điểm đến chọn trước khi mở khóa không có chỗ lưu

- **Đơn vị A (trips, story `PUT /me/trips/current/destination`):** gọi tìm đường từ vị trí Xe hiện tại tới điểm đến mới, ghi đè `suggested_route` và `suggested_route_m`, đúng UC09 "đang có chuyến: lưu tuyến gợi ý vào chuyến".
- **Đơn vị B (trips, story "km tính cước" FR-14):** đúng tuyến và trả tại Bãi xe điểm đến thì `billed_m = suggested_route_m` (AD-13).
- **Kịch bản:** Đi 2,5 km theo một hướng, đổi điểm đến, đi thêm 0,4 km tới bãi mới. Tuyến mới dài 0,4 km, `off_route` không bị đặt vì Xe bám tuyến mới, nên Cước tính 0,4 km thay vì 2,9 km. Tệ hơn, `off_route` "không đặt lại" (AD-11) nghĩa là một lần Lệch tuyến xảy ra trước khi đổi điểm đến vẫn áp lên tuyến mới. Kiểm Lệch tuyến cũng khác nhau giữa hai story: một bên so với tuyến cũ, bên kia so với tuyến mới.
- **Kịch bản thêm:** Điểm đến chọn ở thẻ xe trước khi mở khóa (UC09 "giữ điểm đến, khi mở khóa thì lấy lại tuyến"). `POST /me/unlocks` nhận `destination_station_id` trong body, nhưng `vehicle_command` không có cột nào để giữ nó, còn Chuyến được tạo lúc ack từ một sự kiện chỉ có `id, at`. Story mở khóa lưu điểm đến vào lượt giữ; story tạo Chuyến đọc từ lệnh. Kết quả là điểm đến bị mất. Ngoài ra, việc "lấy lại tuyến" gọi ORS (timeout 3 giây) ngay trong giao dịch tạo Chuyến lúc ack, nên giữ khóa dòng trong lúc chờ mạng.
- **AD liên quan:** AD-9, AD-11, AD-13, AD-31, FR-11, FR-14.
- **Đóng lỗ: siết lại AD-13 và thêm bảng ý định mở khóa.**

> **AD-13, thêm:** Tuyến gợi ý dùng để tính cước là **tuyến gắn lúc tạo Chuyến** (`trip.billing_route`, `billing_route_m`). Đổi điểm đến giữa Chuyến chỉ thay tuyến hiển thị (`trip.display_route`) và đặt `trip.billing_mode = actual`. Sau đó km tính cước luôn là `actual_m`, và màn đổi điểm đến nói rõ điều này. `off_route` chỉ so với `billing_route`.
>
> **AD-9, thêm:** `POST /me/unlocks` ghi một dòng `unlock_intent` (sở hữu: `trips`; cột `command_id` UNIQUE, `renter_id`, `vehicle_id`, `destination_station_id`, `route` và `route_m` đã lấy sẵn, `helmet_check_id`, `tariff_id` đã chọn) **trước** khi gửi lệnh. Tuyến được lấy ở bước này, ngoài giao dịch tạo Chuyến. `trips.on_unlock_confirmed` chỉ đọc `unlock_intent`, không gọi dịch vụ ngoài.

### H5 — Bảng giá sửa tại chỗ; `effective_from` theo múi giờ nào

- **Đơn vị A (catalog, UC39):** bảng API có `PATCH /staff/tariffs/<id>`. Story sửa đơn giá ngay trên dòng `tariff` và ghi nhật ký.
- **Đơn vị B (trips, AD-13):** chép `tariff_id` lên Chuyến, tin rằng "đổi Bảng giá sau đó không ảnh hưởng Chuyến đang chạy".
- **Kịch bản 1:** Quản trị viên sửa `per_minute` của dòng đang hiệu lực. Chuyến đang chạy trỏ vào cùng dòng nên tính giá mới. Báo cáo, Excel và tóm tắt khiếu nại (FR-50) tính lại Cước cũ cũng ra số mới. `DELETE /staff/tariffs` một dòng đã có Chuyến tham chiếu thì hoặc vỡ khóa ngoại, hoặc (nếu ai đó đặt `ON DELETE CASCADE`) xóa luôn lịch sử Chuyến.
- **Kịch bản 2:** `effective_from` là kiểu `date`. Story catalog hiểu là ngày giờ Việt Nam; story trips so với `now()` theo UTC, đúng Conventions "CSDL lưu UTC". Từ 00:00 tới 07:00 ngày hiệu lực, Chuyến vẫn dùng giá cũ. Hai dòng có cùng `effective_from` thì không có luật phá hòa. Bảng giá chọn "theo thời điểm mở khóa": là lúc gửi yêu cầu hay lúc xe xác nhận? Khi Chuyến được tạo sát nửa đêm, hai cách chọn ra hai dòng khác nhau.
- **AD liên quan:** AD-13, AD-17, FR-35, UC39.
- **Đóng lỗ: thêm vào AD-13.**

> **AD-13, thêm:** Dòng `tariff` là **bất biến** sau khi tạo: không có `PATCH`, và không xóa khi đã có Chuyến tham chiếu (xóa chỉ được với dòng có `effective_from` trong tương lai). Sửa giá nghĩa là tạo dòng mới. `effective_from` là `timestamptz`, nhập theo ngày giờ Việt Nam ở giao diện (mặc định 00:00 giờ Việt Nam) và lưu theo UTC. Ràng buộc UNIQUE trên (`renter_kind`, `vehicle_type`, `effective_from`). Dòng áp dụng = dòng có `effective_from ≤ unlock_intent.created_at` lớn nhất, chọn một lần lúc tạo `unlock_intent` (H4). Cước ước tính (FR-11) chọn theo cùng hàm `catalog.pricing.tariff_at(kind, type, at)`.

### H6 — Công thức làm tròn chưa đủ để hai người ra cùng số; Cước tạm tính và nhắc 80% không có chủ

- **Đơn vị A (catalog, `compute_fare`):** đọc AD-13 "phút làm tròn lên, km tính theo mét, tổng làm tròn lên bội 100đ" thành `ceil100(unlock + per_min*ceil(s/60) + per_km*m/1000)`, với phần km để số thực rồi mới làm tròn tổng.
- **Đơn vị B (người viết kiểm thử FR-13, "tính tay"):** làm tròn từng thành phần: `ceil(per_km*m/1000)` rồi mới cộng. Nếu nhập `per_km` lẻ (ví dụ 1.250đ/km), hai cách lệch nhau 100đ ở một số quãng đường. Chưa nói Chuyến 0 giây tính 0 phút hay 1 phút. Chưa nói thời lượng tính theo giây giữa hai ack, hay theo giây làm tròn.
- **Kịch bản Cước tạm tính:** FR-12 cần Cước tạm tính và nhắc khi đạt 80% số dư. AD-11 nói "app chỉ hiện số server gửi" và AD-13 loại "tính Cước ở frontend", nhưng không job nào và không AD nào giao việc tính Cước tạm tính. Story frontend tự đếm giây và nhân đơn giá cho mượt, vi phạm AD-13. Story backend tính khi có bản tin, nhưng Chuyến dừng lâu thì không có bản tin, nên nhắc 80% tới muộn. Cột đánh dấu "đã nhắc" không có trong D6, nên story khác sẽ nhắc mỗi lần có bản tin.
- **AD liên quan:** AD-11, AD-13, FR-11, FR-12, FR-13, FR-20.
- **Đóng lỗ: thay câu làm tròn của AD-13 và thêm job.**

> **AD-13, thay câu làm tròn:** `minutes = max(1, ceil(seconds/60))` với `seconds = floor((ended_at − started_at).total_seconds())`; `km_part = ceil(per_km × billed_m / 1000)`; `fare = ceil_to_100(unlock_fee + per_minute × minutes + km_part)`. Mọi phép tính dùng số nguyên Python; `ceil(a/b)` viết là `-(-a // b)`. `tests/unit/test_pricing.py` có bảng ít nhất 12 dòng đã tính tay, dùng chung cho FR-11, FR-13, FR-14, FR-35.
>
> **AD-11, thêm:** `trips` tính `fare_so_far` (cùng hàm, `ended_at = now`) trong job `trips.live_tick` (10 giây, mọi Chuyến đang mở) và khi có bản tin. Kết quả được đẩy qua SSE `trips.trip_progressed {trip_id, elapsed_s, billed_m_so_far, fare_so_far, as_of}`. Giao diện được tự đếm `elapsed_s` cho mượt nhưng **chỉ hiện `fare_so_far` server gửi**. Nhắc 80% do job này phát một lần mỗi Chuyến, đánh dấu ở `trip.fare_warning_at`.

### H7 — Payload SSE không có kiểu, không lọc trường theo vai trò, và UI thấy "thành công" trước khi Chuyến tồn tại

- **Đơn vị A (backend `core/sse`):** theo Conventions "payload có `id` tài nguyên và `at`", phát `{id, at}`.
- **Đơn vị B (frontend bản đồ, 3D):** theo AD-19, "ghi sự kiện vào cache TanStack Query (vị trí xe)", tức là cần `lat, lon, status, battery_pct, lock_state`. Vì SSE không có trong `/openapi.json`, B tự viết interface, vi phạm AD-26. Khi A đổi tên trường thì không có kiểm tra nào báo.
- **Kịch bản lọc quyền:** `trips.trip_ended` mang `fare` để màn kết thúc của Người thuê hiện Cước ngay. AD-19 lọc theo **tài nguyên** ("nhân viên nhận… kết quả lệnh"), không lọc theo **trường**, nên nhân viên vận hành đang mở bản đồ nhận được `fare` qua SSE. FR-53 "không nhận hai trường này ở cả giao diện lẫn API" trượt.
- **Kịch bản race:** app chờ `fleet.command_succeeded` rồi gọi `GET /me/trips/current`. Nếu Chuyến được tạo bởi handler sau commit (C1, khi chưa áp AD-33), lời gọi này về 404 và app báo "không có chuyến". AD-8 ghi app chờ `command_succeeded`; sơ đồ thì ghi cả `trips.trip_started`. Hai người làm theo hai cách.
- **Kịch bản đứt kết nối:** AD-8 "hỏi `GET …/commands/<id>` mỗi giây khi mất SSE", còn AD-19 "SSE đứt quá 15 giây thì hỏi mỗi 10 giây". Trong 15 giây đầu mất SSE, màn mở khóa không biết dùng luật nào. Nếu sự kiện rơi đúng khoảng trống lúc nối lại (dưới 15 giây), vòng chờ quay mãi.
- **AD liên quan:** AD-3, AD-8, AD-16, AD-19, AD-26.
- **Đóng lỗ: thêm AD mới.**

> #### AD-34 — Sự kiện thời gian thực có schema, có chiếu theo vai trò
>
> - **Binds:** AD-3, AD-8, AD-16, AD-19, AD-26, FR-53
> - **Rule:** Mỗi tên sự kiện có một Pydantic model trong `core/events_catalog.py`. Payload chứa đủ dữ liệu để giao diện ghi thẳng vào cache, kèm `id` và `at`. Mỗi model có biến thể theo vai trò (`…Renter`, `…Staff`, `…Admin`) theo đúng luật trường của AD-16. Hub SSE serialize theo vai trò của từng kết nối, không bao giờ gửi model gốc. Các model được đưa vào OpenAPI qua `GET /api/v1/stream/schema` (`response_model` là union các model), để `openapi-typescript` sinh kiểu cho `web/src/lib/sse.ts`. Mỗi sự kiện có `seq` tăng dần. Khi nối lại, trình duyệt gửi `Last-Event-ID`; server giữ vòng đệm 5 phút, và nếu không phát bù được thì gửi `resync` để frontend làm mất hiệu lực toàn bộ truy vấn.
> - **Màn chờ lệnh:** màn mở khóa và màn kết thúc chỉ coi là xong khi nhận `trips.trip_started` hoặc `trips.trip_ended`, không phải `command_succeeded`. `GET /me/unlocks/<id>` trả `{status, trip_id}` và chỉ trả `succeeded` khi `trip_id` đã có. Màn chờ **luôn** hỏi một lần ở `deadline_at + 2 giây`, có SSE hay không. Khi mất SSE thì hỏi mỗi giây cho tới khi lệnh đóng. Luật 15 giây/10 giây của AD-19 chỉ áp cho các truy vấn khác.

### H8 — Trường Cước lọt qua schema nhúng

- **Đơn vị A (trips):** làm đúng AD-16: `TripDetailStaff` không có `fare`, còn `TripDetailAdmin` kế thừa và thêm `fare`. Danh sách dùng `TripListItemAdmin` có `fare`, vì Quản trị viên cần cột Cước.
- **Đơn vị B (fleet, chi tiết Xe FR-23 "lịch sử Chuyến"; accounts, hồ sơ Người thuê FR-31):** nhúng danh sách Chuyến bằng cách import schema danh sách sẵn có của `trips`, tức là bản Admin. Endpoint của B là `/staff/vehicles/<id>` với quyền `Perm.FLEET_VIEW`, nên nhân viên vận hành gọi được và nhận `fare`. AD-16 chỉ nêu một cặp schema làm ví dụ, không có luật chung cho mọi phản hồi.
- **AD liên quan:** AD-16, FR-53, NFR-09.
- **Đóng lỗ: siết lại AD-16.**

> **AD-16, thêm:** `core/permissions.py` có `MONEY_FIELDS = {"fare", "refund_amount", "revenue", "amount", "balance", "debt", "unlock_fee", "per_minute", "per_km"}`. Schema có trường thuộc tập này phải có tên kết thúc bằng `Admin`, và chỉ được dùng trong endpoint có `require(Perm.MONEY_VIEW)`. Riêng `/me/*` thì được dùng các trường tiền của chính Người thuê. Kiểm thử `tests/acceptance/test_fr53_money_fields.py` duyệt `/openapi.json`: với mọi endpoint `/staff/*` mà vai trò `operator` gọi được, duyệt đệ quy schema phản hồi và báo lỗi nếu gặp trường thuộc `MONEY_FIELDS`. Kiểm thử này chạy cả với payload SSE theo AD-34.

### H9 — Ba vùng đường dẫn mâu thuẫn bảng API; `/internal/*` lộ ra ngoài

- **Đơn vị A (core, middleware vùng):** làm đúng AD-16: `/api/v1/me/*` thì "chỉ Người thuê", nên vai trò khác nhận 403. Mọi đường dẫn ngoài `public`, `me`, `staff` thì đòi token.
- **Đơn vị B (các story theo bảng API):** đặt `POST /me/password` ("mọi vai trò có tài khoản"), `GET /me/permissions` (AD-16 nói menu web quản trị đọc từ đây), `/auth/*`, `/payments/vnpay/ipn`, `/payments/vnpay/return`, `/media/<khóa>`, `/stream`, `/health` và `/internal/mqtt/*`.
- **Kịch bản:** web quản trị không dựng được menu vì `/me/permissions` trả 403 cho nhân viên. Nhân viên không đổi được mật khẩu, nên FR-05 trượt. VNPay gọi IPN và nhận 401, nên FR-16 trượt sau 10 lần thử lại. Caddy (AD-29) proxy toàn bộ `/api`, nên `/api/v1/internal/mqtt/auth` mở ra Internet qua tunnel, trái với AD-6 "chỉ mở trong mạng Docker". Người ngoài có thể dò khóa bí mật thiết bị qua endpoint xác thực. Hai đơn vị đều làm đúng chữ.
- **AD liên quan:** AD-6, AD-16, AD-29, FR-05, FR-16.
- **Đóng lỗ: thay câu "chia ba vùng" của AD-16.**

> **AD-16, thay câu "Đường dẫn chia ba vùng":** Có sáu vùng, khai báo trong `core/permissions.ZONES`: `/api/v1/public/*` và `/api/v1/auth/*` (không cần token); `/api/v1/me/*` (mọi vai trò đã đăng nhập; endpoint chỉ dành cho Người thuê thì khai báo `require(Perm.RENTER)`; `/me/profile` (PATCH), `/me/password`, `/me/permissions` mở cho mọi vai trò); `/api/v1/staff/*` (operator, admin); `/api/v1/payments/vnpay/*` (không token, xác thực bằng chữ ký VNPay); `/api/v1/stream`, `/api/v1/media/*` (cần token, kiểm theo tài nguyên). Endpoint của EMQX **không** nằm dưới `/api`: nó chạy trên cổng riêng `api:8001` (một app FastAPI con trong cùng tiến trình), không publish ra host, Caddy không proxy tới, và mỗi yêu cầu phải có header `X-Internal-Token` khớp `.env`. Kiểm thử: `GET https://<tunnel>/api/v1/internal/...` trả 404.

### H10 — Ảnh đội mũ không gắn với lệnh mở khóa; ảnh không có Chuyến; quyền xem ảnh không có bảng tra

- **Đơn vị A (trips, `POST /me/helmet-checks`):** chấm ảnh, trả `{passed:true}`, lưu `trip_photo kind=helmet`. Nhưng D6 đặt `trip_photo` dưới `trip`, mà Chuyến chưa tồn tại lúc này. A cho `trip_id` NULL và thêm `renter_id`.
- **Đơn vị B (trips, `POST /me/unlocks`):** cần biết Người thuê đã qua bước mũ. Không AD nào nói cách liên kết, nên B kiểm "Người thuê có ảnh mũ đạt trong 10 phút gần nhất".
- **Kịch bản:** một ảnh mũ đạt dùng được cho mọi Xe đạp điện trong 10 phút, kể cả khi ảnh chụp lúc đứng cạnh một Xe khác. Story retention (AD-24) xóa ảnh theo Chuyến và gặp `trip_id` NULL: bên thì không bao giờ xóa, bên thì xóa ngay. `GET /media/<khóa>` (AD-24 "chủ Chuyến hoặc nhân viên") không biết khóa đó thuộc bảng nào. Ảnh Báo hỏng nằm trong `damage_report.media_keys` (mảng), ảnh trả xe và ảnh mũ trong `trip_photo`. Story media chỉ tra `trip_photo`, nên người báo hỏng không xem lại được ảnh của mình (FR-54 "xem lại nội dung đã gửi").
- **AD liên quan:** AD-20, AD-21, AD-24, FR-19, FR-48, FR-54, NFR-24.
- **Đóng lỗ: thêm vào AD-24 và AD-9.**

> **AD-24, thêm:** Bảng `media_object` (sở hữu: `core.media`; cột `key`, `owner_user_id`, `kind` (`helmet`, `return`, `damage`), `ref_table`, `ref_id`, `created_at`, `delete_after`, `deleted_at`) là nơi duy nhất trả lời "ai được xem ảnh này": chủ (`owner_user_id`) hoặc nhân viên. Mọi mô-đun lưu ảnh đều qua `core.media.put(tx, owner, kind, ref)`. `delete_after` tính lúc lưu (30 ngày, lấy từ `.env`). Khi Chuyến bị gắn Cờ vi phạm (`pending` hoặc `confirmed`; cờ `dismissed` thì không giữ) hoặc có khiếu nại, `trips` hoặc `wallet` gọi `core.media.hold(ref)` để đặt `delete_after = NULL`. Ngoại lệ này **chỉ** áp cho ảnh `return`. Ảnh `helmet` luôn xóa sau 30 ngày. Retention xóa tệp, giữ dòng với `deleted_at`, và `GET /media` trả 410 `MEDIA_EXPIRED`.
>
> **AD-9, thêm:** `POST /me/helmet-checks` nhận `vehicle_code` và trả `helmet_check_id` (hạn 5 phút, dùng một lần, gắn với Người thuê và Xe). `POST /me/unlocks` với Xe đạp điện bắt buộc có `helmet_check_id` hợp lệ và còn hạn, nếu không thì trả `UNLOCK_REFUSED{reasons:["HELMET_REQUIRED"]}`. Khi Chuyến được tạo, ảnh mũ được gắn `trip_id`.

### H11 — Sự kiện lái: tới muộn, bị đếm đôi, trọng số chép hai chỗ

- **Đơn vị A (fleet, nhận bản tin):** gắn `trip_id` cho Sự kiện lái bằng Chuyến đang mở **lúc nhận** bản tin.
- **Đơn vị B (trips, tính Điểm lái):** theo AD-9, tính ngay khi lệnh khóa được xác nhận.
- **Kịch bản 1:** Người thuê phanh gấp lúc tới Bãi xe rồi bấm kết thúc. Sự kiện nằm trong hàng đợi của thiết bị và đi "kèm bản tin kế tiếp" (AD-6). Sau khi khóa, chu kỳ chuyển sang 5 phút (FR-39), nên sự kiện tới sau khi Điểm lái đã tính, được gắn `trip_id = NULL` và rơi khỏi điểm. Kịch bản FR-52 "2 phanh gấp + 1 tăng tốc gấp → 79" sẽ lúc đạt lúc không, tùy vị trí sự kiện cuối.
- **Kịch bản 2:** QoS 1 giao lại một bản tin, nên `events` bị chèn hai lần. Hai lần phanh thành bốn và điểm ra 63.
- **Kịch bản 3:** D4 có `driving_event.weight_used`, D6 có `trip.score_weights`. Story fleet ghi `weight_used` lúc nhận sự kiện (đọc cấu hình lúc đó). Story trips chép `score_weights` lúc kết thúc. Quản trị viên đổi trọng số giữa Chuyến, nên danh sách sự kiện hiện mức trừ 8 mà điểm tổng lại tính theo 10. AD-18 không nói chép lúc bắt đầu hay lúc kết thúc. FR-55 nói "từ lần tính kế tiếp", AD-13 thì chép Bảng giá lúc mở khóa.
- **AD liên quan:** AD-6, AD-11, AD-18, FR-52, FR-55.
- **Đóng lỗ: siết lại AD-6, AD-11 và AD-18.**

> **AD-6, thêm vào hợp đồng:** Mỗi phần tử `events` có `eid` (số tăng dần của thiết bị). Server có UNIQUE (`vehicle_id`, `eid`) và bỏ bản trùng. Bản tin có `seq` tăng dần; bản tin có `seq` hoặc `ts` nhỏ hơn bản đã nhận vẫn được lưu nhưng không dùng để cộng km hay cập nhật `last_location`. Khi nhận `cmd` khóa, thiết bị gửi kèm **trong `ack`** mảng `events` còn trong hàng đợi.
>
> **AD-11, thêm:** Sự kiện lái được gắn vào Chuyến theo `ts` thuộc [`started_at`, `ended_at`], không theo lúc nhận. Điểm lái tính ở `trips.on_lock_confirmed` sau khi đã ghi các sự kiện kèm trong ack.
>
> **AD-18, thêm:** Trọng số Điểm lái và tốc độ giới hạn được chép lên Chuyến **lúc tạo Chuyến** (`trip.score_weights`, `trip.speed_limit_kmh`), cùng thời điểm với `tariff_id`. Bỏ cột `driving_event.weight_used`; mức trừ hiển thị lấy từ `trip.score_weights`. Ví dụ kiểm chứng FR-55: Chuyến bắt đầu sau khi đổi trọng số thì được 90 điểm.

### H12 — Seed lịch sử đi qua service miền: lũ sự kiện, Cảnh báo, thông báo; đồng hồ giả toàn cục

- **Đơn vị A (tooling, `cli seed-history`):** làm đúng AD-30: đi qua service miền với đồng hồ giả. Theo AD-9, Chuyến chỉ được tạo khi có `command_succeeded`, nên A gọi `fleet.handle_ack` giả cho từng Chuyến và `fleet.ingest_telemetry` cho từng điểm lộ trình.
- **Đơn vị B (fleet, maintenance, support):** theo AD-10, mỗi bản tin kiểm "di chuyển khi không có Chuyến" và "ra Vùng hoạt động". Theo FR-20, mỗi Chuyến kết thúc thì `support.notify()`.
- **Kịch bản:** sau khi seed, hàng việc có vài trăm Cảnh báo `mới` với `opened_at` từ tháng trước, và mỗi Người thuê mẫu có khoảng 30 thông báo chưa đọc. Nếu `api` chạy seed lúc khởi động (AD-29 "seed nếu CSDL trống") và `core.clock` là biến toàn cục, thì `commands.expire` dùng đồng hồ giả của seed và đóng nhầm mọi lệnh thật. Cờ `is_seed` chỉ có trên `trip`, nên `wallet_txn`, `telemetry`, `alert`, `notification` và `damage_report` mẫu không lọc được. Nạp tiền mẫu dùng khóa `vnp:<TxnRef>` giả. Nếu bộ sinh `TxnRef` thật cũng là số tăng dần, một lần nạp thật trùng khóa với lần nạp mẫu, và AD-12 "trùng khóa thì trả lại giao dịch cũ" làm tiền thật không được cộng trong khi VNPay vẫn nhận "đã xác nhận".
- **AD liên quan:** AD-10, AD-12, AD-23, AD-29, AD-30, Conventions "Thời gian".
- **Đóng lỗ: thêm vào AD-30 và Conventions.**

> **AD-30, thêm:** Seed chạy trong một `SeedContext` (contextvar) với ba hiệu ứng: (1) `core.clock.now()` trả đồng hồ giả **chỉ trong context đó**, vì đồng hồ là contextvar chứ không phải biến toàn cục; (2) outbox và bus bỏ qua mọi sự kiện, `support.notify()` không ghi gì, còn `fleet.open_alert()` chỉ ghi Cảnh báo với `status = đã xử lý` cho mục đích huấn luyện ML; (3) mọi bảng mà seed ghi đều có cột `is_seed boolean default false`: `trip`, `wallet_txn`, `payment_order`, `telemetry`, `driving_event`, `damage_report`, `alert`, `maintenance_period`, `vehicle_status_history`, `user_account`. Lệnh mẫu đi qua `fleet.simulate_confirmed_command()`, hàm chỉ tồn tại khi có `SeedContext`. Khóa idempotency của seed dùng tiền tố `seed:`. `vnp_TxnRef` thật sinh từ uuid của `payment_order`. `api` lúc khởi động chỉ chạy `seed-catalog`, không chạy `seed-history`. `seed-history` là lệnh tay, chạy khi `api` đã tắt các job (`JOBS_ENABLED=false`).

### H13 — Backend tự xác thực MQTT qua HTTP của chính mình; Trình giả lập không có khóa bí mật

- **Đơn vị A (infra/emqx):** làm đúng AD-6: EMQX xác thực **mọi** CONNECT bằng HTTP tới backend.
- **Đơn vị B (`main.py` lifespan):** làm đúng AD-1: khởi động bộ nhận MQTT trong `lifespan` và `await client.connect()`.
- **Kịch bản 1:** uvicorn chỉ nhận HTTP sau khi `lifespan` startup xong, nên EMQX gọi `/internal/mqtt/auth` và bị timeout. Backend không kết nối được broker, `lifespan` treo hoặc lỗi, và `docker compose up` không bao giờ lên. AD-30 có "tài khoản dịch vụ của backend" và client điều khiển của Trình giả lập (nhận `sim/control/*`), nhưng không nói chúng được xác thực ở đâu.
- **Kịch bản 2:** AD-6 chỉ lưu bản băm của khóa bí mật thiết bị, hiện một lần lúc thêm Xe. Trình giả lập (không import backend) cần khóa bản gốc của 50 Xe và không có đường nào lấy. Khi Quản trị viên thêm Xe mới để kiểm FR-28 ("QR của Xe mới quét được bằng app"), Trình giả lập không biết Xe đó, nên lệnh mở không có ai trả ack, mở khóa thất bại, và FR-28 trượt ngay trong buổi demo.
- **Kịch bản 3 (QR):** QR mở `/app/x/<mã xe>` (AD-25). Story fleet in QR với URL tuyệt đối gồm hostname tunnel. Tunnel nhanh đổi hostname mỗi lần chạy, nên QR đã in hết dùng. D2 có thêm `qr_token` mà không ai nói dùng để làm gì.
- **AD liên quan:** AD-1, AD-6, AD-25, AD-29, AD-30, FR-09, FR-28.
- **Đóng lỗ: siết lại AD-6 và AD-30.**

> **AD-6, thêm:** EMQX có chuỗi authn hai bước: (1) built-in database cho tài khoản dịch vụ `svc-api` và `svc-sim-control` (mật khẩu trong `.env`, nạp qua `infra/emqx/bootstrap`); (2) HTTP tới backend cho Mã thiết bị. Backend kết nối MQTT trong một tác vụ nền có thử lại, không chặn `lifespan`. ACL: `svc-api` publish `v1/dev/+/cmd` và `sim/control/#`, subscribe `v1/dev/+/telemetry|ack`; `svc-sim-control` chỉ subscribe `sim/control/#`. Mã QR chỉ chứa mã xe dạng `UEHX:N-05` (app quét trong màn quét); bỏ cột `qr_token`. Khi mở bằng camera hệ thống thì dùng link tương đối `/app/x/N-05` in kèm tên miền cố định của tunnel có tên (named tunnel).
>
> **AD-30, thêm:** Ở môi trường `dev`, `test`, `demo`, khóa bí mật thiết bị được dẫn xuất `HMAC-SHA256(SIM_DEVICE_MASTER_KEY, device_code)`. Backend dùng hàm này khi tạo Xe nếu `SIM_ENABLED=true`, và Trình giả lập tự tính được. Xe thật (sau này) dùng khóa ngẫu nhiên. Khi tạo Xe, `fleet` phát `fleet.vehicle_added`, và `simcontrol` publish `sim/control/spawn {device_code, vehicle_type, station}`, nên Trình giả lập bật một Xe ảo mới trong ≤ 5 giây.

### H14 — Cảnh 3D: hai phép chiếu, Bãi xe nướng vào GLB

- **Đơn vị A (`tools/models`, Node, chạy lúc build):** dựng Cơ sở N từ OSM. AD-27 nói `geoToScene` nằm ở `web/src/three/geo.ts`, mà A là workspace khác, nên A tự viết phép chiếu (Web Mercator theo mét, gốc ở góc khung bao) và xuất GLB. AD-28 liệt kê "Cơ sở N, bãi" trong danh sách mô hình sinh lúc build, nên A nướng luôn Bãi xe và Dock sạc theo tọa độ seed.
- **Đơn vị B (`web/src/three/monitor`):** đặt Xe bằng `geoToScene` (mặt phẳng tiếp tuyến, gốc ở tâm Cơ sở N). Hệ trục chưa ghi: B cho Bắc là +z, A cho Bắc là −z.
- **Kịch bản:** Mercator ở vĩ độ 10,7° phóng khoảng 1,8%, cộng với gốc lệch, nên trong khuôn viên 600 m Xe lệch khỏi tòa nhà 10–20 m. Nếu hai trục ngược nhau thì cảnh bị lật gương. Quản trị viên dời một Bãi xe (FR-29) thì bản đồ 2D đổi còn cảnh 3D vẫn ở chỗ cũ, nên nhịp 6 của trang mở đầu (căn 3D khớp MapLibre) lệch. Thêm vào đó, `InstancedMesh` theo Loại xe trả `instanceId`. Nếu mảng instance dựng lại theo thứ tự thay đổi mỗi khi có Xe mới, bấm vào một Xe có thể mở panel của Xe khác, rồi nhân viên khóa nhầm Xe (FR-46).
- **AD liên quan:** AD-27, AD-28, FR-29, FR-46.
- **Đóng lỗ: siết lại AD-27 và AD-28.**

> **AD-27, thêm:** `geoToScene`, `sceneToGeo` và hằng `ORIGIN_N = {lon, lat}` nằm trong gói workspace `packages/geo` (TypeScript thuần), dùng chung cho `web/` và `tools/models/`. Hệ trục: +x là Đông, +y là lên, −z là Bắc (three.js tay phải); 1 đơn vị = 1 m. `packages/geo/test/fixtures.json` có 5 điểm mốc (cổng chính, góc các tòa) với tọa độ cảnh kỳ vọng; kiểm thử chạy cho cả hai workspace.
>
> **AD-28, thêm:** GLB chỉ chứa hình học tĩnh không có trong danh mục: tòa nhà, đường, nền, cây. Bãi xe, Dock sạc và vùng được vẽ lúc chạy từ API danh mục bằng `geoToScene`, dùng mesh chung `station.glb`. Mỗi `InstancedMesh` giữ mảng `instanceIndex → vehicle_id` trong store Zustand và chỉ thêm vào cuối mảng. Panel mở ra luôn hiện mã xe ở tiêu đề, và bước hỏi lại của lệnh khóa nhắc lại mã xe.

---

## Medium

### M1 — `started_at` và `ended_at` lấy giờ thiết bị hay giờ server

- **A (trips):** "lúc xe xác nhận" = `ack.ts` (giờ thiết bị). **B (fleet):** `acked_at` = lúc server nhận. Giờ Trình giả lập lệch vài giây, nên số phút làm tròn lên có thể nhảy một phút và lệch với số tính tay của FR-13.
- **AD:** AD-8, AD-9, AD-13.
- **Đóng:** *Conventions, Thời gian, thêm:* "Mọi mốc nghiệp vụ (`started_at`, `ended_at`, `acked_at`, `last_seen_at`, hạn lệnh) là giờ server lúc nhận (`core.clock.now()`). `ts` của thiết bị chỉ lưu ở `device_ts`, dùng để sắp thứ tự sự kiện và bản tin."

### M2 — Kiểm vị trí lúc kết thúc: GPS điện thoại hay GPS Xe; Bãi xe chồng bán kính; số lần chụp khi khóa thất bại

- **A (frontend):** gửi GPS điện thoại, vì FR-47 ghi "GPS phải nằm trong bán kính". **B (trips):** dùng `vehicle.last_location`, vì FR-13 ghi "Xe ở trong bán kính". Hai Bãi xe chồng bán kính: B chọn bãi gần nhất, trong khi Xe vẫn nằm trong bán kính bãi điểm đến, nên tính km thực tế dù đi đúng tuyến. Khóa thất bại rồi Người thuê thử lại: story ảnh đếm lần chụp theo Chuyến (đã hết 3 lần, không cho chụp), story khác đếm theo lượt kết thúc.
- **AD:** AD-9, AD-5.
- **Đóng:** *AD-9, thêm:* "Kiểm vị trí dùng `vehicle.last_location` có `last_seen_at` ≤ 20 giây (nếu cũ hơn thì gửi lệnh `beep` để Xe báo vị trí, hoặc từ chối với `LOCATION_STALE`). GPS điện thoại chỉ để chỉ đường. Nếu Xe nằm trong bán kính Bãi xe điểm đến thì `end_station_id` là bãi đó, còn không thì là bãi gần nhất có Xe nằm trong bán kính. Số lần chụp đếm theo Chuyến, tối đa 3. Đã có 3 ảnh thì lần kết thúc sau bỏ bước ảnh, giữ kết quả cờ cũ."

### M3 — Cảnh báo không có enum loại và mức; nguồn "đổ xe" có hai; "di chuyển khi không có Chuyến" chưa định nghĩa

- **A (fleet):** đặt loại `low_battery`, `offline`, `moved_without_trip`, `out_of_zone`. **B (ml):** đặt mọi bất thường là `anomaly`, mức là số thực 0–1. Khóa gộp `<xe>:anomaly` gộp "đổ xe" với "hao pin bất thường". Sự kiện `fall` thiết bị gửi khi Xe đang đỗ không thuộc Chuyến nào: bên thì mở Cảnh báo, bên thì bỏ. GPS trôi 15 m của Xe đỗ cũng sinh Cảnh báo "bị trộm". Lệnh mở từ xa của nhân viên để dời Xe cũng sinh Cảnh báo.
- **AD:** AD-10, Conventions (từ điển thiếu).
- **Đóng:** *Từ điển, thêm:* `alert_kind` (`low_battery`, `offline`, `moved_without_trip`, `out_of_zone`, `fall`, `abnormal_route`, `abnormal_battery_drain`, `unexpected_unlock`), `alert_severity` (`low`, `medium`, `high`), `alert_source` (`threshold`, `device`, `ml`). *AD-10, thêm:* "`fall` do thiết bị gửi khi không có Chuyến thì mở Cảnh báo `fall` nguồn `device`; Isolation Forest cũng mở `fall` nguồn `ml`, chung khóa gộp. `moved_without_trip` = Xe `locked`, không có Chuyến, không có lệnh mở từ xa trong 10 phút, và cách vị trí đỗ tham chiếu (lưu lúc khóa) > 50 m, hoặc 2 bản tin liên tiếp có `speed_kmh` > 3. Cảnh báo không tự đóng khi hết điều kiện; nó ghi `cleared_at` để nhân viên biết."

### M4 — Kết quả AI chạy nền ghi đè lựa chọn của nhân viên; tác vụ nền mất khi khởi động lại

- **A (maintenance):** AD-21 "ban đầu chép từ `ai_*`", nên khi AI trả về thì chép `category` và `severity`. **B (UC33):** nhân viên sửa phiếu trước khi AI trả, vì AI được tới 10 giây. Khi AI trả sau đó, A ghi đè lựa chọn của người và tự chuyển Xe sang bảo trì theo mức AI. Tác vụ nền chạy bằng `asyncio.create_task` mất khi tiến trình khởi động lại, nên phiếu kẹt ở "đang phân loại" mãi. `alerts.scan` gộp ngưỡng và Isolation Forest trong một job: lần chạy đầu chưa có mô hình thì lỗi, nên cả bốn ngưỡng cũng không chạy.
- **AD:** AD-20, AD-21, AD-22, AD-23.
- **Đóng:** *AD-21, thêm:* "Chép từ `ai_*` sang cột chính thức bằng `UPDATE … WHERE classified_by IS NULL`. Người đã sửa thì AI chỉ ghi `ai_*`, và tự chuyển bảo trì chỉ chạy khi chép thành công. Mỗi bảng có `ai_status` (`pending`, `done`, `failed`, `timeout`). Việc AI nền đi qua outbox (AD-33), và job `ai.sweep` (1 phút) đặt `timeout` cho dòng `pending` quá 30 giây." *AD-10, thêm:* "Phần ngưỡng và phần chấm ML là hai bước bọc lỗi riêng. Chưa có `model_run` thành công thì bỏ bước ML và ghi log."

### M5 — "Lần chạy mới nhất" chưa xong; đổi tên Nhóm hành vi mất sau lần chạy lại

- **A (ml):** ghi `failure_risk` dần trong lúc chạy. **B (màn FR-49):** đọc `MAX(run_id)` và hiện danh sách dở dang. Quản trị viên đổi tên nhóm (FR-51), job hằng tuần tạo cụm mới, nên tên vừa đổi mất.
- **AD:** AD-22.
- **Đóng:** *AD-22, thêm:* "`model_run.status` (`running`, `succeeded`, `failed`). Màn hình đọc lần `succeeded` mới nhất. FR-51: lần chạy mới khớp cụm với lần trước bằng tâm cụm gần nhất (Hungarian trên khoảng cách đã chuẩn hóa) và giữ `name` do người đặt nếu khoảng cách dưới ngưỡng; còn lại thì dùng `suggested_name`."

### M6 — Thông báo trùng: số dư thấp, yêu cầu trả xe

- **A (wallet):** phát "số dư dưới mức tối thiểu" sau mọi lần trừ tiền. **B (trips, UC15):** cũng phát sau khi trừ cước. Báo hỏng nặng thì AI và nhân viên đều có thể nâng mức, nên "yêu cầu trả xe" phát hai lần. Kiểm chứng FR-20 "mỗi tình huống sinh đúng một thông báo" trượt.
- **AD:** AD-2 (`support.notify`).
- **Đóng:** *AD-2, thêm:* "`support.notify(tx, recipient, kind, ref, payload)` có UNIQUE (`recipient_id`, `kind`, `ref`). Gọi trùng thì bỏ qua. Bảng chủ của từng loại: Chuyến kết thúc và nhắc 80% thuộc `trips`; số dư thấp thuộc `wallet` (ref = `wallet_txn.id`, chỉ phát khi `balance` đi từ ≥ 10.000đ xuống < 10.000đ); Báo hỏng xong và yêu cầu trả xe thuộc `maintenance` (ref = `damage_report.id`); kết quả khiếu nại thuộc `wallet`."

### M7 — Nhật ký thao tác không có thao tác của Nhân viên vận hành

- **A (fleet, maintenance):** AD-17 chỉ liệt kê thao tác tiền, giá, tài khoản, cấu hình, danh mục, nên lệnh từ xa, bảo trì, xét Cờ vi phạm và đóng Cảnh báo không ghi nhật ký. **B (màn FR-38):** "nhật ký của Nhân viên vận hành, lọc theo người", nhưng lọc một nhân viên vận hành thì danh sách trống.
- **AD:** AD-17, FR-38.
- **Đóng:** *AD-17, thêm vào danh sách:* "Lệnh xe từ xa, vào/ra bảo trì, xét Cờ vi phạm, nhận việc và đóng Cảnh báo, sửa loại/mức Báo hỏng, đổi tên Nhóm hành vi, chạy lại mô hình, kịch bản Trình giả lập."

### M8 — Xóa danh mục: xóa cứng hay xóa mềm

- **A (fleet, UC36 xóa Xe):** `DELETE FROM vehicle`. Với khóa ngoại `ON DELETE CASCADE` (người đặt để "xóa được"), lịch sử Chuyến, Giao dịch liên quan và doanh thu biến mất. **B (reports):** số liệu FR-36 thay đổi sau khi xóa. Bãi xe đã có Chuyến tham chiếu ở `end_station_id` hoặc là điểm đến của một Chuyến đang chạy cũng gặp chuyện tương tự.
- **AD:** AD-2, AD-13.
- **Đóng:** *Conventions, thêm dòng:* "Xóa danh mục (Xe, Bãi xe, vùng, Bảng giá, tài khoản) là xóa mềm (`retired_at`). Khóa ngoại tới bảng danh mục luôn là `ON DELETE RESTRICT`. Danh sách mặc định ẩn dòng đã xóa, còn báo cáo và lịch sử vẫn đọc được."

### M9 — Phân trang mặc định cắt bản đồ

- **A (core, helper danh sách):** theo Conventions, mọi danh sách có `page_size` mặc định 20, tối đa 50. **B (discovery, fleet):** `GET /public/map`, `GET /staff/fleet` trả toàn đội. Nếu B dùng helper của A thì bản đồ chỉ hiện 20 Xe, và cảnh 3D 50 Xe (NFR-23) chỉ thấy 20.
- **AD:** Conventions JSON API, NFR-11.
- **Đóng:** *Conventions JSON API, thêm:* "Endpoint ảnh chụp (`/public/map`, `/staff/fleet`, `/staff/zones`, `/staff/stations`) trả `{ items, as_of }` không phân trang, tối đa 500 phần tử. Endpoint danh sách mới phân trang."

### M10 — Cờ vi phạm: ghi vào hồ sơ ở đâu, endpoint của ai, "bị gắn cờ" là gì

- **A (accounts):** thêm cột `user_account.violation_count`, để `trips` gọi `accounts.increment_violation()` khi xác nhận. **B (UC06):** đếm Chuyến có `violation_status = confirmed`. Bỏ cờ sau khi đã xác nhận thì A không giảm. AD-2 ghi `maintenance` gọi `trips.review_violation()`, trong khi bảng API đặt `/staff/trips/<id>/violation-review` dưới nhóm Chuyến, nên hai người dựng hai endpoint. Chưa có luật cho chuyển `confirmed` thành `dismissed`.
- **AD:** AD-2, AD-21, FR-31, FR-47.
- **Đóng:** *AD-2, thay câu cờ vi phạm:* "Router và service xét cờ đều ở `trips` (`/staff/trips/<id>/violation-review`); `maintenance` không có endpoint xét cờ. Vi phạm trong hồ sơ là giá trị suy ra (đếm `trip.violation_status = confirmed`), không lưu ở `accounts`. Chuyển trạng thái: chỉ `pending` sang `confirmed` hoặc `dismissed`. Sửa lại thì Quản trị viên làm, có ghi nhật ký."

### M11 — Bộ lọc bước nhảy km dùng nhầm tốc độ giới hạn FR-55

- **A (trips, AD-11):** "bỏ bước nhảy vô lý theo tốc độ tối đa của Loại xe", và lấy tốc độ giới hạn từ cấu hình FR-55, vì đó là số duy nhất có tên "tốc độ của Loại xe". **B (FR-52):** dùng cùng số đó để bắt quá tốc độ. Kết quả là mọi đoạn quá tốc độ bị bỏ khỏi km, nên Cước giảm đúng lúc Người thuê chạy ẩu.
- **AD:** AD-11, AD-18.
- **Đóng:** *AD-11, thêm:* "Bộ lọc bước nhảy dùng `MAX_PLAUSIBLE_SPEED_KMH` theo Loại xe ở `.env` (mặc định 60, 45, 40), không phải tốc độ giới hạn của FR-55."

### M12 — Ví: ai tạo, khóa thủ công sinh lúc nào, trùng khóa khác số tiền

- **A (accounts):** tạo `user_account` lúc đăng ký, nhưng không được INSERT `wallet` (AD-2). **B (wallet):** chờ ví tồn tại, nên `GET /me/wallet` của Người thuê mới trả 404 và kiểm FR-10 lỗi 500. `manual:<uuid do client sinh>`: frontend sinh uuid mỗi lần bấm, nên bấm hai lần thành hai lần nạp. Cùng khóa mà khác số tiền thì AD-12 vẫn "trả lại giao dịch cũ" và không báo gì.
- **AD:** AD-2, AD-12.
- **Đóng:** *AD-12, thêm:* "`accounts.activate()` gọi `wallet.open_wallet(tx, user_id)` trong cùng giao dịch kích hoạt; chỉ Người thuê có ví. Uuid của thao tác thủ công sinh **khi mở form** và giữ qua các lần gửi lại. Trùng khóa mà khác `amount` hoặc `wallet_id` thì trả 409 `IDEMPOTENCY_CONFLICT`. Không có giao dịch trừ thủ công; sửa sai bằng một dòng `manual_reversal` có lý do, trỏ `reverses_txn_id`, và chỉ đảo được đúng dòng thủ công đó."

### M13 — SSE không thu hồi khi đổi mật khẩu hoặc vô hiệu hóa; nhiều tab

- **A (core/sse):** kiểm token lúc mở luồng. **B (accounts):** vô hiệu hóa nhân viên và tăng `token_version`. Luồng SSE đã mở vẫn đẩy vị trí đội xe cho tài khoản đã bị vô hiệu cho tới khi người đó đóng tab. AD-19 ghi "đúng một luồng mỗi phiên", trong khi mở `/app` và `/admin` ở hai tab là hai luồng.
- **AD:** AD-15, AD-19.
- **Đóng:** *AD-19, thêm:* "Hub kiểm lại `token_version` mỗi 60 giây và khi có sự kiện `accounts.token_revoked`, đóng luồng nếu sai. 'Một luồng' nghĩa là một luồng mỗi tab, tối đa 3 luồng mỗi tài khoản; luồng thứ tư đẩy luồng cũ nhất ra."

### M14 — Endpoint không có mô-đun chủ

- `/staff/work-queue` (gộp Cảnh báo, Báo hỏng, Cờ vi phạm), `/media/<khóa>`, `/stream`, `/me/cases` (gộp hai nguồn, phân trang chung). Hai người cùng dựng hàng việc ở `fleet` và ở `reports`. `/me/cases` gộp hai danh sách đã phân trang riêng nên trang 2 sai thứ tự.
- **AD:** AD-2, bảng API.
- **Đóng:** *Bảng API, thêm cột "Mô-đun":* `work-queue` thuộc `reports` (chỉ đọc, SELECT thẳng theo AD-2); `media` thuộc `core.media`; `stream` thuộc `core.sse`; `cases` thuộc `support`, gọi `wallet.list_my_complaints(since, limit)` và `maintenance.list_my_reports(since, limit)` theo con trỏ thời gian, gộp và cắt ở `support`.

### M15 — Tuyến gợi ý: cache của `discovery` bị bỏ qua; tuyến lúc ước tính khác tuyến lúc mở

- **A (discovery):** sở hữu `route_cache`. **B (trips, đổi điểm đến):** gọi thẳng port `routing`, vì AD-31 cho phép, nên có hai đường gọi ORS, một qua cache, một không, và hạn mức 40 lượt/phút dễ cạn. Tuyến lúc ước tính (vị trí Xe lúc xem) khác tuyến lúc mở khóa, nên Cước ước tính khác Cước chốt dù đi đúng tuyến.
- **AD:** AD-2, AD-31, FR-11.
- **Đóng:** *AD-31, thêm:* "Chỉ `discovery.get_route(tx, origin, dest)` gọi port `routing`; mọi mô-đun khác gọi hàm này. `unlock_intent` (H4) dùng lại tuyến của lần ước tính gần nhất (≤ 10 phút, điểm đi lệch ≤ 30 m) thay vì gọi lại."

### M16 — `discovery` "chỉ đọc" nhưng không được SELECT bảng người khác

- **A (discovery, FR-07):** cần "sẵn sàng và không có Báo hỏng nặng", và AD-2 chỉ cho `reports`, `ml` SELECT thẳng, nên A gọi `maintenance.has_open_heavy()` cho từng Xe: N+1 truy vấn, và `/public/map` chậm. **B:** thấy chậm thì JOIN thẳng `damage_report`, vi phạm AD-2.
- **Đóng:** gộp vào H2: "`fleet.list_rentable()` trả danh sách Xe cho thuê được trong một truy vấn. Heavy damage đã nằm trong `maintenance_period`, nên `discovery` chỉ gọi hàm này."

---

## Low

- **L1 — Ngưỡng pin 20% nằm ở ba chỗ** (status `low_battery` AD-7, FR-10, Cảnh báo FR-27). *Đóng:* hằng `LOW_BATTERY_PCT` trong `core/config.py`, ba nơi import cùng hằng.
- **L2 — Bản tin không có hướng (`heading`).** Story 3D tự suy hướng từ hai điểm, nên Xe đỗ xoay lung tung vì GPS trôi. Story 2D hiện vị trí thô còn 3D nội suy trễ một chu kỳ, nên chuyển 2D/3D thấy Xe nhảy chỗ. *Đóng:* thêm `heading_deg` tùy chọn vào bản tin v1. Khi `speed_kmh < 2` thì giữ hướng cũ. Cả 2D và 3D cùng hiện vị trí nội suy từ store chung, với độ trễ hiển thị tối đa 2 giây.
- **L3 — Adapter VNPay giả cộng tiền thẳng, và `vnp_Amount` nhân 100.** Bản giả gọi `wallet.apply_txn` trực tiếp, nên đường IPN không được chạy khi demo không có tunnel. Story IPN so `vnp_Amount` (đã nhân 100 theo quy ước VNPay) với `payment_order.amount` (đồng), nên mọi IPN bị từ chối. *Đóng:* AD-14 thêm: "Adapter giả ký và gọi đúng handler IPN. Adapter thật chia `vnp_Amount` cho 100 ở biên, phần còn lại của mã chỉ thấy đồng."
- **L4 — Chatbot "hỏi số dư của người khác".** Story chatbot tin vào việc cô lập dữ liệu, nhưng mô hình có thể bịa một con số cho "số dư của Nam", nên kiểm chứng NFR-19 "bị từ chối" trượt. *Đóng:* AD-20 thêm: "Prompt hệ thống bắt mô hình từ chối mọi câu hỏi về người khác. Bộ 10 câu thử về người khác nằm trong `ml/eval`. Không dùng bộ lọc từ khóa trước khi gọi AI."
- **L5 — Hồ sơ demo có rút ngắn 30 giây của Lệnh xe không.** *Đóng:* AD-8 ghi rõ: "30 giây là hằng của hợp đồng, không đổi theo hồ sơ."
- **L6 — Khiếu nại lại sau khi bị từ chối.** ER `trip ||--o| complaint` cấm khiếu nại thứ hai. *Đóng:* chốt một khiếu nại mỗi Chuyến; màn khiếu nại của Chuyến đã bị từ chối hiện kết quả và không cho gửi lại.
- **L7 — `ack.ok = false`.** Một story coi là thành công (vì có ack), story khác coi là thất bại. *Đóng:* AD-8 thêm: "`ok = false` là thất bại ngay, ghi `failure_reason` thiết bị gửi."
- **L8 — JWT hết hạn 8 giờ giữa Chuyến.** *Đóng:* khi có Chuyến đang mở, mỗi lần gọi `/me/trips/current` cấp lại cookie nếu token còn dưới 1 giờ.
- **L9 — Phiên bản prompt "ghi vào kết quả" nhưng mô hình dữ liệu không có cột.** *Đóng:* thêm `ai_prompt_version`, `ai_model` vào mọi bảng có `ai_*`.

---

## Tóm tắt các đoạn cần dán vào spine

| Loại | Vị trí | Mục |
| --- | --- | --- |
| AD mới | AD-33 Xác nhận lệnh của Chuyến đồng bộ, outbox cho phần còn lại | C1 |
| AD mới | AD-34 Sự kiện thời gian thực có schema, chiếu theo vai trò | H7 |
| Siết Rule | AD-6 (`expires_at` trong `cmd`, `eid`/`seq`, sự kiện kèm ack, chuỗi authn EMQX, QR) | C4, H11, H13 |
| Siết Rule | AD-7 (lệnh chờ là sự kiện gốc, nguồn bảo trì, thứ tự ưu tiên, `status_tick`, `is_rentable`) | C3, H2, H3, M16 |
| Siết Rule | AD-8 (unique index, UPDATE có điều kiện, khóa bù trừ, `ok=false`, 30 giây cố định) | C3, C4, C7, L5, L7 |
| Siết Rule | AD-9 (`unlock_intent`, `helmet_check_id`, purpose khớp, khóa từ xa giữa Chuyến, vị trí) | H1, H4, H10, M2 |
| Siết Rule | AD-11, AD-13 (làm tròn, tuyến tính cước cố định, Bảng giá bất biến, doanh thu, `live_tick`) | H4, H5, H6, M11 |
| Siết Rule | AD-12 (ba cột số, mọi khoản cộng trả nợ trước, trần hoàn, mở ví, xung đột khóa) | C5, M12 |
| Siết Rule | AD-15 (Khóa tài khoản không thu hồi token) | C6 |
| Siết Rule | AD-16 (sáu vùng, cổng nội bộ riêng, `MONEY_FIELDS` + kiểm thử) | H8, H9 |
| Siết Rule | AD-18 (hồ sơ demo chỉ đổi mặc định, ràng buộc chéo chu kỳ, chép trọng số lúc tạo Chuyến) | H3, H11 |
| Siết Rule | AD-24 (`media_object`, giữ ảnh trả xe, xóa tệp giữ dòng) | H10 |
| Siết Rule | AD-27, AD-28 (`packages/geo`, hệ trục, Bãi xe vẽ lúc chạy, ánh xạ instance) | H14 |
| Siết Rule | AD-30 (`SeedContext`, `is_seed` rộng, khóa `seed:`, khóa dẫn xuất, spawn) | H12, H13 |
| Conventions | Giao dịch ở điểm vào; giờ nghiệp vụ là giờ server; xóa mềm; endpoint ảnh chụp | C2, M1, M8, M9 |
| Từ điển | `alert_kind`, `alert_severity`, `alert_source` | M3 |
