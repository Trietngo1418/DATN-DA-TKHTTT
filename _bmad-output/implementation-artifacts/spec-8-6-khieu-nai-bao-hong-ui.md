---
title: 'Story 8.6 (giao diện, phần 8.6): Khiếu nại và báo hỏng của Người thuê'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'f36c9dc'
---

## Intent

Người thuê theo dõi khiếu nại cước và phiếu Báo hỏng của mình, mới nhất trước, xem lại nội dung
và kết quả (FR-54, UC48, NT-23). Backend đã có `GET /me/cases` → `CaseOut {kind, id, created_at,
status, vehicle_code, content, result, trip_id}` và `GET /me/cases/{kind}/{id}` (403 với mục của
người khác). Schema không có trường AI, ghi chú nội bộ hay tên người xử lý.

## Tasks

- [x] Màn `/app/ho-tro` (mục menu "Khiếu nại và báo hỏng"): mỗi dòng có lúc gửi, loại và mã xe,
      hai dòng đầu nội dung, nhãn trạng thái ("Chờ xử lý", "Đã chấp nhận · hoàn 1.600đ",
      "Đã từ chối", Báo hỏng "Mới", "Đang xử lý", "Đã xong"); trống thì câu và lối tới lịch sử
      chuyến.
- [x] Màn `/app/ho-tro/:loai/:id` (`khieu-nai` hoặc `bao-hong`): trạng thái, số tiền mong hoàn,
      số tiền được hoàn, lúc trả lời, câu giải thích kết quả, nội dung đã gửi, lối về Chi tiết
      chuyến. 403 thì màn "Tài khoản này không có quyền…", 404 thì "Không tìm thấy…".
- [x] `lib/cases.ts` `caseState`, `caseOpen`, `caseSlug`, `caseKindOf`, `resultAmount` (vitest);
      hook `useCases`, `useCase`; chữ lỗi `CASE_NOT_FOUND`.

## AC

- Lan Anh có bốn khiếu nại: danh sách mới nhất trước; mục được chấp nhận hiện "Đã chấp nhận ·
  hoàn 1.600đ", mở ra thấy 2.000đ mong hoàn, 1.600đ được hoàn, "Tiền hoàn đã cộng vào ví của bạn."
- Mục bị từ chối hiện "Quản trị viên đã xem lộ trình và giữ nguyên cước."
- Tài khoản chưa gửi gì thấy câu trống và nút "Xem lịch sử chuyến".

## Verification

- Ảnh ở `shots/8-4-8-6/`: `ho-tro`, `ho-tro-chap-nhan`, `ho-tro-tu-choi`, `ho-tro-trong`
  (390 và 1440). Dữ liệu trên CSDL nháp, quyết định khiếu nại bằng tài khoản quản trị qua API.

## Hoãn

- Báo hỏng chưa có nguồn ở backend (story 7.1, 7.2), nên danh sách hiện chỉ có khiếu nại; app đã
  ánh xạ sẵn mã trạng thái `new`, `in_progress`, `done` của Báo hỏng.
- Nút "Báo hỏng" trên màn Chuyến đang chạy đang dẫn tới danh sách này; màn gửi Báo hỏng thuộc
  story 7.1.
- Phần 8.7 (đủ sáu loại thông báo) đã có chữ cho cả sáu loại ở story 4.10.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
