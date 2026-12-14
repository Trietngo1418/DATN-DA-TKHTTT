---
title: 'Story 4.14 (giao diện): màn Kết thúc chuyến và đánh giá Chuyến'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '1d7c6a1'
---

## Intent

Người thuê vừa trả xe thấy Cước chốt tách từng khoản, km tính theo đường app vẽ hay theo thực tế,
số dư mới, Nợ cước nếu có (FR-13, NFR-04, NT-15), rồi chấm 1 đến 5 sao kèm nhận xét tùy chọn
(FR-15, UC17). Dữ liệu từ `GET /me/trips/{id}`, `GET /me/wallet`, `POST /me/trips/{id}/rating`.

## Tasks

- [x] Màn `/app/chuyen/xong/:tripId`: nhãn "N-05 đã khóa ở Bãi tòa N1", "Cước chuyến" cỡ lớn kèm
      dòng cách tính bằng tiền, câu "Quãng đường tính cước 0,5 km theo đường app vẽ" (hoặc "theo
      thực tế" khi `billed_by_route=false`), thời gian, quãng đường đã đi, "Đã trừ từ ví, còn …";
      có Nợ cước thì khối đỏ riêng với lối "Nạp tiền"; dòng "Điểm lái" giữ chỗ (story 10.5).
- [x] Đánh giá: 5 sao là nhóm radio, mỗi sao vùng chạm 44 × 44; chọn sao mới hiện ô nhận xét
      (tối đa 500 ký tự) và nút "Gửi đánh giá"; gửi xong "Cảm ơn bạn đã đánh giá chuyến này."; mở
      lại màn thì hiện số sao đã chấm. Bỏ qua thì không gọi API, "Xong" về bản đồ.
- [x] Chuyến chưa đóng thì lối về chuyến đang đi; chuyến lạ thì báo không tìm thấy.
- [x] Route `/app/chuyen/xong/:tripId` (chặn `requireRole("renter")`).

## AC

- Chuyến N-02 đổi điểm đến giữa chừng: "theo thực tế"; chuyến có điểm đến từ lúc mở khóa, đi đúng
  tuyến, trả đúng bãi: "theo đường app vẽ".
- Chọn 4 sao, nhập nhận xét, gửi: Chuyến lưu `rating=4` và nhận xét.

## Verification

- Ảnh ở `shots/4-12-4-14/` (390 × 844, 1440 × 900, chụp cả trang): `xong`, `xong-chon-sao`,
  `xong-da-danh-gia`.

## Hoãn

- Backend ghi đè khi đánh giá lại (AC gốc nói 409): app không cho gửi lần hai nên không lộ ra;
  phiên chính quyết có đổi backend hay sửa AC.
- Chưa chụp trạng thái có Nợ cước trên màn này (mã đã có, cùng khối với màn Ví).
- Điểm lái, "Xem chỗ phanh gấp trên lộ trình", hoạt cảnh 3D xe đã khóa: story 10.5 và 3D.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
