# Spec R11.5: Các màn công cụ quản trị chia 8/4

Nguồn: `_bmad-output/planning-artifacts/research/dashboard-layout-2026-12-14.md`, mục R11.5. Thuộc đợt quản trị 3.

## Intent

Bốn màn công cụ đang chia cột theo bốn kiểu: `1fr + 380`, `1fr + 340`, lưới ba cột 4/4/4, thẻ cao theo nội dung. Hệ quả là các khoảng hở khác nhau:

- Trình giả lập: cột phải hở chừng 300px, ba ô số 0 xếp thành hàng.
- Bảng giá: thẻ bảng và thẻ biểu mẫu cao lệch nhau, ô "Hiệu lực từ" hiện ngày kiểu Mỹ (mm/dd/yyyy, giờ AM/PM).
- Cấu hình: nút lưu nằm trên một thanh riêng ở đáy màn.

Đợt này đưa cả bốn màn về một mẫu: khối chính 8 cột, thẻ phụ 4 cột cao bằng khối chính, nút bám đáy thẻ phụ.

## Tasks

- [x] Trình giả lập (QT-30):
  - Thẻ "Gửi kịch bản" chiếm 8 cột. Cột phải 4 cột gồm Máy giả lập, Kịch bản đang chạy và Đã gửi trong phiên này. Thẻ cuối giãn tới đáy, không còn khoảng hở.
  - Ba ô số (xe ảo, đang nối, đang chạy) gom thành một câu 14px. Khi chưa có xe thì câu là "Chưa có xe ảo nào nối vào.".
  - Mô tả "Chạy theo tuyến" nói rõ xe không có chuyến sẽ bị báo "chạy khi không có chuyến". Khi đã chọn xe, câu nói riêng cho xe đó:
    - Xe không trong chuyến: sẽ bị báo.
    - Xe đang trong chuyến hoặc đang bảo trì: không bị báo.
    - Luật lấy từ `fleet/alerts.check_on_ingest`, gói trong hàm `routeOpensAlert`, có test.
  - Câu demo 13px dưới thanh công cụ chuyển vào phần phụ của tiêu đề thẻ. Mã xe bỏ mono. Chữ 12/13 nâng lên 14.
- [x] Cấu hình (QT-29):
  - Sáu nhóm xếp hai cột trong khối 8 cột và cuộn riêng.
  - Thẻ phụ 4 cột "Thay đổi chưa lưu" liệt kê từng ô đã đổi, dạng "10 phút → 12 phút". Ô sai tô đỏ. Hai nút Bỏ thay đổi và Lưu cấu hình bám đáy thẻ.
  - Ghi chú nhóm rút còn một dòng 14px.
  - Hàm `changedItems` có test.
- [x] Bãi xe và Vùng (QT-19, QT-20):
  - Bản đồ chiếm 8 cột, thẻ danh sách hoặc biểu mẫu 4 cột, cao bằng nhau.
  - Nút "Thêm bãi xe", "Vẽ vùng cấm đỗ" và nút lưu của biểu mẫu bám đáy thẻ.
  - Thẻ vùng còn một tiêu đề 20px ("Vùng ở cơ sở này"). Hai nhóm hoạt động và cấm đỗ dùng đầu nhóm 16px.
  - Bộ đếm đỉnh bỏ mono. Chữ 12/13 nâng lên 14.
- [x] Bảng giá (QT-21):
  - Bảng chiếm 8 cột, biểu mẫu 4 cột cao bằng bảng, nút bám đáy.
  - Nhân viên vận hành xem bảng 12 cột.
  - Hàng cao 44: ô hành động đệm 2px.
  - Ô "Hiệu lực từ" tách thành ngày dd/mm/yyyy (tự chèn "/") và giờ 24 giờ hh:mm (tự chèn ":").
  - Lỗi dạng ngày giờ báo "Nhập ngày dd/mm/yyyy và giờ hh:mm." ngay tại ô. Lỗi 422 hoặc 409 của API vẫn gắn vào `effective_from`.
  - Có hàm `typedTime`, `timeOf` và `effectiveFields`, kèm test.

## Acceptance Criteria

- Bốn màn dùng `grid grid-cols-12 gap-4`, chia `col-span-8` và `col-span-4`. Thẻ phụ cao bằng khối chính ở cả 1366×768 và 1440×900.
- Trình giả lập ở 1366×768: thẻ gửi vừa khít, không cuộn (scrollHeight 688 bằng clientHeight 688). Cột phải không hở.
- Không còn `font-mono` trên tiêu đề hay mã xe ở các màn này. Mono 11 chỉ còn ở đầu cột bảng và chip trạng thái dòng giá. Không còn chữ 12 hay 13px.
- Ô ngày ở Bảng giá không còn hiện kiểu Mỹ. Gõ "31/02/2026" thì báo lỗi tại ô.

## Verification

- Chạy `tsc -b`: sạch.
- Chạy `biome check src`: chỉ còn 3 cảnh báo cũ (lib/account.ts, landing hud.css).
- Chạy `vitest`: 68 tệp, 422 test đạt.
- Chạy `node scripts/lint-copy.mjs src/copy`: 0 lỗi.
- Ảnh trước, sau ở 1366 và 1440, đặt ở `C:/Users/ngotr/AppData/Local/Temp/claude/s/766389021386/scratchpad/agent-a064/shots/before|after/`:
  - Các màn: `gia-lap`, `cau-hinh`, `bai-xe`, `vung`, `bang-gia`.
  - Thêm các ảnh trạng thái: `gia-lap-xe` (đã chọn xe), `cau-hinh-doi` (có ô sai), `bang-gia-loi` (ngày sai), `bang-gia-nv` (Nhân viên vận hành).
- Bài nheo mắt (làm mờ) ở 1366: mỗi màn chỉ còn một điểm nhấn, là nút chính hoặc ô đang chọn.

## Hoãn

- Cảnh báo "chạy khi không có chuyến" chưa thử đầu cuối với máy giả lập. CSDL nháp không chạy máy giả lập và không có MQTT. Phần thử này để phiên chính làm khi chạy demo.
