---
title: 'Story 4.5: Bản đồ xe cho Người thuê, link QR trên Xe và màn Bảng giá'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '2538a4c'
---

## Intent

Người thuê đã đăng nhập dùng cùng bản đồ xe với Khách nhưng thấy giá theo loại của mình và thẻ
số dư có lối nạp tiền; QR dán trên xe mở thẳng thẻ của đúng xe đó; màn Bảng giá xem được cả khi
chưa đăng nhập (FR-06, FR-07, FR-35 hiển thị; NT-01, NT-02, NT-04; UX-DR28).

## Tasks

- [x] `GET /api/v1/public/qr/{qr_token}` (fleet, công khai): Xe theo mã QR, cùng dạng
      `PublicVehicleOut`, không trả mã QR; mã lạ trả 404 `VEHICLE_NOT_FOUND`.
- [x] `/app` (route `/app/*`): Người thuê thấy giá theo loại của mình trên thẻ xe ("Giá giảng viên,
      nhân viên"), lối "Xem bảng giá", thẻ số dư ở đáy (có Nợ cước thì hiện nợ) với lối "Nạp tiền".
- [x] Link QR `/app/x/<qr_token>`: bản đồ mở với thẻ của đúng xe; xe không còn cho thuê (đang giữ,
      đang chạy, pin yếu, bảo trì) vẫn mở thẻ và nói lý do; mã lạ báo một câu kèm nút đóng; Khách
      bấm "Đăng nhập để thuê xe" thì quay lại đúng link QR sau khi đăng nhập.
- [x] `/app/bang-gia` (không chặn đăng nhập): phí mở khóa, giá mỗi phút, mỗi km của ba Loại xe cho
      hai loại Người thuê; loại của mình lên trước, nền nhạt và nhãn "Giá của bạn"; câu "Ví cần có
      từ 10.000đ mới mở khóa được".
- [x] Mục hoãn của 4.4: Esc đóng thẻ xe và trả tiêu điểm; chạm nền bản đồ đóng thẻ (đã có sẵn).
- [x] `VehicleCard` thêm tùy chọn (nhãn giá, lối bảng giá, ghi chú, nút của Người thuê, đích đăng
      nhập); mặc định giữ nguyên cho Khách và trang mở đầu. `MapView` không đổi.

## AC

- Mở `/app/x/<qr_token>` của N-05: bản đồ mở, chấm N-05 có vòng chọn, thẻ N-05 hiện.
- Mở link QR của xe bảo trì: thẻ hiện kèm câu "Xe này đang bảo trì. Bạn chọn xe khác trên bản đồ
  nhé."; mã QR không có: một câu báo và nút "Đóng" về `/app`.
- `/app/bang-gia` ở chế độ ẩn danh hiện đủ 6 dòng giá dạng "2.000đ"; Người thuê giảng viên thấy
  nhóm giảng viên, nhân viên lên trước.
- 360 px không cuộn ngang.

## Verification

- `uv run pytest -q tests/test_public_api.py` (thêm `test_xe_theo_ma_qr_tren_nhan`).
- `npx vitest run src/lib/qr.test.ts src/lib/tariffs.test.ts src/map/publicData.test.ts`.
- Ảnh chụp 390 × 844 và 1440 × 900 ở `shots/4-5/` (bản đồ Người thuê, QR N-05 cho Khách và Người
  thuê, QR xe bảo trì N-36, QR không có, bảng giá Khách và Người thuê).

## Hoãn

- Gom cụm chấm theo bãi ở khổ 360; lớp nhà, sân Cơ sở N (gồm ký túc xá) trên bản đồ `/app`.
- Danh sách xe thay thế cho bàn phím và trình đọc màn hình (Esc và trả tiêu điểm đã có).
- Báo lỗi và nút thử lại trên lớp bản đồ dùng chung với cú hạ cánh của trang mở đầu (thư mục
  `routes/landing` không thuộc nhóm này).
- Mô hình 3D trong thẻ xe (story 13.7); nút "Chọn điểm đến" (story 10.1).
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
