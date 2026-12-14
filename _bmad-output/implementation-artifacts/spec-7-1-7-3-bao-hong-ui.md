---
title: 'Story 7.1 + 7.3 (giao diện người thuê): Báo hỏng xe, ghi chú lỗi nhẹ, lý do lỗi nặng trên thẻ xe'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'a46a03e'
---

## Intent

Người thuê báo hỏng một xe với loại lỗi, mô tả và 1–3 ảnh (FR-19, UC31, NT-22), rồi theo dõi
phiếu trong "Khiếu nại và báo hỏng" (FR-54). Xe có Báo hỏng nặng chưa xong không cho thuê và thẻ
xe nêu đúng lý do; xe chỉ có Báo hỏng nhẹ vẫn thuê được và thẻ hiện ghi chú (FR-26, FR-10). Backend
phiếu đã có ở 3ef005a (`POST /me/damage-reports` multipart, `damage_notes` trên xe công khai,
`MAJOR_DAMAGE_OPEN` ở kiểm tra mở khóa). Phía quản trị (`/admin/bao-hong`) không thuộc phần này.

## Tasks

- [x] Màn `/app/bao-hong/:code` (`?chuyen=` gắn Chuyến vừa trả): chọn loại lỗi (lốp, phanh, tay
      lái, xích và bàn đạp, gãy vỡ, khác), chụp tối đa 3 ảnh bằng khung chụp chung (có lối quay
      lại form và "Chọn ảnh có sẵn"), xem trước và bỏ từng ảnh, mô tả không bắt buộc tối đa 1.000
      ký tự. Thiếu loại lỗi hay ảnh thì báo ngay dưới ô, không gửi. Lối về theo nơi mở: chuyến
      đang chạy, chi tiết chuyến vừa trả, hoặc bản đồ xe. Mã xe không có thì báo không tìm thấy.
- [x] Gửi `POST /me/damage-reports` dạng multipart (`useSubmitDamage`), xong thì sang mục đó ở
      `/app/ho-tro/bao-hong/:id` với dòng "Báo hỏng đã gửi, app sẽ báo bạn khi xe sửa xong."
- [x] Lối vào: nút "Báo hỏng" trên màn Chuyến đang chạy (trước đây dẫn tới danh sách), "Báo hỏng
      xe vừa đi" ở màn Kết thúc chuyến, "Báo hỏng xe này" trên thẻ xe.
- [x] Chi tiết mục Báo hỏng: loại lỗi, lúc xong (`closed_at`), câu theo trạng thái, ảnh đã gửi
      (URL `/api/v1/media/...` có kiểm quyền); không có mô tả thì ghi rõ. Danh sách: Báo hỏng
      không mô tả thì dòng phụ hiện loại lỗi. Sửa mã trạng thái Báo hỏng thành `new`,
      `in_progress`, `resolved` (8.6 đoán `done`).
- [x] Thẻ xe: lỗi nhẹ hiện "Xe có lỗi nhẹ đang chờ sửa: phanh. Xe vẫn đi được.", vẫn có nút mở
      khóa. Thẻ mở từ QR của xe đang bảo trì vì lỗi nặng hiện "Xe này đang chờ sửa một lỗi nặng
      nên chưa cho thuê."
- [x] Backend nhỏ: `PublicVehicleOut.damage_major` (fleet đăng ký nguồn qua
      `register_damage_block`, maintenance cung cấp `open_major_vehicles`, không import chéo);
      `GET /public/qr/{token}` nay cũng trả `damage_notes`. Test mở rộng trong
      `test_damage_reports.py`.
- [x] `lib/damage.ts` `damageProblems`, `addPhotos`, `damageList` (vitest); e2e
      `damage-report.spec.ts` (kiểm tại chỗ, multipart, ghi chú thẻ xe) ở 360 và 1366.

## AC

- Bấm "Gửi báo hỏng" khi chưa chọn gì: hai câu báo đỏ dưới loại lỗi và ảnh, không có yêu cầu nào
  gửi đi.
- Chọn "Phanh", chụp 2 ảnh, ghi mô tả, gửi: sang mục "Báo hỏng · Xe N-05" trạng thái "Mới", thấy
  2 ảnh; danh sách "Khiếu nại và báo hỏng" có dòng mới ở đầu.
- Nhân viên đặt mức nhẹ rồi đóng phiếu: mục thành "Đã xong", có "Xong lúc".
- Phiếu nhẹ còn mở của N-05: thẻ N-05 hiện ghi chú "phanh", vẫn mở khóa được.
- Phiếu của N-09 được đặt mức nặng: N-09 biến khỏi bản đồ, link QR của N-09 mở thẻ với lý do lỗi
  nặng, không có nút thuê.

## Verification

- `uv run pytest -q` (backend), `npx tsc -b && npx vitest run && npx biome check src && npm run
  lint:copy`, `npx playwright test e2e/damage-report.spec.ts e2e/unlock-taps.spec.ts`.
- Ảnh ở `shots/7-1-7-3/` (390 và 1440): `bao-hong-form`, `bao-hong-thieu`, `bao-hong-chup`,
  `bao-hong-du`, `bao-hong-da-gui`, `bao-hong-da-xong`, `ho-tro`, `the-xe-loi-nhe`,
  `the-xe-loi-nang`. Dữ liệu trên CSDL nháp; nhân viên đặt mức và đóng phiếu qua API.

## Hoãn

- Hộp thoại "Trả xe này ở bãi gần nhất" (phần 7.4) đã có từ story 4.10 theo `return_requested`
  của Chuyến, phần này không đổi.
- Chấm của xe đang bảo trì trên thẻ mở từ QR vẫn tô màu sẵn sàng (thẻ xe dùng chung với trang mở
  đầu); để phiên chính quyết khi review.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
