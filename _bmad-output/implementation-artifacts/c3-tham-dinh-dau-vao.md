# Thẩm định đầu vào trình sinh và độ nhạy dự báo (C3)

Lệnh: `uv run python -m app.ml.eval.input_check --sensitivity --out ../_bmad-output/implementation-artifacts/c3-tham-dinh-dau-vao.md`.

Hồ sơ `ml`, seed 20261214, lịch sử đến hết ngày 13/12/2026. Nhu cầu là Chuyến đã phục vụ cộng lượt bị mất vì hết xe.

## Kết luận

- Số lượt mỗi ô dao động ít hơn Poisson: phương sai chỉ bằng 0,24 lần trung bình (trung vị các ô bận). Vì vậy khoảng Poisson 80% rộng hơn mức cần. Dữ liệu thật thường dao động nhiều hơn Poisson, nên trình sinh đang lạc quan về độ đều của nhu cầu.
- Trong dữ liệu sinh, 95% lượt thuê buổi sáng ngày thường rơi vào 6:30–7:40, vì lịch người thuê được gài quanh giờ vào học. Nếu dữ liệu thật cũng vậy, Xe phải có mặt ở bãi trước 6:30. Cần kiểm lại khi có dữ liệu thật.
- Thêm ngày mưa (rain_p đến 0,5) làm MAPE của mô hình tăng từ 16,1% lên 31,2%.
- Mô hình vẫn sai ít hơn mốc ở mọi mức mưa: khoảng tin cậy của chênh luôn trên 0.
- Ở rain_p = 0,3 và 0,5, MAPE (27,8% và 31,2%) đã sát hoặc quá ngưỡng 30% của NFR-21: khoảng tin cậy 95% của MAPE chạm tới 30%. Mức này còn tùy giả định ngày mưa giữ 60% yêu cầu. Kết quả đạt NFR-21 vì thế chưa bền; cần chấm lại trên dữ liệu thật.
- Khoảng dự báo 80% phủ 97% ô khi không mưa. Ở rain_p = 0,5, nó phủ 92% ô ngày mưa và 90% ô ngày khô. Ngày khô lại nằm ngoài khoảng nhiều hơn: mô hình không biết trời mưa nên dự báo một mức ở giữa, thấp hơn ngày khô.

## (a) Số lượt mỗi ô có phải Poisson không

- Có 59 ô Bãi xe × khung × thứ với trung bình từ 5 lượt trở lên. Mỗi ô có 9 tuần.
- Trung vị của phương sai chia trung bình: 0,24. Poisson cho 1.
- Chỉ số phân tán gộp: 123,6 với 472 bậc tự do.
- P(χ² ≤ thống kê) < 0,001, P(χ² ≥ thống kê) > 0,999. Bác bỏ Poisson theo hướng dao động ít hơn.

## (b) Giờ đến trong khung 6–9 giờ ngày thường

- 1.424 lượt. Kolmogorov–Smirnov so với phân phối đều: D = 0,424, p < 0,001.
- 95% số lượt đến trong 6:30–7:40. Phân phối đều chỉ cho 39%.
- Cùng người thuê đi gần như mỗi ngày nên các lượt không độc lập; p chỉ để tham khảo, D lớn mới là điều đáng kể.

## (c) Độ nhạy theo xác suất ngày mưa

Ngày mưa giữ mỗi yêu cầu với xác suất 0,6. MAPE và khoảng tin cậy lấy từ kiểm thử cuốn chiếu C2 trên 10 seed. Cột phương sai chia trung bình đo trên seed 20261214. Mỗi mức mưa là một lần sinh mới, không dùng chung số ngẫu nhiên với mức khác.

| rain_p | Phương sai / trung bình | MAPE mô hình | MAPE mốc | Mô hình hơn mốc (điểm) | Khoảng tin cậy 95% | Thắng mốc | Ô trong khoảng 80% |
|---|---|---|---|---|---|---|---|
| 0,0 | 0,24 | 16,1% | 19,0% | 2,8 | 2,2 đến 3,5 | 27/30 | 96,6% |
| 0,3 | 0,65 | 27,8% | 30,8% | 3,1 | 0,3 đến 5,8 | 22/30 | 91,6% |
| 0,5 | 0,56 | 31,2% | 35,0% | 3,8 | 1,8 đến 5,9 | 23/30 | 90,7% |
