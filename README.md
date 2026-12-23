# Hệ thống chia sẻ xe hai bánh UEH

Hệ thống thông tin cho thuê xe trong và giữa ba cơ sở A, B, N của Đại học Kinh tế TP.HCM (UEH). Người thuê
chọn nơi đến, quét mã trên xe để mở khóa, đi tới bãi rồi trả xe; cước tự trừ vào ví. Nhân viên vận hành và
quản trị viên theo dõi đội xe trực tiếp, xử lý xe hỏng và ra quyết định từ báo cáo có học máy.

Hệ thống quản lý chung ba loại xe: scooter điện, xe đạp điện và xe đạp.

![Trang mở đầu](docs/anh/trang-mo-dau.webp)

> **Dữ liệu trong repo là dữ liệu giả lập.** Hệ thống chưa chạy với người dùng thật. Đội 50 xe là xe ảo gửi
> dữ liệu qua MQTT. Lịch sử chuyến được sinh theo luật ghi trong
> [docs/du-lieu-lich-su-hoc-may.md](docs/du-lieu-lich-su-hoc-may.md).

## Mục lục

- [Hệ thống làm được gì](#hệ-thống-làm-được-gì)
- [AI và học máy](#ai-và-học-máy)
- [Kiến trúc](#kiến-trúc)
- [Chạy thử](#chạy-thử)
- [Tài liệu](#tài-liệu)
- [Dữ liệu giả lập](#dữ-liệu-giả-lập)
- [Giới hạn hiện tại](#giới-hạn-hiện-tại)
- [Phần cứng xe scooter](#phần-cứng-xe-scooter)

## Hệ thống làm được gì

Phạm vi gồm 55 yêu cầu chức năng và 24 yêu cầu phi chức năng, ghi đủ trong [PRD](_bmad-output/planning-artifacts/prds/prd-ueh-escooter-sharing-2026-11-03/prd.md).

**Người thuê** (`/app`, web app cho điện thoại)

- Đăng ký bằng email trường, nạp ví qua VNPay sandbox.
- Đi một luồng năm bước: chọn nơi đến, chọn xe, quét mã, đi, chụp ảnh trả xe.
- Biết giá ước tính trước khi mở khóa, xem cước tạm tính trong lúc đi.
- Xem điểm lái, báo hỏng, khiếu nại cước, hỏi trợ lý AI.
- Lái thử trong cảnh 3D Cơ sở N, thấy được người đang lái khác.

**Vận hành và quản trị** (`/admin`)

- Bản đồ đội xe 2D và 3D cập nhật trực tiếp, danh sách việc cần làm.
- Phiếu kiểm, phiếu sửa, khóa xe từ xa, cảnh báo xe đổ, ra khỏi vùng, chưa trả quá lâu.
- Chuyến, người thuê, khiếu nại cước, bãi, vùng hoạt động, bảng giá, tài khoản và nhật ký.
- Báo cáo vận hành, doanh thu, nhóm hành vi người thuê.
- Trình giả lập với sáu kịch bản: ngày thường, cao điểm sáng, tan lớp, tan lớp gặp mưa, sự kiện ở
  Cơ sở B, buổi tối.

| Bản đồ đội xe | Báo cáo vận hành |
|---|---|
| ![Bản đồ đội xe](docs/anh/ban-do-doi-xe.webp) | ![Báo cáo vận hành](docs/anh/bao-cao-van-hanh.webp) |
| **Nguy cơ hỏng** | **Lái xe trong cảnh 3D** |
| ![Nguy cơ hỏng](docs/anh/nguy-co-hong.webp) | ![Lái xe trong cảnh 3D](docs/anh/lai-xe-3d.webp) |

## AI và học máy

### Sáu mô hình học máy

Mã ở [backend/app/ml/models](backend/app/ml/models). Kết quả đo trên lịch sử giả lập, lần chạy 15/12/2026 (riêng mức lái
bổ sung sau).

| Mô hình | Thuật toán | Kết quả | Mốc so sánh |
|---|---|---|---|
| Dự báo lượt thuê theo bãi và khung giờ | Gradient boosting, mất mát Poisson | MAPE 16,1% (30 tuần thử) | 19,0%, lấy số tuần trước |
| Nguy cơ hỏng trong 7 ngày | Hồi quy logistic, hệ số không âm | 5,71 xe hỏng thật trong 10 xe đứng đầu | 4,14, chọn theo số km |
| Phát hiện bất thường | Isolation Forest | Bắt 10/10 tình huống gài sẵn, báo nhầm 0,8% | 4/10, ngưỡng góc nghiêng |
| Quãng đường còn đi được | Hồi quy tuyến tính | Sai số trung bình 6,1% | 29,5%, mức hao danh định |
| Nhóm hành vi người thuê | K-means, chọn số nhóm bằng silhouette | Tách đúng cả ba kiểu gài sẵn | Không có |
| Mức lái thường gặp | Hồi quy Poisson | Độ lệch Poisson 0,79 | 1,24, coi ai cũng như trung bình |

Điểm lái tính bằng công thức trừ điểm cố định, không dùng học máy. Mô hình mức lái chỉ cho biết người thuê
phanh gấp, tăng tốc gấp hay quá tốc độ nhiều hơn mức thường không.

### AI tạo sinh

Dùng Claude Opus 5.6 và Claude Sonnet 5.6 (trợ lý hỏi đáp) cho năm việc: đọc ảnh báo hỏng, chấm ảnh trả xe, chấm ảnh đội mũ, phân loại và tóm tắt khiếu
nại cước, trợ lý hỏi đáp. Lời nhắc ở [backend/prompts](backend/prompts).

Bảng đo đầy đủ, cỡ mẫu và chỗ còn yếu: [docs/demo/ket-qua-ai-ml.md](docs/demo/ket-qua-ai-ml.md).

## Kiến trúc

Backend là một ứng dụng FastAPI chia theo mô-đun nghiệp vụ. Xe chỉ nói chuyện với hệ thống qua MQTT, nên xe
thật sau này nối vào cùng một chỗ với xe ảo.

```mermaid
flowchart LR
  subgraph B["Trình duyệt"]
    LP["Trang mở đầu /"]
    APP["App người thuê /app"]
    ADM["Web quản trị /admin"]
  end
  CADDY["Caddy"]
  API["FastAPI: nghiệp vụ, học máy, lịch chạy"]
  DB[("PostgreSQL + PostGIS")]
  MQ["EMQX (MQTT)"]
  SIM["Trình giả lập: 50 xe ảo"]
  EXT["VNPay sandbox, Claude, OpenRouteService"]
  LP --> CADDY
  APP --> CADDY
  ADM --> CADDY
  CADDY --> API
  API -- "SSE: dữ liệu trực tiếp" --> CADDY
  API <--> DB
  API <--> MQ
  SIM <--> MQ
  API --> EXT
```

| Phần | Công nghệ |
|---|---|
| Web | React 19, TypeScript, Vite, Tailwind CSS, MapLibre, three.js |
| Máy chủ | Python 3.13, FastAPI, SQLAlchemy, Alembic, scikit-learn |
| Dữ liệu | PostgreSQL 18, PostGIS |
| Thiết bị | MQTT qua EMQX, [hợp đồng bản tin](docs/api/device-contract.md) |
| Triển khai | Docker Compose, Caddy, ngrok cho HTTPS |

| Thư mục | Nội dung |
|---|---|
| [backend/](backend/) | API, nghiệp vụ, mô hình học máy, mã sinh dữ liệu mẫu |
| [web/](web/) | Trang mở đầu, app người thuê, web quản trị |
| [simulator/](simulator/) | Đội xe ảo, chỉ nói MQTT |
| [tools/models/](tools/models/) | Mã sinh mô hình 3D của xe và khuôn viên |
| [firmware/](firmware/) | Khung mã ESP32 cho scooter, chưa hoàn thiện |
| [infra/](infra/) | Cấu hình Caddy, EMQX, sao lưu |
| [docs/](docs/) | Tài liệu, sơ đồ, kịch bản trình diễn |
| [_bmad-output/](_bmad-output/) | PRD, kiến trúc, thiết kế giao diện, nghiên cứu |

`app/` là kế hoạch Flutter từ 07/2026, không còn dùng.

## Chạy thử

Cần Docker Desktop. Trên Windows dùng WSL2 và mở Git Bash ở gốc repo:

```
cp .env.example .env
```

Sửa hai dòng trong `.env`, vì giá trị mẫu bị từ chối. Sinh khóa bằng `openssl rand -hex 32`:

- `SIM_PROVISION_KEY`: đúng 64 ký tự hex.
- `INTERNAL_API_TOKEN`: ít nhất 32 ký tự.

Rồi chạy:

```
sh scripts/demo-init.sh
```

Lệnh này dựng hệ thống, nạp dữ liệu mẫu và cho các mô hình học. Muốn hệ thống trống thì chạy
`docker compose up --build`.

| Địa chỉ | Là gì |
|---|---|
| http://localhost:8080 | Trang mở đầu, `/app` app người thuê, `/admin` web quản trị |
| http://localhost:8080/docs | Tài liệu API |
| http://localhost:8025 | Hộp thư thử, xem thư hệ thống gửi |

Thiếu khóa dịch vụ ngoài thì hệ thống vẫn chạy: AI và VNPay dùng bản giả, bản đồ không vẽ tuyến gợi ý. Cách
cài từng khóa ở [docs/demo/khoi-tao.md](docs/demo/khoi-tao.md), tài khoản mẫu ở
[docs/demo/kich-ban-demo.md](docs/demo/kich-ban-demo.md).

**Phát triển web** cần Node 26: `npm install`, `npm run dev`, `npm run lint`. Vite chuyển `/api` tới
`http://127.0.0.1:8000`; muốn đi qua hệ thống đang chạy bằng Docker thì đặt `API_PROXY=http://127.0.0.1:8080`.
**Phát triển máy chủ:** xem [backend/README.md](backend/README.md).

Bộ kiểm thử có 684 test máy chủ, 664 test web, 65 kịch bản trình duyệt và 46 test trình giả lập.

## Tài liệu

| Cần tìm | Đọc |
|---|---|
| Bài toán, người dùng, yêu cầu | [PRD](_bmad-output/planning-artifacts/prds/prd-ueh-escooter-sharing-2026-11-03/prd.md) |
| Danh sách yêu cầu bản ngắn | [docs/yeu-cau-he-thong.md](docs/yeu-cau-he-thong.md) |
| Kiến trúc và mô hình dữ liệu | [ARCHITECTURE-SPINE.md](_bmad-output/planning-artifacts/architecture/architecture-ueh-escooter-sharing-2026-11-28/ARCHITECTURE-SPINE.md) |
| Sơ đồ ngữ cảnh và DFD | [docs/dfd](docs/dfd) |
| Sơ đồ use case | [docs/uml/uc](docs/uml/uc) |
| Sơ đồ hoạt động | [docs/uml/act](docs/uml/act) |
| Kết quả AI và học máy | [docs/demo/ket-qua-ai-ml.md](docs/demo/ket-qua-ai-ml.md) |
| Hiệu năng | [docs/demo/do-hieu-nang.md](docs/demo/do-hieu-nang.md) |
| Nghiên cứu KPI cho báo cáo | [kpi-dashboard-research](_bmad-output/planning-artifacts/research/kpi-dashboard-research-2026-12-14.md) |
| Nghiên cứu mô phỏng và dự báo | [sim-forecast-research](_bmad-output/planning-artifacts/research/mo-phong-va-du-bao-2026-12-14/sim-forecast-research.md) |
| Thiết kế giao diện | [DESIGN.md](_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/DESIGN.md), [EXPERIENCE.md](_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/EXPERIENCE.md) |
| Kịch bản trình diễn | [docs/demo/kich-ban-demo.md](docs/demo/kich-ban-demo.md) |
| Sao lưu, mở link HTTPS | [docs/sao-luu-khoi-phuc.md](docs/sao-luu-khoi-phuc.md), [docs/tunnel.md](docs/tunnel.md) |

## Dữ liệu giả lập

Repo chứa mã sinh dữ liệu, không chứa tệp dữ liệu. Cùng seed và cùng ngày kết thúc thì sinh ra đúng cùng một
bộ.

| Nguồn | Mã | Dùng cho |
|---|---|---|
| Lịch sử 63 ngày, khoảng 6.000 chuyến | [history.py](backend/app/seed/history.py) | Học và chấm mô hình |
| Chuyến mẫu và việc vận hành | [trips.py](backend/app/seed/trips.py), [ops_week.py](backend/app/seed/ops_week.py) | Web quản trị, báo cáo |
| Xe ảo chạy trực tiếp | [simulator/sim](simulator/sim) | Bản đồ trực tiếp |
| Người thuê ảo theo kịch bản | [npc.py](backend/app/modules/simcontrol/npc.py), [npc_model.py](backend/app/modules/simcontrol/npc_model.py) | Trình giả lập |

Luật sinh từng phần (kiểu người thuê, hao pin, xác suất hỏng) ở
[docs/du-lieu-lich-su-hoc-may.md](docs/du-lieu-lich-su-hoc-may.md).

## Giới hạn hiện tại

- Kết quả học máy đo trên dữ liệu giả lập, có hiện tượng gài sẵn. Chưa thể coi là độ chính xác với người
  dùng thật.
- Chấm ảnh trả xe và ảnh đội mũ mới đo trên ảnh tổng hợp. Ảnh báo hỏng đo trên 22 ảnh chụp.
- Chưa có scooter thật nối vào hệ thống. Mọi xe đang chạy là xe ảo.
- Nạp tiền chạy trên VNPay sandbox, không có tiền thật.
- Lái 3D chỉ có trong Cơ sở N. Chuyến sang Cơ sở A, B do trình giả lập chạy.
- Sơ đồ hoạt động UC11 (mở khóa xe) chưa có bước bắt buộc chọn nơi đến.

## Phần cứng xe scooter

Tình trạng linh kiện ghi ngày 22/07/2026. Đấu dây ở [docs/wiring.md](docs/wiring.md), giá và nơi mua ở
[docs/bom.md](docs/bom.md), khung mã ESP32 ở [firmware/](firmware/).

| Khối | Thiết bị | Trạng thái |
|---|---|---|
| Bánh/motor | Roboct hub 8" lốp đặc, tem **36V 1635D** — 3 pha + hall 5 dây, ~25 km/h | ✅ có sẵn |
| Controller | "Electric Bicycle Controller" 24/36/48V 350W, tự học pha, brake low | ✅ có sẵn (hàn thêm XT60) |
| Tay ga | Tay xoay + ổ khóa chìa + LCD volt kế | ✅ có sẵn |
| Sạc | 42V DC 2A (chuẩn 10S) | ✅ có sẵn |
| Pin động lực | Li-ion 36V 10Ah có BMS, cổng sạc DC5.5 | 🛒 cần mua (~1,6–1,8tr) |
| Node IoT | ESP32 + EG800K (4G+GNSS) + MPU6050 + relay ×2 + buck LM2596HV + ACS712 | 🛒 cần mua (~750k) |
| Pin phụ | TATTU 4S 10Ah (đồ cũ drone) — nguồn test bàn / backup node IoT. **CẤM cắm sạc 42V vào pin này** | ✅ có sẵn |

## Bối cảnh pháp lý (định vị đề tài)

Luật TTATGT 36/2024 + NĐ 168/2024: kick-scooter điện **không được lưu thông trên đường công cộng** (phạt 200–250k) → đề tài định vị triển khai trong **campus / khu đô thị khép kín / resort**; xe giới hạn 25 km/h. VN hiện chưa có dịch vụ kick-scooter sharing công khai → khoảng trống thị trường của đề tài.
