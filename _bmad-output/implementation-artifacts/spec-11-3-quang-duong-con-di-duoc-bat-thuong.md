# Spec 11.3: Quãng đường còn đi được và phát hiện bất thường

Gộp 11.3 và 11.4. Phần backend ở đây; thẻ xe và lời nhắc pin (NT-02, NT-05) do agent app người thuê dựng. Phủ FR-45, FR-07 (thay ước lượng tạm), FR-11 (dữ liệu cho lời nhắc pin), NFR-22; FR-44; AD-10, AD-22.

## Intent

Người thuê thấy quãng đường còn đi được tính theo mô hình học từ lịch sử hao pin của từng Xe điện, thay cho ước lượng tạm của story 4.4. Isolation Forest chấm Xe mỗi phút và mở Cảnh báo cho xe đổ (kể cả khi đang đỗ), lộ trình lạ và hao pin bất thường. Các Cảnh báo này đi vào cùng danh sách và cùng quy trình nhận việc với Cảnh báo theo ngưỡng.

## Tasks

- [x] `app/ml/live.py`: cache mô hình trong bộ nhớ của tiến trình `api`. `ensure()` nạp tệp joblib của lần học thành công mới nhất, hỏi lại CSDL tối đa mỗi phút. Runner gọi `forget()` khi vừa học xong. Module không nạp pandas, sklearn lúc khởi động.
- [x] Quãng đường (FR-45):
  - `GET /public/vehicles/{code}/range` trả `range_m` và `source` (`model` hoặc `estimate`).
  - `fleet.schemas.range_m` (thẻ xe và bản đồ công khai) dùng mô hình khi đã nạp, chưa nạp thì giữ ước lượng tạm. Đây là thay đổi 4 dòng trong fleet.
  - Xe đạp không có số này.
- [x] Bất thường (FR-44):
  - Bước `ml_anomaly_step` đăng ký vào `alerts.scan` (`register_scan_step` của story 5.5).
  - Mỗi Xe có ba đặc trưng giống lúc học: góc nghiêng lớn nhất trong 2 phút qua; tỉ số km thực / Tuyến gợi ý của Chuyến đang chạy hoặc vừa xong; tỉ số % pin tụt / % pin tụt thường của Xe đó. Hai tỉ số được nâng lên tối thiểu 1, vì chỉ phần vượt mới bất thường.
  - Tỉ số lộ trình bằng 1 khi người thuê đã chọn hay đổi điểm đến giữa Chuyến (`destination_changed`): Tuyến gợi ý khi đó tính từ chỗ đổi. Tỉ số hao pin chỉ tính sau 1 km và khi tụt ít nhất 3%, vì một bậc làm tròn % pin ở đầu Chuyến đã đẩy tỉ số lên 1,4–1,7.
  - Điểm dưới ngưỡng thì gọi `fleet.open_alert` với nguồn `ml`. Mỗi đặc trưng vượt mức bình thường (phân vị 99 của dữ liệu học) mở một loại Cảnh báo; không đặc trưng nào vượt riêng thì lấy đặc trưng vượt nhiều nhất. Mức `high` cho xe đổ, `medium` cho hai loại còn lại.
  - Xe đã hết bất thường thì ghi `cleared_at`. Cảnh báo nhân viên đã xử lý mà điều kiện chưa hết lần nào thì không mở lại mỗi phút; lần đọc này giữ cùng khóa tư vấn của `open_alert` và khóa dòng.
  - Tệp mô hình học trước story này thiếu `normal_p99`: bỏ qua, ghi cảnh báo một lần, chờ lần học hằng ngày.
- [x] Migration 0073: chỉ mục `telemetry (vehicle_id, received_at)` cho các truy vấn mỗi phút; khai báo thêm một dòng `Index` ở `fleet/models.py`.
- [x] Quãng đường tính bằng hệ số hồi quy tách sẵn lúc nạp (trong luồng phụ), không chạy pandas trên vòng sự kiện; test so với `predict_range_km`.
- [x] `anomaly.fit` lưu thêm `normal_p99` và `nominal_drain` vào tệp mô hình.

## AC

1. Sau khi `ml.range.train` chạy, thẻ xe và `GET /public/vehicles/{code}/range` lấy số từ mô hình đã nạp (`source = model`). Xe đạp trả null.
2. Script đánh giá quãng đường: sai số trung bình ≤ 20%. Bảng lưu `model_run` khi chạy với CSDL.
3. Bản tin nghiêng 84° của Xe đang đỗ mở Cảnh báo `fall` mức cao trong lượt `alerts.scan` kế tiếp (≤ 1 phút). Chuyến đi gấp 4,5 lần tuyến mở `odd_route`. Pin tụt 35% sau 1,5 km mở `odd_battery_drain`. Xe bình thường không có Cảnh báo. Chấm lần hai không sinh dòng đôi.
4. Script đánh giá bất thường: bắt được 10/10 tình huống gài sẵn (mục tiêu ≥ 8/10).

## Verification

- `uv run pytest -q tests/test_ml_live.py tests/test_ml_models.py`
- `uv run python -m app.ml.eval range --no-db` và `uv run python -m app.ml.eval anomaly --no-db`

## Hoãn và lệch

- Lời nhắc "pin có thể không đủ tới điểm đến" là việc của màn chọn điểm đến (agent app người thuê). Màn so độ dài Tuyến gợi ý với `range_m` của thẻ xe; backend không cần thêm gì.
- Mô hình chỉ được nạp khi có lời gọi `ensure`: bước `alerts.scan` (chạy khi `SCHEDULER_ENABLED=true`) hoặc `GET /public/vehicles/{code}/range`. Bản đồ công khai dùng mô hình sau khi một trong hai đã chạy, trước đó dùng ước lượng tạm.
- Mô hình bất thường học trên Chuyến lịch sử (`hist_*`) và chấm trên bản tin, Chuyến thật. Ngưỡng là phân vị 1% điểm của dữ liệu học.
- Review giám đốc thẩm mỹ cho thẻ xe và lời nhắc thuộc lượt dựng màn của agent app người thuê.
