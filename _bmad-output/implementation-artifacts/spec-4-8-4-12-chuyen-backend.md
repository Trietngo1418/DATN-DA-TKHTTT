---
title: 'Story 4.8–4.13 backend: mở khóa, Chuyến, km theo bản tin, trả xe, trừ Cước'
status: 'done'
stories: ['4-8', '4-10 (phần fare_80)', '4-12', '4-14 (API đánh giá)', '4-16 (API lịch sử)']
---

## Intent
Phần server của luồng thuê xe trọn vẹn theo AD-9, AD-11, AD-13: Chuyến chỉ có khi xe xác nhận mở;
km cộng dồn ở server từ bản tin; trả xe kiểm bằng vị trí của Xe; tiền trừ đúng một lần khi xe đã khóa.
Giao diện (màn quét, đang mở khóa, chuyến đang chạy, đang khóa, kết thúc) làm ở đợt app người thuê.

## Đã làm
- Bảng `trip` (D6), migration 0050: partial unique mỗi Xe và mỗi Người thuê một Chuyến mở;
  `unlock_command_id`, `lock_command_id` UNIQUE (FK `vehicle_command`).
- `trips/rides.py`:
  - `POST /me/unlocks` (202) kiểm lại FR-10 rồi gửi lệnh mở chuyến; bấm lại khi đang chờ thì trả lệnh cũ.
  - Callback `on_unlock_confirmed` tạo Chuyến (`started_at` = lúc xác nhận, chép `tariff_id`, Đặt giữ thành `used`);
    thất bại thì phát `trips.unlock_failed`.
  - Hook bản tin `on_telemetry` (trong giao dịch nhận bản tin): cộng `actual_m` theo haversine, bỏ bước
    vượt tốc độ tối đa theo Loại xe; Cước tạm tính chạm 80% số dư thì thông báo `fare_80` một lần
    (`trip.fare_warned_at`); phát `trips.trip_updated`.
  - `POST /me/trips/current/end` (202): vị trí lấy từ bản tin của Xe; cũ hơn 60 giây thì gửi còi và chờ
    tối đa 15 giây, không có thì `LOCATION_STALE`; ngoài bãi thì `OUTSIDE_STATION` kèm bãi gần nhất và
    khoảng cách; lệnh khóa đang chờ thì trả lại đúng lệnh đó.
  - Callback `on_lock_confirmed`: đóng Chuyến, `billed_m = actual_m`, Cước bằng `compute_fare`, trừ Ví khóa
    `trip:<id>`, thông báo `trip_ended` và `balance_low` (dưới số dư tối thiểu), phát `trips.trip_ended`.
    Lệnh khóa thất bại thì Chuyến vẫn mở, phát `trips.lock_failed`.
  - `request_return(session, vehicle_id, reason)` cho Báo hỏng nặng (FR-26), `register_end_hook` cho Điểm lái (10.4).
- API: `GET /me/unlocks/{id}`, `GET /me/trips/current`, `GET /me/trip-ends/{id}`, `GET /me/trips`,
  `GET /me/trips/{id}`, `POST /me/trips/{id}/rating`.
- `has_open_trip` thật (FR-10 `HAS_ACTIVE_TRIP`), nguồn trạng thái `in_trip` cho fleet.
- fleet: `positions.py` (bản tin mới nhất, vị trí Xe), `device.register_telemetry_hook`.

## Kiểm chứng
`uv run pytest tests/test_trip_flow.py` (9 test): Chuyến chỉ khi ack, ack trùng một Chuyến; quá 30 giây
không Chuyến, không tiền; thiếu tiền 409 không gửi lệnh; km bỏ bước nhảy, nhắc 80% một lần; ngoài bãi
báo bãi gần nhất; bấm kết thúc 5 lần một lệnh khóa, một giao dịch trừ đúng `compute_fare`; Cước > số dư
thành Nợ cước; khóa thất bại Chuyến vẫn mở; bản tin cũ thì còi rồi `LOCATION_STALE`; đánh giá.

## Hoãn
- Km tính cước theo Tuyến gợi ý khi đi đúng điểm đến (AD-13, story 10.3); Lệch tuyến (10.3).
- Ảnh đội mũ trước khi mở xe đạp điện (9.4), Ảnh trả xe (9.5).
- Điểm lái lúc đóng Chuyến: chờ story 10.4 đăng ký `register_end_hook`.
