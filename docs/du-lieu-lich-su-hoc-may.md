# Dữ liệu lịch sử cho học máy

Story 11.1. Tài liệu này ghi luật sinh dữ liệu lịch sử giả lập để đưa vào báo cáo. Mã ở
`backend/app/seed/history.py`, hằng số ở đầu tệp.

## Vì sao phải sinh dữ liệu

Hệ thống mới, chưa có lịch sử thật. Năm mô hình (quãng đường còn đi được, bất thường, Nguy cơ hỏng,
dự báo lượt thuê, Nhóm hành vi) cần vài tuần Chuyến để học và để chấm. Lịch sử được sinh có chủ ý:
mỗi hiện tượng mà mô hình phải học được gài vào bằng một luật rõ ràng, nên chấm được mô hình có học
đúng hay không.

## Chạy

```
uv run python -m app.cli seed-history                    # hồ sơ ml, hết ngày hôm nay
uv run python -m app.cli seed-history --profile report   # hồ sơ báo cáo
uv run python -m app.cli seed-history --seed 7 --end 2026-12-14
```

| Hồ sơ | Số ngày | Người thuê | Chuyến | Dùng cho |
| --- | --- | --- | --- | --- |
| `ml` | 63 (8 tuần học, 1 tuần kiểm thử) | 159 | khoảng 6.000 | học máy, đánh giá |
| `report` | 21 | 80 | khoảng 1.000 | dashboard Epic 12 |

Lệnh ghi đè toàn bộ bảng `hist_*`. Cùng seed và cùng ngày kết thúc thì ra đúng cùng dữ liệu, kể cả
mã dòng (uuid5). Mọi mốc thời gian nằm trước 0 giờ ngày kết thúc (giờ Việt Nam), nên không có Chuyến
nào "ở tương lai".

## Luật sinh

**Danh mục.** Dùng đúng 6 Bãi xe, 50 Xe và Bảng giá đã nạp (`seed-catalog`). Quãng đường giữa hai
bãi bằng đường chim bay nhân 1,3. Cước tính bằng hàm Cước duy nhất `compute_fare`, theo Bảng giá
sinh viên hay cán bộ của người thuê. Scooter điện chỉ chạy trong một Cơ sở.

**Người thuê.** Mỗi người thuộc một kiểu, có giờ đi, bãi đi, bãi đến riêng. Mỗi ngày đi hay không
theo xác suất.

| Kiểu | Số người | Cách đi |
| --- | --- | --- |
| Đi liên cơ sở giờ cao điểm | 24 | ngày thường, sáng 6:30–7:30 đi, chiều 16:30–18:00 về; xe đạp điện hoặc xe đạp |
| Đi ngắn trong khuôn viên | 30 | ngày thường, 2–4 Chuyến ngắn giữa các bãi ở Cơ sở N; chủ yếu scooter điện |
| Dùng cuối tuần | 22 | thứ Bảy, Chủ nhật, 2–3 vòng dạo 1,5–4,5 km |
| Đạp xe đường dài buổi tối | 3 | ba tối trên bốn, 21:00–22:30, vòng 14–20 km; kiểu nhỏ để kiểm nhóm "Khác" |
| Lẻ tẻ | 80 | khoảng một Chuyến mỗi tháng, giờ và bãi ngẫu nhiên |

Người thuê chỉ có mã (`HR-0001`...) và kiểu. Không có tên, email hay số điện thoại.

**Chọn Xe.** Người thuê lấy Xe ở cùng Cơ sở, ưu tiên Xe ở đúng bãi. Xe điện phải còn đủ pin cho
quãng đường và dư 25%. Hết Xe phù hợp thì lượt thuê mất; lượt mất được ghi lại (`History.lost`) để
đo nhu cầu thật. Đêm nào Xe cũng được đưa về bãi nhà; Xe điện dưới 70% được sạc đầy.

**Pin.** % pin tụt = km × mức hao danh định (scooter điện 4%/km, xe đạp điện 2,5%/km) × hệ số riêng
của Xe (0,85–1,2) × hao mòn (tăng 0,04% mỗi km đã chạy) × cách lái (mỗi lần tăng tốc gấp hay quá
tốc độ thêm 3%) × nhiễu 4%.

**Sự kiện lái.** Số phanh gấp, tăng tốc gấp tỉ lệ với quãng đường và độ "mạnh tay" của người lái.
Quá tốc độ chỉ có ở Xe điện. Đổ xe hiếm khi đang chạy. Khi đang đỗ, Xe thường cũng có thể bị đổ
(0,015 lần mỗi ngày). Sáu Xe ở Cơ sở N (2 scooter điện, 2 xe đạp điện, 2 xe đạp) bị đổ khi đỗ
nhiều hơn hẳn (0,35 lần mỗi ngày) và được chọn nhiều hơn.

**Báo hỏng.** Sau mỗi Chuyến, Xe hỏng với xác suất `1 − e^(−h)`:

```
hao mòn = km/150 + 0,8 × số lần đổ + 0,03 × số phanh gấp      (đếm từ lần bảo trì gần nhất)
h       = (0,0008 × km Chuyến × (1 + hao mòn²) + 0,35 × số lần đổ trong Chuyến) × độ dễ hỏng
```

Đêm nào Xe đang đỗ cũng có thể hỏng: `h = (0,001 + 0,45 × số lần bị đổ khi đỗ) × độ dễ hỏng`. Độ
dễ hỏng là hệ số ẩn của từng Xe (lognormal, σ = 0,3). Hỏng thì có Báo hỏng: đổ xe thường gãy hỏng
hoặc tay lái, còn lại là lốp, phanh, xích hoặc lỗi khác. Mức nặng sửa 2–3 ngày, mức nhẹ 0,5–1,2
ngày. Ra bảo trì thì bộ đếm về 0 và pin đầy.

**Bất thường.** Rải rác trong lịch sử, khoảng 0,4% Chuyến có lộ trình lạ (đi dài gấp 2,2–3,2 lần
tuyến) hoặc hao pin bất thường (gấp 2,5–3,5 lần). Tuần cuối có đúng 10 tình huống gài sẵn (cột
`scenario` 1–10): 4 đổ xe, 3 lộ trình lạ, 3 hao pin bất thường. Đây là bộ chấm FR-44.

## Mô hình khái niệm của trình sinh

Bảng này tách điều trình sinh giả định với điều nó cố ý làm đơn giản. Giả định là điều tin là gần
đúng nhưng chưa có dữ liệu thật để kiểm. Đơn giản hóa là điều biết là khác thực tế, chấp nhận để
mô hình gọn.

**Mục tiêu.** Sinh lịch sử (9 tuần với hồ sơ `ml`, 3 tuần với `report`) đủ giống vận hành ở ba Cơ sở để huấn luyện và chấm năm mô hình
học máy, và để thử luật gợi ý thêm/bớt xe. Không dùng để ước lượng nhu cầu thật của UEH.

**Đầu vào.** Danh mục đã nạp: 6 Bãi xe, 50 Xe, Bảng giá. Seed, ngày kết thúc, hồ sơ (`ml`, `report`).
Các cờ phụ: `demo` (N1 tan lớp), `rain_p` (ngày mưa).

**Đầu ra.** Chuyến, lượt thuê bị mất vì hết xe, sự kiện lái, Báo hỏng, kỳ bảo trì, Người thuê.

| Thành phần | Trình sinh làm gì | Loại | Đã kiểm |
| --- | --- | --- | --- |
| Lượt thuê đến | Mỗi người theo lịch riêng, mỗi ngày đi với xác suất 0,75–0,88; người lẻ tẻ theo Poisson | Đơn giản hóa | Kiểm đầu vào: số lượt mỗi ô dao động ít hơn Poisson, phương sai chỉ khoảng 0,2 lần trung bình (trung vị các ô bận); dữ liệu thật thường ngược lại |
| Giờ đến | Người có lịch: giờ trong lịch cộng nhiễu chuẩn 5–18 phút. Người lẻ tẻ, vòng dạo: giờ đều trong 7–21 giờ hoặc 8:30–19:30 | Giả định | Kiểm đầu vào: 95% lượt buổi sáng đến trong 6:30–7:40, không rải đều khung 6–9 giờ |
| Lịch tuần | Tuần nào cũng như tuần nào; không lễ, mùa thi, mưa | Đơn giản hóa | Cờ `rain_p` thêm ngày mưa để đo độ nhạy: khi một nửa số ngày là ngày mưa, MAPE tăng từ 16% lên 31% |
| Chọn Xe | Lấy Xe ở mọi bãi cùng Cơ sở, ưu tiên gấp 3 Xe ở đúng bãi | Đơn giản hóa | Đo trên 10 seed: 42–46% Chuyến dùng Xe đang đỗ ở bãi khác, tức người thuê sang bãi khác mà không tốn gì |
| Điều xe đêm | Mọi Xe về bãi nhà mỗi đêm | Đơn giản hóa | Chưa thử được chính sách điều xe theo bãi; cần thêm cờ chỉ lấy Xe ở đúng bãi (chưa làm) |
| Hết xe | Lượt thuê bị mất, người thuê không chờ, không đổi giờ | Đơn giản hóa | Lượt mất được ghi đủ: 3,98% yêu cầu ở seed 20261214 |
| Pin, hao mòn | Công thức ở mục Luật sinh | Giả định | Chưa kiểm với dữ liệu thật; mô hình Quãng đường còn đi được chỉ tìm lại được luật gài sẵn |
| Hỏng | Nguy cơ theo km, đổ xe, phanh gấp, độ dễ hỏng ẩn | Giả định | Chưa kiểm với dữ liệu thật; mô hình Nguy cơ hỏng chỉ tìm lại được luật gài sẵn |
| Người thuê | 5 kiểu gài sẵn, mỗi người một kiểu | Đơn giản hóa | Chưa kiểm với dữ liệu thật; Nhóm hành vi tách đúng 100%, dễ hơn dữ liệu thật vì người thật hay trộn nhiều kiểu |

**Việc chưa làm.**
- Một buổi 15 phút cho 3–5 sinh viên Cơ sở N xem bản đồ nhiệt bãi × khung giờ một tuần, hỏi chỗ nào
  lạ. Đây là cách kiểm tính hợp lý bề ngoài khi chưa có dữ liệu thật.
- Phép thử Turing, tức trộn báo cáo sinh với báo cáo thật để người vận hành đoán, chưa làm được vì
  chưa có báo cáo thật.

## Kết quả đánh giá

`uv run python -m app.ml.eval all --no-db`: seed dữ liệu 20261214, hết ngày 14/12/2026, tập kiểm
thử là 7 ngày cuối (Nguy cơ hỏng chấm cuốn chiếu ở 7 mốc 0 giờ, từ 01/12 tới 07/12).

| Mô hình | Chỉ số | Mô hình | Mốc đơn giản | Mục tiêu |
| --- | --- | --- | --- | --- |
| Quãng đường còn đi được | sai số trung bình | 6,1% | 29,5% (hao danh định) | ≤ 20% |
| Bất thường | tình huống bắt được | 10/10 | 4/10 (nghiêng ≥ 60°) | ≥ 8/10 |
| Nguy cơ hỏng | Xe hỏng thật trong 10 Xe đầu, trung bình 7 mốc | 5,71 | 4,14 (sau mỗi 175 km) | ≥ 5, hơn mốc |
| Dự báo lượt thuê | MAPE, ô có ≥ 5 lượt | 17,8% | 22,2% (cùng khung tuần trước) | ≤ 30%, hơn mốc |
| Nhóm hành vi | người cùng kiểu nằm chung nhóm | 100% | | ≥ 80% |

Mô hình bất thường báo nhầm 0,8% Chuyến bình thường. Tỉ lệ nền của Nguy cơ hỏng là 28%: chọn bừa
10 Xe thì trúng 2,8. Kiểu 3 người tách thành nhóm riêng, dưới 5 người nên gộp vào "Khác".

Thử thêm 9 tổ hợp seed và ngày kết thúc. Bốn mô hình đạt cả 9 lần. Nguy cơ hỏng ở bản đầu (chấm một
mốc, hồi quy logistic thường) chỉ đạt 6/9. Story 11.5 đổi hai chỗ: chấm trung bình 7 mốc liên tiếp,
và hồi quy logistic với hệ số không âm (thêm km, thêm lần đổ không bao giờ làm Nguy cơ giảm). Trên
12 tổ hợp (4 seed × 3 ngày kết thúc) bản mới đạt 12/12, trung bình 6,36 Xe so với luật N km 5,14.

Dự báo lượt thuê có thêm năm phép kiểm. Kết quả ghi ở `_bmad-output/implementation-artifacts/`.

- Kiểm thử cuốn chiếu, 10 seed × 3 tuần (`python -m app.ml.eval.backtest forecast`). Mô hình sai ít
  hơn mốc 2,8 điểm MAPE, khoảng tin cậy 95% từ 2,2 đến 3,5 điểm, thắng mốc 27/30 tuần.
- Khoảng dự báo 80%, cùng lệnh trên: phủ 81,7% số ô. Mức của khoảng được hiệu chỉnh bằng conformal
  tách đôi. Khoảng Poisson 80% chưa hiệu chỉnh phủ 96,6%, vì số lượt dao động ít hơn Poisson.
- Nhu cầu bị mất, trong `python -m app.ml.eval forecast`: 3,98% yêu cầu không có xe. Riêng Bãi cổng
  chính B lúc 6–9 giờ mất 43%.
- Kiểm luật gợi ý thêm/bớt xe (`python -m app.ml.eval.rule_check`). Luật hôm nay chỉ gợi ý thêm xe
  đúng chỗ cho 12/241 lượt mất trên 10 seed. Nếu dự báo học từ nhu cầu thật thì con số này là
  153/241.
- Thẩm định đầu vào (`python -m app.ml.eval.input_check --sensitivity`). Kết luận "mô hình thắng
  mốc" vẫn đúng khi thêm ngày mưa. Kết luận "MAPE ≤ 30%" thì không bền: có ngày mưa thì MAPE lên sát
  30% (27,8% và 31,2%, khoảng tin cậy của cả hai chứa 30%).

## Rủi ro: mô hình học lại đúng luật gài sẵn

Dữ liệu sinh từ luật, nên mô hình tốt nghĩa là mô hình tìm lại được luật đó. Nó không chứng minh mô
hình sẽ tốt trên dữ liệu thật. Cụ thể:

- Nguy cơ hỏng học đúng các đặc trưng có trong công thức hỏng (km, đổ xe, phanh gấp). Xe thật hỏng vì
  nhiều lý do khác: thời tiết, chất lượng phụ tùng, cách bảo trì.
- Bất thường có ngưỡng rõ (lộ trình dài gấp 2,2 lần trở lên, hao pin gấp 2,5 lần trở lên). Bất
  thường thật thường mờ hơn.
- Nhóm hành vi tách rõ vì mỗi kiểu được gài một lịch riêng, khác hẳn nhau. Người thật hay trộn nhiều
  kiểu.
- Dự báo học lịch tuần đều đặn, không có ngày lễ, mùa thi hay mưa. Khi một nửa số ngày là ngày mưa,
  MAPE tăng từ 16% lên 31% (xem mục Mô hình khái niệm).

Vì vậy số trong bảng chỉ cho biết khung học máy chạy đúng và mô hình đủ khả năng học. Trên dữ liệu
thật cần chấm lại bằng cùng lệnh `--source db`.

## Khi có dữ liệu thật

Lịch sử giả lập nằm ở bảng `hist_*` riêng vì lúc làm song song chưa có bảng Chuyến (Epic 4), Người
thuê (story 2.1), Sự kiện lái (story 10.4), Báo hỏng (Epic 7). Mọi mô hình đọc qua
`backend/app/ml/data.py`. Khi các bảng đó có thật, chỉ cần thêm truy vấn trong `load_frames` rồi
nối vào cùng khung, giữ nguyên tên cột. Mô hình và script đánh giá không phải sửa.
