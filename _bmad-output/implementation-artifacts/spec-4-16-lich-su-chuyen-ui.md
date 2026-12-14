---
title: 'Story 4.16 (phần 4.17): Lịch sử chuyến và Chi tiết chuyến có lộ trình'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '75905ae'
---

## Intent

Người thuê xem lại các Chuyến đã đi và lộ trình trên bản đồ để đối chiếu khi thấy Cước lạ (FR-18,
NFR-05, UC18, NT-16, NT-17). Backend đã có `GET /me/trips` (trang, mới nhất trước) và
`GET /me/trips/{id}`; thiếu lộ trình nên thêm `GET /me/trips/{id}/track` dựng từ bản tin của Xe
trong khoảng mở khóa tới khóa (`positions.track` có sẵn), chỉ chủ Chuyến đọc được.

## Tasks

- [x] Backend: `rides.my_track` (Chuyến của người khác 404 `TRIP_NOT_FOUND` như `GET /me/trips/{id}`;
      Chuyến đang chạy thì tới bây giờ; quá 1 000 điểm thì lấy cách quãng, giữ điểm cuối),
      `TripTrackOut {line}`, route `GET /me/trips/{trip_id}/track`, kiểm thử FR-18/NFR-05.
- [x] `MapView` thêm prop tùy chọn `initialBounds` (khung đầu đặt vừa lộ trình, lề trên rộng cho
      ghim Bãi); mặc định không đổi.
- [x] `lib/trip.ts`: `trackBounds` (một điểm vẫn có khung nhỏ), `tripSeconds`; kiểm thử vitest.
- [x] Màn `/app/lich-su`: mỗi dòng có ngày giờ, mã xe và Loại xe, quãng đường, Bãi trả xe, Cước;
      Chuyến còn chạy có nhãn "Đang đi" và dẫn về màn Chuyến đang đi; theo trang `?trang=`; trống
      thì "Bạn chưa đi chuyến nào…" và nút "Về bản đồ xe".
- [x] Màn `/app/lich-su/:tripId`: bản đồ vẽ lộ trình (chấm xe ở điểm cuối, các Bãi), Cước lớn kèm
      dòng tách khoản, km tính theo đường app vẽ hay theo thực tế, thời gian, quãng đường, Bãi trả
      xe, đánh giá. Laptop hai cột (bản đồ trái, Cước phải). Không thấy chuyến thì màn lỗi có lối
      về lịch sử; chuyến chưa kết thúc thì lối về chuyến đang đi.
- [x] Route hai màn (chặn `requireRole("renter")`); `menu.test` đổi kỳ vọng mục Chuyến của tôi.

## AC

- Lan Anh có 11 chuyến trên CSDL nháp: danh sách mới nhất trước, chạm chuyến N-02 trả ở Bãi tòa N1
  thì thấy lộ trình 11 điểm từ Bãi ký túc xá lên N1 và Cước 6.265đ tách khoản.
- Tài khoản chưa đi chuyến nào thấy câu trống và nút về bản đồ.
- `GET /api/v1/me/trips/<id>/track` với Chuyến của người khác trả 404.

## Verification

- `uv run pytest -q tests/test_trip_flow.py` (17 qua, có `test_lo_trinh_chuyen_dung_tu_ban_tin_…`).
- Ảnh ở `shots/4-16-lich-su/` (390 × 844, 1440 × 900): `lich-su`, `lich-su-trong`,
  `chi-tiet-chuyen` (km theo thực tế), `chi-tiet-theo-duong` (km theo đường app vẽ).

## Hoãn

- AC ghi Chuyến người khác trả 403; backend trả 404 cho cả chi tiết lẫn lộ trình để không lộ chuyến
  có tồn tại. Giữ 404, chờ phiên chính quyết.
- Điểm lái và sự kiện lái trên lộ trình (mockup khung D) thuộc story 10.4, 10.5.
- Nút "Gửi khiếu nại cước" trên Chi tiết chuyến làm ở story 8.4.
- Bãi xuất phát chưa có trong `TripOut` nên dòng lịch sử chỉ ghi Bãi trả xe.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
