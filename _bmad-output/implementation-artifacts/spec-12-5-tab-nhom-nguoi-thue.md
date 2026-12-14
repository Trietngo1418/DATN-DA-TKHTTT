# Spec 12.5 (giao diện): Tab Nhóm hành vi trong Báo cáo thống kê (QT-25)

## Intent

Quản trị viên mở `/admin/bao-cao/nhom-hanh-vi` khi đặt giá cho học kỳ mới và đọc được ngay nhóm nào trả nhiều so với số người, mỗi nhóm là ai và nên làm gì với họ (bảng giá, nhắc, bãi xe). Backend đã gộp: `GET /staff/reports/behavior` (12.5), `GET/PATCH /staff/behavior-clusters`, `POST /staff/behavior-clusters/runs` (11.7). Bố cục theo nghiên cứu KPI 14/12/2026 mục 4.3.

## Tasks

- [x] `reports/behaviorData.ts` (có test):
  - Câu kết luận chọn nhóm có tỉ lệ doanh thu trên số người cao nhất. Dưới 1,3 lần thì nói doanh thu chia đều.
  - Câu "là ai" gồm số người, chuyến mỗi tuần, km mỗi chuyến, đi giữa hay trong cơ sở, cao điểm hoặc cuối tuần.
  - Việc nên làm xét theo thứ tự tiền, đi nhiều, ít đi, cuối tuần, cao điểm, quãng ngắn.
  - Câu cho biểu đồ nêu nhóm đi nhiều.
- [x] `reports/Behavior.tsx`:
  - Khối đầu có câu kết luận và nút "Mở bảng giá".
  - Biểu đồ thanh tỉ trọng người, chuyến, doanh thu theo nhóm. Nhóm đi nhiều mang nhãn "Đi nhiều".
  - Thẻ từng nhóm có câu là ai, số chuyến và doanh thu, nhãn việc nên làm cùng câu, và "Đổi tên" (sửa tại chỗ hoặc về tên gợi ý). Nhóm "Khác" không đổi tên được.
  - Lọc Loại xe dùng bộ lọc chung. Lọc loại người thuê qua `?nguoi-thue=`. Không có lọc Cơ sở hay kỳ, vì số liệu là 30 ngày của lần chia nhóm.
  - "Chạy lại" hỏi trạng thái mỗi 2 giây rồi tải lại (dùng `useRerun` của 11.5).
- [x] `Reports.tsx` (thêm, không đổi hành vi cũ): `ReportsFrame` có thêm prop `periodFilter` (mặc định true) và `extraFilters`.
- [x] `index.tsx`: `nhom-hanh-vi` → `<Behavior />` dưới quyền `behavior.view`.
- [x] `copy/admin.ts`: chữ lỗi `BEHAVIOR_CLUSTER_STALE`, `BEHAVIOR_CLUSTER_NOT_FOUND`, `ML_RUN_IN_PROGRESS`. Đổi tên lỗi thì tải lại số liệu.

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Biểu đồ người, chuyến, doanh thu theo nhóm; lọc loại người thuê và Loại xe | Ảnh `beh` 1440×900, 1366×768 trên CSDL nháp (`seed-history --profile ml`, chạy lại phân nhóm). Ảnh `beh-staff` với `?nguoi-thue=staff`: câu kết luận đổi |
| Chỉ số tổng hợp; nhóm dưới 5 người là "Khác" | Ảnh `beh-end`: "3 người thuộc các nhóm dưới 5 người, gộp lại để không nhận ra được ai." |
| Đánh dấu nhóm có tỉ trọng chuyến gấp đôi tỉ trọng người | Cờ `standout` của API; nhãn "Đi nhiều" và câu biểu đồ; `behaviorData.test.ts` |
| Đổi tên, chạy lại ngay trên tab | Ảnh `beh-low` (form đổi tên mở) |
| Nhân viên vận hành không thấy tab | Ảnh `rep-op` (không có thanh tab); vào thẳng URL thì về `/admin` |

## Hoãn

- Làm lại theo luật trình bày 14/12/2026 (khối đen đầu trang, không nhãn mono, không chú thích nhỏ). Khối đen có số lớn là tỉ trọng doanh thu của nhóm trả nổi bật, việc nên làm và nút "Mở bảng giá"; hai dòng dưới là việc của hai nhóm khác. Biểu đồ bỏ nhãn lặp ở từng thanh. Thẻ nhóm bỏ dòng số chuyến, tiền cỡ 12px.

- Tên gợi ý của backend có thể trùng (ví dụ "Đi ngắn trong khuôn viên 2"). Quản trị viên đổi tên trên tab.
- Không có so sánh với kỳ trước vì mỗi lần chia nhóm là một cửa sổ 30 ngày (luật KPI số 6).
