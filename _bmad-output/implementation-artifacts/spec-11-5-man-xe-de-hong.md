# Spec 11.5 (giao diện): Màn Nguy cơ hỏng QT-08

## Intent

Nhân viên đầu ca mở `/admin/nguy-co-hong` là biết xe nào kiểm tra trước, vì sao, và chuyển xe vào bảo trì ngay từ danh sách. Backend (`GET /staff/failure-risk`, `POST /staff/failure-risk/runs`, `GET /staff/ml/runs/{id}`) đã gộp từ nhánh học máy; phần này dựng màn theo luật KPI (câu kết luận trước, tối đa 3 ngoại lệ, đơn vị trên số, không lộ mã đặc trưng).

## Tasks

- [x] `risk/riskData.ts` (có test): khả năng hỏng làm tròn phần trăm nguyên (1–99%), yếu tố viết bằng lời thường kèm đơn vị ("báo hỏng 10 lần trong 90 ngày, đổ 3 lần"), việc nên làm theo yếu tố lớn nhất ("kiểm tra phanh", "xem lại chỗ từng hỏng"), 3 xe chưa bảo trì đứng đầu, số xe trúng của lần đánh giá.
- [x] `risk/FailureRisk.tsx`:
  - Khối "Nên kiểm tra trước": câu "Kiểm tra N-31, N-12 và N-13 trước khi cho thuê.", mỗi xe một dòng gồm việc nên làm, vì sao, loại xe, khả năng hỏng, nút "Vào bảo trì". Không có xe nào thì câu yên tâm; chưa có lần chạy thì nói rõ. Dòng nhỏ cuối khối: độ trúng của lần kiểm gần nhất so với luật theo km, "Kết quả AI chỉ để tham khảo. Hệ thống không tự chuyển xe vào bảo trì."
  - Bảng mọi xe xếp theo hạng: hạng (chấm đỏ cho 3 xe cần kiểm trước), xe, khả năng hỏng, vì sao, trạng thái, nút "Vào bảo trì" dạng chữ; bấm dòng mở chi tiết Xe.
  - Lọc Cơ sở trên URL (`?co-so=`); "Chạy lại" chỉ Quản trị viên, hỏi trạng thái lần chạy mỗi 2 giây, xong thì tải lại danh sách.
  - Chuyển bảo trì qua `POST /staff/vehicles/{id}/maintenance` (quyền `fleet.command`), lý do bị chặn hiện bằng chữ.
- [x] `risk/queries.ts`: `useFailureRisk`, `useRerun` (dùng lại cho Nhóm hành vi), `useEnterMaintenance`.

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Danh sách xếp giảm dần, yếu tố bằng tiếng Việt | `riskData.test.ts`; ảnh `risk` 1440×900, 1366×768 trên CSDL nháp sau `seed-history --profile ml` và chạy lại mô hình |
| Xe vẫn sẵn sàng tới khi nhân viên bấm chuyển bảo trì; hệ thống không tự chuyển | Ảnh `risk-act`: bấm "Vào bảo trì" N-31 → dòng N-31 thành Bảo trì, khối đầu chuyển sang N-12, N-13, N-25 |
| Nhân viên vận hành xem được, chỉ Quản trị viên chạy lại | Ảnh `risk-op` không có nút; API trả 403 (test của nhánh học máy) |

## Hoãn

- Làm lại theo luật trình bày 14/12/2026:
  - Khối đen có mã xe dễ hỏng nhất làm số lớn, vì sao, việc nên làm và nút đảo màu "Vào bảo trì". Hai xe kế tiếp nằm ở dòng dưới, có nút riêng.
  - Thẻ độ trúng là hai dòng số (danh sách so với xếp theo km) cùng câu "Kết quả AI chỉ để tham khảo".
  - Cột trạng thái để trống khi xe sẵn sàng.

- Không có khối mô hình riêng trên panel xe; bấm dòng mở chi tiết Xe.
