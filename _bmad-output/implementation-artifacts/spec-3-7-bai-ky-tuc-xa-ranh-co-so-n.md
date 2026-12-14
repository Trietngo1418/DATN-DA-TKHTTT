---
title: 'Story 3.7: Bãi ký túc xá, ranh Cơ sở N mở rộng về phía nam, sửa độ lệch 63 m'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: 'dd2a305434dd4b23bc174e71ee0daec84de4c32e'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-14-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Seed chưa có Bãi ký túc xá. Ranh Cơ sở N dừng ở N1, nên chuyến scooter ký túc xá → giảng đường bị coi là ra khỏi vùng. Mặt bằng `plan.ts` lệch (−44, +45) m trong hệ cảnh so với ảnh Esri z19 và nhà OSM, kéo lệch theo cả bãi, Dock, `catalog-n.json` và `campus-n.glb`. `STATUS_OVERRIDES` sẽ trỏ sai xe khi mã đánh lại.

**Approach:** Sửa X0/Y0 của `planToScene` theo độ lệch đo được. Đo lại tâm bãi, các đỉnh ranh lấy từ flycam, và ranh nam theo hệ mới. Thêm Bãi ký túc xá lên đầu `STATIONS`, chia lại 37 xe, đặt lại `STATUS_OVERRIDES` theo bộ số truyện. Sinh lại `catalog-n.json`, GLB và `routes-abn.json`. Thêm lệnh đồng bộ CSDL đã nạp, chạy lại được nhiều lần.

## Boundaries & Constraints

**Always:**
- `CAMPUS_CENTERS` và gốc `geoToScene` giữ nguyên. Tổng 50 xe; Cơ sở N 37 xe gồm 15 scooter điện, 12 xe đạp điện, 10 xe đạp.
- Thứ tự `STATIONS`: KTX, quảng trường, giảng đường, N1, A, B. Thứ tự này cho N-01..05 là scooter điện ở KTX, N-06..07 xe đạp điện, N-08 xe đạp, N-12 xe đạp điện ở Bãi quảng trường (EXPERIENCE dòng 438–442).
- `catalog-n.json` và `routes-abn.json` chỉ sinh bằng lệnh, không sửa tay. Ranh N ở `osm_data.py` và `web/src/map/campuses.ts` phải trùng nhau (có test so).
- Số chặng N → B (độ dài, tiền) lấy từ `routes-abn.json` sinh lại. Có số mới thì cập nhật "Bộ số" ở epic-14-context, EXPERIENCE và PRD UJ-2 theo dữ liệu, rồi báo người làm đồ án.
- Bản thử `/dev/thu-*` giữ đúng hình đã duyệt: dùng bản đóng băng dữ liệu hệ cũ.
- Trang `/`, `/app` và giám sát 3D vẫn chạy và khớp vị trí sau khi dựng lại GLB.

**Never:** dựng mô hình KTX, cầu, rạch trong `campus-n` (14.9); dựng tuyến sáng 300 m (14.14); đổi chữ đã chốt; build lại `web/public/models/thu/`; đổi `device_code` hay `qr_token` của xe đã có trong CSDL.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Nạp mới | CSDL trống, `seed-catalog` | 6 bãi, 10 Dock, 50 xe; N chia 8/9/10/10; mã và trạng thái đúng bảng trong Design Notes | giao dịch hỏng thì không để lại dữ liệu dở |
| Đồng bộ CSDL cũ | CSDL nạp theo seed trước 13/12, `seed-catalog --sync` | ranh, tâm bãi, Dock, ba vùng hoạt động, xe theo mã trùng với lần nạp mới; mã thiết bị, mã QR giữ nguyên | — |
| Đồng bộ lần hai | chạy `--sync` lần nữa | 0 dòng thêm, 0 dòng đổi | — |
| Vùng scooter | điểm giữa cầu; điểm ruộng nam KTX | `ST_Covers` trả true; false | — |
| Cờ sai | `--sync` cùng `--if-empty` | argparse báo lỗi | thoát mã khác 0 |

</frozen-after-approval>

## Code Map

- `tools/models/src/campus/plan.ts` -- `planToScene`/`sceneToPlan`, X0/Y0; `BAYS` (3 bãi trên mặt bằng).
- `backend/app/seed/osm_data.py` -- `CAMPUS_BOUNDARY["N"]`; đỉnh 5–6 (106.640052…, 106.640543…) đo theo mặt bằng cũ.
- `backend/app/seed/catalog_data.py` -- `STATIONS`, `STATUS_OVERRIDES`.
- `backend/app/seed/catalog.py` -- `catalog_seed`, `vehicle_plan` (mã theo thứ tự STATIONS, loại theo thứ tự khóa `fleet`), `seed_all`.
- `backend/app/modules/catalog/service.py` -- `seed_catalog` (bỏ qua bản ghi đã có). Dock `D-N-xx` đánh số theo thứ tự bãi.
- `backend/app/modules/fleet/service.py` -- `seed_vehicles` (bỏ qua mã đã có).
- `backend/app/cli.py` -- lệnh `seed-catalog`, `export-seed-geo`.
- `backend/tests/test_seed_catalog.py`, `test_seed_geo_export.py`, `test_public_api.py` (dòng 99 đếm theo bãi cũ).
- `web/src/map/campuses.ts` -- `CAMPUS_POLYGONS.N` (bản sao ranh); `web/src/map/map.test.ts` so với catalog.
- `tools/models/src/campus/model.ts:2474` -- `stations()` ném lỗi khi bãi không có trong `BAYS`.
- `tools/models/src/verify.ts` -- kiểm 3 bãi, dải đại lộ; thêm mốc N1 (OSM way 1098307687).
- `tools/models/src/relief/routes.ts` -- `N_EXIT_PLAN` qua `planToScene` → `routes-abn.json`.
- Bản thử dùng hệ cũ: `web/src/routes/dev/thu/{presets.ts,ThuChuong.tsx,ThuBanDo.tsx,ThuPhone.tsx,saban-geo.ts,Saban.tsx}`, `web/src/routes/dev/ThuKtx.tsx`; KTX bản thử: `ktx(56,0,34.1)` hệ cũ, `ZONE` (presets.ts:403) là hành lang ranh nam đã duyệt.

## Tasks & Acceptance

**Execution:**
- [x] `web/public/models/thu/`, `web/src/routes/dev/thu/data-cu/` -- chép `campus-n.glb`, `relief-abn.glb`, `catalog-n.json`, `routes-abn.json` hiện tại thành bản `-cu`; thêm `plan-cu.ts` (planToScene hệ cũ = hệ mới − LECH); đổi import và url của bản thử sang bản cũ -- bản thử giữ đúng hình đã duyệt.
- [x] `tools/models/src/campus/plan.ts` -- thêm `LECH_3_7 = [44, −45]`; tính X0/Y0 từ đó, ghi nguồn đo -- sửa độ lệch tại gốc.
- [x] `backend/app/seed/osm_data.py` -- dời đỉnh 5–6 theo LECH; chèn hành lang cầu và lô KTX (ZONE bản thử + LECH) thay cạnh nam; ghi nguồn ảnh Esri -- ranh nam.
- [x] `backend/app/seed/catalog_data.py` -- đo lại tâm 3 bãi qua `planToScene` mới; thêm Bãi ký túc xá; đổi thứ tự; `STATUS_OVERRIDES` mới -- dữ liệu.
- [x] `backend/app/modules/catalog/service.py`, `fleet/service.py`, `seed/catalog.py`, `cli.py` -- chế độ `sync`: cập nhật ranh, bãi, Dock theo mã, vùng, xe theo mã; `seed-catalog --sync` -- CSDL cũ.
- [x] tests backend -- đếm mới, bảng mã, ST_Covers, đồng bộ từ seed cũ (bản sao STATIONS cũ trong test) và chạy lần hai.
- [x] `catalog-n.json` -- `export-seed-geo`; `web/src/map/campuses.ts` chép ranh mới.
- [x] `tools/models/src/campus/model.ts`, `verify.ts` -- bỏ qua bãi ngoài mặt bằng (danh sách tên rõ ràng); kiểm mốc N1 dọc và ngang < 5 m; `build:models`, `test`.
- [x] Số chặng N → B -- tính lại bằng hàm Cước; cập nhật tài liệu nếu khác 8.166 m / 13.833đ.

**Acceptance Criteria:**
- Given seed mới, when `export-seed-geo`, then Cơ sở N có 4 bãi theo đúng AC epics.md 3.7, `catalog-n.json` sinh lại, `CAMPUS_CENTERS` không đổi.
- Given GLB dựng lại, when `npm run test -w tools/models`, then mọi mục đạt, gồm mốc N1 lệch dưới 5 m theo cả hai trục.
- Given trang `/`, `/app`, giám sát 3D và `/dev/thu-chuong`, when chụp trước và sau, then không vỡ; bản thử giữ nguyên hình.

## Design Notes

Hệ cảnh mới = hệ cũ + (44, −45). Tâm Bãi KTX = ktx(56,0,34,1) + LECH ≈ (73,1; 222,7). Trục hàng theo trục v của KTX là (0,6074; 0,7944), dài 12,48 m (16 ô × 0,78 m). Hai Dock ở đầu bãi, sát tường thềm.

`STATUS_OVERRIDES`:
- N-03: pin yếu 14%.
- N-04: 57%.
- N-05: 82%.
- N-07: 76%.
- N-12: 82%.
- N-29: scooter điện ở N1, pin yếu 17%.
- N-36: xe đạp ở N1, bảo trì.

Lệnh đồng bộ không xóa hàng nào. Nó chỉ thêm hàng thiếu và ghi đè hình học, bãi, loại, trạng thái, pin của các bản ghi seed.

## Verification

**Commands:**
- `cd backend && REQUIRE_DB=1 uv run pytest -q` -- mọi test đạt.
- `cd backend && uv run ruff check . && uv run mypy app` -- sạch (nếu dự án dùng).
- `npm run build:models -w tools/models && npm run test -w tools/models` -- "Mọi mục đạt".
- `npm run typecheck -w web && npm run test -w web` -- đạt.

**Manual checks:**
- Chụp `/`, `/app`, giám sát 3D, `/dev/thu-chuong?c=0,3,5-cau`, `/dev/thu-ban-do` trước và sau; bản đồ MapLibre: bãi nằm trên nhà thật.

## Review Triage Log

Ba lớp (Blind Hunter, Edge Case Hunter, Verification Gap), opus, ngày 14/12/2026.

| # | Lớp | Phát hiện | Kết luận | Bằng chứng | Hướng |
|---|---|---|---|---|---|
| 1 | VG | Trang `/` cũ: ghim điện thoại Bãi giảng đường cộng N-05 nên ra 11, bảng nhịp 6 ra 10 | medium | `screens.ts` `bayCounts` cộng 1 cố định; seed 3.7 đặt N-05 ở KTX | patch: `landingQuota` trong `count.ts` (bãi xe chính bớt một), test ghim bằng `available` |
| 2 | VG, BH | Test đồng bộ không kiểm vị trí, bán kính, sức chứa bãi, ranh N, vùng xe đạp; `vehicle_doi > 30` lỏng | medium | test cũ chỉ đếm dòng đổi | patch: kiểm bãi, ranh `ST_Equals`, vùng xe đạp điện/xe đạp; số xe đổi tính đúng từ dữ liệu (37 xe N, cộng 9 xe A, B đổi pin vì dãy ngẫu nhiên lệch) |
| 3 | VG | Lệnh CLI `--sync` chưa có test chạy | medium | chỉ có test `--if-empty` | patch: `test_lenh_cli_seed_catalog_va_if_empty` chạy thêm `--sync`, kiểm dòng "đã đổi" |
| 4 | EC | `seed-catalog` thường trên CSDL cũ ra nửa cũ nửa mới (KTX không Dock, không xe; D-N-07, 08 gắn N1); api khởi động không nhắc | medium | nạp thường chỉ thêm dòng thiếu | patch: `count_stale_stations`; nạp thường báo `StaleSeedError`, không ghi gì; `--if-empty` ghi cảnh báo; test |
| 5 | BH, EC | `build-thu` dựng lại `baigd`, `saban-*` sẽ lệch 63 m so với bản thử đóng băng; chú thích `KTX_ORIGIN` sai khung | medium | hai script đọc `planToScene` mới, `KTX_ORIGIN` khung cũ | patch: `build-thu` chặn bốn mô hình đó; chú thích khung cũ; kiểm KTX với seed hoãn 14.9 |
| 6 | BH | Chú thích `SEED` hứa nạp lại ra đúng mã cũ, nay sai khi đổi thứ tự bãi | low | không nơi nào tính lại mã thiết bị (QR N-05 mã hóa "UEH-XE:N-05") | patch: sửa chú thích |
| 7 | BH | README thiếu: vị trí xe, bán kính, sức chứa; lệnh compose; chỉ chạy khi không có chuyến; help `--sync` gắn 3.7 | low | đọc README, `cli.py` | patch |
| 8 | BH | Chú thích ngắt dòng hỏng (catalog_data, test_public_api, test_seed_catalog) | low | dòng mồ côi "# về", "# quảng"… | patch |
| 9 | BH | JSDoc của `BAYS` nằm trên `OFF_PLAN_BAYS` | low | plan.ts | patch |
| 10 | BH | Chú thích cũ: đầu presets.ts, `bays()` của Fleet; verify viết cứng 3 bãi | low | đọc mã | patch (verify đếm theo `BAYS`) |
| 11 | EC, BH | `API_PROXY=""` cho đích rỗng; chưa ghi tài liệu | low | `??` giữ chuỗi rỗng | patch: `||`, README gốc |
| 12 | BH | Vòng ranh cũ trong test cắt bằng chỉ số cứng | low | `new_ring[:4]`, `[19:]` | patch: chốt hai đỉnh flycam ở chỗ cắt |
| 13 | BH | CLI in chữ Việt trên console cp1252 thoát mã khác 0 sau khi đã ghi | low | có từ trước (HEAD) | defer |
| 14 | BH | Test vùng scooter chỉ thử điểm, chưa thử cả đường chuyến sáng | maybe-false (medium nếu đúng) | đường nội bộ và tuyến 300 m chưa có (14.14) | defer 14.14 |
| 15 | BH, EC | `--sync` ghi đè trạng thái, pin của mọi xe, kể cả đang chạy | false (theo ý đồ) | spec Design Notes: ghi đè trạng thái, pin của bản ghi seed; chưa có bảng chuyến | bác; README dặn chỉ chạy khi không có chuyến |
| 16 | EC | Xe thật mang mã seed bị ghi đè | low | chưa có xe thật nào | bác |
| 17 | EC | Mã đổi loại xe (N-06 scooter thành xe đạp điện) | false (theo ý đồ) | story đánh lại mã | bác |
| 18 | EC | Xe do quản trị thêm còn trỏ bãi đã dời | low | chưa có chức năng thêm xe | bác |
| 19 | EC, VG | Cảnh 3D xếp xe ở Bãi ký túc xá trên nền trống | low | spec cấm dựng KTX ở 3.7; đã ghi deferred cho 14.9 | bác |
| 20 | VG | Trang `/` cũ vẫn kể N-05 và xe pin yếu ở Bãi giảng đường | low | trang cũ, thay ở 14.13–14.16 | bác |
| 21 | BH | Độ lệch (+44, −45) gõ tay ở vài chỗ | low | số đã đúng | bác |
| 22 | BH | `landing.test.ts` chỉ kiểm `< 68` | low | số từng bãi đã có test ở #1 | bác |
