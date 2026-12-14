# Mô phỏng và dự báo lượt thuê: lập luận, khoảng trống, kế hoạch

Ngày 14/12/2026. Tài liệu nghiên cứu, chưa sửa tệp nào trong repo.

Quy ước trích dẫn môn học: [BG1 tr.7] là Bài giảng 1 (`lec01-intro.pdf`), slide 7. BG2 là `si-lec02-input.pdf`, BG3 là `si-lec03-valid.pdf`, BG4 là `si-lec04-agent.pdf`. [GC tr.62] là `notes-vi-bo-sung (1).pdf`, trang PDF 62 (không phải số in ở chân trang).

Các con số mới trong tài liệu này do tôi đo bằng script chỉ đọc (`scratchpad/probe/probe.py`, `rule.py`). Script gọi đúng `Generator`, `add_lags`, `_model` của repo, 10 seed dữ liệu (20261214, 1–9), ngày kết thúc 14/12/2026.

## A. Chuỗi lập luận để bảo vệ

**A1. Vì sao được dùng dữ liệu mô phỏng.** Hệ thống chưa chạy nên chưa có lịch sử thật. Mô phỏng là "sinh ra một lịch sử nhân tạo của hệ thống rồi quan sát lịch sử đó để suy ra hệ thống thật" [BG1 tr.4]. Nó hợp khi cần thử chính sách hay thiết kế mới trước khi đầu tư [BG1 tr.7]. Trình sinh của đồ án là mô hình dựa trên tác nhân: mỗi Người thuê có lịch, bãi đi, bãi đến, loại xe ưa thích riêng. ABS hợp khi kết quả do nhiều tác nhân, mỗi người một luật, tạo ra [BG4 tr.7, tr.9]. Cấu trúc agent, quan hệ, môi trường theo Macal và North [BG4 tr.11]. Đầu vào có hai kiểu dị biệt: theo thời gian trong một tác nhân và giữa các tác nhân [BG4 tr.20]. Điều kiện kèm theo: mô hình phải được kiểm chứng và thẩm định, nếu không thì không nên dùng [BG1 tr.8; BG3 tr.35, mục 7 "little or no validation (not recommended)"]. Sargent (2013) chia ra bốn phần: thẩm định khái niệm, kiểm chứng, thẩm định vận hành, thẩm định dữ liệu. Nhưng phải nói thẳng: tham số lịch đi là *giả định* chứ không phải số đo [BG1 tr.47]. Vì vậy kết quả chỉ chứng minh khung học máy chạy đúng và mô hình học được cấu trúc tuần. Nó chưa chứng minh độ chính xác trên dữ liệu thật (`docs/du-lieu-lich-su-hoc-may.md`, mục Rủi ro).

**A2. Vì sao chọn gradient boosting với hàm mất mát Poisson.** Lượt thuê trong một khung giờ là biến đếm. Môn học xếp "số sự kiện độc lập trong một khoảng thời gian cố định" vào họ Poisson, và nhu cầu vào họ Poisson hoặc nhị thức âm [BG2 tr.10, tr.13, tr.61]. Hàm mất mát Poisson cho mô hình ước lượng *kỳ vọng có điều kiện* của số đếm và luôn ra số không âm. Theo Gneiting (2011), một hàm chấm điểm nhất quán với kỳ vọng khi và chỉ khi nó là hàm Bregman, và độ lệch Poisson thuộc lớp đó. Một mô hình chung cho mọi bãi, có mã bãi làm đặc trưng, thường thắng mô hình riêng từng bãi (Ling và Wu, 2025, LightGBM trên dữ liệu Divvy). Đó đúng là thiết kế của `forecast.py`.

**A3. Vì sao mốc so sánh là "cùng khung giờ tuần trước".** Đây là phương pháp naive theo mùa, mốc tối thiểu trong sách của Hyndman và Athanasopoulos (FPP3, mục 5.2). PRD đã chốt mốc này (SM-C2). Pang và cộng sự (2026, bản thảo) nhận xét các nghiên cứu học sâu về xe đạp chung "seldom include a well-tuned statistical baseline". Không thắng được naive theo mùa thì mô hình không có lý do tồn tại.

**A4. Các chỉ số nghĩa là gì.** Tập kiểm thử là tuần cuối, giữ riêng không dùng để học. Môn học gọi đây là "dự báo quá khứ" bằng dữ liệu để dành, một cách thẩm định đầu vào–đầu ra hợp lệ [BG3 tr.16; GC tr.88]. MAPE do NFR-21 bắt buộc, nhưng có hai nhược điểm. Nó không xác định khi giá trị thật bằng 0 (Hyndman và Koehler, 2006), nên code chỉ tính trên ô có ít nhất 5 lượt. Nó cũng nhất quán với "trung vị bậc −1", một đại lượng nghiêng về dự báo thấp (Gneiting, 2011, mục 5). Vì vậy cần kèm WAPE trên mọi ô. Với dữ liệu đếm, Kolassa (2016) khuyên dùng thêm quy tắc chấm điểm đúng như độ lệch Poisson. Một lần chia tập chỉ cho một con số ngẫu nhiên. Cần nhiều điểm gốc cuốn chiếu (Tashman, 2000; FPP3 mục 5.10) và nhiều lần lặp độc lập, báo cáo kèm khoảng tin cậy [BG3 tr.38–40; GC tr.97].

**A5. Kết quả khi đo trung thực hơn.** Tôi chạy 10 seed, mỗi seed 3 tuần kiểm thử cuốn chiếu (tuần 7, 8, 9). MAPE trung bình 16,0% so với mốc 18,2%. WAPE 22,8% so với 25,1%. Chênh MAPE trung bình mỗi seed là 2,2 điểm, khoảng tin cậy 95% [1,3; 3,0] điểm (t với 9 bậc tự do, như [BG3 tr.26]). Mô hình thắng 26 trên 30 tuần. Cả 30 tuần đều dưới 30%. Lưu ý: con số trong báo cáo hiện tại (17,8% so với 22,2%) là seed 20261214, đúng seed có khoảng cách lớn nhất trong 10 seed. Seed đó được chốt từ trước nên không phải chọn lọc, nhưng nên báo số trung bình nhiều seed.

**A6. Giới hạn phải tự nói ra.** Thứ nhất, nhu cầu bị cắt: lượt thuê chỉ ghi được khi còn xe. Môn học cảnh báo đúng điều này: "POS sales are not demand when the shelf is empty" [BG2 tr.59; GC tr.62, tr.65]. Văn liệu xe đạp chung coi đây là bài toán chính (Negahban, 2019; Paul và cộng sự, 2023). Thứ hai, số đếm mô phỏng đều hơn thực tế (xem B3). Thứ ba, luật thêm/bớt là luật kinh nghiệm. Gammelli và cộng sự (2021) chỉ ra dự báo chính xác hơn không chắc cho quyết định tồn kho tốt hơn. Raviv và Kolka (2013) đặt mức xe đầu ngày bằng hàm bất mãn người dùng, tính cả lượt lấy lẫn lượt trả. Thứ tư, chưa có thời tiết và lịch học. Mưa làm giảm lượt dùng xe đạp chung (Gebhart và Noland, 2014).

## B. Khoảng trống giữa yêu cầu và code hiện tại

**B1. Nhu cầu bị mất bị bỏ đi không ghi.** `app/seed/history.py:452–453`: không có xe thì `return`. Đo được: 1,3–6,1% yêu cầu bị mất (trung bình 2,7%). 99,8% số lượt mất rơi vào giờ cao điểm. Riêng Bãi cổng chính B khung 6–9 giờ mất 181 trên 423 yêu cầu (43%, seed 20261214). Môn học yêu cầu "watch for censoring" [BG2 tr.59] nhưng code không đo được.

**B2. Tồn xe theo bãi không ràng buộc.** `history.py:437` cho lấy xe ở mọi bãi cùng cơ sở, `:441` chỉ ưu tiên gấp 3 cho bãi đúng chỗ. Kết quả: 42–46% chuyến dùng xe đang đỗ ở bãi khác. `:632` đưa mọi xe về bãi nhà mỗi đêm. Đây là giả định cấu trúc cần ghi rõ và kiểm [BG3 tr.15]. Nó cũng làm luật thêm/bớt xe theo bãi không thể kiểm bằng trình sinh hiện tại.

**B3. Quá trình đến chưa được kiểm định.** Không có quá trình Poisson không dừng nào được khai báo. Yêu cầu sinh từ lịch từng người: mỗi ngày đi với xác suất 0,82–0,88, cộng nhiễu chuẩn (`history.py:365–396`); chỉ người lẻ tẻ theo Poisson 0,03 chuyến mỗi ngày (`:395`). Tổng các phép thử Bernoulli có xác suất cao có phương sai nhỏ hơn kỳ vọng (nhị thức: V = npq < np [BG2 tr.11]). Đo được: phương sai chia trung bình ở các ô bận (trung bình ≥ 5 lượt) có trung vị 0,15–0,24. Môn học dùng chính phép so trung bình với phương sai làm "quick check" cho Poisson [BG2 tr.13, tr.73]. Dữ liệu thật thường ngược lại, phân tán quá mức. Hệ quả: khoảng Poisson 80% phủ 94–98% giá trị thật, quá rộng. Repo không có phép kiểm độ phù hợp nào [BG2 tr.70–82].

**B4. Một lần chia, một seed.** `app/ml/models/base.py:13` và `forecast.py:92–96` chỉ có một tuần kiểm thử. `app/ml/eval/__main__.py:26, :100` cố định một seed. Chín tổ hợp seed được thử tay (memlog dòng 78) nhưng không có lệnh nào tái tạo, không có khoảng tin cậy [BG3 tr.40; GC tr.97–98].

**B5. Chưa có phân tích độ nhạy và tính hợp lý bề ngoài.** Không có thí nghiệm "tăng đầu vào thì đầu ra đổi đúng hướng" [BG3 tr.14]. Chưa ghi lần nào người hiểu hệ thống xem dữ liệu sinh.

**B6. Luật gợi ý chưa được thẩm định.** `app/ml/results.py:161–172` so dự báo 3 giờ với số xe đang đỗ. Luật bỏ qua lượt trả và xe quay vòng trong khung. Kiểm tĩnh trên tuần kiểm thử (seed 20261214, lấy số xe bãi nhà làm số xe sẵn có): 185 trên 252 ô (73%) ra "bớt xe". Có 21 ô nhu cầu thật vượt số xe. Luật ra "thêm" ở 13 ô, "giữ" ở 8 ô, gồm cả 5 sáng ngày thường ở Bãi cổng chính B. Ở đó nhu cầu thật 8–10, dự báo 4,1–5,5 vì mô hình học từ số đã bị cắt, bãi có 6 xe. Ngược lại, nhiều ô "thêm" ở Cơ sở N không mất lượt nào vì xe quay vòng (và vì B2).

**B7. Chỉ số.** `forecast.py:84` lọc ô theo giá trị thật; cách lọc áp như nhau cho mô hình và mốc nên vẫn công bằng. Thiếu độ lệch Poisson. Chuyến 0–6 giờ dồn vào khung 6–9 giờ (`forecast.py:36`), không ảnh hưởng vì dữ liệu sinh không có chuyến đêm.

## C. Kế hoạch thay đổi, xếp theo giá trị chia công sức

Nguyên tắc chung: không đổi kết quả của hồ sơ `ml` hiện tại, vì năm mô hình dùng chung trình sinh. Mọi ngẫu nhiên mới lấy từ luồng số riêng, ví dụ `np.random.default_rng([seed, 1])`, như cách dành mỗi luồng cho một mục đích [BG2 tr.37]. Mọi hành vi mới bật bằng cờ, mặc định tắt. Phép kiểm `test_cung_seed_ra_cung_du_lieu` trong `tests/test_ml_history.py` phải vẫn qua.

**C1. Ghi nhu cầu bị mất (1,5 giờ). Nhận.**
Sửa: thêm `lost: list[dict]` vào `History` (`history.py:184–195`). Trong `_trip`, trước `return` ở dòng 453, ghi lúc, bãi đi, bãi đến, người thuê, kiểu. Không gọi thêm RNG nên dữ liệu cũ giữ nguyên. `app/ml/data.py`: `frames_from_history` thêm khung `lost`, nguồn CSDL để rỗng, không cần migration. `forecast.py`: hàm đếm nhu cầu thật bằng đã phục vụ cộng bị mất; `evaluate` thêm hai chỉ số: tỉ lệ lượt mất ở tuần kiểm thử, và MAPE của mô hình, của mốc so với nhu cầu thật.
Kiểm: số chuyến và hash chuyến không đổi so với trước; đã phục vụ cộng bị mất bằng tổng yêu cầu; seed 20261214 cho tỉ lệ mất khoảng 4% và ô B 6–9 giờ trên 30%.
Thêm vào báo cáo: bản đồ nhiệt bãi × khung về tỉ lệ mất, kèm câu về Bãi cổng chính B. Ghi hướng cho hệ thống thật: ứng dụng nên ghi sự kiện "mở bản đồ, không có xe" làm đại diện cho nhu cầu bị cắt (Paul và cộng sự, 2023).

**C2. Kiểm thử cuốn chiếu nhiều tuần, nhiều seed (2,5 giờ). Nhận.**
Sửa: tách phần lõi của `forecast.evaluate` thành `_score(grid, test_start)`. Thêm `backtest(frames, seed, folds=3)`. Thêm lệnh `python -m app.ml.eval.backtest forecast --seeds 10 --folds 3`. Lệnh in bảng từng tuần; trung bình chênh mỗi seed; khoảng tin cậy t bằng `stats.t.interval` [BG3 tr.26]; kiểm định t ghép cặp `stats.ttest_rel` [BG3 tr.31]; số seed cần cho nửa độ rộng 0,5 điểm theo [GC tr.98]. Thêm độ lệch Poisson (`sklearn.metrics.mean_poisson_deviance`) cho cả hai; mốc phải chặn dưới ở 0,1 vì độ lệch không xác định khi dự báo bằng 0. Khoảng tin cậy tính trên trung bình mỗi seed, vì ba tuần trong một seed không độc lập [BG3 tr.38; GC tr.97].
Kiểm: mỗi tuần, ngày học lớn nhất nhỏ hơn ngày đầu kiểm thử; tuần 3 seed 20261214 trùng số hiện tại (17,8% và 22,2%); chạy 10 seed dưới 2 phút. Số dự kiến: chênh 2,2 điểm, [1,3; 3,0], thắng 26/30. Với độ lệch chuẩn giữa các seed khoảng 1,16 điểm, cần khoảng 23 seed để nửa độ rộng còn 0,5 điểm.
Thêm vào báo cáo: biểu đồ chấm 30 tuần (MAPE mô hình và mốc), bảng tóm tắt có khoảng tin cậy. Màn quản trị có thể ghi "thắng mốc 26/30 tuần thử" cạnh MAPE (0,5 giờ nếu muốn).

**C3. Thẩm định đầu vào và phân tích độ nhạy (2,5 giờ). Nhận, có sửa.**
Phép KS khoảng giữa hai lần đến so với "NHPP dự định" không làm được, vì trình sinh không có NHPP dự định. Thay bằng ba việc.
(a) Script `app/ml/eval/input_check.py`. Với mỗi ô bãi × khung × thứ có trung bình ≥ 5, tính phương sai chia trung bình và kiểm định chỉ số phân tán Σ(x − x̄)²/x̄ theo χ² với n − 1 bậc tự do, cộng gộp mọi ô. Chín tuần mỗi ô là ít, nên gộp để có lực kiểm định [BG2 tr.70, tr.82]. Kết quả dự kiến: bác bỏ Poisson theo hướng phân tán dưới mức.
(b) KS đều cho giờ đến trong khung 6–9 giờ ngày thường, đúng thủ tục Ví dụ 9.16 [BG2 tr.79–80]. Dự kiến bác bỏ vì giờ đến dồn vào 6:30–7:40. Ý nghĩa: xe phải có mặt trước 6:30, không rải đều cả khung.
(c) Độ nhạy: cờ `Profile.rain_p` (mặc định 0). Mỗi ngày rút "ngày mưa" từ luồng riêng. Ngày mưa giữ mỗi yêu cầu với xác suất 0,6, tức là làm mỏng quá trình đến (Lewis và Shedler, 1979). Thêm hệ số bận theo ngày phân phối gamma nếu muốn phân tán quá mức. Chạy lại C2 với `rain_p` = 0; 0,3; 0,5.
Kiểm: cờ tắt thì dữ liệu y hệt; cờ bật thì phương sai chia trung bình ở ô bận lớn hơn 1. Hướng đúng [BG3 tr.14]: MAPE cả hai tăng. Mốc tuần trước chỉ dựa một quan sát nên dự kiến xấu đi nhanh hơn mô hình có trung bình 4 tuần.
Thêm vào báo cáo: bảng ba kịch bản (phân tán, MAPE, chênh, khoảng tin cậy) và câu kết luận về độ bền của kết quả.

**C4. Khoảng dự báo và độ phủ (1 giờ). Nhận.**
Sửa: `GET /staff/forecasts` tính khoảng 80% từ `predicted` bằng `stats.poisson.ppf(0.1)` và `ppf(0.9)` ngay trong API, không cần thêm cột. `evaluate` đo độ phủ thực so với độ phủ danh nghĩa. Độ phủ danh nghĩa tính đúng từ hàm phân phối Poisson từng ô, vì biến rời rạc cho khoảng phủ ít nhất 80%. Vẽ biểu đồ PIT ngẫu nhiên hóa (Czado và cộng sự, 2009).
Kiểm: cận dưới ≤ dự báo ≤ cận trên. Dự kiến hiện tại phủ 94–98%, tức quá rộng; dưới kịch bản mưa có thể phủ thiếu. Nếu thiếu thì nêu nhị thức âm là bước sau.
Thêm: màn dự báo hiện "khoảng 4–9 lượt" thay cho một con số.

**C5. Thí nghiệm mô phỏng cho luật thêm/bớt xe (4 giờ; bản rút gọn 1 giờ). Nhận, làm sau cùng.**
Đây là chỗ đồ án thật sự dùng mô phỏng để thử chính sách, đúng mô hình f(X, D) = Y [BG3 tr.17–18]: X là yêu cầu ngẫu nhiên, D là số xe đầu ngày mỗi bãi, Y là số lượt mất.
Sửa: cờ `strict_station` trong `Generator`. Bật thì `_choose` chỉ lấy xe ở bãi đi; hết xe thì thử bãi khác cùng cơ sở và ghi là "đi bộ sang bãi khác"; vẫn hết thì ghi lượt mất. `_night` đưa xe về số mục tiêu `targets` thay cho bãi nhà (giống điều xe ban đêm của O'Mahony và Shmoys, 2015). Ba chính sách: A, số xe theo danh mục; B, số xe chỉnh theo luật hiện tại, chỉ chuyển trong một cơ sở, không vượt sức chứa; C, như B nhưng luật nhận nhu cầu thật từ C1. Mỗi seed chạy cả ba chính sách với cùng luồng số ngẫu nhiên, như cách so hai phương án thay ổ bi [BG1 tr.44; BG2 tr.37]. Chạy 20 seed, kiểm định t ghép cặp cho hiệu số lượt mất [BG3 tr.31; GC tr.95].
Kiểm: A với `strict_station` cho tổng yêu cầu bằng bản thường; báo hiệu số B − A và C − A kèm khoảng tin cậy, kết quả theo hướng nào cũng ghi.
Dự kiến: B gần như không cứu được Bãi cổng chính B vì luật không thấy nhu cầu bị cắt, còn C thì thấy. Nếu cần chuyển xe liên cơ sở thì đó là kết luận vận hành đáng nêu.
Bản rút gọn nếu thiếu giờ: đưa script kiểm tĩnh ở B6 vào `app/ml/eval/`, in số ô bỏ sót, báo động thừa, tỉ lệ "bớt xe".
Thêm vào báo cáo: bảng lượt mất mỗi tuần theo ba chính sách. Câu chốt: đánh giá dự báo bằng quyết định chứ không chỉ bằng MAPE (Gammelli và cộng sự, 2021).

**C6. Việc không viết code (1 giờ). Nhận.**
Bảng mô hình khái niệm cho trình sinh: mục tiêu, đầu vào, đầu ra, mỗi tham số ghi là giả định hay đơn giản hóa [BG1 tr.46–47]. Ghi B2 vào bảng. Một buổi 15 phút cho 3–5 sinh viên Cơ sở N xem bản đồ nhiệt bãi × khung một tuần, hỏi chỗ nào lạ [BG3 tr.14]. Phép thử Turing [BG3 tr.34] chưa làm được vì chưa có báo cáo thật để trộn.

**Không nhận.**
Đặc trưng lịch học: trình sinh không có hiệu ứng lịch học, nên thêm đặc trưng chỉ học lại luật gài sẵn, trái SM-C2. Để dành cho dữ liệu thật.
Đổi mặc định trình sinh hoặc thay sang mô hình nhị thức âm, hồi quy phân vị ngay bây giờ: làm đổi số của năm mô hình sát hạn nộp, trong khi dữ liệu đang phân tán dưới mức nên nhị thức âm không giúp gì.
Viết lại bằng SimPy: trình sinh đã chạy theo thứ tự thời gian, không cần đổi công cụ.

Tổng: C1 + C2 + C3 + C4 + C5 = 11,5 giờ viết code; dùng bản rút gọn của C5 thì còn 8,5 giờ. Thứ tự làm: C1, C2, C4, C3, C5. C2 và C4 dùng lại khung của C1; C5 cần C1.

## D. Tài liệu tham khảo

Tài liệu môn học: BG1 tr.4, 7, 8, 44, 46, 47; BG2 tr.10, 11, 13, 37, 59, 61, 70–82; BG3 tr.14–18, 26, 31, 34, 35, 38–40; BG4 tr.7, 9, 11, 20, 21; GC tr.62, 65, 88, 95, 97, 98. Sách gốc của môn: Banks, J., Carson, J. S., Nelson, B. L., Nicol, D. M. (2010). *Discrete-Event System Simulation*, 5th ed. Pearson.

1. Czado, C., Gneiting, T., Held, L. (2009). Predictive model assessment for count data. *Biometrics* 65(4), 1254–1261. https://doi.org/10.1111/j.1541-0420.2009.01191.x
2. Diebold, F. X., Mariano, R. S. (1995). Comparing predictive accuracy. *J. Business & Economic Statistics* 13(3), 253–263. https://doi.org/10.1080/07350015.1995.10524599 (DOI lấy từ nguồn thứ cấp, nên kiểm lại trên doi.org)
3. Freund, D., Henderson, S. G., Shmoys, D. B. (2022). Minimizing multimodular functions and allocating capacity in bike-sharing systems. *Operations Research* 70(5), 2715–2731. https://doi.org/10.1287/opre.2022.2320
4. Gammelli, D., Wang, Y., Prak, D., Rodrigues, F., Minner, S., Pereira, F. C. (2021). Predictive and prescriptive performance of bike-sharing demand forecasts for inventory management. arXiv:2108.00858. https://arxiv.org/abs/2108.00858
5. Gebhart, K., Noland, R. B. (2014). The impact of weather conditions on bikeshare trips in Washington, DC. *Transportation* 41(6), 1205–1225. https://doi.org/10.1007/s11116-014-9540-7
6. Gneiting, T. (2011). Making and evaluating point forecasts. *JASA* 106(494), 746–762. https://doi.org/10.1198/jasa.2011.r10138 (bản arXiv 0912.0902)
7. Hyndman, R. J., Athanasopoulos, G. (2021). *Forecasting: Principles and Practice*, 3rd ed. OTexts. Mục 5.2: https://otexts.com/fpp3/simple-methods.html ; mục 5.10: https://otexts.com/fpp3/tscv.html
8. Hyndman, R. J., Koehler, A. B. (2006). Another look at measures of forecast accuracy. *Int. J. Forecasting* 22(4), 679–688. https://doi.org/10.1016/j.ijforecast.2006.03.001
9. Kolassa, S. (2016). Evaluating predictive count data distributions in retail sales forecasting. *Int. J. Forecasting* 32(3), 788–803. https://doi.org/10.1016/j.ijforecast.2015.12.004
10. Lewis, P. A. W., Shedler, G. S. (1979). Simulation of nonhomogeneous Poisson processes by thinning. *Naval Research Logistics Quarterly* 26(3), 403–413. https://doi.org/10.1002/nav.3800260304
11. Ling, J., Wu, W. B. (2025). Comparative analysis of global and local probabilistic time series forecasting for contiguous spatial demand regions. arXiv:2509.08214. https://arxiv.org/abs/2509.08214
12. Macal, C. M., North, M. J. (2010). Tutorial on agent-based modelling and simulation. *Journal of Simulation* 4(3), 151–162 (đã có trong BG4).
13. Negahban, A. (2019). Simulation-based estimation of the real demand in bike-sharing systems in the presence of censoring. *EJOR* 277(1), 317–332. https://doi.org/10.1016/j.ejor.2019.02.013
14. O'Mahony, E., Shmoys, D. B. (2015). Data analysis and optimization for (Citi)Bike sharing. *AAAI* 29, 687–694. https://doi.org/10.1609/aaai.v29i1.9245
15. Pang, S. và cộng sự (2026). Do operators need deep learning to forecast shared-bike demand around metro stations? Evidence from Shanghai. arXiv:2611.38091 (bản thảo, chỉ trích câu trong tóm tắt). https://arxiv.org/abs/2611.38091
16. Paul, A., Flynn, K., Overney, C. (2023). Estimating censored spatial-temporal demand with applications to shared micromobility. arXiv:2303.09971. https://arxiv.org/abs/2303.09971
17. Raviv, T., Kolka, O. (2013). Optimal inventory management of a bike-sharing station. *IIE Transactions* 45(10), 1077–1093. https://doi.org/10.1080/0740817X.2013.770186
18. Sargent, R. G. (2013). Verification and validation of simulation models. *Journal of Simulation* 7(1), 12–24. https://doi.org/10.1057/jos.2012.20
19. Tashman, L. J. (2000). Out-of-sample tests of forecasting accuracy: an analysis and review. *Int. J. Forecasting* 16(4), 437–450. https://doi.org/10.1016/S0169-2070(00)00065-0

Ghi chú: Law, A. M., *Simulation Modeling and Analysis* (5th ed., McGraw-Hill, 2014/2015) cùng khung V&V với Banks; tôi không đọc trang cụ thể nên không trích. Số trang của Gneiting (2011) và DOI của Tashman (2000) lấy theo ghi nhớ thư mục, nên kiểm lại trước khi đưa vào báo cáo; mọi tài liệu khác đã đối chiếu qua trang RePEc, arXiv hoặc nhà xuất bản.
