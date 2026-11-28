# Epic 13 Context: Giám sát 3D Cơ sở N và mô hình xe

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Dựng bộ mô hình 3D bằng code (scooter điện N-05, xe đạp điện, xe đạp, Cơ sở N với bãi xe và Dock sạc), sinh lúc build ra GLB nén. Một bộ mô hình này dùng chung cho cảnh giám sát 3D của web quản trị, ba điểm nhấn 3D trong app người thuê và trang mở đầu điện ảnh (Epic 14). Trên nền đó, Nhân viên vận hành bật công tắc 3D để xem 50 Xe chạy theo thời gian thực trong sân trường Cơ sở N, bấm Xe hoặc Bãi xe để thao tác như trên bản đồ 2D, và thấy Cảnh báo ngay trong cảnh. Bản đồ 2D luôn là phương án chính: 3D là lớp nâng lên, không được lấy thời gian của luồng chính. Chất lượng mô hình là điểm người làm đồ án chê nhiều nhất ở các bản thử ("trông như CAD thô", "hơi low polygon, hơi phẳng", "chữ mờ"), nên mức hoàn thiện của epic này quyết định cả trang mở đầu.

## Stories

- Story 13.1: Đường ống sinh mô hình 3D lúc build
- Story 13.2: Mô hình scooter điện N-05
- Story 13.3: Mô hình xe đạp điện và xe đạp
- Story 13.4: Mô hình Cơ sở N, bãi xe và Dock sạc
- Story 13.5: Cảnh 3D giám sát với Xe thời gian thực
- Story 13.6: Panel xe, panel bãi và cảnh báo trong cảnh 3D
- Story 13.7: Điểm nhấn 3D trong app người thuê

## Requirements & Constraints

- Cảnh 3D Cơ sở N có tòa nhà, Bãi xe, Dock sạc và Xe (mô hình theo Loại xe) chạy theo dữ liệu thời gian thực; bấm Xe hoặc Bãi xe để xem trạng thái và thao tác (khóa/mở, còi, vào/ra bảo trì); chuyển qua lại với bản đồ 2D. Câu kiểm chứng: bấm một Xe trong cảnh, khóa từ panel, Xe đổi trạng thái khi Trình giả lập xác nhận.
- Hiệu năng: ≥ 30 FPS trên laptop demo với 50 Xe (có bộ đếm FPS để kiểm); cảnh tải xong ≤ 5 giây; Xe trong cảnh trễ ≤ 10 giây so với dữ liệu.
- Điểm nhấn trong app (thẻ xe, màn Đang mở khóa, màn Kết thúc chuyến) chạy trên điện thoại 360 px và không làm chậm màn quá 2 giây so với bản ảnh tĩnh.
- GLB xe, campus và PMTiles đều tải qua tunnel ngrok miễn phí (1 GB/tháng), nên phải nhỏ; mỗi GLB có báo cáo số tam giác và kích thước lúc build.
- Không có WebGL: công tắc 3D bị tắt kèm một câu giải thích, bản đồ 2D đủ chức năng, thẻ xe dùng ảnh tĩnh. Đang tải: bảng nổi đã có dữ liệu, vùng cảnh hiện nền tĩnh, không màn chờ che tất cả.
- Giảm chuyển động: máy quay chuyển tức thì (không bay), xe trong thẻ đứng yên, thông báo nổi không trượt.
- Mọi thao tác trong cảnh có lối tương đương trong bảng nổi hoặc danh sách, kiểm bằng bàn phím.
- Web quản trị và cảnh 3D chỉ cho laptop từ 1366 px, không làm bản điện thoại.
- Sáu story có giao diện (13.2–13.7) chỉ đóng khi qua review của giám đốc thẩm mỹ trên bản chạy thật, đối chiếu DESIGN.md, EXPERIENCE.md và mockup ghi trong story (`mockups/storyboard.html` bảng mô hình, `mockups/3d/scene-830.png`, `mockups/admin-3d.html`, `mockups/app-flow.html`).

## Technical Decisions

- **Stack ghim:** three **0.187.0 đúng** (postprocessing cần dưới 0.188), @react-three/fiber 9.8.2 (cần React dưới 19.4, đã ghim 19.3.1), @react-three/drei 10.7.9, @react-three/postprocessing 3.2.2, @gltf-transform 4.5.1 (meshopt), manifold-3d 3.5.5. Không dùng R3F 10 (alpha), không Theatre.js, không mô hình từ Fusion hay Blender.
- **Trình vẽ:** `WebGLRenderer` cho mọi cảnh của epic này, hậu kỳ SMAA + N8AO, DPR tối đa 1,5, làm nóng shader bằng `compileAsync`. WebGPU chỉ được xét cho trang mở đầu sau spike 14.1, không áp cho giám sát hay app.
- **Đường ống mô hình (13.1):** workspace npm `tools/models/`, `npm run build:models` sinh GLB vào `web/public/models/`. Hình học dựng bằng LatheGeometry (bánh, moay-ơ, trục), ExtrudeGeometry có vát (sàn xe, chắn bùn, hộp pin), TubeGeometry theo spline (ghi đông, khung, dây phanh), manifold-3d cho cộng trừ khối (kết quả kín; phải tự `delete()` từng đối tượng vì WASM không tự dọn). Mọi phép tính hình học chạy lúc build, trình duyệt chỉ tải GLB. Nạp ở `web/src/three/models.ts` có giải nén meshopt. Đặt tên node cho phần cần hoạt cảnh (khóa bánh, dải đèn) và phần cần đổi màu riêng.
- **Một phép quy đổi tọa độ:** script mô hình import đúng `web/src/three/geo.ts → geoToScene(lon, lat)` (1 đơn vị = 1 m, +X đông, −Z bắc, gốc là hằng số tâm Cơ sở N), không chép công thức. Campus dựng từ cùng trích xuất OSM với nền PMTiles. Vị trí Bãi xe trong cảnh lệch dưới 1 m so với `geoToScene` của tọa độ trong CSDL.
- **Một GLB mỗi Loại xe, kèm bản rút gọn:** cùng tệp dùng cho trang mở đầu, thẻ xe, màn mở khóa, kết thúc chuyến và giám sát; bản rút gọn cho xe ở xa và đàn xe, đủ nhỏ để 50 Xe đạt ≥ 30 FPS.
- **Cảnh giám sát (13.5):** cảnh nằm ở `web/src/three/monitor/`, tải lười để gói three không vào lần tải đầu của web quản trị; một WebGL context, rời màn thì gỡ cảnh và giải phóng tài nguyên, tab ẩn thì dừng. Xe vẽ bằng `InstancedMesh` theo Loại xe, vị trí nội suy giữa hai bản tin. Vị trí đọc chung một store với bản đồ 2D, cấp từ luồng SSE duy nhất `GET /api/v1/stream`; state cục bộ của cảnh là một store Zustand duy nhất. Không `setState` theo từng bản tin: ghi vào store ngoài React, đọc trong `useFrame`, nội suy bằng `damp`. Có thể dùng `frameloop="demand"` và `invalidate()` khi có thay đổi.
- **Chữ trên cảnh** là HTML đè, không dùng `Text` của drei. Chỉ gắn `<Html>` cho vật đang trỏ hoặc đang chọn, không cho mọi xe. Panel dùng nền đặc, không kính mờ.
- **Ngân sách gợi ý (đo lại trên laptop thật):** tổng dưới khoảng 200 nghìn tam giác ở 1366×768 đồ họa tích hợp, texture tối đa 1024 px (KTX2 nếu được), vật lặp (xe, cây, vạch kẻ) dùng instancing.
- **Chất lượng hình (bắt buộc, không low-poly):**
  - Bo và vát cạnh ở mọi khối là khác biệt lớn nhất giữa "CAD thô" và "sản phẩm"; độ chi tiết đều giữa các mô hình đứng cạnh nhau.
  - Vật liệu: `MeshPhysicalMaterial` clearcoat cho sơn thân teal `#005f69`, anisotropy cho kim loại xước, transmission cho hộp pin trong; normal map sinh bằng code (gai lốp, vân nhựa, mạch gạch vỉa hè); vết bẩn nhẹ để bề mặt không phẳng lì. Tán cây và hàng rào dùng cụm lá có alpha (alpha-to-coverage), không khối cầu hay hộp chữ nhật; hàng rào bo tròn, bịt kín đầu mút.
  - Ánh sáng: studio xem xe dùng HDRI cộng 2–3 đèn tấm, tone mapping ACES, tách cường độ chiếu sáng môi trường khỏi cường độ phông. Campus dùng nắng có hướng, bóng mềm; vật tĩnh nên nướng sẵn AO hoặc lightmap; bóng chỉ vẽ lại khi có vật đổi chỗ.
  - Chữ, QR trên vật thể (nhãn QR hộp pin, chữ UEH) phải nét ở cự ly gần nhất máy quay chạm tới. Texture chữ vẽ gấp đôi độ phân giải, anisotropy 16, ít khối chữ, cỡ rất lớn; phóng vật đủ lớn khi nó là chủ thể; chụp ảnh 1440 và tự đọc trước khi đưa xem.
- **Lỗi đã gặp ở bản thử, phải tránh từ đầu:** z-fighting khi hai mặt trùng độ cao (cách nhau vài mm, không để mặt trùng nhau); bóng PCF của three 0.18x nhấp nháy khi máy nhích (dùng góc mẫu cố định, đèn và vùng bóng bám lưới texel); vân mịn hơn một pixel gây nhiễu (mờ dần theo `fwidth`); khoảng nhìn gần/xa của máy đặt theo khoảng cách; giật khi vật mới hiện ra vì chưa làm nóng shader, texture và geometry. Có cờ gỡ lỗi kiểu `?noao`, `?noshadow`.
- **Lưu ý nguồn:** `.claude/skills/design-hybrid/references/scene-3d.md` còn ghi mô hình low-poly, xuất từ Fusion, DPR tới 2 và ưu tiên mô hình CC0. Các điểm này đã bị spine thay (dựng bằng code, không low-poly, DPR ≤ 1,5). Phần HUD, cảm giác tương tác và hiệu năng của tệp đó vẫn dùng được.

## UX & Interaction Patterns

- **Màn giám sát 3D (3D-01 đến 3D-04):** cùng màn bản đồ đội xe, bật bằng `segmented-toggle` 2D/3D ở thanh công cụ. Đổi qua lại giữ nguyên bộ lọc, Xe đang chọn và bảng nổi. Bố cục bảng nổi: dải KPI góc trên trái, hàng việc (bản thu gọn) góc trên phải, chú thích trạng thái dưới trái, panel xe hoặc panel bãi bên phải. Ở 1366×768 các bảng không che quá khoảng 40% cảnh, panel chi tiết chỉ mở khi có vật được chọn.
- **Thanh máy quay:** góc dựng sẵn Toàn cảnh, Giảng đường, Tòa N1, Quảng trường, cùng nút xoay, phóng to, thu nhỏ. Giới hạn phóng thu; không lật cảnh hay chui xuống đất.
- **Chọn hai chiều:** bấm trong cảnh thì danh sách đánh dấu đúng dòng, bấm trong danh sách thì máy bay tới. Chỉ có một trạng thái "đang chọn" dùng chung. Khi trỏ: con trỏ đổi, vòng sáng nhẹ, nhãn tên. Khi chọn: máy lướt tới trong khoảng 500–700 ms và dừng lệch để panel không che vật.
- **Panel xe:** cùng nội dung và lệnh như bản 2D (trạng thái, chuyến hiện tại, tốc độ, pin, bản tin gần nhất, khóa, mở, còi, vào/ra bảo trì). Lệnh chờ xác nhận tối đa 30 giây. Khóa Xe đang chạy thì mở bước hỏi lại tại chỗ. Xe chỉ đổi trạng thái trong cảnh sau khi Trình giả lập xác nhận.
- **Panel bãi:** đang đỗ trên sức chứa, số sẵn sàng và thời gian hết xe, dự báo cao điểm kế tiếp, danh sách Xe ở bãi. Lối duy nhất ra ngoài là "Xem bảng bãi ở tab Vận hành".
- **Cảnh báo trong cảnh:** cột sáng đỏ `danger` trên xe, vòng quầng dưới chân, nhãn khối mực ghi mã xe và việc. Thông báo nổi (khối mực 380 px) bấm vào thì máy bay tới xe. Cảnh báo luôn nằm lại trong danh sách và chuông +1.
- **Xe trong cảnh:** sáu trạng thái dùng cùng màu và dấu hình như bản đồ 2D (sẵn sàng, đã đặt giữ, đang chạy, pin yếu, bảo trì, mất kết nối); màu không là tín hiệu duy nhất. Trạng thái đọc được ngay trên vật (vòng màu dưới xe kèm dấu). Sống động bằng dữ liệu thật, không thêm chuyển động giả.
- **Scooter N-05 (13.2):** thân sơn teal, hộp pin có nhãn QR đọc được khi máy đẩy sát, chữ UEH, dải đèn đổi từ đỏ sang bạc hà `#d1ffca` khi mở khóa, khóa bánh nhấc và hạ được, ghi đông đủ tay nắm, cần phanh, tay ga, giá kẹp điện thoại. Đỏ chỉ dùng cho cảnh báo; trả xe xong thì khóa màu tối, đèn bạc hà dịu.
- **Xe đạp điện, xe đạp (13.3):** xe đạp điện khung thấp, pin trên ống chéo, giỏ trước (mức chi tiết vừa); xe đạp khung kim cương, nan hoa và xích là texture (vừa thấp).
- **Cơ sở N (13.4):** phải giống ảnh flycam: mặt bắc giảng đường (băng cửa kính, lõi thang kính xanh), chữ UEH ở quảng trường, hai hồ, dải cây đại lộ Nguyễn Văn Linh, mái cam có pin mặt trời, cây cau, đèn đĩa, mái che bãi, vạch ô đỗ, Dock sạc. Chi tiết cao dọc tuyến Giảng đường – Tòa N1, thấp phần còn lại. Có dạng phẳng và dạng khối chung hình học. Ba bãi: Giảng đường, Tòa N1, Quảng trường (37 Xe ở Cơ sở N).
- **Điểm nhấn app (13.7):** xe xoay chậm trong thẻ xe; ở màn Đang mở khóa, khóa bánh hạ khi mở thành công; ở màn Kết thúc chuyến, xe đứng trong bãi. Không chữ nội bộ trên màn (không "máy quay", "panel").

## Cross-Story Dependencies

- 13.1 cần 1.9 (`geoToScene`, PMTiles, trích xuất OSM). 13.2 cần 13.1; 13.3 cần 13.2 (đồng đều chi tiết và vật liệu). 13.4 cần 13.1 và 3.1 (vị trí Bãi xe, Dock sạc trong seed).
- 13.5 cần 13.3, 13.4 và 5.7 (bảng nổi, dải số), cùng 5.2 (store vị trí, SSE). 13.6 cần 13.5, 12.2 (dự báo cho panel bãi) và dùng lại panel, lệnh của 5.3, 5.4, Cảnh báo của 5.5, 5.6. 13.7 cần 13.3 và 4.14 (màn Kết thúc chuyến); thẻ xe 4.4 đang để ảnh tĩnh chờ story này.
- Kế hoạch trình giao diện 2/12 gộp story theo đợt: đợt B = 1.9 + 13.1; đợt C = 3.1 + 4.1 (seed, cần trước 13.4); đợt D = 13.2 + 13.4. 13.3, 13.5, 13.6, 13.7 chưa có đợt trước thứ Tư.
- Khi trễ tiến độ thì thu gọn Epic 14 trước, không cắt Epic 13, vì cảnh giám sát mang một yêu cầu đã nộp.

## Phần Epic 14 dựa trên mô hình Epic 13

Đợt E–G của kế hoạch 2/12 gộp các story này ngay sau đợt D, nên mô hình Epic 13 phải đáp ứng cả nhu cầu của trang mở đầu ngay từ lần dựng đầu.

- **14.2 Điện thoại và nền studio:** cùng đường ống `tools/models` và chuẩn vật liệu, ánh sáng của 13.2. Màn hình điện thoại là texture vẽ gấp đôi, đổi theo nhịp, đọc được khi máy đẩy vào 24 mm. Nền studio là mặt cong xám ấm, nắng có hướng, bóng mềm. Scooter 13.2 phải đẹp trong chính studio này. Theo epics, 14.2 phụ thuộc 14.1, nhưng spike 14.1 đã dời sau thứ Tư, nên 14.2 dựng trên WebGL.
- **14.3 Mặt nổi A–B–N:** dùng chung trích xuất OSM và hình học với campus 13.4 và bản đồ 2D. Cần đổi mức chi tiết và có sương xa khi máy kéo từ vài trăm mét lên vài km.
- **14.4 Máy quay:** cặp `CatmullRomCurve3` đi qua chính các mô hình 13.2 và 13.4, nên cự ly gần nhất của từng mô hình lấy theo đường máy này: dolly 65 mm vào hộp pin, góc ghi đông 24 mm cao 1,1 m, ngang mắt 1,6 m, góc cao 4 m.
- **14.5 Nhịp 0–2b:** cần dạng phẳng và dạng khối chung hình học của 13.4 (bản đồ phẳng dựng lên thành Cơ sở N, chấm sáng thành chiếc N-05). Cần nhãn QR trên hộp pin đọc được khi khung quét khớp, và tham số khóa bánh, dải đèn của 13.2.
- **14.6 Nhịp 3–4:** cần ghi đông đủ chi tiết và giá kẹp điện thoại của 13.2 (máy đặt ngay trên ghi đông), cùng ô đỗ sáng bạc hà, khung chụp bốn góc, mái che bãi của 13.4.
- **14.7 Nhịp 5a–6:** cần xe đạp điện của 13.3 (rời bãi ra cổng, nhãn "Đi cơ sở B"), đàn xe rút gọn của cả ba Loại xe, và dạng phẳng của 13.4. Khung cuối phải trùng từng điểm với lớp MapLibre (sai lệch dưới vài pixel ở 1440), nên `geoToScene` và hình học campus phải chính xác.
- **Rủi ro cần chốt sớm:**
  - Bảng mô hình cho thấy xe đạp điện và xe đạp xuất hiện ở nhịp 1 và 5, nhưng 13.3 không nằm trong đợt nào trước thứ Tư. Nên kéo 13.3 vào đợt D, hoặc chấp nhận tạm dùng bản rút gọn ở đợt F–G.
  - EXPERIENCE.md cho phép Cơ sở N "to hơn thực tế", nhưng 13.4 đòi Bãi xe lệch dưới 1 m và nhịp 6 đòi trùng MapLibre. Chỉ được phóng to vật thể và chi tiết, không giãn tọa độ.
