# Epic 14 Context: Trang mở đầu điện ảnh

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Khách mở trang và đi theo một cú máy liền, không cắt cảnh, qua bảy nhịp của một chuyến đi trên cùng chiếc scooter N-05: mở đầu là bản đồ trong điện thoại, kết thúc là bản đồ xe thật bấm được, rồi đăng nhập để thuê. Trang là mặt ngoài của PWA cho người chưa đăng nhập, phải cho thấy hệ thống làm kỹ và có đủ ba loại xe. Trang bản tĩnh (story 4.3) giữ làm đường lùi khi không có WebGL. Epic không mang FR riêng ngoài phần mặt ngoài của "Khách xem bản đồ xe và Bảng giá"; khi trễ tiến độ, đây là epic thu gọn đầu tiên. Tình trạng 30/11: 14.2–14.6 xong (nhịp 0 tới 4 chạy thật); đợt G là 14.7 gộp với phần Khách của 4.4 (mục tiêu "cố gắng" cho buổi trình 2/12); 14.1 và 14.8 dời sau buổi trình. Nếu G không kịp: trang dừng ở nhịp 4, nút "Xem bản đồ xe" mở bản đồ có dữ liệu thật.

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

- Khách chưa đăng nhập thấy bản đồ xe và bảng giá ở nhịp 6; bấm thuê thì chuyển sang đăng nhập. Số xe theo bãi lấy thật từ `GET /api/v1/public/map`, giá từ `GET /api/v1/public/tariffs`; giá luôn ghi "giá ví dụ". Không gõ cứng số xe (nhãn nhịp 0 đã lấy từ API).
- Chạy trên laptop 1440 và điện thoại 390 dọc; không tràn ngang; toàn bộ tiếng Việt.
- Đường lùi: tắt WebGL vẫn đủ tiêu đề, câu phụ, nút đọc được và bấm được ở 1440 và 390 (kiểm trên bản dựng thật bằng công cụ tắt WebGL).
- Giảm chuyển động: máy nhảy thẳng tới từng nhịp theo vị trí cuộn, không trượt.
- Hiệu năng: làm nóng shader bằng `compileAsync`, DPR tối đa 1,5; đo và ghi thời gian tải, FPS trên laptop demo và điện thoại tầm trung; GLB và PMTiles đủ nhỏ để tải qua tunnel.
- Chữ trên màn theo bảng "Chữ đã chốt" (bản 30/11) của EXPERIENCE.md, không theo cột chữ của bảng kịch bản hay chữ trong tiêu chí story (đã cũ). Chữ cho các nhịp còn lại: 5b "Sang cơ sở B chừng 35 phút" + "Scooter điện chỉ chạy trong khuôn viên, nên quãng ra đường lớn dùng xe đạp điện. Trước khi mở khóa, bạn chụp một ảnh đang đội mũ bảo hiểm."; 6 "Bãi nào còn xe" + "Số xe ở từng bãi lấy từ hệ thống lúc bạn mở trang. Đăng nhập bằng email trường để thuê." Tên loại xe: Scooter điện · Xe đạp điện · Xe đạp. Tên bãi: Bãi giảng đường · Bãi tòa N1 · Bãi quảng trường. Tiêu đề không có dấu chấm cuối; mọi chữ mới phải qua `lint-copy.mjs`.
- Luật chữ trang mở đầu: tiêu đề nói lý do, không kể thao tác, tối đa khoảng 7 tiếng; câu phụ một đến hai câu; cả trang chỉ một câu hai vế (nhịp 3); mỗi chuyện tiền một lần; không lộ từ nội bộ ("máy quay", mã FR); chân trang ghi số liệu và hình chỉ để minh họa kèm nguồn ảnh (`imports/photos/credits.json`).
- Cước ví dụ khớp công thức backend: ước tính 3.500đ, giữa đường 3.300đ lúc 01:12 · 0,3 km (phút làm tròn lên; thay số 2.900đ cũ), chốt 3.500đ; tuyến Bãi giảng đường → Bãi tòa N1, khoảng 0,5 km, 2 phút.
- Mỗi story giao diện chỉ đóng khi qua review giám đốc thẩm mỹ trên bản chạy thật, đối chiếu DESIGN.md, EXPERIENCE.md, màn mẫu tương ứng và chuẩn sản phẩm chuyên nghiệp.

## Technical Decisions

- React Three Fiber 9 + three 0.187 + drei 10; mặc định `WebGLRenderer`, hậu kỳ `@react-three/postprocessing` (SMAA, N8AO). `WebGPURenderer` chỉ bật cho trang mở đầu nếu spike 14.1 đạt tiêu chí (tối đa 2 ngày) và luôn có đường lùi tự động về WebGL; kết luận spike ghi vào `.memlog.md` kiến trúc.
- Mô hình sinh bằng script Node ở `tools/models/`, xuất GLB nén meshopt vào `web/public/models/`; trình duyệt chỉ tải GLB. GLB xe dùng chung với thẻ xe, màn mở khóa, kết thúc chuyến và giám sát 3D.
- Máy quay là cặp `CatmullRomCurve3` (vị trí, điểm nhìn) tự viết, đọc tiến độ cuộn 0–1; tiến độ làm mượt chỉ cho hình, điều hướng và trợ năng dùng tiến độ chính xác; không chiếm quyền cuộn của trình duyệt.
- Chữ trên cảnh và điện thoại nổi là HTML đè, không dùng `Text` của drei. Điện thoại nổi dựng bằng HTML để chữ nét và đúng màu token (texture 3D bị bạc màu và giật, đã bỏ); màn điện thoại 3D còn lại ở nhịp 0 phải bù tone mapping.
- Bản đồ: MapLibre GL qua bộ bọc `web/src/map/`, nền PMTiles cùng origin. Một hàm `web/src/three/geo.ts → geoToScene(lon, lat)` (1 đơn vị = 1 m, +X đông, −Z bắc) dùng cho cảnh 3D, căn nhịp 6 với MapLibre và cho script sinh mô hình; mặt nổi A–B–N và Cơ sở N dựng từ cùng trích xuất OSM. Khung cuối nhịp 6 trùng lớp MapLibre bấm được, sai lệch dưới vài pixel ở 1440.
- Vị trí mã: `web/src/routes/landing`, `web/src/three/landing`, `tools/models`; chữ ở `web/src/copy/landing.ts`. Lời gọi API qua kiểu sinh từ OpenAPI và hook TanStack Query; lỗi API ánh xạ sang chữ tiếng Việt ở frontend.

## UX & Interaction Patterns

- Bảy nhịp: 0 Mở trang, 1 Tìm xe, 2a Mở khóa, 2b Điểm đến, 3 Đang đi, 4 Trả xe (đứng yên lâu nhất), 5a Toàn cảnh Cơ sở N, 5b Ba loại xe, 6 Hạ cánh. Giữa nhịp máy đi nhanh, tới nhịp thì chậm và đứng yên đủ để đọc; cuộn ngược chạy ngược về nhịp 0. Bản thử khối xám `.working/landing/v4.html` thắng bảng phân cảnh ở bốn chỗ (tiêu cự 2b, hướng máy nhịp 4, độ cao 5a, cách ép phẳng nhịp 6).
- Nhịp 0 (chọn 30/11): bệ trưng bày giữa khối chữ và điện thoại, một xe 3D xoay chậm trên bệ tròn, công tắc ba Loại xe đổi mô hình và giá mở khóa sinh viên lấy từ API; điện thoại khổng lồ dạt phải; bóng lá cau trên sàn studio; ghim P phẳng trên màn mang số xe thật.
- Điện thoại nổi dùng chung ở cùng chỗ (bên phải khổ ngang, giữa đáy khổ dọc), không tay, không giá kẹp; màn đổi theo cuộn, tới nhịp 5a → 5b là màn chụp ảnh đội mũ.
- Nhịp 5a: máy cẩu thẳng lên trên Cơ sở N, quay dần về bắc, một xe đạp điện rời bãi ra cổng với nhãn "Đi cơ sở B". Nhịp 5b: máy bay theo xe đạp điện, kéo lùi tới tầm thành phố; cần nhãn ba Cơ sở và ba Loại xe (nền Cơ sở A, B chỉ khoảng 12 px ở 5b nên phải có nhãn hoặc ghim), chú giải scooter chỉ chạy trong khuôn viên. Đổi mức chi tiết và sương xa khi nhảy cỡ vài trăm mét lên vài km.
- Nhịp 6: máy chúc thẳng đứng, khối nhà lún phẳng, chiếu song song rồi dừng; giao diện bản đồ trượt vào từ mép trái. Bảng nổi "Bãi nào còn xe" bên trái (bo 32px, tiêu đề `display-sm`) gồm ba bãi kèm số xe thật và giá sinh viên ba Loại xe, nút "Đăng nhập để thuê xe"; bấm chấm xe mở thẻ xe như app. Khổ dọc: bản đồ nửa trên, bảng trượt từ đáy giữ bộ lọc, một dòng bảng giá và nút đăng nhập. Bảng cần dòng chờ và dòng báo lỗi khi API chậm hoặc lỗi (hiện đang ẩn hẳn). Sau nhịp 6 trang cuộn thường: bảng giá chi tiết, câu hỏi thường gặp, chân trang.
- Thanh điều hướng (chốt 30/11 theo style gốc thư mục Design): viên thuốc trắng bo 48px, liên kết 16px/500 màu chữ phụ (Cách thuê, Bản đồ xe, Bảng giá, Trợ giúp, Đăng ký), bên phải "Đăng nhập" là nút đen đặc bo 8px; tên dịch vụ trên viên thuốc trắng 48px riêng; không lồng nút vào thẻ bo khác. Khổ ngang: thanh giữ suốt các cảnh, liên kết của nhịp đang xem tô nền. Khổ dọc: các nhịp giữa đổi sang thanh gọn, viên thuốc 48px chứa bảy chấm tiến độ và nút đen đặc "Xem bản đồ xe". Bấm "Xem bản đồ xe" ở bất kỳ nhịp nào thì máy chạy cùng cú tới nhịp 6. Bộ đếm nhịp kiểu "04 / 07 · Đang đi" dùng JetBrains Mono.
- Nút: tô đầy bo 8px, nút viền bo 4px viền 1,5px màu chữ phụ, nút chữ gạch chân; mỗi khung một nút tô đầy.
- Chữ trên cảnh ở vùng máy chừa sẵn (nửa trái khổ ngang, mép trên khổ dọc), đọc được nhờ màn mờ màu nền từ mép và quầng sáng quanh chữ phụ. Display Barlow Condensed 700 in hoa; tiêu đề nhịp `display-lg` 108px (104–112), nhịp 0 `display-xl` 150px ở 1440; cao dòng tiêu đề nhịp 1,04, nhịp 0 1,02. Chữ đ trong số tiền luôn viết thường (ngoài lớp in hoa). Câu phụ Be Vietnam Pro, 20px ở 1440 theo màn mẫu.
- Màu: nền `canvas` #e5e5e5, thẻ `card` #fdfdfc, bạc hà chỉ cho nhãn nhỏ và trạng thái đã mở khóa, teal chỉ cho sơn scooter và chấm scooter. Chấm loại xe: scooter tròn teal, xe đạp điện tam giác mực, xe đạp vuông xám; bãi là ghim P kèm số xe; bãi hết xe phải có chữ, không chỉ màu.
- Đã bị bác, không làm lại: ghim P nổi 3D, chấm và vệt GPS đỏ lệch quanh tuyến, thanh tiến trình ở góc dưới, chữ bọc khung hay kính mờ, nền tối, điện thoại vẽ lên texture 3D.
- Tham chiếu hình: `mockups/storyboard.html`, `mockups/landing-desktop.html` (nhịp 0, 3, 6 ở 1440), bản Refero gốc ở thư mục `Design/`, ảnh audit `implementation-artifacts/audit-landing-2026-11-30/`. Màn mẫu khác spine thì spine thắng.

## Phần Khách của story 4.4 (gộp vào đợt G)

- `GET /api/v1/public/map` không cần token, chỉ trả Xe cho thuê được (sẵn sàng, không có Báo hỏng nặng chưa xong) kèm Loại xe, mã xe, vị trí; Xe điện thêm % pin và quãng đường còn đi được (tạm tính % pin × quãng danh định của Loại xe, ghi trong mã là sẽ thay bằng mô hình ở 11.3); trả Bãi xe kèm số Xe sẵn sàng.
- Bản đồ xe ở `/app` chế độ ẩn danh: chấm Xe đúng vị trí Trình giả lập gửi, làm mới tối đa mỗi 10 giây; chấm theo Loại xe; ghim "P" kèm số xe, bãi hết xe "P 0"; Xe pin dưới 20%, đã giữ, bảo trì không có chấm.
- Bộ lọc chip "Tất cả" và ba Loại xe kèm số xe, một lựa chọn; chọn "Xe đạp" chỉ còn chấm xe đạp thường.
- Chạm chấm Xe mở thẻ xe (bảng trượt trên điện thoại, thẻ cạnh bản đồ trên laptop): mã xe, Loại xe, "Pin … · còn khoảng … km" (Xe điện), vị trí, giá trước nút; với Khách nút chính "Đăng nhập để thuê xe" dẫn tới đăng nhập; mô hình 3D trong thẻ tạm dùng ảnh tĩnh.
- Mở `PUBLIC_BASE_URL/app/x/<qr_token>` thì bản đồ mở sẵn thẻ của đúng Xe đó (`GET /public/vehicles/<mã>`).
- Việc hoãn liên quan: gom cụm chấm theo bãi khi nhìn xa ở 360, cách chọn xe bằng bàn phím hoặc trình đọc màn hình (danh sách xe thay chấm trên canvas). Phần Người thuê của 4.4 dời sau buổi trình.

## Cross-Story Dependencies

- Thứ tự trong epic: 14.1 → 14.2; 14.2 + 14.3 → 14.4 → 14.5 → 14.6 → 14.7 → 14.8.
- 14.7 cần phần Khách của 4.4 (bản đồ, thẻ xe, endpoint công khai) để nhịp 6 hạ cánh vào bản đồ thật bấm được; 4.4 cần bộ bọc MapLibre (1.9) và dữ liệu nạp sẵn (3.1).
- Từ epic khác: mô hình scooter N-05 (13.2), xe đạp điện và xe đạp (13.3) cho nhịp 0, 1, 5; Cơ sở N (13.4) cho 14.3; trang mở đầu bản tĩnh (4.3) làm đường lùi cho 14.8, cần thêm bảng bãi và giá sinh viên như nhịp 6.
- Việc hoãn nên làm cùng 14.7/14.8: nối câu phụ nhịp 0 và chữ điện thoại với bảng giá API; khớp bãi theo id thay tên và hợp nhất ba cách đếm số xe (bảng, đàn xe, nhãn nhịp 0).
