# Spec 9.3, 9.9 (giao diện): Khối gợi ý AI trên chi tiết Báo hỏng và Khiếu nại

## Intent

Nhân viên mở phiếu Báo hỏng hay khiếu nại cần thấy ngay AI đoán gì và gợi ý đó so với quyết định của nhân viên ra sao. Câu "Kết quả AI chỉ để tham khảo." luôn đi kèm, và quyết định của nhân viên mới là kết quả chính thức (NFR-20). Backend đã gộp: cột `ai_category`, `ai_severity` của phiếu (9.3), `ai_category`, `ai_summary` của khiếu nại (9.9).

## Tasks

- [x] Thêm `admin/AiSuggestion.tsx` dùng chung: nền mist; câu AI đoán gì ở cỡ 16px đậm; vài dòng so với quyết định của nhân viên; câu "Kết quả AI chỉ để tham khảo" kèm ai là người chốt. Không có nhãn mono.
- [x] `damageData.damageAiView` (có test):
  - Câu AI đoán theo dạng "AI đoán lỗi gãy vỡ, mức nặng".
  - Chưa nhân viên nào sửa loại hay mức: ghi "Phiếu đang dùng loại và mức này". Mức nặng thì thêm "Xe đã vào bảo trì theo mức nặng. AI đoán sai thì đổi mức ở dưới."
  - Nhân viên đã sửa: ghi chốt khác hay chốt đúng gợi ý.
  - AI chưa phân loại: nhân viên tự chọn.
  - Phân biệt người sửa bằng `changes[].actor_id`; AI ghi với `actor_id = null`.
- [x] `complaintData.complaintAiView` (có test):
  - Ghi loại AI xếp và lời tóm tắt.
  - Quản trị viên đã đổi loại thì nói rõ.
  - AI chưa phân loại thì Quản trị viên tự chọn.
  - Ô "Loại khiếu nại" chuyển ra ngoài khối AI, vì đó là quyết định của người.
- [x] `lib/format.lowerFirst`: viết thường chữ đầu khi ghép tên loại vào giữa câu, giữ nguyên từ viết tắt ("GPS nhiễu").

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Có nền mist, câu "Kết quả AI chỉ để tham khảo.", quyết định của nhân viên nằm ngoài khối | Ảnh `dmg` 1440×900, 1366×768 và ảnh `cmp` 1440×900, 1366×768 trên CSDL nháp (người thuê gửi 2 phiếu, 1 khiếu nại; FakeLlm phân loại) |
| Mức nặng do AI chép sang thì nói xe đã vào bảo trì và cách sửa | `damageAi.test.ts`; ảnh `dmg-major` |
| Người dùng không thấy cột `ai_*` | Không đổi API (AD-21) |

## Hoãn

- Nhãn mono "Loại lỗi", "Mức độ" của màn Báo hỏng (do nhánh IoT dựng) giữ nguyên.
