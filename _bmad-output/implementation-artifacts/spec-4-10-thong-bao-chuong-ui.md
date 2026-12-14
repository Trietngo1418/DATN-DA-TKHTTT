---
title: 'Story 4.10 (phần thông báo, giao diện): chuông có số chưa đọc và màn Thông báo'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'f5cf47b'
---

## Intent

Backend thông báo đã có (`GET /me/notifications`, `POST /me/notifications/{id}/read`, SSE
`support.notification_created`). Phần này nối chuông với số chưa đọc thật và dựng màn Thông báo
NT-25 cho sáu loại của FR-20 (UC46, UX-DR23). Màn Chuyến đang chạy của 4.10 làm riêng sau.

## Tasks

- [x] `lib/streamHub.ts`: một luồng SSE `/api/v1/stream` dùng chung cho mọi màn của Người thuê,
      mở khi có màn nghe đầu tiên, đóng khi màn cuối rời đi; phát cả trạng thái kết nối (màn chờ xe
      của story 4.8 dùng để biết khi nào phải tự hỏi server). Hook `useStreamEvents`,
      `useStreamStatus` ở `api/stream.ts`.
- [x] Chuông trong `AccountBar`: số chưa đọc lấy từ `GET /me/notifications`; SSE báo thông báo mới
      thì đặt ngay số server gửi kèm rồi tải lại danh sách; nối lại luồng thì tải lại để bù.
      Nhãn đọc màn hình "Thông báo, 3 thông báo chưa đọc".
- [x] `lib/notifications.ts`: tiêu đề, một câu và lối đi tiếp cho từng loại, số thật lấy từ
      `payload` (đọc có kiểm kiểu, thiếu thì câu không có số): Chuyến kết thúc (cước, phút, km →
      chi tiết chuyến), số dư thấp hoặc nợ cước (→ nạp tiền), báo hỏng đã xử lý (→ khiếu nại và báo
      hỏng), cước tới 80% số dư (→ chuyến đang chạy), kết quả khiếu nại (số tiền hoàn), yêu cầu trả
      xe (→ chuyến đang chạy).
- [x] Màn `/app/thong-bao`: mới nhất trước, chấm đen và chữ đậm cho thông báo chưa đọc, mốc giờ
      "Hôm nay · 17:40" (`lib/when.ts`, theo giờ Việt Nam); mở một thông báo thì gọi đánh dấu đã đọc
      và đi tới màn liên quan, số trên chuông giảm theo số server trả. Rỗng: một câu và nút "Về bản
      đồ xe".
- [x] `routes/app/paths.ts` gom đường dẫn ngoài menu (nạp tiền, chuyến đang chạy `/app/chuyen`, chi
      tiết chuyến `/app/lich-su/<id>`).

## AC

- Lan Anh có 3 thông báo chưa đọc: chuông hiện "3"; mở "Số dư còn 6.500đ" thì sang màn nạp tiền,
  quay lại thấy chuông "2" và dòng đó hết chấm.
- Thu Hà chưa có thông báo: câu rỗng và nút "Về bản đồ xe".
- Mỗi loại một tiêu đề riêng, payload thiếu không in "undefined" (test `lib/notifications.test.ts`).

## Verification

- `npx vitest run src/lib/notifications.test.ts src/lib/streamHub.test.ts src/lib/when.test.ts`.
- Ảnh ở `shots/4-10/` (390 × 844, 1440 × 900): bản đồ có chuông, danh sách, sau khi mở một thông
  báo, danh sách rỗng. Thông báo mẫu tạo trên CSDL nháp riêng của agent.

## Hoãn

- Màn Chuyến đang chạy và nhắc 80% trên màn (phần 4.11 của story gộp): làm cùng các màn chuyến.
- Chưa chạy thử SSE sống (thông báo tới khi đang mở màn) vì cần nghiệp vụ thật phát thông báo trong
  cùng tiến trình API; phiên chính kiểm ở lượt E2E với Trình giả lập.
- Lối đi tới chi tiết chuyến và mục Khiếu nại và báo hỏng trỏ tới màn sẽ dựng sau trong cùng đợt.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
