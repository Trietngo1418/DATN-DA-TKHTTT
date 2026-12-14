---
title: 'Story 4.10 (phần 4.11, giao diện): màn Chuyến đang chạy, nhắc 80% số dư, hộp thoại Yêu cầu trả xe'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '5e80f7c'
---

## Intent

Người thuê đang lái liếc là thấy Cước tạm tính, thời gian, quãng đường và vị trí Xe (FR-12, UC13,
NT-10, UX-DR20, UX-DR28). Mọi con số lấy từ `GET /me/trips/current`; app không tự đếm giờ hay cộng
km. Cước tạm tính chạm 80% số dư thì màn nhắc (cờ `fare_warned` của server, FR-20 loại `fare_80`).
Xe bị xếp báo hỏng nặng giữa chuyến thì hộp thoại "Trả xe này ở bãi gần nhất" chen ngang (NT-12).

## Tasks

- [x] `lib/trip.ts`: nhịp hỏi lại (mất SSE 10 giây, còn SSE 30 giây làm lưới an toàn), nhãn tuyến
      ("Đúng tuyến", "Lệch tuyến", không có tuyến thì không nhãn), lý do km tính theo thực tế,
      kiểm trước khi trả xe (`notHereBefore`), bãi để chỉ đường từ chi tiết lỗi. 5 test mới.
- [x] Backend nhỏ: `CurrentTripOut.station` {station_id, station_name, distance_m, inside} là Bãi
      gần Xe nhất theo vị trí mới nhất (dùng `station_spot` sẵn có), để app biết Xe đã vào bãi trước
      khi mở màn chụp Ảnh trả xe; `POST /me/trips/current/return-photos` trả 409 `OUTSIDE_STATION`
      kèm cùng chi tiết bãi gần nhất như bước kết thúc. Test trong `test_trip_flow.py`.
- [x] `MapView` thêm tùy chọn `follow` (trượt theo một điểm); mặc định không đổi.
- [x] `MoneyFigure` thêm cỡ `lg` (md trên điện thoại, lớn hơn trên laptop); các cỡ cũ giữ nguyên.
- [x] Màn `/app/chuyen`: "Đang đi · N-05 · Scooter điện", nhãn tuyến, Cước tạm tính cỡ lớn kèm
      dòng cách tính, thời gian và quãng đường, số dư; nhắc 80% (nền vàng, có lối "Nạp tiền");
      ghi chú km theo thực tế khi lệch tuyến hoặc đổi điểm đến; bản đồ thu gọn bám theo Xe, vẽ
      Tuyến gợi ý, nhãn "Tới Bãi tòa N1"; "Báo hỏng", "Trợ giúp"; nút "Kết thúc chuyến" to ở đáy
      (dính đáy màn trên điện thoại khi nội dung dài). Laptop: bản đồ phủ màn, thẻ chữ nổi bên trái.
- [x] SSE: `trips.trip_updated`, `trips.lock_failed`, `stream.connected` thì hỏi lại;
      `trips.trip_ended` thì sang màn Kết thúc chuyến. Có lệnh khóa đang chờ (`end_command_id`) thì
      sang màn Đang khóa xe. Không có Chuyến thì "Bạn không có chuyến nào đang đi" và lối về bản đồ.
- [x] Số cước không nằm trong vùng `aria-live`/`role=status`, trình đọc màn hình không đọc lại.
- [x] Hộp thoại NT-12 khi `return_requested`: hiện một lần mỗi Chuyến (nhớ trong sessionStorage),
      dải đỏ "Xe cần kiểm tra" ở lại trên màn; "Chỉ đường tới bãi" đặt Bãi gần nhất làm điểm đến.
- [x] Bấm "Kết thúc chuyến": Xe chưa trong bãi (theo `station` của server) thì hộp thoại NT-11
      "Chưa trả xe ở đây được" với bãi gần nhất và khoảng cách; trong bãi thì gửi lệnh kết thúc
      (409 `OUTSIDE_STATION`, `IN_NO_PARKING_ZONE`, `LOCATION_STALE` cũng mở hộp thoại). Màn Đang
      khóa xe và bước chụp Ảnh trả xe ở các commit sau.
- [x] Route `/app/chuyen` (chặn `requireRole("renter")`).

## AC

- Chuyến N-02 của Lan Anh chạy với bản tin 10 giây: cước, thời gian, quãng đường đổi theo số server.
- Cờ `fare_warned`: khối "Cước đã tới 80% số dư" hiện; không có cờ thì chỉ dòng số dư.
- Cờ `return_requested`: hộp thoại chen ngang, đóng rồi thì dải đỏ còn lại.
- Xe cách Bãi ký túc xá 100 m: bấm kết thúc mở "Chưa trả xe ở đây được · Bãi gần nhất là Bãi ký túc
  xá, cách đây 100 m. Cước vẫn tính cho tới khi bạn trả xe."

## Verification

- `npx vitest run src/lib/trip.test.ts` (15 test).
- `uv run pytest -q tests/test_trip_flow.py`.
- Ảnh ở `shots/4-10-chuyen/` (390 × 844, 1440 × 900): `chuyen-dang-di`, `chuyen-ngoai-bai`,
  `chuyen-nhac-80`, `chuyen-yeu-cau-tra-xe`, `chuyen-nhac-80-va-tra-xe`. Chuyến thật trên CSDL nháp
  của agent, tuyến từ adapter định tuyến giả (`ROUTING_ADAPTER=fake`); hai cờ đặt thẳng trong CSDL
  nháp để chụp (số dư không thật sự dưới 125% cước).

## Hoãn

- Nút "Chọn điểm đến" trên ô bản đồ khi chưa có điểm đến: làm cùng màn chọn điểm đến (NT-05).
- "Báo hỏng" dẫn tới màn Khiếu nại và báo hỏng; màn báo hỏng riêng thuộc story 7.1.
- Điểm lái, chỗ phanh gấp: chưa có API.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
