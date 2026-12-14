---
title: 'Màn Trợ giúp (chatbot) theo chuẩn app ở 390 và laptop; lối Báo hỏng mở thẳng xe'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'af6c52e'
---

## Intent

Màn Trợ giúp (NT-24, story 9.8) đã gộp khối chuyến đang đi, chatbot và số đội vận hành. Lượt này
đưa màn về chuẩn chung của app người thuê: mỗi màn một kết luận, không dòng ghi chú xám nhỏ, không
nhãn chữ hoa nhỏ trên tiêu đề, số mang nghĩa. Giữ thứ tự khối: chuyến trên cùng, chatbot ở giữa, số
đội vận hành dưới cùng. Lối Báo hỏng đi kèm câu trả lời mở thẳng `/app/bao-hong/:code` khi lượt hỏi
đáp nhắc mã xe.

## Tasks

- [x] Bỏ dòng ghi chú xám "Chatbot chỉ trả lời…" (NFR-20 vẫn giữ ở server: bot không có công cụ ghi;
      câu trả lời tự dẫn người thuê sang màn cần làm).
- [x] Số đội vận hành: bỏ nhãn mono chữ hoa "ĐỘI VẬN HÀNH", tiêu đề thường "Đội vận hành" màu mực,
      số lớn, nút "Gọi đội vận hành".
- [x] Ô hỏi một hàng: nút "Gửi" nằm trong ô (thay nút xám rộng cả hàng); bám đáy màn khi cuộc trò
      chuyện dài, lượt cuối cuộn lên trên ô hỏi (`scroll-mb`).
- [x] Lúc chờ trả lời: bong bóng xám "Đang trả lời…" nhấp nháy nhẹ (tắt khi giảm chuyển động).
- [x] Laptop rộng (xl, ≥ 1280): thẻ rộng 1040px, chatbot cột trái, khối chuyến và số đội vận hành
      cột phải; dưới 1280 giữ một cột như điện thoại.
- [x] Lối Báo hỏng: `vehicleCodeOf(reply, question)` tìm mã dạng "N-05" (có gạch nối) trong câu trả
      lời rồi câu hỏi; có mã thì nút "Báo hỏng xe N-05" mở `damagePath(code)`, không có thì vẫn mở
      mục Khiếu nại và báo hỏng. Có test (tên bãi "N1", "4G", "QR-code" không bị nhận nhầm).

## Acceptance Criteria

- Given màn Trợ giúp ở 390×844, when chưa hỏi, then thấy câu hỏi hay gặp, ô hỏi có nút Gửi, số đội
  vận hành với tiêu đề thường; không còn dòng ghi chú xám, không nhãn chữ hoa nhỏ.
- Given cuộc trò chuyện dài hơn một màn, when cuộn, then ô hỏi luôn ở đáy màn và câu trả lời mới
  nhất nằm trên ô hỏi.
- Given câu hỏi "Xe N-05 bị hỏng phanh thì báo thế nào?", when bot trả lời kèm lối Báo hỏng, then nút
  là "Báo hỏng xe N-05" và mở `/app/bao-hong/N-05`; câu hỏi không có mã thì nút mở mục Khiếu nại và
  báo hỏng.
- Given laptop 1440×900 có chuyến đang đi, then chatbot cột trái, khối chuyến rồi số đội vận hành cột
  phải, không cuộn ngang; ở 360 px không cuộn ngang.

## Verification

- `npx vitest run` 405 passed (thêm 2 test `vehicleCodeOf`); `npx tsc -b`, `npx biome check src`,
  `npm run lint:copy` 0 lỗi.
- Ảnh: `shots/tro-giup/` — `tro-giup`, `tro-giup-hoi` (+ `-full`), `tro-giup-dang-di` (+ `-full`,
  chuyến giả lập bằng route stub) ở 390 và 1440; `tro-giup-dai-390` (ô hỏi bám đáy).

## Hoãn

- Server chưa trả mã xe riêng trong `ChatOut`; app đọc mã từ chữ. Khi bot thêm trường `vehicle_code`
  thì thay `vehicleCodeOf` bằng trường đó.
