# C6. Bảng mô hình khái niệm của trình sinh

Kế hoạch: `_bmad-output/planning-artifacts/research/mo-phong-va-du-bao-2026-12-14/sim-forecast-research.md`, mục B2, B5 và C6.

## Intent

Hội đồng sẽ hỏi dữ liệu sinh dựa trên giả định nào. Tài liệu trình sinh đã liệt kê luật, nhưng chưa tách điều nào là giả định (tin là gần đúng, chưa kiểm được) với điều nào là đơn giản hóa (biết là khác thực tế). Mục mới ghi mục tiêu, đầu vào và đầu ra của trình sinh. Mỗi thành phần ghi rõ loại và kết quả kiểm đã có, kể cả giả định B2 về chọn xe ở bãi khác.

## Tasks

- `docs/du-lieu-lich-su-hoc-may.md`:
  - thêm mục "Mô hình khái niệm của trình sinh": mục tiêu, đầu vào, đầu ra, bảng chín thành phần, và việc chưa làm;
  - mục "Kết quả đánh giá" thêm năm dòng tóm tắt C1–C5, mỗi dòng kèm lệnh;
  - mục "Rủi ro" thêm số đo độ nhạy theo ngày mưa;
  - mục "Luật sinh" ghi rằng lượt mất được ghi lại.

## AC

- Mỗi thành phần có loại (giả định hoặc đơn giản hóa) và cột "Đã kiểm" dẫn tới số đo thật của C1–C5, không dẫn tới số dự kiến.
- Không dùng mã đối chiếu nội bộ (C1, B2…) trong bảng. Tài liệu đi vào báo cáo, người đọc không có ghi chú nghiên cứu.

## Verification

- Số trong bảng khớp các tệp kết quả: `c2-backtest-du-bao.md`, `c3-tham-dinh-dau-vao.md`, `c5-kiem-luat-goi-y.md` và spec C1.
- Không có mã nào bị đổi.

Lượt review gộp (một agent đọc mã) đối chiếu từng con số trong bảng với mã và tệp kết quả. Riêng con số 42–46% Chuyến dùng Xe ở bãi khác, agent đo lại trên 10 seed và được 42,2–46,3%.

Đã sửa theo review:
- cột "Đã kiểm" của Pin, Hỏng và Người thuê nay ghi "chưa kiểm với dữ liệu thật", vì mô hình chỉ tìm lại được luật gài sẵn;
- số phép kiểm và lệnh đi kèm ghi lại cho đúng;
- câu về NFR-21 bớt khẳng định;
- xác suất đi mỗi ngày là 0,75–0,88; giờ của người lẻ tẻ và vòng dạo rút đều trong khung;
- bỏ tham chiếu "ghi chú nghiên cứu" và tên cờ chưa có trong mã;
- "Lượt thuê đến" chuyển sang loại "Đơn giản hóa";
- mục tiêu ghi cả hai hồ sơ.

## Hoãn

- Buổi 15 phút để 3–5 sinh viên Cơ sở N xem bản đồ nhiệt bãi × khung giờ một tuần và chỉ chỗ lạ. Việc này cần người thật, phiên chính hoặc tác giả đồ án sắp xếp.
- Phép thử Turing: chưa có báo cáo thật để trộn.
