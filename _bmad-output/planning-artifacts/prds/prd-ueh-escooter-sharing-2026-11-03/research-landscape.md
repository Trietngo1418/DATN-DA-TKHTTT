# Nghiên cứu nền (03/11/2026) – digest từ subagent web research

## Chia sẻ xe trong campus
- Veo (UTA): thường $5.99/tháng + $0.39/phút hoặc $1 mở khóa + $0.39/phút; SV đủ điều kiện $5/tháng, miễn phí 30 phút/ngày, sau đó $0.20/phút. https://www.uta.edu/pats/news/2024/Veo%20Scooters%20and%20Bikes%20Arrive%20at%20UTA.php , https://www.k-state.edu/parking/parking/micromobility/veo.html
- Oregon State (Veo Access): miễn phí mở khóa, 1 chuyến miễn phí/ngày ≤30 phút, sau đó $0.20/phút. https://transportation.oregonstate.edu/bike-and-scooter-share-program
- Trả xe: khu đỗ chỉ định trong geofence + chụp ảnh xác nhận (Texas A&M, Alabama; Alabama thưởng $0.25 đỗ đúng). https://transport.tamu.edu/alternative/bicycles/veo-start.aspx , https://bamaparking.ua.edu/?p=3167
- Geofence: vùng cấm chạy / chạy chậm / cấm đỗ / nên đỗ; OSU giới hạn 15 mph. https://blogs.oregonstate.edu/sustainabletransportation/?p=80
- VN: mới có kế hoạch thí điểm xe đạp điện công cộng KĐT ĐHQG TP.HCM (trạm cố định, Sunwah Loco). https://diendandoanhnghiep.vn/print/10180962.html . Bosch – 18 xe máy điện cho SV Bách Khoa (~2019, chưa kiểm chứng). Không tìm thấy xe điện chia sẻ nội bộ ở trường ĐH VN nào khác, kể cả UEH.

## Chỉ số tham chiếu
- Chuyến/xe/ngày Bắc Mỹ: 2.7 (2023) → 2.1 (2024); e-scooter 1.4 (2023). https://www.energy.gov/cmei/vehicles/articles/fotw-1369-november-18-2024-e-bikes-have-highest-utilization-rate-shared , NABSA 2024
- OSU 8/2024–7/2025: 180k chuyến, 12.4k người dùng, TB 1 dặm / 5 phút, 1.6 chuyến/scooter/ngày. https://transportation.oregonstate.edu/shared-micromobility-pilot-evaluation
- Thời lượng chuyến: NACTO 2022 14.1 phút; Toledo 7 phút; Arkansas ~10 phút.
- Không có nguồn chính thống cho tỉ lệ xe khả dụng.

## VNPay sandbox
- Đăng ký dev công khai: https://pay.vnpaytest.vn/dev-registration (nhận TmnCode, HashSecret).
- IPN: GET server-to-server, cần URL public HTTPS, kiểm chữ ký HMAC-SHA512, trả RspCode/Message; retry tối đa 10 lần cách 5 phút → phải idempotent. Dev local cần tunnel (ngrok – suy luận). https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html
- Chưa xác nhận được thẻ test cụ thể / giới hạn sandbox.

# Nghiên cứu cho 4 tính năng thêm (10/11/2026) – digest từ subagent web research

## Bảo trì dự đoán
- Bicing Barcelona (2024): mô hình sống còn (Cox, MTLR, Survival Forest, DeepSurv) dự đoán số ngày tới lần sửa kế tiếp của má phanh, căm, xích. Đầu vào: quãng đường/ngày, tốc độ TB, xe điện/cơ, số lần sửa khác, thời tiết. Đo RMSE, R², MAPE; DeepSurv tốt nhất (R² 0,92–0,94). https://arxiv.org/html/2404.17217v1
- RLIFE (2023): ước tuổi thọ còn lại của e-scooter chỉ từ lịch sử chuyến + thời tiết, không cần cảm biến; đo MAE/RMSE/MAPE. https://par.nsf.gov/biblio/10560392
- Dott Paris (2020) bảo trì theo luật: kiểm tra mỗi 10 chuyến và khi thay pin. https://zagdaily.com/trends/dotts-paris-e-scooter-base-is-a-next-level-tech-lair/
- Chưa xác minh: không có bài kỹ thuật bảo trì dự đoán của Lime/Bird/Voi/Tier; không có nguồn cho chu kỳ pin hay rung IMU làm đặc trưng.

## Phân loại và tóm tắt khiếu nại
- Uber COTA (KDD 2018): phân loại loại sự cố, gợi ý top-3 cho nhân viên chọn; v2 đúng 65,7%; A/B giảm ~10% thời gian xử lý, mức hài lòng không giảm. https://ar5iv.labs.arxiv.org/html/1807.01337
- ĐH Pittsburgh/US DOT (2025): 900 góp ý gán nhãn tay, 200 để kiểm thử; LLM few-shot đúng 80,2% ở nhóm lớn, 50,8% ở nhóm con; chấp nhận top-2 thì 95% / 79%. Đầu ra sai định dạng bị gắn cờ cho người kiểm. https://rosap.ntl.bts.gov/view/dot/92776/dot_92776_DS1.pdf
- Lyft dùng mô hình ngôn ngữ cho tranh chấp cước; ca phức tạp chuyển nhân viên kèm tóm tắt AI (số liệu hiệu quả do Lyft tự công bố). https://claude.com/customers/lyft
- Chưa xác minh: không có danh mục tranh chấp cước chuẩn cho micromobility.

## Phân cụm người thuê (K-means)
- Chicago (TRR 2019): 11.446 người dùng, 4 biến (số ngày dùng, khoảng hoạt động, tỉ lệ ngày thường, tỉ lệ giờ cao điểm), chuẩn hóa, chọn k bằng silhouette → 6 nhóm (commuters, utility, leisure, infrequent commuters, weekday/weekend visitors). Commuters 10% người dùng nhưng 45,58% lượt mở khóa. Tác giả nối kết quả với chính sách giá và gói. https://nics.utk.edu/wp-content/uploads/sites/46/2021/08/18-Stacy-published-paper.pdf
- Chưa xác minh: không thấy dùng elbow hay đặc trưng điểm đi–điểm đến.

## Chấm điểm phong cách lái
- Bolt Reckless Rider Score (2023): cảm biến xe bắt đi hai người, phanh gấp/trượt, va chạm, đỗ sai; chấm mỗi 5 chuyến; leo thang nhắc nhở → giới hạn 15 km/h → khóa 1 tuần. https://newmobility.news/2023/06/15/bolt-launches-reckless-rider-score-to-tackle-e-scooter-misuse/
- Tier (2023) chạy AI ngay trên module IoT (gia tốc kế, xung bánh) để bắt đi vỉa hè, đi hai người tức thời. https://zagdaily.com/tech/tier-introduces-ai-to-detect-pavement-and-tandem-riding/ ; Lime (2020) cảnh báo sau chuyến (độ chính xác do Lime tự công bố). https://venturebeat.com/2020/01/28/lime-uses-sensor-data-to-keep-scooters-off-sidewalks
- Tần số mẫu: See.Sense (Helsinki) ghi tới 800 điểm/giây để tách phanh gấp https://forumvirium.fi/en/release/new-safety-insights-from-e-scooter-data-complex-infrastructure-and-wet-weather-biggest-risks-in-helsinki/ ; phát hiện ngã tối ưu khoảng 20 Hz https://pmc.ncbi.nlm.nih.gov/articles/PMC12788221/ . Suy luận: gói 10 giây không bắt được phanh gấp; thiết bị nên lấy mẫu ≥ 20 Hz, phát hiện tại chỗ rồi gửi sự kiện.
- Riêng tư: Baltra và cộng sự (2020) cảnh báo dữ liệu xe thời gian thực đe dọa quyền riêng tư người lái. https://arxiv.org/abs/2004.09072 . Chưa tìm thấy nghiên cứu về thiên lệch của điểm lái.
