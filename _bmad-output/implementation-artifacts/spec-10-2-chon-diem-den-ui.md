---
title: 'Story 10.1 phần 10.2 (giao diện): Chọn điểm đến, đường app vẽ và Cước ước tính'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '89801ff'
---

## Intent

Người thuê chọn Bãi điểm đến và biết trước đường đi, thời gian, Cước ước tính trước khi mở khóa
(FR-11, UC09, NT-05; bước tùy chọn, không tính vào số lần chạm theo NFR-02). Backend đã có
`POST /me/route-estimates` (route null khi dịch vụ tìm đường lỗi), `POST /me/unlocks` nhận
`destination_station_id`, `PUT /me/trips/current/destination` chọn hoặc đổi giữa chuyến.

## Tasks

- [x] Thẻ xe: thêm "Chọn điểm đến" cạnh "Giữ xe 10 phút"; "Mở khóa N-05" thành nút rộng bên dưới.
- [x] Màn `/app/diem-den/:code`: bản đồ (xe, các Bãi, đường app vẽ khi đã chọn), các Bãi dạng nút
      radio (bỏ Bãi xe đang đỗ, Bãi cùng Cơ sở trước), Bãi đã chọn giữ ở `?bai=`. Có đường thì
      "Ước tính tới Bãi tòa N1", Cước lớn kèm dòng tách khoản, "0,5 km · khoảng 2 phút" và câu km
      theo đường app vẽ; không có đường thì câu chưa vẽ được, vẫn cho mở khóa. "Mở khóa N-05" gửi
      kèm Bãi; "Bỏ qua, chọn sau" mở khóa không kèm. Laptop: bản đồ phủ màn, thẻ nổi bên trái.
- [x] Luồng mở khóa mang Bãi điểm đến qua màn Ảnh đội mũ (`?den=`) và màn Đang mở khóa (`?den=`,
      "Thử lại" gửi lệnh mới cùng điểm đến).
- [x] Màn Chuyến đang chạy: nhãn trên bản đồ thành nút "Chọn điểm đến" (hoặc "Tới Bãi tòa N1 · Đổi"),
      mở hộp chọn Bãi với câu km tính theo thực tế, "Đi tới bãi này" gửi `PUT …/destination`.
- [x] `StationChips` dùng chung; `lib/trip.ts` thêm `destinationOptions`, `routeMinutes` (vitest).
- [x] Playwright `e2e/destination.spec.ts`: chọn N1 thấy ước tính, lệnh mở khóa mang điểm đến;
      bỏ qua thì không kèm. Sửa kiểm thử mũ chờ máy ảnh giả có khung hình (trước đó chập chờn).

## AC

- Chọn Bãi tòa N1 cho N-02: thẻ "Ước tính tới Bãi tòa N1 · 2.637đ · 0,1 km · khoảng 1 phút" và
  đường vẽ trên bản đồ (CSDL nháp, `ROUTING_ADAPTER=fake`); mở khóa gửi `destination_station_id`.
- Dịch vụ tìm đường lỗi (ORS không có khóa, Bãi quảng trường): câu "App chưa vẽ được đường tới…",
  nút mở khóa vẫn còn.
- Chuyến không có điểm đến: chọn N1 giữa chuyến thì bản đồ vẽ đường, nhãn "Đúng tuyến", câu km tính
  theo thực tế.

## Verification

- `npx playwright test e2e/destination.spec.ts e2e/unlock-taps.spec.ts e2e/unlock-helmet.spec.ts`:
  12 qua (hai khổ).
- Ảnh ở `shots/10-2-diem-den/`: `the-xe-chon-diem-den`, `diem-den`, `diem-den-uoc-tinh`,
  `diem-den-chua-ve-duoc` (390 và 1440); `chuyen-chua-co-diem-den`, `chuyen-chon-diem-den` (390),
  `chuyen-co-diem-den` (390 và 1440), `chuyen-doi-diem-den` (1440).

## Hoãn

- Chọn điểm đến từ panel Xe đang giữ (hiện chỉ từ thẻ xe và giữa chuyến).
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
