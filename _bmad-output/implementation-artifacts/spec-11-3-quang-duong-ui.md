---
title: 'Story 11.3 (giao diện người thuê): quãng đường còn đi được và lời nhắc pin'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '9bfc4fc'
---

## Intent

Người thuê thấy quãng đường còn đi được của Xe điện theo mô hình học máy (FR-45, thay ước lượng tạm
của story 4.4) và được nhắc khi pin có thể không đủ tới điểm đến (FR-11; NT-02, NT-05). Backend
mô hình ở b290afc (`fleet.schemas.range_m` qua `ml.live`); phần này là thẻ xe, màn chọn điểm đến và
màn chuyến đang chạy.

## Tasks

- [x] Thẻ xe, danh sách xe trên laptop: "80% · còn khoảng 20 km" lấy `range_m` của API công khai
      (đã theo mô hình khi mô hình đã nạp); xe đạp không có số.
- [x] Backend: `CurrentTripOut.range_m` (cùng hàm `fleet.schemas.range_m`, xe đạp null), test trong
      `test_trip_flow`.
- [x] Chọn điểm đến (NT-05): đường app vẽ dài hơn quãng còn đi được thì khối vàng lên đầu, trên Cước
      ước tính: "Pin có thể không đủ tới Bãi cổng chính B" và câu số "N-05 còn khoảng 1,2 km, đường
      tới bãi dài 9,2 km."
- [x] Chuyến đang chạy: dòng "Pin 9% · còn khoảng 1,4 km"; có điểm đến mà đường còn lại theo Tuyến
      gợi ý dài hơn quãng còn đi được thì khối vàng nhắc trả ở bãi gần hơn.
- [x] Hàm thuần có test: `rangeShort`, `metersBetween`, `remainingAlong`.

## Acceptance Criteria

- Thẻ xe và bản đồ công khai dùng số của mô hình đã nạp; xe đạp không có số.
- Chọn điểm đến xa hơn quãng đường còn đi được: màn nhắc pin có thể không đủ tới điểm đến.
- Đang đi: thấy quãng còn đi được; đường còn lại dài hơn thì được nhắc.

## Verification

- `uv run pytest -q tests/test_trip_flow.py`; web `npx tsc -b`, `npx vitest run`, `npx biome check
  src`, `npm run lint:copy`.
- Ảnh `shots/11-3-quang-duong/` ở 390 và 1440 (thẻ xe, điểm đến đủ pin, điểm đến thiếu pin, chuyến
  thiếu pin; hai màn thiếu pin dùng số giả qua chặn API).

## Hoãn

- Đường còn lại giữa chuyến ước theo đỉnh gần nhất của Tuyến gợi ý; lệch tuyến hay đổi điểm đến thì
  vẫn theo tuyến server gửi, chưa hỏi lại dịch vụ tìm đường.
