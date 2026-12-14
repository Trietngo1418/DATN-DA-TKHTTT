---
title: 'Story 14.10: Nâng cấp mô hình xe đạp điện kiểu Việt Nam và xe đạp'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'dd2a305434dd4b23bc174e71ee0daec84de4c32e'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-14-context.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo5/xdd-chi-tiet.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo5/xd-chi-tiet.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `ebike*.glb`, `bike*.glb` (story 13.3) còn là khung xe đạp có pin và khung kim cương trơn; bản rút gọn của đàn xe là khối hộp, vòng xuyến dày, nhìn gần trông lạ. Xe đạp điện của bản thử cổng b in mã N-07, trong khi cảnh gọi xe đó là N-12.

**Approach:** Đưa xe đạp điện gầm thấp của bản thử cổng b (`ktx/xdd.ts`, đã duyệt) vào đường build chính; dựng xe đạp mới theo kiểu xe đạp chia sẻ TNGO (bản liệt kê 28 mục, người làm đồ án duyệt 14/12/2026: khung thấp bước qua, phối than chì, tấm ốp teal viền trắng, chắn bùn trắng ngà, chữ UEH trắng trên ốp sau). Dựng lại bản vừa và bản rút gọn theo dáng mới. Mã trên nhãn lấy từ dữ liệu nạp: xe đạp điện chính N-12 (Bãi quảng trường), xe đạp chính N-08 (Bãi ký túc xá), scooter N-05.

## Boundaries & Constraints

**Always:** chỉ dựng bằng script trong `tools/models` theo ảnh thật; hệ trục như cũ (mét, Y lên, đầu xe +X, gốc mặt đất giữa hai trục) để trang `/` cũ, đàn xe và giám sát dùng được ngay; tên nút hoạt cảnh giữ như N-05 (`qr_label`, `wheel_lock`, `wheel_lock_pin`, `light_strip`); không logo, chữ, tên công ty của Yadea, TNGO, Trí Nam; bản thử cổng b giữ đúng hình đã duyệt.

**Never:** tải, mua mô hình, Blender; sửa `scooter-n05.glb` ngoài việc lấy mã từ dữ liệu nạp; đổi chữ trên trang.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Build đủ dữ liệu | `catalog-n.json` có xe theo bãi | `ebike.glb` nhãn N-12, `bike.glb` nhãn N-08, `extras.code` khớp | N/A |
| Mã chính thiếu hay sai loại | Seed đổi, N-12 không còn là xe đạp điện ở Bãi quảng trường | Build dừng, thoát 1, báo mã và bãi | Ném lỗi có tên bãi, mã |
| `catalog-n.json` cũ | Seed đổi mà chưa xuất lại | Test backend trượt, chỉ lệnh xuất lại | Thông báo lệnh `export-seed-geo` |
| Đàn 50 xe | `/dev/co-so-n?dan-xe=50` | ≥ 30 FPS, bản rút gọn ra đúng dáng xe | N/A |

</frozen-after-approval>

## Code Map

- `backend/app/seed/catalog.py` -- `vehicle_plan()` sinh mã `N-01…` theo thứ tự `data.STATIONS` và `spec.fleet`; tách hàm thuần sinh (mã, Loại xe, bãi) dùng chung, giữ thứ tự gọi `rng`.
- `backend/app/seed/geo_export.py` -- `seed_geo()`: thêm `vehicles: [{code, type}]` cho từng bãi.
- `backend/tests/test_seed_geo_export.py` -- tệp đã commit phải khớp; thêm kiểm mã xe khớp `vehicle_plan`.
- `tools/models/data/catalog-n.json` -- xuất lại bằng `export-seed-geo`.
- `tools/models/src/ktx/xdd.ts` -- xe đạp điện bản thử (đã duyệt cổng b, `qrLabelThu`, mã mặc định N-07); chuyển thành `vehicles/ebike.ts`, nhãn dùng `qrMaterial` như scooter.
- `tools/models/src/vehicles/bikes.ts` -- `ebikeModel` cũ bỏ; `bikeModel` dựng lại theo `xd-chi-tiet.md`; `bikeLod` dựng lại theo dáng mới.
- `tools/models/src/vehicles/mid.ts` -- `midOf` thay nan hoa texture bằng hình theo bán kính cứng 0,3; cho nhận bán kính bánh.
- `tools/models/src/vehicles/scooter.ts` -- `scooterModel(code = "N-05")`: lấy mã từ dữ liệu nạp.
- `tools/models/src/build.ts`, `build-thu.ts` -- danh sách mô hình; bản thử `xdd` đóng băng như `ktx`.
- `tools/models/src/verify.ts` -- thêm kiểm nút hoạt cảnh, mã, ngân sách xe.
- `web/src/routes/dev/thu/presets.ts` -- bản thử đọc `/models/bike.glb`: trỏ sang bản sao cũ `thu/bike-cu.glb` để giữ hình đã duyệt.
- Dùng GLB: `three/landing/LandingScene.tsx`, `Landmarks.tsx`, `routes/landing/Showcase.tsx` (bản vừa), `three/scene/Fleet.tsx` (bản rút gọn), `routes/dev/ModelDemo.tsx` (bản đầy đủ).

## Tasks & Acceptance

**Execution:**
- [ ] `backend/app/seed/catalog.py`, `geo_export.py`, test -- mã xe theo bãi trong JSON xuất, test khớp -- nguồn mã duy nhất là seed
- [ ] `tools/models/data/catalog-n.json` -- xuất lại -- mô hình đọc mã
- [ ] `tools/models/src/vehicles/codes.ts` -- tìm mã xe chính theo Loại xe và bãi trong `catalog-n.json`, ném lỗi khi thiếu -- nhãn theo seed
- [ ] `tools/models/src/vehicles/ebike.ts` -- chuyển `xdd.ts`, nhãn QR thật, mã N-12 -- xe đạp điện dùng chung
- [ ] `tools/models/src/vehicles/bikes.ts` -- xe đạp TNGO 28 mục, bánh 24 inch lốp đặc tổ ong, phụ kiện chia sẻ (nhãn QR trên biển mã giỏ, khóa ở giá sau cột yên, không dải đèn); bản rút gọn hai xe theo dáng mới -- AC 14.10
- [ ] `tools/models/src/vehicles/mid.ts`, `build.ts`, `build-thu.ts` -- bản vừa theo bánh mới; bản thử đóng băng
- [ ] `tools/models/src/verify.ts` -- nút hoạt cảnh, `extras.code` khớp dữ liệu nạp, ngân sách tam giác, KB
- [ ] `web/public/models/thu/bike-cu.glb`, `presets.ts` -- giữ bản thử cổng b
- [ ] Soát thẩm mỹ: hai xe cạnh N-05 ở 2–8 m trong cảnh có ánh sáng, cùng góc ảnh mẫu, hai khổ; bãi KTX có đàn xe

**Acceptance Criteria:**
- Given ba xe đứng cạnh nhau ở 2–8 m, when chụp trong cảnh có ánh sáng, then mức chi tiết và vật liệu đồng đều, xe đạp điện có gầm thấp, bàn đạp, ốp thân, giỏ, đèn pha, gương, yên, baga, motor moay-ơ sau; xe đạp có chắn bùn, giỏ, yên, màu đội xe.
- Given trang `/` cũ, `/dev/thu-chuong`, `/dev/mo-hinh`, when tải, then không lỗi; bản thử trùng ảnh trước.
- Given giám đốc thẩm mỹ soát trên bản chạy thật, then đạt trước khi đóng.

## Spec Change Log

## Review Triage Log

- 14/12, một lượt review gộp (mã + thẩm mỹ), CHƯA ĐẠT với hai lỗi chặn, đã sửa:
  - Lốp xe đạp hở khe 1 cm giữa vành và lốp: thêm `wheel_*_wall` (thành lốp xám than).
  - Yên bản rút gọn xe đạp điện lơ lửng 11,5 cm: thêm cổ yên.
- Sửa thêm: phuộc bản rút gọn tách hai càng, cổ ghi đông, giỏ hở miệng (`openBasket`) ở cả hai bản rút gọn, yên xe đạp một khối vuốt, nút khóa nghiêng trong ma trận nút để chốt nhấc đúng trục.
- Để lại, chờ người làm đồ án quyết: khe lốp 2,1 cm của xe đạp điện thừa hưởng từ bản thử đã duyệt.
- Ngân sách sát: bike 39.216/45.000 tam giác, bike-mid 145,5/150 KB, tổng tải trang mở đầu 4.001/4.096 KB.

## Verification

**Commands:**
- `cd backend && uv run pytest -q` -- expected: đạt.
- `cd tools/models && npm run build:models && npm run test && npm run lint` -- expected: "Mọi mục đạt".
- `cd web && npx tsc -b && npx vitest run && npx biome check src` -- expected: sạch.

**Manual checks:**
- `/dev/mo-hinh?m=ebike|bike`, cảnh có ánh sáng; `/dev/co-so-n?goc=ky-tuc-xa-anh&dan-xe=50`; FPS đàn 50 xe.

## Implementation Notes
