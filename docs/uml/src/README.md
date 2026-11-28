# Sơ đồ use case và sơ đồ hoạt động – nguồn sinh hình

- `uc-model.md`: 9 tác nhân, 49 use case (UC01–UC49) theo 9 tiến trình DFD mức 1, kèm tiến trình DFD, FR và quan hệ include/extend. Sửa mô hình ở đây trước.
- `uc/*.uc` → `uc.mjs` → `../uc/*.png`: sơ đồ use case tổng quát (`p0`) và 9 sơ đồ phân rã (`p1`–`p9`). Tọa độ đặt tay; script báo đường cắt, đường xuyên hình, đè chữ. `p0` cố ý còn 3 chỗ cắt (từ 28/11/2026). Nhóm 3, 4, 6 mỗi nhóm đều nối với Người thuê, Dịch vụ AI và một tác nhân bên phải (Nhân viên vận hành hoặc Quản trị viên); hai use case cùng nối ba tác nhân nằm ngoài ranh giới thì bắt buộc cắt nhau ít nhất một lần, nên ba cặp cho tối thiểu 3 chỗ cắt. Trước khi thêm nhóm 3 cho Nhân viên vận hành (UC47) là 1 chỗ cắt.
- `act/*.act` → `act.mjs` → `../act/*.png`: 49 sơ đồ hoạt động có làn. Cú pháp và luật vẽ ở `act-guide.md`; script báo lỗi ngữ nghĩa UML (nút quyết định thiếu điều kiện, vòng lặp không qua nút hợp…), đường cắt, đè nhãn.
- `notes/ucNN.json`: bản nháp chữ cho slide (tác nhân, bắt đầu khi, kết thúc khi, ý chính, lời nói). Chữ cuối cùng nằm trong bộ slide. Số tiến trình DFD và mã FR chỉ giữ ở `uc-model.md` để tự dò; slide không ghi.
- `uml-rules.md`, `vi-presentation-voice.md`: quy tắc UML có nguồn và quy tắc giọng chữ tiếng Việt dùng khi audit.
- `place.mjs`: dò bố cục use case tự động (đã dùng để thử sơ đồ tổng quát), `legend.mjs`: ảnh ký hiệu cho slide quy ước, `montage.mjs`: ghép ảnh để soát.

Chạy (Node 20, font Arial của Windows): `npm install opentype.js@1.3.4 @resvg/resvg-js@2.6.2`, rồi `node uc.mjs uc ../uc` và `node act.mjs act ../act`. PNG xuất gấp đôi kích thước.

Bộ slide: https://claude.ai/artifact/SSWKnzmQDD479hYdGHC7o9 (62 slide, cùng màu và font với bộ DFD).

Nguồn đã đồng bộ theo bản sửa 25-11 ("Use case và sơ đồ hoạt động xe hai bánh UEH (bản sửa 25-11).pdf") ngày 27/11/2026. Ngày 28/11/2026 cập nhật theo UX lần 4: thêm UC47–UC49 (danh sách và chi tiết chuyến, theo dõi khiếu nại và báo hỏng, cấu hình hệ thống), vẽ lại uc04, uc05, uc07, uc09, uc27, uc30 và sơ đồ p0, p1, p3, p7, p9.
