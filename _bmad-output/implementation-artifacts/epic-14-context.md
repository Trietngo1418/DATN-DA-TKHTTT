# Epic 14 Context: Trang mở đầu điện ảnh (làm lại lần năm)

<!-- Biên soạn lại ngày 13/12/2026 sau bmad-ux (cổng a, cổng b) theo correct course 13/12/2026. Nguồn: EXPERIENCE.md mục "Trang mở đầu: kịch bản điện ảnh", DESIGN.md, epics.md (Epic 14, UX-DR25, 30–33, 35, 40), PRD bản 13/12 (UJ-2), deferred-work.md. Bản cũ (bảy nhịp, 30/11) đã thay hẳn. Spine thắng khi lệch. -->

## Goal

Khách mở trang và đi theo một ngày của Lan, sinh viên năm hai ở ký túc xá Green Living Hub, qua tám chương:
- buổi sáng 7:52, Lan lấy scooter N-05 ở Bãi ký túc xá, qua cầu tới Bãi giảng đường;
- buổi chiều, Lan lấy xe đạp điện N-12 ở Bãi quảng trường, biết trước số tiền rồi đi sang Cơ sở B;
- trang kết ở bản đồ xe thật bấm được, nơi Khách đăng nhập để thuê.

Hai thang đo kể bằng hai cách: thang đi bộ là cảnh đời thường dày vật thể dựng theo ảnh thật; thang thành phố là sa bàn bản C. Cú đổi thang ở chương 5 là một cú cẩu liền, không khung trắng, không cắt cảnh. Trang bản tĩnh giữ làm đường lùi khi không có WebGL (14.16). Epic không mang FR riêng ngoài phần mặt ngoài của FR-06; khi trễ tiến độ, đây là epic thu gọn đầu tiên. Thứ tự build xen kẽ với luồng chính.

Người làm đồ án đã duyệt ở bmad-ux ngày 13/12/2026: kịch bản tám chương và hai bản liệt kê chi tiết ảnh (cổng a); bản thử từng chương, sa bàn bản C, mức đời sống 1, tám tiêu đề (cổng b). Bản thử là điểm khởi đầu cho build, không phải mã giao hàng.

## Stories

- Story 14.9: Mô hình ký túc xá Green Living Hub, rạch, cầu và đường nội bộ
- Story 14.10: Nâng cấp mô hình xe đạp điện kiểu Việt Nam và xe đạp
- Story 14.11: Nền kỹ thuật cho cảnh dày: ánh sáng, vật thể lặp, chuyển động nền và tải theo chương
- Story 14.12: Máy quay theo chương và khung kịch bản mới
- Story 14.13: Chương ký túc xá: buổi sáng ở Green Living Hub, tìm xe và mở khóa
- Story 14.14: Chương qua cầu và tới lớp: đang đi, trả xe, tiền dừng
- Story 14.15: Chương thành phố: ba loại xe, đường sang cơ sở B, A và hạ cánh vào bản đồ thật
- Story 14.16: Khổ dọc 390, đường lùi không WebGL, hiệu năng và phần cuộn thường (gộp 14.8 cũ và 4.3)

14.1 đóng không làm (trang dùng `WebGLRenderer`, AD-28). 14.2–14.6 xong ở đợt E, F; 14.7 đóng do thay thế. Mã và GLB của chúng là asset dùng lại, xem mục "Asset dùng lại".

## Requirements & Constraints

**Dữ liệu và số trên trang**
- Số xe theo bãi lấy từ `GET /api/v1/public/map`, khớp bãi theo id (không theo tên), một cách đếm duy nhất cho bảng, cảnh và nhãn. Giá lấy từ `GET /api/v1/public/tariffs`, không viết cứng; bảng ghi "giá ví dụ"; giá trên trang là giá sinh viên.
- Số tiền tính bằng đúng hàm Cước của backend (`backend/app/modules/catalog/pricing.py`: phút làm tròn lên; tiền km = đơn giá × mét ÷ 1000, làm tròn nửa lên) trên quãng và thời gian của tuyến trong `tools/models/data`.
- Bãi ký túc xá, độ lệch mặt bằng 63 m và `STATUS_OVERRIDES` thuộc story 3.7. Trước khi 3.7 xong, mọi số trong cảnh là số tạm và phải ghi rõ như vậy.
- Bộ số của truyện (số tạm, theo bản thử):
  - 7:52, Bãi ký túc xá có 5 xe đỗ: N-03 scooter điện pin 14% (bị ẩn), N-04 scooter điện 57%, N-05 scooter điện 82%, N-07 xe đạp điện 76%, N-08 xe đạp. Ghim app ghi 4 xe.
  - N-05: pin 82%, còn khoảng 21 km (`range_m`: scooter điện đầy pin 25 km).
  - Chuyến sáng: 0,3 km, xe chạy chừng 1 phút 15 giây, cước tính 2 phút: 2.000đ + 1.000đ + 300đ = 3.300đ. Giữa cầu màn chuyến ghi 2.700đ, 1 phút, 0,2 km.
  - N-12 xe đạp điện ở Bãi quảng trường: pin 82%, còn khoảng 33 km (đầy pin 40 km).
  - N → Bãi cổng chính B: 8.099 m (`routes-abn.json`), chừng 35 phút, 1.000đ + 8.750đ + 4.050đ = 13.800đ; Điểm lái 92/100 với một lần phanh gấp. Thẻ ghi "8,1 km"; cộng tay theo 8,1 km cũng ra 13.800đ; chương 6 vẫn không in cách tính như bản đã chốt. Tính lại ở story 3.7 sau khi sửa lệch 63 m của mặt bằng (cổng N dời chừng 62 m dọc đại lộ); trước đó là 8.166 m, 13.833đ.
  - B → A: xe đạp 4,3 km, chừng 20 phút.
  - Chương 7 lúc 8:10 theo bảng "Bộ số mẫu thống nhất" của EXPERIENCE.md: Bãi ký túc xá 4/16 (3 sẵn sàng), Bãi giảng đường 16/20 (14), Bãi tòa N1 3/16 (0), Bãi quảng trường 9/16 (9).
- Lời hứa nào cũng trỏ được tới FR hoặc seed (dòng "Lời hứa và chỗ dựa" từng chương trong EXPERIENCE.md). Hai chỗ dễ hứa quá: FR-14 chỉ giữ phần km theo tuyến gợi ý, phần phút vẫn tính theo thời gian thật, nên không viết "ví trừ đúng số báo trước" như một cam kết; scooter ra khỏi vùng chỉ sinh cảnh báo cho nhân viên vận hành, không tự giảm tốc.

**Chữ**
- Tiêu đề đã chốt ở cổng b: 0 "Mở khóa từ 500đ"; 1 "Xe nào hiện cũng đi được"; 2 "Không quét được thì nhập mã"; 3 "Đi tới đâu biết tiền tới đó"; 4 "Khóa xe là tiền dừng"; 5 "Ra khỏi trường thì đi xe đạp điện"; 6 "Biết giá trước khi mở khóa"; 7 "Bãi nào còn xe".
- Câu phụ chốt ở cổng b sau hai lượt audit giọng (bảng "Chữ đã chốt" của EXPERIENCE.md; phương án và lý do ở `ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo5/chu-cac-chuong.md`):
  - 0: "Từ ký túc xá sang giảng đường bằng scooter điện hết 3.300đ."
  - 1: "Bạn chỉ thấy xe điện còn từ 20% pin trở lên."
  - 2: "Ví cần còn từ 10.000đ mới mở khóa được, tiền chỉ trừ lúc bạn khóa xe."
  - 3: "Chuyến đi tốn tới 80% số dư là app nhắc, để bạn tìm bãi trả xe sớm."
  - 4: "Đỗ ngoài bãi thì chưa khóa được, app sẽ báo bãi gần nhất."
  - 5: "Nhớ mang mũ bảo hiểm, app không thấy mũ trong ảnh thì không mở khóa."
  - 6: "Đi đúng đường app vẽ thì tiền km không đổi, đi lệch thì tính theo km thật." (dựa vào FR-14; nếu cắt FR-14 thì đổi sang "Thấy giá rồi mới quyết có đi hay không, chưa mở khóa thì chưa mất đồng nào.")
  - 7: "Xem xe không cần đăng nhập, lúc thuê mới cần email trường."
- Chữ nhỏ đã chốt: nhãn bãi "Bãi ký túc xá · {n} xe"; màn chuyến khổ ngang "N-05 · Scooter điện" kèm số tiền và dòng cách tính, không nhãn "Đang đi", không dòng đếm lặp; thẻ chốt chương 4 không có câu so thời gian đi bộ; cú cẩu chỉ một nhãn "Scooter điện chỉ chạy trong vạch"; chương 6 nhãn "Xe đạp điện · chừng 35 phút", "B → A · xe đạp chừng 20 phút", "Phanh gấp" (khổ ngang), thẻ chốt "Đã khóa xe · 13.800đ / 35 phút · 8,1 km / Điểm lái 92/100".
- Luật câu phụ (audit giọng 13/12): một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số; gọi đúng một nỗi lo mà hình và tiêu đề chưa nói; không thuật lại thẻ hay màn đang hiện; không "như N-05", không lấy hệ thống làm chủ ngữ.
- Tên loại xe: Scooter điện · Xe đạp điện · Xe đạp. Tên bãi Cơ sở N: Bãi ký túc xá · Bãi giảng đường · Bãi tòa N1 · Bãi quảng trường. Mọi chữ mới qua `.claude/skills/design-hybrid/scripts/lint-copy.mjs`; người làm đồ án chọn từ ít nhất 5 phương án; không tự thay chữ đã duyệt.

**Chất lượng, nền tảng, kiểm**
- Chạy ở 1440 và 390 dọc, không tràn ngang, toàn bộ tiếng Việt. Chữ nhỏ nhất trên cảnh 13 px ở khổ 390.
- Đường lùi: tắt WebGL vẫn đủ tiêu đề, câu phụ, nút, bảng bãi và giá sinh viên ở cả hai khổ.
- Giảm chuyển động: nhảy thẳng tới từng chương; chuyển động nền (lá, xe chạy, nước) tắt.
- Ngân sách: lượt tải đầu ≤ 4 MiB, chương sau tải nền trước khi máy tới; `verify` thoát 1 khi vượt. Đo và ghi thời gian tải, FPS trên laptop demo và điện thoại tầm trung; ghi tổng MB mỗi lượt xem để đối chiếu tunnel.
- Mỗi story giao diện chỉ đóng khi qua giám đốc thẩm mỹ trên bản chạy thật: đối chiếu DESIGN.md, EXPERIENCE.md, ảnh thật và bản thử cổng b, chụp cùng góc với ảnh thật để so.

## Technical Decisions

- R3F 9 + three 0.187 + drei 10, `WebGLRenderer`; hậu kỳ `@react-three/postprocessing` (N8AO, SMAA; chiều sâu trường ảnh nhẹ ở thang đi bộ, tilt-shift ở thang thành phố).
- **Mô hình chỉ dựng bằng script** trong `tools/models` theo ảnh thật: không tải, không mua, không Blender, không Google 3D. Scooter N-05 lấy từ CAD STEP "#12 xe điện". GLB nén meshopt vào `web/public/models/`. Một GLB dùng chung cho trang mở đầu, thẻ xe và giám sát 3D.
- **Ánh sáng tĩnh nướng bằng script** thành lightmap trong `tools/models`, một lệnh, kết quả tất định; bóng thời gian thực chỉ cho vật chuyển động. Bản thử dùng ánh sáng thời gian thực, chỉnh bằng override lúc chạy (`SunTint`, `ShadowTune` trong `ThuChuong.tsx`) vì `Daylight.tsx` dùng chung.
- **Soát mô hình bằng ảnh chụp cùng góc với ảnh thật**, trong cảnh có nắng, bóng, AO; không soát trong studio hay bằng khối xám.
- Tọa độ: `web/src/three/geo.ts → geoToScene(lon, lat)` (1 đơn vị = 1 m, +X đông, −Z bắc) cho cảnh, bản đồ và script. KTX trong bản thử đặt theo hệ trục nhà: x = 5,33 + u·cos − v·sin, z = 328,8 − u·sin − v·cos, góc 37,4°. KTX đo trên ảnh Esri đã trừ độ lệch 63 m để khớp mặt bằng cũ; khi 3.7 sửa X0/Y0 của `planToScene`, đặt lại gốc KTX trong cùng hệ mới.
- Máy quay: cặp spline (vị trí, điểm nhìn) đọc tiến độ cuộn; tiến độ làm mượt chỉ cho hình, điều hướng dùng tiến độ chính xác; thanh cuộn gốc giữ chương; URL `/#<mã chương>` đổi bằng `history.replaceState`. Mốc tiến độ gom về một chỗ có test. Điểm đặt máy ngang và dọc của từng chương lấy từ `web/src/routes/dev/thu/presets.ts` làm khóa khởi đầu.
- Chữ trên cảnh và điện thoại nổi là HTML đè, không dùng `Text` của drei. Khổ ngang: điện thoại nổi bên phải. Khổ dọc: thẻ đáy (`ThuSheet` trong `ThuPhone.tsx`).
- Bản đồ chương 7: MapLibre qua `web/src/map/`, khung cuối trùng lớp bấm được (dùng lại `landingView.ts`), lệch dưới 8 px ở 1440. Không sửa `MapView.tsx` cho riêng trang mở đầu nếu app dùng chung; bản thử xếp chấm xe bằng `clusterAt` trong `ThuBanDo.tsx` (lưới, 19 px mỗi chấm, ghim nhấc theo bán kính cụm), phóng 17,35 ở khổ ngang và 16,85 ở khổ dọc.
- Vị trí mã khi build: `web/src/routes/landing`, `web/src/three/landing`, `tools/models`; chữ ở `web/src/copy/landing.ts`; API qua kiểu sinh từ OpenAPI và TanStack Query.

## UX & Interaction Patterns

Chi tiết từng chương (thông điệp, lời hứa, máy, vật thể, chữ, khổ dọc) ở EXPERIENCE.md. Tóm tắt các điểm đã chốt sau cổng b:

- **0 Mở trang `/#sang-nay`.** Cùng hướng ảnh Tuổi Trẻ, máy trên gò cỏ cao 4,2 m (1,6 m bị gò che bãi), 26 mm. Nắng 7:52 ngược sáng, không ăn gian. Nhãn "Bãi ký túc xá · {n} xe" neo trên biển P (nhãn trên cột có thật, không phải ghim nổi). Chưa có điện thoại.
- **1 Bãi ký túc xá `/#bai-ky-tuc-xa`.** Máy xuống gò, cao 1,4 m, cách hàng xe 4 m, 35 mm. Chữ ở trên, hàng xe chạy ngang nửa dưới khung. Thẻ pin trên từng xe điện; N-03 mờ dần, thẻ thành "Pin yếu, không cho thuê".
- **2 Mở khóa `/#mo-khoa`.** Dolly vào nhãn QR trên hộp điều khiển N-05 (theo CAD), 50 mm. Màn quét QR trầy rồi màn nhập mã N-05. Khóa bánh nhấc, dải đèn đỏ sang bạc hà.
- **3 Qua cầu `/#qua-cau`.** Nhìn từ ghi đông N-05 ở tầm mắt người lái, không thấy người lái. Xe có trần 15 km/h. Xe buýt nội bộ trước N1, xe đạp chạy ngược chiều, lá rơi trên rạch.
- **4 Tới lớp `/#toi-lop`.** Máy lên cao chừng 4 m nhìn xuống ô đỗ, chương đứng lâu nhất. Thẻ chốt 3.300đ, dòng tuyến Bãi ký túc xá → Bãi giảng đường.
- **5 Ra đường lớn `/#ra-duong-lon`.** Buổi chiều, ngang tầm mắt ở Bãi quảng trường nhìn về sảnh N1; N-12 đứng trọn giữa khung; màn chụp ảnh đội mũ (mũ dựng bằng script, không mặt người). Cú cẩu lên chừng 150 m: tiêu cự 35 → 85 mm, tilt-shift tăng, vạch Vùng hoạt động của scooter điện hiện theo ranh khuôn viên.
- **6 Sang cơ sở B, A `/#sang-co-so-b-a`.** Sa bàn bản C: nền bản đồ in kín mặt bàn (khối trắng ngà thấp dần khi xa tuyến), ba cơ sở nhô thành bệ có vách đất, dải phố dọc tuyến có màu; nhà quanh B, A hạ thấp; chữ UEH nóc B phóng gần gấp đôi; xe phóng to; tuyến nét mảnh có quầng; dấu phanh ngay trước B, không giữa vòng xoay. Tuyến vẽ xong trước khi xe chạy, thẻ ước tính ở đầu tuyến; máy bay theo xe; tới B thẻ chốt; xe đạp nối sang A.
- **7 Bản đồ xe `/#ban-do-xe`.** Máy chúc thẳng đứng, ép phẳng thành MapLibre. Bốn ghim bãi Cơ sở N và bãi A, B mang số thật; không vẽ tuyến chương 6; chấm xe xếp lưới quanh tâm bãi; bảng "Bãi nào còn xe", giá ví dụ ba loại xe, nút "Đăng nhập để thuê xe"; bảng có dòng chờ và dòng báo lỗi.
- **Khổ dọc 390.** Thẻ đáy thay điện thoại thu nhỏ: một số lớn, tối đa hai dòng, chữ từ 13 px, chạm đáy màn hình. Mỗi chương có điểm đặt máy dọc riêng để thẻ không che chủ thể. Thanh trên luôn có "Xem bản đồ xe".
- **Mức đời sống 1:** xe đội ta chạy theo làn, xe buýt nội bộ, lá rơi, mặt nước gợn, bóng lá lay. Không có người.
- **Thanh điều hướng, nút, màu, phông:** giữ như bản 30/11 (viên thuốc trắng bo 48 px; "Đăng nhập" nút đen bo 8 px; Barlow Condensed 700 in hoa cho tiêu đề, cao dòng 1,04; Be Vietnam Pro cho câu phụ; bạc hà chỉ cho nhãn nhỏ và trạng thái mở khóa; chấm scooter tròn teal, xe đạp điện tam giác mực, xe đạp vuông xám).
- **Đã bị bác, không làm lại:** ghim P nổi 3D, chấm và vệt GPS đỏ, thanh tiến trình góc dưới, chữ bọc khung hay kính mờ, nền tối, điện thoại vẽ lên texture 3D, studio và bệ trưng bày, điện thoại khổng lồ, người đi bộ và người lái ở cự ly gần, chương "giữa hai tiết".

## Bài học từ các đợt trước và từ bản thử

- **Kích thước phải đo trên mặt bằng thật.** Bản thử khối xám to hơn thật 1,7 lần; chuyến Bãi giảng đường → Bãi tòa N1 "0,5 km" thực ra chừng 100 m nên bị bỏ.
- **Độ lệch 63 m** của mặt bằng Cơ sở N làm bãi lệch nhà thật trên MapLibre (sửa ở 3.7). Bãi ký túc xá đứng đầu `STATIONS` thì mã xe đánh lại và `STATUS_OVERRIDES` trỏ sai xe (3.7).
- **Mô hình rút gọn trông thô ở 2–5 m:** mọi xe trong 8 m quanh máy dùng mô hình chi tiết.
- **Chữ 5–8 px trên màn 3D không đọc được:** điện thoại dựng HTML; khổ dọc dùng thẻ đáy chữ từ 13 px.
- **Xe phải có trần tốc độ** để cuộn mạnh không làm xe nhanh hơn xe thật.
- **Cơ sở A, B quá nhỏ ở tầm thành phố** (chừng 12 px): cần bệ, nhãn và hình khối nhận ra được.
- **Cây gần máy lộ đa giác, ruộng xa như bàn cờ.** Trước khi rải cây, kiểm đường ngắm từ máy tới chủ thể: ở chương 0 ba cây non và gò cỏ che mất bãi.
- **`smoothRoute` cắt góc:** điểm xe ra khỏi ranh khuôn viên phải tính trên tuyến gốc, không trên tuyến đã làm mượt.
- **Bloom (mipmapBlur) sinh NaN** dưới bộ ánh sáng giống ảnh khi chụp ở DPR 2, làm khung đen; tách từng hiệu ứng để tìm, bỏ hoặc kẹp Bloom.
- **Cạnh sàn mái lộ ở các đoạn tường lùi** thành viền cam; dựng thân sàn trắng và lớp mặt mỏng.
- **Dấu đặt giữa vòng xoay** đọc thành đảo giao thông; dấu sự kiện đặt trên đoạn thẳng và có nhãn.
- **Ô đỗ thật cách nhau 0,78 m**, chưa tới 2 px ở mức phóng chương 7; vẽ đúng chỗ thì chấm chồng thành vệt, nên xếp lưới.
- **Người ma-nơ-canh và người lái ở cự ly gần** bị soát đánh trượt; trang không có người.
- **Nhãn mã trên mô hình phải theo seed:** `xdd.glb` của bản thử in "N-07" trong khi cảnh gọi xe đó là N-12.
- **N1 có hai vật liệu khác nhau** giữa chương 3 và chương 5, vì bản thử không sửa `campus-n.glb`; sửa trong mô hình Cơ sở N khi build.
- **Sa bàn bản thử quá nặng:** `saban-tuyen.glb` 12,9 MB, `saban-nen.glb` 4,7 MB. Phải lượng tử hóa, gộp, cắt mức chi tiết theo khoảng cách và tải nền sau chương 4.
- **Câu phụ thuật lại hình thì đọc như AI lan man** (audit giọng 13/12): mỗi ý xuất hiện ba lần ở tiêu đề, hình và câu phụ.

## Asset dùng lại

- Bản thử cổng b: route `/dev/thu-chuong?c=<mã>` và `/dev/thu-ban-do` (`web/src/routes/dev/thu/`: `ThuChuong.tsx`, `ThuPhone.tsx`, `ThuBanDo.tsx`, `Saban.tsx`, `saban-geo.ts`, `presets.ts`, `thu.css`). Ảnh hai khổ và ba lượt soát ở `ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo5/cong-b/`; bộ khung đã chốt với chữ cuối ở `cong-b/chot/` và hai tấm tổng `cong-b/tong-chot-1440.png`, `tong-chot-390.png`.
- Script mô hình: `tools/models/src/ktx/` (`ktx.ts`, `xdd.ts`, `lienket.ts` rạch cầu đường, `xebuyt.ts`, `mu.ts`, `baigd.ts`, `bui.ts`, `flora.ts`, `saban.ts`, `nguoi.ts` không dùng), chạy bằng `node src/build-thu.ts <tên>` xuất ra `web/public/models/thu/`. Bản liệt kê chi tiết ảnh đã duyệt: `.working/redo5/ktx-chi-tiet.md`, `.working/redo5/xdd-chi-tiet.md`.
- Từ đợt E, F, G: rig máy quay, điện thoại nổi HTML, mặt nổi và tuyến A–B–N, hạ cánh MapLibre và `landingView.ts`, thanh điều hướng viên thuốc, nhãn QR trầy, khóa bánh và dải đèn của N-05.

## Cross-Story Dependencies

- 3.7 trước 14.9 (đặt KTX và Bãi ký túc xá đúng hệ sau khi sửa độ lệch) và trước 14.13 (số xe thật, mã xe theo seed).
- 13.4 → 14.9; 13.3 → 14.10; 13.1 → 14.11.
- 14.9, 14.10 → 14.11 → 14.12 → 14.13 → 14.14 → 14.15 → 14.16.
- 14.15 dùng chung lớp bản đồ với đơn vị 4.5 (báo lỗi lớp bản đồ, bảng trượt khổ dọc của `/app`); phần Khách của 4.4 đã xong.
- Việc hoãn đã chuyển vào: 14.12 (gom mốc tiến độ, test), 14.13 (giá từ `/public/tariffs`, khớp bãi theo id), 14.15 (dòng chờ, dòng lỗi, ẩn nhãn địa danh), 14.16 (trang tĩnh có bảng bãi và giá sinh viên).
