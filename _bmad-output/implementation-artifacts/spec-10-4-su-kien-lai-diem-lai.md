# Spec 10.4: Sự kiện lái, Điểm lái và quyền xem (backend)

Gộp story 10.4 + 10.5 + 10.6 (epics.md dòng ~2875). Phủ FR-52, FR-55 (giới hạn tốc độ theo Loại xe, trọng số), FR-53 (Sự kiện lái và Điểm lái trong chi tiết Chuyến), FR-31 (điểm trung bình trong hồ sơ); UC16, UC18; AD-3, AD-11, AD-16, AD-18. Phần giao diện (NT-15 kết thúc Chuyến, NT-17 chi tiết Chuyến, QT-12, QT-14) thuộc agent người thuê và agent quản trị.

## Intent

Mỗi Sự kiện lái thiết bị gửi (phanh gấp, tăng tốc gấp, đổ xe) được lưu đúng một lần; server tự tính quá tốc độ theo giới hạn của Loại xe. Khi Chuyến đóng, Điểm lái được tính bằng trọng số hiện hành và trọng số được chép lên Chuyến. Người thuê xem Điểm lái và Sự kiện lái của Chuyến của mình; nhân viên xem của mọi Chuyến và điểm trung bình 10 Chuyến gần nhất của một Người thuê.

## Tasks

- [x] Enum `DrivingEventSource` (`device`, `server`).
- [x] Migration 0062 `driving_event` (D4, fleet sở hữu): vehicle_id, trip_id, kind, source, ts (giờ thiết bị), received_at, location, speed_kmh, limit_kmh. Unique `(vehicle_id, kind, ts)`; CHECK `limit_kmh` có khi và chỉ khi `overspeed`.
- [x] `fleet/driving.py`: `record` (gọi trong `ingest_telemetry`, sau hook bản tin), `attach_trip`, `counts`, `compute_score`, `score_window(session, vehicle_id, started_at, ended_at) -> (điểm, trọng số)`, `events_in_window`.
- [x] `trips/scoring.py`: hook `rides.register_end_hook` đặt `trip.driving_score`, `trip.score_weights` trong giao dịch đóng Chuyến; `my_trip_driving`, `trip_driving`, `renter_average`.
- [x] `trips/driving_api.py`: `GET /api/v1/me/trips/{id}/driving` (quyền `trips.own`), `GET /api/v1/staff/trips/{id}/driving`, `GET /api/v1/staff/renters/{id}/driving-score` (quyền `driving_score.view`).
- [x] `web/openapi.json`, `web/src/api/schema.d.ts` sinh lại.

## Quyết định

- Sự kiện gắn Xe ngay khi nhận (kể cả đổ xe khi đang đỗ); gắn Chuyến khi Chuyến đóng theo cửa sổ `[started_at, ended_at]` trên `ts`. Fleet không import trips (AD-3) nên không tra Chuyến lúc nhận bản tin.
- Quá tốc độ: bản tin vượt giới hạn trong khi bản tin trước chưa vượt thì mở một sự kiện (`ts`, vị trí của bản tin đó, chép giới hạn); còn vượt thì nâng `speed_kmh` lên tốc độ cao nhất; xuống dưới giới hạn rồi vượt lại là sự kiện mới. Tính cho mọi Xe, có Chuyến hay không.
- Điểm lái = max(0, 100 − Σ trọng số × số lần), trọng số đọc `score_weight_*` lúc đóng và chép lên `trip.score_weights`; không job nào tính lại (AD-18). Điểm lái không đụng Cước.
- Người thuê xem Chuyến của người khác: 403 `FORBIDDEN` theo AC (khác `/me/trips/{id}` trả 404). Chuyến đang chạy: điểm null, sự kiện tới hiện tại, `points` null.
- Trung bình: 10 Chuyến đã đóng có điểm gần nhất, làm tròn một chữ số; tài khoản không phải Người thuê 404 `RENTER_NOT_FOUND`. Không tự Khóa tài khoản theo Điểm lái.
- Trình giả lập giữ tốc độ chạy thường dưới giới hạn (scooter 14, xe đạp điện 22, xe đạp 18 km/h) nên chỉ kịch bản cố ý mới sinh quá tốc độ.

## AC

- Bản tin có `events` lưu mỗi sự kiện một dòng đúng loại, thời điểm, vị trí; gửi lại cùng bản tin không thêm dòng; đổ xe khi đang đỗ vẫn lưu gắn Xe.
- Tốc độ 10 → 18 → 22 → 16 → 12 → 17 với giới hạn 15: đúng hai sự kiện `overspeed` (cao nhất 22 và 17), chép giới hạn 15; đổi giới hạn thì sự kiện sau chép giới hạn mới.
- Chuyến 2 phanh gấp + 1 tăng tốc gấp: 3 Sự kiện lái gắn Chuyến, 79 điểm; Chuyến sạch 100; 1 phanh gấp 92; đổi trọng số phanh gấp lên 10 thì Chuyến mới 90, Chuyến cũ vẫn 92.
- Người thuê B xem Chuyến của A: 403; Người thuê gọi API bên quản trị: 403; nhân viên xem chi tiết và trung bình khớp tính tay.

## Verification

- `cd backend && uv run ruff format app tests migrations && uv run ruff check app tests migrations && uv run pytest -q`: 415 passed (`test_driving_score.py` 4).
- Chuyến đi qua lệnh mở, ack, bản tin và lệnh khóa như cầu nối MQTT; đổi cấu hình bằng `catalog.settings.set`.
- Không chạy thử trên stack compose (stack đang chạy là của bản gốc, migration 0062 đổi CSDL dùng chung). Kịch bản thử tay: `POST /api/v1/staff/sim/scenarios` `hard_brake` hai lần, `hard_accel` một lần trên Xe đang có Chuyến, trả xe, rồi `GET /api/v1/me/trips/{id}/driving`.

## Hoãn

- Nhúng Điểm lái, Sự kiện lái vào `GET /me/trips/{id}` (spine) và chi tiết Chuyến bên quản trị (story 5.9): phiên chính chọn gộp hay để giao diện gọi `…/driving`.
- Hồ sơ Người thuê (story 5.11) gọi `GET /staff/renters/{id}/driving-score` hoặc `trips.scoring.renter_average`.
- Giao diện NT-15, NT-17, QT-12, QT-14.
- Spine (D4) ghi `weight_used` trên Sự kiện lái; bản này chép trọng số lên Chuyến (`score_weights`) và giới hạn lên sự kiện (`limit_kmh`), thêm `received_at`, `speed_kmh`: cần cập nhật spine.

---

# Phần giao diện quản trị: Điểm lái trong QT-12 và QT-14

## Intent

Nhân viên có quyền `driving_score.view` thấy Điểm lái của một Chuyến kèm điểm trừ theo loại và từng lần trong Chi tiết chuyến, và thấy điểm trung bình 10 Chuyến gần nhất trong Hồ sơ người thuê. Màn QT-12, QT-14 do agent quản trị dựng (story 5.9, 5.11); phần này làm hai thẻ tự tải dữ liệu để gắn vào.

## Tasks

- [x] `web/src/routes/admin/driving/DrivingCards.tsx`: `TripDrivingCard({ tripId })`, `RenterDrivingCard({ renterId })`; không có quyền thì không hiện.
- [x] `drivingData.ts` (thuần, có test): điểm trừ theo loại = số lần × trọng số đã chép, thứ tự đổ xe, quá tốc độ, phanh gấp, tăng tốc gấp; điểm một chữ số lẻ.
- [x] `queries.ts`: Chuyến đang chạy hỏi lại mỗi 10 giây, đã đóng thì không (điểm không tính lại, AD-18).
- [x] `web/src/copy/driving.ts`.
- [ ] Gắn vào màn: `trips/TripDetail.tsx` thay thẻ "Cách lái và điểm lái" đang hiện mỗi số điểm bằng `<TripDrivingCard tripId={id} />`; `renters/RenterProfile.tsx` thay `<Placeholder title={T.drivingScore} />` bằng `<RenterDrivingCard renterId={id} />`. Hai tệp này ở nhánh agent quản trị, phiên chính sửa khi gộp.

## Quyết định

- Không đổi hợp đồng API của 10.4.
- Thẻ Chuyến có ba trạng thái (`tripScoreState`): đang chạy thì câu "điểm lái tính khi trả xe" và các lần tới hiện tại; đã đóng mà không có điểm (Chuyến mẫu tạo thẳng, không qua lúc trả xe) thì "Chuyến này chưa được tính điểm lái"; có điểm thì số lớn "76/100" cỡ display-xs, khớp thẻ Vi phạm của QT-14. Bảng điểm trừ theo loại ("2 lần · trừ 16 điểm"), danh sách từng lần theo giờ (giây), quá tốc độ kèm tốc độ cao nhất và giới hạn lúc đó. Trọng số 0 thì không ghi "trừ" ở cả hai chỗ. Câu nhắc "Điểm trừ mỗi lần lấy theo cấu hình lúc trả xe" chỉ hiện khi có trọng số và có điểm bị trừ.
- Thẻ Người thuê: trung bình, "Trung bình 10 chuyến gần nhất" (ít hơn thì ghi đúng số), bảng hai cột Trả xe, Điểm; giờ là giờ trả xe (khác bảng Lịch sử chuyến ghi giờ bắt đầu, nên đặt nhãn cột). Ngày mở được Chi tiết chuyến khi có quyền `trips.view`, liên kết kiểu `linkClass` của màn chủ.
- Lỗi 404 dùng chữ riêng của thẻ, không lấy bảng lỗi của app người thuê.
- Không dùng chữ "sự kiện lái" trên màn (lint chữ): tiêu đề "Cách lái và điểm lái", mục "Từng lần".

## Verification

- `cd web && npx tsc -b && npx vitest run && npx biome check src && npm run lint:copy`.
- Chụp 1366 và 1440 qua trang thử tạm (không commit) với dữ liệu giả bằng `page.route`: Chuyến có trừ điểm, Chuyến sạch, trọng số 0, đang chạy có và chưa có lần nào, đã đóng chưa tính điểm, đang tải; Người thuê có điểm, chưa có điểm, 404.
- Một lượt review gộp mã và thẩm mỹ: đã sửa trạng thái Chuyến đã đóng chưa có điểm, chữ lỗi 404, câu lỗi có cách xử lý, "trừ N điểm", câu nhắc trọng số bằng lời thường, cỡ số, tiêu đề phụ nhạt, liên kết không gạch chân sẵn, trọng số 0, đơn vị km/h, nhãn giờ trả xe.

## Hoãn

- Đánh dấu từng lần trên bản đồ lộ trình của QT-12 (API trả `lon`, `lat`): cần sửa `TrackMap` của agent quản trị.
- Khi gộp: chữ `TRIP_TEXT.driving`, `drivingScore`, `noDriving` và `RENTER_TEXT.drivingScore`, `notYet` (nếu Placeholder hết dùng) của agent quản trị thành thừa, nên xóa. Chuyến mẫu của story 5.9 (`seed/trips.py`) không ghi `driving_score`, `score_weights`, nên QT-14 mẫu đều "Chưa có chuyến nào được tính điểm lái"; muốn trình diễn có số thì seed phải ghi hai trường này.
