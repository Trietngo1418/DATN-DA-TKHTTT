---
title: 'Đợt G (story 14.7 + phần Khách của 4.4): hạ cánh vào bản đồ xe thật và bản đồ xe cho Khách'
type: 'feature'
created: '2026-11-30'
status: 'done'
baseline_commit: '10ce741f377ecd2f24ad66dd464038df5219d6e6'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-14-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nhịp 6 của trang mở đầu dừng ở hình 3D: không bấm được chấm xe, không mở được thẻ xe. Trang `/app` vẫn là khung tạm, Khách bấm "Xem bản đồ xe" hay "Đăng nhập để thuê xe" không tới bản đồ xe thật.

**Approach:** Ở cuối nhịp 6, một lớp MapLibre (bộ bọc `MapView` có sẵn, kiểu bản đồ app) hiện mờ dần trên khung 3D, đặt đúng tâm và tỉ lệ của khung cuối (tính từ máy quay của cảnh), mang chấm xe và ghim P thật từ `GET /api/v1/public/map`; bấm chấm mở thẻ xe. Dựng trang `/app` cho Khách: bản đồ phủ màn, bộ lọc Loại xe kèm số xe, thẻ xe dùng chung với nhịp 6, làm mới 10 giây.

## Boundaries & Constraints

**Always:**
- Số xe, pin, quãng còn đi, giá lấy từ API công khai (`/public/map`, `/public/tariffs`); giá Khách là giá sinh viên.
- Linh kiện theo `Design/DESIGN (2).md`: thẻ trắng phẳng bo 24, nút chính đen đặc bo 8, bộ lọc viên thuốc mục chọn tô mực, không bóng giao diện.
- Thẻ xe: mã xe và Loại xe, "Pin …% · còn khoảng … km" (xe điện), tên bãi, dòng giá (mở khóa · mỗi phút · mỗi km), nút chính "Đăng nhập để thuê xe". Bảng trượt từ đáy trên điện thoại, bảng nổi bên phải trên laptop.
- Lớp bản đồ nhịp 6 không chiếm cuộn trang: tắt cuộn để phóng to (dùng nút +/−), kéo bản đồ vẫn được; cuộn lên thì lớp bản đồ mờ đi, phim chạy ngược như cũ.
- Giảm chuyển động: lớp bản đồ hiện ngay, không mờ dần.

**Never:**
- Không dựng phần Người thuê của 4.4 (số dư, nút quét, giữ xe), không làm deep link QR `/app/x/<qr_token>`: ghi deferred.
- Không dựng màn đăng nhập: nút "Đăng nhập để thuê xe" dẫn tới `/app/dang-nhap`, trang báo màn đăng nhập sẽ có ở đó và nút về bản đồ (quyết định của đợt; màn thật thuộc epic khác).
- Không vật trang trí 3D trừu tượng; không thêm thư viện bản đồ mới.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Hạ cánh | cuộn tới u ≥ 0,985 | lớp MapLibre mờ dần tới đủ, khung trùng mặt nổi 3D (lệch vài px ở 1440), chấm xe và ghim P thật | N/A |
| Bấm chấm ở nhịp 6 | chạm một chấm | thẻ xe mở; chạm nền bản đồ thì đóng | N/A |
| `/app` ẩn danh | mở trang | bản đồ phủ màn ở Cơ sở N, bộ lọc "Tất cả" + ba Loại xe kèm số xe | API lỗi: dòng báo không tải được và nút thử lại |
| Lọc | chọn "Xe đạp" | chỉ còn chấm xe đạp; thẻ đang mở của loại khác đóng lại | N/A |
| Bãi hết xe | `available = 0` | ghim "P 0" chữ đỏ đậm (đã có trong `stationPin`) | N/A |
| Xe đổi vị trí | Trình giả lập gửi vị trí mới | chấm dời trong tối đa 10 giây | N/A |

</frozen-after-approval>

## Code Map

- `web/src/map/MapView.tsx` -- bộ bọc MapLibre duy nhất (AD-27): `initialView`, `onSelectVehicle`, chấm xe, ghim P, viền Cơ sở, nút +/−. Thêm tùy chọn: tắt cuộn để phóng to, `minZoom`. Không đổi hành vi mặc định của trang khác.
- `web/src/map/types.ts` -- `MapVehicle` (id, code, vehicleType, status, position), `MapStation`.
- `web/src/api/queries.ts` -- `usePublicMap`, `usePublicTariffs`; thêm tùy chọn làm mới 10 giây cho `/app`.
- `web/src/routes/landing/index.tsx`, `Overlay.tsx` -- nhịp 6: `board` (bãi và giá) đã có; gắn lớp bản đồ và thẻ xe.
- `web/src/three/geo.ts` -- `sceneToGeo`; `web/src/three/landing/store.ts` -- `live.camera`, `live.w/h`: tính tâm và mét mỗi px của khung cuối bằng cách bắn tia từ giữa màn và hai điểm cách nhau xuống mặt đất.
- `web/src/three/landing/phoneMapView.ts` -- công thức zoom MapLibre từ mét mỗi px (dùng lại).
- `web/src/components/FilterChips.tsx`, `Button.tsx` -- linh kiện dùng lại.
- `web/src/routes/app/index.tsx` -- khung tạm, thay bằng bản đồ xe Khách; `web/src/router.tsx` -- thêm `/app/dang-nhap`.

## Tasks & Acceptance

**Execution:**
- [x] `web/src/map/vehicleCard.ts` hoặc `web/src/map/VehicleCard.tsx` -- thẻ xe dùng chung (dữ liệu API, giá theo Loại xe) -- một thẻ cho nhịp 6 và `/app`.
- [x] `web/src/map/publicData.ts` -- đổi dữ liệu `/public/map` sang `MapVehicle`/`MapStation` và tra cứu chi tiết xe theo id -- một chỗ chuyển đổi.
- [x] `web/src/map/MapView.tsx` -- tùy chọn `scrollZoom`, `minZoom` -- nhịp 6 không chiếm cuộn trang.
- [x] `web/src/three/landing/landingView.ts` -- hàm thuần tính tâm, zoom MapLibre từ máy quay khung cuối -- có test.
- [x] `web/src/routes/landing/LandingMap.tsx` + `Overlay.tsx`, `landing.css` -- lớp bản đồ nhịp 6 mờ theo tiến độ, thẻ xe -- hạ cánh bấm được.
- [x] `web/src/routes/app/index.tsx`, `web/src/routes/app/SignInSoon.tsx`, `web/src/router.tsx`, `web/src/copy/*` -- bản đồ xe Khách, trang đăng nhập tạm.
- [x] Test: đơn vị cho chuyển đổi dữ liệu và tính khung; e2e `/app` (bộ lọc, mở thẻ xe), nhịp 6 (lớp bản đồ hiện, bấm chấm mở thẻ).

**Acceptance Criteria:**
- Given cuộn tới cuối trang ở 1440, when lớp bản đồ hiện đủ, then ghim P và đường bờ của bản đồ MapLibre trùng mặt nổi 3D bên dưới (lệch dưới khoảng 8 px).
- Given thẻ xe đang mở, when bấm "Đăng nhập để thuê xe", then tới `/app/dang-nhap`.
- Given 390 × 844, when ở nhịp 6 hoặc `/app`, then thẻ xe là bảng trượt từ đáy, không tràn ngang.
- Given giám đốc thẩm mỹ review ảnh chụp nhịp 5a–6 và `/app`, when còn mục "phải sửa", then sửa xong mới đóng.

## Implementation Notes

- Mã viết trực tiếp trong phiên chính (memory của người làm đồ án), không giao agent.
- `landingView.ts` dựng lại máy quay ở u = 1 bằng `applyCam`; không gọi `updateProjectionMatrix` (xóa độ dịch ống kính rig ghi vào ma trận chiếu, lệch khoảng 135 px). Chồng ảnh 3D và MapLibre ở 1440 và 390: tuyến, sông, đường phố trùng nhau.
- `MapView` thêm tùy chọn `initialBearing`, `scrollZoom`, `dragPan`, `minZoom`, `bounded`, `routes`, `controlsClassName`; mặc định giữ nguyên cho trang khác.
- Lớp bản đồ gắn từ nhịp 5 (tải trước), hiện ở u 0,985–0,998, bấm được khi độ hiện > 0,95; khổ dọc tắt kéo bản đồ (vuốt là cuộn trang).
- `/app`: bản đồ phủ màn, thanh trên Nav Pill (tên dịch vụ, bộ lọc, nút đen "Đăng nhập"), thẻ xe bảng trượt/bảng nổi, báo lỗi có nút thử lại, làm mới 10 giây. `/app/dang-nhap` trang tạm.
- Giới hạn: khổ dọc nhịp 6, Cơ sở N nằm dưới bảng trượt "Bãi nào còn xe" nên không bấm tới chấm ở N (test bấm chấm chạy ở khổ ngang; thẻ xe khổ dọc kiểm ở `/app`). Dữ liệu OSM ở Cơ sở N chưa có nhà, bản đồ `/app` trông trống trong khuôn viên.

## Review Triage Log

Ba lớp chạy tuần tự bằng agent Opus trên diff `10ce741..` của `web/`: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V). Giám đốc thẩm mỹ (T) chạy sau trên ảnh chụp.

| Mục | Verdict | Hướng | Bằng chứng |
| --- | --- | --- | --- |
| E1/V khác: ngưỡng khổ dọc của `landingMapView` (h > w) khác cảnh (rộng/cao < 0,8) | high | patch | Cửa sổ 1000×1100 lệch khoảng 3 km; dùng `isPortraitFrame` chung, test so px ở 1000×1100 qua |
| V4/B9: test khung chỉ kiểm khoảng zoom | medium | patch | Thêm test chiếu ba Cơ sở qua Mercator và qua máy quay cảnh, lệch < 8 px ở 4 khổ |
| E2: effect độ hiện không chạy lại khi `view` có muộn | medium | patch | Thêm `view` vào phụ thuộc |
| B2/E3: đổi cỡ màn dựng lại MapLibre liên tục, hai nguồn cỡ | medium | patch | Trễ 300 ms, bỏ qua chỉ chiều cao đổi < 120 px, một nguồn `live.w/h` |
| E4/B11: `dragPan` chỉ đọc lúc tạo, xoay máy không đổi | medium | patch | Khóa MapView theo khổ; JSDoc ghi chỉ đọc lúc tạo |
| E5: thẻ xe còn bấm được khi lớp đang mờ | low | patch | Đóng thẻ khi độ hiện < 0,95 |
| E6: khung 0 ra zoom NaN | low | patch | Trả null khi w, h ≤ 0 hoặc zoom không hữu hạn |
| E7/V khác: `data-map-idle` bắn trước khi có dữ liệu | medium | patch | Chỉ gắn khi bản đồ sẵn sàng và có dữ liệu; gỡ khi rời trang |
| E8, E9, B4: `/app` thiếu trạng thái đang tải, rỗng | medium | patch | Thêm dòng "Đang tải xe ở Cơ sở N" và "Lúc này chưa có xe sẵn sàng" |
| E10, B5: lỗi bảng giá làm mất dòng giá im lặng | medium | patch | Thẻ luôn có dòng giá, thiếu thì "Chưa tải được bảng giá" |
| B6: báo lỗi chồng thẻ xe khi lần làm mới hỏng | low | patch | Chỉ báo lỗi khi chưa có dữ liệu nào |
| E11: nhịp 6 không có nhánh lỗi API | low | defer | Bảng nhịp 6 đã ẩn khi lỗi; ghi chú lỗi trên lớp bản đồ để sau |
| E12: quãng < 500 m ra "0 km" | low | patch | Dưới 1 km ghi mét |
| E13: `initialBearing` bị bỏ khi mở theo khung | low | patch | Truyền `bearing` ở cấp trên của tùy chọn |
| E16: nút "Đăng nhập để thuê xe" bảng nhịp 6 về `/app` | medium | patch | Đổi sang `/app/dang-nhap` như thẻ xe |
| E17/B: `APP_TEXT` chết | low | patch | Xóa |
| E18: `/app/*` bắt mọi đường dẫn | low | reject | Hành vi có từ trước (khung tạm cũng bắt mọi đường dẫn), route con thuộc epic sau |
| B3: `studentPrices` bỏ qua `effective_from` | medium | patch | Bỏ giá chưa tới ngày, dòng gần nhất thắng; có test |
| B10: chép công thức zoom | low | patch | `zoomForMetresPerPx` dùng chung |
| B12: chụm hai ngón khổ dọc phóng bản đồ | low | patch | Tắt `touchZoomRotate` khi tắt kéo |
| B13: `.chips` vẽ trên lớp bản đồ | false | reject | Chủ ý: nhãn Cơ sở và lớp bản đồ trùng vị trí (đã chứng minh khớp px), nhãn giúp đọc bản đồ |
| B14: chấm xe không dùng được bằng bàn phím | medium | defer | Có từ `MapView` đợt B; cần danh sách xe thay thế, ngoài phạm vi buổi trình |
| B15: nhãn logo không chứa chữ hiển thị | low | patch | `aria-label` "Xe hai bánh UEH, về trang mở đầu" |
| B16: móc kiểm thử `mapForTest` trong bản production | low | reject | Chỉ là tham chiếu trên phần tử DOM của chính lớp, không lộ dữ liệu; e2e chạy trên bản build |
| B17: chuỗi lặp, chú thích `queries.ts` | low | reject | Hai khối chữ thuộc hai trang khác nhau; chú thích đã nói rõ tùy chọn |
| B18: `countByType` loại xe lạ, `parked` không ghi chú | low | patch một phần | Ghi chú `parked`; loại xe lạ bị kiểu dữ liệu OpenAPI chặn |
| B19: trang đăng nhập tạm có thể bị coi là chưa làm | medium | defer | Màn đăng nhập thuộc epic xác thực; báo người làm đồ án để thống nhất cách trình |
| B1/V1: test chạm nền bấm trúng nút trên điện thoại | medium | patch | Bấm vùng trống trên thẻ, kiểm URL vẫn `/app`; thêm test nút đóng |
| V2: bộ lọc không kiểm chấm bị lọc | medium | patch | Bấm chỗ N-05 sau khi lọc xe đạp: không mở thẻ |
| V3: ghim P không có test | medium | patch | Unit `toMapStations`, e2e ghim theo nhãn đọc |
| V5: không kiểm cuộn ngược khỏi lớp bản đồ | medium | patch | Lăn chuột ngược: trang cuộn lên, lớp mờ, thẻ đóng |
| V6: nút "Thử lại" không được bấm | low | patch | Bấm, bản đồ hồi phục |
| B7: test làm mới không đo chu kỳ | low | patch | Khoảng cách hai lần gọi < 10,8 giây |
| B8/E15: khổ dọc nhịp 6 không bấm chấm được | medium | defer | Cơ sở N nằm dưới bảng trượt; cần thu gọn bảng khi chạm bản đồ |
| T1 dòng ghi nguồn đè nút chính thẻ xe | medium | patch | Thẻ xe `/app` z-10 trên điều khiển MapLibre |
| T2 ghim P đè vòng xe và vòng chọn | medium | patch | Ghim nhấc theo bán kính bãi đổi ra px theo mức phóng (`radiusM` từ API) |
| T3 nhịp 6 Cơ sở N sát mép đáy, nhãn che chấm | medium | patch | Khung cuối lùi xa và dời lên (N từ khoảng 98% lên 82% chiều cao); nhãn Cơ sở ẩn khi lớp bản đồ hiện |
| T4 đường cắt cứng mép tây lớp bản đồ | medium | patch | Mặt nạ ảnh canvas mờ dần 470–620 px (dự án cấm gradient CSS lớn) |
| T5 cột mốc teal và vòng bạc hà | low | patch một phần | Cột mốc giữ: người làm đồ án chọn "cột mốc 3D có biển tên" ngày 29/11; vòng N chỉ hiện khi xe đã rời trường |
| T6 nhãn "CƠ SỞ B" chui dưới thanh trên | medium | patch | Ẩn nhãn khi điểm neo < 150 px, khổ dọc ẩn trong vùng chữ |
| T7 giá xuống hàng dấu treo | low | patch | Giá hai dòng: mở khóa / mỗi phút · mỗi km |
| T8 thứ bậc đầu thẻ ngược NT-02 | low | patch | Mã xe là tiêu đề display, Loại xe nhãn mono |
| T9 viên thuốc logo thừa đuôi ở 390 | low | patch | `pr-1.5 sm:pr-5` |
| T10 logo khác nhau hai trang | low | patch | `components/BrandMark.tsx` dùng chung, màu theo token |
| T11 thanh trên `/app` lệch đáy | low | patch | `md:items-center` |
| T12 bộ lọc cụt ở 390 | low | patch | Số xe ẩn hiển thị dưới sm (vẫn đọc được), đệm px-3 |
| T13 tên bãi lệch 2 px | low | patch | Ghim bảng nhịp 6 rộng cố định 58 px |
| T14 kẻ bảng giá gãy bậc | low | patch | Bỏ flex trên ô bảng, bọc span |
| T15 nhãn địa danh dày ở u = 1 | low | defer | Cần danh sách id lớp nhãn của kiểu bản đồ; làm cùng việc làm sạch bản đồ |
| T16 thẻ xe đạp điện bị điện thoại che, xe phóng quá to đoạn đầu | low | patch một phần | Thẻ hiện từ u 0,884 (sau khi điện thoại rời); cỡ xe giữ (đã duyệt 29/11) |
| T17 một phần ba trên trống ở 390 u 0,945 | low | defer | Khung khổ dọc nhịp 5b, làm ở 14.8 |
| T18 bảng trượt 390 quá to | low | defer | Gộp với việc thu gọn bảng khi chạm bản đồ (B8) |
| T19 nhịp 5a chưa kể nhiều xe | low | defer | Ghim P phẳng HTML ở 5a, ưu tiên thấp |
| T20 trang đăng nhập tạm thiếu logo | low | defer | Gộp với màn đăng nhập thật (B19) |


| T1 dòng ghi nguồn đè nút chính thẻ xe | medium | patch | Thẻ xe `/app` z-10 trên điều khiển MapLibre |
| T2 ghim P đè vòng xe và vòng chọn | medium | patch | Ghim nhấc theo bán kính bãi đổi ra px theo mức phóng (`radiusM` từ API) |
| T3 nhịp 6 Cơ sở N sát mép đáy, nhãn che chấm | medium | patch | Khung cuối lùi xa và dời lên (N từ khoảng 98% lên 82% chiều cao); nhãn Cơ sở ẩn khi lớp bản đồ hiện |
| T4 đường cắt cứng mép tây lớp bản đồ | medium | patch | Mặt nạ ảnh canvas mờ dần 470–620 px (dự án cấm gradient CSS lớn) |
| T5 cột mốc teal và vòng bạc hà | low | patch một phần | Cột mốc giữ: người làm đồ án chọn "cột mốc 3D có biển tên" ngày 29/11; vòng N chỉ hiện khi xe đã rời trường |
| T6 nhãn "CƠ SỞ B" chui dưới thanh trên | medium | patch | Ẩn nhãn khi điểm neo < 150 px, khổ dọc ẩn trong vùng chữ |
| T7 giá xuống hàng dấu treo | low | patch | Giá hai dòng: mở khóa / mỗi phút · mỗi km |
| T8 thứ bậc đầu thẻ ngược NT-02 | low | patch | Mã xe là tiêu đề display, Loại xe nhãn mono |
| T9 viên thuốc logo thừa đuôi ở 390 | low | patch | `pr-1.5 sm:pr-5` |
| T10 logo khác nhau hai trang | low | patch | `components/BrandMark.tsx` dùng chung, màu theo token |
| T11 thanh trên `/app` lệch đáy | low | patch | `md:items-center` |
| T12 bộ lọc cụt ở 390 | low | patch | Số xe ẩn hiển thị dưới sm (vẫn đọc được), đệm px-3 |
| T13 tên bãi lệch 2 px | low | patch | Ghim bảng nhịp 6 rộng cố định 58 px |
| T14 kẻ bảng giá gãy bậc | low | patch | Bỏ flex trên ô bảng, bọc span |
| T15 nhãn địa danh dày ở u = 1 | low | defer | Cần danh sách id lớp nhãn của kiểu bản đồ; làm cùng việc làm sạch bản đồ |
| T16 thẻ xe đạp điện bị điện thoại che, xe phóng quá to đoạn đầu | low | patch một phần | Thẻ hiện từ u 0,884 (sau khi điện thoại rời); cỡ xe giữ (đã duyệt 29/11) |
| T17 một phần ba trên trống ở 390 u 0,945 | low | defer | Khung khổ dọc nhịp 5b, làm ở 14.8 |
| T18 bảng trượt 390 quá to | low | defer | Gộp với việc thu gọn bảng khi chạm bản đồ (B8) |
| T19 nhịp 5a chưa kể nhiều xe | low | defer | Ghim P phẳng HTML ở 5a, ưu tiên thấp |
| T20 trang đăng nhập tạm thiếu logo | low | defer | Gộp với màn đăng nhập thật (B19) |

## Spec Change Log

## Design Notes

Khung cuối: máy ở nhịp 6 nhìn thẳng xuống, bắc lên trên, trường nhìn rất hẹp (gần chiếu song song), nên bản đồ Mercator khớp gần tuyệt đối với mặt phẳng ENU trong phạm vi chục km. Tính lúc chạy, không gõ số tay: bắn tia từ tâm màn xuống y = 0 → `sceneToGeo` → tâm MapLibre; khoảng cách cảnh giữa hai tia cách nhau N px → mét mỗi px → zoom = log2(chu vi × cos(vĩ độ) / (512 × m/px)).

## Verification

**Commands:**
- `npm run lint && npx vitest run` (trong `web`) -- expected: thoát 0.
- `npm run e2e` (trong `web`) -- expected: thoát 0.

**Manual checks:**
- Chụp `SHOOT_LANDING=1 SHOOT_U="0.835,0.9,0.97,1"` hai khổ và `/app` hai khổ; so khung 3D và lớp bản đồ ở u = 1.
