---
title: 'Story 10.4 (giao diện người thuê): Điểm lái ở Kết thúc chuyến, Chi tiết chuyến, lịch sử và hồ sơ'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '00f6607'
---

## Intent

Người thuê xem Điểm lái của từng chuyến và các lần bị trừ điểm (loại, giờ, điểm trừ), mỗi lần đánh
dấu trên lộ trình (FR-52, UC16, UC18, NT-15, NT-17), cộng một tóm tắt điểm trung bình ở Lịch sử
chuyến và Hồ sơ. Backend tính điểm ở 3ef005a (`GET /me/trips/{id}/driving`); phía quản trị (QT-12,
QT-14) không thuộc phần này.

## Tasks

- [x] Khối `DrivingScore` dùng chung: điểm "62 /100", câu luật "Mỗi chuyến bắt đầu từ 100 điểm,
      điểm lái không làm đổi cước.", danh sách các lần bị trừ điểm đánh số (loại, giờ có giây,
      quá tốc độ kèm tốc độ và giới hạn, điểm trừ), chuyến sạch thì một câu nền xanh, chuyến chưa
      có điểm thì "Chưa có cho chuyến này".
- [x] Kết thúc chuyến (NT-15): thay dòng "Điểm lái" chờ sẵn bằng khối trên, có lối "Xem trên lộ
      trình" sang Chi tiết chuyến.
- [x] Chi tiết chuyến (NT-17): khối Điểm lái dưới bản đồ trên laptop, sau Cước trên điện thoại;
      các lần bị trừ điểm thành chấm số trên lộ trình (Marker qua `onReady`, không đổi MapView).
- [x] Lịch sử chuyến: thẻ "Điểm lái trung bình" đầu danh sách, mỗi dòng thêm "điểm lái 79".
      Hồ sơ: dòng "Điểm lái trung bình 65,8/100 · 4 chuyến gần nhất".
- [x] Backend nhỏ: `TripOut.driving_score`; `GET /me/driving-score` (trung bình 10 chuyến của
      chính mình, dùng chung `scoring.renter_average`); test trong `test_driving_score.py`.
- [x] Sửa lỗi backend: bản tin vừa có sự kiện thiết bị vừa quá tốc độ làm INSERT nhiều dòng mất
      `speed_kmh`, `limit_kmh` của dòng quá tốc độ (vi phạm `ck_driving_event_limit`, bản tin bị
      bỏ). Mọi dòng nay cùng bộ khóa; test `test_su_kien_thiet_bi_va_qua_toc_do_cung_mot_ban_tin`.
- [x] `lib/driving.ts` `drivingSummary`, `eventClock`, `formatAverage` (vitest).

## AC

- Chuyến 2 phanh gấp + 1 tăng tốc gấp: 79 điểm, liệt kê đúng 3 lần, có 3 chấm số trên lộ trình.
- Chuyến không có lần nào: 100 điểm và câu "Chuyến này không có lần phanh gấp, tăng tốc gấp, quá
  tốc độ hay đổ xe nào."
- Chuyến có phanh gấp, đổ xe, quá tốc độ (31 km/h, giới hạn 15): 62 điểm, dòng quá tốc độ ghi tốc
  độ và giới hạn.
- Lịch sử và hồ sơ hiện điểm trung bình khớp `GET /me/driving-score`.

## Verification

- `uv run pytest -q`; `npx tsc -b && npx vitest run && npx biome check src && npm run lint:copy`.
- Chuyến chạy trên CSDL nháp: mở khóa qua API, ack và bản tin kèm sự kiện qua bộ xử lý cầu nối
  MQTT (ngoài tiến trình API), trả xe, ack khóa.
- Ảnh ở `shots/10-4-diem-lai/` (390 và 1440): `ket-thuc-diem-lai`, `chi-tiet-diem-lai` (+`-cuon`
  ở 1440), `chi-tiet-diem-lai-sach`, `lich-su-diem-lai`, `ho-so-diem-lai`. Ảnh chi tiết ở 1440
  chụp theo khung nhìn: chụp cả trang làm Playwright vẽ thiếu bản đồ WebGL.

## Hoãn

- Hai lần bị trừ điểm cùng chỗ (đổ xe và quá tốc độ trong một bản tin) chồng chấm lên nhau trên
  lộ trình; danh sách vẫn đủ.
- Màn Kết thúc chuyến không có bản đồ nên chỉ có danh sách và lối sang Chi tiết chuyến.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
