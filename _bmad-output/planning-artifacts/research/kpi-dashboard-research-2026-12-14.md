# Số liệu nào giúp người vận hành ra quyết định: nghiên cứu và đề xuất cho màn Báo cáo thống kê

Ngày 14/12/2026. Chỉ đọc repo, không sửa mã. Phạm vi: tab Vận hành, tab Doanh thu, tab Nhóm hành vi, khối "Trước cao điểm" ở màn giám sát.

## 0. Kết luận ngắn

1. Bốn ô của bản đầu khô vì chúng trả lời câu "số là bao nhiêu". Người vận hành cần câu "bãi nào, xe nào, phải làm gì trước giờ nào". Dân chuyên làm dashboard vận hành đo theo từng bãi và từng xe. Họ chỉ làm nổi chỗ vượt ngưỡng, rồi biến số thành việc cần làm (Citi Bike, Lyft, Zoba, ATOM).
2. Hai trong bốn ô hỏng vì dữ liệu chứ không vì công thức. "100%" là do bảng `vehicle_status_history` của CSDL preview có 0 dòng. Ô "—" là do bảng `damage_report` cũng có 0 dòng. Đường dự báo cao gấp đôi thực tế vì mô hình học trên `hist_trip` (≈95 chuyến/ngày). Trong khi đó báo cáo đọc bảng `trip` (≈44 chuyến/ngày) có giờ cao điểm khác hẳn. Không sửa seed thì câu kết luận nào sinh ra cũng sai hoặc rỗng.
3. Đề xuất chính: mỗi tab mở bằng dải **"Cần làm"** gồm tối đa 3 câu kết luận kèm hành động. Thay ô tỉ lệ toàn hệ thống bằng số đo theo bãi: phút bãi hết xe, lượt thuê bị lỡ, xe nằm không, xe không cho thuê được, xe mở khóa hỏng. Số bình thường thì để yên, không tô màu.
4. Cần **bỏ** khỏi hàng ô lớn: "Tỉ lệ sử dụng xe 1%" (giữ công thức của FR-36 nhưng tính cho giờ cao điểm, để trong bảng), "Xe dùng được lúc cao điểm 100%", và dải đỏ "bình thường 2–6" của chuyến mỗi xe mỗi ngày. Bỏ cả "+1.179%" khi kỳ trước thiếu dữ liệu, và chuỗi "Bớt xe" lặp ở cả 6 bãi.
5. Nếu chỉ còn 3–4 ngày công thì làm theo thứ tự: sửa seed cho khớp → viết lại hàng số và câu ghi chú bằng dữ liệu đang có → khối "Trước cao điểm". Đo phút hết xe cần thêm bảng chụp nhanh mỗi 5 phút, nên để sau (mục 6).

---

## 1. Tóm tắt nghiên cứu (15 gạch, mỗi gạch kèm điều nên làm)

Ký hiệu: (đ) đã mở và đọc trang gốc; (t) chỉ đọc qua tóm tắt của công cụ tìm kiếm, độ tin thấp hơn; (a) nguồn đã đọc trực tiếp trong `dashboard-audit.md` ngày 27/11.

1. **Few, "Common Pitfalls in Dashboard Design" (2006)** (đ). Con số đứng một mình "means little": so với cái gì, tốt hay xấu, đúng hướng không? Lỗi #4: bắt người xem tự trừ hai số, trong khi nên ghi thẳng phần chênh. Lỗi #3: hiện chính xác quá mức cần. Lỗi #10: mọi thứ cùng nổi bật thì không gì nổi bật. → **Nên:** ghi thẳng "thiếu 4 xe" thay cho cặp "sẵn sàng 7 · dự báo 0,3". Làm tròn dự báo về số nguyên. Chỉ tô màu cho ngoại lệ. [PDF](https://www.perceptualedge.com/articles/Whitepapers/Common_Pitfalls.pdf)
2. **Desbarats, cờ bốn ngưỡng** (đ). Ngưỡng đặt theo lúc người xem *sẽ thật sự làm gì đó*: "actionably bad", "crisis". Không có cờ nghĩa là không cần làm gì. Cờ mọi thứ mọi lúc thì thành "Christmas tree syndrome". → **Nên:** bỏ màu đỏ ở "0,8 · bình thường 2–6", vì không ai làm gì khác đi khi thấy nó. Mọi ngưỡng gắn với một việc làm cụ thể. [Bài](https://practical-reporting.squarespace.com/blog/2018/11/16/why-i-now-use-four-threshold-flags-on-dashboards-book-excerpt)
3. **Desbarats, "% trên/dưới mục tiêu" và "chỉ có số quan trọng *lúc này*"** (đ). Phần trăm lệch nhỏ có khi lại cần xử lý gấp, phần trăm lệch lớn có khi không cần gì. Dashboard nên tự phát hiện và cờ số cần chú ý, vì tập số quan trọng đổi theo ngày. → **Nên:** sinh danh sách ngoại lệ bằng luật, không cố định 4 ô. [Bài 1](https://www.goodreads.com/author_blog_posts/25158937-dashboards-should-only-show-the-most-important-metrics-right), [Bài 2](https://www.goodreads.com/author_blog_posts/26167626-the-problem-with-above-below-target-indicators-on-dashboards-and-wh)
4. **Quản lý theo ngoại lệ** (t). Chỉ xem những gì nằm ngoài khoảng kỳ vọng, tốt hay xấu đều xem. Hệ thống phải tự báo khi vượt ngưỡng, và ngưỡng chỉnh theo vai trò. → **Nên:** nhân viên vận hành và quản trị viên có ngưỡng và kỳ khác nhau, ví dụ ca hôm nay và tuần. [Domo](https://www.domo.com/blog/the-power-of-managing-by-exception-and-how-to-unlock-it)
5. **Tiêu đề kết luận (action title)** (t). Nhãn biểu đồ để định danh; tiêu đề nói điều số chứng minh, có động từ, và không nói quá điều số chứng minh được. → **Nên:** mỗi khối có nhãn nhỏ ("Chuyến theo giờ") và một câu kết luận ("Chiều nay đông hơn dự báo 20%, lệch nhất lúc 17h"). [think-cell](https://www.think-cell.com/en/resources/content-hub/how-to-tell-a-better-data-story-one-slide-at-a-time), [Storytelling with Data](https://www.storytellingwithdata.com/blog/be-careful-using-questions-as-slide-titles)
6. **Tableau Pulse** (đ). Các loại nhận định gồm: đổi so với kỳ trước, giá trị ngoài khoảng kỳ vọng, nhánh kéo lên nhiều nhất và kéo xuống nhiều nhất, cảnh báo khi vài phần tử chiếm từ 50% đóng góp. Sự kiện lấy từ mô hình thống kê xác định, rồi mới chuyển thành lời, xếp theo mức ảnh hưởng. → **Nên:** viết ghi chú bằng mẫu câu cố định có điều kiện, không gọi mô hình ngôn ngữ. Xếp theo ảnh hưởng (số lượt bị lỡ, số phút quá hạn), lấy tối đa 3 câu. [Tài liệu](https://docs.salesforce.com/tableau/current/en-us/online/pulse_insights_platform_insight_types.md)
7. **Amplitude, Mixpanel: bất thường và nguyên nhân** (t). Mixpanel dùng Prophet dựng khoảng kỳ vọng, cảnh báo khi số ra ngoài khoảng, rồi xếp các nhánh theo mức mỗi nhánh làm số đổi. Amplitude quét thuộc tính và so với mốc. → **Nên:** câu "vì sao số đổi" chỉ ra bãi hoặc loại xe góp nhiều nhất vào phần chênh ("giảm chủ yếu ở xe đạp điện, Bãi giảng đường"). [Mixpanel RCA](https://docs.mixpanel.com/docs/root-cause-analysis), [Mixpanel blog](https://mixpanel.com/blog/anomaly-detection-custom-alerts-root-cause-analysis/), [Amplitude RCA](https://amplitude.com/docs/analytics/root-cause-analysis)
8. **Stripe Billing, "MRR growth"** (đ). Phần thay đổi doanh thu được tách thành các khoản cộng trừ: new, expansion, contraction, churn. Nút "Explore" mở tới sự kiện gốc, ví dụ khách nào đã rời. → **Nên:** ở tab Doanh thu, tách phần chênh so với kỳ trước thành ba khoản: do số chuyến, do tiền mỗi chuyến, do hoàn tiền. Mỗi khoản bấm được tới danh sách chuyến hoặc danh sách hoàn tiền. [Stripe](https://docs.stripe.com/billing/subscriptions/analytics)
9. **Citi Bike và Kiểm toán New York** (a, t). Hợp đồng đo trạm rỗng hoặc đầy quá 60 phút (ngoài giờ là 120), 90% xe dùng được, sửa trong 48 giờ. Kiểm toán đếm số lần trạm rỗng hoặc đầy từ 1 giờ, và khuyên đặt chuẩn theo từng khu vì số trung bình che mất khu bị bỏ rơi. Báo cáo tháng từ 2013 đã đếm "empty/full instances". → **Nên:** đo phút hết xe theo từng bãi, nêu tên bãi tệ nhất, không dùng trung bình cả hệ thống. [Comptroller](https://www.comptroller.nyc.gov/reports/riding-forward-overhauling-citi-bikes-contract-for-better-more-equitable-service/), [Báo cáo 9/2013](https://s3.amazonaws.com/citibike-regunits/pdf/2013_09_September_Citi_Bike_Monthly_Report.pdf)
10. **Nhu cầu bị lỡ khi hết xe** (t). Số chuyến quan sát được bị "cắt" lúc trạm hết xe. Liu và Pelechrinis cảnh báo rằng trạm rỗng chưa chắc đã có người cần, nên không đếm phút rỗng thay cho khách mất. Họ ước bằng tốc độ cầu nhân thời gian hết xe. → **Nên:** "lượt thuê bị lỡ" = tốc độ thuê thường lệ của bãi ở khung đó × phút hết xe. Trên màn luôn ghi "chừng". [PLOS ONE 2021](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8211247/), [arXiv 2510.07194](https://arxiv.org/abs/2510.07194), [Negahban 2019](https://econpapers.repec.org/RePEc:eee:ejores:v:277:y:2019:i:1:p:317-332)
11. **ATOM Mobility, bản đồ nhiệt nhu cầu chưa đáp ứng** (đ). Hệ thống ghi một lượt khi người dùng tìm xe mà trong 1.000 m không có xe nào. Cùng người tìm lại trong 100 m thì 30 phút sau mới ghi tiếp. Tính năng dùng được cho cả đội xe kín như khuôn viên trường, và để điều xe tới điểm nóng. → **Nên:** nếu còn thời gian, ghi lượt mở bản đồ mà bãi gần nhất không còn xe sẵn sàng. Nếu không, dùng cách ước ở gạch 10. [Bài](https://futuretransport-news.com/turn-missed-searches-into-measurable-revenue-growth)
12. **Lyft (Bike Angels, nền tảng vận hành Citi Bike) và Zoba** (t, đ). Bike Angels tính điểm cho từng trạm theo số xe trạm đó sắp cần, cập nhật 15 phút một lần. Nền tảng của Lyft "flags bikes or stations that need attention, and creates tasks". Zoba nói đầu ra là danh sách việc giao nhân viên, và cảnh báo vòng lặp sai khi cứ đặt xe nơi từng có nhiều chuyến. → **Nên:** khối "Trước cao điểm" ghi việc dạng "lấy 4 xe từ Bãi giảng đường đưa sang Bãi tòa N1", không ghi chỉ số. [Bike Angels](https://www.lyft.com/bikes/bay-wheels/bike-angels-new), [Lyft Urban Solutions](https://lyfturbansolutions.com/blog/2026/02/a-behind-the-scenes-look-at-citi-bike-operations), [Zoba, HBS](https://d3.harvard.edu/platform-digit/submission/zoba-an-ai-driven-demand-forecasting-and-optimization-saas-for-shared-mobility-companies/), [Zoba, vòng lặp](https://medium.com/zoba-blog/beware-the-heatmap-feedback-loops-in-shared-mobility-9e675414dd73)
13. **Freund (Cornell, MIT) trên Built In** (đ). Dòng đi trừ dòng đến (net flow) "fails badly", vì cùng mức −0,5 có thể là hai bãi rất khác nhau. Câu cần hỏi là bãi cần bao nhiêu xe vào lúc nào. Nên dùng 1–2 tuần dữ liệu gần nhất. → **Nên:** so dự báo của khung kế tiếp với số xe sẵn sàng. Không làm khối chênh đi và đến. Mốc "bình thường" lấy từ 14 ngày gần nhất. [Built In](https://builtin.com/articles/bike-share-rebalancing)
14. **Chuyến và doanh thu mỗi xe mỗi ngày là số chuẩn của ngành** (đ, t, a). NABSA 2023: trung bình 2,7; scooter điện 1,4; xe đạp điện 3,9; xe đạp 3,4. Voi 2025: 2,56 chuyến, 3,94 € doanh thu ròng mỗi xe mỗi ngày. NACTO dùng số này theo hai chiều. Các số trên phục vụ báo cáo quý, không phục vụ ca trực. → **Nên:** giữ chuyến mỗi xe mỗi ngày và doanh thu mỗi xe mỗi ngày cho Quản trị viên, chỉ ở bảng theo loại xe với kỳ từ 7 ngày. Không tô đỏ theo dải của ngành. [DOE/NABSA](https://www.energy.gov/node/4846781), [Voi 2025](https://storage.mfn.se/34583dde-9a71-4665-90e6-7c993f5ff91d/voi-group-2025-annual-report-and-sustainability-statement.pdf), [NACTO 2022](https://nacto.org/wp-content/uploads/NACTO_sharedmicromobilitysnapshot_correctedNov3-2023-1.pdf)
15. **Phần mềm đội xe (Joyride, Ride Report, Wunder) và Eric Ries** (t, a). Họ tách *thời gian nằm không* (xe cho thuê được mà không ai thuê) khỏi *thời gian ngừng* (sạc, sửa, mất kết nối). Màn chính của nhân viên chỉ có vài số có ngưỡng. Ries: số hành động được thì xem theo nhóm, không xem tổng gộp. → **Nên:** tách "xe nằm không" khỏi "xe không cho thuê được". Tab Nhóm hành vi trả lời "đổi ô giá nào thì nhóm nào chịu". [Joyride](https://joyride.city/fleet-management-dashboard/), [INRIX Ride Report](https://inrix.com/wp-content/uploads/2026/03/INRIX_Ride_Report_032326_AB.pdf), [Ries](https://tim.blog/2009/05/19/vanity-metrics-vs-actionable-metrics/)

---

## 2. Bản đầu hỏng ở đâu (đã kiểm trên CSDL `ueh_xe_preview`, khớp số trong ảnh)

| Chỗ | Hiện tượng | Nguyên nhân |
| --- | --- | --- |
| "Chuyến mỗi xe mỗi ngày 0,8" tô đỏ | Ngày nào cũng đỏ | Seed có ≈44 chuyến/ngày cho 50 xe, tức ≈0,9. Dải 2–6 lấy từ thành phố Mỹ, không gắn việc gì của nhân viên. Kỳ "Hôm nay" so một ngày chưa hết với hôm qua trọn ngày, nên buổi sáng sẽ đỏ rực. |
| "Tỉ lệ sử dụng xe 1%" | Luôn vài phần trăm | Mẫu số là 24 giờ × mọi xe. Chuyến dài trung bình 14 phút, nên 1% là đúng mà vô nghĩa. Ngưỡng "trên 70% là thiếu xe" không bao giờ chạm. |
| "Xe dùng được lúc cao điểm 100%" | Luôn 100% | `vehicle_status_history` có 0 dòng, nên mọi xe "coi như dùng được" (`operations.usable_at`). |
| "Báo hỏng nặng · tới lúc sửa xong —" | Rỗng | `damage_report` có 0 dòng. Bảng Thời gian xử lý cũng chỉ toàn dấu gạch. |
| Đường dự báo nét đứt | Cao gấp đôi thực tế, giờ cao điểm lệch | Mô hình học trên `hist_trip`: 6.049 chuyến, ≈95/ngày, đỉnh 6h và 16–17h. Báo cáo đọc `trip`: 666 chuyến, ≈44/ngày, đỉnh 12h và 17h. Hai bộ seed không khớp nhau. |
| Bảng "Bãi xe lúc này" | 6/6 bãi ghi "Bớt xe", dự báo "0,3" | Khung 18h–21h gần như không có lượt trong `hist_trip`, nên luật "≥ gấp đôi dự báo" bật ở mọi bãi. Thêm số lẻ thừa (lỗi #3 của Few). |
| "+1.179% so với kỳ trước" | Tăng ảo | Bảng `trip` bắt đầu từ 30/11, nên kỳ 17/11–30/11 chỉ có 1 ngày dữ liệu. |
| Số theo người thuê trên `trip` | Không dùng được | 666 chuyến chỉ thuộc 2 người thuê. Tab Nhóm hành vi đọc `hist_trip` (152 người) nên vẫn ổn. |
| `vehicle_command`, `reservation` | 0 dòng | Mọi số về mở khóa hỏng hay giữ xe sẽ rỗng nếu seed không sinh. |

---

## 3. Bảy luật trình bày áp cho cả màn

1. **Mỗi khối mở bằng một câu kết luận.** Nhãn nhỏ phía trên chỉ để định danh. Câu kết luận lấy từ mẫu câu cố định có điều kiện, qua `lint-copy.mjs`, một câu một ý, tối đa 18 tiếng.
2. **Ngưỡng gắn với việc làm.** Số nằm trong khoảng bình thường thì không màu và không chiếm ô lớn. Không có ô "100%". Mỗi màu đỏ hay vàng phải trả lời được "thấy cái này thì làm gì".
3. **Ghi thẳng phần chênh**, ví dụ "thiếu 4 xe", "quá hạn 1 giờ 20". Dự báo làm tròn về số nguyên; dưới 1 thì ghi "dưới 1 lượt".
4. **Theo bãi và theo xe, nêu tên nơi tệ nhất.** Tỉ lệ toàn hệ thống chỉ dành cho Quản trị viên, trong bảng, kỳ từ 7 ngày.
5. **Danh sách ngoại lệ tối đa 3 dòng**, xếp theo ảnh hưởng. Dòng nào cũng bấm được tới đúng chỗ xử lý. Khi không có gì thì ghi một câu yên tâm, ví dụ "Hôm nay chưa bãi nào hết xe quá 30 phút."
6. **Chỉ so với kỳ trước khi kỳ trước đủ dữ liệu**, tức có chuyến ở ít nhất 80% số ngày. Kỳ "Hôm nay" so phần đã qua với cùng giờ đó của cùng thứ tuần trước.
7. **Không lộ mã nội bộ.** Không "K8", không "FR". Các từ `lint-copy` chặn như "cờ vi phạm", "nguy cơ hỏng", "nhóm hành vi" chỉ dùng ở tên mục đã có `copy-ok`. Trong câu ghi chú thì viết lời thường: "dễ hỏng nhất", "ảnh trả xe cần xét".

---

## 4. Đề xuất theo khối

Mỗi mục ghi: **Người xem → quyết định · Cách tính (dữ liệu, phần backend cần thêm) · Ngưỡng · Ghi chú mẫu · So với bản đầu.** Ngưỡng có [giả định] là đề xuất, chỉnh lại khi có dữ liệu.

### 4.1 Tab Vận hành (Nhân viên vận hành và Quản trị viên)

Bố cục mới, từ trên xuống: dải "Cần làm" → bốn ô số mới → biểu đồ chuyến theo giờ có tiêu đề kết luận → bảng bãi dạng thiếu và dư → lưới 7 ngày dạng thiếu → một dòng thời gian xử lý (bảng chi tiết thu gọn).

**V0. Dải "Cần làm" (MỚI, đặt trên cùng)**
- Người xem → quyết định: nhân viên xem đầu ca và giữa ca để chọn ba việc làm trước. Quản trị viên xem kỳ 7 ngày để thấy lỗi lặp lại.
- Cách tính: một bộ luật gom các ứng viên từ V1, V2, V4, V8, V10, V11. Mỗi ứng viên có điểm ảnh hưởng (lượt bị lỡ, phút quá hạn, số lần hỏng). Lấy 3 dòng điểm cao nhất. Mẫu câu đặt ở `web/src/copy/reports.ts`, mỗi mẫu có test chọn mẫu và test lint. Backend: một endpoint gộp, ví dụ `GET /staff/reports/exceptions?period=` trả ứng viên dạng số, màn tự ghép chữ.
- Ngưỡng: ngưỡng của từng mục bên dưới; chỉ dòng vượt ngưỡng mới vào dải.
- Ghi chú mẫu:
  - "Bãi tòa N1 hết xe 47 phút chiều nay · đưa thêm 3 xe trước 16h mai"
  - "Bãi tòa N1 hết xe 4 trong 5 ngày học, đều lúc 16h–17h" (kỳ 7 ngày)
  - "N-12 không mở khóa được 3 lần hôm nay · kiểm tra kết nối 4G"
  - Không có gì: "Hôm nay chưa bãi nào hết xe quá 30 phút."
- So với bản đầu: **MỚI**. Đây là khác biệt lớn nhất mà người xem nhận ra ngay.

**V1. Bãi hết xe lúc cao điểm (ĐỔI, thay ô "Xe dùng được lúc cao điểm 100%")**
- Người xem → quyết định: nhân viên chọn bãi để đưa xe tới trước khung giờ đó vào hôm sau. Quản trị viên quyết định có tăng số xe đặt cố định cho bãi hay không.
- Cách tính: tổng phút có ít nhất một bãi không còn xe sẵn sàng, trong giờ cao điểm, kèm tên bãi chiếm nhiều phút nhất. Backend cần thêm: bảng `station_snapshot(station_id, at, available, parked)` ghi 5 phút một lần (thêm job cạnh `commands.expire`), và seed chạy lại các chuyến mẫu để có số cho 14 ngày qua. Phút hết xe = 5 × số lần chụp có `available = 0`. Cùng bảng này còn cho phút bãi đầy và đường K1 theo giờ. `monitor._k2` hiện chỉ đo đợt hết xe đang diễn ra, không cộng được theo kỳ.
- Ngưỡng: theo bảng K2 đã chốt. Mỗi bãi trong giờ cao điểm vàng từ 30 phút, đỏ từ 60 phút; ngoài giờ cao điểm 120 phút (Citi Bike). Kỳ 7 ngày: cờ bãi nào hết xe từ 3 ngày học trở lên [giả định].
- Ghi chú mẫu: giá trị "47 phút", câu phụ "Bãi tòa N1 chiếm 40 phút · hạn 60 phút mỗi bãi".
- So với bản đầu: **ĐỔI**. Con số "xe dùng được" vẫn ở dải số màn giám sát, nơi nó có ích.

**V2. Lượt thuê bị lỡ vì hết xe (MỚI)**
- Người xem → quyết định: Quản trị viên biết thiếu xe có làm mất khách thật không, để thêm xe hay giữ nguyên. Nhân viên biết đưa xe tới bãi nào thì được việc nhất.
- Cách tính: với mỗi đợt hết xe của V1, lấy tốc độ thuê thường lệ của bãi ở cùng khung giờ cùng thứ trong 14 ngày gần nhất (lượt/phút) nhân với số phút hết xe, cộng lại. Có thể dùng `demand_forecast` của khung đó làm tốc độ, vì khung 3 giờ chia cho 180 phút. Cách này cần `trip.start_station_id` (MỚI, đặt lúc mở khóa từ `vehicle.station_id`). Hiện báo cáo gán chuyến theo bãi *hiện tại* của xe nên sai bãi. Seed ghi cột này từ `hist_trip.start_station_id`.
- Ngưỡng: từ 1 lượt mỗi bãi mỗi ngày thì vào dải "Cần làm"; từ 3 lượt thì vàng [giả định].
- Ghi chú mẫu: giá trị "chừng 5 lượt", câu phụ "Phần lớn ở Bãi tòa N1 lúc 16h–17h".
- So với bản đầu: **MỚI**. Bỏ nếu không kịp làm V1, vì phải có V1 trước.

**V3. Xe không cho thuê được (ĐỔI, thay "Báo hỏng nặng tới lúc sửa xong —")**
- Người xem → quyết định: nhân viên chọn xe sửa hoặc sạc trước. Quản trị viên xem thời gian ngừng có đang ăn vào số xe phục vụ không.
- Cách tính: số xe lúc xem đang ở trạng thái pin yếu, bảo trì hoặc mất kết nối, cộng tổng giờ xe ngừng trong kỳ. Giờ ngừng tính từ `vehicle_status_history`, cùng cách `_down_minutes` đang làm, thêm `low_battery`. Kèm xe ngừng lâu nhất và lý do. Seed phải sinh lịch sử trạng thái, hiện đang 0 dòng.
- Ngưỡng: từ 10% số xe của cơ sở thì vàng, ví dụ 4/37 ở Cơ sở N, theo mốc 90% xe dùng được của Citi Bike. Xe ngừng lâu hơn hạn của bảng K3 thì đỏ.
- Ghi chú mẫu: giá trị "4 xe · 31 giờ xe", câu phụ "Lâu nhất là N-21 mất kết nối 2 giờ 10".
- So với bản đầu: **ĐỔI**. Thời gian sửa xong (K10) chuyển xuống dòng V10.

**V4. Xe nằm không (MỚI ở tab, K6 đã có trong spec)**
- Người xem → quyết định: nhân viên ra kiểm tra xe, vì có thể hỏng ngầm, GPS lệch hoặc bị khuất. Xe ổn thì đưa sang bãi đang thiếu.
- Cách tính: xe đang sẵn sàng, tính thời gian từ chuyến kết thúc gần nhất (`max(trip.ended_at)` theo xe) hoặc từ lúc ra bảo trì. Liệt kê theo thời gian giảm dần. Không cần bảng mới, chỉ thêm một truy vấn.
- Ngưỡng: từ 48 giờ, hiện tối đa 3 xe [giả định]. Với seed ≈0,9 chuyến mỗi xe mỗi ngày, mốc 24 giờ trong spec sẽ cờ gần nửa đội xe.
- Ghi chú mẫu: giá trị "3 xe", câu phụ "N-17 nằm 2 ngày ở Bãi quảng trường · đưa sang bãi đang thiếu".
- So với bản đầu: **MỚI**.

**V5. Tỉ lệ sử dụng lúc cao điểm (ĐỔI, thay ô "Tỉ lệ sử dụng xe 1%")**
- Người xem → quyết định: Quản trị viên, mỗi tuần: loại xe nào thiếu hay dư ở cơ sở nào, có chuyển xe giữa A, B, N không.
- Cách tính: giữ đúng công thức của FR-36 (phút có chuyến ÷ phút xe không bảo trì, không mất kết nối) nhưng tính cho giờ cao điểm, không tính cả 24 giờ. Thêm "lúc đông nhất có bao nhiêu xe cùng chạy": đếm chuyến chồng nhau trong từng khung 15 phút bằng `generate_series` trên bảng `trip`, lấy đỉnh mỗi ngày rồi lấy trung vị. Tách theo loại xe và cơ sở.
- Ngưỡng: từ 70% là thiếu xe (đã chốt); dưới 30% và không bãi nào hết xe là dư [giả định].
- Ghi chú mẫu: giá trị "9% lúc 17h", câu phụ "Lúc đông nhất 6/50 xe cùng chạy · đội xe đang dư".
- So với bản đầu: **ĐỔI**. Bỏ ô lớn; để thành cột trong bảng theo loại xe và một câu trong dải "Cần làm" khi chạm ngưỡng.

**V6. Chuyến mỗi xe mỗi ngày (ĐỔI chỗ, BỎ dải đỏ)**
- Người xem → quyết định: Quản trị viên so các loại xe và so với kỳ trước, để quyết định thêm loại xe nào (UJ-5).
- Cách tính: giữ `operations.TypeOps.trips_per_vehicle_day`. Mẫu số nên là xe-ngày dùng được của kỳ (tính từ lịch sử trạng thái), không phải số xe dùng được lúc gọi API.
- Ngưỡng: chỉ so kỳ trước và so giữa các loại. Không tô màu theo dải 2–6. Kỳ "Hôm nay" không hiện số này.
- Ghi chú mẫu: "Xe đạp điện 0,6 chuyến mỗi xe mỗi ngày, thấp nhất ba loại".
- So với bản đầu: **ĐỔI**. Rút khỏi hàng ô lớn và đưa vào bảng theo loại xe.

**V7. Biểu đồ chuyến theo giờ (GIỮ, đổi tiêu đề)**
- Người xem → quyết định: thấy giờ cao điểm (bắt buộc theo FR-36) và biết có tin dự báo được không.
- Cách tính: giữ các đường thực tế, dự báo và cùng thứ tuần trước. Thêm câu kết luận tính độ lệch tới giờ hiện tại. Thêm một dòng độ chính xác từ `ForecastEvaluationOut`: MAPE của mô hình và của mốc cùng giờ tuần trước.
- Ngưỡng: lệch quá 30% thì câu kết luận nói rõ và gợi ý chạy lại dự báo [giả định, khớp NFR-21 MAPE ≤ 30%].
- Ghi chú mẫu: tiêu đề "Chiều nay đông hơn dự báo 20%, lệch nhất lúc 17h"; câu dưới "Tuần qua dự báo lệch 18%, cách lấy cùng giờ tuần trước lệch 26%."
- So với bản đầu: **GIỮ** biểu đồ, **ĐỔI** tiêu đề. Phải sửa seed trước (mục 2), không thì câu này luôn báo lệch khoảng 50%.

**V8. Bảng bãi (ĐỔI cột và cách tô)**
- Người xem → quyết định: đưa bao nhiêu xe tới bãi nào cho khung kế tiếp.
- Cách tính: cột "Sẵn sàng/sức chứa", "Cần cho khung 15h–18h" (dự báo làm tròn lên), "Chênh" (+3 hoặc −4 xe), "Hết xe hôm nay" (phút, lấy từ V1). Xếp bãi thiếu lên đầu. Cột "Gợi ý" giữ chữ "Thêm xe", "Bớt xe" vì FR-43 bắt buộc. "Bớt xe" để chữ xám, chỉ dòng "Thêm xe" mới được tô. Dữ liệu sẵn ở `/staff/forecasts` và `operations.stations`.
- Ngưỡng: luật của FR-43.
- Ghi chú mẫu: tiêu đề khi có thiếu "Bãi tòa N1 thiếu 4 xe cho khung 15h–18h"; khi không có "Mọi bãi đủ xe cho khung 18h–21h."
- So với bản đầu: **ĐỔI**. Bỏ số lẻ "0,3". Bỏ việc 6/6 dòng cùng nổi "Bớt xe".

**V9. Lưới dự báo 7 ngày (ĐỔI nội dung ô)**
- Người xem → quyết định: Quản trị viên biết ngày nào, bãi nào sẽ thiếu nếu giữ nguyên số xe. Nhân viên biết trước để xếp người.
- Cách tính: ô vẫn là lượt dự báo của khung cao điểm. Chỉ tô ô có dự báo lớn hơn số xe sẵn sàng hiện có của bãi, và ghi số thiếu ngay trong ô ("13 · thiếu 3").
- Ngưỡng: FR-43.
- Ghi chú mẫu: "Thứ Hai 16/12, Bãi giảng đường cần nhiều hơn số xe đang có 3 xe".
- So với bản đầu: **ĐỔI**.

**V10. Thời gian xử lý (ĐỔI thành một dòng, bảng thu gọn)**
- Người xem → quyết định: Quản trị viên xem loại việc nào hay trễ, có đổi quy trình hay thêm người không.
- Cách tính: giữ `operations._handling`. Trên màn chỉ hiện một dòng tóm tắt và danh sách việc trễ hạn. Bảng đủ loại việc mở khi bấm.
- Ngưỡng: bảng hạn K3.
- Ghi chú mẫu: "Nhận việc trung vị 6 phút · 1 báo hỏng nặng quá hạn 48 giờ"; không có gì thì "Kỳ này chưa việc nào trễ hạn."
- So với bản đầu: **ĐỔI**. Bảng toàn dấu gạch không còn chiếm chỗ.

**V11. Xe mở khóa hỏng (MỚI, hợp với phần IoT của đồ án)**
- Người xem → quyết định: nhân viên kiểm tra khóa và modem 4G của xe, hoặc cho xe vào bảo trì trước giờ cao điểm.
- Cách tính: bảng `vehicle_command` với `purpose = trip_start`, `status = failed`, đếm theo xe trong 24 giờ và 7 ngày, kèm tỉ lệ trên số lần thử. Có thể thêm thời gian xe phản hồi (`acked_at − sent_at`). Seed hoặc trình giả lập cần sinh vài lần hỏng, vì bảng hiện có 0 dòng.
- Ngưỡng: từ 2 lần hỏng trong 24 giờ, hoặc từ 20% khi có ít nhất 3 lần thử [giả định].
- Ghi chú mẫu: "N-12 không mở khóa được 3/5 lần hôm nay · kiểm tra kết nối 4G".
- So với bản đầu: **MỚI**.

### 4.2 Tab Doanh thu (chỉ Quản trị viên)

**D1. Doanh thu sau hoàn và lý do đổi (ĐỔI)**
- Người xem → quyết định: biết doanh thu đổi vì có nhiều hay ít chuyến hơn, vì giá mỗi chuyến, hay vì hoàn tiền, để quyết định có sửa bảng giá không.
- Cách tính: theo cách Stripe tách MRR growth. Lấy Δ doanh thu = Δ số chuyến × tiền mỗi chuyến kỳ trước + số chuyến kỳ này × Δ tiền mỗi chuyến − Δ hoàn tiền, tính theo từng loại xe. Câu kết luận nêu khoản lớn nhất. `revenue.py` đã có đủ số; chỉ cần trả thêm số chuyến kỳ trước theo loại xe và số ngày kỳ trước có dữ liệu.
- Ngưỡng: không so khi kỳ trước có chuyến ở dưới 80% số ngày.
- Ghi chú mẫu: "4,1 triệu, tăng 12% so với 14 ngày trước, chủ yếu nhờ thêm chuyến scooter điện"; khi thiếu dữ liệu "Kỳ trước mới có 1 ngày dữ liệu nên chưa so được."
- So với bản đầu: **ĐỔI**. Bỏ "+1.179%".

**D2. Doanh thu mỗi xe mỗi ngày (GIỮ số, ĐỔI cách nói)**
- Người xem → quyết định: thêm hay chuyển loại xe nào, ở cơ sở nào.
- Cách tính: giữ `TypeLine.per_vehicle_day`. Thêm tách theo cơ sở (bãi nhà của xe). Mẫu số nên là xe-ngày dùng được, xem V6.
- Ngưỡng: chỉ so giữa các loại và với kỳ trước.
- Ghi chú mẫu: "Mỗi xe đạp điện làm ra ít hơn scooter điện 27% mỗi ngày".
- So với bản đầu: **GIỮ** số, **ĐỔI** câu.

**D3. Doanh thu bị lỡ vì hết xe (MỚI, chỉ khi có V2)**
- Người xem → quyết định: thêm xe cho bãi hay cơ sở có đáng không.
- Cách tính: lượt bị lỡ của V2 × tiền trung bình mỗi chuyến của bãi và loại xe đó.
- Ngưỡng: không có; chỉ hiện khi lớn hơn 0.
- Ghi chú mẫu: "Bãi tòa N1 hết xe làm mất chừng 35.000đ trong tuần".
- So với bản đầu: **MỚI**.

**D4. Hoàn tiền và khiếu nại (ĐỔI thành ngoại lệ)**
- Người xem → quyết định: xét khiếu nại tồn. Nếu hoàn tiền tăng thì xem lại cách tính cước theo tuyến hoặc GPS.
- Cách tính: giữ `refund_rate` và `pending_complaints`. Thêm tuổi khiếu nại cũ nhất và loại khiếu nại có tiền hoàn nhiều nhất (nối `Complaint` theo 6 loại của FR-50).
- Ngưỡng: tỉ lệ trên 3% thì vàng; khiếu nại chờ quá 3 ngày thì vàng [giả định, như audit]. Không có hoàn tiền và không có khiếu nại chờ thì thu thành một dòng nhạt.
- Ghi chú mẫu: "3 khiếu nại chờ xét, cũ nhất 5 ngày · Mở khiếu nại"; "Hoàn tiền nhiều nhất vì GPS nhiễu, 4 trong 6 lần".
- So với bản đầu: **ĐỔI**. Ô lớn "0%" bỏ.

**D5. Cột chồng doanh thu theo ngày và bảng loại xe (GIỮ)**
- Giữ vì FR-36 bắt buộc doanh thu theo ngày và FR-37 cần xuất Excel. Thêm tiêu đề kết luận, ví dụ "Thứ Bảy, Chủ nhật doanh thu chỉ bằng nửa ngày thường". Bảng loại xe thêm cột "so kỳ trước".

### 4.3 Tab Nhóm hành vi (chỉ Quản trị viên)

**N1. Nhóm nổi bật (GIỮ, viết lại câu)**
- Người xem → quyết định: nhóm nào nhạy nhất với bảng giá.
- Cách tính: giữ `behavior.GroupStats.standout` (tỉ trọng chuyến gấp đôi tỉ trọng người trở lên). Câu kết luận so tỉ trọng doanh thu với tỉ trọng người.
- Ghi chú mẫu: "Nhóm đi liên cơ sở buổi sáng chiếm 22% số người nhưng trả 52% doanh thu".
- So với bản đầu: **GIỮ**.

**N2. Đổi ô giá nào thì nhóm nào chịu (MỚI, thay cho "Đọc nhanh" chung chung)**
- Người xem → quyết định: sửa đúng ô trong bảng giá (loại người thuê × loại xe, FR-35) và biết trước ai chịu tác động.
- Cách tính: doanh thu `hist_trip` của 30 ngày, nhóm theo (nhóm, `renter_kind`, `vehicle_type`). Mỗi ô bảng giá hiện tỉ trọng doanh thu của từng nhóm. Cần mở rộng `behavior.py` thêm một phép nhóm. Không cần bảng mới.
- Ngưỡng: đánh dấu ô mà một nhóm chiếm từ 50% doanh thu (cảnh báo tập trung kiểu Tableau Pulse).
- Ghi chú mẫu: "Tăng giá xe đạp điện cho sinh viên thì nhóm đi liên cơ sở chịu 61% phần tăng" · nút "Mở bảng giá".
- So với bản đầu: **MỚI**.

**N3. Bảng nhóm (GIỮ)**
- Thêm hai cột: loại xe đi nhiều nhất và khung giờ đi nhiều nhất, lấy từ tâm cụm. Giữ đổi tên và chạy lại.
- Trạng thái rỗng: "Chưa có lần chia nhóm nào, bấm Chạy lại để có số."

**Bỏ ở tab này:** tỉ lệ dùng lại, đoàn hệ giữ chân, "người thuê mới quay lại". Trình giả lập không mô phỏng việc bỏ dịch vụ, nên số này chỉ phản ánh giả định của seed. Mã khuyến mãi lại ngoài phạm vi, nên có số cũng không có hành động đi kèm. Lý do này đã có ở audit mục 2.4. Bảng `trip` chỉ có 2 người thuê, càng không tính được.

### 4.4 Khối "Trước cao điểm" ở màn giám sát

Hiện mới có ở bản mẫu (`mockups/admin-desktop.html` dòng 194–197) và `copy/dev.ts`. Web thật chưa dựng. Đây là chỗ biến dự báo thành việc làm cho UJ-4.

- **Người xem → quyết định:** nhân viên đầu ca và 30 phút trước mỗi cao điểm quyết định chuyển xe nào, sạc xe nào, cho xe nào vào bảo trì.
- **Dạng:** một dòng đầu và tối đa 4 dòng việc. Mỗi dòng mở bằng động từ hoặc tên xe, xếp theo hạn (việc phải xong trước cao điểm) rồi theo ảnh hưởng. Bấm dòng thì bản đồ tô bãi hoặc mở panel xe. Có nút "Đã làm" chỉ lưu ở máy để thu dòng lại.

| Dòng | Cách tính (dữ liệu) | Ngưỡng | Ghi chú mẫu |
| --- | --- | --- | --- |
| Đầu khối | Khung có tổng dự báo cao nhất kế tiếp (`/staff/forecasts`), thời gian còn lại tới khung đó | Mở sẵn khi còn ≤ 30 phút hoặc đầu ca | "Cao điểm 16h–19h · còn 50 phút · dự báo 14 lượt ở Cơ sở N" |
| Chuyển xe (K4 viết lại) | Thiếu = dự báo làm tròn lên − xe sẵn sàng. Dư = xe sẵn sàng − dự báo làm tròn lên − 1. Ghép bãi thiếu với bãi dư gần nhất cùng cơ sở. Làm được ở màn từ `/staff/forecasts` và tọa độ bãi | Chỉ hiện khi có bãi thiếu | "Bãi tòa N1 thiếu 4 xe · lấy từ Bãi giảng đường đang dư 6" |
| Sạc (K5) | Xe điện không trong chuyến, pin dưới 30% (danh sách xe) | Dưới 20% đỏ, 20–30% vàng | "Sạc 2 xe trước 16h: N-03 còn 18%, E-07 còn 26%" |
| Xe dễ hỏng (K7) | Đầu danh sách `/staff/failure-risk` mà chưa vào bảo trì, kèm yếu tố đầu tiên | Tối đa 1–2 xe | "E-07 nên kiểm tra phanh trước khi cho thuê · đổ 3 lần trong tuần" |
| Xe nằm không (K6) | Như V4; nếu có bãi thiếu thì gợi ý luôn nơi đưa tới | Từ 48 giờ | "N-17 nằm 2 ngày ở Bãi quảng trường · đưa sang Bãi tòa N1" |
| Mở khóa hỏng | Như V11 | Từ 2 lần trong 24 giờ | "N-12 không mở khóa được 3 lần hôm nay · kiểm tra kết nối" |
| Không có việc gì | — | — | "Đủ xe cho cao điểm 16h, không xe nào cần sạc." |

- **So với bản đầu:** chip "Tòa N1 thiếu 7 xe · 2 xe cần sạc · 3 xe nguy cơ hỏng · N-17 nằm 31 giờ" của bản mẫu chỉ là số đếm. Mỗi dòng mới nói việc gì, xe nào, lấy từ đâu. Bỏ chip "3 xe nguy cơ hỏng" dạng đếm (lint cũng chặn cụm từ này); thay bằng tên xe và lý do.

### 4.5 Bảng tổng: giữ, đổi, bỏ

| Số hoặc khối | Kết luận | Lý do ngắn |
| --- | --- | --- |
| Ô "Chuyến mỗi xe mỗi ngày" + dải "bình thường 2–6" tô đỏ | **Bỏ ô lớn và dải đỏ**, giữ số trong bảng loại xe | Ngưỡng ngành không gắn việc của ca. "Hôm nay" so ngày dở dang với ngày trọn. |
| Ô "Tỉ lệ sử dụng xe 1%" (cả 24 giờ) | **Bỏ ô lớn**, giữ công thức cho giờ cao điểm trong bảng | Mẫu số 24 giờ khiến số luôn vài phần trăm. FR-36 vẫn được đáp ứng. |
| Ô "Xe dùng được lúc cao điểm 100%" | **Bỏ** khỏi tab, thay bằng V1 và V3 | Số tốt thì không cần ô lớn. Hiện luôn 100% vì thiếu dữ liệu. Số này đã có ở dải màn giám sát. |
| Ô "Báo hỏng nặng tới lúc sửa xong —" | **Đổi** thành dòng V10 | Ô rỗng chiếm chỗ đẹp nhất màn. |
| Cột "Gợi ý: Bớt xe" nổi ở mọi bãi | **Đổi** sang chữ xám | Giữ cho FR-43 nhưng không gây nhiễu. |
| Dự báo có số lẻ ("0,3", "1,2") | **Đổi** sang số nguyên hoặc "dưới 1 lượt" | Lỗi chính xác thừa (Few #3). |
| "+1.179% so với kỳ trước" | **Bỏ** khi kỳ trước thiếu dữ liệu | Tăng ảo. |
| Ô lớn "Tỉ lệ hoàn tiền 0%" | **Đổi** thành dòng nhạt khi bằng 0 | Không có việc gì để làm. |
| Bảng thời gian xử lý toàn dấu gạch | **Thu gọn** | Chỉ hiện việc trễ. |
| Giữ chân, đoàn hệ, người thuê mới quay lại | **Không làm** | Seed không mô phỏng bỏ dịch vụ; không có hành động đi kèm. |
| Mức pin trung bình, lợi nhuận mỗi chuyến, xếp hạng nhân viên, năng suất điều chuyển | **Không làm** | Đã loại ở audit mục 2.4 (trung bình che xe dưới 20%; không có chi phí; ca 1–2 người; điều chuyển ngoài phạm vi). |

---

## 5. Phần backend và dữ liệu cần thêm (gom lại)

| # | Việc | Phục vụ | Cỡ việc |
| --- | --- | --- | --- |
| B0 | **Seed cho khớp:** bảng `trip` theo đúng nhịp của `hist_trip` (hoặc báo cáo và mô hình cùng đọc một nguồn). Sinh `vehicle_status_history`, 3–5 báo hỏng (1 phiếu quá 48 giờ), vài lần mở khóa hỏng, 2–3 xe nằm không quá 48 giờ. Thêm một kịch bản có chủ đích: Bãi tòa N1 hết xe lúc 16h–17h các ngày học. | Mọi câu kết luận. Không có B0 thì dải "Cần làm" rỗng và dự báo trông như hỏng. | ½–1 ngày |
| B1 | `trip.start_station_id` (migration, đặt lúc mở khóa, seed điền từ `hist_trip`) | V2, so dự báo với thực tế theo bãi | ¼ ngày |
| B2 | Bảng `station_snapshot` + job 5 phút + backfill từ seed | V1, V2, D3, đường K1 theo giờ | 1 ngày |
| B3 | Truy vấn xe nằm không, xe mở khóa hỏng, số xe cùng chạy lúc đông nhất | V4, V5, V11, khối Trước cao điểm | ½ ngày |
| B4 | Endpoint ngoại lệ gộp (ứng viên + điểm ảnh hưởng) | V0 | ½ ngày |
| B5 | `revenue.py`: số chuyến kỳ trước theo loại, số ngày kỳ trước có dữ liệu, lý do hoàn tiền | D1, D4 | ¼ ngày |
| B6 | `behavior.py`: doanh thu theo nhóm × loại người thuê × loại xe | N2 | ¼ ngày |

Mẫu câu đặt ở `web/src/copy/reports.ts`. Màn tự ghép chữ từ số, không để backend trả chữ. Mỗi mẫu có test chọn mẫu và chạy qua `lint-copy`.

---

## 6. Thứ tự ưu tiên tới hạn 23/12/2026

Hôm nay 14/12, còn 9 ngày và còn việc khác. Xếp theo khác biệt người xem thấy được trên mỗi ngày công.

1. **B0, sửa seed (½–1 ngày).** Đây là điều kiện cho mọi bước sau. Thiếu nó thì "100%", "—", "Bớt xe ×6" và đường dự báo gấp đôi vẫn còn, dù đã viết lại chữ.
2. **Viết lại tab Vận hành bằng dữ liệu đang có (1 ngày, chủ yếu web):** V3, V5, V6, V7 (tiêu đề kết luận và MAPE), V8, V9, V10; bỏ bốn ô cũ; chặn so sánh khi kỳ trước thiếu dữ liệu. Thêm D1, D4 ở tab Doanh thu (cần B5, ¼ ngày). Đây là bước người dùng thấy rõ nhất: hết số khô, câu nào cũng nói việc.
3. **Khối "Trước cao điểm" ở màn giám sát (1 ngày, cần B3).** Đây là trung tâm quyết định của nhân viên và nằm trong hành trình UJ-4 lúc demo.
4. **Dải "Cần làm" V0 và V4, V11 (½–1 ngày, cần B3, B4).** Bước này làm tab Vận hành "nói trước".
5. **Phút bãi hết xe và lượt bị lỡ: V1, V2, D3 (1–1,5 ngày, cần B1, B2).** Giá trị cao, kể được chuyện "hết xe làm mất bao nhiêu khách", nhưng tốn công nhất. Làm khi còn từ 2 ngày.
6. **N2 bảng giá theo nhóm (½ ngày, cần B6).** Hay khi trình bày với thầy, nhưng ít người xem tab này.

Nếu chỉ còn 3 ngày: làm 1, 2, 3. Mục 4 có thể làm rút gọn chỉ với V4, V11 và việc quá hạn, không cần V1.

---

## 7. Nguồn đã dùng

| Nguồn | Cách đọc |
| --- | --- |
| Stephen Few, *Common Pitfalls in Dashboard Design*, 2006. https://www.perceptualedge.com/articles/Whitepapers/Common_Pitfalls.pdf | Đọc trực tiếp (lỗi #2, #3, #4, #10) |
| Nick Desbarats, "Why I now use four-threshold flags on dashboards". https://practical-reporting.squarespace.com/blog/2018/11/16/why-i-now-use-four-threshold-flags-on-dashboards-book-excerpt | Đọc trực tiếp |
| Nick Desbarats, "Dashboards should only show the 'most important' metrics… right?", 08/10/2024. https://www.goodreads.com/author_blog_posts/25158937-dashboards-should-only-show-the-most-important-metrics-right | Đọc trực tiếp |
| Nick Desbarats, "The problem with % above/below target indicators". https://www.goodreads.com/author_blog_posts/26167626-the-problem-with-above-below-target-indicators-on-dashboards-and-wh | Đọc trực tiếp |
| Domo, "The power of managing by exception". https://www.domo.com/blog/the-power-of-managing-by-exception-and-how-to-unlock-it | Qua tóm tắt; bài của nhà bán phần mềm |
| think-cell, "How to tell a better data story one slide at a time". https://www.think-cell.com/en/resources/content-hub/how-to-tell-a-better-data-story-one-slide-at-a-time ; Storytelling with Data. https://www.storytellingwithdata.com/blog/be-careful-using-questions-as-slide-titles | Qua tóm tắt |
| Tableau Pulse, "Insights platform and insight types". https://docs.salesforce.com/tableau/current/en-us/online/pulse_insights_platform_insight_types.md | Đọc trực tiếp |
| Mixpanel, Root Cause Analysis và Anomaly Detection. https://docs.mixpanel.com/docs/root-cause-analysis ; https://mixpanel.com/blog/anomaly-detection-custom-alerts-root-cause-analysis/ | Qua tóm tắt |
| Amplitude, Root Cause Analysis. https://amplitude.com/docs/analytics/root-cause-analysis | Qua tóm tắt |
| Stripe, Billing analytics (MRR growth, Explore). https://docs.stripe.com/billing/subscriptions/analytics | Đọc trực tiếp |
| NYC Comptroller, *Riding Forward*, 2023. https://www.comptroller.nyc.gov/reports/riding-forward-overhauling-citi-bikes-contract-for-better-more-equitable-service/ | Đọc trực tiếp ở audit 27/11 |
| Citi Bike Monthly Report 9/2013. https://s3.amazonaws.com/citibike-regunits/pdf/2013_09_September_Citi_Bike_Monthly_Report.pdf | Qua tóm tắt |
| Liu, Pelechrinis (2021), excess demand, PLOS ONE. https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8211247/ ; arXiv 2510.07194. https://arxiv.org/abs/2510.07194 ; Negahban (2019), EJOR. https://econpapers.repec.org/RePEc:eee:ejores:v:277:y:2019:i:1:p:317-332 | Qua tóm tắt |
| ATOM Mobility, unmet demand heatmap. https://futuretransport-news.com/turn-missed-searches-into-measurable-revenue-growth ; Analytics. https://intercom.help/atom-mobility/en/articles/6972951-analytics | Bài đầu đọc trực tiếp; bài hai qua tóm tắt |
| Lyft, Bike Angels. https://www.lyft.com/bikes/bay-wheels/bike-angels-new | Qua tóm tắt |
| Lyft Urban Solutions, "A behind the scenes look at Citi Bike operations", 2/2026. https://lyfturbansolutions.com/blog/2026/02/a-behind-the-scenes-look-at-citi-bike-operations | Đọc trực tiếp |
| Zoba: HBS Digital Initiative. https://d3.harvard.edu/platform-digit/submission/zoba-an-ai-driven-demand-forecasting-and-optimization-saas-for-shared-mobility-companies/ ; "Beware the heatmap". https://medium.com/zoba-blog/beware-the-heatmap-feedback-loops-in-shared-mobility-9e675414dd73 | Qua tóm tắt |
| Built In, "Bike-share rebalancing" (Daniel Freund). https://builtin.com/articles/bike-share-rebalancing | Đọc trực tiếp |
| DOE Fact of the Week #1369 (NABSA 2024). https://www.energy.gov/node/4846781 | Đọc trực tiếp |
| Voi Group, báo cáo năm 2025. https://storage.mfn.se/34583dde-9a71-4665-90e6-7c993f5ff91d/voi-group-2025-annual-report-and-sustainability-statement.pdf | Qua tóm tắt |
| NACTO, *Shared Micromobility 2022*. https://nacto.org/wp-content/uploads/NACTO_sharedmicromobilitysnapshot_correctedNov3-2023-1.pdf | Đọc trực tiếp ở audit 27/11 |
| Joyride, fleet management dashboard. https://joyride.city/fleet-management-dashboard/ ; INRIX Ride Report. https://inrix.com/wp-content/uploads/2026/03/INRIX_Ride_Report_032326_AB.pdf | Qua tóm tắt |
| Eric Ries, "Vanity metrics vs. actionable metrics". https://tim.blog/2009/05/19/vanity-metrics-vs-actionable-metrics/ | Đọc trực tiếp ở audit 27/11 |

**Trong repo đã đọc:** `EXPERIENCE.md` (mục Dashboard và KPI, Voice and Tone), `.working/redo4/dashboard-audit.md`, `mockups/admin-desktop.html`, `mockups/admin-reports.html`, `backend/app/modules/reports/{operations,revenue,monitor,behavior,router}.py`, `backend/app/ml/{api,history_models}.py`, `backend/app/modules/{fleet,trips}/models.py`, `web/src/copy/reports.ts`, `web/scripts/lint-copy.mjs`, `docs/yeu-cau-he-thong.md` (FR-36, FR-43, FR-51). Truy vấn chỉ đọc trên CSDL `ueh_xe_preview` để kiểm số ở mục 2.

**Không tìm được:** tài liệu công khai mô tả màn hình vận hành nội bộ của Lime, Bird, Tier-Dott, Voi; định nghĩa chính thức "station outage" theo phút của Lyft; chỉ số thời gian nằm không của Populus.
