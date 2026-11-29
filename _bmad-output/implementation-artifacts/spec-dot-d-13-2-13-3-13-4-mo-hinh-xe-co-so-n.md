---
title: 'Đợt D (Story 13.2 + 13.3 + 13.4): Mô hình scooter điện N-05, xe đạp điện, xe đạp và Cơ sở N'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '45f851356e21180ac0032119ed65b14eedd4fbc6'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-13-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Trang mở đầu điện ảnh (đợt E–G) và giám sát 3D cần ba mô hình xe và mô hình Cơ sở N chất lượng sản phẩm chuyên nghiệp, sinh bằng code, cận cảnh không lộ low-poly. User muốn đợt này được đánh bóng nhiều nhất.

**Approach:** Nâng đường ống `tools/models` (đợt B): thêm texture tự sinh (vân nhám, nhãn QR, chữ UEH, gân lốp, nan hoa và xích), vật liệu PBR có clearcoat và phát sáng, cây nút có tên cho hoạt cảnh, và bản rút gọn (LOD) cho từng xe. Dựng `scooter-n05`, `ebike`, `bike` (mỗi xe một bản chi tiết và một bản rút gọn), và `campus-n` (dạng khối và dạng phẳng chung footprint OSM, bãi xe, ô đỗ, mái che, Dock sạc đặt theo dữ liệu nạp sẵn). Trang `/dev/mo-hinh` thành studio xem mô hình (ánh sáng có hướng, bóng mềm, xoay, đẩy sát nhãn QR, thử hoạt cảnh khóa bánh và dải đèn, đo FPS đàn 50 xe).

## Boundaries & Constraints

**Always:** Mọi mô hình sinh bằng script Node trong `tools/models`, xuất GLB nén meshopt vào `web/public/models/`, có báo cáo số tam giác và KB. Đơn vị mét, trục Y lên, xe hướng +X (đầu xe), gốc ở giữa hai bánh trên mặt đất. Màu lấy từ `tokens.css` (sơn thân `vehicle-teal`). Vị trí Bãi xe, Dock sạc trong `campus-n` lấy từ dữ liệu nạp sẵn qua một tệp JSON do backend xuất (không chép tay tọa độ) và đặt bằng `geoToScene`; lệch dưới 1 m. Footprint, hồ, cây lấy từ trích xuất OSM (ghi nguồn ODbL). Mọi cạnh lộ ra cận cảnh đều vát hoặc bo. Chữ và QR vẽ ở độ phân giải đủ nét khi máy đẩy sát (texture tối thiểu 1024 px cho nhãn).

**Never:** Không tải mô hình hay texture từ ngoài, không dùng Fusion/Blender. Không dựng điện thoại, nền studio của trang mở đầu, mặt nổi A–B–N, dải tuyến (đợt E). Không cài React Three Fiber (đợt E); studio dev dùng three thuần.

**Quyết định (tự chọn theo quyền chạy tự động):** Nhãn QR mã hóa chuỗi `UEH-XE:N-05` (đọc được, không trỏ tên miền giả); khi có tên miền cố định (story 1.11) đổi sang liên kết thật. Kích thước theo xe thật phổ biến: scooter bánh 8,5 inch, cao ghi đông 1,15 m; xe đạp điện và xe đạp bánh 26 inch. Ngân sách tam giác: scooter chi tiết ≤ 60k, xe đạp điện ≤ 40k, xe đạp ≤ 30k, mỗi bản rút gọn ≤ 1.500; `campus-n` ≤ 250k; tổng GLB tải ở trang mở đầu ≤ 4 MB.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Build xe | `npm run build:models` | `scooter-n05.glb`, `scooter-lod.glb`, `ebike.glb`, `ebike-lod.glb`, `bike.glb`, `bike-lod.glb`, báo cáo tam giác, KB | vượt ngân sách tam giác thì script thoát mã 1 |
| Nút hoạt cảnh | nạp `scooter-n05.glb` | có nút tên `wheel_lock`, `light_strip`, `phone_mount`, `qr_label`; `wheel_lock` có trục quay riêng | thiếu nút thì test trượt |
| QR | đọc texture nhãn QR | giải mã ra đúng `UEH-XE:N-05` | N/A |
| Campus | `campus-n.glb` | hai nhánh `campus_block`, `campus_flat` cùng footprint; nhánh `stations` có 3 bãi | bãi lệch ≥ 1 m so với `geoToScene` của dữ liệu nạp thì test trượt |
| Dữ liệu bãi | backend `export-seed-geo` | JSON Bãi xe, Dock sạc của Cơ sở N khớp CSDL sau khi nạp | N/A |
| Đàn xe | studio `?dan-xe=50` với bản rút gọn | ≥ 30 FPS trên máy dev | N/A |

</frozen-after-approval>

## Code Map

- `tools/models/src/{gltf.ts,build.ts,csg.ts,tokens.ts,probe.ts}` -- đường ống đợt B. `toGlb` hiện chỉ có POSITION, NORMAL, vật liệu màu phẳng, cây một cấp. Cần thêm UV, texture, clearcoat (`KHRMaterialsClearcoat`), phát sáng (`KHRMaterialsEmissiveStrength`), cây nút nhiều cấp có tên, nhiều scene (dạng khối/phẳng).
- `web/src/three/{geo.ts,models.ts}` -- `geoToScene`, `loadModel` (meshopt). Bẫy đã biết: nén meshopt đặt giải lượng tử lên ma trận nút; căn giữa phải xoay quanh nhóm trục riêng.
- `web/src/routes/dev/ModelDemo.tsx` -- studio hiện có (RoomEnvironment, NeutralToneMapping, bóng tiếp đất); nâng thành trình xem nhiều mô hình.
- `backend/app/seed/{catalog.py,catalog_data.py}` -- `catalog_seed()`, `place_inside`; thêm lệnh CLI `export-seed-geo` xuất JSON (không cần CSDL) cho `tools/models/data/catalog-n.json`.
- `.working/redo3/osm/around_n.json` (thư mục ux-designs) -- 96 phần tử OSM quanh N (10 tòa nhà, 7 mặt nước, 3 sân, đường); chép sang `tools/models/data/osm-n.json`.
- Tham chiếu hình: `mockups/3d/scene-830.png` (ảnh mẫu Cơ sở N: mái cam pin mặt trời, quảng trường chữ UEH, hồ, hàng cây), bảng mô hình ở EXPERIENCE.md dòng 206–218.

## Tasks & Acceptance

**Execution:**
- [x] `tools/models/package.json` -- thêm `qrcode` (ma trận QR) và `pngjs` (mã hóa PNG), ghim phiên bản.
- [x] `tools/models/src/gltf.ts` -- UV, texture PNG nhúng, clearcoat, phát sáng, màu theo đỉnh, vẽ nhiều bản (`EXT_mesh_gpu_instancing`), cây nút có tên và trục quay; kiểm ngân sách tam giác; báo cáo cả số tam giác GPU vẽ.
- [x] `tools/models/src/lib/{shapes.ts,textures.ts,materials.ts}` -- khối bo vát, ống, bánh xe tiện (lốp, vành, vành rỗng nan hoa, đùm); texture tự sinh: vân nhám, QR, chữ UEH, biển tên có dấu tiếng Việt, gân lốp, nan hoa, xích, mặt đất lặp liền; vật liệu dùng chung và `lodFlat` cho bản rút gọn.
- [x] `tools/models/step/export_mesh.py`, `tools/models/src/vehicles/{scooter.ts,bikes.ts}` -- scooter N-05 từ cụm lắp STEP của nhóm (xem Spec Change Log), xe đạp điện và xe đạp dựng bằng code; ba bản rút gọn vật liệu phẳng.
- [x] `tools/models/src/campus/{plan.ts,model.ts,props.ts}`, `tools/models/data/{osm-n.json,catalog-n.json,README.md}` -- Cơ sở N khối và phẳng theo ảnh flycam và ảnh phối cảnh, bãi xe, ô đỗ, mái che, Dock sạc, cây ba loài, cau vua, phượng, đèn đĩa, quảng trường thềm cao có bậc thang, hồ phun nước, tòa N1 có dốc và cửa sảnh, khu cổng.
- [x] `backend/app/cli.py`, `backend/app/seed/geo_export.py`, `backend/tests/test_seed_geo_export.py` -- `export-seed-geo --campus N --out PATH`; test so JSON với CSDL sau khi nạp.
- [x] `web/src/routes/dev/{ModelDemo.tsx,CampusDemo.tsx}`, `web/src/three/scene/{Daylight.tsx,CampusScene.tsx,Fleet.tsx}`, `web/src/copy/dev.ts` -- studio xe (chọn mô hình, xoay, đẩy sát QR, khóa bánh, dải đèn, đặt máy theo `?cam`); cảnh Cơ sở N bằng R3F có ánh sáng ngày và hậu kỳ; đàn 50 xe InstancedMesh đo FPS (`?dan-xe=50`).
- [x] `tools/models/src/verify.ts` (`npm run test --workspace tools/models`), `web/src/three/models.test.ts` -- đủ tệp, nút có tên, ngân sách, QR giải mã đúng, bãi khớp `geoToScene` dưới 1 m, đại lộ OSM nằm đúng dải đại lộ của mặt bằng.

**Acceptance Criteria:**
- Given studio `/dev/mo-hinh`, when xoay quanh scooter, then sơn teal phản chiếu có clearcoat, mọi cạnh vát, nhãn QR và chữ UEH nét ở cự ly gần nhất.
- Given ba xe đứng cạnh nhau, when chụp, then mức chi tiết và vật liệu đồng đều, nhận ra ngay ba Loại xe.
- Given `campus-n`, when xem dạng khối và dạng phẳng, then cùng footprint, đủ các chi tiết của bảng mô hình dọc tuyến Giảng đường – Tòa N1.
- Given các mô hình chạy thật, when giám đốc thẩm mỹ review theo cụm (EXPERIENCE bảng mô hình, `mockups/3d/scene-830.png`, `mockups/storyboard.html`), then sửa hết mục "phải sửa" mới đóng.

## Verification

**Commands:**
- `npm run build:models` -- expected: 8 GLB (probe, 3 xe, 3 bản rút gọn, campus-n), trong ngân sách, thoát 0.
- `npm run test:models` -- expected: "Mọi mục đạt".
- `npm run lint && npm run test --workspace web && (cd backend && REQUIRE_DB=1 uv run pytest)` -- expected: đạt.
- `node web/scripts/shoot.mjs <thư mục>` -- expected: thoát 0, ảnh studio từng mô hình.

## Implementation Notes

- Báo cáo build (29/11, khi đóng): scooter-n05 59.910 tam giác, 1.083 KB; ebike 31.728, 622 KB; bike 24.680, 513 KB; ba bản rút gọn 1.386 / 564 / 540 tam giác, 9–37 KB; campus-n 82.851 tam giác lưu, khoảng 928 nghìn tam giác GPU vẽ (cây, đèn, ghế, ô tô vẽ nhiều bản), 1,8 MB. Tổng GLB tải ở trang mở đầu (scooter-n05, ba bản rút gọn, campus-n) khoảng 2,95 MB, dưới 4 MB.
- Đàn 50 xe trên cảnh Cơ sở N: 60 FPS ở Chromium không giao diện bật GPU (khóa theo tần số), 358–600 FPS ở cửa sổ thật, máy dev RTX 3090 Ti. Script chụp ảnh chạy không GPU nên hiện 1–2 FPS, không phải số đo.
- Scooter từ STEP: 57 chi tiết, 239 nghìn tam giác gốc rút gọn bằng meshoptimizer (cờ Permissive vì mép giữa các mặt STEP hở), pháp tuyến gãy cạnh 32°; cụm lắp nghiêng 1,93° được xoay cho hai bánh chạm đất; vật liệu CAD bỏ texture (UV chiếu trục tràn [0,1] làm GLB nặng gấp đôi).
- Mặt bằng: bản thử khối xám to hơn thực tế 1,7 lần; `planToScene` đưa về kích thước thật (trục ảnh dọc đại lộ 141,5°, đo trên OSM). Chân đế N1 đo lại 76 × 47 điểm ảnh, cung dốc N1 lật lại đúng hướng, nhà mái tôn là chữ nhật xoay 24°.
- Ranh giới OSM của Cơ sở N thiếu khu tòa N1 và quảng trường: bổ sung hai đỉnh, sửa đồng thời `backend/app/seed/osm_data.py` và `web/src/map/campuses.ts`. Ba bãi Cơ sở N chuyển về đúng chỗ trên mặt bằng (dữ liệu nạp, ghim mẫu, trụ mẫu probe); xe đỗ thành hàng dọc trục bãi. CSDL đang chạy cần nạp lại để nhận vị trí mới.
- Ảnh tham chiếu: 10 ảnh ngoại thất từ bài ueh.edu.vn 26/10/2020 lưu vào `imports/photos`, ghi nguồn trong `credits.json`, chỉ dùng tham chiếu.

## Spec Change Log

- 28/11, người làm đồ án yêu cầu ("sao k lấy model của t"): scooter N-05 dựng từ cụm lắp SolidWorks của nhóm (STEP → `step/export_mesh.py` → đường ống Node), không vẽ bằng code. Phụ kiện chia sẻ (QR, dải đèn, giá điện thoại, khóa bánh) vẫn sinh bằng code và gắn lên. Vẫn không dùng Fusion hay Blender.
- 29/11, người làm đồ án yêu cầu ("vẫn làm bằng threejs react"): cài React Three Fiber, drei, postprocessing ngay đợt D cho cảnh Cơ sở N có ánh sáng (`/dev/co-so-n`), thay cho mục Never "Không cài React Three Fiber (đợt E)". Phiên bản đúng như bảng ghim của kiến trúc.
- 29/11, người làm đồ án chọn phương án lai: đường, nhà, quảng trường theo flycam thật; khu phía đông đường vào, khu cổng, nút giao và quảng trường (thềm cao có bậc thang, hồ phun nước) theo ảnh phối cảnh 2020.
- 29/11: Bãi tòa N1 dời sang vỉa hè phía nam đường bắc, đối diện bậc thang N1 (vị trí cũ đè lên bồn cỏ và chân dốc N1).
- Ngân sách `campus-n ≤ 250k` áp cho tam giác lưu trong GLB; số tam giác GPU vẽ ghi riêng trong báo cáo (vật lặp lại vẽ nhiều bản).
- 29/11, người làm đồ án chọn ("Sửa 3 việc lớn rồi đóng"): đợt D đóng khi xong ba việc lớn của giám đốc thẩm mỹ (trời và nắng chiều, kính phản chiếu, hệ cây thẻ lá) cùng các lỗi nhỏ (xe rút gọn, dạng phẳng, hồ và vòi phun); các mục "phải sửa" còn lại chuyển sang đợt E, sửa theo đường máy quay. Thay cho tiêu chí "sửa hết mục phải sửa mới đóng".
- 29/11, sau review: bán kính Bãi tòa N1 và Bãi quảng trường giảm từ 25 m xuống 15 m để hai vòng bãi không chồng nhau.

## Review Triage Log

Ba lớp review mã chạy tuần tự bằng agent Opus trên diff 263 KB, 41 tệp (bỏ GLB, lưới STEP, OSM, ảnh): Blind Hunter (B, 25 mục), Edge Case Hunter (E, 33 mục), Verification Gap (V, 7 mục cộng 2 mục khác). Giám đốc thẩm mỹ (T) chạy sau, trên 15 ảnh chụp. Không có intent_gap hay bad_spec.

| # | Phát hiện | Verdict | Đường đi | Bằng chứng |
|---|---|---|---|---|
| B1 | Bãi tòa N1 và Bãi quảng trường cách nhau 41,6 m, bán kính 25 m mỗi bãi nên hai vòng chồng 8,4 m | medium | patch | Có thật. Bán kính hai bãi còn 15 m (25 m không phải quyết định kiến trúc); test thuần `test_cac_bai_cung_co_so_khong_chong_nhau`. |
| B2/V1/E12 | `catalog-n.json` đã commit có thể lệch dữ liệu nạp mà không test nào báo | medium | patch | Test `test_tep_catalog_n_da_commit_khop_du_lieu_nap` so tệp đã commit với `seed_geo`. |
| B3/V2/E10 | verify chỉ kiểm tâm bãi, không kiểm Dock; tên nút `dock_1` trùng ở ba bãi nên GLTFLoader đổi tên | medium | patch | Tên nút `<bãi>_dock_<i>`; verify kiểm đủ số Dock, từng Dock lệch dưới 1 m, tên không trùng (6/6 lệch 0,000 m). |
| B4 | Số tam giác GPU vẽ không có trần (914.733) | medium | patch | verify thêm trần 1.000.000 tam giác vẽ cho campus-n. Đo FPS: 60 (khóa tần số) ở Chromium có GPU với đàn 50 xe. |
| B5/B6/E13/E14 | Đàn xe đè Dock, tràn khỏi bãi khi đông; lấy tâm từ dữ liệu mẫu và chép tay góc 141,5° | low | patch | `Fleet` đọc tâm, trục, chiều dài hàng, Dock từ `catalog-n.json`; bỏ ô cách Dock dưới 1,1 m; thêm hàng khi đông. Góc trục chỉ còn ở backend (`PLAN_AXIS`) và mặt bằng (`plan.ts`); verify kiểm hai bên trùng nhau. |
| B7 | Ghim mẫu Bãi tòa N1 ghi sức chứa 12, backend 16 | low | patch | Sửa 16; test web so sức chứa ba ghim mẫu với dữ liệu nạp. |
| B8/E8 | Bãi giảng đường vẽ 31 ô đỗ, sức chứa 20 | low | patch | Vẽ đúng `capacity` ô, chia đều chiều dài bãi. |
| B9 | Chú thích ghi dốc N1 9%, thực tế trung bình khoảng 10%, chỗ dốc nhất khoảng 15% | low | patch | Sửa chú thích; độ dốc giữ theo ảnh. |
| B10 | Chú thích mái sảnh N1 ghi bốn cột, code dựng hai | low | patch | Sửa chú thích. |
| B11 | Hằng chết `PLAZA`, `LAWN`, `D_LAWN`, `SIGN_GARDEN`, `FLOWER_BED`, `FLOWER_STEPS`, `DAISIES`, `LOBBY`, `SLANT_L`; chú thích cây và bồn hoa cũ | low | patch | Đã xóa; các chi tiết đó đã thay bằng thềm cao, hồ phun nước, vườn chữ theo phối cảnh. |
| B12 | Nhà mái tôn ghi 45 × 22 m (thực 40 × 22,4 m), tên `PENTA` cho hình bốn đỉnh | low | patch | Sửa chú thích, đổi tên `PAVILION`. |
| B13 | Hai chú thích mâu thuẫn cho `BOOTH` | low | patch | Bỏ chú thích cũ. |
| B14/E28/E29/V-khác | Test xuất ghép bãi N với cả ba Cơ sở (`strict=False`); điều kiện ranh giới luôn đúng | low | patch | Lọc bãi N, `strict=True`; kiểm ranh giới khép kín và đủ đỉnh bằng hai assert riêng. |
| B15 | Docstring CLI lỗi thời; danh sách Cơ sở chép cứng | low | patch | Sửa docstring; `choices` lấy từ `CampusCode`. |
| B16/V5 | Ranh giới Cơ sở N sửa tay ở backend và web, không test so khớp | medium | patch | Test web so `CAMPUS_POLYGONS.N` với ranh giới trong `catalog-n.json` (6 chữ số thập phân) và ba ghim mẫu lệch dưới 1 m. |
| B17 | Thiếu ghi nguồn ảnh tham chiếu | low | patch | Ghi nguồn trong `tools/models/data/README.md`, `credits.json` và `extras.attribution` của campus-n. |
| B18/E17 | Tải campus-n hỏng thì trang kẹt ở "Đang tải", script chụp chờ hết giờ | low | patch | `onError` lên trang, hiện "Không tải được mô hình". |
| B19/E15 | Đổi dạng phẳng/khối tải lại cả mô hình; InstancedMesh của đàn xe không giải phóng | low | patch | Tải một lần, đổi `visible`; `dispose` InstancedMesh khi đổi số xe hoặc rời trang. |
| B20/E18 | Tắt hậu kỳ thì mất tone mapping (Canvas `flat`); chú thích lý do NeutralToneMapping ở studio bị xóa | low | patch | `flat={effects}`; khôi phục chú thích. Studio giữ Neutral (màu token), cảnh ngoài trời dùng ACES trong chuỗi hậu kỳ. |
| B21 | Biểu thức ba ngôi hai nhánh giống nhau ở `gltf.ts` | low | patch | Rút về một lệnh `clone()`. |
| B24/E4 | Ký tự thiếu glyph thành ô trống không báo | low | patch | `textWidthCells` báo lỗi khi chuỗi có ký tự chưa có glyph. |
| E16 | Giá trị mặc định mảng của `Daylight` tạo lại vật liệu trời mỗi lần vẽ, cái cũ không giải phóng | low | patch | Đưa mặc định ra hằng; `dispose` vật liệu trời khi đổi. |
| E19 | Import thẳng `postprocessing` nhưng `web/package.json` không khai báo | medium | patch | Khai báo `postprocessing` 6.39.6 (bản đang cài). |
| E20/E21/E22/E23 | `?goc=toString` làm sập trang; `?dan-xe=2.5`; `?cam` có phần tử hỏng bị dồn chỉ số; mảng `cam` ngắn vẫn tắt căn giữa | low | patch | `Object.hasOwn`; `Math.floor`; chỉ nhận đủ sáu số hữu hạn ở cả hai trang. |
| E24 | Hẹn giờ và thuộc tính `data-model-ready`, `data-fps` không dọn khi rời trang | low | patch | Dọn khi gỡ trang. |
| E25 | `toggleLight` sửa vật liệu dùng chung với bộ nhớ đệm của `loadModel` | low | patch | Sao vật liệu dải đèn trước khi đổi màu. |
| E30 | Chú thích nói tâm Cơ sở là tâm diện tích ranh giới, nay ranh giới đã đổi | low | patch | Ghi rõ tâm lấy theo ranh giới OSM gốc và giữ cố định (`catalog_data.py`, `campuses.ts`, `geo.ts`). |
| E33 | Dạng phẳng có chân đế `n1_sanh` mà dạng khối không có | low | patch | Bỏ chân đế `n1_sanh` ở dạng phẳng. |
| V3/E27 | `dock_offsets` và việc `place_inside` kéo Dock về tâm không được kiểm | medium | patch | Test thuần `test_dock_dung_vi_tri_ghi_trong_du_lieu`: Dock bằng tâm cộng độ lệch, sai số 1e-7 độ. |
| V4 | Xe đỗ dọc trục bãi không được kiểm | medium | patch | Test API: xe của bãi dạng dải lệch ngang trục dưới 1 m. |
| V6 | Script chụp mặc định không chụp `/dev/co-so-n` | medium | patch | Thêm `/dev/mo-hinh?m=ba-xe`, `/dev/co-so-n`, `/dev/co-so-n?dan-xe=50`; script chạy Chromium có GPU (không GPU thì cảnh quá 20 giây mới vẽ xong). Chạy lại: thoát 0, không lỗi console. |
| V7 | Kiểm phép khớp mặt bằng với OSM quá lỏng (2 đỉnh, không kiểm trục dọc đại lộ) | medium (chưa kiểm chứng) | defer | Chỉ lộ ra khi đo lại phép khớp và số backend cùng lúc. Ghi vào deferred-work. |
| B22 | Xe đạp điện và xe đạp thiếu QR, dải đèn, khóa bánh | false | reject | Intent và bảng mô hình EXPERIENCE chỉ đòi các nút này ở scooter N-05. |
| B23 | Kích thước scooter lệch quyết định 8,5 inch, 1,15 m | false | reject | Scooter giờ là CAD của nhóm (Spec Change Log 28/11); kích thước theo xe thật của nhóm. |
| B25 | Mã dựa vào chỉ số mảng (`WATER.slice(3)`...) và tên bãi | low | reject | Dữ liệu tĩnh trong một tệp; đặt tên vùng là thêm phức tạp. |
| E1/E2/E3/E6/E7 | `merge([])`, `instances: []`, texture trùng tên, `GRAIN` thiếu khóa, cạnh dài 0 | low | reject | Không đường nào trong dữ liệu hiện có chạm tới; `merge([])` đã ném lỗi rõ ràng. Thêm kiểm là thêm nhánh. |
| E5 | QR mã hóa `UEH-XE:<mã>` chứ không phải `qr_token` | false | reject | Đúng quyết định trong spec (đổi sang liên kết thật khi có tên miền cố định). |
| E11 | Mái che Bãi giảng đường (y 186,5–198) không phủ nền bãi (y 173–186) | low | reject | Theo bản thử đã duyệt (xe ở y 180, mái 186,5–198); chuyển cho giám đốc thẩm mỹ và người làm đồ án xem. |
| E26 | `StationSpec` không kiểm `row_len`, độ dài `row_axis` | low | reject | Dữ liệu tĩnh; test mới đã kiểm xe nằm trên trục và trong bán kính. |
| E31 | Đo FPS nằm ở `/dev/co-so-n`, không ở `/dev/mo-hinh` | low | reject | Đo trên cảnh thật thì đúng điều kiện hơn; Tasks đã ghi nơi đo. |
| E32 | Chân đế đo trên flycam, không lấy từ OSM như intent | false | reject | Người làm đồ án chốt dựng theo ảnh thật (Spec Change Log 29/11); OSM của khu này thiếu và sai nhà. |
| T1 | Cây là chùm khối cầu đa giác, một sắc một dáng | phải sửa | patch | Hệ cây mới: thân phân cành, lõi tán sẫm thu nhỏ, lớp thẻ lá hai mặt dùng texture lá vẽ bằng code (alpha cắt), pháp tuyến hướng từ tâm tán; ba loài, phượng có hoa; mỗi cây lệch sắc và độ sáng qua màu riêng của bản vẽ (`_COLOR_0`). |
| T2 | Ánh sáng trắng phẳng, không ra nắng chiều | phải sửa | patch | Mặt trời 16 giờ 30 cuối tháng 11 (phương vị 240°, cao 18°, #ffcf9a, cường độ 6,2), khí trời lạnh yếu hơn khoảng 4 lần (#9fb9d8 / #8a7d62); ACES trong chuỗi hậu kỳ. Chưa thêm LUT ấm. |
| T3 | Không có trời và chân trời; đất ngoài là thảm nỉ | phải sửa | patch | Vòm trời có mây fbm, chân trời ấm về phía mặt trời, đĩa và quầng nắng; ánh môi trường lấy từ vòm trời; mặt đất xa là ô ruộng, ao, bờ ruộng vẽ bằng canvas; nhà ngoài khuôn viên dựng từ OSM (The Mansion 15 tầng, Block B3 & B4, Block C2 25 tầng, trường và nhà thấp) có lưới cửa sổ. |
| T4 | Kính như sơn lì, đố run | phải sửa | patch | Kính nhám 0,05–0,06, kim loại 0,45–0,5, phản chiếu ánh môi trường; texture ô kính lệch sáng; đố N1 0,10 × 0,16 m, đố giảng đường 0,11 × 0,22 m. Chưa lùi kính vào tường 25 cm. |
| T9 | Xe rút gọn chỉ còn vòng bánh như dây thép | phải sửa | patch | Lốp vòng xuyến dày 5 cm, khung và yên thành khối, giỏ xe đạp điện; xe nghiêng 7° theo chân chống, lệch hướng ±3°; đàn xe vừa trong bãi, né Dock. |
| T10 | Dạng phẳng vẫn nổi thềm quảng trường | phải sửa | patch | Thềm, bậc, bồn, thành hồ chuyển sang nhánh dạng khối; dạng phẳng có chân thềm phẳng. |
| T6-phần | Hồ là tấm xanh thép, vòi phun như cọc giao thông | phải sửa | patch | Nước màu ngọc nhẵn; tia giữa và mười hai tia cong, vòng bọt. Phần chữ UEH mòng két có chân: reject, trái với phối cảnh người làm đồ án đã chốt (chữ xanh dương không chân). |
| T5 | N1 mất trụ trắng sâu, mái đón như khung thành, thiếu tường má đá đen | phải sửa | defer | Người làm đồ án chọn sửa ba việc lớn trước (29/11); làm ở đợt E theo đường máy quay. Đã làm phần lam đồng (màu #c8903c, kim loại, chạy từ 45% chiều cao). |
| T6-còn lại | Bồn hoa hai bên thềm, dải bụi hoa mép nam, cây thật trên đảo hồ | phải sửa | defer | Đợt E. |
| T7 | Gạch lát xám trắng gần cháy sáng | phải sửa | defer | Đợt E (gạch be hồng bát giác theo ảnh 360). |
| T8 | Mái giảng đường ít pin, sân trong là hố đen | phải sửa | defer | Đợt E. |
| T-nên | 12 mục "nên sửa" (xe đạp điện, xe đạp, bóng lấm tấm, mảng be trùng cao độ, cổng và công viên, mái che bãi, hàng rào và tay vịn, nhựa đường, đèn đĩa, nội thất sau kính, người và xe, hậu kỳ ống kính) | nên sửa | defer | Ghi vào deferred-work; chọn theo khung máy quay ở đợt E. |

Sau khi vá: backend ruff sạch, pytest 129; web lint thoát 0, Vitest 70; `npm run test:models` mọi mục đạt (thêm Dock, trục bãi, trần tam giác vẽ); script chụp mặc định (có `/dev/co-so-n`, đàn 50 xe) thoát 0, không lỗi console.
