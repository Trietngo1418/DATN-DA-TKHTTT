# Epic 14 Context: Trang mở đầu điện ảnh

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Khách chưa đăng nhập mở `/` và cuộn qua một cú máy liền bảy nhịp trên cùng chiếc scooter N-05. Phim mở bằng bản đồ trong màn hình điện thoại, đi một chuyến từ Bãi giảng đường vòng quanh quảng trường chữ UEH tới Bãi tòa N1 (cước ví dụ: ước tính 3.500đ, giữa đường 2.900đ, chốt 3.500đ), rồi kết bằng bản đồ xe thật bấm được, có số liệu backend và nút đăng nhập để thuê xe. Đây là mặt ngoài của PWA và là phần người làm đồ án muốn khoe ở buổi trình giao diện thứ Tư 2/12/2026. Người làm đồ án dặn "ráng làm model 3D cinematic và polish nhất có thể", nên công sức dồn vào mô hình, ánh sáng và máy quay. Cảnh dựng tiếp trên mô hình và cảnh Cơ sở N của Epic 13. Trang mở đầu bản tĩnh (story 4.3) là đường lùi khi máy không có WebGL. Epic này không mang FR mới ngoài mặt ngoài của FR-06, nên khi trễ tiến độ thì thu gọn Epic 14 trước, giữ trang tĩnh.

## Stories

- Story 14.1: Spike WebGPU tối đa 2 ngày cho cảnh xe trong studio
- Story 14.2: Mô hình điện thoại và nền studio
- Story 14.3: Mặt nổi A–B–N, dải tuyến và chấm loại xe
- Story 14.4: Máy quay điều khiển bằng cuộn và khung bảy nhịp
- Story 14.5: Nhịp 0 tới 2b: mở trang, tìm xe, mở khóa, điểm đến
- Story 14.6: Nhịp 3 và 4: đang đi và trả xe
- Story 14.7: Nhịp 5a tới 6: toàn cảnh, ba loại xe và hạ cánh vào bản đồ thật
- Story 14.8: Khổ dọc 390, đường lùi, hiệu năng và phần cuộn thường

## Requirements & Constraints

- Khách xem được bản đồ xe và Bảng giá khi chưa đăng nhập. Nhịp 6 là bản đồ MapLibre bấm được, lấy số thật từ `GET /api/v1/public/map` (Xe cho thuê được, Bãi xe, quãng còn đi được) và `GET /api/v1/public/tariffs`. Không chép số từ màn mẫu, kể cả nhãn "Còn 26 xe ở Cơ sở N" (26 là số mẫu). Bấm chấm xe thì mở thẻ xe như bản đồ của app. Mọi nút thuê dẫn sang đăng nhập.
- Khung cuối nhịp 6 phải trùng từng điểm với lớp MapLibre, sai lệch dưới vài pixel ở 1440.
- Hai khổ chuẩn: 1440 ngang và 390 dọc. Không tràn ngang ở cả hai khổ, chữ nhỏ nhất 11px, vùng chạm trên điện thoại từ 44px.
- Không có WebGL thì vẫn đủ tiêu đề, câu phụ và nút trên nền tĩnh. Phải kiểm bằng công cụ tắt WebGL trên bản dựng thật.
- Bật giảm chuyển động thì máy nhảy thẳng tới nhịp gần vị trí cuộn nhất, không trượt.
- Trang khai báo `lang="vi"`. Thứ tự Tab theo thứ tự đọc, vòng sáng tập trung thấy rõ.
- Chữ trên trang:
  - Mọi chuỗi qua `lint-copy.mjs`. Không "chúng tôi", không emoji, không từ nội bộ ("máy quay", "panel", mã FR).
  - Tiêu đề nói lý do, không kể bước, dài tối đa khoảng 7 tiếng. Câu phụ một tới hai câu.
  - Cả trang chỉ có một câu hai vế, là tiêu đề nhịp 3. Mỗi chuyện tiền xuất hiện một lần.
  - Giá luôn ghi "giá ví dụ". Trên trang mở đầu dùng chữ "trả xe".
- Chữ đã duyệt (cổng 1 qua ngày 28/11/2026):
  - **Nhịp 0:**
    - Tiêu đề "Mở khóa từ 500đ".
    - Câu phụ "Thuê scooter điện, xe đạp điện hay xe đạp ngay trong trường. Quét QR trên xe để đi, trả ở bãi gần lớp."
    - Nhãn bạc hà "Còn … xe ở Cơ sở N".
    - Nút chính "Xem bản đồ xe", nút viền "Đăng nhập".
  - **Nhịp 1:** tiêu đề "Không thuê nhầm xe sắp hết pin.", câu phụ "Xe điện dưới 20% pin không hiện trên bản đồ, kể cả khi đang đứng ngay trong bãi.", thẻ "24 km còn đi được · pin 82%".
  - **Nhịp 2a:** tiêu đề "Mã QR mờ vẫn mở được xe.", câu phụ "Không quét được thì nhập mã in trên xe. Ví cần có từ 10.000đ mới mở khóa được."
  - **Nhịp 2b:** không có tiêu đề. Thẻ "Ước tính tới Bãi tòa N1 · 3.500đ · 0,5 km · 2 phút" và nút chữ "Bỏ qua, chọn sau".
  - **Nhịp 3:** tiêu đề "Đi tới đâu biết tiền tới đó", câu phụ "Đi theo đường app vẽ tới đúng bãi đã chọn thì km tính theo đường đó. GPS có nhảy giữa chừng cũng không cộng thêm km nào." Số "2.900đ · 01:12 · 0,3 km" đếm theo cuộn.
  - **Nhịp 4:** tiêu đề "Trả ở bãi nào cũng được.", câu phụ "Ảnh trả xe cần thấy xe dựng ngay ngắn trong bãi. Số tiền ngừng tăng từ lúc xe khóa." Thẻ "Cước chốt 3.500đ · 0,5 km theo đường app vẽ · 2 phút tính thật · Điểm lái 92".
  - **Nhịp 5a:** không có tiêu đề, chỉ nhãn "Đi cơ sở B".
  - **Nhịp 5b:** tiêu đề "Đi xe sang tận cơ sở B.", câu phụ "Quãng này đi xe đạp điện, mở khóa phải kèm một ảnh bạn đang đội mũ bảo hiểm." Nhãn "Scooter điện: trong khuôn viên · Xe đạp điện: chừng 35 phút · Xe đạp: chừng 20 phút".
  - **Nhịp 6:** tiêu đề "Bãi nào còn xe", bảng giá "giá ví dụ" ba Loại xe, nút "Đăng nhập để thuê xe".
- Số trên thẻ và số đếm là số minh họa đã chốt, không tính từ hình học. Campus dựng đúng tỉ lệ nên tuyến thật chỉ chừng 0,3 km.
- Phần cuộn thường sau nhịp 6 gồm bảng giá chi tiết, câu hỏi thường gặp và chân trang. Chân trang ghi số liệu và hình chỉ để minh họa, kèm nguồn ảnh từ `imports/photos/credits.json`.
- Không làm âm thanh.
- Hiệu năng:
  - DPR tối đa 1,5. Làm nóng shader bằng `compileAsync`.
  - Tổng GLB tải ở trang mở đầu không quá 4 MB (hiện khoảng 2,95 MB) vì GLB và PMTiles tải qua tunnel ngrok miễn phí.
  - Đo FPS và thời gian tải trên laptop demo và trên điện thoại tầm trung.
- Mọi story có giao diện chỉ đóng khi giám đốc thẩm mỹ duyệt trên bản chạy thật. Hình đối chiếu:
  - `mockups/storyboard.html`: khung từng nhịp, đường máy nhìn từ trên xuống, bảng mô hình, ghi chú "Khung dọc 390".
  - `mockups/landing-desktop.html`: nhịp 0, 3 và 6 ở khổ 1440.
  - Bản thử khối xám đã duyệt `.working/landing/v4.html`, mã nguồn ở `src/v4/`.

## Technical Decisions

- **Stack ghim:** three 0.187.0 đúng bản, @react-three/fiber 9.8.2, drei 10.7.9, @react-three/postprocessing 3.2.2, zustand 5.1.0, maplibre-gl 6.20.0, Motion 14.14.0 (chuyển động của lớp HTML). Không dùng R3F 10, không dùng Theatre.js.
- **Trình vẽ:** `WebGLRenderer` với SMAA và N8AO. `WebGPURenderer` chỉ được bật cho trang mở đầu khi spike 14.1 đạt đủ bốn tiêu chí: ≥ 50 FPS trên Chrome của laptop demo, TRAA hết nhấp nháy cạnh, khởi tạo dưới 2 giây, và tự lùi về WebGL đúng khi tắt WebGPU. Spike 14.1 đã dời sang sau thứ Tư, nên đợt E–G dựng trên WebGL.
- **Chỗ đặt mã:** route `web/src/routes/landing` (cây `/`, tải lười). Máy quay và các nhịp nằm ở `web/src/three/landing/`. Mô hình điện thoại, studio và mặt nổi sinh trong `tools/models` ra `web/public/models/`; trình duyệt chỉ tải GLB.
- **State của cảnh:** dùng một store Zustand. Tiến độ máy và các tham số hoạt cảnh tính mỗi khung trong `useFrame` và ghi ra ngoài React, không gọi `setState` theo từng khung.
- **Máy quay:**
  - Là cặp `CatmullRomCurve3` (vị trí và điểm nhìn) tự viết, đọc tiến độ cuộn 0–1 lấy từ thanh cuộn thật.
  - Tiến độ đã làm mượt chỉ dùng cho hình. Điều hướng, liên kết và trợ năng dùng tiến độ chính xác.
  - Bản thử v4 nội suy một véc-tơ quỹ đạo 10 chiều (điểm nhìn, hướng, góc chúc, lăn, log khoảng lùi, log tiêu cự, dịch ống kính). Khi chuyển sang cặp spline thì giữ đúng khung đứng yên và tiêu cự của v4.
  - v4 đổi tiêu cự sang trường nhìn theo phim 35 mm: cạnh 24 mm là chiều dọc ở khổ ngang, khổ dọc giữ góc ngang. Chủ thể được dịch lệch khung bằng dịch ống kính để chừa chỗ cho chữ.
  - Khoảng nhìn gần và xa đặt theo độ cao của máy.
- **Một phép quy đổi tọa độ:** dùng `geoToScene` ở `web/src/three/geo.ts` cho cảnh, mặt nổi, căn nhịp 6 với MapLibre và cho script mô hình.
  - Bản thử v4 coi 1 điểm ảnh của ảnh flycam là 1 m, tức to hơn thật khoảng 1,7 lần. Campus thật dựng đúng tỉ lệ qua `planToScene` (`tools/models/src/campus/plan.ts`).
  - Vì vậy tọa độ và khoảng lùi của v4 ở tầm campus phải đổi qua `planToScene`. Ví dụ: 5a của v4 cao khoảng 200 m, đổi ra thật chừng 120 m, khớp bảng phân cảnh. Độ cao theo người (1,6 m, 1,1 m, 4 m) giữ nguyên.
  - Bãi tòa N1 đã dời sang vỉa hè đối diện bậc thang N1, nên lấy vị trí bãi và ô đỗ từ dữ liệu nạp sẵn, không lấy từ v4.
  - Chỉ được phóng to vật thể và chi tiết, không giãn tọa độ.
- **Chữ trên cảnh:** là HTML đè, không dùng `Text` của drei, không khung, không kính mờ. Mẹo của v4: màn mờ vẽ sẵn thành ảnh canvas nhỏ rồi kéo giãn bằng CSS thay cho `linear-gradient` cỡ lớn, vì gradient lớn làm giật 60–90 ms ở lần chữ hiện đầu. v4 cũng nạp xong phông trước khi dựng.
- **Mô hình:**
  - Scooter N-05 là GLB của đợt D, dựng từ STEP SolidWorks của nhóm. Không vẽ lại, chỉ dùng các nút có tên (khóa bánh, dải đèn, nhãn QR, giá kẹp điện thoại).
  - Điện thoại, studio, mặt nổi, xe đạp điện và xe đạp dựng bằng code.
  - Chất lượng giữ chuẩn của Epic 13: vát cạnh, vật liệu vật lý có vân, ánh sáng có hướng, bóng mềm, không low-poly.
  - Texture chữ vẽ gấp đôi độ phân giải, anisotropy 16, ít khối chữ và cỡ rất lớn. Chụp ảnh ở 1440 và tự đọc trước khi đưa xem.
  - Phải tránh các lỗi đã gặp: z-fighting, bóng nhấp nháy khi máy nhích, giật khi vật mới hiện vì shader chưa làm nóng.

## UX & Interaction Patterns

- **Mạch phim:**
  - Hướng A "Một cú máy liền", không cắt cảnh. Máy đi từ ngôi ba sang ngôi nhất (nhịp 3, từ ghi đông) rồi về ngôi ba.
  - Mỗi nhịp một ý và nhiều nhất một con số lớn. Trang sáng, không nền tối.
  - Giữa hai nhịp máy đi nhanh, tới nhịp thì chậm lại và đứng yên đủ lâu để đọc. Cuộn ngược thì phim chạy ngược về nhịp 0.
- **Thước cuộn của v4 (đoạn đứng yên, tính theo tiến độ):**

  | Nhịp | Đoạn đứng yên |
  | --- | --- |
  | 0 | 0–0,06 |
  | 1 | 0,13–0,19 |
  | 2a | 0,25–0,29 |
  | 2b | 0,31–0,35 |
  | 3 | 0,41–0,63 (xe chạy từ 0,41 tới 0,645) |
  | 4 | 0,68–0,77 |
  | 5a | 0,82–0,85 |
  | 5b | 0,88–0,92 |
  | 6 | 0,97–1 |

  - Rãnh cuộn cao 1500vh.
  - Tiến độ hình bám theo tiến độ cuộn với hệ số `1 − e^(−5,5·dt)`, trần 0,75 mỗi giây.
  - Trong nhịp 3 chuyến đi không ngắn hơn khoảng 8 giây dù cuộn mạnh: xe có trần tốc độ và giảm rung.
  - Khi giảm chuyển động, máy nhảy tới giữa đoạn đứng yên; nhịp 3 dùng khung đại diện ở 0,565.
- **Máy theo từng nhịp.** Bốn chỗ bản thử v4 khác bảng phân cảnh đã được duyệt theo v4 (ghi rõ ở từng nhịp).
  - **0:** đứng yên tới khi cuộn. Rồi đẩy thẳng vào chấm sáng trên màn điện thoại, 50 → 24 mm, đi xuyên mặt kính, tiêu cự mở dần lúc qua kính. Chấm sáng đặt đúng Bãi giảng đường và chính là chiếc N-05 của nhịp 1. Điện thoại nghiêng nhẹ, lệch phải, chữ ở nửa trái.
  - **0 → 1:**
    - Mép điện thoại trượt khỏi khung.
    - Bản đồ phẳng dựng lên thành Cơ sở N: khối nhà mọc lên, nét đường thành đường thật, chấm sáng thành N-05.
    - Thứ tự trong v4: giao diện trên màn mờ trước, nền studio dâng lên thành mặt đất, thân máy lún khỏi khung, bản đồ trên màn mờ đi để lộ campus 3D đang mọc lên.
  - **1:**
    - Cẩu xuống ngang mắt 1,6 m, 35 mm, xoay nhẹ sang phải cho mặt bắc giảng đường vào hậu cảnh.
    - Dừng khi N-05 ở giữa khung, thẻ xe bên phải.
    - Hàng xe phía sau cách khoảng 8 m, có xe đạp điện và xe đạp. Xe dưới 20% pin vẫn đứng trong bãi nhưng không có chấm.
  - **1 → 2a:** dolly vào hộp pin, hậu cảnh mờ dần, thẻ xe thu nhỏ bám vào cạnh hộp pin.
  - **2a:** 65 mm, đứng yên khi khung quét khớp mã QR. Điện thoại bay vào, không có tay. Dải đèn đổi từ đỏ sang bạc hà.
  - **2b:**
    - Lùi nửa bước, hạ thấp, kéo nét từ hộp pin ra mặt đường. Bảng phân cảnh ghi 35 mm; v4 dùng 26 mm và v4 là bản đã duyệt.
    - Khóa bánh nhấc lên. Tuyến vẽ dần trên đường. Cước ước tính là con số lớn của nhịp.
  - **2 → 3:** lướt dọc thân xe lên ghi đông rồi quay về phía trước; điện thoại bay vào giá kẹp.
  - **3:**
    - Góc ghi đông 24 mm, cao 1,1 m, lắc rất nhẹ. Điện thoại trên giá hiện màn chuyến.
    - Quảng trường chữ UEH ở bên trái, tòa N1 lớn dần phía trước, dải tuyến chạy dưới bánh. Tới khúc cua cuối, N1 vào giữa khung thì máy chậm lại.
    - Chữ đặt bên trái, có màn mờ.
  - **3 → 4:** tới đầu Bãi tòa N1 xe giảm tốc. Máy nhấc khỏi ghi đông, vòng ra sau lưng xe; điện thoại rời giá bay lên làm khung chụp.
  - **4:**
    - Góc cao khoảng 4 m, 35 mm, chúc khoảng 35°. Hướng nhìn từ đông nam theo v4.
    - Đây là nhịp đứng yên lâu nhất trang. Khung chụp bốn góc áp xuống ô, rồi ô sáng bạc hà, rồi cước chốt hiện lần lượt.
    - Khóa hạ, đèn bạc hà dịu.
  - **4 → 5:** cẩu thẳng lên. Ô đỗ thu thành một chấm sáng; cả Cơ sở N hiện ra với nhiều xe.
  - **5a:**
    - Cẩu lên khoảng 120 m tính theo tỉ lệ thật, quay dần về hướng bắc rồi đứng yên.
    - Bố cục: giảng đường bên trái, N1 bên phải, sân thể thao phía sau.
    - Một xe đạp điện rời bãi ra cổng rẽ ra đại lộ. Có viền đứt vùng scooter quanh Cơ sở N.
  - **5b:** bám dải tuyến xe đạp điện, kéo lùi tới tầm thành phố nhìn từ phía nam lên, 35 → 50 mm.
  - **5 → 6:**
    - Máy chúc dần tới thẳng đứng. Khối nhà và mặt nổi lún thành mặt phẳng, làm ngược nhịp 0 bằng cách kéo trục đứng về 0.
    - Chuyển sang chiếu song song; v4 làm bằng cách thu hẹp trường nhìn kiểu dolly zoom.
    - Giao diện bản đồ trượt vào từ mép trái.
  - **6:**
    - Máy hạ ở tầm thành phố để khép vòng với nhịp 5. Khi giao diện trượt vào, bản đồ sà xuống Cơ sở N (cơ sở chọn mặc định), để bảng "Bãi nào còn xe" có ba bãi thật.
    - Bảng nằm bên trái, bản đồ chiếm phần còn lại. Từ đây cuộn là cuộn trang thường.
- **Điện thoại (14.2):**
  - Một mô hình mức cao nhất dùng cho nhịp 0, 2, 3, 4: vỏ kim loại bo và vát cạnh, kính phản chiếu, đảo camera, nút bên. Theo mockup, tỉ lệ bo thân trên bo màn là 54 trên 43.
  - Ở nhịp 0 và 2, điện thoại chiếm gần nửa khung. Màn hình là texture vẽ gấp đôi, đổi theo nhịp:
    - Nhịp 0: bản đồ của Khách.
    - Nhịp 2a: quét QR ("Quét QR trên xe", lối "Nhập mã xe", "Đã mở khóa").
    - Nhịp 3: màn chuyến ("Đang đi · N-05", "Đúng tuyến", cước tạm tính).
    - Nhịp 4: khung chụp.
  - Chữ trên màn phải đọc được khi máy đẩy vào 24 mm.
  - Màn của nhịp 0 là màn của Khách: không ảnh đại diện, chuông hay số dư; nút đáy là "Đăng nhập"; thẻ xe ghi "Pin 82% · 40 m".
  - Bản thử v4 đặt một điện thoại khổng lồ ở nhịp 0, màn hình trùng mặt bằng Cơ sở N, thân đặt trên nền studio. Bản đồ trên màn là dạng phẳng chung hình học với campus.
  - Nhịp 2–4 dùng điện thoại cỡ thật, khoảng 74,5 × 155,5 × 8,2 mm.
- **Nền studio (14.2):**
  - Mặt cong xám ấm, nắng có hướng, bóng mềm dưới máy.
  - Ánh sáng studio theo chuẩn Epic 13: HDRI cộng 2–3 đèn tấm, tách cường độ chiếu sáng môi trường khỏi cường độ phông.
  - Studio và campus nằm chung một cú máy nên tone mapping phải nhất quán. Studio của đợt D đang dùng Neutral, cảnh ngoài trời dùng ACES; cần chốt một cách.
  - Không để vật thể đứng một mình trên nền sáng trống. Scooter N-05 cũng phải đẹp trong studio này, vì đó là cảnh của spike 14.1.
- **Mặt nổi A–B–N, dải tuyến, chấm (14.3):**
  - Mặt nổi gồm lưới đường OSM nổi nhẹ, kênh, và ba Cơ sở nổi khối có tòa nhận ra được. Mặt nổi chung hình học với bản đồ 2D của nhịp 6.
  - Khi máy đi từ 120 m lên vài km thì đổi mức chi tiết và có sương xa.
  - Dải tuyến vẽ dần theo một tham số tiến độ:
    - Tuyến N-05 chạy dưới bánh ở nhịp 3.
    - Tuyến xe đạp điện từ N sang B và tuyến xe đạp từ B sang A đi theo hướng thật lấy từ OSM. N tới B khoảng 10 km, nhưng không ghi số này lên cảnh.
  - Chấm tròn teal là scooter điện, tam giác mực là xe đạp điện, vuông xám là xe đạp. Chấm luôn quay về phía máy. Chấm nổi trên từng xe thật ở nhịp 1.
  - Chú giải vùng ghi "Scooter chạy trong vạch".
  - Trên cảnh chỉ giữ ba nhãn loại xe và ba tên cơ sở; thêm nhãn là rối.
- **Lớp HTML đè (14.4):**
  - Bộ đếm nhịp dùng chữ mono, dạng "số nhịp + 1 / 07 · tên", ví dụ "01 / 07", "04 / 07 · Đang đi", "07 / 07 · Bản đồ xe".
  - Chữ đặt ở vùng máy chừa sẵn: nửa trái ở khổ ngang, mép trên ở khổ dọc. Màn mờ màu nền phủ từ đúng mép đó, cộng quầng sáng quanh chữ phụ.
  - Thẻ nổi (ví dụ thẻ "24 km") là thẻ trắng đặc `card` có đường dẫn tới vật.
  - Chữ display in hoa chỉ cho câu tối đa khoảng 6 tiếng, cao dòng từ 0,93 trở lên, chữ "đ" luôn viết thường. Cỡ chữ:
    - Nhịp 0 ở 1440: 150px.
    - Tiêu đề các nhịp khác: 104–112px.
    - Số tiền: 76px.
    - Tiêu đề bảng nhịp 6: 56px; bảng lớn bo 32px.
  - Mỗi khung chỉ có một nút tô đầy.
  - Thanh trên:
    - Ở nhịp 0 và 6 là viên thuốc trắng bo 48px, cách mép 32px, gồm "Cách thuê", "Bản đồ xe", "Bảng giá", "Trợ giúp", "Đăng ký", và "Đăng nhập" là nút viền.
    - Ở các nhịp giữa là thanh gọn: tên "Xe hai bánh UEH", bảy chấm tiến độ và nút "Xem bản đồ xe".
  - Bấm "Xem bản đồ xe" ở bất kỳ nhịp nào thì máy chạy liền cú tới nhịp 6. Bản thử v4 cắt cảnh ở chỗ này, nhưng quy định mới yêu cầu chạy liền nên làm theo quy định.
- **Khung dọc 390 (14.8, nhưng khóa máy phải có sẵn bản dọc từ 14.4):**
  - **Nhịp 0:** tên dịch vụ ở trên, điện thoại ở giữa và bớt nghiêng, hai nút xếp dọc ở đáy. Câu phụ chuyển xuống nhịp 1.
  - **Nhịp 1:** cắt quanh N-05, chữ ở mép trên, thẻ xe dưới bánh, hàng xe sau chỉ còn hai chiếc.
  - **Nhịp 3:** đường chạy dọc khung, điện thoại to lên gần gấp rưỡi, bỏ câu phụ.
  - **Nhịp 4:** máy lên cao hơn cho ô đỗ nằm trọn khung, thẻ cước dưới ô, điện thoại ở trên.
  - **Nhịp 6:** bản đồ nửa trên; bảng trượt từ đáy giữ bộ lọc, một dòng bảng giá và nút đăng nhập.
  - Nhịp 2b và 4 dễ chật chữ.
- **Rủi ro phải soát khi dựng:**
  - Cú 0 → 1 khó nhất, vì hai dạng bản đồ phải chung hình học và chữ trên màn phải nét khi đẩy sát.
  - Góc ghi đông dễ gây chóng mặt, và ghi đông với điện thoại ở cự ly sát lộ mọi lỗi mô hình.
  - Nhịp 5 nhảy cỡ cảnh từ 120 m lên vài km.
  - Khung cuối nhịp 6 phải trùng pixel với MapLibre.

## Cross-Story Dependencies

- 14.1 cần 13.2 và đã dời sang sau thứ Tư. 14.2 vẫn ghi phụ thuộc 14.1, nhưng dựng trên WebGL.
- 14.2 dùng đường ống `tools/models` (13.1) và scooter của 13.2.
- 14.3 cần 13.4 (dạng phẳng và dạng khối của campus, chung trích xuất OSM với PMTiles của 1.9).
  - Trích xuất OSM hiện chỉ phủ quanh Cơ sở N (`osm-n.json`), nên mặt nổi cần trích xuất rộng phủ cả A, B, N.
  - Tọa độ Cơ sở và vùng lấy từ dữ liệu nạp sẵn của 3.1.
- 14.4 cần 14.2 và 14.3.
- 14.5 cần 14.4 và 13.2 (nhãn QR, khóa bánh, dải đèn).
- 14.6 cần 14.5, ghi đông và giá kẹp của 13.2, cùng ô đỗ, mái che bãi và khung chụp của 13.4.
- 14.7 cần 14.6, 4.4 (thẻ xe của Khách), xe đạp điện và đàn xe rút gọn của 13.3, và API công khai của đợt C.
- 14.8 cần 14.7 và 4.3. Story 4.3 (trang tĩnh, đường lùi) vẫn ở backlog.
- Cảnh R3F Cơ sở N của đợt D (`/dev/co-so-n`, có Daylight, FarFields, Fleet) là nền cho đợt E.
  - Các mục thẩm mỹ còn nợ từ đợt D được sửa theo đường máy quay, ưu tiên chỗ máy chạm gần. Đó là: chi tiết chân N1, màu gạch lát, pin mặt trời trên mái, bồn hoa quảng trường, và 12 mục "nên sửa" trong `deferred-work.md`.
- Kế hoạch trình giao diện 2/12:
  - Đợt E = 14.2 + 14.3 + 14.4.
  - Đợt F = 14.5 + 14.6.
  - Đợt G = 14.7 + phần Khách của 4.4; đây là đợt cố gắng.
  - Dời sau thứ Tư: 14.1 và 14.8.
  - Nếu G không kịp: trang dừng ở nhịp 4, nút "Xem bản đồ xe" mở bản đồ có dữ liệu thật.
