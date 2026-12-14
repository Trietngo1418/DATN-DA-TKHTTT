# Spec 11.6: Dự báo lượt thuê theo Bãi xe và khung giờ

`ui: false`. Phủ FR-43 (mô hình và gợi ý; hiển thị ở story 12.1), NFR-21; AD-22.

## Intent

Mỗi ngày job `ml.forecast.run` dự báo lượt thuê 7 ngày tới cho từng Bãi xe theo khung 3 giờ và ghi bảng D16. Màn hình đọc qua `GET /staff/forecasts`, kèm gợi ý thêm hoặc bớt Xe để chuẩn bị trước cao điểm.

## Tasks

- [x] `forecast.fit` trả `outputs` (Bãi xe, đầu khung, lượt dự báo ≥ 0). Thuật toán giữ bản 11.1 vì đạt mục tiêu ở mọi tổ hợp, có ghi memlog.
- [x] Bảng `demand_forecast` (`app/ml/results.py`, migration `0071`): khóa (`run_id`, `station_id`, `slot_start`), `predicted_rentals`, `suggestion` ∈ {add, remove, keep}. Publisher ghi cùng giao dịch với `model_run` thành công và nối Bãi xe theo tên; tên Bãi trùng nhau thì báo lỗi.
- [x] `suggest(predicted, available)`: dự báo > số Xe thì `add`, số Xe ≥ 2 × dự báo thì `remove`, bãi không có Xe thì không bao giờ `remove`, còn lại `keep`.
- [x] `GET /staff/forecasts[?station_id=]` (quyền `forecast.view`): mọi Bãi xe kèm sức chứa, số Xe sẵn sàng, 42 khung có `slot_start`, `slot_end`, dự báo và gợi ý tính lại theo số Xe lúc gọi. Có thêm chỉ số đánh giá (MAPE so với mốc) và `data_end`.
- [x] `POST /staff/forecasts/runs`: chỉ Quản trị viên được gọi, như 11.5.
- [x] Sau review:
  - Dự báo bắt đầu từ ngày chạy job nếu lịch sử cũ hơn (`forecast_start`), nên demo ngày 23/12 trên lịch sử hết 14/12 vẫn ra 23–29/12. Lượt cùng khung lấy ở tuần gần nhất còn trong lịch sử.
  - Khung giờ trả theo giờ Việt Nam (+07:00). Bãi xe không có thì 404 `STATION_NOT_FOUND`.
  - Gợi ý so bằng số lượt đã làm tròn.
  - Hai Bãi trùng tên ở hai Cơ sở thì bỏ qua hai bãi đó (có log), không làm hỏng cả lần chạy.
  - Không có ô ≥ 5 lượt thì báo thiếu dữ liệu, không ghi NaN.
  - Lưu kết quả lỗi thì lần chạy thành `failed`.
  - Chạy lại cùng `run_id` không làm ẩn kết quả đã ghi.

## AC

1. Job ghi đủ 6 Bãi × 7 ngày × 6 khung; chạy lại cùng `run_id` không nhân đôi.
2. `GET /staff/forecasts` trả dự báo kèm gợi ý đúng luật FR-43; Người thuê nhận 403; Nhân viên vận hành xem được nhưng chạy lại thì nhận 403.
3. Script đánh giá: MAPE 17,8% ≤ 30% và tốt hơn mốc "cùng khung giờ tuần trước" (22,2%).

## Verification

- `uv run pytest -q tests/test_ml_forecast_api.py tests/test_migrations.py`
- `uv run python -m app.ml.eval forecast --no-db`

## Hoãn và lệch

- "Số Xe đang đỗ" hiểu là số Xe **sẵn sàng** đang đỗ ở bãi (`status = available`), vì Xe bảo trì, Xe đã được giữ hay Xe mất kết nối không phục vụ được lượt thuê. Nếu muốn đếm mọi Xe trừ Xe đang chạy (như bản đồ đội xe) thì chỉ cần sửa `available_by_station`.
- Bảng lưu gợi ý theo số Xe lúc chạy. API thì tính lại theo số Xe lúc gọi, nên gợi ý trên màn hình luôn theo đội xe hiện tại.
- Lịch sử là dữ liệu giả lập đứng yên, nên dự báo các ngày sau lịch sử lấy "cùng khung tuần trước" ở tuần cuối của lịch sử. Khi nối Chuyến thật trong `app/ml/data.py`, `end` phải là 0 giờ của ngày đủ trọn gần nhất. Hiện `end` lấy trần theo ngày của Chuyến cuối, nên trên dữ liệu thật ngày đang dở sẽ lọt vào.
- Chuyến bắt đầu từ 0 giờ tới 6 giờ được dồn vào khung 6–9 giờ (code của 11.1). Dữ liệu giả lập không có Chuyến đêm.
- Bãi xe gọi theo tên trong lịch sử học máy. Cách chắc hơn là mang `station_id` qua `HistoryFrames`, làm khi nối dữ liệu thật.
- Theo đúng câu chữ của AC, các khung đêm và ngoài giờ cao điểm phần lớn ra "bớt xe". Nếu muốn so "bớt" với khung cao điểm kế tiếp thì đó là quyết định sản phẩm, để agent quản trị (12.1) chốt khi dựng khối "Trước cao điểm".
- Biểu đồ và khối "Trước cao điểm" thuộc story 12.1 (agent quản trị).
