---
title: 'Nghiên cứu kỹ thuật và thực địa: KTX Green Living Hub và cảnh liên cơ sở của trang mở đầu'
type: 'technical+domain'
topic: 'KTX UEH Green Living Hub ở Cơ sở N và cách dựng cảnh liên cơ sở cho trang mở đầu 3D'
decision: 'Kịch bản và cách dựng lại trang mở đầu điện ảnh (Epic 14): thêm cảnh KTX ↔ N bằng scooter, dựng 3D KTX, đổi cách thể hiện cảnh liên cơ sở'
source: 'run (web search + đọc trang + ảnh vệ tinh), một người làm trong phiên'
status: complete
preset: 'standard'
validation: 'normal'
created: '2026-12-13'
updated: '2026-12-13'
claims_verified: 5
claims_unverified: 5
---

# Nghiên cứu: KTX Green Living Hub và cảnh liên cơ sở của trang mở đầu

**Quyết định cần phục vụ:** viết lại kịch bản và cách dựng trang mở đầu điện ảnh (Epic 14). Cụ thể: thêm cảnh đi scooter giữa KTX và Cơ sở N, dựng 3D KTX ngang chất lượng Cơ sở N, và đổi cách thể hiện cảnh di chuyển giữa các cơ sở.

## Tóm tắt

1. **KTX có thật, đang chạy, và có đủ ảnh để dựng.** Tên là UEH Green Living Hub Nguyễn Văn Linh, khoảng 1.000 chỗ, đón sinh viên từ học kỳ cuối 2026 [1][3][5]. Công trình cao 8 tầng tính cả trệt [4][5]. Ảnh mặt tiền của Tuổi Trẻ đủ rõ để dựng hình khối và mặt đứng.
2. **KTX nằm sát N1.** Đo trên ảnh vệ tinh: phía nam N1, bên kia một con rạch, nối bằng đường nội bộ có cầu nhỏ. Chim bay khoảng 180 m tới N1 và 300 m tới khối giảng đường; theo đường ước khoảng 250 m và 400–450 m [7]. Vị trí này mới có một nguồn đo, cần bạn xác nhận vì bạn biết khuôn viên.
   - Hệ quả cho kịch bản: chuyến KTX → lớp là **chuyến rất ngắn**, scooter mất khoảng 1–2 phút. Cảnh này nên kể đúng là "vài trăm mét nắng gắt, sắp trễ giờ", không thổi thành chuyến dài.
3. **Chưa có dịch vụ xe hai bánh chia sẻ nào ở Cơ sở N.** Xe buýt nội bộ nối KTX với các cơ sở nội thành [5]. UEH FLEX (xe buýt theo nhu cầu, thí điểm 26/10–31/12/2026) chỉ có 9 trạm nội thành và không có Cơ sở N [6]. Đây là khoảng trống đúng chỗ sản phẩm muốn lấp.
4. **Cảnh liên cơ sở trông low poly là do nguồn dữ liệu, không do công dựng.** Nhà trong nội thành lấy từ bản đồ vector không có chiều cao, nên đùn lên chỉ ra hộp xám.
   - Có hai đường ra: dùng mô hình chụp ảnh thật của Google [18][19], hoặc chuyển hẳn sang kiểu sa bàn có ánh sáng nướng sẵn và độ sâu trường ảnh kiểu tilt-shift, như Zippy Town [11][16][17].
   - Cả hai đều phải đổi kiến trúc hoặc kịch bản. Bạn cần chọn hướng.

Lưu ý lớn nhất: chưa xác nhận được Google có phủ 3D chụp ảnh thật ở các phường quanh A, B, N hay không. Trần miễn phí của Google là 1.000 lượt nạp mỗi tháng [18], mà kiến trúc đã chốt lại tự phục vụ bản đồ để chạy không cần mạng ngoài.

## D1. Vị trí và thời điểm

- Tên chính thức: "UEH Green Living Hub Nguyễn Văn Linh" [1]. Bài ra mắt trong Ngày hội Ký túc xá Alumni 13–14/6/2026, cựu sinh viên được ở thử một đêm [2].
- Các mốc: cổng đăng ký mở 22/7/2026 [3]; nhận phòng dự kiến từ 1/8; đón sinh viên học kỳ cuối 2026 [5].
- Địa chỉ trên báo: "cơ sở Nguyễn Văn Linh (xã Bình Hưng, TP.HCM)" [5].
- Giá phòng chỉ có từ nguồn không chính thức và hai nguồn lệch nhau: 180.000–1.725.000đ mỗi tháng [9], hay cao nhất 2,5 triệu [10]. Không nên đưa giá phòng lên trang. Không bài chính thức nào nói KTX nằm ở đâu trong khuôn viên [1][2][3][4][5].
- Định vị bằng ảnh vệ tinh Esri [7] (độ tin trung bình, chưa có nguồn thứ hai):
  - Tâm khoảng 10.70384, 106.64120. Điểm này nằm ngoài ranh khuôn viên cũ trong `catalog-n.json`.
  - Từ nút giao trước N1 có đường nội bộ đi về nam, qua cầu bắc ngang rạch, tới cửa phía bắc khu KTX. Một đường đất mới chạy về phía đông dọc rạch.
  - Xung quanh: phía nam và tây là ruộng, ao sen; phía đông là cụm chung cư 15–25 tầng [8]; sân bóng có đèn ở phía bắc.
- OSM chưa vẽ tòa KTX [8]. Ảnh flycam đang dùng cho Cơ sở N chụp trước khi có KTX, nên không dùng được để định vị.

## D2. Hình khối, mặt đứng, ảnh

- **Số tầng:** bài UEH 2025 ghi "Công trình gồm 8 tầng hiện đại", "sức chứa gần 1.200 chỗ", phòng 2–6 giường [4]. Bài này chưa gọi tên Green Living Hub. Tuổi Trẻ nhắc phòng lưu trú "tại tầng 7 và tầng 8" [5]. Hai nguồn độc lập khớp nhau ở mức 8 tầng tính cả trệt (1 trệt 7 tầng). Sức chứa thì lệch: 1.000 [1][5] so với gần 1.200 [4]. Trang mở đầu nên dùng con số 1.000.
- **Mặt bằng,** đo trên ảnh z19, 0,293 m mỗi điểm ảnh [7]:
  - Khối dài gấp bậc: một cánh chính hướng tây bắc – đông nam, một cánh lệch về đông bắc.
  - Bao ngoài khoảng 85 × 85 m theo phương chéo. Bề sâu cánh khoảng 18–20 m.
  - Mái phẳng màu hồng đất, phủ pin mặt trời, có tum thang.
- **Mặt đứng,** theo ảnh Tuổi Trẻ [5], có sẵn ở `ux-designs/.../imports/photos/ueh-n-ktx-mat-tien-01.jpg`:
  - Tầng trên: nhiều cánh gấp khúc. Khối giữa có chữ UEH màu teal trên mái. Ô cửa vuông khung trắng xen mảng ốp xám nhạt. Ban công trồng hoa giấy. Một cánh có cửa kính liền dải với lan can kính. Cánh xa nhất có sân thượng đua ra.
  - Tầng trệt: khối đế kính, ốp đá tối.
  - Phía trước: gò cỏ có bảng tên "UEH University | hub Green Living", bên trái có bậc ngồi gỗ, hàng đèn đường đôi.
- **Ảnh khác của UEH** [2]:
  - Bảng đèn neon lúc chạng vạng. Ảnh đã hậu kỳ mạnh, chỉ dùng để lấy không khí.
  - Phòng 2 giường gỗ sáng và phòng 6 giường tầng sắt trắng, bàn học dài, tủ gỗ, số phòng 634 và 314. Dùng được nếu kịch bản có cảnh mở đầu trong phòng.
- **Tiện ích:** "không gian học tập, làm việc nhóm, phòng sinh hoạt chung, phòng gym, căng tin, cửa hàng tiện lợi, hệ thống giặt sấy tự động, khu thể thao cùng nhiều mảng xanh" [5]. Không nguồn nào nói có chỗ đỗ xe đạp hay xe điện. Bãi KTX trong hệ thống sẽ là bãi ta tự đặt.

## D3. Tuyến đường, khoảng cách, phương tiện hiện có

- **Khoảng cách** (tự đo trên ảnh [7], độ tin trung bình):

  | Chặng | Chim bay | Theo đường (ước) |
  |---|---|---|
  | KTX → N1 | khoảng 183 m | khoảng 250 m |
  | KTX → giảng đường | khoảng 304 m | khoảng 400–450 m |

- Theo bảng giá đã chốt (scooter mở khóa 2.000đ, 500đ mỗi phút), chuyến 1–2 phút tốn khoảng 2.500–3.000đ. Đây là phép tính từ giá trong dự án, không phải dữ liệu nghiên cứu.
- **Phương tiện hiện có:**
  - Xe buýt nội bộ nối KTX với các cơ sở nội thành [5].
  - UEH Shuttle Bus chạy "trong và ngoài khuôn viên" [4].
  - UEH FLEX: miễn phí, Thứ Hai tới Thứ Bảy, 6:00–18:00. Chín trạm của nó (A, B, V, KTX Trần Hưng Đạo, Metro Bến Thành, C, D, E, Sacombank) không có Cơ sở N [6].
- Không nguồn nào nêu thời gian đi bộ hay đi xe từ KTX tới lớp.

## D4. Trang tham chiếu cho kể chuyện bằng cuộn 3D

- **Thiếu tham chiếu cùng ngành:** không tìm thấy trang của dịch vụ xe (micromobility) nào có cảnh di chuyển giữa các địa điểm đáng học. Các trang tìm được hoặc chỉ xoay một chiếc xe (IZZY [23]), hoặc đã cũ (Bewegen). Phải học từ các trang kể chuyện thành phố.
- **Odessis** [12]: một thành phố duy nhất, đi qua 8 chương.
  - Thanh cuộn gốc nắm trạng thái chương và URL; một giá trị làm mượt riêng điều khiển máy quay. Nhờ vậy cuộn ngược được, và mở link vào thẳng một chương được.
  - Khổ dọc có điểm đặt máy quay riêng.
  - Kiểm thử ở 8 trạm cộng 7 khung giữa, khổ 1440×900 và 390×844. Đây đúng là hai khổ dự án đang chụp.
- **Zippy Town** [11]: thành phố đồ chơi có giao thông chạy, nhường nhau ở giao lộ, và máy quay theo cuộn. Cảm giác "nhiều vật thể, sống động" đến từ xe chạy theo luật, không từ số tam giác.
- **Codrops "More Than a Portfolio"** [13]: mỗi đoạn là một cảnh riêng, có hệ hạt (cánh hoa, tàn lửa) để cảnh có chuyển động nền.
- **Convex Sea Survey** [15]: một đường cuộn tuyến tính, tiến độ gắn với tốc độ cuộn. Độ tin thấp, chưa rõ ngày.
- **Instorier** [14]: kể chuyện theo dòng thời gian, mỗi chặng một lớp cảnh (bề mặt, hố, hang, ảnh 360). Mẫu này hợp với việc chuyển thang đo: từ thành phố xuống khuôn viên rồi vào phòng. Bài nặng tính quảng bá công cụ.

## D5. Kỹ thuật để cảnh dày và không low poly

- **Ánh sáng nướng sẵn:** ánh sáng, bóng và ánh nảy được tính một lần trong Blender Cycles, lưu vào texture, rồi trình duyệt hiển thị bằng vật liệu unlit [16][17]. Zippy Town nướng hai bộ ngày và đêm rồi trộn bằng shader, nên đổi ngày đêm gần như không tốn gì lúc chạy. Họ còn nướng mẫu sáng dọc đường để xe sáng lên dưới đèn [11].
- **Độ sâu trường ảnh kiểu tilt-shift:** chuỗi hậu kỳ BokehPass → SMAA → tone mapping AgX cho cảm giác sa bàn thu nhỏ [11]. Kiểu này hợp để thể hiện quãng đường dài mà không cần dựng chi tiết cả thành phố.
- **Gánh vật thể dày:** dùng instancing để gom khối, cột, mảnh vụn thành một draw call; texture KTX2/Basis; nén Draco; cắt bỏ vật ngoài khung nhìn; render lớp không khí ở độ phân giải thấp [13]. Zippy Town nén gói tải từ khoảng 25 MB xuống khoảng 5 MB [11]. Trần hiện tại của dự án là 4 MiB GLB cho trang mở đầu.
- **Mô hình chụp ảnh thật của Google:**
  - Nạp được vào three.js và R3F qua `3d-tiles-renderer` (NASA-AMMOS), xác thực bằng `GoogleCloudAuthPlugin` [19].
  - Giá: SKU Enterprise, miễn phí 1.000 lượt mỗi tháng (tính theo lần nạp gốc), sau đó từ 6 USD mỗi 1.000 lượt [18].
  - Chưa rõ phạm vi phủ ở TP.HCM [18].
  - Phải có mạng, phải ghi nguồn Google, không được lưu đệm. Ba điều này trái với hướng tự phục vụ bản đồ đã chốt ở cổng kiến trúc.
- **Dữ liệu nhà mở (Overture):** phủ toàn cầu, nhưng nhiều khung nhà sinh bằng máy học, còn chiều cao chủ yếu từ lidar Mỹ [22]. Ở TP.HCM nhiều khả năng thiếu chiều cao, nên không giải được bệnh hộp xám.
- **Nâng cấp mô hình xe đạp và xe đạp điện:**
  - Sketchfab có "E-Bike CONCEPT" giấy phép CC-BY, 26,3 nghìn tam giác [20], và "Carbon Frame Bike" giấy phép CC-BY-SA, 115 nghìn tam giác, có glTF [21].
  - Mô hình trả phí (CGTrader, TurboSquid) chi tiết hơn nhưng tốn tiền.
  - Chưa kiểm mô hình nào khớp kiểu "xe đạp điện" ở Việt Nam. Ở đây đó thường là xe gầm thấp kiểu xe máy, có bàn đạp.

## Điều chỉ thấy khi ghép các phần

- **Hai cảnh có hai thang đo khác hẳn:**
  - Cảnh KTX ↔ N ở thang đi bộ: vài trăm mét, có ảnh thật, dựng chi tiết được như Cơ sở N.
  - Cảnh N ↔ B ↔ A ở thang thành phố: 8,2 km và 4,4 km, không có dữ liệu nhà tốt.

  Dồn cả hai vào một cách thể hiện là lý do cảnh cuối "không ra thông điệp". Thang đi bộ nên kể bằng cảnh đời thường dày vật thể. Thang thành phố nên kể bằng một ẩn dụ khác: sa bàn tilt-shift, hoặc so sánh thời gian.
- **Khoảng trống sản phẩm là có thật:** UEH vừa mở KTX 1.000 chỗ sát N1, chỉ có xe buýt nối với nội thành [5][6], và chưa có gì cho vài trăm mét bên trong khuôn viên. Cảnh KTX là bằng chứng mạnh nhất cho lý do sản phẩm tồn tại. Nó đáng là cảnh mở đầu, không phải cảnh phụ.

## Đề xuất

1. **Thêm bãi xe KTX vào PRD, IA và seed,** và kể cảnh KTX → giảng đường như một chuyến 1–2 phút có số liệu thật. Đưa vào `bmad-correct-course`, vì việc này đảo quyết định D3 ở cổng 1. Cơ sở: [1][3][5] (cao), vị trí [7] (trung bình).
2. **Dựng KTX theo ảnh Tuổi Trẻ và ảnh vệ tinh z19,** cùng quy trình đã dùng cho Cơ sở N. Mở rộng ranh khuôn viên trong `catalog-n.json` về phía nam để gồm cả rạch, cầu và KTX. Cơ sở: [5][7] (trung bình).
3. **Cảnh liên cơ sở: chọn một trong hai hướng** ở bước UX. Mỗi hướng một bản thử 1–2 cảnh để bạn chọn:
   - (a) sa bàn tilt-shift có ánh sáng nướng: chỉ dựng chi tiết A, B, N và KTX, nén quãng đường lại [11][16][17];
   - (b) Google 3D chụp ảnh thật, nếu phạm vi phủ đạt và bạn chấp nhận cần mạng, giới hạn 1.000 lượt mỗi tháng và đổi kiến trúc [18][19].

   Tôi nghiêng về (a): giữ được kiến trúc tự phục vụ, chạy được khi trình mà mạng yếu, và kiểm soát được thẩm mỹ. Độ tin trung bình.
4. **Áp mẫu Odessis cho máy quay:** thanh cuộn gốc nắm chương, máy quay làm mượt riêng, có điểm đặt riêng cho khổ dọc [12]. Dự án đã có rig theo cuộn nên thay đổi nhỏ.
5. **Tạo độ dày vật thể bằng hoạt động:** sinh viên đi bộ, xe buýt nội bộ, xe khác đang chạy, hệ hạt lá rơi. Dùng instancing và KTX2 để giữ trần 4 MiB [11][13].
6. **Mô hình xe đạp và xe đạp điện:** trước khi chọn nguồn, cần bạn chốt kiểu xe đạp điện (kiểu Việt Nam hay kiểu châu Âu). Ứng viên CC-BY và CC-BY-SA ở [20][21], hoặc mua.

## Câu hỏi còn mở

- **Vị trí KTX** cần nguồn thứ hai. Bạn xác nhận giúp: KTX có đúng nằm phía nam N1, đi qua cầu nhỏ không?
- **Tuyến thật KTX → giảng đường:** có cổng hay lối tắt nào không? Ảnh vệ tinh chỉ thấy đường nội bộ.
- **Google 3D chụp ảnh thật có phủ quanh A, B, N không:** phải mở trang coverage hoặc Google Earth để xem.
- **Ngày chụp ảnh vệ tinh Esri:** dịch vụ metadata không trả.
- **Thầy góp ý nguyên văn những gì:** chưa có. Cần có trước bước Correct Course.

## Nguồn

| # | Hỗ trợ cho | Nơi đăng | Ngày đăng | Ngày truy cập | Độ tin |
|---|---|---|---|---|---|
| [1] | Tên, mô hình, vận hành cuối 2026 | [ueh.edu.vn bài 77192](https://www.ueh.edu.vn/cuoc-song-ueh/tin-tuc/dai-hoc-kinh-te-thanh-pho-ho-chi-minh-trien-khai-green-living-hub-nguyen-van-linh-8211-mo-hinh-ky-tuc-xa-the-he-moi-kien-tao-phong-cach-song-xanh-77192) | 2026-05-28 | 2026-12-13 | cao |
| [2] | Ra mắt ở Ngày hội Alumni; ảnh bảng đèn và phòng | [ueh.edu.vn bài 77309](https://www.ueh.edu.vn/cuoc-song-ueh/tin-tuc/dong-hanh-cung-green-living-hub-nguyen-van-linh-khong-gian-song-the-he-moi-77309) | 2026-06-05 | 2026-12-13 | cao |
| [3] | Mở cổng đăng ký 22/7/2026 | [ueh.edu.vn bài 77681](https://www.ueh.edu.vn/cuoc-song-ueh/tin-tuc/ueh-chinh-thuc-mo-cong-dang-ky-noi-tru-green-living-hub-nguyen-van-linh-cho-cac-green-citizens-thuc-thu-dau-tien-77681) | 2026-07-22 | 2026-12-13 | cao |
| [4] | Cơ sở N 11,1 ha; KTX 8 tầng, gần 1.200 chỗ; Shuttle Bus | [ueh.edu.vn bài 74804](https://ueh.edu.vn/cuoc-song-ueh/tin-tuc/co-so-nguyen-van-linh-khong-gian-hoc-tap-xanh-thong-minh-va-quoc-te-cua-ueh-74804) | 2025-09-13 | 2026-12-13 | trung bình |
| [5] | 1.000 chỗ, tầng 7–8, tiện ích, nhận phòng 1/8, xe buýt nội bộ; ảnh mặt tiền | [Tuổi Trẻ Online](https://tuoitre.vn/dai-hoc-kinh-te-tphcm-mo-cong-dang-ky-noi-tru-ky-tuc-xa-the-he-moi-10026072710170426.htm) | 2026-07-27 | 2026-12-13 | cao |
| [6] | UEH FLEX, 9 trạm không có Cơ sở N | [ueh.edu.vn bài 79176](https://www.ueh.edu.vn/cuoc-song-ueh/tin-tuc/ueh-flex-giai-phap-di-chuyen-linh-hoat-mo-rong-ket-noi-giao-thong-xanh-tai-ueh-79176) | 2026-10-25 | 2026-12-13 | cao |
| [7] | Vị trí, mặt bằng, khoảng cách KTX (tự đo) | [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) | không rõ | 2026-12-13 | trung bình |
| [8] | KTX chưa có trên OSM; chung cư lân cận | [OpenStreetMap qua Overpass](https://overpass-api.de/) | 2026-12-13 | 2026-12-13 | trung bình |
| [9] | Giá phòng, 4 KTX của UEH | [MoMo blog](https://www.momo.vn/sinh-vien/blog/cam-nang-ky-tuc-xa-ueh-chi-tiet-gia-phong-va-cach-dang-ky-5034) | 2026 | 2026-12-13 | thấp |
| [10] | Giá cao nhất 2,5 triệu (đăng lại) | [voz.vn](https://voz.vn/p/43105574/) | 2026 | 2026-12-13 | thấp |
| [11] | Lightmap ngày đêm, giao thông, tilt-shift, 25→5 MB | [three.js forum: Zippy Town](https://discourse.threejs.org/t/title-zippy-town-a-toy-city-with-live-traffic-day-night-lighting-and-a-scroll-driven-camera/94955) | 2026-10-02 | 2026-12-13 | trung bình |
| [12] | Một thành phố 8 chương, cuộn ngược được, máy quay khổ dọc | [three.js forum: Odessis](https://discourse.threejs.org/t/odessis-one-reversible-three-js-city-across-eight-chapters/93981) | 2026-09-02 | 2026-12-13 | trung bình |
| [13] | Instancing, KTX2, Draco, cắt khung nhìn, hệ hạt | [Codrops: More Than a Portfolio](https://tympanus.net/codrops/2026/04/28/more-than-a-portfolio-building-a-scroll-driven-3d-world-with-something-to-say/) | 2026-04-28 | 2026-12-13 | trung bình |
| [14] | Kể chuyện theo dòng thời gian và lớp cảnh | [Codrops: Interactive Storytelling](https://tympanus.net/codrops/2026/04/20/interactive-storytelling-for-the-web-building-immersive-stories-with-timelines-3d-and-layered-scenes/) | 2026-04-20 | 2026-12-13 | thấp |
| [15] | Đường cuộn tuyến tính theo tốc độ cuộn | [Webby: Convex Sea Survey](https://www.webbyawards.com/crafted-with-code/blue-marine-foundation-convex-sea-survey/) | ~2024 | 2026-12-13 | thấp |
| [16] | Nướng ánh sáng cho three.js | [Maverick Frame](https://maverickframe.com/blog/baked-lighting-three-js/) | không rõ | 2026-12-13 | trung bình |
| [17] | Quy trình nướng trong Blender → WebGL | [Three.js Journey](https://www.threejs-journey.com/lessons/creating-a-scene-in-blender) | không rõ | 2026-12-13 | trung bình |
| [18] | Giá và trần miễn phí 3D Tiles; trang phạm vi phủ | [Google Map Tiles API: Usage and Billing](https://developers.google.com/maps/documentation/tile/usage-and-billing) | không rõ | 2026-12-13 | trung bình |
| [19] | 3d-tiles-renderer cho three.js, GoogleCloudAuthPlugin | [GitHub NASA-AMMOS/3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS) | không rõ | 2026-12-13 | trung bình |
| [20] | E-Bike CONCEPT CC-BY 26,3k tam giác | [Sketchfab](https://sketchfab.com/3d-models/e-bike-concept-fa6a8586b90b46f1ad8afc8073685086) | không rõ | 2026-12-13 | trung bình |
| [21] | Carbon Frame Bike CC-BY-SA 115k tam giác | [Sketchfab](https://www.sketchfab.com/3d-models/carbon-frame-bike-398999b3360b4e6997a9aae253d6acbd) | không rõ | 2026-12-13 | trung bình |
| [22] | Overture buildings: phủ toàn cầu, chiều cao chủ yếu từ lidar Mỹ | [Overture docs: buildings](https://docs.overturemaps.org/guides/buildings) | không rõ | 2026-12-13 | trung bình |
| [23] | IZZY: trang scooter Three.js + GSAP (portfolio) | [Contra](https://contra.com/p/lP6kq72U-izzy-3-d-product-experience-website) | không rõ | 2026-12-13 | thấp |

## Bản đồ hết hạn

Bảng dưới do `recon_kit.py staleness` tính.

| Thông tin | Loại | Kiểm lại |
|---|---|---|
| Giá và trần miễn phí Google 3D Tiles | giá | **đã quá hạn** (trang giá không ghi ngày): kiểm trên trang giá Google trước khi chọn hướng (b) |
| UEH FLEX 9 trạm, thí điểm tới 31/12/2026 | phương tiện | 2026-12-25 |
| Vận hành và quy mô KTX | mốc thời gian | 2027-01-27 |
| Kỹ thuật Zippy Town, Odessis | kỹ thuật | 2027-10-02 |
| Vị trí KTX (ảnh Esri) | vị trí | 2027-12-13 |
| Mẫu máy quay cuộn ngược được | mẫu thiết kế | 2028-09-02 |

Mục hết hạn sớm nhất là giá Google: phải kiểm lại ngay nếu chọn hướng (b).
