# Epic 14 Context: Trang mở đầu điện ảnh

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Khách mở trang và đi theo một cú máy liền, không cắt cảnh, qua bảy nhịp của một chuyến đi trên cùng chiếc scooter N-05: mở đầu là bản đồ trong điện thoại, kết thúc là bản đồ xe thật bấm được, rồi đăng nhập để thuê. Trang là mặt ngoài của PWA cho người chưa đăng nhập, phải cho thấy hệ thống làm kỹ và có đủ ba loại xe. Trang bản tĩnh (story 4.3) giữ làm đường lùi khi không có WebGL. Epic này không mang FR riêng ngoài phần mặt ngoài của "Khách xem bản đồ xe và Bảng giá"; khi trễ tiến độ, đây là epic thu gọn đầu tiên (giữ trang tĩnh, cắt bớt nhịp).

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

- Khách chưa đăng nhập thấy bản đồ xe và bảng giá ở nhịp 6; bấm thuê thì chuyển sang đăng nhập. Bảng "Bãi nào còn xe" lấy số thật từ `GET /api/v1/public/map`; giá luôn ghi "giá ví dụ".
- Chạy trên laptop 1440 và điện thoại 390 dọc; không tràn ngang; toàn bộ tiếng Việt.
- Đường lùi: tắt WebGL vẫn đủ tiêu đề, câu phụ, nút đọc được và bấm được ở 1440 và 390 (kiểm trên bản dựng thật bằng công cụ tắt WebGL).
- Giảm chuyển động: máy nhảy thẳng tới từng nhịp theo vị trí cuộn, không trượt.
- Hiệu năng: làm nóng shader bằng `compileAsync`, DPR tối đa 1,5; đo và ghi thời gian tải, FPS trên laptop demo và điện thoại tầm trung; GLB và PMTiles đủ nhỏ để tải qua tunnel.
- Chữ trên màn lấy theo bảng "Chữ đã chốt" trong mục Voice and Tone của EXPERIENCE.md (bản chốt 30/11), không theo cột chữ của bảng kịch bản (đã cũ). Chữ đang dùng: nhịp 0 "Mở khóa từ 500đ" + câu phụ "Xe đạp mở khóa 500đ, scooter điện 2.000đ. Từ giảng đường sang tòa N1 đi scooter mất chừng 2 phút, hết 3.500đ." + nhãn bạc hà "Còn 26 xe ở Cơ sở N" + nút "Xem bản đồ xe", nút viền "Đăng nhập"; nhịp 1 "Xe nào hiện cũng đi được"; 2a "Không quét được thì nhập mã"; 3 "Đi tới đâu biết tiền tới đó"; 4 "Khỏi dắt xe về bãi cũ"; 5b "Sang cơ sở B chừng 35 phút"; 6 "Bãi nào còn xe". Tiêu đề không có dấu chấm cuối. Mọi chữ mới phải qua `lint-copy.mjs`.
- Luật chữ trang mở đầu: tiêu đề nói lý do, không kể thao tác, tối đa khoảng 7 tiếng; câu phụ một đến hai câu; cả trang chỉ một câu hai vế (nhịp 3); mỗi chuyện tiền một lần; không lộ từ nội bộ ("máy quay", mã FR); chân trang ghi số liệu và hình chỉ để minh họa kèm nguồn ảnh (`imports/photos/credits.json`).
- Cước ví dụ phải khớp công thức backend: ước tính 3.500đ, giữa đường 2.900đ · 01:12 · 0,3 km (phút làm tròn lên), chốt 3.500đ; tuyến Bãi giảng đường → Bãi tòa N1, khoảng 0,5 km, 2 phút.
- Mỗi story giao diện chỉ đóng khi qua review giám đốc thẩm mỹ trên bản chạy thật, đối chiếu DESIGN.md, EXPERIENCE.md, màn mẫu tương ứng và chuẩn sản phẩm chuyên nghiệp.

## Technical Decisions

- React Three Fiber 9 + three 0.187 + drei 10; mặc định `WebGLRenderer`, hậu kỳ `@react-three/postprocessing` (SMAA, N8AO). `WebGPURenderer` chỉ bật cho trang mở đầu nếu spike 14.1 đạt tiêu chí (tối đa 2 ngày) và luôn có đường lùi tự động về WebGL; kết luận spike ghi vào `.memlog.md` kiến trúc.
- Mô hình sinh bằng script Node ở `tools/models/` (LatheGeometry, ExtrudeGeometry có vát, TubeGeometry, manifold-3d), xuất GLB nén meshopt vào `web/public/models/`; trình duyệt chỉ tải GLB. GLB xe dùng chung với thẻ xe, màn mở khóa, kết thúc chuyến và giám sát 3D.
- Máy quay là cặp `CatmullRomCurve3` (vị trí, điểm nhìn) tự viết, đọc tiến độ cuộn 0–1; tiến độ làm mượt chỉ cho hình, điều hướng và trợ năng dùng tiến độ chính xác; không chiếm quyền cuộn của trình duyệt.
- Chữ trên cảnh là HTML đè, không dùng `Text` của drei.
- Bản đồ: MapLibre GL qua bộ bọc `web/src/map/`, nền PMTiles cùng origin. Một hàm `web/src/three/geo.ts → geoToScene(lon, lat)` (1 đơn vị = 1 m, +X đông, −Z bắc) dùng cho cảnh 3D, căn nhịp 6 với MapLibre và cho script sinh mô hình; mặt nổi A–B–N và Cơ sở N dựng từ cùng trích xuất OSM. Khung cuối nhịp 6 trùng lớp MapLibre bấm được, sai lệch dưới vài pixel ở 1440.
- Vị trí mã: `web/src/routes/landing`, `web/src/three/landing`, `tools/models`.
- Điện thoại (bản dựng 30/11): một điện thoại nổi dùng chung, dựng bằng HTML đè trên cảnh để chữ nét và đúng màu token; bản vẽ lên texture 3D bị bạc màu và giật nên đã bỏ. Không có tay, không giá kẹp. Màn 3D còn lại ở nhịp 0 phải bù tone mapping cho đúng màu giao diện.

## UX & Interaction Patterns

- Bảy nhịp: 0 Mở trang (đẩy vào màn điện thoại 50 → 24 mm), 1 Tìm xe (cẩu xuống ngang mắt 1,6 m), 2a Mở khóa, 2b Điểm đến, 3 Đang đi, 4 Trả xe (nhịp đứng yên lâu nhất), 5a Toàn cảnh Cơ sở N, 5b Ba loại xe, 6 Hạ cánh (chúc thẳng đứng, khối nhà lún phẳng, chiếu song song). Giữa nhịp máy đi nhanh, tới nhịp thì chậm và đứng yên đủ để đọc; cuộn ngược chạy ngược về nhịp 0. Ở bốn chỗ bản thử khối xám `.working/landing/v4.html` khác bảng phân cảnh (tiêu cự 2b, hướng máy nhịp 4, độ cao 5a, cách ép phẳng nhịp 6), theo bản thử.
- Khác bảng kịch bản theo bản dựng 30/11: điện thoại nổi ở cùng chỗ (bên phải khổ ngang, giữa đáy khổ dọc), màn đổi theo cuộn: thẻ xe (1), QR trầy → nhập mã N-05 → đã mở khóa (2a), ước tính 3.500đ (2b), chuyến đếm tiền (3), chụp ảnh trả xe rồi "Đã khóa xe · 3.500đ · Bãi giảng đường → Bãi tòa N1" (4; máy dời tới trên xe, màn trong suốt làm khung ngắm), chụp ảnh đội mũ (5a → 5b). Nhịp 0: bóng lá cau trên sàn studio, ghim P phẳng trên màn mang số xe thật. Nhịp 1: thẻ pin số thật trên các scooter, một xe pin 14% cạnh N-05 mờ đi. Nhịp 2a: nhìn chéo xuống nhãn QR trầy từ trước bên phải 50 mm, đèn sàn đỏ sang bạc hà, chốt khóa bánh nhấc. Nhịp 2b: máy sau xe nhìn dọc tuyến, dải tuyến vẽ trên mặt đất cùng lúc với tuyến trên màn. Nhịp 3: ngôi thứ ba chéo sau, đổi góc theo phần chuyến. Nhịp 5b: máy bay theo xe đạp điện. Nhịp 6: bảng nổi ba bãi kèm số xe thật và giá sinh viên; khổ dọc thành bảng trượt.
- Đã bị bác, không làm lại: ghim P nổi 3D, chấm và vệt GPS đỏ lệch quanh tuyến, thanh tiến trình ở góc dưới, chữ bọc khung hay kính mờ, nền tối.
- Thanh điều hướng viên thuốc trắng ở trên (Cách thuê, Bản đồ xe, Bảng giá, Trợ giúp, Đăng ký, nút viền Đăng nhập). Ở các nhịp giữa là thanh gọn: viên thuốc trắng chứa bảy chấm tiến độ và nút viền "Xem bản đồ xe"; bấm nút ở bất kỳ nhịp nào thì máy chạy cùng cú tới nhịp 6. Bộ đếm nhịp kiểu "04 / 07 · Đang đi" dùng JetBrains Mono.
- Chữ trên cảnh đặt ở vùng máy chừa sẵn (nửa trái khổ ngang, mép trên khổ dọc), đọc được nhờ màn mờ màu nền từ mép và quầng sáng quanh chữ phụ.
- Chữ display Barlow Condensed 700 in hoa; tiêu đề nhịp `display-lg` 108px (104–112), nhịp 0 `display-xl` 150px ở 1440. Cao dòng tiêu đề các nhịp là 1,04, nhịp 0 là 1,02 (ngoại lệ chốt 29/11 vì ở 1,0 dấu dòng dưới chạm dòng trên); màn mẫu còn để 0,9 thì theo spine. Chữ đ trong số tiền luôn viết thường (để ngoài lớp in hoa). Câu phụ Be Vietnam Pro; màn mẫu 1440 để câu phụ 20px, thang cỡ của DESIGN.md ghi `body-lg` 16px.
- Màu: nền `canvas` #e5e5e5, thẻ `card` #fdfdfc, bạc hà chỉ cho nhãn nhỏ và trạng thái đã mở khóa, teal chỉ cho sơn scooter và chấm scooter. Mỗi khung một nút tô đầy. Bảng lớn bo 32px.
- Khổ dọc 390: chữ lên mép trên, điện thoại và thẻ xuống dưới, máy lùi cho chủ thể vừa khung; nhịp 2b và 4 dễ chật chữ; nhịp 6 là bản đồ nửa trên, bảng trượt từ đáy giữ bộ lọc, một dòng bảng giá và nút đăng nhập. Sau nhịp 6 trang cuộn thường: bảng giá chi tiết, câu hỏi thường gặp, chân trang.
- Rủi ro cần soát: cú chuyển 0 → 1 (bản đồ phẳng và campus 3D chung hình học, chữ nét khi đẩy sát), góc gần ghi đông dễ gây chóng mặt, nhịp 5 đổi cỡ vài trăm mét lên vài km cần đổi mức chi tiết và sương xa.
- Tham chiếu hình: `mockups/storyboard.html`, `mockups/landing-desktop.html` (nhịp 0, 3, 6 ở 1440), ảnh audit `implementation-artifacts/audit-landing-2026-11-30/`. Khi màn mẫu khác spine thì spine thắng.

## Cross-Story Dependencies

- Thứ tự trong epic: 14.1 → 14.2; 14.2 + 14.3 → 14.4 → 14.5 → 14.6 → 14.7 → 14.8.
- Từ epic khác: mô hình scooter N-05 (13.2) cho 14.1 và 14.5; Cơ sở N (13.4) cho 14.3; xe đạp điện và xe đạp (13.3) cho nhịp 1, 5; bản đồ xe cho Khách và thẻ xe (4.4) cho nhịp 6 (bấm chấm xe mở thẻ xe như app); trang mở đầu bản tĩnh (4.3) làm đường lùi cho 14.8; endpoint công khai `GET /public/map` và `GET /public/tariffs`.
