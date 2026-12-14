---
title: 'Story 14.16: Khổ dọc 390, đường lùi không WebGL, hiệu năng và phần cuộn thường; thay trang `/`'
type: 'feature'
created: '2026-12-15'
status: 'review'
baseline_commit: '367bc78'
route: 'dispatch'
review_loop_iteration: 1
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-14-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/kickoff-landing-epic-14.md'
---

## Intent

**Problem:** Trang mở đầu mới (`/mo-dau`) đã đủ 8 chương ở 14.15 nhưng chưa thay được trang `/`: khổ dọc chưa soát, máy không có WebGL chưa có đường lùi, chưa đo tải và FPS, chưa có phần cuộn thường (bảng giá, hỏi đáp, chân trang).

**Approach:**
- `index.tsx` chỉ dò WebGL (loại bộ dựng phần mềm như SwiftShader) rồi tải lười bản điện ảnh (`Film.tsx`). Trong lúc chờ gói, hiện ảnh chờ chương 0 khi trang mở vào chương 0. Không có WebGL, mô hình chương 0 tải hỏng hoặc cảnh lỗi khi dựng thì lùi về bản tĩnh (`Static.tsx`), không tải mô hình nào.
- Ảnh chờ `public/modau/poster-wide.webp` (65 KB) và `poster-tall.webp` (30 KB) chụp từ cảnh thật, chọn theo tỉ lệ màn bằng media query.
- Phần cuộn thường (`After.tsx`): bảng giá theo loại người thuê, hỏi đáp, chân trang, nguồn ảnh tham khảo tải khi mở. Thanh trên có dải nền khi ở phần cuộn thường và ở bản tĩnh.
- Thanh trên đứng đầu thứ tự tab. Khổ dọc có nút "Xem bản đồ xe" từ chương 1 tới 6, "Đăng nhập" ở chương 7 và phần cuộn thường.
- Nhảy tới Bảng giá hay Trợ giúp từ đầu phim thì giữ việc tải mô hình (không tải sa bàn cho phần không xem).
- Cảnh 3D ngừng vẽ khi bản đồ chương 7 phủ kín màn.
- Router: `/`, `/mo-dau` và đường dẫn lạ trỏ tới trang mới. Trang cũ chỉ còn ở `/dev/trang-cu` (bản dev). Các tệp của trang cũ mà trang mới còn dùng (`landing.css`, `hud.css`, `three/landing/chapter-assets.json`, `phoneMapView.ts`, `copy/landing.ts`) giữ nguyên.

## Đo

Đo ngày 15/12/2026 trên bản build, máy chủ tĩnh nén gzip như Caddy, Chromium có GPU.

**Lượt xem đầu** (`scratchpad/perf1416/firstload.mjs`, mở `/` với bộ nhớ đệm trống):

| Máy | Khung 3D đầu | Tải tới khung đầu | Sau 20 s |
|---|---|---|---|
| Laptop 1440 | 2,7 s | 3,33 MiB (JS 0,96, GLB 2,11) | 3,33 MiB |
| Điện thoại 390, 4G nhanh, CPU chậm 4 lần | 4,4 s | 2,55 MiB | 3,29 MiB |

Ngân sách lượt tải đầu 4 MiB: đạt. Ảnh chờ chương 0 hiện dưới 1 s.

**Từng chương** (`web/scripts/perf-modau.mjs`, mỗi chương một ngữ cảnh mới, mở thẳng `?c=<mã>`):

| Máy | Khung đầu | FPS |
|---|---|---|
| Laptop, chương 0–6 | 1,5–1,9 s | 60 |
| Điện thoại giả lập (CPU chậm 4 lần, 4G), chương 0–5 | 5,5–7,5 s | 13–36 |
| Điện thoại giả lập, chương 6 (sa bàn) | 13,9 s | |
| Chương 7 | | 0 (đúng thiết kế: bản đồ phủ kín, cảnh ngừng vẽ) |

Giả lập không làm chậm GPU. Cần đo lại trên điện thoại thật và laptop demo (`docs/demo/kiem-dien-thoai.md`).

## Kiểm

- `tsc -b` sạch; biome sạch (2 info có từ trước); `lint-copy` 0 lỗi.
- vitest 76 tệp, 470 test đạt.
- e2e 68 test: 63 đạt, 5 bỏ qua theo khổ. `e2e/landing.spec.ts` viết lại cho trang mới (đường lùi, mốc URL, thanh trên, hạ cánh bản đồ, Bảng giá, khổ dọc, giảm chuyển động); `routes.spec.ts` trỏ gói khu mở đầu sang `routes/modau`.
- Soát bằng tay trên bản build: bay "Cách thuê", nút khổ dọc, bản tĩnh với `--disable-3d-apis` ở 1440 và 390, mốc `#qua-cau` của bản tĩnh, ảnh chờ chỉ ở chương 0.

## Review (một lượt, mã và thẩm mỹ)

Đã sửa: `flightFrame` bỏ qua đích; khổ dọc mất nút "Xem bản đồ xe" ở chương 1–6; `aria-current` ở phần cuộn thường; thứ tự tab; thanh trên đè chữ khi cuộn; cỡ tiêu đề khổ 390; ảnh chờ khổ dọc tải muộn; gói JS đầu nặng; chưa lùi khi cảnh lỗi, GLB hỏng, SwiftShader; tải sa bàn cho phần không xem; dải bản đồ 16 px khi nhảy Bảng giá; bản tĩnh bỏ qua mốc URL; 10.000đ gõ cứng trong dòng luật (đã bỏ dòng luật trùng hỏi đáp); chú thích JSDoc đặt sai chỗ; bản tĩnh dạng lưới 3×2 (đổi thành hàng, thêm ảnh cảnh thật).

Còn lại ghi ở `deferred-work.md` (triage_2026_12_15, story 14.16).

## Sau khi trình (15/12)

Người làm đồ án chốt:
- Hỏi đáp nói điều phim chưa kể, không lặp câu phụ của chương. Sáu mục mới: giữ xe trước, xe hỏng giữa đường, tính sai tiền, nạp tiền, đi quá số dư, điểm lái. Số phút giữ xe lấy từ `GET /api/v1/public/rules` (trường mới `reservation_hold_minutes`, Quản trị viên chỉnh ở màn Cấu hình).
- Đoạn chạy chương 3 giữ trần 15 km/h cho số liệu, cảnh tua gấp 3 (`RIDE_PLAYBACK`): chừng 9 giây thay vì 27 giây.

Người làm đồ án báo nhãn pin chương 1 đè nhau ở laptop: thẻ né một lượt rồi thôi nên né thẻ này lại đè thẻ kia. `AnchorProjector` giờ thử mọi chỗ sát trên, sát dưới từng vật cản và chọn chỗ dời ít nhất không chạm gì. Đo 10 khổ màn (1024×768 tới 1920×1080, 390, 412, 768×1024) ở 5 mốc: không còn thẻ chồng thẻ, chồng chữ hay chui dưới thanh trên.

## Chờ người làm đồ án

Chọn chữ phần cuộn thường (ghi chú giá, sáu câu hỏi đáp mới, câu chân trang, nhãn nguồn ảnh). Phương án 1 của mỗi mục đang chạy tạm trên trang. Năm phương án cho mỗi chữ ở `.working/redo5/chu-14-16.md`.
