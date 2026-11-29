---
title: 'Đợt E (Story 14.2 + 14.3 + 14.4): Điện thoại và nền studio, mặt nổi A–B–N, máy quay theo cuộn và khung bảy nhịp'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_commit: '4afba4f14f6fe6637b65fde2e2a3d384f339478d'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-14-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Trang `/` vẫn là trang tạm (chữ nhịp 0 trên nền phẳng). Buổi trình thứ Tư 2/12 cần cú máy liền bảy nhịp, đi qua mô hình thật của đợt D. Muốn vậy phải có đủ ba thứ: điện thoại và nền studio; mặt nổi ba Cơ sở với dải tuyến và chấm loại xe; khung máy quay chạy theo cuộn, có lớp chữ đè.

**Approach:**
- `tools/models` sinh thêm ba mô hình: điện thoại cỡ thật, nền studio cong và mặt nổi A–B–N. Mặt nổi đọc ngay từ `ueh.pmtiles` nên chung hình học với bản đồ 2D.
- Lúc build có thêm bước tìm đường N → B và B → A trên lưới đường của PMTiles.
- Trang `/` thành cảnh R3F toàn màn hình nằm trên rãnh cuộn 1500vh. Máy quay đọc tiến độ cuộn thật và đi theo đường máy của bản thử v4 đã duyệt, đổi sang tọa độ thật. Lớp HTML đè có thanh trên, bộ đếm nhịp và chữ đã duyệt của từng nhịp.
- Các mục thẩm mỹ đợt D còn nợ nằm dọc đường máy được sửa luôn trong đợt này.

## Boundaries & Constraints

**Always:**
- Mô hình sinh bằng script Node trong `tools/models`, xuất GLB nén meshopt, có báo cáo tam giác và KB, vượt ngân sách thì thoát mã 1. Đơn vị mét, Y lên, tọa độ cảnh theo `geoToScene`; điểm mặt bằng N qua `planToScene`.
- Ngân sách:
  - Điện thoại ≤ 20k tam giác, ≤ 250 KB.
  - Studio ≤ 3k tam giác.
  - Mặt nổi ≤ 300k tam giác lưu, ≤ 800 KB.
  - Tổng GLB trang `/` tải (scooter-n05, ba bản rút gọn, campus-n, phone, studio, relief-abn) ≤ 4 MiB; verify kiểm.
- Điện thoại 74,5 × 155,5 × 8,2 mm, bo thân 12,2 mm, bo màn 9,7 mm (tỉ lệ 54/43 của DESIGN `phone-device`), viền 2,7 mm. Màn hình là nút `phone_screen` có UV 0–1 để thay CanvasTexture lúc chạy. Texture màn vẽ ở hệ số 3 (≥ 2×), anisotropy 16.
- Bốn màn: bản đồ của Khách (nhịp 0), quét QR (2a), chuyến (3), khung chụp (4). Chữ trên màn theo EXPERIENCE và epic-14-context.
- Trang không chiếm quyền cuộn: cuộn trình duyệt thật, `scrollRestoration = manual`. Hình dùng tiến độ làm mượt `1 − e^(−5,5·dt)`, trần 0,75/s, trong nhịp 3 trần `0,235/8`. Điều hướng và trợ năng dùng tiến độ cuộn chính xác.
- Thước đứng yên đúng bảng của v4 (epic-14-context).
- Chữ trên trang qua `lint-copy`. Lấy đúng chữ đã duyệt ở cổng 1. `lang="vi"`, thứ tự Tab theo thứ tự đọc. DPR tối đa 1,5. Nạp xong phông rồi mới vẽ texture chữ.
- Mọi phần có giao diện chỉ đóng khi giám đốc thẩm mỹ review theo cụm trên bản chạy thật ở 1440 × 900 và 390 × 844.

**Never:**
- Không làm hoạt cảnh riêng của từng nhịp (đợt F, G):
  - điện thoại bay vào, QR quét khớp;
  - khóa bánh, dải đèn;
  - số đếm cước, thẻ nổi có đường dẫn;
  - ô đỗ sáng, xe đạp điện rời bãi;
  - lớp MapLibre ở nhịp 6, bảng "Bãi nào còn xe", bảng giá, phần cuộn thường.
- Không dùng WebGPU (14.1 dời), Theatre.js hay R3F 10. Không chiếm sự kiện wheel hay touch. Không dùng `Text` của drei.
- Không tải tài nguyên từ ngoài lúc chạy, không chép tọa độ tay khi dữ liệu nạp hoặc OSM đã có.
- Không giãn tọa độ campus; chỉ được phóng to vật.

**Quyết định (tự chọn theo quyền chạy tự động):**
- Cả trang `/` dùng một tone mapping ACES ở cuối chuỗi hậu kỳ. Ánh sáng studio chỉnh lại cho hợp ACES.
- Nhịp 0 theo v4: dùng chính GLB điện thoại, phóng đều để màn hình phủ đúng vùng mặt bằng Cơ sở N, xoay theo `PLAN_YAW`, nằm trên nền studio. Nền studio dâng thành mặt đất theo cơ chế `floorY` của v4. Nhịp 2–4 dùng điện thoại tỉ lệ 1.
- Khóa máy của v4 đổi sang tọa độ thật. Khóa tầm campus đi qua `planToScene`, khoảng lùi nhân `PX`. Khóa tầm người giữ nguyên mét. Hướng nhìn cộng 141,5°. Khóa tầm thành phố (5a → 5b, 5b, 6) dựng lại từ tọa độ thật của A, B, N. Nhịp 6 nhìn thẳng xuống, bắc lên trên.
- Mặt nổi gồm:
  - đường lớn và đường nhỏ ở zoom 14;
  - mặt nước, mảng xanh;
  - nhà ở zoom 14, cộng nhà zoom 15 trong bán kính 600 m quanh A và B.
- Mặt nổi có hai mức chi tiết: gần đủ lớp, xa chỉ đường lớn và nước. Đổi mức theo độ cao máy, cộng sương theo khoảng lùi và khung hình như v4. Trên trang `/`, `FarFields` mờ dần trong khoảng máy cao 120–400 m.
- Thanh trên làm theo EXPERIENCE:
  - nhịp 0 và 6 dùng viên thuốc;
  - các nhịp giữa dùng thanh gọn có bảy chấm và "Xem bản đồ xe".
- Liên kết trên thanh trên:
  - "Cách thuê" về nhịp 1;
  - "Bản đồ xe", "Bảng giá", "Trợ giúp" bay tới nhịp 6 (14.7, 14.8 sẽ trỏ đúng chỗ);
  - "Đăng ký", "Đăng nhập" mở `/app`.
- Nhãn "Còn … xe ở Cơ sở N" lấy từ `GET /api/v1/public/map`, ẩn khi chưa có số hoặc khi lỗi.
- Máy không có WebGL, hoặc tải GLB hỏng: hiện trang tĩnh hiện có (đổi tên thành `StaticLanding`).
- Nợ thẩm mỹ đợt D sửa trong đợt này: T5 (N1), T6 phần còn lại (bồn hoa, dải hoa, cây trên đảo hồ), T7 (gạch lát), T8 (mái pin, sân trong). 12 mục "nên sửa" do giám đốc thẩm mỹ chọn theo khung máy; mục ngoài khung giữ trong deferred-work.

**Quyết định của người làm đồ án (29/11/2026):** mặt nổi thành phố (nhịp 5b, 6) thêm chấm xám không tên cho các cơ sở UEH khác (C, D, E, H, V: hình thoi) và hai KTX (hình tròn), tọa độ lấy từ tài liệu nghiên cứu "ban-do-khoang-cach-ueh.html" (bản đồ khoảng cách chim bay). A, B, N giữ nổi khối và là ba tên cơ sở duy nhất trên cảnh.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Build | `npm run build:models` | thêm `phone.glb`, `studio.glb`, `relief-abn.glb`, `tools/models/data/routes-abn.json`; báo cáo đủ | vượt ngân sách, hoặc không tìm được đường N → B, B → A: thoát 1 |
| Cuộn xuôi, ngược | cuộn 0 → 100% rồi về 0 | máy đi một mạch, chậm và đứng ở đúng đoạn đứng yên, ngược về đúng khung nhịp 0; bộ đếm "01 / 07" … "07 / 07 · Bản đồ xe" | N/A |
| Cuộn mạnh qua nhịp 3 | cuộn hết trong 1 giây | chuyến trên tuyến kéo ít nhất khoảng 8 giây | N/A |
| Giảm chuyển động | `prefers-reduced-motion` | máy nhảy thẳng tới giữa đoạn đứng yên gần nhất (nhịp 3 ở 0,565), không trượt | N/A |
| Xem bản đồ xe | bấm ở nhịp 1–5 | thanh cuộn tới đáy ngay; máy bay liền một cú tới nhịp 6 trong khoảng 2,5–3,5 s, không cắt; giảm chuyển động thì nhảy thẳng | N/A |
| Khổ dọc | 390 × 844 | dùng khóa dọc (`pt` của v4), chữ ở mép trên, màn mờ từ mép trên | N/A |
| Không WebGL | tắt WebGL | trang tĩnh: tiêu đề, câu phụ, hai nút | N/A |
| API lỗi | `/public/map` 5xx | cảnh vẫn chạy, ẩn nhãn số xe | không báo lỗi lên màn |
| GLB hỏng | 404 một GLB | hiện trang tĩnh | `console.error` |

</frozen-after-approval>

## Code Map

- `tools/models/src/{build.ts,gltf.ts,verify.ts}`, `src/lib/{shapes.ts,textures.ts,materials.ts}`: đường ống đợt D. `ModelSpec`, `Part`, `SceneNode`, `roundedBox`, `tube`, `merge`, `decal`, texture tự sinh, `M` vật liệu dùng chung. Thêm mô hình mới vào `build.ts`; verify thêm mục cho ba GLB, ngân sách tổng và routes.
- `tools/models/src/campus/{plan.ts,model.ts,props.ts}`:
  - `plan.ts` không import gì; web nhập thẳng được. Có `planToScene`, `PX`, `PLAN_YAW`, `N05_POLY` (đã theo bãi N1 mới), `BAYS`, `ROADS`, `BLOCKS`, `PAL`.
  - Nợ T5–T8 sửa ở `model.ts`, `props.ts`.
- `web/public/tiles/ueh.pmtiles` (bbox 106,625–106,712 × 10,695–10,795, zoom 0–15; zoom 14: 1.912 đường lớn, 18.624 đường nhỏ, 330 mặt nước, 426 nhà; zoom 15: 41.885 nhà). Đọc bằng `pmtiles` 4.5.0, `@mapbox/vector-tile` 3.0.0, `pbf` 5.2.1 (`PbfReader`), gzip; thêm ba gói đó vào `tools/models/package.json`.
- `backend/app/seed/catalog_data.py` `CAMPUS_CENTERS`, `web/src/map/campuses.ts` `CAMPUS_POLYGONS`: tâm và ranh giới A, B, N.
- `web/src/three/{geo.ts,models.ts}`: `geoToScene` và `loadModel` (có bộ nhớ đệm, clone).
- `web/src/three/scene/{CampusScene.tsx,Daylight.tsx,FarFields.tsx,Fleet.tsx}`:
  - `Campus` tải campus-n và bật tắt `campus_block`, `campus_flat`.
  - `Daylight` có shadow camera cố định (focus, extent 260); cần thêm chế độ bám máy, snap texel.
  - Không sửa hành vi của `/dev/co-so-n`.
- `web/src/routes/landing/index.tsx` là trang tạm, đổi thành `StaticLanding.tsx`. `web/src/copy/areas.ts` `LANDING_TEXT` giữ nguyên. `web/src/api/{client.ts,queries.ts,schema.d.ts}`: thêm `usePublicMap` (`PublicMapOut`).
- Bản thử v4, thư mục `.working/landing/src/v4/` trong ux-designs:
  - `cam.ts`: khóa, MOVE_KEYS, POV, `tripS`, `headingAt`.
  - `applyCam.ts`: trường nhìn 35 mm, dịch ống kính, near/far.
  - `state.ts`: HOLDS, `segmentAt`, `nearestHold`, `holdCentre`.
  - `Scene.tsx:58-113`: cuộn, làm mượt, trần, sương.
  - `Overlay.tsx`: `holdOp`, vị trí chữ theo khung 1600 × 900.
  - `main.tsx:20-34`: màn mờ canvas 128 × 4.
  - `screens.ts`: màn điện thoại, vùng mặt bằng 320 m.
  - `anim.ts`: `floorY`, `phoneY`, `screenOp`.
  - `City.tsx`, `Vehicles.tsx`: dải tuyến `setDrawRange`, chấm SDF với cỡ `clamp(0,32·focalPx/depth, 11, 34)·dpr`, vùng scooter nét đứt.
  - Chỉ lấy công thức và số. Không chép City giả, A/B sai tỉ lệ, Debug, `window.__v4`.
- Hình đối chiếu trong `mockups/` của ux-designs:
  - `landing-desktop.html`: `.nav`, `.pill`, `.scroll .rail` (7 vạch 28 × 4), `.beatpill`, `.ovl`, `.phone`;
  - `storyboard.html`, `3d/scene-830.png`.

## Tasks & Acceptance

**Execution:**
- [x] `tools/models/package.json`: thêm `pmtiles`, `@mapbox/vector-tile`, `pbf`, ghim đúng bản đang cài.
- [x] `tools/models/src/phone/phone.ts`: tạo `phone.glb`.
  - Vỏ nhôm bo vát; kính trước phản chiếu (clearcoat).
  - Đảo camera ba ống kính; nút bên.
  - Nút `phone_body`, `phone_glass`, `phone_screen`. Gốc ở tâm, màn hướng +Z, cạnh dài theo +Y.
- [x] `tools/models/src/studio/studio.ts`: tạo `studio.glb`, nền cong một mảnh (sàn, góc cong, vách) màu xám ấm, đủ mịn để bóng mềm không gãy. Kích thước đơn vị, phóng theo từng nơi dùng.
- [x] `tools/models/src/relief/{tiles.ts,relief.ts,routes.ts}`:
  - Đọc và ghép tile.
  - Dựng `relief-abn.glb`:
    - nút `relief_near`, `relief_far`;
    - đường nổi nhẹ theo cấp, kênh hạ thấp;
    - ba Cơ sở nổi khối;
    - bỏ đường và nhà trùng chỗ `campus-n`.
  - Tìm đường ngắn nhất trên lưới đường lớn, snap đầu mút 3 m, ra `data/routes-abn.json`:
    - xe đạp điện: Bãi quảng trường, ra cổng, tới B;
    - xe đạp: B tới A.
- [x] `tools/models/src/verify.ts`: kiểm ba GLB, các nút có tên, ngân sách tổng 4 MiB. Với routes: mọi đỉnh cách đường dưới 10 m; N → B dài 8–14 km; B → A dài 3–7 km; hai đầu mút nằm trong 150 m quanh tâm Cơ sở.
- [x] `tools/models/src/campus/{model.ts,props.ts}` (nợ T5–T8, sửa theo khung máy):
  - N1: trụ trắng khoang giữa, mái đón công-xôn có nan, tường má granite đen, chậu lớn.
  - Bồn hoa hai bên thềm, dải hoa mép nam, cây thật trên đảo hồ.
  - Gạch be hồng hoa văn bát giác, viền đá xám.
  - Mái giảng đường phủ gần kín pin; sân trong có tường trắng, hành lang, cỏ, lối chữ thập, cây bàng.
- [x] `web/package.json`: khai báo `zustand` 5.1.0 (đang có qua R3F).
- [x] `web/src/three/landing/beats.ts`: HOLDS, tên nhịp, `segmentAt`, `nearestHold`, `holdCentre`, nhãn bộ đếm "NN / 07 · tên".
- [x] `web/src/three/landing/rig.ts`:
  - Khóa máy thật và bản dọc.
  - Lấy mẫu dày thành một cặp `CatmullRomCurve3` (vị trí, điểm nhìn), cộng spline một chiều cho tiêu cự, lăn và dịch ống kính.
  - Bảng tra u → tham số đường cong.
  - Nhịp 3 tính trực tiếp từ tư thế xe trên tuyến N-05 (`tripS`, `headingAt`).
  - `applyCam`: trường nhìn 35 mm, dịch ống kính, near/far theo độ cao.
- [x] `web/src/three/landing/{store.ts,useScrollProgress.ts}`:
  - Store Zustand cho trạng thái ít đổi (nhịp hiện tại, khổ dọc, giảm chuyển động, sẵn sàng).
  - Tiến độ mỗi khung ghi ra biến ngoài React.
  - Làm mượt, trần, giảm chuyển động.
  - `flyTo(1)`: cuộn tới đáy ngay, máy bay theo thời gian.
  - Chỉ ở bản dev: `?u=` để chụp ảnh.
- [x] `web/src/three/landing/{Phone.tsx,screens.ts,Studio.tsx}`:
  - Điện thoại khổng lồ ở nhịp 0 và điện thoại cỡ thật.
  - Bốn màn CanvasTexture: bản đồ Khách vẽ từ `plan.ts`, chấm xe pin > 20%, quầng bạc hà ở N-05.
  - Đèn studio: đèn chính có bóng mềm, 2–3 Lightformer, ánh môi trường tách khỏi phông.
  - Nền studio dâng thành mặt đất.
- [x] `web/src/three/landing/{Relief.tsx,RouteStrip.tsx,TypeDots.tsx,ZoneOutline.tsx}`:
  - Mặt nổi: đổi mức chi tiết theo độ cao, sương.
  - Dải tuyến vẽ dần theo tham số `progress`, có viền.
  - Chấm loại xe: tròn teal là scooter điện, tam giác mực là xe đạp điện, vuông xám là xe đạp. Chấm luôn quay về máy, cỡ theo công thức v4.
  - Viền đứt vùng scooter.
- [x] `web/src/three/landing/LandingScene.tsx`: Canvas (dpr ≤ 1,5); Daylight (bóng bám máy, snap texel); campus-n, scooter-n05, điện thoại, studio, mặt nổi, tuyến; hậu kỳ N8AO, SMAA, ACES. Làm nóng shader trước khi ẩn màn chờ: `compileAsync` cộng vẽ các mốc u.
- [x] `web/src/routes/landing/{index.tsx,Overlay.tsx,StaticLanding.tsx}`, `web/src/copy/landing.ts`:
  - Rãnh 1500vh và stage cố định.
  - Thanh trên hai dạng; bộ đếm nhịp và bảy vạch.
  - Tiêu đề và câu phụ đã duyệt của từng nhịp, đặt theo khung 1600 × 900 của v4.
  - Màn mờ canvas từ mép, quầng sáng chữ phụ.
  - Kiểm WebGL và lùi về trang tĩnh.
- [x] `web/src/three/landing/*.test.ts`:
  - rig liên tục ở mọi mép đoạn đứng yên; bản dọc khác bản ngang;
  - quy đổi khóa (hướng +141,5°, `planToScene`);
  - trần tiến độ, giảm chuyển động, `flyTo`;
  - nhãn bộ đếm;
  - routes JSON hợp lệ.
- [x] `web/scripts/shoot.mjs`: chụp `/?u=` ở đoạn đứng yên và mốc chuyển của bảy nhịp, ở 1440 × 900 và 390 × 844.

**Acceptance Criteria:**
- Given trang `/` ở 1440, when cuộn hết rồi cuộn ngược, then máy đi một mạch không cắt: studio và điện thoại, Cơ sở N ngang mắt, hộp pin, mặt đường, ghi đông, sau lưng xe ở Bãi tòa N1, toàn cảnh, tầm thành phố, nhìn thẳng xuống. Bộ đếm và thanh trên đổi đúng nhịp; chữ đã duyệt hiện ở vùng máy chừa sẵn, có màn mờ.
- Given cận cảnh điện thoại ở 24 mm, when chụp, then chữ trên màn đọc được, vỏ có cạnh vát phản chiếu, đảo camera rõ.
- Given máy lên tầm thành phố, when chụp, then thấy ba Cơ sở nổi khối, lưới đường, kênh, hai dải tuyến theo đường thật, chấm ba hình luôn quay về máy, không z-fighting, bóng không nhấp nháy.
- Given giám đốc thẩm mỹ review theo cụm (studio và điện thoại; Cơ sở N dọc đường máy; mặt nổi; khung chữ), when đối chiếu DESIGN, EXPERIENCE, `storyboard.html`, `landing-desktop.html`, v4, then sửa hết mục "phải sửa" mới đóng.

## Implementation Notes

- Mã viết trực tiếp trong phiên chính (theo yêu cầu thấy tiến độ của người làm đồ án). Nợ thẩm mỹ T5–T8 giao một agent Opus chạy nền, chỉ trong `tools/models/src/campus/*`, `lib/textures.ts`, `PANELS` của `plan.ts`.
- Báo cáo build khi đóng bước dựng: `phone.glb` 8.590 tam giác, 223 KB; `studio.glb` 2.560 tam giác, 23 KB; `relief-abn.glb` 54.822 tam giác, 330 KB; `campus-n.glb` 92.771 tam giác lưu, 950.191 tam giác GPU vẽ, 2.091 KB (trước 82.851, 928.009, 1.812 KB). Tổng GLB trang mở đầu 3.805 KB ≤ 4 MiB.
- Tuyến (Dijkstra trên đường mức 14 của PMTiles, nối mép tile bằng cách gắn đầu cụt vào đoạn gần nhất trong 12 m, chọn nút trong vùng liên thông lớn nhất): xe đạp điện N → B 8.233 m, xe đạp B → A 4.432 m; mọi đỉnh ngoài trường nằm trên đường (lệch 0 m), hai đầu cách tâm Cơ sở 37 m.
- Mặt nổi: mức gần chỉ phủ đĩa 2,5 km quanh N (máy chỉ xuống thấp ở N); nhà mức 14 của Protomaps là đa giác gộp nhiều nhà nên phải giới hạn vùng. Màu pha từ token như `mapFlavor` nhưng đậm hơn để còn đọc được qua ACES.
- Đường máy: khóa v4 đổi sang tọa độ thật (`campusDistance` co khoảng lùi tầm campus theo PX, tầm người giữ mét; hướng cộng 141,5°; 2b dựng bằng `aim` từ mắt máy sát bánh trước). Mỗi đoạn chuyển và chuyến nhịp 3 là một cặp `CatmullRomCurve3` lấy 64 và 160 mẫu; đoạn đứng yên giữ khung cố định (Catmull-Rom qua hai điểm trùng vẫn cong vọt, máy trôi). Xe N-05 xoay dần từ hướng đỗ sang hướng tuyến trong 2,5 m đầu để máy không giật hướng ở mép nhịp 3.
- Bỏ Bloom ở trang mở đầu: một điểm ảnh NaN hoặc vô cực ở vài góc máy (khổ dọc u 0,655) bị Bloom loang đen cả khung. Quét cú bay 0 → 1 sau khi bỏ: 34 khung ngang, 64 khung dọc, không khung đen. Cờ dev `?fx=noao,nofleet,nohero,nocampus,norelief,nofields,nostrip` giữ lại để dò lỗi hình.
- Nhịp 0 hiện sẵn bằng CSS trước khung 3D đầu tiên (test e2e bắt được: mạng chậm thì chữ bị ẩn tới khi cảnh chạy).
- Nhãn "Còn … xe ở Cơ sở N" và đàn xe trong cảnh lấy số Xe sẵn sàng ở các Bãi thuộc N từ `/public/map`; chấm trên màn điện thoại lấy đúng chỗ đỗ của đàn xe 3D (`fleetSlots`), nên chấm trên màn khớp xe trong cảnh. Đàn xe chừa trống 4 m quanh chỗ N-05 ở hai bãi.
- `/dev/dien-thoai`: điện thoại cỡ thật trong studio, đổi năm màn và bốn góc (có góc 24 mm và N-05 trong studio, dùng lại cho spike 14.1).
- FPS (Chromium có GPU, khổ 1440, máy dev RTX 3090 Ti, không khóa tần số): 233–669 tùy nhịp.
- Kiểm: `npm run test:models` mọi mục đạt (thêm điện thoại, studio, mặt nổi, ngân sách tổng, tuyến); web Vitest 94; Playwright 20 (thêm `e2e/landing.spec.ts`: không WebGL, GLB hỏng, API lỗi, nút "Xem bản đồ xe"; sửa `routes.spec.ts` nhận cả nút lẫn liên kết); lint không lỗi.
- Bố cục tệp thật (khác tên trong Tasks): mô hình studio ở `tools/models/src/phone/phone.ts` (`studioModel`), số đo điện thoại ở `phone/size.ts`; làm mượt tiến độ ở `web/src/three/landing/progress.ts` cộng Rig trong `LandingScene.tsx`; cú bay tới nhịp 6 là `toMap` trong `routes/landing/index.tsx`; số xe ở `routes/landing/count.ts`.
- Việc phát hiện thuộc đợt F, G, story 14.8 đã ghi vào `deferred-work.md` (bố cục nhịp 1, 4; tuyến ở 2b; tốc độ chuyến; khổ dọc nhịp 0; nhãn tầm thành phố).

## Spec Change Log

- 29/11, người làm đồ án hỏi "có lấy bản đồ dựa trên tài liệu nghiên cứu t gửi không" và gửi "ban-do-khoang-cach-ueh.html" (9 điểm UEH nội thành, khoảng cách chim bay, không có Cơ sở N). Đối chiếu: tâm A, B của dự án lệch tài liệu 25 m và 4,7 m. Người làm đồ án chọn thêm chấm xám không tên cho các điểm còn lại (ghi trong khối Quyết định). Dữ liệu ở `web/src/map/uehNetwork.ts`.

- 29/11, người làm đồ án xem bản chạy thật: chiếc N-05 "lủng", xe chưa đỗ vào ô chính xác, chấm tầm thành phố chưa rõ, màn điện thoại "hơi đơn giản", xe đạp và xe đạp điện "hơi low poly". Cả năm vá trong đợt E (xem Review Triage Log, dòng U); hoạt cảnh khung chụp và ô sáng ở nhịp 4 vẫn thuộc đợt F.
- 29/11: bỏ Bloom khỏi trang mở đầu (một điểm ảnh NaN hoặc vô cực ở vài góc máy bị Bloom loang đen cả khung).
- 29/11: thêm bản chi tiết vừa cho xe đạp điện, xe đạp (đàn xe trang mở đầu); nhà phố quanh A, B giữ nhà từ 400 m² để tổng GLB vẫn ≤ 4 MiB.
- 29/11 (commit 036f413): đàn xe Cơ sở N xếp vào ô đỗ thật của từng Bãi (mỗi ô một xe, quay ngang ô, không bao giờ ra ngoài Bãi), hết cảnh xe đứng trên bậc N1 hay trên cỏ. Nhịp 4 thêm điện thoại chụp ảnh trả xe: khung ngắm là máy quay thứ hai vẽ ra texture, nhãn "Đúng vị trí" khi ô sáng.
- 29/11, người làm đồ án thấy chấm và nhãn nhịp 5b "quá khó hiểu", hỏi cách thể hiện 3D hơn, chọn "Máy bay theo xe". Nhịp 5b bỏ hết chấm loại xe (TypeDots không còn trong cảnh): một chiếc xe đạp điện 3D thật (bản chi tiết vừa, phóng 45 lần) chạy trên tuyến thật N → B, máy bám chéo sau lưng xe (lệch 30°, chúc 26°, lùi 560 m; màn dọc lệch 22°, chúc 30°) để thấy hông xe; tới B máy nâng lên, xe đạp đi tiếp B → A. Ba Cơ sở là ba cột mốc teal cao 130 m có vòng sáng ở chân, nhãn tên ở đỉnh cột hiện lần lượt N, B, A; các cơ sở khác và KTX là cột xám thấp. Thời gian đi là thẻ trắng bám cạnh xe ("Xe đạp điện: chừng 35 phút", "Xe đạp: chừng 20 phút"), màn hẹp thì đẩy vào trong mép phải. Cột N chỉ hiện khi xe đã rời trường để cảnh 5a giữ nguyên Cơ sở N. Dải tuyến rộng tối thiểu 7 m.
- 29/11, người làm đồ án hỏi màn điện thoại có hiện được bản đồ thật không. Màn bản đồ nhịp 0 nay dùng ảnh chụp sẵn của chính bản đồ app (MapLibre, tệp nền PMTiles, `web/scripts/phone-map.mjs` → `web/public/landing/phone-map.webp`, 22 KB), đúng tâm, tỉ lệ và hướng của ô mặt bằng mà màn phủ nên vẫn trùng Cơ sở N 3D bên dưới. OSM chưa có nhà và sân của Cơ sở N, nên trang chụp thêm lớp GeoJSON từ mặt bằng mô hình, xếp dưới tên đường. Màn ghi nguồn OpenStreetMap. Ảnh hỏng thì vẽ mặt bằng tay như cũ.
## Review Triage Log

Ba lớp review mã chạy tuần tự bằng agent Opus trên diff 285 KB (bỏ GLB, ảnh, tệp sinh): Blind Hunter (B, 15 mục), Edge Case Hunter (E, 28 mục), Verification Gap (V, 8 mục cộng 4 mục khác). Không có intent_gap hay bad_spec: mọi mục vá được trong mã hoặc bác. Sau vá: lint không lỗi; `npm run test:models` mọi mục đạt; Vitest 98; Playwright 25 đạt, 1 bỏ qua có chủ đích (viên thuốc ở khổ dọc).

| # | Phát hiện | Verdict | Đường đi | Bằng chứng |
|---|---|---|---|---|
| B2/E1/V-khác | Trần chuyến áp cho cả quãng chạm vùng chuyến: cuộn ngược từ đáy mất khoảng 34 s, nhảy nhịp 1 → 5 khoảng 19 s | high | patch | Có thật (mô phỏng 60 khung/s). `stepProgress` chỉ áp trần khi hình ở trong vùng chuyến, ngoài vùng đi trần thường và dừng ở mép vùng; test mới: nhịp 6 → 4 dưới 1 s, nhịp 1 → mép vùng dưới 1 s, cả cú ngược dưới 11 s. |
| E2 | Nền ruộng đổi `transparent` lúc chạy không đặt `needsUpdate`: define OPAQUE còn nguyên, ruộng không mờ, mặt nổi hiện đột ngột | medium | patch | three gắn OPAQUE theo cờ transparent khi biên dịch. Chỉ đổi khi khác và đặt `needsUpdate`. |
| B3/E3 | Màn điện thoại vẽ trước khi phông web nạp xong, chữ canvas dính phông dự phòng | medium | patch | `useFontsReady` chờ `document.fonts.ready` rồi mới vẽ (điện thoại khổng lồ và cỡ thật). |
| E4 | `roundRect` chưa có ở Safari 15, Firefox trước 112: vẽ màn ném lỗi, trang sập thay vì lùi về bản tĩnh | medium | patch | `roundRectPath` dùng arcTo khi thiếu `roundRect`. |
| E15/V2/V-khác/B13-phần | `fleetSlots` bỏ ô chừa trống sau khi đã định số hàng: 34 xe chỉ dựng 30, nhãn nói 34 | medium | patch | Có thật (agent tái hiện 34 → 30). Thêm hai hàng tới khi đủ xe; test: 30, 34, 45 xe đủ số, không xe nào trong vùng chừa 4 m. |
| V-khác | Lúc vẽ thử các mốc WARM, lớp chữ cập nhật theo các mốc đó: tiêu đề mọi nhịp chớp lên trên màn chờ | medium | patch | Rig bỏ gọi lớp chữ khi đang làm nóng. |
| B11/E16 | Rời trang giữa cú bay, `live.u`, `live.flight` còn nguyên: vào lại thì nhảy tới 1 rồi bò ngược | medium | patch | Dọn `live` khi gỡ trang. |
| B12/E18/E19 | Mất ngữ cảnh WebGL thì màn trống không lùi; `hasWebGL` giữ một ngữ cảnh thử | medium | patch | Nghe `webglcontextlost` → trang tĩnh; trả ngữ cảnh thử bằng `WEBGL_lose_context`. |
| E23 | Spec ghi khai báo `zustand` 5.1.0 nhưng `web/package.json` không có (đang nhờ R3F kéo theo) | medium | patch | Đã khai báo `zustand: 5.1.0`. |
| B4/E5 | Viền bờ nước vẽ theo vòng đa giác đã bị cắt ở mép tile: vạch sáng thẳng băng ngang sông ở mỗi mép tile | medium | patch | 86/136 đa giác nước mức 14 bị cắt (agent đo). Bỏ viền bờ. |
| B5/E6/E7 | Nhà mức 15 quanh A, B lấy 220 m (spec 600 m), lại bị bỏ hết ngoài ranh giới, nhà trong ranh giới dựng chồng từ hai mức | medium | patch | Có thật. Mức 15 trong 600 m (spec), nhà ngoài ranh giới vào nhóm `relief_campus` luôn hiện, nhà trong ranh giới chỉ lấy mức 15, gộp trùng theo tâm lệch dưới 3 m. Mặt nổi 61.933 tam giác, 440 KB; tổng trang 3.916 KB ≤ 4 MiB. |
| B6-phần/E26 | Spec ghi "kênh hạ thấp" nhưng mặt nước nằm cao hơn nền | low | patch | Mặt nước hạ xuống −0,12 m, thấp hơn mảng xanh và mặt đường. |
| B7 | Cơ sở H (vĩ độ 10,796) nằm ngoài khung tile, chấm rơi ra ngoài nền đất | low | patch | Nền đất nới 4 km mỗi phía (cũng che mép khung ở nhịp 6). |
| E8 | Đoạn đường dài băng qua khung N mà trung điểm ở ngoài: đường nổi đè lên campus-n | low | patch | Chia đoạn ≤ 15 m trước khi cắt, chỉ với nét chạm vùng quanh khung N (không tăng đỉnh ở xa). |
| E9 | Đa giác nước, mảng xanh có tâm ngoài khung N nhưng phủ vào campus-n: nhấp nháy | low | patch | Bỏ đa giác có đỉnh trong khung N. |
| E10 | Vỏ ngoài rút gọn còn dưới 3 đỉnh thì lỗ thành vỏ | low | patch | Bỏ cả đa giác khi vỏ hỏng. |
| E11/E12/B10 | Tuyến gắn vào nút gần nhất: có khúc thừa 14 m quay đầu 152° ở cổng; không chặn khoảng cách gắn | medium | patch | `attach` chiếu lên đoạn gần nhất và chèn nút ở chân chiếu; dừng build khi cách quá 60 m. Tuyến xe đạp điện còn 8.166 m, xe đạp 4.259 m. |
| E13/E14/B10-phần | verify chỉ kiểm đỉnh; khi mọi đỉnh trong khung trường thì kiểm rỗng vẫn đạt | low | patch | Lấy mẫu mỗi 5 m dọc từng đoạn (2.514 điểm, xa nhất 1,3 m), trượt khi không có điểm nào. |
| B8 | Tiêu đề nhịp 6 ở khổ 390 chỉ khoảng 15 px | medium | patch | Khổ dọc `.t6` 40 px. |
| B9/E22 | Số đo điện thoại chép tay ở web; khung kinh vĩ trong `load()` chép gốc tọa độ tay | low | patch | Tách `tools/models/src/phone/size.ts` dùng chung; `load()` dùng `sceneToGeo`. BBOX giữ ở `relief.ts` (style.ts import thư viện trình duyệt). |
| B14/E21 | Câu báo của shoot.mjs ghi 20 giây khi trang mở đầu chờ 60 giây | low | patch | Sửa câu. |
| B15-phần | Chú thích 1,5 km khác 1,6 km trong mã; đầu landing.css nói mọi màu lấy token | low | patch | Sửa chú thích. |
| V1 | Nhãn số xe không có test đường thành công | medium | patch | Tách `availableAtCampus` (`routes/landing/count.ts`) có test Vitest với Bãi N và Bãi khác. |
| V3 | e2e API lỗi không kiểm cảnh vẫn chạy tới khi sẵn sàng | medium | patch | Chờ `data-ready="1"` rồi kiểm còn `.landing`. |
| V4 | e2e "Xem bản đồ xe" chỉ kiểm vị trí cuộn | medium | patch | Kiểm thêm chữ nhịp 6 hiện đủ trong 4,5 s. |
| V5 | Không test bộ đếm đổi theo cuộn | medium | patch | e2e: 01 → 05 → 07 theo vị trí cuộn. |
| V6 | Không test thanh trên dẫn đúng chỗ | low | patch | e2e: "Cách thuê" về nhịp 1, "Bản đồ xe" tới đáy (khổ ngang). |
| V7 | Không test giảm chuyển động trên trang thật | medium | patch | e2e `reducedMotion: reduce`: "Xem bản đồ xe" thì chữ nhịp 6 hiện đủ trong 1 s (không bay). |
| V8 | `applyCam` không có test | medium | patch | Vitest: near < khoảng lùi < far, trường nhìn đúng công thức hai khổ, máy nhìn đúng điểm nhìn, ở 7 mốc. |
| B1/E20 | GLB, routes-abn.json mới chưa được theo dõi trong git | false | reject | Không phải lỗi mã: commit đóng đợt thêm đủ các tệp sinh. |
| B6-phần | Nhánh "highway" chết | false | reject | Mức 13 có đường cao tốc (156 tam giác ở `relief_far`); nhánh chỉ không chạy ở mức 14. |
| B13-phần | "Còn 0 xe ở Cơ sở N" khi hết xe; API lỗi thì cảnh dựng 30 xe minh họa | low | reject | Số 0 là đúng sự thật, theo đúng dạng chữ đã duyệt; khi API lỗi nhãn ẩn, cảnh vẫn cần xe minh họa cho câu chuyện. |
| B14-phần | `/dev/dien-thoai` báo xong theo hẹn giờ, không theo lúc tải GLB | low | reject | Chỉ là công cụ chụp ở bản dev; hẹn 2,5 s đủ trên máy dev. |
| B15-phần/E24/E25 | Spec ghi `studio/studio.ts`, `useScrollProgress.ts`, `flyTo` nhưng mã ở `phone/phone.ts`, `progress.ts` cộng Rig, `toMap` | low | reject | Sửa là sửa spec; ghi bố cục tệp thật vào Implementation Notes. |
| B15-phần | `screens.ts`, `TypeDots.tsx`, `RouteStrip.tsx` khai lại mã màu token bằng tay | low | reject | Màu vẽ trong canvas, shader không đọc được biến CSS; `tokens.test.ts` chặn màu thuần, giá trị đang trùng token. |
| E13 | Nối đầu cụt trong 12 m có thể bắc cầu ảo qua kênh | low | reject | Cầu ảo tối đa 12 m, ở tầm thành phố dưới 2 điểm ảnh; mẫu dọc tuyến hiện tại xa đường nhất 1,3 m. |
| E17 | Không có hẹn giờ khi tải GLB treo | low | reject | Chữ và nút nhịp 0 hiện sẵn trên màn chờ nên trang vẫn dùng được; hẹn giờ sẽ giết cảnh điện ảnh trên tunnel ngrok chậm. |
| E28 | Bộ đếm theo tiến độ cuộn chính xác, chữ theo tiến độ làm mượt | false | reject | Đúng quy định của spec: điều hướng và trợ năng dùng tiến độ chính xác, hình dùng tiến độ làm mượt. |

Giám đốc thẩm mỹ (T) chạy sau ba lớp review mã, trên 32 ảnh phim và 20 ảnh trang dev; người làm đồ án (U) xem bản chạy thật cùng lúc và góp ý trực tiếp.

| # | Phát hiện | Verdict | Đường đi | Bằng chứng |
|---|---|---|---|---|
| T-P1 | Dấu dòng dưới chạm dòng trên ở chữ display: "KHÔNG" đọc thành "KHỘNG", "MÃ" thành "MẠ" | phải sửa | patch | Cao dòng `.disp` 1,04, `.t0` 1,02. |
| T-P2/U | N-05 ở nhịp 1, 2a trông như cây que gãy (người làm đồ án: "sao cái này lủng v") | phải sửa | patch | Nguyên nhân thật: xe đặt ở mặt 0, mặt bãi nâng 0,15 m che sàn và bánh; phép dò độ cao lần đầu chạy lúc vẽ thử u = 0 khi ma trận nhóm campus chưa cập nhật nên trúng 0 và bị nhớ. Xe dò mặt đất bằng tia trên lưới mặt đất campus, cập nhật ma trận trước khi dò, không nhớ khi trượt. Chi tiết STEP cũng chuyển vẽ hai mặt. Góc nhìn 1, 2a giữ cho đợt F (14.5). |
| T-P3/U | Nhịp 4: xe đỗ vuông góc, đè vạch ô (người làm đồ án: "chưa có cảnh xe đỗ vào chính xác") | phải sửa | patch | Đoạn cuối tuyến tính theo ô thật (`catalog-n.json`, cùng phép chia ô của campus-n): chạy dọc mép đường, rẽ 90° vào ô thứ 9, dừng giữa hai vạch, thân song song vạch. Khung chụp bốn góc và ô sáng bạc hà là hoạt cảnh 14.6 (đợt F). |
| T-P4 | Khung cuối lộ mép mặt nổi | phải sửa | patch | Nền đất nới 4 km (đã có từ vòng vá trước); khung nhịp 6 khớp MapLibre ở đợt G. |
| T-P5/U | Điện thoại nhịp 0: bóng tím cạnh cứng, khung đen, màn nhạt (người làm đồ án: "mockup hơi đơn giản") | phải sửa | patch | Bóng mềm vẽ sẵn màu nâu ấm thay bóng thật của máy khổng lồ; AO đổi sang nâu `#2a241e`; khung `#8a8780`, lưng `#1d1d1f`. Màn vẽ lại theo màu bản đồ app: nhà có bóng, nhãn bãi kèm số xe, ghim N-05 có quầng và vòng sóng, thanh tiêu đề có biểu tượng, hàng lọc ba Loại xe, nút định vị, thẻ xe có thanh pin và "24 km còn đi được". |
| T-P6/U | Tầm thành phố không đọc được ba Cơ sở; chấm nhỏ, bị nhà che (người làm đồ án: "mấy chấm này chưa thể hiện rõ") | phải sửa | patch | Nhãn HTML "Cơ sở A/B/N" chiếu theo máy; chấm không kiểm độ sâu (luôn trên cùng); chấm từng xe ở N tắt khi máy trên khoảng 1 km; chấm cơ sở khác to hơn; khung 5b đặt ở trọng tâm ba Cơ sở. |
| T-P7 | Ô tô đồ chơi sát ống kính ở nhịp 3 | phải sửa | patch | Không đặt ô tô cách tuyến N-05 dưới 14 điểm ảnh mặt bằng. |
| T-P8 | Tên dịch vụ chìm vào tán cây; hai dạng thanh trên chồng nhau | phải sửa | patch | Tên trên chip trắng; dạng này tắt hẳn rồi dạng kia mới hiện. |
| T-nên | Chữ nhịp 3 đặt bên phải trái với DESIGN; dải tuyến dưới bánh to; mắt máy nhịp 3 thấy giá kẹp chiếm khung | nên sửa | patch | Chữ về nửa trái; dải tuyến bớt 40%; mắt máy 1,34 m chúc 9° (như v4). |
| T-nên | Phông studio lộ mép ở `/dev/dien-thoai`; màn chuyến vẽ tuyến rỗng; mái đỏ thuần; chấm teal tối qua ACES; màn mờ phủ rộng; câu phụ 390 đè tán cọ | nên sửa | defer | Ghi vào deferred-work, làm cùng đợt F theo khung máy. |
| U | Xe đạp và xe đạp điện "hơi low poly" | phải sửa | patch | Bản chi tiết vừa `ebike-mid` (7.544 tam giác, 142 KB), `bike-mid` (5.795, 93 KB) sinh từ bản đầy đủ bằng meshoptimizer, nan hoa hình học; đàn xe trang mở đầu dùng bản này. Để giữ trần 4 MiB, nhà phố quanh A, B chỉ giữ nhà từ 400 m² (tầm thành phố). Tổng trang 4.081 KB. |

## Design Notes

- **Đường cong máy:** tác giả viết khóa theo véc-tơ quỹ đạo của v4 (điểm nhìn, hướng, chúc, lăn, log khoảng lùi, log tiêu cự, dịch). Mỗi đoạn chuyển lấy mẫu khoảng 24 điểm, theo đúng chế độ `orbit` hoặc `eye` của v4. Các mẫu thành điểm của hai `CatmullRomCurve3`. Tra u bằng chỉ số mẫu, `getPoint((i + f) / (n − 1))`. Cách này giữ đúng cảm giác đã duyệt mà vẫn đúng AD-28.
- **Quy đổi hướng:** trục lên của ảnh mặt bằng ứng với hướng 141,5° trong cảnh. Phép quay giữ chiều, nên `b_thật = b_v4 + 141,5`.
- **Tầm thành phố:** N ở gốc, B khoảng (3.000, −6.070) m, A khoảng (5.940, −8.500) m. Khung 5b nhìn từ nam lên, N góc trái dưới, B giữa, A phải.
- **Điện thoại khổng lồ:** hệ số phóng bằng bề rộng vùng mặt bằng mà màn hình phủ, chia bề rộng màn thật 69,1 mm.

## Verification

**Commands:**
- `npm run build:models`: thoát 0, đủ 11 GLB, có routes-abn.json, báo cáo trong ngân sách.
- `npm run test:models`: in "Mọi mục đạt".
- `npm run lint && npm run test --workspace web`: đạt.
- `node web/scripts/shoot.mjs <thư mục>`: thoát 0, không lỗi console, đủ ảnh hai khổ.

**Manual checks:**
- Chạy trên Chrome có GPU: FPS ≥ 50 ở 1440 trên máy dev, không giật khi chữ nhịp đầu hiện.
- Tắt WebGL thì ra trang tĩnh.
- Bật giảm chuyển động thì máy nhảy theo nhịp.
