---
title: 'Story 14.9: Mô hình ký túc xá Green Living Hub, rạch, cầu và đường nội bộ'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'dd2a305434dd4b23bc174e71ee0daec84de4c32e'
baseline_tree: 'a7f62e6c57847f735538b3b0d31251658ac63f04'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-14-context.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo5/ktx-chi-tiet.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** KTX, rạch, cầu và đường qua cầu mới chỉ có ở bản thử cổng b (`thu/ktx.glb`, `thu/lienket.glb`), đặt ở khung mặt bằng cũ lệch 63 m. Cảnh Cơ sở N thật chưa có chúng: xe Bãi ký túc xá đứng giữa ruộng, mặt đất campus-n phủ lòng rạch.

**Approach:** Đưa hai script bản thử vào build thật, đặt ở khung mới (gốc KTX cộng `LECH_3_7`). Bãi ký túc xá và hai Dock dựng theo `catalog-n.json`. Cắt mặt đất campus-n phía nam như bản thử. Hiện cả hai trong `CampusScene`, chụp cùng góc ảnh thật, `verify` kiểm vị trí và ngân sách.

## Boundaries & Constraints

**Always:**
- Hình khối, vật liệu, chi tiết giữ như bản thử đã duyệt và bản liệt kê (bảng tên bản B, bỏ vật tạm, mặt đông nam giản lược).
- Bãi và Dock lệch dưới 1 m so với `geoToScene` của `catalog-n.json`.
- Một GLB dùng chung cho trang mở đầu và giám sát 3D.
- Bản thử `/dev/thu-*` giữ nguyên từng điểm ảnh: `thu/ktx.glb`, `thu/lienket.glb` đóng băng.
- Mọi tệp ghi LF.

**Never:**
- Không sửa `Daylight.tsx`, `MapView.tsx`; trang `/` cũ vẫn chạy.
- Không dựng mô hình ngoài script, không tải mô hình.
- Không làm phần của story sau:
  - xe đạp điện (14.10);
  - lá rơi, nước gợn, nướng sáng (14.11);
  - nước phản chiếu, bụi hoa giấy campus-n, vật liệu N1 (14.14);
  - nắng 7:52 của chương 0 (14.13).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Build | `npm run build:models` | Có `ktx.glb`, `lienket.glb`, report có hai dòng | Thiếu bãi KTX trong catalog: build ném lỗi, thoát 1 |
| Verify | GLB vừa sinh | Tâm bãi, 2 Dock < 1 m; hàng ô bắt đầu ngoài tường chắn thềm (v ≥ 27,1) | Vượt ngưỡng hay ngân sách: thoát 1 |
| Build bản thử | `node src/build-thu.ts ktx` | Từ chối, báo dựng ở mô hình thật | Thoát 1 |
| Cảnh | `/dev/co-so-n?goc=ky-tuc-xa-anh` | KTX có nắng, bóng, AO; không lỗi trang | Tải GLB lỗi: trạng thái lỗi như campus-n |

</frozen-after-approval>

## Code Map

- `tools/models/src/ktx/ktx.ts` -- `ktxModel()`, `KTX_ORIGIN` (khung cũ 5,33; 328,8), `KTX_PLACE`, bãi ở `courtyard()` (BAY0 27,9, một Dock, biển P u 56,4 v 40,8), `farContext()`.
- `tools/models/src/ktx/lienket.ts` -- `lienketModel()`. Tọa độ cảnh khung cũ viết cứng (CANAL, cầu BX −44, đường, nhà mái xanh). `leaves()` có 26 lá lơ lửng.
- `tools/models/src/ktx/{flora,tex}.ts`, `src/lib/textures.ts` -- dùng chung, còn lỗi biome.
- `tools/models/src/build-thu.ts` -- `FROZEN`: thêm `ktx`, `lienket`.
- `tools/models/src/build.ts` -- danh sách `MODELS`.
- `tools/models/src/verify.ts` -- `BUDGET`, `KB_BUDGET`, nhánh `OFF_PLAN_BAYS` (dòng 164–172). Kiểm Dock theo mẫu dòng 194–203.
- `tools/models/src/campus/model.ts`:
  - `ground()` dòng 1848: `ground_base` trải tới z 289, phủ rạch;
  - cây `tree_*` phía nam;
  - Dock trong `stations()` dòng 2505: hình mẫu Dock dùng lại.
- `web/src/routes/dev/thu/ThuChuong.tsx:75-99` -- `cutCampusSouth`: cắt mặt đất z > 146 khung cũ (101 khung mới), bỏ cây z > 142 (97 mới). `LowFields`: hạ `FarFields` xuống −2,6.
- `web/src/routes/dev/thu/presets.ts:172` -- góc ảnh Tuổi Trẻ: máy `ktx(8.8, 1.5, 77.6)`, nhìn `ktx(33.4, 14.9, 36.1)`, fov 43,2, nắng 292°/34°.
- `web/src/three/scene/CampusScene.tsx` -- `CAMPUS_VIEWS`, `Campus`, `<Daylight />` (đã có prop azimuth, elevation, focus, extent).
- `web/src/routes/dev/CampusDemo.tsx`, `web/src/copy/dev.ts` -- nút góc nhìn, nhãn.
- `web/src/three/scene/Fleet.tsx` -- `PAD_TOP` 0,15 cho mọi bãi; mặt bãi KTX ở 0,06.

## Tasks & Acceptance

**Execution:**
- [x] `tools/models/src/ktx/place.ts` (mới, không import) -- `KTX_ORIGIN_CU`, `KTX_ORIGIN` (= cũ + (44, −45)), `KTX_YAW`, `ktxToScene`, `sceneToKtx`, `KTX_BAY_TOP`. Web và script dùng chung.
- [x] `tools/models/src/ktx/ktx.ts` -- đặt theo `place.ts`. Vạch bãi 16 ô, hai Dock (mẫu Dock campus), biển P: tính từ tâm, Dock, `row_len` của `catalog-n.json`. Nút `station_bai_ky_tuc_xa` (extras như campus) có con `bai_ky_tuc_xa_dock_1..2` và mốc rỗng `bai_ky_tuc_xa_bien`. Sửa lint.
- [x] `tools/models/src/ktx/lienket.ts` -- nút gốc dời `LECH_3_7`. Bỏ lá lơ lửng, giữ lá trên mặt nước. Sửa lint.
- [x] `tools/models/src/campus/model.ts` -- cắt tam giác mặt đất `ground_*` ở z ≤ 101 (cắt tam giác, nội suy thuộc tính). Bỏ cây có z > 97.
- [x] `tools/models/src/build.ts`, `build-thu.ts` -- thêm hai mô hình; đóng băng bản thử.
- [x] `tools/models/src/verify.ts` -- ngân sách tam giác và KB cho hai mô hình. Bãi ngoài mặt bằng phải có trong `ktx.glb`: tâm và Dock < 1 m, đúng số Dock, vạch đầu ở v ≥ 27,1. Gốc KTX = cũ + `LECH_3_7`. campus-n không còn mặt đất ở z > 101,5.
- [x] `web/src/three/scene/CampusScene.tsx` -- `KtxSite` tải hai GLB, bóng như campus. `FarFields` chừa ô mặt đất của đoạn nối (xem Implementation Notes). Mỗi góc nhìn có `sun`, `shadow` truyền vào `Daylight`. Góc mới: `ky-tuc-xa-anh` (Tuổi Trẻ), `ky-tuc-xa-hoang-hon`, `qua-cau`.
- [x] `web/src/three/scene/Fleet.tsx` -- mặt bãi theo từng bãi (`KTX_BAY_TOP` cho bãi ngoài mặt bằng).
- [x] `web/src/routes/dev/CampusDemo.tsx`, `web/src/copy/dev.ts` -- nhãn ba góc mới (trang dev).
- [x] `_bmad-output/implementation-artifacts/deferred-work.md` -- ghi phần chuyển sang 14.11/14.13/14.14.

**Acceptance Criteria:**
- Given build và verify xong, when mở `/dev/co-so-n` ở ba góc mới và toàn cảnh, then KTX, gò, bảng tên, rạch, cầu, đường lên N1 hiện có nắng, bóng, AO; không mặt đất campus-n phủ rạch; xe KTX đứng trên mặt bãi (`?dan-xe=50`).
- Given ảnh chụp 1440×900 và 390×844, when đặt cạnh ảnh Tuổi Trẻ, ảnh hoàng hôn và khung `cong-b/chot/c0*`, `c3*`, then giám đốc thẩm mỹ (opus) duyệt; sửa xong mới đóng.
- Given trang `/` cũ và `/dev/thu-chuong`, when chụp lại, then không lỗi trang; bản thử trùng ảnh trước.

## Implementation Notes

- Nền ruộng: không hạ `FarFields` xuống −2,6 m như bản thử, vì toàn cảnh sẽ lộ vách 2,6 m dọc mép cắt z 101. `FarFields` nhận `hole` (ô chữ nhật). `KtxSite` đo ô `link_ground` của `lienket.glb` lúc chạy, thu vào 1 m. Không truyền `hole` thì vẫn là đĩa tròn như cũ.
- `OrbitControls` của `CampusScene` chặn góc cực ở π/2 nên kéo máy lên khỏi góc nhìn ngửa (góc ảnh Tuổi Trẻ). Giới hạn giờ lấy theo góc của từng điểm đặt.
- Góc bảng tên dùng nắng chiều mặc định. Nắng 8° làm `Daylight` (dùng chung) ra mảng đen kể cả khi tắt hậu kỳ, nên ghi vào deferred cho 14.11.
- `toGlb` bọc mọi gốc trong một nút mang tên mô hình. Vì vậy gốc bên trong đặt tên `ktx_site`, `link_site`.
- Sân bóng ở bối cảnh xa dùng `k-grass` trắng, vốn chỉ đúng với lưới có màu đỉnh, nên hiện thành khối trắng (lỗi có từ bản thử). Đã đổi sang vật liệu `k-pitch`.
- Mẫu Dock tách sang `campus/props.ts` (`dockParts`); campus-n giữ nguyên tên vật liệu.
- `saban.ts` lấy gốc KTX từ `place.ts` ở khung mới, cùng `planToScene`.
- Cây campus-n phía nam bị bỏ sau khi đã rút đủ số ngẫu nhiên, nên cây ở chỗ khác giữ nguyên.
- Script `ktx/` chuyển hết sang LF. GLB trùng mã băm trước và sau khi dọn lint.
- `CampusDemo` nhận thêm `?toan-man=1` và `?fov=`; `?cam=` giữ nắng và vùng bóng của `?goc=`.
- Đo:
  - `ktx.glb`: 115.344 tam giác, 1.581 KB;
  - `lienket.glb`: 110.916 tam giác, 1.263 KB;
  - `campus-n.glb`: 2.075 KB (trước 2.091), GPU vẽ 896.618 tam giác (trước 948.359).
- Chụp lại:
  - 7 khung bản thử, `/app`, bản đồ quản trị trùng 0,00%;
  - trang `/` cũ lệch 0,09–0,45%, chỉ do xe quay trên bệ và số xe sống từ API.

- Kiểm ma trận I/O (mỗi dòng đã chạy thật):
  - Build: `npm run build:models` đạt. Bỏ bãi khỏi catalog thì `ktxModel` ném `catalog-n.json thiếu "Bãi ký túc xá"`, thoát 1.
  - Verify: đạt hết. Dời tâm bãi 2 m trong catalog thì báo TRƯỢT lệch 2,188 m và v 26,56 < 27,1, thoát 1.
  - Build bản thử: `node src/build-thu.ts ktx` từ chối, thoát 1.
  - Cảnh: 7 góc không lỗi trang. Chặn `ktx.glb` hay `lienket.glb` thì trang hiện "Không tải được mô hình", 0 lỗi trang.

## Spec Change Log

## Review Triage Log

Nguồn: B = Blind Hunter, E = Edge Case Hunter, V = Verification Gap, A = giám đốc thẩm mỹ lượt một, A2 = lượt hai. Các phát hiện trùng nhau ghi chung một dòng.

| # | Phát hiện | Nguồn | Phán định | Bằng chứng | Hướng xử lý |
|---|---|---|---|---|---|
| 1 | Khối 17 của mặt bằng campus-n (mái xanh, cao 5 m) đứng giữa lòng rạch, sát nhà mái tôn xanh của lienket | B, E, A-N1 | high | Đo cách tim rạch 2,0 m. Ảnh chụp từ trên thấy khối trắng lấn mặt nước. A gọi là "nhà OSM", nhưng nhà OSM duy nhất ở phía nam cách rạch 134 m | patch: campus-n bỏ khối có chân đế cách tim rạch < 11 m (`canal.ts` dùng chung); verify kiểm 0 đỉnh nhà trong vùng rạch |
| 2 | Góc bắc của `ktx_ground` (chữ nhật xoay) phủ nửa nam lòng rạch, phía đông cầu | E, A-C2 | high | Ảnh trên xuống: mũi mặt đất KTX đè lên mặt nước. Bản thử cũng có | patch: `courtyard()` bỏ ô cách tim < 11 m hoặc bên kia rạch; verify kiểm 0 đỉnh |
| 3 | Lối lát và đường bao KTX úp mặt xuống, vô hình khi nhìn từ trên, chỉ còn bóng; đường từ cầu cụt giữa cỏ | A-C1 | high | `quad()` lấy pháp tuyến (b−a)×(c−a), ra −y; vật liệu một mặt. Bản thử cũng có | patch: đảo thứ tự đỉnh trong `path()`, đoạn 1 m |
| 4 | Vạn tuế (55; 39) nằm trên mặt lát bãi; cây non (50,5; 42,5) mọc xuyên bậc ngồi | A-C3 | high | Toạ độ nằm trong mặt lát u 53,6–57,3, v 27,1–40,8 và bậc u 49,5–61, v 41–44,8 | patch: dời tới (51; 47) và (47; 46) |
| 5 | Góc Tuổi Trẻ ngả kem, chữ UEH ngả rêu, trần ban công ám ô liu so với bản thử | A-C4 | high | Bản thử đổi nắng #fff1e0/5,2 và ánh dội #b3afa5 bằng `SunTint` lúc chạy. Bản thật chỉ chép phương vị, độ cao | patch: `tint` cho từng góc + `SunTint` trong CampusScene, không sửa Daylight |
| 6 | Góc nhìn ngửa (máy thấp hơn điểm nhìn) lùi xa thì máy xuống dưới đất | B, E | medium | maxPolar 106° ở `ky-tuc-xa-anh`; maxDistance 900 | patch: maxDistance theo `(ty − 0,5)/−cos(maxPolar)` cho góc ngửa |
| 7 | Verify chỉ đòi v0 ≥ 27,1 trong khi mặt lát bắt đầu ở v0 − 0,75; 27,1 chép tay | B | medium | `box(..., -(BAY0 - 0.75), ...)` | patch: `TERRACE_WALL_V`, `BAY_LEAD` ở place.ts; ktx.ts ném lỗi nếu lệch tường; verify kiểm mép mặt lát (27,14) |
| 8 | Trục hàng của dữ liệu nạp không được so với trục nhà (vạch ô theo trục nhà, xe và Dock theo row_axis) | B, E, V | medium | Hai hằng 37,4° độc lập ở seed và place.ts | patch: `ktxBay` ném lỗi, verify kiểm song song |
| 9 | Đổ bóng: `castShadows(b, /^$/)` cho cả mặt đất, mặt nước lienket đổ bóng; mặt lát KTX, lưới sân bóng đổ bóng đặc | B, E, V, A-nhỏ | medium | Spec ghi "bóng như campus" (mặt đất chỉ nhận) | patch: `/^link_(ground|water)$/`, `/^ktx_(ground|k-lane|k-pitch|k-net)/` |
| 10 | `?cam=` không kèm `?goc=` nhận fov 32 của toàn cảnh thay vì 35 như cũ; `?fov=` không có `?cam=` bị bỏ; fov không chặn; `toan-man=1` mất chữ báo lỗi | B, E | medium | `...CAMPUS_VIEWS[name]` chép cả fov | patch: máy tùy ý chỉ kế thừa nắng, bóng, tông; fov ∈ (0, 180) cho cả hai; chữ báo lỗi ở chế độ toàn màn |
| 11 | Dạng phẳng vẫn hiện KTX, cầu 3D cạnh mặt bằng phẳng | E | medium | `<KtxSite>` không nhận `flat` | patch: ẩn nhóm KTX và không khoét nền khi phẳng |
| 12 | `ktx.glb`, `lienket.glb` thiếu ghi nguồn trong extras như campus-n, relief-abn | B | medium | Đo trên ảnh Tuổi Trẻ, UEH, Esri | patch: `extras.attribution` |
| 13 | Đầu cầu phía KTX: đường 7 m bẻ góc ngay đầu cầu 6,2 m, vạch mép gãy, mố đè nhựa | A-N3 | medium | `[-42, 228] → [BX, BZ1 + 1]` | patch: đoạn thẳng 5 m vào cầu, `road()` thu bề rộng về 6,2 m ở 5 m cuối (cả đầu N1) |
| 14 | Bụi quanh bệ bảng tên là thẻ hoa giấy rời, lá đen, như giấy vụn; ảnh thật là dải dương xỉ dày, đèn rọi | A-N4 | medium | Ảnh cắt `bangten.png` | patch: `fernClump` 24 cụm trước, sau bệ, 7 đèn rọi |
| 15 | Hai đầu rạch cụt vuông giữa ruộng, mép ô đất nối, ô đất KTX thẳng và khác màu ruộng | A-N2 | medium | Có từ bản thử (cùng script) | defer → 14.12: máy chương 5 chốt rồi mới biết khung nào lộ |
| 16 | Chân trời trống bên phải góc bảng tên | A-N5 | medium | Có từ bản thử | defer → 14.12/14.14 |
| 17 | Cây campus-n bị cắt ở mép nam không có kiểm | V | low | Bounds không thấy bản sao | patch: verify đọc TRANSLATION của `tree_*` (2.811 cây, xa nhất z 96,8) |
| 18 | Kiểm mép nam chỉ chặn trên; `Math.max()` rỗng ra −∞ nên đạt suông | B, E, V | low | `verify.ts` | patch: kiểm có nút, `ground_base` kéo tới 101 |
| 19 | Cao độ xe theo bãi (`top`) không có test | B, V | low | landing.test không đọc y | patch: test mới, đã thử đảo điều kiện thì test trượt |
| 20 | Vòng Dock của verify bỏ qua lặng lẽ khi thiếu `_dock_<i>` | E | low | Cả hai vòng (trên và ngoài mặt bằng) | patch: `check(false, …)` |
| 21 | `capacity` 0 làm ô dài vô hạn | E | low | `ktxBay` không chặn | patch: chặn cùng row_axis, row_len |
| 22 | `lienket.glb` thiếu `link_ground` thì không khoét nền, không ai biết | E | low | `if (ground)` im lặng | patch: verify kiểm có `link_ground` |
| 23 | `maxTriangles` 900.000 chép từ bản thử | B | low | Verify chặn 130k/125k | patch: 130.000 / 125.000 |
| 24 | `clipZ`: pháp tuyến nội suy không chuẩn hóa; đỉnh đúng mặt cắt sinh tam giác suy biến | B | low | Mặt đất phẳng nên chưa lộ | patch: chuẩn hóa, chỉ thêm giao điểm khi cắt hẳn. Phần "mất chỉ mục" là false: toGlb hàn lại |
| 25 | saban.ts trộn khung: KTX_QUAD khung mới, LINK_BOX khung cũ | B, E | low | Bản thử đóng băng, chưa dựng lại | patch: dời LINK_BOX theo LECH_3_7 |
| 26 | Chú thích cũ: presets.ts, ThuKtx.tsx trỏ KTX_ORIGIN ở ktx.ts; build-thu nêu ví dụ `ktx` (giờ bị chặn); đầu ktx.ts ghi "bản thử"; CampusScene ghi "nền giám sát 3D" | B, E, V | low | Dễ làm người sau chép nhầm khung mới vào bản thử | patch: sửa chú thích (bản thử giữ số khung cũ) |
| 27 | Chú thích lỗ FarFields nói sai chiều vòng | B | low | Cùng chiều ngoài; ShapeGeometry tự đảo | patch: sửa chú thích |
| 28 | Nắp sau chữ UEH (mái, bảng tên) hiện "H3U" màu teal | A-nhỏ | low | Nắp ExtrudeGeometry gồm cả trước và sau | patch: `splitFacing`, nắp sau theo vật liệu cạnh |
| 29 | Mép cắt z 101 cắt qua sân lát hồng N1, lộ tam giác cỏ đậm ở góc thấp | A-nhỏ | low | Cùng mép cắt của bản thử | defer → 14.14 (vật liệu, chi tiết quanh N1) |
| 30 | Không có test cho vị trí, chiều lỗ khoét FarFields | V | low | Chỉ trang dev dùng, soát bằng ảnh | defer: khi trang mở đầu hay giám sát 3D truyền `hole` thì xuất `fieldGeometry` và thêm vitest |
| 31 | Tổng GPU vẽ của CampusScene (campus-n + ktx + lienket ≈ 1,28 triệu) vượt trần 1 triệu, chỉ campus-n có ngân sách | B | low | CampusScene chỉ dùng ở `/dev/co-so-n`; trang mở đầu tải theo chương ở 14.11 | defer → 14.11 (ngân sách GPU theo chương); FPS đo ở mục Kiểm |
| 32 | Fleet bỏ ô sát Dock của bãi KTX (0,99 m < 1,1 m) nên chỉ còn 15/16 ô | B | low | Quota KTX từ API là 7 | reject: hiếm gặp (quota ≤ 7), sửa cần thêm nhánh theo bãi |
| 33 | Fleet, verify coi mọi bãi ngoài mặt bằng là bãi KTX | B, E | low | Bãi ngoài mặt bằng thứ hai sẽ làm verify trượt (không có trong ktx.glb) | reject: lỗi đã kêu to; `KTX_BAY_NAME` chuyển sang place.ts |
| 34 | Thiếu test `clipZ`, `ktxToScene`/`sceneToKtx` | B | low | Verify đã phủ gián tiếp (mép nam hai chiều, bãi lệch 0,000 m) | reject |
| 35 | Ô khoét rỗng hay ngược khi Box3 rỗng | E | false | Verify bảo đảm có `link_ground` khác rỗng | reject |
| 36 | Hình cắt rỗng gửi vào toGlb | E | false | Không phần mặt đất nào nằm trọn phía nam; nếu có thì build dừng ầm | reject |
| 37 | Tải `ktx.glb` lỗi chặn `onReady`, cả trang báo lỗi | E | false | Đúng ma trận I/O: "trạng thái lỗi như campus-n" | reject |
| 38 | Toàn cảnh: vùng bóng mặc định không phủ nửa nam KTX | E | low | KTX chỉ lộ ở mép khung toàn cảnh; ba góc KTX có vùng bóng riêng | reject |
| 39 | Trạm KTX thiếu `extras.width` | E | false | Không nơi nào đọc `extras.width` (grep) | reject |
| 40 | Tệp chưa theo dõi (`ktx/`, `build-thu.ts`, GLB mới) bị tệp đã theo dõi import | V | false | Không phải lỗi mã; chưa commit theo lệnh người làm đồ án | reject: ghi vào ghi chú commit |
| 41 | Bồn nước TÂN Á không thấy ở góc Tuổi Trẻ | A-nhỏ | medium | Phán định false ban đầu sai: lượt hai chỉ ra bồn sai bên và quá thấp | patch ở dòng 52 |
| 42 | `Daylight.tsx` có diff so với HEAD | A | false | Diff là FOCUS của story 3.7, trùng mốc trước 14.9 | reject |
| 43 | Cột đèn đứng giữa lòng đường trước đầu cầu phía KTX (cách tim 0,8 m) | A2-1 | high | Có từ bản thử, lượt một bỏ sót | patch: dời (−36; 226,5) hệ cũ, tay đèn chĩa ra đường; build ném lỗi nếu cột cách tim < 4,5 m |
| 44 | Gò phủ 3–4 m cuối đường nhựa từ cầu, dải cỏ giữa đường nhựa và đường bao, gò phủ nửa đường bao | A2-2 | high | `groundHeight` ≈ 0,69 ở đầu đường | patch: gò hạ về 0 trong ±4 m quanh tim đường bao, vuốt tới 10 m. Đề xuất kéo đầu đường thêm 1,7 m là false: đầu đường đã nằm trong lòng đường bao, kéo thêm thì thò ra cỏ |
| 45 | Nhấp nháy z chỗ các lối lát chồng nhau (cùng cao độ, UV khác hướng) | A2-3 | high | Lộ ra sau khi sửa C1 | patch: mỗi lối một độ nâng (0,03 / 0,04 / 0,05), dưới mặt bãi 0,06 |
| 46 | C4 còn lệch: kính, chữ UEH, trần ban công tối hơn ảnh | A2-4 | high | Hậu kỳ khác bản thử: Bloom 0,35, AO 5/3,6, viền 0,36 so với bản thử AO 1,6/2,4, viền 0,3, tắt Bloom ở preset "anh" | patch: `post` cho từng góc trong `CampusView`; ba góc KTX theo bản thử |
| 47 | Đèn rọi chìm, hàng dương xỉ trước bệ và mặt trước bệ chìm vào gò dốc | A2-5 | high | Cả cụm đặt ở một cao độ, gò dốc lên phía trước; đèn tâm ở y 0 | patch: nền san phẳng 5,6 × 2,6 m vuốt 1,5 m trong `groundHeight`; cây, đèn ở mặt đất |
| 48 | Lối chéo đông bắc chui dưới bãi, đâm lưng bậc ngồi, thò qua đường bao 10 m | A2-6 | medium | `path([U_NE − 4, V_BODY + 8,5], [70, 74])` | patch: từ đầu đông bậc ngồi (62,5; 43) tới tim đường bao (66,3; 64,3); không bắt đầu sau lưng bậc ngồi như đề xuất (đâm vào tường); dời cây non, cột đèn |
| 49 | 9 gốc cây đứng giữa lối lát chân thềm, không có ô đất | A2-7 | medium | Lộ ra sau khi sửa C1 | patch: ô đất có viền bê tông cho cây, vạn tuế, cọ đứng trên lối |
| 50 | Góc gãy đường bao có khấc chữ V, chồng hình | A2-8 | medium | Mỗi đoạn một hình chữ nhật | patch: `paverStrip` dải liền, mối nối vát, cao độ từng đỉnh mép |
| 51 | Dương xỉ là thẻ lá rộng, trông như rau | A2-9 | medium | Ảnh hh-01: lá lược dài 50–70 cm | patch: lá lược bằng hình (sống lá, lá chét răng cưa), bụi cao ở đầu trái |
| 52 | Bồn TÂN Á sai bên, quá thấp (lượt một ghi false ở dòng 41 là sai) | A2-10 | medium | Ảnh Tuổi Trẻ thấy bồn bên phải chữ H | patch: chuyển sang bên H, giá thép 2,4 m |
| 53 | Vạch mép đầu cầu gập chữ T ở góc trong, dừng cụt trước cầu (cả đầu N1) | A2-11 | low | Pháp tuyến theo dây cung mẫu; tấm dốc riêng đè cuối đường | patch: `road()` dùng mối nối vát; đường tự lên dốc 3 m tới mép cầu; đầu N1 thêm đoạn thẳng 6 m |
| 54 | Lối chéo tây nam cụt giữa cỏ | A2-12 | low | Dừng cách đường bao 12–15 m | patch: nối tới tim đường bao mép tây bắc |
| 55 | Hai cột đèn đứng trên mép lối, trong đường bao | A2-13 | low | (62; 50), (40; 81) | patch: dời; build ném lỗi nếu chân cột trên lối |
| 56 | Bệ bảng tên mỏng (lộ 0,25 m, ảnh 0,45 m) | A2-14 | low | Sau khi san nền | patch: nâng cụm 0,22 m, thân bệ kéo xuống đất |

## Design Notes

Bãi KTX trong mô hình suy ra từ catalog, không suy ngược. Seed (3.7) lấy theo bản thử: tâm (73,1; 222,7) là ktx(56,05; 34,14), BAY0 = 34,14 − 6,24 = 27,90. Hai Dock ở u 56,85 và 55,35, v 27,4. Bản thử có một Dock; bản thật dựng đủ hai theo seed.

## Verification

**Commands:**
- `cd tools/models && npm run build:models && npm run test && npm run lint` -- expected: "Mọi mục đạt", lint sạch.
- `cd web && npx tsc -b && npx vitest run && npx biome check src` -- expected: sạch, test đạt.

**Manual checks:**
- Chụp `/dev/co-so-n` các góc mới ở hai khổ.
- Chụp `/?u=0`, `/?u=0.72`, `/app`, 7 khung `/dev/thu-chuong`: so điểm ảnh với ảnh trước.

### Lượt soát ba (14/12/2026) và đóng story

Giám đốc thẩm mỹ lượt ba: **ĐẠT**, 13/13 mục sửa của lượt hai đạt, không còn lỗi chặn (ảnh `scratchpad/tm149g/`). Theo chỉ đạo mới của người làm đồ án (14/12: mỗi story một lượt review, hạn nộp 23/12), sửa ngay các mục vài dòng rồi đóng, không soát thêm vòng:
- N1: lối chéo tây nam bắt đầu ở (22,5; V_BODY + 7,2), cách góc khối tây nam 0,57 m; đèn (12; 47) dời sang (9; 47); build kiểm mép mọi lối không chui vào `FOOT` (lối dọc chân thềm đánh dấu `under`, khuất dưới nhà có chủ ý).
- N2: cột đèn (U_NE − 2,2; V_TIP + 3,4); build kiểm cột đèn không cắm vào bậc ngồi (lề 0,25 m).
- D1: lối nối (56,5 → 63,5; 39,3) từ đầu lối chéo đông bắc về mặt lát trước bãi.
- D3: `SIGN.blend` 1,5 → 3. D5: đèn nấm bỏ qua chỗ có lối lát.
- C4: nắp inox bán kính 0,6 giữa vành xanh, xanh bồn #1f4f8f.
- D7: `KTX_POST.bloom` = 0 (khung đen do điểm ảnh NaN khi Bloom bật ở một số hướng nhìn; trang mở đầu không dùng Bloom).
Đo sau sửa: ktx.glb 121.650 tam giác (vẽ 130.742), 1.693,6 KB ≤ 1.700 KB; `verify` mọi mục đạt; web tsc sạch, 119 test đạt.
Hoãn (deferred-work): C3 đèn rọi và dương xỉ quanh bảng tên còn thô ở góc hoàng hôn; D2 góc vát đường nhựa đầu cầu phía KTX; D6 vạn tuế ống tròn.

