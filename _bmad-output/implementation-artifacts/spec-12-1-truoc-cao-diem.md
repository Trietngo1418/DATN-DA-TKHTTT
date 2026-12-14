# Spec 12.1 (phần bản đồ): Khối "Trước cao điểm" và dải số theo luật trình bày 14/12

## Intent

Nhân viên trên bản đồ đội xe biết trước khung cao điểm kế tiếp: bãi nào sẽ thiếu, thiếu bao nhiêu xe, lấy xe từ bãi nào cùng Cơ sở, còn bao lâu. Dữ liệu từ `/staff/forecasts` (có sẵn), theo nghiên cứu KPI 14/12/2026 mục 4.4. Cùng đợt, dải số và hàng việc đổi sang luật trình bày mới.

## Tasks

- [x] `fleet/peakData.ts` (có test):
  - Lấy khung cao điểm chưa bắt đầu gần nhất của Cơ sở đang xem (giờ cao điểm theo `peakSlotHour`). Đang trong cao điểm thì lấy khung ngày mai.
  - Bãi thiếu được tính bằng `vehiclesNeeded(dự báo)` trừ số xe sẵn sàng lúc này, xếp bãi thiếu nhiều trước.
  - Bãi cho xe lấy bằng `donorAtPeak`, chỉ trong cùng Cơ sở.
  - Thời gian còn lại ghi kiểu "2 giờ 10".
- [x] `fleet/PeakBlock.tsx`, đặt dưới dải số ở cột trên trái:
  - Tiêu đề 16px "Cao điểm 15h–18h, còn 2 giờ 10", hoặc "… ngày mai, …".
  - Số lớn "Thiếu 4 xe", kèm câu nêu bãi thiếu và bãi lấy xe.
  - Tối đa hai bãi thiếu khác. Đủ xe thì một câu yên tâm.
  - Số xe sẵn sàng đếm từ ảnh chụp đội xe đang sống. Bấm bãi thì mở panel bãi. Chỉ hiện khi có quyền `forecast.view`.
- [x] Dải số (`MonitorStrip`):
  - Tiêu đề 16px. Việc gấp nhất là số lớn, ví dụ "Thiếu 1 xe", "Hết xe 1 giờ 10" hay "2 việc trễ", kèm một câu 16px.
  - Việc khác là dòng 16px có chấm. Bỏ dòng nhỏ "số trong ngưỡng". Không có gì thì chỉ có câu yên tâm.
- [x] Hàng việc (`WorkQueue`) có tiêu đề 16px đậm "3 việc đang chờ". Chữ trong `TaskRow` và chân bảng từ 13px trở lên.
- [x] Thêm `admin/hero.tsx` (`HeroBlock`, `NumberRow`, `heroButtonClass`) để các màn số liệu quản trị dùng chung.

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Nêu bãi sẽ thiếu ở cao điểm kế tiếp, số xe cần chuyển, bãi lấy xe cùng Cơ sở, thời gian còn lại | `peakData.test.ts` (3 test); ảnh `mon` 1440×900 và 1366×768 |
| Dải số có một số lớn, không dòng nhỏ khi đã có việc | `monitorData.test.ts`; ảnh `mon` |
| Không che chú thích, nút phóng to hay thanh camera 3D | Ảnh `mon` 1366×768, `mon3d` 1366×768 |

## Hoãn

- Chú thích trạng thái xe ở góc dưới trái (của phiên chính) vẫn dùng nhãn mono.
