---
title: 'Story 4.12 (giao diện): màn Đang khóa xe và thất bại khóa'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '1d7c6a1'
---

## Intent

Sau "Kết thúc chuyến", Người thuê chờ xe xác nhận khóa rồi mới bị trừ tiền (FR-13, NT-14, UC
kết thúc chuyến). Backend đã có `POST /me/trips/current/end` (kiểm vị trí, gửi lệnh khóa) và
`GET /me/trip-ends/{id}`. App không tự đếm 30 giây: chỉ server báo `failed` mới hiện thất bại.
Hộp thoại chưa trả xe được (NT-11) đã làm ở commit màn Chuyến đang chạy.

## Tasks

- [x] Màn `/app/chuyen/khoa/:commandId`: vòng chờ, "Đang khóa N-05", "Đang chờ xe xác nhận đã
      khóa, tối đa 30 giây."; nghe SSE `trips.trip_ended` (sang màn Kết thúc chuyến) và
      `trips.lock_failed` của đúng lệnh; mất SSE thì hỏi lệnh mỗi giây (`commandPollMs`).
- [x] Thất bại: "Chưa khóa được N-05 · Chuyến vẫn đang mở. Bấm khóa lại, tiền chỉ trừ một lần khi
      xe đã khóa." với "Khóa lại" (gửi lại lệnh kết thúc, lỗi hiện ngay dưới), "Gọi trợ giúp",
      "Về chuyến đang đi". Lệnh lạ thì báo không tìm thấy, có lối về chuyến.
- [x] Màn chuyến có `end_command_id` (tải lại trang giữa lúc khóa) thì tự sang màn này.
- [x] Chữ lỗi tiếng Việt cho các mã của Chuyến (`OUTSIDE_STATION`, `IN_NO_PARKING_ZONE`,
      `LOCATION_STALE`, `TRIP_NOT_FOUND`, ảnh, mũ) trong `copy/errors.ts`.
- [x] Route `/app/chuyen/khoa/:commandId` (chặn `requireRole("renter")`).

## AC

- Xe trong Bãi tòa N1, bấm kết thúc: sang màn Đang khóa N-02; lệnh quá hạn (job `commands.expire`)
  thì màn thất bại; "Khóa lại" rồi xe xác nhận thì sang màn Kết thúc chuyến, trừ tiền một lần.

## Verification

- Ảnh ở `shots/4-12-4-14/` (390 × 844, 1440 × 900): `khoa-dang-cho`, `khoa-that-bai`. Chuyến thật
  trên CSDL nháp của agent; xe giả gửi bản tin và xác nhận lệnh qua bộ xử lý MQTT (ngoài tiến trình
  API nên không có SSE, app tự hỏi lại lệnh).

## Hoãn

- Hoạt cảnh 3D xe khóa: thuộc các điểm nhấn 3D của app (chưa làm).
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
