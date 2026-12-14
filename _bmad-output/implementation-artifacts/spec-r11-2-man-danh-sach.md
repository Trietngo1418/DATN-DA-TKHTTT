# Spec R11.2: Các màn danh sách quản trị theo luật bố cục

Nguồn: `_bmad-output/planning-artifacts/research/dashboard-layout-2026-12-14.md`, mục R11.2. Đợt quản trị 3.

## Intent

Các màn danh sách đang lệch nhau. Số đếm khi nằm trên thanh công cụ, khi nằm cuối thanh lọc, và đều là chữ mono. Hàng cao 57 ở màn này, 43 ở màn kia. Ô ngày hiện theo kiểu Mỹ mm/dd/yyyy. Trang rỗng chỉ có một dòng 14px trong một thẻ trắng lớn. Đợt này đưa mọi màn danh sách về chung một khung.

## Tasks

- [x] Bộ khung chung trong `routes/admin/ui.tsx`:
  - `ListCard`: một thẻ kéo tới đáy màn, cao tối thiểu 240.
  - `ListFilters`: thanh lọc cao 40, số đếm ở cuối thanh, chữ thường 14.
  - `ListBody`: bảng cuộn được, đầu bảng dính trên. Khi rỗng vẫn giữ đầu cột, giữa thẻ là câu 20px kèm một lối đi tiếp (`ListEmpty`).
  - `ListPager`: phân trang ở góc dưới phải, nằm trong thẻ, chữ "Trang 1/3" 14px.
  - `rowClass` cho hàng cao 44, `personRowClass` cho hàng cao 56.
  - `filterInputClass` cho ô nhập cao 40. `FilterSelect` cũng cao 40.
- [x] `DateField`: ô ngày gõ theo dd/mm/yyyy, tự chèn dấu "/". Giá trị ra vào vẫn là ISO như URL và API. Gõ dở rồi rời ô thì ô báo sai. Hàm thuần nằm ở `dateInput.ts`, có test.
- [x] Danh sách xe:
  - Mã xe đổi sang chữ 14 đậm, không dùng mono 12.
  - Dấu "Xe thật" thành chip.
  - Bỏ chú thích 12px "Lọc theo pin thì không tính xe đạp".
  - Trang rỗng có nút "Bỏ lọc".
- [x] Danh sách chuyến:
  - Số đếm chuyển từ thanh công cụ xuống cuối thanh lọc.
  - Ô ngày theo dd/mm.
  - Mỗi ô một dòng: xe ghi "N-22 · Xe đạp điện", bỏ dòng loại người thuê. Hàng cao 44.
- [x] Người thuê:
  - Cột đầu là người, họ tên ở trên, email ở dưới, hàng cao 56. Bỏ cột email riêng.
  - Ô tìm cao 40, nhãn chỉ dành cho trình đọc màn hình.
- [x] Nhật ký thao tác: ô ngày cũng đổi sang `DateField`.
- [x] Báo hỏng, khiếu nại: danh sách tách khỏi chi tiết, dùng cùng bộ khung. Phần này nằm trong commit R11.3.

## Acceptance Criteria

- Ở 1366×768 và 1440×900, mỗi màn danh sách là một thẻ kéo tới đáy màn.
- Số đếm nằm cuối thanh lọc, chữ thường 14. Phân trang nằm trong thẻ, ở góc dưới phải.
- Cùng một trang, mọi hàng cao bằng nhau: 44, hoặc 56 khi cột đầu là người.
- Lọc ra rỗng thì đầu cột vẫn còn, giữa thẻ có câu 20px và nút "Bỏ lọc".
- Ô ngày hiện "01/12/2026", không hiện "12/01/2026".

## Verification

- `dateInput.test.ts`. Chạy `tsc`, `biome`, `vitest`, `lint-copy`.
- Ảnh `after/xe`, `after/chuyen` (lọc từ 01/12/2026), `after/nguoi-thue`, `after/xe-rong` ở 1366 và 1440.

## Hoãn

- Danh sách chuyến vẫn hiện email vì API `StaffTripRow` không có họ tên. Muốn hiện họ tên thì phải thêm trường trong mô-đun trips, việc này cần phiên chính chốt.
