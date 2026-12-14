# Spec 5.7 (giao diện): Hàng việc và dải số giám sát

## Intent

Nhân viên vận hành mở bản đồ đội xe là thấy ngay việc gì phải làm trước: dải số góc trên trái nói Cơ sở đang xem thiếu bao nhiêu xe, bãi nào hết xe bao lâu, việc nào quá hạn; hàng việc góc trên phải liệt kê Cảnh báo, Báo hỏng, Cờ chờ xét với tuổi và hạn. Backend (`GET /staff/work-queue`, `GET /staff/monitor-strip`) đã xong ở 612806f; phần này chỉ dựng giao diện.

Áp luật trình bày của nghiên cứu KPI (mục 3): số trong ngưỡng không tô màu, không ô lớn; dòng đỏ, vàng ghi thẳng phần chênh, nêu tên xe hay bãi tệ nhất và việc cần làm; không có gì thì một câu yên tâm. Vì vậy dải số không dựng ba ô số 40px như mockup mà là một bảng nổi gồm các câu cần làm cộng một dòng nhỏ gom các số đang ổn.

## Tasks

- [x] `fleet/monitorData.ts` (hàm thuần, có test): `stripView` dựng dòng cần làm và dòng số ổn; `workWhat`, `workDetail`, `workChip`, `workTarget`, `splitByCampus`, `span`.
  - K1 (Cơ sở đang xem): đủ mức cần thì ghi nhỏ "35/37 xe dùng được"; thiếu thì vàng, dưới 85% thì đỏ: "Thiếu 3 xe dùng được (31/37, cần 34) · 3 xe mất kết nối" (nêu trạng thái làm thiếu nhiều xe nhất), bấm mở danh sách Xe lọc đúng trạng thái đó.
  - K2 (bãi hết xe lâu nhất toàn hệ thống): dưới mốc thì ghi nhỏ; vàng ghi thời gian còn lại tới mốc đỏ "chuyển xe tới trong 20 phút"; đỏ "chuyển xe tới ngay"; bãi ở Cơ sở khác thì kèm tên Cơ sở; thêm số bãi khác cũng hết xe. Bấm mở panel bãi (đổi Cơ sở nếu cần). Mốc 30/60 phút trong cao điểm, 120 ngoài cao điểm khớp `reports/monitor.py`.
  - Việc quá hạn (Cơ sở đang xem): nêu việc trễ nhất và phần trễ so với hạn (không phải tuổi): "2 việc quá hạn · trễ nhất ảnh trả xe N-29 chờ xét, quá 2 giờ 45"; bấm mở đúng chỗ xử lý. Cơ sở khác có việc quá hạn thì thêm dòng "Cơ sở A có 1 việc quá hạn · mở để xem", bấm đổi Cơ sở.
  - Thời lượng: dưới 1 giờ theo phút, dưới 2 ngày theo giờ ("2 giờ 10"), còn lại theo ngày.
- [x] `fleet/MonitorStrip.tsx`: bảng nổi "Cơ sở N lúc này", dòng đỏ trước vàng, chấm màu chỉ ở dòng cần làm.
- [x] `fleet/WorkQueue.tsx`: bảng nổi "Hàng việc · n" dùng linh kiện `TaskRow` (chấm theo trạng thái Xe, việc, dòng phụ "bãi · chờ 2 giờ 10 · nhận trong 3 phút / còn 45 phút / quá hạn 10 phút (đỏ) · người nhận", chip). Chip đỏ chỉ khi quá hạn hoặc Xe chạy khi không có chuyến, ra khỏi vùng mà chưa ai nhận; còn lại chip xám (Mới, Đang xử lý, Chờ xét). Lọc theo Cơ sở đang xem ở máy (API không có tham số lọc), giữ thứ tự của API; chân bảng có "Mở danh sách cảnh báo" và số việc ở Cơ sở khác (bấm đổi Cơ sở). Rỗng: "Không có việc nào chờ ở Cơ sở N." Thu gọn được.
  - Bấm dòng Cảnh báo, Báo hỏng: mở panel Xe (đổi Cơ sở, bỏ lọc Loại xe nếu đang che Xe; cảnh 3D thì bay tới). Dòng Cờ: mở trang Chuyến QT-12, nơi có nút xét.
- [x] `fleet/monitorQueries.ts`: hàng việc dưới khóa `["staff","alerts",…]` nên sự kiện SSE Cảnh báo làm mới luôn, hỏi lại 30 giây; dải số dùng chung khóa với panel bãi.
- [x] `FleetMap.tsx` chỉ thêm import và JSX: khung `flex-col gap-2` góc trên trái `z-20` (khối "Trước cao điểm" xếp tiếp bên dưới), hàng việc góc trên phải `z-20` ẩn khi panel Xe hay panel bãi đang mở; hiện ở cả 2D và 3D; thông báo nổi lên `z-30` để không bị che. Hàm `focusVehicle` gộp từ trình xử lý thông báo nổi để hàng việc, dải số, thông báo nổi dùng chung.
- [x] Dữ liệu mẫu `seed/trips.py`: Cờ chờ xét cũ hơn ngày cuối của kỳ coi như đã xét (hạn K3 là 24 giờ), để hàng việc không còn hàng chục Cờ quá hạn cả tháng.

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Hàng việc góc phải: chấm, mã xe, việc, vị trí, tuổi / hạn, người nhận, chip; thứ tự gấp, quá hạn, tuổi; bấm dòng mở Xe | `monitorData.test.ts` (dòng phụ, chip, chỗ xử lý, lọc Cơ sở); ảnh `mon` 1440×900, 1366×768, 1280×800; `mon-pick`: bấm "N-21 mất kết nối" mở panel N-21, hàng việc ẩn |
| Dải số: K1 "33/37 · cần ít nhất 34" đỏ dưới 85%; K2 bãi hết xe lâu nhất, vàng từ 30, đỏ từ 60 phút trong cao điểm; việc quá hạn và việc cũ nhất; mỗi ô bấm được | `monitorData.test.ts` (K1 đỏ, vàng, nguyên nhân; K2 vàng, đỏ, ổn, Cơ sở khác; quá hạn một, nhiều, Cơ sở khác; đỏ trước vàng); dữ liệu nháp: N có 31/37 dùng được, cần 34 → dòng đỏ "Thiếu 3 xe" (khớp tính tay: 37 × 0,9 = 33,3 → 34; 31 < 37 × 0,85 = 31,45) |
| Luật KPI: số ổn không màu, có câu yên tâm | Ảnh `mon-a`: Cơ sở A đủ 7/7 ghi nhỏ, chỉ còn dòng đỏ chuyển sang Cơ sở N; test "mọi số trong ngưỡng" |
| Cảnh 3D, không che chú thích và nút thu phóng, thanh camera | Ảnh `mon-3d` 1440×900, `mon-fold` 1280×800 (thu gọn) |

## Verification

- Web: `npx tsc -b`, `npx vitest run` → 349 đạt (`fleet/monitorData.test.ts` 13 test), `npx biome check src`, `npm run lint:copy` 0 lỗi.
- Backend: `pytest -q` → 457 đạt (chỉ đổi dữ liệu mẫu).

## Hoãn

- Ô số lớn kiểu mockup (40px) không dựng, theo luật KPI; nếu giám đốc thẩm mỹ muốn giữ ba ô thì đổi ở `MonitorStrip.tsx`, dữ liệu giữ nguyên.
- K2 dựa vào `vehicle_status_history`; CSDL mẫu không có bãi hết xe nên K2 mới kiểm bằng test, chưa thấy dòng đỏ, vàng trên bản chạy thật.
- CSDL đã nạp `seed-trips` trước khi sửa vẫn còn Cờ chờ xét cũ: chạy lại seed không sửa dòng cũ; cần xóa chuyến mẫu rồi nạp lại, hoặc xét tay.
