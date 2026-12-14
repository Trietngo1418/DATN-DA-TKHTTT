---
title: 'Story 8.4 (giao diện, phần 8.4): Gửi khiếu nại cước từ Chi tiết chuyến'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'f36c9dc'
---

## Intent

Người thuê khiếu nại Cước của một Chuyến và yêu cầu hoàn tiền (FR-21, UC21, NT-18). Backend đã có
`POST /me/complaints {trip_id, content 10–2000, amount ≥ 0}` → 201; lỗi 409 `TRIP_NOT_ENDED`,
409 `COMPLAINT_PENDING`, 422 `REFUND_EXCEEDS_FARE`, 403 Chuyến người khác. Phần duyệt (8.5) thuộc
web quản trị.

## Tasks

- [x] Chi tiết chuyến: khối "Cước có gì sai?" có nút "Gửi khiếu nại cước"; Chuyến đã có khiếu nại
      chờ xử lý thì câu báo và nút "Xem khiếu nại" (đọc từ `GET /me/cases`).
- [x] Màn `/app/lich-su/:tripId/khieu-nai`: dòng tóm tắt chuyến (mã xe, lúc đi, cước), ô "Điều gì
      chưa đúng?" có đếm ký tự, ô "Số tiền mong hoàn" (0 tới Cước), câu ai trả lời và ở đâu, nút
      "Gửi khiếu nại". App kiểm trước khi gửi, lỗi server hiện bằng chữ tiếng Việt.
- [x] Gửi xong sang màn của khiếu nại vừa tạo với dòng "Khiếu nại đã gửi…" (story 8.6).
- [x] `lib/cases.ts` `complaintProblems` (vitest), hook `useSubmitComplaint`, chữ lỗi
      `COMPLAINT_PENDING`, `REFUND_EXCEEDS_FARE`.

## AC

- Chuyến N-02 cước 3.138đ: nội dung "sai" và 99.999đ thì hai câu lỗi, không gửi; nội dung đủ và
  1.000đ thì tạo khiếu nại chờ xử lý, màn khiếu nại hiện "Chờ xử lý", Chi tiết chuyến đổi sang
  "Bạn đã gửi khiếu nại cho chuyến này, đang chờ xử lý."

## Verification

- Ảnh ở `shots/8-4-8-6/`: `chi-tiet-co-loi-khieu-nai`, `khieu-nai`, `khieu-nai-loi`,
  `khieu-nai-da-gui`, `chi-tiet-dang-cho-khieu-nai` (390 và 1440).

## Hoãn

- Thẻ khiếu nại không có ô đính kèm ảnh; backend chưa nhận ảnh cho khiếu nại.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
