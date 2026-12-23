---
name: 'Hệ thống chia sẻ xe hai bánh UEH'
type: architecture-spine
purpose: build-substrate
altitude: feature
paradigm: 'Modular monolith một tiến trình, phân lớp trong từng mô-đun, ports & adapters ở biên'
scope: 'Toàn hệ thống: backend API, PWA (trang mở đầu và app người thuê), web quản trị, giám sát 3D Cơ sở N, Trình giả lập IoT, 5 tính năng gọi mô hình ngôn ngữ và 5 mô hình học máy'
status: final
created: '2026-11-28'
updated: '2026-12-13'
binds: [FR-01..FR-55, NFR-01..NFR-24, UC01..UC49, D1..D18]
sources:
  - ../../prds/prd-ueh-escooter-sharing-2026-11-03/prd.md
  - ../../prds/prd-ueh-escooter-sharing-2026-11-03/addendum.md
  - ../../ux-designs/ux-ueh-escooter-sharing-2026-11-04/DESIGN.md
  - ../../ux-designs/ux-ueh-escooter-sharing-2026-11-04/EXPERIENCE.md
  - ../../ux-designs/ux-ueh-escooter-sharing-2026-11-04/gate1-ux-open.md
  - ../../ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo4/research-3d.md
  - ../../../../docs/uml/src/uc-model.md
  - ../../../../docs/dfd/src/model.py
  - ../../../../README.md
companions:
  - ../../gate2-architecture-questions.md
---

# Architecture Spine — Hệ thống chia sẻ xe hai bánh UEH

Tài liệu này là hợp đồng nhất quán cho mọi phần được dựng riêng: backend, app người thuê, web quản trị, cảnh 3D, Trình giả lập và các mô hình AI. Mỗi quyết định là một `AD-n` có mã cố định. Thuật ngữ viết hoa (Xe, Bãi xe, Chuyến, Lệnh xe…) dùng đúng theo PRD §3.

**Cách đọc nhãn.** `[ADOPTED]` là điều đã chốt từ trước (PRD, UX, khung DATN) và chỉ được ghi lại. `[CỔNG 2]` là quyết định đang chờ người làm đồ án chọn ở `gate2-architecture-questions.md`; trong lúc chờ, bản dựng theo khuyến nghị đã ghi. `[ASSUMPTION]` là suy luận chưa được xác nhận, gom lại ở mục Câu hỏi mở. Lý do đầy đủ và lịch sử quyết định nằm ở `.memlog.md` cùng thư mục.

## Design Paradigm

**Modular monolith một tiến trình.** Backend là một ứng dụng FastAPI chạy một worker. Cùng tiến trình đó chứa bộ nhận MQTT, lịch chạy và bộ phát sự kiện thời gian thực. Mã chia thành 9 mô-đun nghiệp vụ, ánh xạ một-một với 9 tiến trình DFD mức 1, cộng phần lõi dùng chung và các adapter cho dịch vụ ngoài. Bên trong mỗi mô-đun phân lớp `router → service → repo`. Dịch vụ ngoài (AI, VNPay, tìm đường, email, broker MQTT, kho ảnh) nằm sau một cổng (port), nên có thể thay bằng bản giả khi kiểm thử hoặc khi demo mất mạng.

| Mô-đun (`backend/app/modules/…`) | Tiến trình DFD | Kho sở hữu | Use case |
| --- | --- | --- | --- |
| `accounts` | 1 Quản lý tài khoản | D1 | UC01–UC07 |
| `discovery` | 2 Tra cứu xe và lập tuyến | (chỉ đọc) | UC08, UC09 |
| `trips` | 3 Quản lý chuyến đi | D6, D11 | UC10–UC18, UC47 |
| `wallet` | 4 Quản lý ví và hoàn tiền | D7, D12 | UC19–UC24 |
| `fleet` | 5 Giám sát và điều khiển xe | D2, D4, D13, D14 | UC25–UC30, UC36 |
| `maintenance` | 6 Xử lý báo hỏng và vi phạm | D8 | UC31–UC33 (UC34, UC35 gọi qua `trips`, `ml`) |
| `catalog` | 7 Danh mục, bảng giá, cấu hình | D3, D5, D18 | UC37–UC39, UC49 |
| `reports` | 8 Báo cáo và phân tích (phần đọc) | (chỉ đọc), D10 | UC40–UC42, UC44 |
| `ml` | 8 và 6 (phần mô hình) | D15, D16, D17 | UC35, UC43 và phần dự báo của UC40, UC41 |
| `support` | 9 Hỗ trợ người thuê | D9 | UC45, UC46, UC48 |
| `simcontrol` | công cụ demo, không thuộc FR | không | bảng điều khiển Trình giả lập |

```mermaid
flowchart LR
  subgraph Browser["Trình duyệt (một origin)"]
    LP["Trang mở đầu /"]
    APP["App người thuê /app"]
    ADM["Web quản trị /admin + 3D"]
  end
  subgraph Laptop["Docker Compose trên laptop"]
    CADDY["Caddy: tệp tĩnh + proxy /api"]
    API["api: FastAPI + MQTT consumer + APScheduler + SSE"]
    DB[("PostgreSQL 18 + PostGIS")]
    MQ["EMQX 5.9 (một nút)"]
    SIM["sim: Trình giả lập Python"]
    MEDIA[("volume ảnh")]
    BK["backup: pg_dump hằng ngày"]
    MAIL["Mailpit (dev)"]
  end
  XE["Xe thật ESP32 + EG800K (sau này)"]
  VNP["VNPay sandbox"]
  ORS["OpenRouteService"]
  LLM["Dịch vụ AI (Anthropic API)"]
  Browser -- "HTTPS qua tunnel / localhost" --> CADDY
  CADDY --> API
  API --> DB
  API --> MEDIA
  API -- "MQTT sub/pub" --> MQ
  SIM -- "MQTT như thiết bị" --> MQ
  XE -. "MQTT qua 4G" .-> MQ
  MQ -- "HTTP authn/authz" --> API
  API --> VNP
  VNP -- "IPN" --> CADDY
  API --> ORS
  API --> LLM
  API --> MAIL
  BK --> DB
```

**Chiều phụ thuộc** (mũi tên là "được phép gọi"):

```mermaid
flowchart TD
  R["router (HTTP, schema theo vai trò)"] --> S["service (luật nghiệp vụ, giao dịch CSDL)"]
  S --> RP["repo (SQLAlchemy, chỉ bảng của mô-đun mình)"]
  S --> OS["service công khai của mô-đun khác"]
  S --> P["port: ai, vnpay, routing, email, mqtt, media"]
  S --> C["core: config, db, permissions, audit, events, settings"]
  P --> AD["adapter thật hoặc adapter giả"]
  J["jobs (APScheduler)"] --> S
  MQC["MQTT consumer"] --> S
  ML["ml (huấn luyện, chấm)"] --> RO["đọc chỉ đọc mọi bảng"]
  REP["reports"] --> RO
```

## Invariants & Rules

### Nền tảng và ranh giới

#### AD-1 — Một tiến trình backend, chín mô-đun theo DFD

- **Binds:** all
- **Prevents:** hai người dựng hai dịch vụ cho cùng một nghiệp vụ; trạng thái dùng chung giữa nhiều tiến trình mà không có kênh đồng bộ.
- **Rule:** Toàn bộ logic nghiệp vụ nằm trong `backend/app/modules/<mô-đun>`; FastAPI chạy đúng 1 worker (`uvicorn --workers 1`). Bộ nhận MQTT, APScheduler và bộ phát SSE khởi động trong `lifespan` của cùng ứng dụng. Việc tính toán nặng (huấn luyện ML, xuất Excel lớn) chạy trong `ProcessPoolExecutor` hoặc `run_in_threadpool`, không chạy thẳng trên vòng asyncio. Trình giả lập là tiến trình riêng và không import mã của backend.
- **Lý do:** một người làm, demo 50 Xe; một tiến trình thì pub/sub trong bộ nhớ là đủ, không cần Redis hay hàng đợi.
- **Đã loại:** microservices; backend Node riêng kèm dịch vụ ML Python riêng; Redis của khung DATN 07/2026 (chỉ cần lại khi chạy nhiều worker, lúc đó chuyển sang Postgres `LISTEN/NOTIFY`).

#### AD-2 — Mỗi bảng có đúng một mô-đun sở hữu

- **Binds:** D1–D18, mọi mô-đun
- **Prevents:** hai mô-đun cùng ghi một bảng theo hai luật khác nhau (ví dụ `catalog` và `fleet` cùng sửa Xe).
- **Rule:** Chỉ mô-đun sở hữu (bảng ở mục Structural Seed) được INSERT/UPDATE/DELETE bảng của mình. Mô-đun khác gọi hàm trong `service.py` của mô-đun sở hữu. Riêng `reports` và `ml` được SELECT thẳng mọi bảng, không ghi bảng của ai ngoài D15–D17 và `model_run`. Danh mục Xe (FR-28) thuộc `fleet`, không thuộc `catalog`. Cờ vi phạm (UC34) nằm trên Chuyến nên `maintenance` gọi `trips.review_violation()`. Thông báo do mọi mô-đun phát nhưng chỉ ghi qua `support.notify()`.
- **Lý do:** bảng sở hữu theo kho DFD giúp truy vết khi bảo vệ và chặn ghi chéo.
- **Đã loại:** cho mọi mô-đun dùng chung ORM model tự do.

#### AD-3 — Việc có tiền làm trong cùng giao dịch; bus sự kiện chỉ cho việc phụ

- **Binds:** `fleet`, `trips`, `wallet`, `maintenance`, `support`, SSE, FR-09, FR-13, NFR-04
- **Prevents:** tiến trình khởi động lại giữa lúc commit và lúc phát sự kiện, để lại Xe đã mở mà không có Chuyến hoặc Xe đã khóa mà Chuyến chưa đóng; giao diện thấy trạng thái chưa được lưu.
- **Rule:** Phản ứng bắt buộc của một xác nhận lệnh (tạo Chuyến khi mở chuyến thành công, đóng Chuyến + trừ Ví + tính Điểm lái khi đóng chuyến thành công, hủy lượt giữ đã dùng) được gọi **đồng bộ** trong cùng giao dịch CSDL với việc đổi trạng thái lệnh: `fleet` gọi hàm callback mà `trips` đăng ký theo `purpose` (`trips.on_unlock_confirmed`, `trips.on_lock_confirmed`). Mọi phản ứng còn lại (đẩy SSE, thông báo trong app, tính lại bảng nổi) đi qua bus sự kiện trong bộ nhớ ở `core/events.py`, được đẩy trong hook sau commit; mất sự kiện khi tiến trình chết là chấp nhận được vì giao diện tải lại khi nối lại SSE. Khi khởi động, `fleet.reconcile()` đóng các lệnh quá hạn và gửi lệnh khóa bù cho Xe báo `unlocked` mà không có Chuyến (AD-8). Tên sự kiện dạng `<mô-đun>.<việc_đã_xảy_ra>`, ví dụ `fleet.command_succeeded`, `trips.trip_ended`.
- **Lý do:** một tiến trình, không có outbox; chỉ phần dính tới tiền và Xe cần nguyên tử.
- **Đã loại:** đưa mọi phản ứng qua bus trong bộ nhớ (mất tính nguyên tử); bảng outbox (thêm một bộ phát lại cho quy mô demo).

#### AD-4 — Backend FastAPI, Python 3.13 `[CỔNG 2]`

- **Binds:** backend, simulator, ml, NFR-17
- **Prevents:** hai ngôn ngữ backend; API không có tài liệu tự sinh.
- **Rule:** Backend viết bằng Python 3.13, FastAPI, Pydantic v2, SQLAlchemy 2.1 (async, asyncpg), Alembic. Mọi endpoint có `response_model` và tag theo mô-đun để `/docs` (Swagger) và `/openapi.json` đầy đủ. Trình giả lập cũng viết bằng Python 3.13. Quản lý gói bằng `uv`.
- **Lý do:** Swagger có sẵn (NFR-17); scikit-learn cho FR-43, 44, 45, 49, 51 chạy cùng tiến trình; khung DATN đã định FastAPI.
- **Đã loại:** NestJS (cũng có Swagger, nhưng ML phải tách một dịch vụ Python thứ hai); Django REST (nặng hơn, async kém hơn cho MQTT và SSE).

#### AD-5 — PostgreSQL 18 + PostGIS 3.7 `[CỔNG 2]`

- **Binds:** D1–D18, FR-13, FR-14, FR-27, FR-29, FR-30
- **Prevents:** tính khoảng cách, bán kính bãi, đa giác vùng bằng ba cách khác nhau ở ba chỗ.
- **Rule:** Một CSDL PostgreSQL có PostGIS. Tọa độ lưu kiểu `geography(…, 4326)`: Bãi xe là `Point` + `radius_m`, vùng là `Polygon`/`MultiPolygon`, Tuyến gợi ý và lộ trình là `LineString`. Phép không gian (trong bán kính, trong vùng, khoảng cách tới tuyến, bãi gần nhất) chỉ làm bằng hàm PostGIS (`ST_DWithin`, `ST_Covers`, `ST_Distance`) trong repo của mô-đun sở hữu; không tự viết haversine ở chỗ khác, trừ hàm cộng dồn km thực tế trong `fleet` (AD-11). Mọi thay đổi lược đồ đi qua migration Alembic.
- **Lý do:** dữ liệu là đa giác và bán kính; ghi đồng thời từ MQTT, lịch chạy và API; khung DATN đã có ảnh PostGIS.
- **Đã loại:** SQLite + SpatiaLite (ghi đồng thời yếu, cài SpatiaLite trên Windows khó); Postgres không PostGIS + Shapely (truy vấn bãi gần nhất phải kéo hết dữ liệu lên Python).

### Xe, thiết bị và Lệnh xe

#### AD-6 — Hợp đồng thiết bị là MQTT `[CỔNG 2]`

- **Binds:** FR-27, FR-28, FR-39, FR-40, FR-44, FR-52, NFR-14, UC25, UC28, simulator, xe thật
- **Prevents:** Trình giả lập và xe thật nói hai giao thức; xe thật phải viết lại phần mềm; Xe đã khóa bị dắt đi mà 5 phút sau mới có bản tin; Xe nhận lệnh mở đã quá hạn.
- **Rule:** Thiết bị (thật hoặc giả lập) chỉ nói MQTT 3.1.1 với broker EMQX; `cmd` và `ack` dùng QoS 1, `telemetry` QoS 0; backend bỏ `ack` trùng theo `cmd_id`. Username MQTT là Mã thiết bị, mật khẩu là khóa bí mật cấp lúc thêm Xe (FR-28): Xe thật nhận khóa ngẫu nhiên hiện đúng một lần trên màn thêm Xe; Xe có cờ `is_simulated` dùng khóa suy ra `HMAC(SIM_PROVISION_KEY, mã thiết bị)` để Trình giả lập tự tính được; CSDL chỉ lưu bản băm. EMQX xác thực thiết bị và kiểm quyền chủ đề bằng HTTP authn/authz gọi `POST /internal/mqtt/auth`, `/internal/mqtt/acl` trên **cổng nội bộ riêng** của `api` (8001, có header token bí mật, Caddy không proxy, không ra tunnel). Tài khoản MQTT của backend và Trình giả lập nằm trong cơ sở dữ liệu tích hợp của EMQX, để `compose up` không phụ thuộc vòng tròn; backend nối MQTT trong tác vụ nền có thử lại. Thiết bị chỉ được publish `v1/dev/<mã>/telemetry`, `v1/dev/<mã>/ack` và subscribe `v1/dev/<mã>/cmd`. "Đang chạy" theo FR-39 nghĩa là Xe đang mở khóa hoặc đang chuyển động (tốc độ hay gia tốc vượt ngưỡng), bất kể trạng thái khóa; ngoài chu kỳ, thiết bị gửi bản tin **ngay** khi có Sự kiện lái, đổ xe hoặc bắt đầu chuyển động lúc đang khóa. `cmd` mang `expires_at`; thiết bị bỏ lệnh đã quá hạn, không thực hiện. Payload JSON có `"v": 1`; đổi định dạng thì tăng `v` và backend nhận cả hai trong thời gian chuyển. Quá tốc độ do server tính. Hợp đồng đầy đủ ghi ở `docs/api/device-contract.md` vì Swagger không mô tả MQTT.
- **Lý do:** EG800K có sẵn MQTT qua lệnh AT; Xe đỗ chỉ gửi 5 phút/lần nên lệnh khóa phải được đẩy xuống, không chờ xe hỏi.
- **Đã loại:** HTTP POST bản tin + xe hỏi lệnh định kỳ (muốn lệnh tới trong 10 giây thì phải hỏi liên tục, tốn 4G và pin); Mosquitto (thêm Mã thiết bị lúc chạy phải dùng plugin dynamic security).

#### AD-7 — Trạng thái xe là giá trị suy ra, một hàm duy nhất

- **Binds:** FR-07, FR-08, FR-10, FR-22, FR-25, FR-26, FR-27, D2
- **Prevents:** mô-đun này đặt "đang chạy" trong khi mô-đun kia đặt "pin yếu", cột trạng thái lệch thực tế.
- **Rule:** Cột `vehicle.status` chỉ được ghi bởi `fleet.recompute_status(vehicle_id)`. Hàm này đọc các sự kiện gốc (đang bảo trì, có Chuyến đang chạy hoặc lệnh mở chuyến đang chờ, quá mốc mất kết nối, có Đặt giữ còn hạn, Xe điện có pin dưới 20%) và chọn theo thứ tự ưu tiên: **bảo trì > đang chạy > mất kết nối > đã đặt giữ > pin yếu > sẵn sàng**. Mọi mô-đun muốn đổi trạng thái thì đổi sự kiện gốc qua service của chủ sở hữu (ví dụ `trips` tạo Chuyến) rồi `fleet` tính lại. Lịch sử trạng thái ghi vào `vehicle_status_history` mỗi khi giá trị đổi. Xe "cho thuê được" (bản đồ người thuê, FR-10) = `status = sẵn sàng` và không có Báo hỏng nặng chưa xong.
- **Lý do:** sáu trạng thái chồng nhau; suy ra từ sự kiện thì không có chuyển trạng thái sai.
- **Đã loại:** máy trạng thái với bảng chuyển cho phép (nhiều cặp chuyển, dễ sót).

#### AD-8 — Lệnh xe có hạn 30 giây do server giữ

- **Binds:** FR-09, FR-13, FR-24, FR-40, UC11, UC14, UC27, UC28, D13
- **Prevents:** giao diện và backend đếm 30 giây khác nhau; xác nhận tới muộn lật kết quả đã báo thất bại; hai lệnh khóa/mở chồng nhau trên một xe.
- **Rule:** Mọi lệnh tạo một dòng `vehicle_command` (`kind` khóa | mở | còi, `purpose` mở chuyến | đóng chuyến | từ xa, `status` chờ | thành công | thất bại, `deadline_at = sent_at + 30 giây`) rồi mới publish `cmd` với `cmd_id`. Thiết bị trả `ack` với cùng `cmd_id`. Job quét mỗi giây đóng lệnh quá hạn thành thất bại. Mọi chuyển trạng thái lệnh là `UPDATE … WHERE id = … AND status = 'pending' RETURNING`; chỉ bên cập nhật được dòng (ack hoặc job hết hạn) mới chạy callback của AD-3 và phát sự kiện, nên một lệnh không bao giờ vừa thành công vừa thất bại. Xác nhận tới sau khi đã thất bại chỉ ghi `late_ack_at`, không đổi kết quả; nếu đó là xác nhận **mở** thì server gửi ngay lệnh khóa bù (`purpose = bù trừ`). Ràng buộc ở CSDL, không chỉ ở mã: partial unique index "mỗi Xe tối đa một lệnh khóa/mở đang chờ", "mỗi Xe tối đa một Chuyến đang mở", "mỗi Người thuê tối đa một Chuyến đang mở", "mỗi Xe tối đa một Đặt giữ còn hạn"; vi phạm trả 409. Lệnh còi không bị giới hạn. Giao diện không tự đếm giờ để quyết thất bại: nó hiện vòng chờ và chờ sự kiện `fleet.command_succeeded` / `fleet.command_failed` qua SSE (hoặc hỏi `GET …/commands/<id>` mỗi giây khi mất SSE). Bước hỏi lại khi khóa Xe đang chạy (FR-24) là việc của giao diện, trước khi gọi API.
- **Lý do:** hạn nằm ở một nơi thì kết quả trên app, web quản trị và CSDL luôn khớp.
- **Đã loại:** HTTP giữ kết nối chờ 30 giây (vướng NFR-03 và timeout của proxy/tunnel).

```mermaid
sequenceDiagram
  participant U as App người thuê
  participant A as api (trips + fleet)
  participant B as EMQX
  participant X as Xe / Trình giả lập
  U->>A: POST /me/unlocks (mã xe)
  A->>A: kiểm FR-10, FR-48; tạo vehicle_command (chờ, hạn 30 giây)
  A-->>U: 202 + command_id
  A->>B: publish v1/dev/mã/cmd {cmd_id, kind: unlock}
  B->>X: cmd
  X->>B: publish v1/dev/mã/ack {cmd_id, ok}
  B->>A: ack
  A->>A: lệnh = thành công; trips tạo Chuyến; fleet tính lại trạng thái
  A-->>U: SSE fleet.command_succeeded + trips.trip_started
  Note over A: không có ack sau 30 giây: job đóng lệnh = thất bại, không tạo Chuyến, không trừ tiền
```

#### AD-9 — Chuyến gắn với xác nhận của xe

- **Binds:** FR-09, FR-10, FR-12, FR-13, FR-14, FR-15, FR-26, FR-30, FR-47, FR-48, FR-52, NFR-03, NFR-04, UC11, UC12, UC14–UC17
- **Prevents:** có Chuyến mà xe chưa mở; tính tiền thời gian chờ xe; trừ cước hai lần khi bấm kết thúc nhiều lần; kiểm vị trí trả xe bằng GPS điện thoại (giả được, và lệch khi demo vì điện thoại ở phòng bảo vệ còn Xe giả lập ở Cơ sở N); mở khóa xe đạp điện mà server không biết đã qua bước ảnh đội mũ.
- **Rule:** Thứ tự mở khóa theo UC11: `POST /me/unlock-checks` kiểm đủ điều kiện FR-10 và trả Xe có cần Ảnh đội mũ không → nếu cần, `POST /me/helmet-checks` tạo dòng `helmet_check` (Người thuê, Xe, kết quả AI, hạn 5 phút) → `POST /me/unlocks` kiểm lại FR-10 và, với xe đạp điện, bắt buộc `helmet_check_id` đạt, còn hạn, đúng Người thuê và Xe. `trips` chỉ tạo Chuyến trong callback xác nhận của lệnh mở chuyến (AD-3); `started_at` là lúc xe xác nhận; `trip.unlock_command_id` và `trip.lock_command_id` là UNIQUE nên ack trùng không tạo hai Chuyến. Kết thúc Chuyến theo thứ tự UC14: kiểm vị trí → Ảnh trả xe (tối đa 3 lần, AI không chặn) → gửi lệnh khóa → callback xác nhận: `ended_at` = lúc xác nhận, đóng Chuyến, `wallet.charge_trip(trip_id, fare)`, tính Điểm lái. **Vị trí trả xe là `vehicle.last_location` từ bản tin của Xe**, không bao giờ là tọa độ do client gửi; bản tin cũ hơn 60 giây thì server gửi lệnh còi để nhận bản tin mới, quá 15 giây vẫn không có thì trả `LOCATION_STALE`. Lệnh khóa thất bại thì Chuyến vẫn mở và Cước vẫn tính. Gọi kết thúc nhiều lần khi đã có lệnh khóa đang chờ thì trả lại lệnh đó, không tạo lệnh mới. Yêu cầu trả xe vì Báo hỏng nặng (FR-26) ghi `trip.return_requested_at` một lần; Chuyến tiếp tục.
- **Lý do:** UX đã ghi "Xe mở xong mới tính tiền" và "tiền chỉ trừ một lần khi xe đã khóa".
- **Đã loại:** tạo Chuyến ngay khi bấm quét rồi hủy nếu lệnh thất bại (phải bù trừ tiền và dữ liệu).

#### AD-10 — Cảnh báo có một chủ, có khóa gộp

- **Binds:** FR-27, FR-30, FR-44, UC30, D14
- **Prevents:** cùng một xe mất kết nối sinh mười dòng Cảnh báo; luật ngưỡng và mô hình bất thường tạo Cảnh báo theo hai định dạng.
- **Rule:** Chỉ `fleet.open_alert()` tạo Cảnh báo, cho cả nguồn ngưỡng (FR-27, FR-30) và nguồn học máy (FR-44, `ml` gọi vào). Mỗi Cảnh báo có `dedupe_key = <xe>:<loại>`; khi còn một Cảnh báo cùng khóa chưa "đã xử lý" thì chỉ cập nhật `last_seen_at`, không tạo dòng mới. Trạng thái mới → đang xử lý → đã xử lý, lưu người nhận việc và từng thời điểm đổi. Job `alerts.scan` chạy theo chu kỳ (mặc định 1 phút) kiểm bốn ngưỡng và chấm Isolation Forest; riêng "di chuyển khi không có Chuyến" và "ra khỏi Vùng hoạt động" được kiểm ngay khi nhận bản tin.
- **Lý do:** gợi ý B9 của cổng 1 (gộp cảnh báo lặp); FR-44 cần Cảnh báo trong 1 phút.
- **Đã loại:** mỗi nguồn một bảng cảnh báo riêng.

#### AD-11 — Km, Lệch tuyến, quá tốc độ tính ở server khi nhận bản tin

- **Binds:** FR-12, FR-14, FR-39, FR-52, D4
- **Prevents:** km thực tế trên màn chuyến khác km dùng để tính Cước; app tự tính quãng đường từ GPS điện thoại.
- **Rule:** Khi nhận bản tin của Xe đang có Chuyến, `fleet` lưu bản tin rồi phát `fleet.telemetry_received`; `trips` cộng dồn `actual_m` (khoảng cách giữa hai điểm liên tiếp, bỏ bước nhảy vô lý theo tốc độ tối đa của Loại xe), kiểm Lệch tuyến (cách Tuyến gợi ý > 100 m liên tục > 60 giây thì `off_route = true`, không đặt lại) và tạo Sự kiện lái quá tốc độ theo giới hạn của Loại xe lấy từ cấu hình. App chỉ hiện số server gửi.
- **Lý do:** một nguồn số liệu cho FR-12, FR-13, FR-14 và cho kiểm chứng "Cước khớp công thức tính tay".
- **Đã loại:** tính km lúc kết thúc từ toàn bộ lộ trình (màn chuyến không có số đang chạy).

### Tiền

#### AD-12 — Ví là sổ cái, idempotent theo khóa nghiệp vụ

- **Binds:** FR-13, FR-16, FR-17, FR-33, FR-34, NFR-04, NFR-10, D7
- **Prevents:** số dư âm; cộng tiền hai lần khi VNPay gọi lại; số dư lệch tổng giao dịch.
- **Rule:** Mọi thay đổi số dư hoặc Nợ cước chỉ đi qua `wallet.apply_txn()`: một giao dịch CSDL, `SELECT … FOR UPDATE` dòng ví, ghi một dòng `wallet_txn` rồi cập nhật ví. Mỗi dòng có ba số tách nghĩa: `amount` (số tiền nghiệp vụ, luôn dương: Cước của Chuyến, số nạp, số hoàn), `balance_delta` và `debt_delta` (phần số dư và Nợ cước thật sự đổi), kèm `balance_after`, `debt_after`. Mọi khoản cộng vào Ví (nạp VNPay, nạp thủ công, hoàn khiếu nại, hoàn thủ công) đều trả Nợ cước trước. Tổng tiền hoàn của một Chuyến không vượt `trip.fare`; vượt thì trả 422. Bảng ví có `CHECK (balance >= 0 AND debt >= 0)`. `wallet_txn.idempotency_key` là duy nhất: `trip:<id>` cho trừ cước, `vnp:<vnp_TxnRef>` cho nạp, `complaint:<id>` cho hoàn khiếu nại, `manual:<uuid do client sinh>` cho nạp/hoàn thủ công. Trùng khóa thì trả lại giao dịch cũ, không báo lỗi. Trừ cước vượt số dư thì số dư về 0, phần thiếu cộng vào `debt`. Nạp tiền trả `debt` trước, phần còn lại cộng số dư. Thao tác thủ công và hoàn tiền ghi nhật ký thao tác trong cùng giao dịch (AD-17).
- **Lý do:** NFR-04 có ba kiểm chứng đúng ba chỗ này.
- **Đã loại:** cột số dư cập nhật tự do không có sổ cái; khóa ứng dụng (lock trong bộ nhớ) thay cho khóa dòng.

#### AD-13 — Tiền là số nguyên đồng, một hàm Cước

- **Binds:** FR-11, FR-12, FR-13, FR-14, FR-35, FR-36, FR-37
- **Prevents:** Cước ước tính, tạm tính và cước chốt tính bằng ba công thức; lệch vài đồng do số thực.
- **Rule:** Mọi số tiền trong CSDL, API và mã là số nguyên đồng (`BIGINT`, `int`). Cước chỉ tính bằng hàm thuần `catalog.pricing.compute_fare(tariff, seconds, billed_m)` dùng chung cho FR-11, FR-12, FR-13. Bảng giá áp dụng được chọn theo loại Người thuê, Loại xe và thời điểm mở khóa, rồi chép `tariff_id` lên Chuyến. Dòng `tariff` là bất biến khi đã tới `effective_from`: đổi giá là thêm dòng mới có ngày hiệu lực trong tương lai; chỉ dòng chưa hiệu lực mới sửa hoặc xóa được. Km tính cước do `trips` quyết lúc kết thúc: điểm đến chọn trước hoặc ngay lúc mở khóa và không đổi, không Lệch tuyến, trả ở Bãi xe điểm đến thì dùng độ dài Tuyến gợi ý; đổi điểm đến giữa chừng hoặc mọi trường hợp khác dùng `actual_m`. Làm tròn `[ASSUMPTION]`: số phút tính cước = số phút làm tròn lên; phần km = đơn giá/km × số mét ÷ 1000, làm tròn tới đồng; không làm tròn tổng (khớp số "20.550đ" ở UX Flow 3). Doanh thu (FR-36, FR-37, tab Doanh thu) định nghĩa một lần trong `reports`: tổng `fare` của Chuyến kết thúc trong kỳ trừ tổng tiền hoàn ghi nhận trong kỳ; Nợ cước chưa trả vẫn tính là doanh thu.
- **Lý do:** kiểm chứng FR-11, FR-13, FR-14, FR-35 đều so với tính tay.
- **Đã loại:** `Decimal`/`float` cho tiền; tính Cước ở frontend.

#### AD-14 — VNPay: chỉ IPN được cộng tiền

- **Binds:** FR-16, NFR-04, NFR-13, UC19
- **Prevents:** cộng tiền từ return URL (người dùng tự gọi được); cộng hai lần.
- **Rule:** `POST /me/topups` tạo `payment_order` (chờ) với `vnp_TxnRef` duy nhất, ký URL thanh toán HMAC-SHA512 ở server và trả URL cho app. Chỉ `GET /api/v1/payments/vnpay/ipn` được cộng tiền: kiểm chữ ký, kiểm số tiền khớp đơn, gọi `wallet.apply_txn` với khóa `vnp:<TxnRef>`, trả JSON `RspCode`/`Message` theo tài liệu VNPay (đơn đã xử lý trả mã "đã xác nhận" chứ không lỗi). Return URL chỉ chuyển người dùng về màn kết quả, màn này hỏi trạng thái đơn. IPN URL của VNPay gắn với terminal và đặt trong trang quản lý merchant sandbox, không gửi theo từng giao dịch, nên phải là `PUBLIC_BASE_URL` cố định (AD-29). Có adapter VNPay giả cho kiểm thử và cho demo khi không có tunnel; FR-33 là đường dự phòng.
- **Lý do:** addendum ghi VNPay gọi lại tối đa 10 lần; IPN cần URL công khai HTTPS (AD-29).
- **Đã loại:** cộng tiền ở return URL; chờ IPN đồng bộ trong request nạp tiền.

### Tài khoản, quyền và nhật ký

#### AD-15 — Xác thực bằng JWT trong cookie httpOnly, nhận cả Bearer

- **Binds:** FR-01–FR-05, FR-32, NFR-05, NFR-06, NFR-09, NFR-12, UC01–UC05
- **Prevents:** app và web quản trị giữ phiên theo hai cách; đổi mật khẩu mà token cũ vẫn dùng được.
- **Rule:** Đăng nhập trả JWT (PyJWT, HS256, hạn 8 giờ) trong cookie `httpOnly; Secure; SameSite=Lax`, và trả cả trong body để Swagger, Postman dùng làm `Authorization: Bearer`. Dependency `current_user` nhận cả hai. JWT mang `sub`, `role`, `tv` (token_version); đổi mật khẩu, đặt lại mật khẩu, vô hiệu hóa nhân viên đều tăng `token_version`, nên mọi token cũ hết hiệu lực. **Khóa tài khoản Người thuê (FR-31) không thu hồi token**: người bị khóa vẫn đăng nhập, xem ví, kết thúc được Chuyến đang chạy; chỉ Đặt giữ và mở khóa bị chặn với lý do `ACCOUNT_LOCKED` (FR-10). Mật khẩu băm bằng `bcrypt`; vì bcrypt chỉ nhận 72 byte, schema chặn mật khẩu dài hơn 72 byte UTF-8 (tối thiểu 8 ký tự). Mã OTP và link đặt lại hoặc đặt mật khẩu lần đầu lưu dạng băm, dùng một lần, có hạn (hạn OTP lấy từ cấu hình FR-55). Đếm sai mật khẩu và Khóa đăng nhập tạm thời lưu trên tài khoản. Tài khoản chưa kích hoạt đăng nhập thì trả mã lỗi riêng để app mở màn kích hoạt.
- **Lý do:** một origin nên cookie đơn giản và an toàn hơn token trong localStorage; NFR-09 cần gọi API bằng token.
- **Đã loại:** session lưu trong Redis; access token + refresh token (thêm luồng không cần cho demo).

#### AD-16 — Ma trận quyền một chỗ, vùng đường dẫn cố định

- **Binds:** PRD §2.4, NFR-05, NFR-09, NFR-19, NFR-24, FR-05, FR-23, FR-28, FR-31, FR-52, FR-53, FR-54, FR-55
- **Prevents:** endpoint quên kiểm quyền; Người thuê đổi id xem được dữ liệu người khác; Nhân viên vận hành nhận trường Cước vì ai đó gán `null` thay vì bỏ trường.
- **Rule:** Bốn vai trò: Khách (không token), `renter`, `operator`, `admin`; `admin` gồm mọi quyền của `operator`. Ma trận quyền PRD §2.4 nằm trong `backend/app/core/permissions.py` dưới dạng enum quyền và bảng vai trò → tập quyền; **mọi** endpoint ngoài `/public`, `/auth`, `/payments` khai báo `Depends(require(Perm.…))`. Vùng đường dẫn: `/api/v1/public/*` (không cần token), `/api/v1/auth/*` (đăng ký, đăng nhập, quên mật khẩu), `/api/v1/me/*` (tài nguyên của chính người gọi, luôn lọc theo `current_user.id`, không bao giờ nhận id người dùng trong đường dẫn hay tham số; đa số chỉ `renter`, riêng `/me/password`, `/me/permissions`, `GET /me/profile` cho mọi vai trò có tài khoản), `/api/v1/staff/*` (Nhân viên vận hành và Quản trị viên), `/api/v1/payments/*` (chỉ VNPay gọi, xác thực bằng chữ ký), `/internal/*` (chỉ trên cổng nội bộ, AD-6). Tài nguyên `/me/*` theo id (chuyến, ảnh, khiếu nại) mà không thuộc người gọi thì trả 403. Trường chỉ Quản trị viên được thấy (Cước, tiền hoàn, doanh thu) nằm ở schema riêng (`TripDetailAdmin` kế thừa `TripDetailStaff`); router chọn schema theo vai trò. Giao diện ẩn menu theo cùng ma trận, xuất sang frontend qua `GET /me/permissions`.
- **Lý do:** NFR-09 đòi kiểm ở API; FR-53 đòi "không nhận hai trường này ở cả giao diện lẫn API".
- **Đã loại:** kiểm quyền rải trong service; ẩn trường bằng `null`.

#### AD-17 — Nhật ký thao tác chỉ thêm, ghi cùng giao dịch

- **Binds:** FR-38, FR-55, NFR-10, UC07, UC23, UC24, UC39, UC44, UC49, D10
- **Prevents:** đổi giá thành công mà nhật ký trống; nhật ký sửa được.
- **Rule:** Thao tác đổi giá, đổi tiền (nạp, hoàn thủ công, chấp nhận khiếu nại), Khóa tài khoản, tạo/gán vai trò/vô hiệu hóa nhân viên, đổi cấu hình, đổi danh mục gọi `core.audit.record(actor, action, entity, entity_id, old, new)` trong cùng phiên CSDL với thao tác. Bảng `audit_log` có trigger từ chối UPDATE và DELETE; không có endpoint sửa hay xóa; `PUT/DELETE /staff/audit-logs/*` trả 405.
- **Lý do:** kiểm chứng NFR-10 "API sửa bị từ chối".
- **Đã loại:** ghi nhật ký bằng middleware HTTP (không có giá trị cũ và mới).

#### AD-18 — Cấu hình có kiểu, chép lên bản ghi lúc dùng

- **Binds:** FR-55, FR-08, FR-27, FR-52, NFR-06, D18
- **Prevents:** đổi trọng số làm Điểm lái của Chuyến cũ đổi theo; mỗi mô-đun tự đọc cấu hình theo cách riêng.
- **Rule:** Danh sách đóng 6 nhóm của FR-55 khai báo trong `backend/app/core/settings_registry.py` (khóa, kiểu, mặc định, miền hợp lệ). Chỉ `catalog.settings` đọc và ghi bảng `system_setting`, có cache trong bộ nhớ, xóa cache khi ghi. Giá trị dùng để tính được chép lên bản ghi tại lúc tính: hạn giữ lên `reservation.expires_at`, trọng số lên `trip.score_weights`, tốc độ giới hạn lên Sự kiện lái. Không job nào tính lại dữ liệu cũ. Giá trị ngoài danh sách FR-55 (chu kỳ job, khóa API, ngưỡng KPI giả định) nằm trong `.env`, đọc qua `core/config.py` (pydantic-settings). Có hồ sơ `APP_PROFILE=demo` rút ngắn các mốc thời gian.
- **Lý do:** kiểm chứng FR-55 "Chuyến cũ giữ 92 điểm".
- **Đã loại:** bảng key-value không kiểu; đọc biến môi trường rải rác.

### Thời gian thực, AI và học máy

#### AD-19 — Một luồng SSE cho mọi cập nhật đẩy

- **Binds:** FR-12, FR-20, FR-22, FR-24, FR-27, FR-40, FR-46, NFR-07
- **Prevents:** bản đồ 2D, cảnh 3D và chuông mỗi nơi tự mở một kênh; mất kết nối thì giao diện đứng im.
- **Rule:** Trình duyệt mở đúng một `GET /api/v1/stream` (Server-Sent Events, `sse-starlette`) mỗi phiên đăng nhập. Mỗi sự kiện có `event` (tên theo AD-3) và `data` là một schema Pydantic khai báo trong `core/sse_events.py` và xuất vào OpenAPI (`components.schemas`), nên frontend có kiểu sinh tự động như API thường. Server lọc theo quyền và chọn schema theo vai trò như AD-16: Người thuê chỉ nhận sự kiện của Chuyến, lệnh, thông báo của mình; nhân viên nhận vị trí đội xe, Cảnh báo, kết quả lệnh; không sự kiện nào gửi cho `operator` mang Cước hay tiền hoàn. Frontend dùng sự kiện để ghi vào cache TanStack Query (vị trí xe) hoặc làm mất hiệu lực truy vấn (danh sách). Khi SSE đứt quá 15 giây, các truy vấn chính tự hỏi lại mỗi 10 giây cho tới khi nối lại. Vị trí trên bản đồ và cảnh 3D đọc chung một store.
- **Lý do:** NFR-07 trễ ≤ 10 giây thì hỏi định kỳ 10 giây đã sát mép; SSE một chiều đủ dùng và đi qua Caddy, tunnel dễ.
- **Đã loại:** WebSocket (không cần hai chiều); MQTT over WebSocket thẳng tới trình duyệt (lộ broker, kiểm quyền hai nơi); chỉ hỏi định kỳ.

#### AD-20 — Năm tính năng mô hình ngôn ngữ đi qua một cổng

- **Binds:** FR-41, FR-42, FR-47, FR-48, FR-50, NFR-18, NFR-19, NFR-20, NFR-21
- **Prevents:** mỗi tính năng tự gọi SDK với timeout, prompt và cách xử lý lỗi riêng; khóa API lọt ra frontend; chatbot đọc được dữ liệu người khác.
- **Rule:** `backend/app/integrations/ai/port.py` định nghĩa `LlmPort` với 5 hàm: `chat`, `classify_damage_photo`, `check_return_photo`, `check_helmet_photo`, `triage_complaint`. Adapter mặc định dùng Anthropic Python SDK, model lấy từ `AI_MODEL` (mặc định `claude-opus-5-6`), riêng `chat` lấy từ `AI_CHAT_MODEL` (mặc định `claude-sonnet-5-6`, chốt 15/12/2026) (cả hai `output_config.effort = "low"`), đầu ra có cấu trúc theo JSON schema với danh sách loại cố định (6 loại lỗi, 6 loại khiếu nại, đạt/không đạt); kết quả không khớp schema hoặc `stop_reason = "refusal"` coi như lỗi. Mỗi lời gọi đặt timeout riêng và `max_retries = 0`. Bảng ở mục Structural Seed ghi timeout, đồng bộ hay nền, và kết quả dự phòng của từng hàm. Dữ liệu gửi đi chỉ gồm thứ hàm cần: chatbot nhận số liệu của chính người hỏi do server lấy sẵn (luật thuê, Bảng giá, số dư, Chuyến gần đây), không có công cụ ghi, chỉ trả lời về việc thuê xe, mỗi người tối đa 12 câu một phút và `CHAT_DAILY_LIMIT` câu một ngày; khiếu nại chỉ gửi dữ liệu của đúng Chuyến đó. Prompt lưu ở `backend/prompts/*.md` có số phiên bản, ghi phiên bản vào kết quả. Có `FakeLlm` trả kết quả theo tên tệp ảnh mẫu, dùng trong kiểm thử và khi demo mất mạng (`AI_PROVIDER=fake`). Khóa API chỉ ở `.env` của server.
- **Lý do:** NFR-18 đặt 5 và 10 giây; NFR-19 đặt khóa ở server; một cổng thì đổi nhà cung cấp chỉ sửa một adapter.
- **Đã loại:** gọi AI từ trình duyệt; dùng agent có công cụ cho chatbot (chatbot chỉ đọc, NFR-20).

#### AD-21 — Kết quả AI nằm ở cột riêng, người quyết cuối

- **Binds:** FR-42, FR-47, FR-50, FR-54, NFR-20, D6, D8, D12
- **Prevents:** gợi ý của AI ghi đè lựa chọn của nhân viên; Người thuê thấy loại hay tóm tắt AI.
- **Rule:** Mỗi bảng có kết quả AI giữ cặp cột `ai_*` (do AI ghi, không sửa sau đó) và cột chính thức (do người xác nhận; ban đầu chép từ `ai_*`). Ví dụ `damage_report.ai_category`/`category` (loại Người thuê tự chọn giữ riêng ở `reported_category`, Người thuê chỉ thấy cột này), `complaint.ai_category`/`category`, `trip_photo.ai_verdict` và `trip.violation_status`. Schema của `/me/*` không có trường `ai_*`, ghi chú nội bộ hay tên người xử lý. Ngoại lệ duy nhất cho AI tự quyết: ảnh đội mũ chặn mở khóa xe đạp điện (FR-48). Báo hỏng mức nặng do AI xếp vẫn tự chuyển Xe sang bảo trì như FR-42 ghi.
- **Lý do:** NFR-20 và FR-54.
- **Đã loại:** một cột duy nhất có cờ "do AI".

#### AD-22 — Học máy chạy theo lịch, kết quả là bảng

- **Binds:** FR-43, FR-44, FR-45, FR-49, FR-51, NFR-21, NFR-22, SM-C2, D15, D16, D17
- **Prevents:** mô hình huấn luyện trong request; số trên màn và số trong báo cáo đồ án lấy từ hai lần chạy khác nhau.
- **Rule:** Toàn bộ mã học máy nằm ở `backend/app/ml/` (scikit-learn, pandas). Mỗi lần huấn luyện hoặc chấm ghi một dòng `model_run` (mô hình, thời điểm, tham số, seed, chỉ số) và lưu tệp mô hình `joblib` vào volume `models/<mô hình>/<run_id>.joblib`. Kết quả hiển thị là bảng: Nguy cơ hỏng (D15) mỗi Xe kèm 1–3 yếu tố, dự báo (D16) theo Bãi xe và khung giờ, Nhóm hành vi (D17) và thành viên. Màn hình chỉ đọc bảng của lần chạy mới nhất. FR-45 chấm theo yêu cầu từ mô hình đã nạp sẵn trong bộ nhớ (hồi quy, rẻ). FR-44 chấm trong job `alerts.scan` rồi gọi `fleet.open_alert()`. Nút "chạy lại" của Quản trị viên tạo job chạy ngay, trả `run_id` để giao diện theo dõi. Mỗi mô hình có script đánh giá ở `backend/app/ml/eval/` chạy được bằng một lệnh, seed cố định, xuất bảng kết quả kèm mốc đơn giản bắt buộc (FR-43: cùng khung giờ tuần trước; FR-49: kiểm tra sau mỗi N km; FR-49 ghi cả tỉ lệ nền).
- **Lý do:** NFR-21, NFR-22 cần bảng kết quả trong báo cáo; FR-49, FR-51 có nút chạy lại.
- **Đã loại:** MLflow hay dịch vụ phục vụ mô hình riêng.

#### AD-23 — APScheduler trong tiến trình, job chạy lại được

- **Binds:** FR-08, FR-27, FR-40, FR-43, FR-44, FR-49, FR-51, NFR-24
- **Prevents:** job chạy hai lần sinh dữ liệu đôi; mỗi người viết vòng lặp nền một kiểu.
- **Rule:** Mọi việc định kỳ đăng ký ở `backend/app/jobs/registry.py` trên một `AsyncIOScheduler` (APScheduler 3.11), `max_instances=1`, `coalesce=True`. Job phải idempotent: chạy lại cùng chu kỳ không đổi kết quả (khóa gộp Cảnh báo, upsert theo `run_id`, điều kiện `WHERE status = 'chờ'`). Chu kỳ lấy từ `.env` (hồ sơ demo rút ngắn). Danh sách job ở mục Structural Seed. Sao lưu CSDL (NFR-15) không chạy trong backend mà ở container `backup` riêng.
- **Lý do:** APScheduler 4 chưa ổn định; Celery cần thêm broker và worker.
- **Đã loại:** Celery + Redis; cron của hệ điều hành (không chạy giống nhau trên Windows).

#### AD-24 — Ảnh là dữ liệu riêng tư có hạn lưu

- **Binds:** FR-19, FR-42, FR-47, FR-48, NFR-24
- **Prevents:** ảnh đội mũ có mặt người nằm ở đường dẫn tĩnh ai cũng mở được; ảnh quá hạn còn sót.
- **Rule:** Ảnh tải lên đi qua `integrations/media` (port `MediaStore`, adapter thư mục cục bộ trên volume `media`). Khóa ảnh là UUID ngẫu nhiên; ảnh chỉ phát qua `GET /api/v1/media/<khóa>` có kiểm quyền (chủ Chuyến hoặc nhân viên). Caddy không phục vụ thư mục này. Job `media.retention` hằng ngày xóa Ảnh đội mũ quá 30 ngày và Ảnh trả xe quá 30 ngày, trừ Chuyến có Cờ vi phạm hoặc có khiếu nại; ảnh Báo hỏng giữ theo phiếu. Ảnh được thu nhỏ tối đa 1600 px trước khi lưu và trước khi gửi AI.
- **Lý do:** NFR-24 và §6 quyền riêng tư.
- **Đã loại:** MinIO/S3 (thêm dịch vụ); lưu ảnh trong CSDL.

### Frontend, bản đồ và 3D

#### AD-25 — Một ứng dụng Vite, ba cây route `[ADOPTED]` `[CỔNG 2]`

- **Binds:** mọi màn ở `EXPERIENCE.md`, NFR-01, NFR-02, NFR-11, NFR-13
- **Prevents:** trang mở đầu, app người thuê và web quản trị dựng ba bộ linh kiện, ba cách đăng nhập.
- **Rule:** Một ứng dụng `web/` (Vite, React, TypeScript, React Router chế độ data). Ba cây route tải lười: `/` (trang mở đầu và các màn tài khoản), `/app/*` (app người thuê, PWA), `/admin/*` (web quản trị, gồm giám sát 3D). QR trên xe mở `/app/x/<mã xe>`. Đăng nhập xong chuyển theo vai trò: `renter` → `/app`, `operator`/`admin` → `/admin`. Manifest PWA có `scope: /app/`, service worker (vite-plugin-pwa) chỉ lưu vỏ ứng dụng, không lưu dữ liệu API; mất mạng thì hiện dải báo, khóa nút quét và nút kết thúc chuyến (gợi ý C9 cổng 1). Linh kiện là shadcn/ui trong `web/src/components/ui`, token màu và chữ theo `DESIGN.md`, Tailwind v4. Mọi chữ trên giao diện nằm trong mã frontend và phải qua `lint-copy.mjs`.
- **Lý do:** UX đã chốt "một web app, bốn bề mặt"; một origin nên cookie và PWA đơn giản.
- **Đã loại:** hai ứng dụng riêng cho người thuê và quản trị; Next.js (UX đã loại 05/11).

#### AD-26 — Kiểu API sinh từ OpenAPI, lỗi là mã máy

- **Binds:** mọi lời gọi API từ `web/`, NFR-01, NFR-17
- **Prevents:** frontend viết tay kiểu dữ liệu lệch với backend; chữ tiếng Anh từ backend lọt lên màn.
- **Rule:** `web/src/api/schema.d.ts` sinh bằng `openapi-typescript` từ `/openapi.json`; mọi lời gọi qua `openapi-fetch` bọc trong hook TanStack Query. Không viết tay interface cho dữ liệu API. Lỗi API luôn có `error.code` ổn định (ví dụ `UNLOCK_REFUSED` kèm `details.reasons: ["BALANCE_LOW", "HAS_DEBT"]`); frontend ánh xạ mã sang chữ tiếng Việt ở `web/src/copy/errors.ts`. `error.message` của backend chỉ để gỡ lỗi, không hiện cho người dùng.
- **Lý do:** UX "từ chối mở khóa chỉ liệt kê điều kiện trượt, mỗi điều kiện có nút gỡ" cần mã từng lý do.
- **Đã loại:** gửi câu tiếng Việt từ backend; tRPC (không có OpenAPI cho NFR-17).

#### AD-27 — Một thư viện bản đồ, một phép quy đổi tọa độ

- **Binds:** FR-06, FR-07, FR-11, FR-18, FR-22, FR-30, FR-46, nhịp 6 trang mở đầu, gate1 F2
- **Prevents:** bản đồ người thuê và bản đồ đội xe dùng hai thư viện; khung cuối cảnh 3D lệch lớp bản đồ bấm được; Xe trong cảnh 3D lệch vị trí thật.
- **Rule:** Mọi bản đồ 2D dùng MapLibre GL qua một bộ bọc ở `web/src/map/`. Nền bản đồ là tệp PMTiles cắt vùng TP.HCM (Protomaps), đặt ở `web/public/tiles/`, phục vụ cùng origin; không phụ thuộc dịch vụ tile ngoài khi demo. Hình học 3D của Cơ sở N và mặt nổi A–B–N dựng từ cùng trích xuất OSM. Một hàm duy nhất `web/src/three/geo.ts → geoToScene(lon, lat)` quy đổi tuyến tính (mặt phẳng tiếp tuyến cục bộ, 1 đơn vị = 1 m, trục +X về đông, −Z về bắc, gốc ở tâm Cơ sở N ghi thành hằng số trong tệp) dùng cho trang mở đầu, giám sát 3D, để căn nhịp 6 với MapLibre, **và** cho script sinh mô hình `tools/models` (script import đúng tệp này, không chép lại công thức), nên GLB campus và vị trí Xe lúc chạy cùng một phép chiếu. Ranh Cơ sở N gồm cả khu ký túc xá Green Living Hub phía nam (nguồn `backend/app/seed/osm_data.py`, phần mở rộng đo trên ảnh Esri, ghi nguồn trong chú thích; correct course 13/12/2026). Gốc của `geoToScene` giữ nguyên tâm ranh giới OSM gốc.
- **Lý do:** bản thử đã dùng MapLibre; cổng 1 F2 đòi chung hình học.
- **Đã loại:** Leaflet (raster, khó khớp 3D); Mapbox GL (cần khóa, tính phí); tile của OpenStreetMap.org (chính sách sử dụng không cho tải nặng).

#### AD-28 — 3D: WebGL là đường chính, mô hình sinh lúc build `[CỔNG 2]`

- **Binds:** FR-46, NFR-23, trang mở đầu, ba điểm nhấn 3D của app, gate1 F1
- **Prevents:** trang mở đầu và giám sát 3D dựng hai bộ mô hình xe; tính hình học nặng trên máy người xem; trang trắng khi máy không có WebGPU.
- **Rule:** Mọi cảnh dùng React Three Fiber 9 + three 0.187 + drei 10. Trình vẽ là `WebGLRenderer`, hậu kỳ bằng `@react-three/postprocessing` (SMAA, N8AO). Trang mở đầu cũng dùng `WebGLRenderer`: spike WebGPU (story 14.1 cũ) đóng ngày 13/12/2026, vì cách nâng chất lượng đã chọn là ánh sáng nướng và cảnh dày, không phải đổi trình vẽ. Mọi mô hình (điện thoại, ba Loại xe, Cơ sở N, ký túc xá, bãi, vật thể cảnh) sinh bằng script Node ở `tools/models/` (LatheGeometry, ExtrudeGeometry có vát, TubeGeometry, manifold-3d cho phép cộng trừ khối), dựng theo ảnh thật, rồi xuất GLB nén meshopt vào `web/public/models/`; trình duyệt chỉ tải GLB. Không nhập mô hình tải về hay mua, không dùng Blender (correct course 13/12/2026); scooter giữ nguồn từ tệp CAD của người làm đồ án. Ánh sáng tĩnh (bóng, AO) được phép nướng vào texture bằng script trong cùng đường ống; bước nướng chạy bằng một lệnh và cho kết quả tất định. Mỗi mô hình mới qua audit thẩm mỹ: xem trong cảnh có ánh sáng, chụp cùng góc với ảnh thật để so. Ngân sách tải của trang mở đầu tính theo chương: lượt tải đầu (những gì chương đầu cần) ≤ 4 MiB, các chương sau tải nền trước khi máy quay tới, `verify` thoát 1 khi vượt. Cùng một GLB xe dùng cho trang mở đầu, thẻ xe, màn mở khóa, màn kết thúc chuyến và giám sát 3D (bản rút gọn cho xe ở xa). Xe trong giám sát dùng `InstancedMesh` theo Loại xe, vị trí nội suy giữa hai bản tin. Máy quay trang mở đầu là cặp `CatmullRomCurve3` (vị trí, điểm nhìn) do mình viết, đọc tiến độ cuộn 0–1; tiến độ làm mượt chỉ dùng cho hình. Chữ trên cảnh là HTML đè, không dùng `Text` của drei. DPR tối đa 1,5; làm nóng shader bằng `compileAsync`. Không có WebGL: trang mở đầu hiện chữ và nút trên nền tĩnh, công tắc 3D bị tắt kèm câu giải thích, thẻ xe dùng ảnh tĩnh. Giảm chuyển động: máy quay nhảy thẳng tới nhịp.
- **Lý do:** NFR-23 đo trên laptop demo; drei `Text` và postprocessing chưa chạy với WebGPU (research-3d.md); SM-C3 không lấy thời gian của luồng chính.
- **Đã loại:** R3F 10 (alpha); Theatre.js (bản mới nhất tìm được là 0.7, phải thử trước); mô hình từ Fusion/Blender (UX đã chốt dựng bằng code); mô hình tải về có giấy phép mở hoặc mua, Blender nướng ánh sáng, Photorealistic 3D Tiles của Google cho chương thành phố (correct course 13/12/2026: người làm đồ án chọn dựng bằng script, audit chất lượng cao); `WebGPURenderer` (spike đóng 13/12/2026).

### Công cụ demo, dịch vụ ngoài, triển khai, kiểm thử

#### AD-29 — Docker Compose một lệnh, HTTPS công khai qua tunnel `[CỔNG 2]`

- **Binds:** NFR-13, NFR-15, NFR-16, FR-02, FR-04, FR-16, FR-09 (camera, QR), FR-28 (QR in sẵn), FR-32, FR-48, FR-47
- **Prevents:** demo chạy được trên máy này nhưng không trên máy khác; điện thoại không mở được camera vì không có HTTPS; IPN của VNPay không tới; QR đã in và link trong email chết sau mỗi lần khởi động lại.
- **Rule:** `compose.yaml` ở gốc repo khởi chạy toàn bộ bằng `docker compose up`: `db`, `mqtt`, `api` (chạy `alembic upgrade head` rồi seed nếu CSDL trống), `web` (Caddy phục vụ bản build của `web/` và proxy `/api` tới `api`, tắt buffer cho SSE, không proxy `/internal`), `sim`, `mailpit`, `backup`. Volume của Postgres 18 gắn vào `/var/lib/postgresql` (đường dẫn mới của ảnh 18). Mọi URL tuyệt đối (QR trên Xe, link trong email, IPN và return URL của VNPay) dựng từ một biến `PUBLIC_BASE_URL`; QR chứa `PUBLIC_BASE_URL/app/x/<qr_token>` và màn quét cũng nhận riêng `qr_token`, nên in QR một lần cho một tên miền cố định. Profile `tunnel` thêm container tunnel có **tên miền cố định** trỏ vào `web` (khuyến nghị ngrok dev domain miễn phí, câu Q3 cổng 2); không dùng Cloudflare quick tunnel làm đường chính vì nó đổi tên miền mỗi lần chạy và không hỗ trợ SSE. Mọi bí mật nằm ở `.env` (có `.env.example`, không commit `.env`). Container `backup` chạy `pg_dump -Fc` theo chu kỳ, giữ N bản, có `infra/backup/restore.sh` khôi phục sang CSDL trống. Khi phát triển, Vite dev server proxy `/api` tới `api` để cùng origin.
- **Lý do:** NFR-16; camera và GPS trình duyệt cần HTTPS; IPN URL của VNPay đặt cố định theo terminal.
- **Đã loại:** PaaS miễn phí rời rạc (backend ngủ, không có MQTT); Kubernetes; Cloudflare quick tunnel (tên miền ngẫu nhiên, không có SSE).

#### AD-30 — Trình giả lập chỉ là một thiết bị, bảng điều khiển đi qua backend

- **Binds:** FR-39, FR-44, FR-49, FR-51, FR-52, NFR-07, NFR-08, NFR-11, NFR-22, NFR-23, PRD §4.12
- **Prevents:** Trình giả lập ghi thẳng CSDL nên kiểm chứng FR-39 vô nghĩa; bảng điều khiển demo mở được mà không đăng nhập Quản trị viên.
- **Rule:** `simulator/` là tiến trình Python riêng, mỗi Xe ảo là một client MQTT với Mã thiết bị thật trong CSDL, gửi bản tin theo chu kỳ FR-39 và trả `ack` cho lệnh. Trình giả lập biết danh sách Xe ảo qua tin nhắn giữ lại (retained) `sim/control/fleet` do backend phát mỗi khi danh mục Xe đổi (gồm cả Xe thêm lúc chạy như UJ-5), và tự tính khóa bí mật theo AD-6. Kịch bản (chạy theo tuyến, tụt pin, phanh gấp, tăng tốc gấp, đổ xe, mất kết nối, di chuyển khi không có Chuyến) nhận qua chủ đề `sim/control/<lệnh>`; chỉ tài khoản dịch vụ của backend được publish chủ đề này. Màn Trình giả lập trong web quản trị gọi `POST /api/v1/staff/sim/*` (quyền Quản trị viên), backend kiểm quyền rồi publish. Dữ liệu lịch sử (1.000 Chuyến mẫu, vài nghìn Chuyến cho học máy, ba kiểu Người thuê, hao mòn Xe) sinh bằng lệnh `uv run python -m app.cli seed-history`, đi qua service miền của backend (cùng hàm Cước, cùng sổ cái) với đồng hồ giả truyền vào từng lời gọi (không đổi đồng hồ toàn cục của tiến trình đang chạy), không ghi SQL thô; bản ghi lịch sử có cờ `is_seed`, mọi mốc thời gian của seed kết thúc trước "bây giờ", và seed chạy khi job Cảnh báo, thông báo, SSE tắt (lệnh CLI chạy ngoài tiến trình `api` hoặc lúc `api` chưa khởi động lịch chạy), nên không sinh Cảnh báo hay thông báo giả. Tuyến chạy của Xe ảo lấy từ tệp tuyến đã cache, không gọi dịch vụ tìm đường mỗi chuyến.
- **Lý do:** addendum "bảng này chỉ ra lệnh cho Trình giả lập, không ghi thẳng vào CSDL".
- **Đã loại:** Trình giả lập gọi HTTP API riêng; sinh dữ liệu lịch sử bằng SQL thô (dữ liệu không đi qua luật Cước, Ví).

#### AD-31 — Dịch vụ tìm đường và email đi qua cổng, có cache và bản giả

- **Binds:** FR-02, FR-04, FR-11, FR-14, FR-32, UC09
- **Prevents:** hết hạn mức tìm đường giữa buổi demo; email OTP không tới thì không demo được đăng ký.
- **Rule:** `integrations/routing` gọi OpenRouteService profile `cycling-regular` cho cả ba Loại xe, qua host mới `https://api.heigit.org/openrouteservice/v2/directions/...` (host cũ `api.openrouteservice.org` đã ngừng từ 11/2026; host đặt ở `.env`); kết quả cache trong bảng `route_cache` theo cặp điểm làm tròn 5 chữ số thập phân (khoảng 1 m); timeout 3 giây; lỗi thì không có Tuyến gợi ý và km tính theo thực tế. `integrations/email` gửi SMTP với mẫu thư tiếng Việt; khi demo dùng SMTP thật miễn phí (Gmail có mật khẩu ứng dụng, hoặc Brevo gói miễn phí), thử trước với hộp thư UEH thật; khi phát triển và khi dự phòng demo dùng Mailpit (xem thư trên giao diện Mailpit). Mỗi adapter có bản giả cho kiểm thử. Hai đầu đều trong Cơ sở N thì không hỏi dịch vụ ngoài mà đi theo mạng đường nội bộ dùng chung với Xe ảo (`integrations/routing/campus.py`, 15/12/2026), vì dữ liệu công cộng thiếu đường nội bộ và cầu nên chỉ scooter điện ra đường phố.
- **Lý do:** ORS miễn phí 2.000 lượt/ngày, 40 lượt/phút; PRD §7 rủi ro email vào spam.
- **Đã loại:** OSRM tự dựng (xử lý dữ liệu OSM Việt Nam, thêm container nặng); dịch vụ tìm đường trả phí.

#### AD-32 — Mỗi FR, NFR có một kiểm tra đối chiếu cột Kiểm chứng

- **Binds:** FR-01..FR-55, NFR-01..NFR-24, SM-1
- **Prevents:** yêu cầu "xong" mà chưa ai chạy đúng điều kiện đạt khi demo; trượt điểm vì một yêu cầu bị quên.
- **Rule:** Mỗi yêu cầu có ít nhất một kiểm tra viết theo đúng câu ở cột Kiểm chứng: kiểm thử API (`pytest` + `httpx.AsyncClient`, Postgres thật trong compose `test`), kiểm thử giao diện (Playwright), kịch bản Trình giả lập, script đánh giá ML, hoặc một dòng trong kịch bản demo thủ công `docs/demo/checklist.md` khi máy không kiểm được (NFR-01 trên điện thoại thật, NFR-13 biểu tượng ổ khóa). Kiểm thử gắn mã: `@pytest.mark.req("FR-13")` và `test.describe("FR-24 …")`. Script `scripts/trace.py` liệt kê 79 yêu cầu và kiểm tra tương ứng; yêu cầu không có kiểm tra là lỗi CI. Kiểm thử dùng adapter giả cho AI, VNPay, tìm đường, email và đồng hồ giả (không `sleep` 30 giây thật).
- **Lý do:** quy tắc chấm điểm trừ mỗi yêu cầu không demo được (PRD §0).
- **Đã loại:** đặt mục tiêu độ phủ mã (PRD §8.2 đã loại "test coverage 60%").

#### AD-33 — Bộ mã dùng chung khai báo một chỗ, thông báo có khóa gộp

- **Binds:** FR-12, FR-19, FR-20, FR-21, FR-26, FR-27, FR-42, FR-44, FR-49, FR-50, FR-54, AD-20, AD-26
- **Prevents:** hai story đặt hai bộ tên cho cùng loại lỗi, loại khiếu nại, loại thông báo; schema AI và cột CSDL dùng danh sách khác nhau; nhắc 80% số dư sinh mỗi 10 giây một thông báo; yêu cầu trả xe sinh hai lần.
- **Rule:** Mọi bộ mã dùng chung là `StrEnum` trong `backend/app/core/enums.py`, xuất qua OpenAPI; CSDL lưu đúng giá trị này (kiểu `text` + `CHECK`), schema đầu ra AI dùng đúng enum này, frontend ánh xạ sang chữ tiếng Việt. Bộ mã ban đầu: loại lỗi Báo hỏng `tire`, `brake`, `handlebar`, `chain_pedal`, `broken`, `other`; mức `minor`, `major`; loại khiếu nại `gps_route`, `wrong_time`, `broken_mid_trip`, `cannot_end`, `double_charge`, `other`, cộng `unclassified` khi AI lỗi; loại Cảnh báo `low_battery`, `offline`, `moving_without_trip`, `out_of_zone`, `fall`, `odd_route`, `odd_battery_drain`; mã yếu tố FR-49 trùng tên đặc trưng trong `ml/features.py`; lý do từ chối mở khóa `BALANCE_LOW`, `HAS_DEBT`, `BATTERY_LOW`, `MAJOR_DAMAGE_OPEN`, `HAS_ACTIVE_TRIP`, `ACCOUNT_LOCKED`. Sáu loại thông báo FR-20 và nơi phát: `trip_ended` (`trips`, khóa `trip:<id>`), `balance_low` (`wallet`, khóa `low:<txn id>`), `damage_resolved` (`maintenance`, khóa `damage:<id>`), `fare_80` (`trips`, ghi `trip.fare_warned_at`, mỗi Chuyến một lần), `complaint_result` (`wallet`, khóa `complaint:<id>`), `return_requested` (`trips`, ghi `trip.return_requested_at`, mỗi Chuyến một lần). `support.notify(kind, recipient, dedupe_key, payload)` bỏ qua khi trùng `dedupe_key`. Thêm giá trị mới vào một bộ mã là việc của spine (sửa AD này), không của từng story.
- **Lý do:** cổng 2 cần một danh sách đóng để hai người dựng app và web quản trị không lệch tên.
- **Đã loại:** để từng story tự đặt mã; lưu chữ tiếng Việt làm giá trị trong CSDL.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Từ điển thuật ngữ → tên trong mã | Xe `vehicle`, Loại xe `vehicle_type` (`e_scooter`, `e_bike`, `bike`), Trạng thái xe `vehicle_status` (`available`, `reserved`, `in_trip`, `low_battery`, `maintenance`, `offline`), Mã thiết bị `device_code`, Bãi xe `station`, Dock sạc `charging_dock`, Cơ sở `campus` (`A`, `B`, `N`), Vùng hoạt động `zone` kind `operating`, Vùng cấm đỗ `zone` kind `no_parking`, Chuyến `trip`, Đặt giữ `reservation`, Tuyến gợi ý `suggested_route`, Lệch tuyến `off_route`, Cước `fare`, Bảng giá `tariff`, Ví `wallet`, Giao dịch `wallet_txn`, Nợ cước `debt`, Báo hỏng `damage_report`, Cảnh báo `alert`, Lệnh xe `vehicle_command`, Ảnh trả xe `trip_photo` kind `return`, Ảnh đội mũ `trip_photo` kind `helmet`, Cờ vi phạm `violation_status` (`none`, `pending`, `confirmed`, `dismissed`), Sự kiện lái `driving_event` (`hard_brake`, `hard_accel`, `fall`, `overspeed`), Điểm lái `driving_score`, Nguy cơ hỏng `failure_risk`, Nhóm hành vi `behavior_cluster`, Người thuê `renter` (`student`, `staff`), Nhân viên vận hành `operator`, Quản trị viên `admin`, Khóa tài khoản `account_locked`, Khóa đăng nhập tạm thời `login_locked_until`, Trình giả lập `simulator`. Không dùng từ đồng nghĩa khác trong mã, API, CSDL. |
| Tên bảng, cột, tệp | Bảng và cột `snake_case` số ít (`trip`, `wallet_txn`). Tệp Python `snake_case.py`; tệp React `PascalCase.tsx` cho linh kiện, `camelCase.ts` cho hàm. Route frontend tiếng Anh không dấu (`/app/trips/:id`); chữ trên màn là tiếng Việt. |
| ID | Khóa chính `uuid` (sinh bằng `gen_random_uuid()`). Mã cho người đọc tách riêng: mã xe `N-05`, mã chuyến hiển thị 8 ký tự đầu của uuid. Mã thiết bị dạng `dev-` + 12 ký tự ngẫu nhiên. |
| Thời gian | CSDL `timestamptz` lưu UTC; API trả ISO 8601 có múi giờ; hiển thị và gom nhóm báo cáo theo `Asia/Ho_Chi_Minh` (khung giờ, ngày, giờ cao điểm tính theo giờ Việt Nam). Mọi chỗ cần "bây giờ" gọi `core.clock.now()` để kiểm thử và seed dùng đồng hồ giả. |
| Tiền, quãng đường, pin | Tiền số nguyên đồng; quãng đường số nguyên mét (hiển thị km một chữ số lẻ, dấu phẩy); thời lượng số nguyên giây; pin số nguyên 0–100; định dạng hiển thị theo `EXPERIENCE.md` mục Voice and Tone ("3.500đ", "0,5 km"). |
| JSON API | `snake_case`; tiền tố `/api/v1`; danh sách trả `{ items, page, page_size, total }`, `page_size` mặc định 20, tối đa 50 (NFR-11); lọc bằng query string. |
| Lỗi API | Luôn `{ "error": { "code": "SCREAMING_SNAKE", "message": "…", "details": {…} } }`, kể cả lỗi kiểm tra dữ liệu 422 (bọc lại handler mặc định của FastAPI). 401 chưa đăng nhập, 403 sai quyền hoặc sai chủ sở hữu, 404 không có, 409 xung đột trạng thái (xe đã bị giữ, đã có lệnh chờ), 422 dữ liệu sai miền, 202 khi đã gửi Lệnh xe và đang chờ. |
| Thay đổi trạng thái | Chỉ trong `service.py`, mỗi lời gọi service ghi là một giao dịch CSDL (`async with session.begin()`); router không mở giao dịch; repo không commit. |
| Sự kiện | Tên `<mô-đun>.<quá_khứ>`; payload có `id` tài nguyên và `at`; chỉ phát sau commit (AD-3). |
| Nhật ký ứng dụng | Log JSON một dòng (`structlog` hoặc `logging` cấu hình JSON) có `request_id`, `user_id`, `vehicle_id` khi có; không log mật khẩu, OTP, token, ảnh, khóa API, nội dung chat. |
| Cấu hình | Bí mật và chu kỳ ở `.env` qua `core/config.py`; giá trị FR-55 qua `catalog.settings` (AD-18). Không đọc `os.environ` ở chỗ khác. |
| Phong cách mã Python | `ruff` (lint + format), kiểu chú thích đầy đủ cho service và schema; Pydantic schema tách `…In`, `…Out`, `…Admin`. |
| Phong cách mã TypeScript | `strict: true`; Biome (lint + format); server state chỉ qua TanStack Query; state cục bộ của cảnh 3D qua một store Zustand duy nhất cho mỗi cảnh; không dùng `any` cho dữ liệu API. |
| Chữ trên giao diện | Tiếng Việt, theo `EXPERIENCE.md` và `.claude/skills/design-hybrid/references/copy-vi.md`; không có mã FR, UC trên màn; mọi chuỗi mới qua `lint-copy.mjs` trước khi merge. |
| Commit và nhánh | Một story một nhánh; tin nhắn commit tiếng Việt, câu đầu nói việc đã làm; ghi mã FR liên quan ở thân commit. |

## Stack

| Name | Version |
| --- | --- |
| Python | 3.13 (ảnh `python:3.13-slim`) |
| uv | 0.13.10 |
| FastAPI | 0.165.0 |
| Pydantic | 2.14.4 |
| pydantic-settings | 2.16.3 |
| SQLAlchemy (async) | 2.1.9 |
| asyncpg | 0.32.0 |
| Alembic | 1.20.1 |
| GeoAlchemy2 | 0.21.0 |
| uvicorn | 0.54.0 |
| sse-starlette | 3.7.1 |
| aiomqtt | 2.5.1 |
| APScheduler | 3.11.3 |
| scikit-learn | 1.9.1 |
| pandas | 3.1.1 |
| anthropic (Python SDK) | 2.14.0 |
| PyJWT | 2.15.1 |
| bcrypt | 5.0.0 |
| openpyxl | 3.1.5 |
| pytest | 9.2.0 |
| httpx | 0.29.0 |
| ruff | 0.17.6 |
| PostgreSQL + PostGIS (ảnh `postgis/postgis`) | 18-3.7 |
| EMQX | 5.9.4 (BSL 1.1, một nút) |
| Caddy | 2.11.9 |
| Mailpit | 1.34.0 |
| ngrok agent (ảnh `ngrok/ngrok`, profile `tunnel`) | 3.39.13 |
| Node.js | 26 LTS (26.13.1) |
| TypeScript | 5.9.3 (openapi-typescript 7.13 còn đòi peer TS 5) |
| Vite | 8.4.0 |
| @vitejs/plugin-react | 6.3.0 |
| React | 19.3.1 (ghim đúng; R3F 9.8 nhận React dưới 19.4) |
| React Router | 8.5.3 |
| @tanstack/react-query | 5.108.4 |
| Tailwind CSS | 4.3.5 |
| shadcn (CLI) | 4.23.1 |
| Motion | 14.14.0 |
| zod | 4.6.7 |
| react-hook-form | 7.92.0 |
| Recharts | 3.11.2 |
| openapi-typescript | 7.13.0 |
| openapi-fetch | 0.17.0 |
| vite-plugin-pwa | 2.0.0 |
| maplibre-gl | 6.20.0 (nâng từ 5.24.1 ngày 28/11/2026: 5.x dính GHSA-jrc7-96c5-q579, không có bản 5.x đã vá) |
| pmtiles | 4.5.0 |
| @protomaps/basemaps | 5.7.2 |
| three | 0.187.0 (ghim đúng; postprocessing nhận three dưới 0.188) |
| @react-three/fiber | 9.8.2 |
| @react-three/drei | 10.7.9 |
| @react-three/postprocessing | 3.2.2 |
| zustand | 5.1.0 |
| manifold-3d | 3.5.5 |
| @gltf-transform/core, functions, extensions | 4.5.1 |
| meshoptimizer | 1.3.0 (bộ mã hóa meshopt cho gltf-transform) |
| Biome | 2.6.9 |
| Vitest | 5.1.2 |
| Playwright | 1.65.1 |

## Structural Seed

### Cây thư mục

Repo là thư mục `DATN` hiện có. Thư mục `app/` (kế hoạch Flutter 07/2026) không dùng nữa vì app người thuê đã chốt là PWA; `backend/docker-compose.yml` cũ thay bằng `compose.yaml` ở gốc; `firmware/` giữ cho đồ án tốt nghiệp, ngoài phạm vi môn học.

```text
DATN/
  compose.yaml                 # NFR-16: một lệnh docker compose up
  .env.example                 # mọi biến cấu hình và bí mật (không commit .env)
  package.json                 # npm workspaces: web, tools/models
  backend/                     # uv project, FastAPI
    pyproject.toml
    app/
      main.py                  # tạo app, lifespan: MQTT consumer, scheduler, SSE hub
      core/                    # config, db, clock, security, permissions, audit, events, sse, errors, settings_registry
      modules/
        accounts/ discovery/ trips/ wallet/ fleet/ maintenance/ catalog/ reports/ support/ simcontrol/
          router.py schemas.py service.py repo.py models.py   # mỗi mô-đun đúng năm tệp này (thêm tệp con khi lớn)
      integrations/            # port + adapter thật + adapter giả
        ai/ vnpay/ routing/ email/ mqtt/ media/
      ml/                      # features, train, score, eval/
      jobs/                    # registry.py (danh sách job), từng job gọi service
      cli.py                   # create-admin, seed-catalog, seed-history, export-openapi
    migrations/                # Alembic
    prompts/                   # prompt AI có số phiên bản
    tests/
      acceptance/              # một tệp mỗi nhóm FR, marker req
      unit/
      fixtures/                # 30 ảnh mẫu mỗi loại chấm ảnh, 30 khiếu nại gán nhãn
  simulator/                   # uv project, chỉ nói MQTT
    sim/ (fleet.py, vehicle.py, scenarios.py, routes/)
  web/                         # Vite app duy nhất
    src/
      routes/landing/ routes/auth/ routes/app/ routes/admin/
      api/                     # schema.d.ts sinh tự động + client
      components/ui/           # shadcn/ui
      components/              # linh kiện dùng chung theo DESIGN.md
      map/                     # bộ bọc MapLibre
      three/                   # geo.ts, models.ts (nạp GLB), campus/, landing/ (máy quay, nhịp), monitor/
      copy/                    # chữ tiếng Việt, errors.ts
      lib/                     # sse.ts, format.ts (tiền, km, giờ)
    public/models/  public/tiles/
    e2e/                       # Playwright
  tools/models/                # script Node sinh GLB lúc build
  infra/
    caddy/Caddyfile
    emqx/                      # cấu hình authn/authz HTTP, ACL
    backup/                    # backup.sh, restore.sh
  scripts/trace.py             # bảng truy vết 79 yêu cầu → kiểm tra
  docs/
    api/device-contract.md     # hợp đồng MQTT (AD-6)
    demo/checklist.md          # kịch bản demo thủ công
```

### Mô hình dữ liệu (từ kho DFD D1–D18)

```mermaid
erDiagram
  user_account ||--o| wallet : "có (Người thuê)"
  user_account ||--o{ otp_code : ""
  user_account ||--o{ auth_token : "đặt lại, đặt mật khẩu"
  campus ||--o{ station : ""
  campus ||--o{ zone : ""
  station ||--o{ charging_dock : ""
  station ||--o{ vehicle : "đang đỗ"
  vehicle ||--o{ telemetry : ""
  vehicle ||--o{ driving_event : ""
  vehicle ||--o{ vehicle_status_history : ""
  vehicle ||--o{ maintenance_period : ""
  vehicle ||--o{ vehicle_command : ""
  vehicle ||--o{ alert : ""
  vehicle ||--o{ reservation : ""
  vehicle ||--o{ trip : ""
  user_account ||--o{ reservation : ""
  user_account ||--o{ trip : ""
  tariff ||--o{ trip : "áp dụng"
  trip ||--o{ trip_photo : "đội mũ, trả xe"
  trip ||--o{ driving_event : ""
  trip ||--o| complaint : ""
  wallet ||--o{ wallet_txn : ""
  wallet ||--o{ payment_order : ""
  trip ||--o| wallet_txn : "trừ cước"
  complaint ||--o| wallet_txn : "hoàn"
  vehicle ||--o{ damage_report : ""
  trip ||--o{ damage_report : "gửi trong chuyến"
  user_account ||--o{ notification : ""
  user_account ||--o{ audit_log : "thao tác"
  model_run ||--o{ failure_risk : ""
  model_run ||--o{ demand_forecast : ""
  model_run ||--o{ behavior_cluster : ""
  behavior_cluster ||--o{ cluster_member : ""
  vehicle ||--o{ failure_risk : ""
  station ||--o{ demand_forecast : ""
```

| Kho DFD | Bảng | Cột chính (ngoài id, thời điểm tạo) | Mô-đun sở hữu |
| --- | --- | --- | --- |
| D1 Tài khoản | `user_account`, `otp_code`, `auth_token` | email, password_hash, role, renter_kind, status (chờ kích hoạt, hoạt động, vô hiệu), account_locked, failed_logins, login_locked_until, token_version, họ tên; mã băm, mục đích, hạn, đã dùng | `accounts` |
| D2 Xe | `vehicle`, `vehicle_status_history`, `maintenance_period` | code, vehicle_type, campus, qr_token, device_code, device_secret_hash, status, battery_pct, last_location, lock_state, speed, last_seen_at, station_id, added_at; vào/ra bảo trì (mỗi lần một dòng, cho FR-49) | `fleet` |
| D3 Bãi xe và vùng | `campus`, `station`, `charging_dock`, `zone` | location, radius_m, capacity, campus_id; zone kind, vehicle_type (cho vùng hoạt động), polygon | `catalog` |
| D4 Bản tin xe | `telemetry`, `driving_event` | vehicle_id, device_ts, received_at, location, speed, lock_state, accel, tilt, battery_pct; kind, ts, location, trip_id, source (thiết bị, server), weight_used | `fleet` |
| D5 Bảng giá | `tariff` | renter_kind, vehicle_type, unlock_fee, per_minute, per_km, effective_from | `catalog` |
| D6 Chuyến | `trip`, `trip_photo`, `helmet_check` | renter_id, vehicle_id, tariff_id, unlock_command_id, lock_command_id (UNIQUE), helmet_check_id, fare_warned_at, return_requested_at, started_at, ended_at, destination_station_id, end_station_id, suggested_route, suggested_route_m, actual_m, off_route, billed_m, billed_minutes, fare, driving_score, score_weights, rating, comment, violation_status, reviewed_by, reviewed_at, is_seed; kind, attempt, media_key, ai_verdict, ai_detail; helmet_check: renter_id, vehicle_id, media_key, ai_verdict, expires_at | `trips` |
| D7 Ví và giao dịch | `wallet`, `wallet_txn`, `payment_order` | balance, debt; kind (nạp, trừ cước, hoàn, nạp thủ công, hoàn thủ công), amount, balance_after, debt_after, idempotency_key, reason, actor_id, trip_id, complaint_id; vnp_txn_ref, amount, status | `wallet` |
| D8 Báo hỏng | `damage_report` | vehicle_id, trip_id, reporter_id, description, media_keys, reported_category, ai_category, ai_severity, category, severity, status, assignee_id, internal_note, closed_at | `maintenance` |
| D9 Thông báo | `notification` | recipient_id, kind (6 loại FR-20), payload, read_at | `support` |
| D10 Nhật ký thao tác | `audit_log` | actor_id, action, entity, entity_id, old_value, new_value (jsonb) | `core.audit` (ghi), `reports` (đọc) |
| D11 Đặt giữ | `reservation` | renter_id, vehicle_id, expires_at, status (đang giữ, đã dùng, hết hạn, đã hủy) | `trips` |
| D12 Khiếu nại | `complaint` | trip_id, renter_id, content, ai_category, ai_summary, category, status (chờ, chấp nhận, từ chối), refund_amount, decided_by, decided_at, internal_note | `wallet` |
| D13 Lệnh xe | `vehicle_command` | vehicle_id, kind, purpose, requested_by, status, sent_at, deadline_at, acked_at, late_ack_at | `fleet` |
| D14 Cảnh báo | `alert` | vehicle_id, kind, source (ngưỡng, học máy), severity, dedupe_key, status, assignee_id, opened_at, claimed_at, resolved_at, last_seen_at | `fleet` |
| D15 Nguy cơ hỏng | `failure_risk`, `model_run` | run_id, vehicle_id, risk, top_factors | `ml` |
| D16 Dự báo nhu cầu | `demand_forecast` | run_id, station_id, slot_start, predicted_rentals, suggestion (thêm, bớt, giữ) | `ml` |
| D17 Nhóm hành vi | `behavior_cluster`, `cluster_member` | run_id, suggested_name, name, centroid; renter_id | `ml` |
| D18 Cấu hình hệ thống | `system_setting` | key, value (jsonb), updated_by | `catalog` |
| (hạ tầng) | `route_cache` | origin, destination, line, length_m, duration_s, fetched_at | `discovery` |

### API theo nhóm use case

Mọi đường dẫn có tiền tố `/api/v1`. Quyền chi tiết khai báo ở từng endpoint theo AD-16; cột Vai trò chỉ tóm tắt.

| Nhóm | Endpoint chính | Use case | Vai trò |
| --- | --- | --- | --- |
| Tài khoản | `POST /auth/register`, `/auth/verify-otp`, `/auth/resend-otp`, `/auth/login`, `/auth/logout`, `/auth/password/forgot`, `/auth/password/reset`; `GET/PATCH /me/profile`; `POST /me/password` (đổi mật khẩu, mọi vai trò có tài khoản) | UC01–UC05 | Khách, mọi vai trò |
| Bản đồ công khai | `GET /public/map` (Xe cho thuê được, Bãi xe, quãng đường còn đi được), `GET /public/tariffs`, `GET /public/vehicles/<mã>` (mở từ QR) | UC08 | Khách |
| Tuyến và ước tính | `POST /me/route-estimates` (điểm đến → tuyến, thời gian, Cước ước tính, nhắc pin) | UC09 | Người thuê |
| Đặt giữ | `POST /me/reservations`, `DELETE /me/reservations/current` | UC10 | Người thuê |
| Mở khóa | `POST /me/unlock-checks` (điều kiện FR-10, có cần Ảnh đội mũ không), `POST /me/helmet-checks` (ảnh → `helmet_check_id`), `POST /me/unlocks` (mã xe hoặc qr_token, `helmet_check_id` khi cần; 202 + command_id), `GET /me/unlocks/<command_id>` | UC11, UC12 | Người thuê |
| Chuyến đang chạy | `GET /me/trips/current`, `PUT /me/trips/current/destination`, `POST /me/trips/current/return-photos`, `POST /me/trips/current/end` (202 + command_id), `POST /me/trips/<id>/rating` | UC13–UC17 | Người thuê |
| Lịch sử chuyến | `GET /me/trips`, `GET /me/trips/<id>` (lộ trình, Cước, Điểm lái, Sự kiện lái) | UC18 | Người thuê |
| Chuyến bên quản trị | `GET /staff/trips` (lọc thời gian, Loại xe, Người thuê, Cờ vi phạm), `GET /staff/trips/<id>`, `POST /staff/trips/<id>/violation-review` | UC47, UC34 | Nhân viên (không thấy Cước), Quản trị viên |
| Ví và nạp tiền | `GET /me/wallet`, `GET /me/wallet/transactions`, `POST /me/topups`, `GET /me/topups/<id>`, `GET /payments/vnpay/ipn`, `GET /payments/vnpay/return` | UC19, UC20 | Người thuê; VNPay |
| Khiếu nại | `POST /me/complaints`; `GET /staff/complaints` (lọc theo loại), `PATCH /staff/complaints/<id>` (sửa loại), `POST /staff/complaints/<id>/decision` | UC21–UC23 | Người thuê; Quản trị viên |
| Điều chỉnh số dư | `POST /staff/renters/<id>/wallet-adjustments`, `GET /staff/renters/<id>/transactions` | UC24 | Quản trị viên |
| Thiết bị | MQTT `v1/dev/<mã>/telemetry`, `/ack`, `/cmd`; `POST /internal/mqtt/auth`, `/internal/mqtt/acl` trên cổng nội bộ 8001 (chỉ EMQX gọi, không qua Caddy) | UC25, UC28 | Thiết bị IoT |
| Đội xe | `GET /staff/fleet` (ảnh chụp toàn đội), `GET /staff/vehicles` (lọc Loại xe, trạng thái, pin, Bãi xe), `GET /staff/vehicles/<id>` | UC26 | Nhân viên |
| Lệnh từ xa, bảo trì | `POST /staff/vehicles/<id>/commands` (khóa, mở, còi), `GET /staff/commands/<id>`, `POST /staff/vehicles/<id>/maintenance` (vào, ra) | UC27, UC29 | Nhân viên |
| Cảnh báo | `GET /staff/alerts`, `POST /staff/alerts/<id>/claim`, `POST /staff/alerts/<id>/resolve`, `GET /staff/work-queue` (hàng việc gộp) | UC30 | Nhân viên |
| Báo hỏng | `POST /me/damage-reports`; `GET /staff/damage-reports`, `PATCH /staff/damage-reports/<id>` (sửa loại, mức, nhận việc, trạng thái, ghi chú) | UC31–UC33 | Người thuê; Nhân viên |
| Nguy cơ hỏng | `GET /staff/failure-risk`, `POST /staff/failure-risk/runs` | UC35 | Nhân viên xem; Quản trị viên chạy lại |
| Danh mục | `POST/PATCH/DELETE /staff/vehicles` (sinh QR, Mã thiết bị, khóa bí mật hiện một lần), `…/stations`, `…/zones`; `POST /staff/tariffs` (thêm dòng có ngày hiệu lực), `PATCH/DELETE /staff/tariffs/<id>` chỉ khi chưa hiệu lực; `GET/PUT /staff/settings` | UC36–UC39, UC49 | Quản trị viên (Nhân viên chỉ GET danh sách Xe, Bãi xe, vùng) |
| Báo cáo | `GET /staff/reports/operations`, `GET /staff/reports/revenue`, `GET /staff/reports/revenue.xlsx`, `GET /staff/forecasts` | UC40–UC42 | Nhân viên (vận hành); Quản trị viên (đủ) |
| Nhóm hành vi | `GET /staff/behavior-clusters`, `POST /staff/behavior-clusters/runs`, `PATCH /staff/behavior-clusters/<id>` (đổi tên) | UC43 | Quản trị viên |
| Người thuê, nhân viên, nhật ký | `GET /staff/renters`, `GET /staff/renters/<id>` (vi phạm, Điểm lái trung bình 10 Chuyến), `POST /staff/renters/<id>/lock`, `/unlock`; `GET/POST/PATCH /staff/staff-accounts`; `GET /staff/audit-logs` | UC06, UC07, UC44 | Nhân viên xem người thuê; Quản trị viên còn lại |
| Hỗ trợ | `POST /me/chat`, `GET /me/notifications`, `POST /me/notifications/<id>/read`, `GET /me/cases`, `GET /me/cases/<loại>/<id>` | UC45, UC46, UC48 | Người thuê |
| Dùng chung | `GET /stream` (SSE), `GET /media/<khóa>`, `GET /me/permissions`, `GET /health` | | theo phiên |
| Công cụ demo | `POST /staff/sim/scenarios`, `GET /staff/sim/status` | (không thuộc FR) | Quản trị viên |

### Hợp đồng bản tin thiết bị (tóm tắt của `docs/api/device-contract.md`)

```json
{
  "topic": "v1/dev/dev-8f3k2m9q1x7a/telemetry",
  "payload": {
    "v": 1,
    "ts": "2026-11-27T01:12:05Z",
    "lat": 10.7101, "lon": 106.6745,
    "speed_kmh": 14.2,
    "lock": "unlocked",
    "accel": { "x": 0.12, "y": -0.31, "z": 9.79 },
    "tilt_deg": 4.0,
    "battery_pct": 82,
    "events": [ { "kind": "hard_brake", "ts": "2026-11-27T01:12:01Z", "lat": 10.7100, "lon": 106.6744 } ]
  }
}
```

`cmd` (QoS 1) mang `{ "v": 1, "cmd_id": "<uuid>", "kind": "lock|unlock|beep", "issued_at": "…", "expires_at": "…" }`, thiết bị bỏ lệnh đã quá `expires_at`; `ack` mang `{ "v": 1, "cmd_id": "<uuid>", "ok": true, "lock": "locked", "ts": "…" }`. Xe đạp thường bỏ `battery_pct`. Chu kỳ: 10 giây khi đang mở khóa hoặc đang chuyển động, 5 phút khi đỗ yên (FR-39); gửi ngay khi có Sự kiện lái, đổ xe hoặc bắt đầu chuyển động lúc đang khóa. Xe khởi động lại mặc định ở trạng thái khóa và gửi một bản tin ngay.

### Gọi mô hình ngôn ngữ

| Hàm (`LlmPort`) | FR | Cách chạy | Timeout | Dự phòng khi lỗi, quá hạn hoặc sai schema |
| --- | --- | --- | --- | --- |
| `chat` | FR-41 | đồng bộ trong request | 5 giây | trả "chatbot tạm bận", không ghi gì |
| `classify_damage_photo` | FR-42 | nền, sau khi lưu phiếu | 10 giây | phiếu "chưa phân loại", Xe chưa bị chặn |
| `check_return_photo` | FR-47 | đồng bộ, từng lần chụp | 10 giây | coi như đạt, không gắn Cờ vi phạm |
| `check_helmet_photo` | FR-48 | đồng bộ, trước mở khóa | 10 giây | chưa xác nhận, mời chụp lại (vẫn chặn mở khóa xe đạp điện) |
| `triage_complaint` | FR-50 | nền, sau khi lưu khiếu nại | 10 giây | loại "chưa phân loại", không có tóm tắt |

### Lịch chạy

| Job | Chu kỳ mặc định | FR |
| --- | --- | --- |
| `commands.expire` | 1 giây | FR-40 |
| `reservations.expire` | 15 giây | FR-08 |
| `alerts.scan` (ngưỡng + Isolation Forest) | 1 phút | FR-27, FR-44 |
| `ml.range.train` | hằng ngày | FR-45 |
| `ml.anomaly.train` | hằng ngày | FR-44 |
| `ml.risk.run` | hằng ngày, có chạy ngay | FR-49 |
| `ml.forecast.run` | hằng ngày | FR-43 |
| `ml.cluster.run` | hằng tuần, có chạy ngay | FR-51 |
| `media.retention` | hằng ngày | NFR-24 |
| `pg_dump` (container `backup`) | hằng ngày | NFR-15 |

### Triển khai

```mermaid
flowchart LR
  subgraph L["Laptop demo: docker compose up"]
    web["web: Caddy :80"]
    api["api :8000"]
    db[("db: postgis :5432")]
    mqtt["mqtt: EMQX :1883"]
    sim["sim"]
    mail["mailpit :8025"]
    bk["backup"]
    tun["tunnel (profile tunnel)"]
  end
  phone["Điện thoại người thuê"] -- "HTTPS URL công khai" --> tun
  vnp["VNPay IPN"] -- "HTTPS" --> tun
  tun --> web
  lap["Trình duyệt laptop: localhost"] --> web
  web --> api
  api --> db
  api --> mqtt
  sim --> mqtt
  bk --> db
  api --> mail
```

Môi trường: `dev` (Vite dev server, Mailpit, adapter giả tùy chọn), `test` (compose riêng, CSDL tạm, mọi adapter giả), `demo` (bản build, SMTP thật, VNPay sandbox, `APP_PROFILE=demo` rút ngắn mốc thời gian). Không có môi trường production.

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| Tài khoản và truy cập (FR-01–06) | `accounts`, `/` route auth | AD-15, AD-16, AD-18 |
| Tìm và thuê xe (FR-07–10, 45, 48) | `discovery`, `trips`, `fleet`, `ml` (FR-45), `integrations/ai` | AD-7, AD-8, AD-9, AD-20, AD-21 |
| Chuyến và Cước (FR-11–15, 47, 52) | `trips`, `catalog.pricing`, `integrations/routing` | AD-9, AD-11, AD-13, AD-18, AD-31 |
| Ví, thanh toán, hoàn tiền (FR-16, 17, 21, 33, 34, 50) | `wallet`, `integrations/vnpay`, `integrations/ai` | AD-12, AD-13, AD-14, AD-17, AD-20 |
| Lịch sử và thông báo (FR-18, 20, 53, 54) | `trips`, `support` | AD-16, AD-19, AD-21 |
| Chatbot (FR-41) | `support`, `integrations/ai` | AD-20, NFR-19 |
| Báo hỏng và bảo trì (FR-19, 25, 26, 42, 49) | `maintenance`, `fleet`, `ml` | AD-7, AD-21, AD-22, AD-24 |
| Giám sát đội xe (FR-22–24, 27, 44, 46) | `fleet`, `ml`, `web/src/three/monitor` | AD-7, AD-8, AD-10, AD-19, AD-27, AD-28 |
| Danh mục (FR-28–30) | `fleet` (Xe), `catalog` (Bãi xe, vùng) | AD-2, AD-5, AD-6 |
| Người dùng, nhật ký, cấu hình (FR-31, 32, 38, 55) | `accounts`, `core.audit`, `catalog.settings` | AD-15, AD-16, AD-17, AD-18 |
| Giá, thống kê, dự báo (FR-35–37, 43, 51) | `catalog`, `reports`, `ml` | AD-13, AD-16, AD-22 |
| Tích hợp IoT (FR-39, 40) | `fleet`, `integrations/mqtt`, `simulator/` | AD-6, AD-8, AD-30 |
| Hiệu năng (NFR-03, 07, 08, 18, 23) | toàn hệ thống | AD-8, AD-19, AD-20, AD-28 |
| Toàn vẹn (NFR-04, 10) | `wallet`, `core.audit` | AD-12, AD-17 |
| Bảo mật (NFR-05, 06, 09, 12, 13, 14, 19, 24) | `core.security`, `core.permissions`, `integrations/media` | AD-6, AD-15, AD-16, AD-24, AD-29 |
| Tin cậy, triển khai (NFR-15–17) | `compose.yaml`, `infra/` | AD-4, AD-29 |
| AI (NFR-20–22) | `integrations/ai`, `ml/eval` | AD-20, AD-21, AD-22 |
| Trang mở đầu (UX) | `web/src/routes/landing`, `web/src/three/landing`, `tools/models` | AD-25, AD-27, AD-28 |

## Kiểm thử theo cột Kiểm chứng

| Dạng kiểm chứng trong PRD | Cách kiểm | Ví dụ |
| --- | --- | --- |
| Hành vi API, số tiền, quyền | `pytest` acceptance, adapter giả, đồng hồ giả | FR-13 "số dư giảm đúng số Cước tính tay"; NFR-04 bấm kết thúc 5 lần, 1 giao dịch; NFR-09 token nhân viên gọi `PUT /staff/tariffs` → 403; FR-53 token nhân viên không có trường `fare`; FR-55 trọng số âm → 422 |
| Phụ thuộc thời gian | `pytest` với `core.clock` giả | FR-08 hết 10 phút (hoặc 2 phút sau khi đổi cấu hình) lượt giữ tự hủy; FR-40 không có ack thì lệnh thất bại ở giây 30; NFR-06 khóa 15 phút |
| Dữ liệu từ Trình giả lập | kịch bản Trình giả lập chạy trong compose `test`, kiểm CSDL và SSE | FR-27 xe đỗ bị di chuyển → Cảnh báo; tắt Xe đang chạy → Cảnh báo sau 1 phút; FR-52 kịch bản 2 phanh gấp + 1 tăng tốc gấp → 79 điểm; NFR-14 mã sai bị EMQX từ chối |
| Trên giao diện | Playwright, khung 360 px và 1366 px | FR-24 bấm hủy ở bước hỏi lại thì không có Lệnh xe; FR-06 chế độ ẩn danh thấy bản đồ; NFR-01 không có thanh cuộn ngang ở 360 px; NFR-02 đếm số lần chạm tới màn chờ mở khóa |
| Độ chính xác AI, ML | script `ml/eval` và bộ 30 mẫu, chạy bằng một lệnh, xuất bảng cho báo cáo | NFR-21 MAPE ≤ 30%, chấm ảnh ≥ 70%; NFR-22 ≥ 8/10 tình huống; FR-49 top 10 so với luật N km và tỉ lệ nền; FR-51 ba kiểu rơi vào ba nhóm ≥ 80% |
| Hiệu năng | đo bằng script + bộ đếm FPS khi demo | NFR-03 thuê, trả ≤ 2 giây (không tính chờ xe, chờ AI); NFR-08 dashboard ≤ 3 giây với 1.000 Chuyến; NFR-23 ≥ 30 FPS với 50 Xe |
| Chỉ kiểm được bằng tay | dòng trong `docs/demo/checklist.md` | NFR-13 biểu tượng ổ khóa; FR-16 thẻ test VNPay; FR-02 thư OTP tới hộp thư UEH thật; NFR-15 khôi phục bản sao lưu sang CSDL trống |

## Deferred

- **Thư viện quét QR trên trình duyệt.** Chọn khi dựng màn quét (FR-09); điều kiện: chạy được trên Safari iOS và Chrome Android, có đèn pin. Không ảnh hưởng ranh giới vì chỉ dùng ở một màn.
- **Cách tính 1–3 yếu tố đóng góp của FR-49** (hệ số hồi quy logistic chuẩn hóa hay SHAP cho cây). Quyết khi làm story FR-49; ranh giới đã cố định ở AD-22 (bảng `failure_risk.top_factors`).
- **Thuật toán dự báo FR-43 và hồi quy FR-45.** Chọn theo kết quả đánh giá, miễn thắng mốc đơn giản (AD-22).
- **Chi tiết prompt và schema đầu ra của từng hàm AI.** Thuộc story của từng FR; khung đã cố định ở AD-20.
- **Giới hạn tốc độ từng Loại xe, ngưỡng KPI giả định.** Giá trị cấu hình, PRD chưa chốt số; không đổi cấu trúc.
- **Tách nhiều worker, Redis hoặc `LISTEN/NOTIFY`.** Chỉ cần khi vượt quy mô demo (AD-1).
- **Triển khai lên máy ảo.** Tùy chọn của câu Q3 cổng 2; compose giữ nguyên, chỉ thêm DNS và HTTPS tự động của Caddy.
- **Firmware xe thật.** Ngoài phạm vi môn học; xe thật chỉ cần tuân hợp đồng AD-6.
- **Cảnh 3D Cơ sở A và B.** PRD §8.2; nếu làm thì dùng cùng `geoToScene` với gốc riêng cho từng Cơ sở.
- **CI trên dịch vụ ngoài.** Kiểm thử chạy bằng lệnh cục bộ; đưa lên GitHub Actions khi repo có remote.

## Câu hỏi mở

1. Sáu câu chờ cổng 2 (Q1 backend, Q2 CSDL, Q3 nơi chạy demo, Q4 giao tiếp IoT, Q5 mức WebGPU, Q6 tổ chức repo): xem `gate2-architecture-questions.md`. Trong lúc chờ, bản dựng theo khuyến nghị đã ghi trong các AD có nhãn `[CỔNG 2]`.
2. `[ASSUMPTION]` Thứ tự ưu tiên trạng thái ở AD-7: Xe đang có Chuyến mà mất bản tin vẫn hiện "đang chạy", kèm Cảnh báo mất kết nối.
3. `[ASSUMPTION]` Làm tròn Cước ở AD-13 (phút làm tròn lên, phần km làm tròn tới đồng, không làm tròn tổng). Cần chốt cùng bảng giá mẫu (PRD §11 câu 2).
4. `[ASSUMPTION]` Model AI mặc định `claude-opus-5-6` với effort thấp; đổi qua biến `AI_MODEL`. Model này không tắt được thinking, nên mốc 5 giây của chatbot (NFR-18) có rủi ro; story AI đầu tiên phải đo độ trễ thật. Chọn model rẻ hơn, nhanh hơn để giữ chi phí "vài chục nghìn đồng" (PRD §6) là quyết định của người làm đồ án.
5. `[ASSUMPTION]` JWT hạn 8 giờ, không có refresh token; người thuê đăng nhập lại sau một ngày.
6. Chưa kiểm sâu: GeoAlchemy2 0.21 với asyncpg và scikit-learn 1.9 với pandas 3.1. Story nền tảng đầu tiên làm một spike nhỏ (một truy vấn `ST_DWithin` qua session async, một lần huấn luyện mẫu); trượt thì hạ pandas xuống 2.x hoặc dùng `psycopg` 3.
7. ngrok miễn phí giới hạn 1 GB và 20.000 request mỗi tháng, có trang cảnh báo trung gian ở lần mở đầu tiên trên trình duyệt. Tệp PMTiles và GLB tải qua tunnel nên giữ nhỏ (cắt vùng tile vừa đủ ba Cơ sở); nếu vượt hạn mức thì chuyển sang phương án máy ảo của câu Q3. Ghi tổng MB mỗi lượt xem trang mở đầu ở story 14.16 để đối chiếu hạn mức (correct course 13/12/2026).
