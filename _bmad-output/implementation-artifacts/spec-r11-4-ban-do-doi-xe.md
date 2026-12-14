# Spec R11.4: Bản đồ đội xe theo luật bố cục

Nguồn: `_bmad-output/planning-artifacts/research/dashboard-layout-2026-12-14.md` (R1–R11, mục R11.4 và khung đề xuất 1366×768), đợt quản trị 3, phần soát thẩm mỹ của phiên chính cùng ngày.

## Intent

Màn `/admin` có ba panel ba bề rộng nằm ở ba góc. Đội xe được đếm ở ba chỗ, theo ba cách. Hai số display cũng tranh nhau làm điểm nhấn. Đợt này xếp mọi panel thành một cột bên trái. Mỗi con số chỉ hiện ở một chỗ. Cả màn chỉ còn một số display, dành cho việc gấp nhất.

## Tasks

- [x] `FleetMap.tsx` dùng một cột panel bên trái: `absolute top-4 bottom-4 left-4 w-[340px]`, các panel cách nhau 16, đệm 16. Cột chứa Tình hình, Hàng việc, ghi chú tải hoặc lỗi và chú giải. Chú giải bám đáy bằng `mt-auto`.
- [x] Nút phóng to, thu nhỏ đặt ở góc dưới phải (`controlsClassName="bottom-10 right-4"`). Panel Xe và panel bãi vẫn mở ở góc trên phải.
- [x] `MapView.tsx` có thêm prop tùy chọn `fitPadding`. Chỗ gọi cũ không truyền prop này nên vẫn dùng padding 48 như trước. Bản đồ đội xe truyền `{ left: 372, top: 48, right: 64, bottom: 48 }`.
- [x] Gộp PeakBlock vào panel Tình hình (`peakData.situation`). Panel chỉ có một số display cho việc gấp nhất và tối đa 2 dòng tiếp theo, xếp theo thứ tự cảnh báo, việc cần làm rồi cao điểm. Tên bãi thiếu xe nằm trong câu chính. Xóa `PeakBlock.tsx`.
- [x] Câu dẫn K1 không còn lặp số theo trạng thái, ví dụ "Cần 34 xe dùng được, đang có 29. Phần lớn do xe đang bảo trì.".
- [x] Số theo Loại xe chỉ hiện trên chip. Hình của Loại xe chuyển vào chip qua `FilterOption.icon` (tùy chọn). Số theo trạng thái chỉ hiện trong chú giải.
- [x] Chú giải là một thẻ cùng khuôn với các panel khác: tiêu đề 16 semibold, 6 trạng thái xếp 2 cột, chữ 14. Bỏ nhãn mono "TRẠNG THÁI XE" và dòng "HÌNH: …".
- [x] Hàng việc hiện tối đa 3 việc và chỉ những việc hiện trọn trong cột. Ở 1366×768, cột còn chỗ cho 1 việc. Phần còn lại dẫn sang danh sách cảnh báo bằng câu "Còn N việc, mở danh sách cảnh báo". Phần trễ hạn đứng đầu dòng phụ.
- [x] `TaskRow`: dòng việc tối đa 2 dòng. Dòng phụ chữ 14, một dòng, cắt bằng "…" theo R7.
- [x] `AdminToolbar`: dòng trạng thái đổi từ mono 11 in hoa sang chữ thường 14 (luật chữ: mono chỉ cho đầu cột và chip). Đổi luôn cho mọi màn dùng thanh công cụ.
- [x] Chip "Tất cả loại" rút thành "Tất cả", trạng thái thành "Trực tiếp 21:05:24" để thanh công cụ 1366 nằm trên một hàng.

## Acceptance Criteria

- Ở 1366×768 và 1440×900, mọi panel nằm trong một cột bên trái rộng 340, không có panel nào ở góc phải. Xe khi vừa mở màn không nằm dưới cột panel.
- Cả màn chỉ có một số display. Không con số nào hiện ở hai chỗ.
- Không có dòng việc nào bị cắt dở theo chiều dọc. Số "Còn N việc" khớp với số việc chưa hiện.
- Ở cảnh 3D, cột panel không che thanh camera ở đáy.
- Thanh công cụ ở 1366 nằm trên một hàng khi luồng trực tiếp đang chạy.

## Verification

- `npx tsc -b`, `npx biome check src`, `npx vitest run` (67 file, 416 test), `node scripts/lint-copy.mjs src/copy` (0 lỗi).
- `peakData.test.ts` có thêm 3 test cho khối Tình hình. `monitorData.test.ts` đã cập nhật theo câu dẫn mới.
- Ảnh chụp 1366×768, 1440×900, cảnh 3D ở 1366, và bài nheo mắt (ảnh làm mờ): chỉ còn một điểm nhấn đỏ "THIẾU 5 XE", cụm xe nằm bên phải cột panel.

## Hoãn

- Khi luồng trực tiếp rớt, thanh công cụ hiện "Làm mới 10 giây · …". Câu này dài hơn nên ở 1366 thanh công cụ xuống hai hàng. Chấp nhận vì chỉ xảy ra khi SSE hỏng.
