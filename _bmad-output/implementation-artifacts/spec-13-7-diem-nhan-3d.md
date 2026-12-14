---
title: 'Story 13.7: điểm nhấn 3D trong app người thuê (thẻ xe, đang mở khóa, kết thúc chuyến)'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '8ae7408'
---

## Intent

Ba chỗ trong app người thuê có chiếc xe 3D đúng Loại xe (UX-DR11): thẻ xe, màn Đang mở khóa (chốt
khóa bánh nhấc, dải đèn đỏ sang bạc hà khi xe mở) và màn Kết thúc chuyến (xe đã khóa). Dùng lại GLB
có sẵn trong `web/public/models` (AD-28, cùng bộ với trang mở đầu): `scooter-n05.glb`,
`ebike-mid.glb`, `bike-mid.glb`; cả ba đều có nút `wheel_lock_pin` và hai xe điện có `light_strip`.
Không dựng mô hình mới, không sửa `web/src/three/**` hay `tools/models/**` (chỉ dùng `useGlb`).

## Tasks

- [x] `Vehicle3D` (khung xám bo 16, bóng mềm dưới bánh): ảnh tĩnh hiện ngay, khung 3D nạp lười
      (`Vehicle3DCanvas`, React.lazy) rồi hiện đè khi đã vẽ khung đầu. Không WebGL, nạp chunk hỏng,
      GLB hỏng hay khung 3D lỗi khi dựng (error boundary) thì giữ ảnh tĩnh. Cả khung `aria-hidden`.
- [x] `Vehicle3DCanvas`: chuẩn hóa xe cao 1 đơn vị, máy quay ngẩng 14°, khoảng cách theo tỉ lệ khung
      (`fitDistance`) để xe xoay trọn trong khung; xoay 0,32 rad/giây; `unlocked` nhấc chốt 3 cm
      và đổi dải đèn trong 0,4 giây. Giảm chuyển động: xe đứng yên ở góc ba phần tư,
      `frameloop="demand"`, đổi trạng thái tức thì (UX-DR26).
- [x] Ảnh tĩnh `web/public/images/xe/{e_scooter,e_bike,bike}.webp` (16–55 KB) chụp bằng script từ
      chính khung 3D (giảm chuyển động, nền trong suốt), không tải ảnh ngoài.
- [x] Thẻ xe: `VehicleCard` thêm prop tùy chọn `visual` (trang mở đầu không truyền nên không đổi);
      bản đồ `/app` truyền khung cao 96px (điện thoại), 128px (từ md). Bản đồ đã có dữ liệu thì nạp sẵn
      chunk 3D lúc máy rảnh (`prefetchVehicle3D`, bỏ qua khi tiết kiệm dữ liệu hay không WebGL).
- [x] Đang mở khóa: `StatusScreen` thêm prop `visual`; xe 3D cao 176/208px, vòng chờ nhỏ ở góc, xe mở
      thì dấu tích bạc hà, chốt nhấc, màn giữ 1,2 giây rồi sang màn Chuyến; câu "chờ tới 30 giây" chỉ
      hiện khi còn chờ. Loại xe lấy từ `GET /public/vehicles/{code}` (đã có trong bộ nhớ đệm từ thẻ xe).
- [x] Kết thúc chuyến: khung xe đã khóa (dải đèn đỏ) cao 96/112px trên đầu màn.
- [x] Test: GLB và ảnh tĩnh của mỗi Loại xe có thật; `fitDistance` theo khung rộng và khung vuông.

## Acceptance Criteria

- Given thẻ xe, màn Đang mở khóa, màn Kết thúc chuyến ở 360 px, then đúng GLB của Loại xe, xoay chậm;
  mở khóa thành công thì chốt nhấc, dải đèn sang bạc hà.
- Given bật giảm chuyển động, then xe đứng yên. Given máy không có WebGL, then ảnh tĩnh của xe.
- Given mở thẻ xe, then ảnh tĩnh hiện ngay (đo trên bản build: 7–540 ms), màn không chờ 3D.

## Verification

- Đo trên bản build (`vite preview`, 360×780): mở thẳng thẻ xe, mạng thường: 3D sau 1,0–1,7 s.
  Luồng thật (mở bản đồ, 5 giây sau chạm xe) với 4G chậm (9 Mbit/s, trễ 150 ms) và CPU chậm 4 lần:
  ảnh tĩnh ≤ 0,1 s; 3D sau 1,9 s (xe đạp điện, xe đạp) và 3,2 s (scooter, GLB đầy đủ 960 KB).
- Không WebGL (`--disable-3d-apis`): `data-vehicle3d="still"`, không có canvas, ảnh tĩnh sau 0,3 s.
- `npx vitest run` 407 passed; `npx tsc -b`, `npx biome check src`, `npm run lint:copy` 0 lỗi;
  Playwright e2e 60 passed, 2 skipped. Precache PWA không đổi (chunk `*Canvas*` nằm ngoài vỏ app).
- Ảnh: `shots/13-7-3d/` — thẻ xe ba Loại xe, đang mở khóa, đã mở khóa, kết thúc chuyến ở 390 và
  1440; `the-xe-khong-webgl-390`.

## Hoãn

- Scooter chưa có bản GLB vừa (chỉ có bản đầy đủ 56 nghìn tam giác và bản LOD 1,4 nghìn tam giác quá
  thô cho khung lớn): trên 4G chậm khung 3D của scooter tới sau khoảng 3 giây (ảnh tĩnh vẫn hiện ngay).
  Cần `scooter-mid.glb` từ `tools/models` (ngoài phạm vi agent này).
- Nhãn mã xe in trên mô hình là mã cố định của GLB (N-05, N-12, N-08), không theo xe đang xem; khung
  nhỏ không đọc được chữ đó.
- Lượt review của giám đốc thẩm mỹ (AC thứ hai) thuộc phiên chính.
