# Spec: Luật chữ R6, R8 cho các màn quản trị còn lại

Nguồn: `_bmad-output/planning-artifacts/research/dashboard-layout-2026-12-14.md`, mục R6, R7, R8 và R11.2. Thuộc đợt quản trị 3, việc 5.

## Intent

Sau bốn việc bố cục, vài màn vẫn còn lỗi chữ:

- Nhãn mono đứng trên tiêu đề: "BÃI XE" và loại xe ở đầu panel bản đồ. Đầu mục "CẢNH BÁO CHƯA XỬ LÝ" cũng là mono.
- Chữ 12 và 13px còn ở panel xe, panel bãi, Cảnh báo, Nhật ký thao tác, Tài khoản nhân viên và hộp thoại xe.
- Chú thích nhỏ ở chân thẻ Nhật ký: "Nhật ký chỉ để xem…".
- Cảnh báo và Nhật ký chưa theo khung danh sách R11.2:
  - Thanh lọc có nhãn trên ô.
  - Số đếm mono in hoa.
  - Phân trang tự dựng.
  - Hàng cao 57 đến 80.

## Tasks

- [x] Cảnh báo (QT-03) dùng khung danh sách R11.2: `ListCard`, `ListFilters`, `ListBody`, `ListEmpty`, `ListPager`.
  - Thanh lọc gồm nút Chưa xử lý / Đã xử lý / Tất cả, loại cảnh báo, xe và số đếm cuối thanh.
  - Mỗi ô một dòng, hàng cao 44. Cột Cảnh báo giãn hết phần còn lại và cắt bằng "…".
  - Vẫn đủ thời điểm từng lần đổi theo FR-27: mở lúc ở cột Mở lúc, nhận lúc cạnh người nhận, xử lý lúc cạnh chip trạng thái.
  - Cột việc tiếp theo không nhắc lại tên người đang xử lý. Câu mới: "Người khác đang xử lý".
  - Trang rỗng: câu 20px kèm lối sang bản đồ đội xe, hoặc nút Bỏ lọc.
- [x] Nhật ký thao tác (QT-28) dùng khung R11.2.
  - Lọc theo người và đối tượng bằng ô chọn cao 40. Lọc ngày bằng cặp ô dd/mm/yyyy "Từ … Đến …".
  - Khoảng ngày sai thì báo ngay trên thanh lọc, giữa thẻ hiện câu "Sửa khoảng ngày để xem nhật ký.".
  - Bỏ chú thích chân thẻ "Nhật ký chỉ để xem…": màn không có nút sửa hay xóa nào.
  - Mã đối tượng nằm cùng dòng với tên đối tượng, không còn mono.
  - Giá trị mã đổi sang chữ Việt: trạng thái tài khoản (Hoạt động, Vô hiệu…) và trạng thái vi phạm (Chưa xét, Đã xác nhận…).
  - `station_id` có nhãn "Bãi xe", mã rút còn 8 ký tự. Có test.
- [x] Panel bản đồ đội xe:
  - Bỏ nhãn mono đầu panel. Loại xe và "đang di chuyển" chuyển xuống dòng phụ 14px dưới mã xe.
  - Đầu mục "Cảnh báo chưa xử lý", "Phiếu báo hỏng" và "Xe đang ở bãi" là chữ 16 đậm.
  - Mọi chữ 12/13 trong panel nâng lên 14.
- [x] Hàng việc: theo dõi lại các panel cùng cột mỗi khi cột đổi con (MutationObserver). Panel dựng lại thành phần tử mới thì hàng việc vẫn đo lại, không để lộ nửa hàng cuối.
- [x] Tài khoản nhân viên và hộp thoại xe: chữ 12/13 nâng lên 14.
  - Đầu mục mono "QUYỀN TRUY CẬP" đổi thành 16 đậm.
  - Mã thiết bị bỏ mono. Khóa bí mật giữ mono vì để phân biệt ký tự, nhưng ở cỡ 14.
- [x] Câu ngôi thứ ba "Quản trị viên bấm Chạy lại" chỉ còn trong `copy/risk.ts` và `copy/behavior.ts`. Hai tệp đó do phiên chính giữ, đợt này không sửa.

## Acceptance Criteria

- Mono 11 trong các màn quản trị đã sửa chỉ còn ở ba chỗ:
  - Đầu cột bảng (`thClass`).
  - Chip, gồm chip trạng thái, chip trên bản đồ và nhãn "Bạn".
  - Ô nhập mã xe.
- Các màn đã sửa không còn `text-help`, `text-body-sm` hay `text-[13px]`.
- Cảnh báo và Nhật ký: thanh lọc cao 40, số đếm 14px ở cuối thanh, phân trang ở góc dưới phải trong thẻ. Trang rỗng giữ đầu cột.

## Verification

- `tsc -b` sạch.
- `biome check src` chỉ còn 3 cảnh báo cũ.
- `vitest`: 68 tệp, 423 test đạt.
- `lint-copy src/copy`: 0 lỗi.
- Ảnh trước và sau, ở thư mục `C:/Users/ngotr/AppData/Local/Temp/claude/s/766389021386/scratchpad/agent-a064/shots/`:
  - Trước: `before/canh-bao`, `before/nhat-ky`.
  - Sau: `after/canh-bao`, `canh-bao-mo`, `nhat-ky`, `nhat-ky-sai`, `map-xe` (panel xe), `map-bai` (panel bãi), `tai-khoan`, `xe-them`.

## Hoãn

- `fleet/FleetScene.tsx` còn nhãn mono 13px trên điểm bãi trong cảnh 3D. Nhãn đó đóng vai chip trên bản đồ nên chưa đổi. Nếu phiên chính muốn đổi thì phải soát lại độ nét chữ trong cảnh, theo luật chữ trong cảnh 3D.
- Chân thanh bên (Đổi mật khẩu · Đăng xuất 13px) và nhãn nhóm menu mono thuộc vỏ quản trị chung, không phải màn số liệu, nên giữ nguyên.
- `FloatingPanel` (linh kiện chung, story 1.8) vẫn có kiểu nhãn mono cho `title` và `aside`. Các màn quản trị không dùng hai prop này nữa. Linh kiện để nguyên vì trang `/dev/linh-kien` còn dùng.
