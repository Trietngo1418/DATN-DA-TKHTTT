---
title: 'Đợt C (Story 3.1 + 4.1 + bộ mã của 1.5): Danh mục nạp sẵn, Bảng giá, hàm Cước và API công khai'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '4e06f4fb3adaa28063278aabcfcf8840ff36b400'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Backend chưa có dữ liệu nghiệp vụ nào. Trang mở đầu điện ảnh (đợt F, G) và mọi story sau cần Cơ sở, Bãi xe, Xe, Bảng giá thật trong CSDL, một hàm Cước duy nhất, và API công khai cho Khách.

**Approach:** Thêm `core/enums.py` (bộ mã AD-33 cùng Loại xe, Trạng thái xe, loại Người thuê, loại vùng, mã Cơ sở). Migration 0003 tạo `campus`, `station`, `charging_dock`, `zone`, `tariff` (thuộc `catalog`) và `vehicle` (thuộc `fleet`), cột mã dạng `text` + `CHECK`, tọa độ `geography`. Lệnh `seed-catalog` nạp dữ liệu chạy lại được, và tự chạy khi CSDL trống. Thêm `catalog.pricing` (`select_tariff`, `compute_fare`). Ba API công khai: `GET /api/v1/public/map`, `/public/tariffs`, `/public/vehicles/{code}`.

## Boundaries & Constraints

**Always:** Phép không gian chỉ bằng PostGIS (`ST_DWithin`, `ST_Distance`, `ST_Covers`) trong repo của mô-đun sở hữu. Tiền, đơn giá là `int` đồng; quãng đường `int` mét. Mã giữ đúng giá trị của enum. API công khai không trả `device_code`, `qr_token`, bản băm khóa. Khóa bí mật của Xe giả lập = `HMAC-SHA256(SIM_PROVISION_KEY, device_code)`; CSDL chỉ lưu bản băm. Mọi ghi qua `service.py`, một giao dịch mỗi lời gọi. Danh sách công khai không phân trang (dưới 100 dòng); phân trang khi có màn quản trị.

**Never:** Không làm bus sự kiện, SSE (phần còn lại của 1.5), EMQX authn (3.2), Ví (4.2), màn quản trị danh mục (Epic 6). Không đổi bộ mã ngoài danh sách AD-33.

**Quyết định (tự chọn theo quyền chạy tự động, ghi memlog):** Bảng giá mẫu theo giá chốt 27/11: sinh viên scooter điện 2.000/500/1.000, xe đạp điện 1.000/250/500, xe đạp 500/100/200 (mở khóa/phút/km); nhân viên cao hơn 20%; hiệu lực từ 2026-01-01. Cơ sở N có ba bãi theo EXPERIENCE (Bãi giảng đường, Bãi tòa N1, Bãi quảng trường), Cơ sở A, B mỗi nơi một bãi (Bãi cổng chính A, Bãi cổng chính B). 50 Xe: N 37, A 7, B 6, đủ ba Loại xe, tất cả `is_simulated`. Quãng đường còn đi được = pin × tầm xa đầy pin (scooter điện 25 km, xe đạp điện 40 km); xe đạp không có (null).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Cước mẫu | scooter SV, 90 giây, 500 m | phút = 2, Cước = 2.000 + 1.000 + 500 = 3.500, có các khoản thành phần | N/A |
| Làm tròn km | per_km 1.000, 2.550 m / 2.549 m | 2.550 / 2.549 (đồng, nửa lên) | không làm tròn tổng |
| Biên phút | 0 giây / 60 giây / 61 giây | 0 / 1 / 2 phút | giây hay mét âm → ValueError |
| Chọn giá | hai dòng hiệu lực 01/01 và 01/12, `at` = 15/11 | dòng 01/01 | không có dòng nào trước `at` → `TARIFF_NOT_FOUND` 404 |
| Nạp lại | chạy `seed-catalog` hai lần | số dòng mọi bảng không đổi | N/A |
| Bãi gần nhất | ba điểm thử | đúng bãi và khoảng cách khớp tính tay (sai < 1 m) | N/A |
| Trong bán kính | điểm cách tâm bãi < / > `radius_m` | true / false | N/A |
| Bản đồ công khai | Khách, không token | chỉ Xe `available`; Bãi xe kèm số xe sẵn sàng | N/A |
| Xe theo mã | `N-05` / `N-99` | thông tin xe, không có khóa / 404 `VEHICLE_NOT_FOUND` | mã sai dạng → 404 |

</frozen-after-approval>

## Code Map

- `backend/app/core/{audit.py,db.py,errors.py,config.py}` -- mẫu model (`Base`), lỗi `AppError`, cấu hình (thêm `sim_provision_key`).
- `backend/app/modules/catalog/{models,repo,service,router,schemas}.py` -- đã có `SystemSetting`; ba tệp router/schemas/service đang chỉ có docstring.
- `backend/migrations/versions/0002_*.py`, `migrations/env.py` -- mẫu migration, import model để `Base.metadata` đủ (test `compare_metadata` sẽ kiểm bảng mới).
- `backend/start.sh` -- chạy `alembic upgrade head`; thêm `python -m app.cli seed-catalog --if-empty`.
- `backend/app/cli.py` -- đã có `export-openapi`; thêm `seed-catalog`.
- `backend/tests/conftest.py` (`run_db`, `migrated_db`), `tests/dbutil.py` -- dùng lại cho test CSDL.
- `web/src/map/campuses.ts` -- ranh giới ba Cơ sở (OSM, ODbL) dùng làm `campus.boundary`. Tuyến A–B, B–N ở `.working/landing/src/v3/geo.ts` (thư mục ux-designs) cho vùng hoạt động xe đạp điện và xe đạp.
- `web/openapi.json`, `web/src/api/schema.d.ts` -- phải sinh lại (`npm run gen:api`), vì test backend so `web/openapi.json` với OpenAPI hiện tại.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/core/enums.py` -- các `StrEnum` và hàm `check_sql(col, enum)` sinh biểu thức CHECK.
- [x] `backend/app/modules/catalog/models.py`, `modules/fleet/{__init__,models,repo,service,router,schemas}.py` -- model GeoAlchemy2 cho sáu bảng.
- [x] `backend/migrations/versions/0003_catalog_fleet.py` -- sáu bảng, CHECK theo enum, GiST cho cột geography, ràng buộc duy nhất theo khóa tự nhiên.
- [x] `backend/app/modules/catalog/{pricing.py,repo.py,service.py}` -- `compute_fare` (thuần), `select_tariff`, `nearest_station`, `within_station`; `fleet.repo` đếm xe sẵn sàng theo bãi.
- [x] `backend/app/seed/catalog_data.py`, `seed/catalog.py`, `cli.py`, `start.sh` -- dữ liệu nạp sẵn (tọa độ, tên, bảng giá, 50 Xe sinh tất định), nạp chạy lại được, `--if-empty`.
- [x] `backend/app/modules/{catalog,fleet,discovery}/router.py` + `schemas.py`, `main.py` -- ba API công khai, có `response_model` và tag.
- [x] `backend/tests/test_pricing.py`, `test_seed_catalog.py`, `test_public_api.py` -- theo ma trận.
- [x] `.env.example`, `.env`, `backend/README.md` -- `SIM_PROVISION_KEY`.
- [x] `web/openapi.json`, `web/src/api/schema.d.ts` -- `npm run gen:api`.

**Acceptance Criteria:**
- Given CSDL trống, when `docker compose up --build api`, then log có seed, có 3 Cơ sở, 5 Bãi xe, 50 Xe (N 37), 6 dòng Bảng giá, vùng hoạt động cho ba Loại xe.
- Given Khách, when gọi `/api/v1/public/map` qua Caddy, then trả 200 kèm Xe sẵn sàng và Bãi xe có tọa độ thật trong Cơ sở.
- Given test `compare_metadata`, when chạy sau migration 0003, then model khớp migration.

## Verification

**Commands:**
- `cd backend && uv run ruff check && REQUIRE_DB=1 uv run pytest` -- expected: đạt hết.
- `npm run gen:api && npm run lint && npm run test --workspace web` -- expected: đạt.
- `docker compose up --build -d api web && sh scripts/smoke.sh && curl -s localhost:8080/api/v1/public/tariffs` -- expected: smoke đạt, 6 dòng giá.

## Implementation Notes

- Mã viết trực tiếp trong phiên chính. Không biên soạn context Epic 3 và 4 (mỗi epic chỉ một story trong đợt này); đọc thẳng AD-2, AD-5, AD-6, AD-13, AD-33 và bảng D2, D3, D5 của spine.
- Mỗi mô-đun tự ghi bảng của mình (AD-2): `catalog.service.seed_catalog` nạp Cơ sở, Bãi xe, Dock sạc, vùng, Bảng giá; `fleet.service.seed_vehicles` nạp Xe; `app/seed/catalog.py` chỉ điều phối trong một giao dịch. Kiểm theo khóa tự nhiên nên chạy lại không trùng; `--if-empty` dùng lúc api khởi động.
- 50 Xe sinh tất định (hạt giống 20261128): mã thiết bị, mã QR, pin không đổi giữa các lần nạp. N-05, N-17 pin yếu, N-23 bảo trì, để bản đồ quản trị có đủ trạng thái. Khóa Xe giả lập = HMAC-SHA256(SIM_PROVISION_KEY, mã thiết bị); CSDL lưu `sha256:` + băm. `SIM_PROVISION_KEY` sinh ngẫu nhiên vào `.env`, có mẫu trong `.env.example`.
- Vùng hoạt động xe đạp điện và xe đạp: hợp của ba khuôn viên với hành lang 40 m quanh tuyến A–B, B–N, do PostGIS tính (`ST_Buffer` trên geography). Scooter điện chỉ trong khuôn viên. Có test điểm giữa tuyến B–N.
- `compute_fare` dùng số học nguyên: km = `(per_km × m + 500) // 1000` (nửa lên), phút = làm tròn lên. Test khớp cả "3.500đ" của story và "20.550đ" của UX Flow 3.
- Bẫy: heredoc của bash vỡ nhiều lần khi tệp có dấu nháy; chuyển sang công cụ Write. Migration viết tay, chỉ mục GiST đặt tên `idx_<bảng>_<cột>` theo quy ước GeoAlchemy2, nên test `compare_metadata` khớp ngay.
- `web/openapi.json` và `web/src/api/schema.d.ts` đã sinh lại (test backend so hai bên).
- Đã kiểm thật: ruff sạch; pytest 112 (22 mới); `docker compose up --build api web` có log `Running upgrade 0002 -> 0003` và `seed-catalog: đã thêm campus 3, station 5, charging_dock 8, zone 3, tariff 6, vehicle 50`; `/api/v1/public/map` qua Caddy trả 47 Xe sẵn sàng; smoke 16/16; web lint và Vitest 68/68.

## Spec Change Log

## Review Triage Log

Ba lớp chạy tuần tự bằng agent Opus: Blind Hunter (B, 16 mục), Edge Case Hunter (E, 13 mục), Verification Gap (V, 5 mục cộng 2 mục khác). Đợt này không có giao diện nên không có lượt giám đốc thẩm mỹ. Không có intent_gap hay bad_spec.

| # | Phát hiện | Verdict | Đường đi | Bằng chứng |
|---|---|---|---|---|
| B1 | `/public/vehicles/{mã}` trả tọa độ của Xe đang chạy; mã đánh số liên tiếp nên Khách dò được vị trí người đang thuê | high | patch | Có thật. Chỉ Xe `available` mới có tọa độ, bãi; có test Xe đang chạy. |
| B2/E | Giá trị mẫu trong `.env.example` lọt qua kiểm khóa (chỉ kiểm độ dài) | medium | patch | Đòi đúng 64 ký tự hex; mẫu đổi thành giá trị chắc chắn bị từ chối; có test. |
| B3/E | Thiếu khóa thì `api` không khởi động, kể cả khi CSDL đã có dữ liệu | medium | patch | Khóa truyền dạng hàm, chỉ gọi khi thật sự nạp; có test `if_empty` không đòi khóa. |
| E | Hai lần khởi động cùng lúc cùng nạp, lần sau lỗi trùng khóa | low | patch | `pg_advisory_xact_lock` trước khi kiểm CSDL trống. |
| E | 5 Xe và 2 Dock nạp ra ngoài ranh giới Cơ sở | medium | patch | `place_inside` kéo điểm về tâm bãi nếu ra ngoài; test `ST_Covers` cho mọi Xe và Dock. |
| B6 | Vi phạm AD-2: fleet đọc thẳng bảng của catalog; router gọi router | medium | patch | fleet chỉ đọc bảng của mình; tên bãi và tham chiếu bãi lấy qua `catalog.service`; hàm chuyển đổi chuyển sang `fleet/schemas.py`. |
| B7 | Mã nghiệp vụ phụ thuộc dữ liệu nạp (`app.seed`) | medium | patch | Dữ liệu nạp truyền vào service (`CatalogSeed`, `VehicleSeed`); tầm xa đầy pin là thông số của fleet. |
| B8 | Mã Dock dùng chỉ số toàn cục, chú thích sai khoảng cách | low | patch | Đánh số theo từng Cơ sở (`D-N-01`); sửa chú thích 6 m. |
| B9 | Tên vùng chứa mã enum và dùng làm khóa chống trùng | low | patch | Tên tiếng Việt; chống trùng theo (loại, Loại xe). |
| B10/E-claim | README chưa có `SIM_PROVISION_KEY`, smoke chưa kiểm API công khai | low | patch | Thêm mục README; smoke thêm 4 kiểm (20/20). |
| B11 | Bảng giá đã hiệu lực vẫn sửa được (AD-13) | medium | patch | Trigger từ chối UPDATE/DELETE dòng đã tới `effective_from`; có test (dòng tương lai vẫn sửa được). Ngày hiệu lực 01/01 giữ nguyên, vì dữ liệu lịch sử (Epic 11) cần giá từ đầu năm. |
| B12 | Khóa ngoại không có chỉ mục | low | patch | Thêm 4 chỉ mục ở 0003 và model; `compare_metadata` khớp. |
| B13 | `nearest_station` không dùng được chỉ mục; `within_station` không phân biệt bãi không tồn tại | low | patch | Sắp theo KNN `<->`; bãi không có thì 404 `STATION_NOT_FOUND`. |
| E | Tọa độ NaN, ngoài miền gây lỗi 500 từ PostGIS | low | patch | 422 `BAD_COORDINATES`; có test. |
| E | `compute_fare` nhận số giây kiểu float làm Cước thành float | low | patch | Chỉ nhận `int`, sai kiểu thì TypeError. |
| E | Xe sẵn sàng chưa có vị trí lên bản đồ với tọa độ null | low | patch | Danh sách công khai lọc `last_location IS NOT NULL`. |
| B14 | Trạng thái mẫu chọn theo mã cứng, phụ thuộc thứ tự | low | patch | `STATUS_OVERRIDES` khai báo tường minh, bộ nạp báo lỗi nếu đặt "pin yếu" cho xe đạp. |
| B5 | Test migration nới từ `==` sang `>=` | low | patch | Trả về `==` với đủ 8 bảng. |
| V1 | Không test nào đọc tọa độ trả về | medium | patch | Test tọa độ Bãi giảng đường khớp vị trí nạp, Xe nằm trong bán kính bãi. |
| V2 | `current_tariffs` chỉ kiểm số dòng | medium | patch | Test giá trị trước và sau ngày hiệu lực của dòng mới. |
| V3 | Lệnh CLI và kiểm khóa chưa có test | medium | patch | Test `cli.main(["seed-catalog", "--if-empty"])` hai lần trên CSDL thật; test khóa sai bị từ chối. |
| V4 | Chưa test nạp hỏng giữa chừng | medium | patch | Cho fleet ném lỗi: không còn Cơ sở nào, lần nạp sau nạp đủ. |
| B4 | Không có cách xoay `SIM_PROVISION_KEY` | low | defer | Ghi README; làm khi có Trình giả lập (Epic 3). |
| V5 | Mã thiết bị, mã QR tất định chưa được ghim | low | defer | Chưa có nơi dùng; ghim khi Trình giả lập và in QR tới. |
| E | Đổi thứ tự `STATIONS` làm đổi mã Xe, Dock khi nạp lại | low | reject | Dữ liệu tĩnh; ghi luật "thêm bãi vào cuối danh sách" trong docstring. |
| E | Ba truy vấn bản đồ không cùng một ảnh chụp CSDL | low | reject | Lệch tạm thời giữa số đếm và danh sách, không gây hại; thêm REPEATABLE READ là thêm phức tạp. |
| B15-phụ | Test chưa kiểm Xe `reserved` | low | reject | Đã kiểm Xe `in_trip` theo cùng nhánh mã. |
| B16 | Patch thiếu `osm_data.py`, `openapi.json` | false | reject | Cố ý bỏ khỏi diff review (dữ liệu và tệp sinh); test chống lệch OpenAPI đã chạy. |

Sau khi vá: ruff sạch; pytest 123; hạ CSDL dev về 0002 rồi dựng lại `api`: log có `Running upgrade 0002 -> 0003` và nạp đủ, trigger `tariff_immutable` có mặt; smoke 20/20; web lint và Vitest 68/68.
