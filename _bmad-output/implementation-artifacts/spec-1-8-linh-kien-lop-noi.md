---
title: 'Story 1.8: Linh kiện lớp nổi'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '8df1408'
route: 'build-parallel'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/build-parallel-brief.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/DESIGN.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/EXPERIENCE.md'
---

## Intent

Màn người thuê (Epic 4, 7) và màn giám sát (Epic 5) cần chung một bộ lớp nổi. Story này dựng tám linh kiện theo DESIGN.md mục Components và EXPERIENCE.md mục Component Patterns, gắn lên trang xem linh kiện `/dev/linh-kien`.

## Tasks

- [x] `lib/dialogStack.ts`: mỗi lúc chỉ một hộp thoại mở; mở cái mới thì đóng cái cũ.
- [x] `lib/kpi.ts`: `kpiLevel(value, { warn, alert, better })` trả `ok`, `near`, `over`.
- [x] `lib/toastStore.ts`: hàng thông báo nổi, tự ẩn sau 5 giây, tối đa 3 cái.
- [x] `components/Dialog.tsx` (Radix Dialog, bo 22px, nổi ở đáy màn điện thoại, giữa màn laptop, luôn có nút đóng).
- [x] `components/BottomSheet.tsx` (Radix Dialog, bo 24px hai góc trên, có tay nắm).
- [x] `components/FloatingPanel.tsx` (bo 24px, đệm 16px, không bóng; Esc đóng khi có `onClose`).
- [x] `components/Toast.tsx` (`ToastViewport` khối mực rộng 380px, chấm đỏ, `aria-live="polite"`, không chặn bấm; giảm chuyển động thì không trượt).
- [x] `components/InlineConfirm.tsx` (nền `danger-surface` bo 16px, nút nguy hiểm và "Hủy", tập trung sẵn vào "Hủy", Esc là hủy).
- [x] `components/KpiTile.tsx` (nhãn mono, số display-xs, phần mẫu số nhỏ hơn, chip ngưỡng vàng hoặc đỏ kèm chữ và dấu hình).
- [x] `components/TaskRow.tsx` (chấm trạng thái, mã xe đậm và việc, dòng phụ, chip bên phải, kẻ `line`).
- [x] `components/AdminRail.tsx` (thẻ trắng bo 28px, nhãn nhóm mono, mục đang ở tô mực, huy hiệu số, ô người dùng ở đáy).
- [x] `StatusChip` thêm tông `warning` và tham số `icon`; xuất bảng màu chấm `STATUS_DOT`.
- [x] `lib/useEscapeWithin.ts`: Esc đóng bảng nổi, bước hỏi lại khi tiêu điểm nằm bên trong.
- [x] Trang `/dev/linh-kien` thêm mục "Lớp nổi" và "Giám sát"; chữ ở `copy/dev.ts`, `copy/overlay.ts`.
- [x] Vitest cho `dialogStack`, `kpi`, `toastStore`.

## Acceptance Criteria

- Mở từng linh kiện trên trang xem: đúng bo, đệm, màu của DESIGN.md.
- Hộp thoại mở, bấm Esc hoặc nút đóng thì hộp thoại đóng; mở hộp thoại thứ hai thì cái thứ nhất đóng.
- Thông báo nổi tự ẩn sau vài giây, nằm trong vùng `aria-live="polite"`, vùng chứa không chặn bấm; giảm chuyển động thì hiện không trượt.
- `kpi-tile` gần ngưỡng thì chip vàng, vượt ngưỡng thì chip đỏ, kèm chữ đọc được và dấu hình khác nhau.

## Verification

- `cd web && npx vitest run src/lib/dialogStack.test.ts src/lib/kpi.test.ts src/lib/toastStore.test.ts`
- `npm run dev`, mở `/dev/linh-kien`: bấm "Mở hộp thoại", Esc; mở bảng trượt; bấm "Báo cảnh báo thử" để xem thông báo nổi; Tab tới bước hỏi lại.

## Hoãn

- Review của giám đốc thẩm mỹ trên bản chạy thật: phiên chính làm khi gộp (brief: không đánh bóng thêm).
- Bảng trượt chưa kéo được bằng tay (chỉ mở, đóng); kéo đổi chiều cao làm khi dựng thẻ xe ở Epic 4.
- Thông báo nổi chưa dừng đếm khi rê chuột; EXPERIENCE.md không đòi.
