---
title: 'Đợt B (Story 1.9 + 13.1): Bộ bọc bản đồ MapLibre, nền PMTiles tự phục vụ, geoToScene và đường ống sinh mô hình GLB'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: 'f666c0d68e752a09b4aa392b5e5e7daba581d037'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/epic-13-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Các đợt 3D (D–G) và mọi bản đồ sau cần chung một nền: bản đồ 2D chạy cùng origin khi không có mạng ngoài, một phép quy đổi tọa độ dùng chung cho bản đồ và cảnh 3D, và một đường ống sinh mô hình GLB nén lúc build.

**Approach:** Thêm bộ bọc MapLibre ở `web/src/map/`: nền PMTiles cắt vừa ba Cơ sở, kiểu nền dịu theo DESIGN.md, glyph tự phục vụ, lớp chấm xe, lớp ghim bãi, sự kiện chọn xe. Thêm `web/src/three/geo.ts` (`geoToScene`, `sceneToGeo`). Dựng workspace `tools/models` sinh GLB nén meshopt bằng three + manifold-3d + gltf-transform, import đúng `geo.ts`. Thêm `web/src/three/models.ts` nạp GLB. Hai trang dev (`/dev/ban-do`, `/dev/mo-hinh`) để review.

## Boundaries & Constraints

**Always:** Không request nào ra ngoài origin khi xem bản đồ (tile, glyph, sprite, style đều cùng origin). Chấm xe trên bản đồ dùng chung hình học với `VehicleDot` (một nguồn duy nhất). `geoToScene` là mặt phẳng tiếp tuyến cục bộ chuẩn (ECEF → ENU trên WGS84), 1 đơn vị = 1 m, +X đông, −Z bắc, gốc là hằng số tâm Cơ sở N. Script mô hình import `web/src/three/geo.ts`, không chép công thức. Ghim đúng: three 0.187.0, pmtiles 4.5.0, @protomaps/basemaps 5.7.2, manifold-3d 3.5.5, @gltf-transform 4.5.1.

**Never:** Không dựng mô hình xe, Cơ sở N hay điện thoại (đợt D, E); GLB của đợt này chỉ là mẫu chứng minh đường ống. Không cài React Three Fiber, drei (đợt E). Không dùng `Popup.setHTML` hay đưa HTML từ dữ liệu vào bản đồ. Không gọi API backend (dữ liệu Xe, Bãi xe thật đến ở đợt C); trang dev dùng dữ liệu mẫu.

**Quyết định (tự chọn theo quyền chạy tự động):** `maplibre-gl` nâng từ 5.24.1 (bảng Stack) lên 6.20.0, vì 5.x dính GHSA-jrc7-96c5-q579 (XSS, mức critical) và không có bản 5.x đã vá; API `addProtocol` giữ nguyên. Ghi vào bảng Stack và memlog.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Gốc | `geoToScene(gốc N)` | `{x: 0, z: 0}` | N/A |
| Hướng | điểm lệch đông 100 m / bắc 100 m | `x ≈ +100` / `z ≈ −100` | sai số < 1 m |
| Khoảng cách | N → A, N → B, A → B | bằng khoảng cách geodesic (Vincenty) | sai < 1 m |
| Khứ hồi | `sceneToGeo(geoToScene(p))` | về đúng p | sai < 1e-7 độ |
| Đầu vào hỏng | lon/lat NaN, ngoài [−180,180]/[−90,90] | ném RangeError | N/A |
| Chấm xe | 3 Loại xe × 6 trạng thái, hai chế độ | ảnh chấm đúng hình, màu, dấu như `VehicleDot` | N/A |
| Chọn xe | bấm hoặc chạm một chấm | `onSelectVehicle(id)` được gọi đúng một lần | bấm nền bản đồ thì `onSelectVehicle(null)` |
| Ghim bãi | người thuê / quản trị | "P" + số xe sẵn sàng, số 0 màu đỏ đậm / "đỗ/sức chứa" + tên, nền vàng khi thiếu | N/A |
| Ngoại tuyến | xem `/dev/ban-do` | mọi request về 127.0.0.1 | có request ra ngoài thì script chụp thoát mã 1 |
| GLB | `npm run build:models` | GLB vào `web/public/models/`, in số tam giác và kích thước | script thoát mã 1 khi lỗi |

</frozen-after-approval>

## Code Map

- `web/public/tiles/ueh.pmtiles` -- đã cắt (Protomaps build 20261128, bbox 106.625,10.695 – 106.712,10.795, zoom 0–15, 5,3 MB). Ghi nguồn và kích thước vào memlog.
- `web/public/glyphs/Noto Sans {Regular,Medium,Italic}/{0-255,256-511,768-1023,7680-7935,8192-8447}.pbf` -- đã tải (1,4 MB), đủ dải tiếng Việt.
- `.working/redo3/osm/campuses.json`, `.working/landing/src/v3/geo.ts` (thư mục ux-designs) -- ranh giới ba Cơ sở từ OSM (way 263170654, 418922109, 1098298110), chép vào `web/src/map/campuses.ts` kèm ghi nguồn ODbL.
- `web/src/components/VehicleDot.tsx` -- hình học chấm; tách thành `web/src/lib/vehicleDot.ts` (dữ liệu hình và chuỗi SVG) để React và bản đồ dùng chung.
- `web/src/router.tsx` -- thêm `/dev/ban-do`, `/dev/mo-hinh` trong nhánh DEV.
- `web/scripts/shoot.mjs` -- thêm trang mới, ghi lại request ra ngoài và lỗi console, có thì thoát mã 1.
- `tools/models/package.json` -- workspace trống; thêm script `build:models`.
- `infra/caddy/Caddyfile` -- `file_server` đã hỗ trợ Range, PMTiles đọc được qua Caddy; kiểm bằng curl.

## Tasks & Acceptance

**Execution:**
- [x] `web/src/three/geo.ts` -- `ORIGIN` (tâm Cơ sở N), `geoToScene`, `sceneToGeo`; kèm test ma trận (Vincenty viết trong test).
- [x] `web/src/lib/vehicleDot.ts`, `web/src/components/VehicleDot.tsx` -- tách dữ liệu hình; `VehicleDot` dựng từ đó; `vehicleDotSvg()` cho bản đồ.
- [x] `web/src/map/{style.ts,protocol.ts,MapView.tsx,vehicles.ts,stations.tsx,campuses.ts,types.ts}` -- kiểu nền dịu từ token DESIGN.md (nền `map-base`, đường `card`, chữ `ink-tertiary`, bỏ POI cần sprite), đăng ký giao thức pmtiles một lần, lớp symbol chấm xe (ảnh 2×), ghim bãi bằng marker HTML (không setHTML), viền ba Cơ sở, sự kiện chọn xe.
- [x] `web/src/routes/dev/MapDemo.tsx`, `ModelDemo.tsx`, `copy/dev.ts` -- trang thử: dữ liệu mẫu quanh Cơ sở N, chuyển chế độ người thuê/quản trị; trang nạp GLB mẫu bằng `models.ts`, hiện số tam giác.
- [x] `tools/models/{tsconfig.json,src/build.ts,src/gltf.ts,src/probe.ts}` -- dựng hình bằng LatheGeometry, ExtrudeGeometry có vát, TubeGeometry, manifold-3d (trừ khối); chuyển BufferGeometry sang gltf-transform, weld + quantize + meshopt; báo cáo tam giác, kích thước; dùng `geoToScene` để đặt mẫu.
- [x] `web/src/three/models.ts` -- `loadModel(url)` có cache, GLTFLoader + MeshoptDecoder; test nạp GLB mẫu trong Node.
- [x] Bảng Stack của spine, `.memlog.md` -- maplibre-gl 6.20.0, meshoptimizer, kích thước PMTiles và glyph.

**Acceptance Criteria:**
- Given máy chỉ phục vụ cùng origin, when mở `/dev/ban-do`, then nền bản đồ hiện đủ đường, nước, công viên, nhãn tiếng Việt quanh ba Cơ sở, không request ra ngoài.
- Given `docker compose up --build web`, when gọi `/tiles/ueh.pmtiles` với header Range, then trả 206.
- Given trang bản đồ và trang mô hình chạy thật, when giám đốc thẩm mỹ review theo cụm (DESIGN.md, `mockups/app-flow.html`, `mockups/admin-desktop.html`), then sửa hết mục "phải sửa" mới đóng.

## Design Notes

Kiểu nền: lấy `layers("protomaps", namedFlavor("light"))` của @protomaps/basemaps rồi đè màu bằng token (nền `#dedcd6`, nước xám xanh nhạt, công viên xám lục rất nhạt, đường `#fdfdfc`, nhà `#d3d1cb`), bỏ lớp cần `icon-image`. Bản đồ là nền cho chấm xe, không tranh chú ý.

`geoToScene` theo ENU: đổi (lon, lat, 0) sang ECEF, trừ ECEF của gốc, xoay theo kinh vĩ độ gốc; trả `{x: e, z: −n}`. `sceneToGeo` lặp ngược (Newton hai bước là đủ ở phạm vi 10 km).

## Verification

**Commands:**
- `npm run lint && npm run test --workspace web && npm run build` -- expected: qua.
- `npm run build:models --workspace tools/models` -- expected: GLB mẫu, in tam giác và KB.
- `node web/scripts/shoot.mjs <thư mục>` (dev server chạy) -- expected: thoát mã 0, không request ra ngoài.
- `docker compose up --build -d web && curl -s -o /dev/null -w "%{http_code}" -H "Range: bytes=0-99" localhost:8080/tiles/ueh.pmtiles` -- expected: 206.

## Implementation Notes

- Mã viết trực tiếp trong phiên chính. Đã biên soạn `epic-13-context.md` (agent Opus) cho đợt này và đợt D.
- `maplibre-gl` dùng 6.20.0 (lý do ở mục Quyết định). Hai khác biệt so với 5.x: không có default export (import theo tên), và phải `setWorkerUrl` với URL `?url` của Vite, vì bộ tối ưu phụ thuộc dời tệp worker đi (lỗi "Worker failed to load").
- Bẫy 1: MapLibre gắn lớp `maplibregl-map` (`position: relative`) lên vùng chứa, nên `absolute inset-0` bị đè, vùng chứa cao 0 px. Dùng `h-full w-full`.
- Bẫy 2: nén meshopt đặt phép giải lượng tử lên ma trận nút. Trang mô hình xoay nhóm gốc có tâm ở tọa độ thật (cách mô hình khoảng 73 m), nên mô hình quay ra khỏi khung nhìn (0 lần vẽ). Sửa bằng một nhóm trục ở gốc. Đã thử tính lại hộp bao sau khi nạp, nhưng việc đó làm lệch thêm (hộp gốc của GLTFLoader vốn đúng), nên đã bỏ.
- Hình học chấm xe tách ra `lib/vehicleDot.ts`: React dựng SVG bằng `var(--color-…)`, bản đồ vẽ ảnh 2× với mã màu đọc từ CSS lúc chạy. Có 21 ảnh (18 quản trị, 3 người thuê). Vùng bấm trong suốt rộng 44 px.
- Kiểu nền: mọi sắc pha từ token (nền `map-base`, nước pha teal 14%, công viên pha xanh 10%, nhà pha `line`); bỏ lớp POI vì không có sprite. Ghi nguồn Protomaps và OSM (ODbL) đặt `copy-ok`, vì máy soát chữ coi © là emoji.
- Ghim Bãi xe dựng bằng DOM và `textContent`, không dùng HTML từ dữ liệu.
- Script mô hình đọc màu thẳng từ `web/src/styles/tokens.css`, import `web/src/three/geo.ts`. Mô hình mẫu `probe.glb`: 2.172 tam giác, 19,3 KB.
- `shoot.mjs` chờ dấu vẽ xong (`data-map-idle`, `data-model-ready`), ghi request ra ngoài origin và lỗi console, có thì thoát mã 1; chụp thêm chế độ quản trị qua `?che-do=quan-tri`.
- Đã kiểm thật: lint sạch; Vitest 58/58 (geo 5, vehicleDot 4, models 1); Playwright 12/12; `npm run build:models`; `shoot.mjs` thoát 0, không có request ra ngoài; qua Caddy PMTiles trả 206 với Range, GLB và glyph trả 200; smoke 12/12.

## Spec Change Log

## Review Triage Log

Bốn lớp chạy tuần tự bằng agent Opus: Blind Hunter (B, 19 mục), Edge Case Hunter (E, 22 mục), Verification Gap (V, 9 mục), giám đốc thẩm mỹ (T, 5 "phải sửa" và 11 "nên sửa"). Không có intent_gap hay bad_spec.

| # | Phát hiện | Verdict | Đường đi | Bằng chứng |
|---|---|---|---|---|
| B/E | Gỡ bản đồ khi đang giải mã ảnh, lỗi dựng không bắt, bấm trước khi có lớp | medium | patch | Có cờ `alive`, `setup().catch`, kiểm `getLayer` trước khi truy vấn. |
| B/E/V | Vùng bấm chồng nhau chọn nhầm xe | medium | patch | Hàm thuần `nearestHit` chọn xe gần điểm chạm nhất; có test. |
| B/E | Kéo hay thu nhỏ ra ngoài vùng tệp nền | low | patch | `maxBounds = TILE_BOUNDS`, `minZoom 12`. |
| B/E | `data-map-idle` có thể báo trước khi có chấm xe; dấu sẵn sàng không xóa khi rời trang | medium | patch | Báo sẵn sàng sau lần `setData` đầu rồi `idle`; xóa dấu khi gỡ trang. |
| E | Xe đang chọn biến mất mà vẫn giữ chọn | low | patch | Bỏ chọn khi xe không còn hiển thị. |
| B | Trụ chắn mẫu nằm ngoài Cơ sở N, lệch Bãi tòa N1 khoảng 100 m; xe mẫu đỗ ngoài ranh giới | medium | patch | Trụ đặt bằng `sceneToGeo(60, −55)`, trùng ghim Bãi tòa N1; test kiểm mọi bãi và xe đỗ nằm trong ranh giới. |
| B/V | Test vị trí GLB luôn đạt (so hai giá trị cùng nguồn) | medium | patch | Test đo tâm hộp bao hình học thật, so với `geoToScene` và với ghim Bãi tòa N1. |
| B/E | `shoot.mjs` mất danh sách lỗi khi trang không báo sẵn sàng; tên tệp có ký tự lạ | low | patch | Bắt lỗi từng trang, đưa vào danh sách; lọc tên tệp. |
| B | Không dựng lại được tệp nền và glyph từ repo | low | patch | Thêm `web/scripts/fetch-map-assets.sh`. |
| B/V | `tools/models` nằm ngoài lint, thiếu devDependency | low | patch | Thêm `lint` (Biome + tsc) vào `npm run lint` gốc, khai báo `typescript`, `@types/node`, `@biomejs/biome`. |
| B/V | Thiếu test cho `buildStyle`, `vehicleFeatures`, ghim bãi, `dotSvg`, tên token | medium | patch | Thêm test: tài nguyên cùng origin, không lớp sprite, mọi `text-font` có thư mục glyph, lọc xe người thuê, quy tắc ghim (`isShort`, `availableTone`), thuộc tính SVG, token có trong tokens.css. |
| B | Test geo lỏng hơn lời khẳng định 100 lần; gốc khai báo ba nơi | low | patch | Siết còn 5 cm; test `ORIGIN` trùng `CAMPUS_CENTERS.N`. |
| B | `mix`, `cssTokenColor` im lặng với mã màu sai dạng | low | patch | Kiểm `#rrggbb`, sai thì báo lỗi. |
| B | Nhãn ghim bãi viết thẳng trong tệp | low | patch | Chuyển sang `copy/map.ts`. |
| B/E | ModelDemo: không giải phóng ngữ cảnh WebGL, sập khi không có WebGL, khung cỡ 0, tiêu đề lặp | low | patch | `forceContextLoss`, bắt lỗi tạo renderer, chặn cỡ 0, đổi tiêu đề mục. |
| B/E | Ống tay vịn hở hai đầu; đế lún 6 mm | low | patch | Bịt nửa cầu hai đầu, nâng đế. |
| E | Vật liệu trùng tên khác thông số; hai mô hình trùng tên; ghi GLB dở dang; WASM không giải phóng | low | patch | Báo lỗi khi trùng, dựng hết rồi mới ghi, gọi `delete()`. |
| E | `countTriangles` đếm cả Line/Points; `sceneToGeo` không hội tụ vẫn trả kết quả | low | patch | Chỉ đếm mesh; không hội tụ thì báo lỗi. |
| E | Glyph hay tile thiếu thì Caddy trả `index.html` 200 | medium | patch | Khối `@mapassets` không có `try_files`; smoke kiểm 404 cho glyph thiếu, 206 cho Range. Lần đầu sai cú pháp Caddy làm `web` không lên; đã sửa và kiểm. |
| V | Smoke không kiểm Range PMTiles | medium | patch | Thêm 4 kiểm (smoke 16/16). |
| B | Bàn phím, trình đọc màn hình không chọn được xe | medium | defer | Làm cùng danh sách xe ở Epic 4 (story 4.4); đã ghi deferred-work. |
| V | Đường ống mô hình không chạy trong bước kiểm tự động | medium | defer | Khi đợt D có mô hình thật; đã ghi deferred-work. |
| E-claim | Spec ghi `vehicleDotSvg`, `stations.tsx` | low | reject | Sửa spec của chính lần build thì bác; mã dùng `dotSvg`, `stations.ts`. |
| B | Biên dạng thân trụ, tay vịn chưa hợp nhất bằng manifold | low | reject | Chỉ là mẫu đường ống; đã bịt đầu ống. |
| T1 | Ghim bãi đè lên chấm; dữ liệu mẫu che lỗi | medium | patch | Ghim neo đáy, lệch lên 16 px; xe dồn thành hàng dưới ghim, số khớp ghim. |
| T2 | Chấm pin yếu, bảo trì dưới 3:1 trong vùng Cơ sở | medium | patch | Ảnh bản đồ của hai trạng thái này dùng viền mực. |
| T3 | Lớp phủ Cơ sở đè lên đường và nhãn | medium | patch | Chèn dưới lớp đường và nhà đầu tiên, độ mờ 0,3. |
| T4 | Số hiệu đường trơ không khung biển | medium | patch | Lọc lớp `shield` và nhãn đọc `ref`. |
| T5 | Kim loại và thân mực đen đặc | medium | patch | `RoomEnvironment` qua PMREM, ánh sáng nền 0,2. |
| T-nên | Nước và công viên cùng màu, đường quá trắng, quầng nhãn, ô ghi nguồn, viền Cơ sở, chấm 28 px, vòng chọn theo mockup và nổi lên trên, khung vừa Cơ sở N, nút bo 16, tông trung tính, DPR 2, bóng tiếp đất, câu trạng thái dùng body-sm | low | patch | Sửa hết; ảnh chụp lại ở 360 và 1366, có ảnh trạng thái đang chọn. |
| T-nên | Gom cụm chấm ở khổ hẹp; glyph Be Vietnam Pro | low | defer | Epic 4 và vòng sau; đã ghi deferred-work. |

Sau khi vá: `npm run lint` sạch (gồm tools/models), Vitest 68/68, Playwright 12/12, `build:models` 2.508 tam giác 21,5 KB, pytest 90, smoke 16/16, `shoot.mjs` thoát 0 (không request ra ngoài, không lỗi console).
