# Việc hoãn lại

- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-khung-repo-docker-compose.md`
  summary: Kiểm luồng SSE `/api/v1/stream` qua Caddy không bị đệm (chưa xác minh; nếu đúng là mức medium).
  evidence: Đã bỏ nén khỏi `/api`; cần chạy SSE thật qua Caddy ở story 1.5 để chắc.
  triage_2026_12_13: giữ, làm ở 1.5 (nền tảng)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-a-1-6-1-7-khung-frontend-linh-kien.md`
  summary: Client SSE cần một luồng dùng chung cho cả phiên (provider/hook), trạng thái `unauthorized` khi `/api/v1/stream` trả 401, và độ trễ ngẫu nhiên khi nối lại.
  evidence: `openStream` hiện là hàm tạo luồng rời; EventSource không cho biết mã HTTP nên 401 sẽ nối lại mãi. Làm cùng story 1.5 khi có endpoint stream thật (review đợt A, Blind Hunter).
  triage_2026_12_13: giữ, làm ở 1.5 (nền tảng)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-a-1-6-1-7-khung-frontend-linh-kien.md`
  summary: Nhãn "Còn 26 xe ở Cơ sở N" và hai nút trên trang mở đầu tạm đang là chữ cố định; nối số xe thật từ API công khai và trỏ "Đăng nhập" tới màn đăng nhập.
  evidence: Đợt C dựng API công khai và seed 50 xe; Epic 2 có màn đăng nhập. Trang mở đầu tạm sẽ bị bản điện ảnh (đợt E–G) thay.
  triage_2026_12_13: chuyển 14.13 (số xe thật, nút Đăng nhập theo kịch bản mới); bản trang tạm đã bị thay
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-b-1-9-13-1-ban-do-geo-duong-ong-mo-hinh.md`
  summary: Bản đồ người thuê ở khổ 360 cần gom cụm chấm theo bãi khi nhìn xa, và cần cách chọn xe bằng bàn phím hoặc trình đọc màn hình (danh sách xe thay cho chấm trên canvas).
  evidence: Review đợt B (Blind Hunter, giám đốc thẩm mỹ). Chấm trong cùng bãi sát nhau khi khung hẹp; chấm chỉ bấm được bằng chuột hoặc chạm. Làm ở Epic 4 (bản đồ người thuê, story 4.4).
  triage_2026_12_13: chuyển 4.5 (bản đồ Người thuê)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-b-1-9-13-1-ban-do-geo-duong-ong-mo-hinh.md`
  summary: Chạy `build:models` trong bước kiểm tự động (so GLB sinh lại với GLB đã commit), và sinh glyph Be Vietnam Pro thay Noto Sans cho nhãn bản đồ.
  evidence: Đường ống hiện chỉ có mô hình mẫu; khi đợt D thêm mô hình thật thì GLB đã commit có thể lệch mã nguồn. DESIGN chỉ định ba phông, Noto là tạm (review đợt B).
  triage_2026_12_13: giữ: `build:models` trong bước kiểm làm cùng 14.11 (`verify`); glyph Be Vietnam Pro làm cùng 4.5 (nhãn bản đồ)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-c-3-1-4-1-du-lieu-nap-san-bang-gia-api-cong-khai.md`
  summary: Cách xoay `SIM_PROVISION_KEY` (băm lại khóa cho Xe giả lập đã có) và ghim giá trị mã thiết bị, mã QR tất định.
  evidence: Đổi khóa sau khi nạp thì Trình giả lập không xác thực được với Xe cũ; chưa có Trình giả lập hay in QR dùng các giá trị này (review đợt C). Làm ở Epic 3.
  triage_2026_12_13: giữ, làm ở Epic 3 (3.4 Trình giả lập)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Mục kiểm phép khớp mặt bằng Cơ sở N với OSM trong `tools/models/src/verify.ts` quá lỏng (chỉ 2 đỉnh đại lộ, không kiểm trục dọc đại lộ).
  evidence: Chưa kiểm chứng. Đo lại phép khớp lệch X0 khoảng 12 m hoặc lệch vuông góc tới 19 m rồi tính lại số backend qua planToScene thì mọi mục vẫn đạt; cần lấy mẫu dọc đoạn đại lộ (tim hai làn gần py 440 và 497) và một mốc dọc đại lộ (giữa ranh giới OSM gần x 305).
  triage_2026_12_13: giữ (mô hình Cơ sở N), làm cùng 14.9 và 14.11 khi mở rộng ranh về phía nam
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Tòa N1 thiếu trụ trắng sâu khung khoang giữa, mái đón công-xôn có nan và đèn âm, tường má bậc granite đen, chậu lớn và bụi hoa dày.
  evidence: Giám đốc thẩm mỹ đợt D, mục phải sửa 5; người làm đồ án chọn để sang đợt E (29/11).
  triage_2026_12_13: giữ (mô hình Cơ sở N), làm theo khung máy mới ở 14.11–14.14
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Quảng trường thiếu bồn hoa hai bên thềm, dải bụi hoa đỏ cam mép nam, cây thật thay đĩa trên đảo hồ.
  evidence: Giám đốc thẩm mỹ đợt D, mục phải sửa 6 (phần còn lại; chữ UEH giữ theo phối cảnh đã chốt).
  triage_2026_12_13: giữ (mô hình Cơ sở N), làm theo khung máy mới ở 14.11–14.14
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Gạch lát quảng trường và vỉa hè xám trắng gần cháy sáng; ảnh 360 là gạch be hồng hoa văn bát giác, viền đá xám.
  evidence: Giám đốc thẩm mỹ đợt D, mục phải sửa 7.
  triage_2026_12_13: giữ (mô hình Cơ sở N), làm theo khung máy mới ở 14.11–14.14
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Mái giảng đường cần phủ gần kín pin mặt trời theo flycam; sân trong cần tường trắng có hành lang, nền cỏ, lối chữ thập, cây bàng.
  evidence: Giám đốc thẩm mỹ đợt D, mục phải sửa 8.
  triage_2026_12_13: giữ (mô hình Cơ sở N), làm theo khung máy mới ở 14.11–14.14
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: 12 mục nên sửa của giám đốc thẩm mỹ đợt D: xe đạp điện (chắn bùn, giỏ, motor), xe đạp (yên, chắn bùn, màu đội xe), bóng lấm tấm, mảng be trùng cao độ, cổng và công viên (phông chữ, ô tô), mái che bãi tôn sóng, hàng rào và tay vịn, nhựa đường, đèn đĩa bạc, nội thất sau kính, người và xe, hậu kỳ ống kính.
  evidence: Chọn theo khung máy quay của trang mở đầu ở đợt E.
  triage_2026_12_13: phần xe đạp điện và xe đạp sang 14.10; phần còn lại giữ, làm theo khung máy mới ở 14.11–14.14
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Bố cục nhịp 1 và nhịp 4 (đợt F): N-05 chi tiết phải là chủ thể giữa khung; hàng xe phía sau cách khoảng 8 m nên dùng mô hình chi tiết (bản rút gọn trông thô ở 2–5 m) và xếp hàng gọn; ở Bãi tòa N1 đàn xe rút gọn che ô đỗ.
  evidence: Ảnh chụp đợt E ở u 0,16 và 0,72: đàn xe rút gọn chen sát máy, N-05 mảnh và tối ở 5 m. Đợt E đã chừa trống 4 m quanh chỗ N-05 đứng; thêm ebike.glb, bike.glb (≈ 1,1 MB) phải tính lại ngân sách 4 MiB.
  triage_2026_12_13: đóng (kịch bản mới thay); bài học: đàn xe rút gọn trông thô ở 2–5 m, chép vào epic-14-context.md mới
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Nhịp 2b (đợt F): khung máy phải thấy rõ tuyến vẽ dần trên mặt đường về Bãi tòa N1; hiện tuyến chỉ là vệt mảnh ở xa vì mắt máy sát bánh trước nhìn về đường bắc cách 17 m.
  evidence: Ảnh u 0,33 đợt E; khóa 2b đổi từ v4 bằng planToScene nên điểm nhìn gần hơn 1,7 lần.
  triage_2026_12_13: đóng (kịch bản mới thay)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Tốc độ chuyến nhịp 3 (story 14.6): tuyến thật dài khoảng 0,3 km mà chuyến kéo khoảng 8 giây, tức nhanh hơn xe thật; AC 14.6 đòi "cuộn mạnh xe vẫn không nhanh hơn xe thật". Mắt máy đợt E cao 1,2 m (AC ghi 1,1 m) cần chỉnh theo ghi đông của mô hình CAD.
  evidence: Trần tiến độ chuyến lấy đúng số của v4 (0,235/8 mỗi giây) đã duyệt; v4 dùng mặt bằng to hơn thật 1,7 lần.
  triage_2026_12_13: đóng (kịch bản mới thay); bài học trần tốc độ xe nằm trong AC 14.14
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Khổ dọc nhịp 0 (story 14.8): điện thoại khổng lồ bị tiêu đề và câu phụ che; EXPERIENCE ghi tên dịch vụ ở trên, điện thoại giữa và bớt nghiêng, hai nút xếp dọc ở đáy, câu phụ chuyển xuống nhịp 1.
  evidence: Ảnh 390 × 844 u 0 đợt E. Đợt E chỉ có khóa máy dọc (pt của v4) và bộ đếm một dòng.
  triage_2026_12_13: đóng (kịch bản mới thay)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Tầm thành phố (đợt G): nhãn ba Cơ sở và ba Loại xe, chú giải "Scooter chạy trong vạch", khung cuối nhịp 6 trùng điểm ảnh với lớp MapLibre; nền Cơ sở A, B trên mặt nổi chỉ khoảng 12 điểm ảnh ở 5b nên cần nhãn hoặc ghim để nhận ra.
  evidence: Ảnh u 0,9 và 1 đợt E: mặt nổi đọc ra đường, kênh, sông nhưng ba Cơ sở chưa nổi bật.
  triage_2026_12_13: đóng (kịch bản mới thay); bài học: nền Cơ sở A, B chỉ khoảng 12 điểm ảnh, nằm trong AC 14.15 (A, B nhận ra được)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Mục "nên sửa" của giám đốc thẩm mỹ đợt E: phông studio lộ mép ở `/dev/dien-thoai`, màn chuyến vẽ tuyến rỗng hai viền, mái đỏ thuần của nhà thể thao (đổi `#b8735f`), chấm teal tối đi qua ACES, màn mờ nhịp 1 và 4 phủ rộng (độ đậm 0,92 tới 30% bề ngang), câu phụ nhịp 3 ở 390 đè tán cọ, cây gần máy lộ đa giác, ruộng xa như bàn cờ khi máy cao.
  evidence: Review thẩm mỹ đợt E (Review Triage Log, dòng T-nên). Làm cùng đợt F theo khung máy.
  triage_2026_12_13: đóng (kịch bản mới thay); bài học về cây gần máy lộ đa giác và ruộng xa như bàn cờ chép vào epic-14-context.md mới
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Nối câu phụ nhịp 0, `SCOOTER_TARIFF` và chữ màn điện thoại với bảng giá API thay vì viết cứng.
  evidence: Seed đổi giá thì bảng nhịp 6 đổi theo còn điện thoại và câu phụ giữ số cũ (Blind Hunter B3).
  triage_2026_12_13: chuyển 14.13 (giá lấy từ `/public/tariffs`)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Bảng nhịp 6 cần dòng chờ và dòng báo không lấy được số khi API công khai chậm hoặc lỗi.
  evidence: Hiện bảng ẩn hẳn, câu phụ vẫn nói số lấy từ hệ thống (B4).
  triage_2026_12_13: chuyển 14.15 (bảng có dòng chờ và dòng báo lỗi)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Trang tĩnh dự phòng thêm bảng bãi và giá sinh viên như nhịp 6.
  evidence: Máy không WebGL mất phần thông tin ra quyết định (B5).
  triage_2026_12_13: chuyển 14.16 (trang tĩnh có bảng 4 bãi và giá sinh viên)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Khớp bãi theo id thay tên, hợp nhất ba cách đếm số xe (bảng, đàn xe, nhãn nhịp 0), gắn thẻ pin theo từng xe thật.
  evidence: Đổi tên bãi trong CSDL thì đàn xe về 0 im lặng; bảng và cảnh lệch 1 xe (B6, B7, B8).
  triage_2026_12_13: chuyển 14.13 (khớp bãi theo id, một cách đếm số xe)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Gom các mốc tiến độ rời rạc (phoneState, BayGlow, LowBatteryScooter) về `story.ts` gắn với `HOLDS`, thêm test cho `smoothRoute`, `chase3Params`, `photoShift`, `batteryAmount`.
  evidence: Chỉnh một nhịp phải sửa nhiều tệp, test không bắt lệch (B12, B15).
  triage_2026_12_13: chuyển 14.12 (gom mốc tiến độ về một chỗ, có test)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Khung máy nhịp 3: tránh bồn cỏ sau tiêu đề, nâng xe khỏi mép dưới ở 1440.
  evidence: Giám đốc thẩm mỹ T3, T11.
  triage_2026_12_13: đóng (kịch bản mới thay)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: (Đã làm 30/11, trừ đường nối nền studio nhịp 0) Khổ dọc 390: màn mờ từ mép trên đậm hơn, xe trong khung nhịp 2b và 3, nhịp 0 nút Đăng nhập trong viên thuốc và đường nối nền studio.
  evidence: Giám đốc thẩm mỹ T9, T10, T17; làm ở story 14.8.
  triage_2026_12_13: đóng (kịch bản mới thay; phần đã làm 30/11 giữ trong mã)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Màn điện thoại 3D nhịp 0: chữ phụ 7–8px khó đọc, mảnh nhãn đường ló ra trái thẻ, vòng sóng ghim N-05 thành lưỡi liềm.
  evidence: Giám đốc thẩm mỹ T15, T16, T17.
  triage_2026_12_13: đóng (kịch bản mới thay); bài học: chữ 7–8px trên màn 3D khó đọc, chép vào epic-14-context.md mới
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Lớp bản đồ nhịp 6 báo lỗi nhỏ và nút thử lại khi API công khai lỗi.
  evidence: Hiện hạ cánh vào bản đồ không có chấm xe, im lặng (Edge Case E11).
  triage_2026_12_13: chuyển 4.5 (lớp bản đồ dùng chung với cú hạ cánh của 14.15)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Chấm xe và thẻ xe dùng được bằng bàn phím, trình đọc màn hình: danh sách xe thay thế, Esc đóng thẻ, trả focus.
  evidence: Chỉ mở thẻ được bằng chuột hoặc chạm canvas (Blind Hunter B14).
  triage_2026_12_13: chuyển 4.5
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Màn đăng nhập thật bằng email trường thay trang đăng nhập tạm `/app/dang-nhap`; thống nhất cách trình với slide.
  evidence: Trang tạm ghi 'sẽ có ở đây' có thể bị coi là yêu cầu chưa làm (B19).
  triage_2026_12_13: giữ, làm ở 2.4 (đơn vị đăng nhập sau khi gộp)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Khổ dọc nhịp 6: bảng trượt 'Bãi nào còn xe' thu gọn khi chạm bản đồ để bấm được chấm ở Cơ sở N.
  evidence: Cơ sở N nằm dưới bảng trượt ở 390 px (B8, E15).
  triage_2026_12_13: chuyển 4.5 (bảng trượt khổ dọc của bản đồ `/app`); khổ dọc của chương cuối thuộc 14.16
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Phần Người thuê của story 4.4 (số dư, nút quét, giữ xe) và deep link QR `/app/x/<qr_token>`.
  evidence: Đợt G chỉ làm phần Khách theo kế hoạch trình 2/12.
  triage_2026_12_13: chuyển 4.5 (đơn vị gộp phần Người thuê của 4.4)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Bản đồ `/app` thêm lớp nhà, sân của Cơ sở N từ mặt bằng mô hình (OSM chưa có nhà trong khuôn viên).
  evidence: Khuôn viên trông trống trên bản đồ xe.
  triage_2026_12_13: chuyển 4.5
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Lớp bản đồ nhịp 6 ẩn nhãn địa danh 'Khu phố …' để khung sạch như khung 3D.
  evidence: Giám đốc thẩm mỹ T15.
  triage_2026_12_13: chuyển 14.15
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Khổ dọc nhịp 5b: một phần ba trên trống, lộ mép mặt nổi A–B–N.
  evidence: Giám đốc thẩm mỹ T17; làm ở 14.8.
  triage_2026_12_13: đóng (kịch bản mới thay)
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Nhịp 5a: ghim P phẳng HTML kèm số xe thật trên ba bãi để kể 'nhiều xe ở các bãi'.
  evidence: Giám đốc thẩm mỹ T19.
  triage_2026_12_13: đóng (kịch bản mới thay)
- source_spec: `_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/EXPERIENCE.md` (bmad-ux 13/12/2026, kịch bản chương lần năm)
  summary: Mặt bằng Cơ sở N trong `tools/models/src/campus/plan.ts` lệch chừng 63 m về tây nam so với vị trí thật, tức (−44, +45) m trong hệ cảnh. Tọa độ bãi trong CSDL và `catalog-n.json` sinh từ mặt bằng này nên lệch theo.
  evidence:
    - Chồng ảnh vệ tinh Esri z19 với nhà và đường OSM: hai lớp khớp nhau.
    - Mặt bằng thì lệch. Dời mặt bằng (+44, −45) m thì giảng đường, N1, nhà mái tôn, chữ UEH ở quảng trường và mái che xanh của Bãi giảng đường đều trùng ảnh. Ảnh chồng và script dựng lại nằm ở `ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo5/do-lech/`.
    - Hệ quả 1: ở lớp MapLibre trên nền OSM, bãi lệch khỏi nhà thật.
    - Hệ quả 2: KTX đo trên ảnh Esri phải trừ đúng độ lệch này thì mới khớp với cảnh.
    - Mục "phép khớp mặt bằng quá lỏng" ở trên là cùng một vấn đề, nay đã đo được độ lệch.
  triage_2026_12_13: làm ở 3.7: sửa X0/Y0 của `planToScene` theo độ lệch đo được, sinh lại `catalog-n.json`, rồi đặt Bãi ký túc xá trong cùng hệ; `verify` thêm mốc dọc và mốc ngang
  resolved_3_7: `LECH_3_7 = [44, −45]` trong `plan.ts`; `verify` thêm mốc tòa N1 so với OSM way 1098307687, nay lệch −1,2 m dọc đại lộ và 2,8 m ngang (trước 3.7 chừng 63 m).
- source_spec: `_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/EXPERIENCE.md` (bmad-ux 13/12/2026)
  summary: Khi Bãi ký túc xá đứng đầu `STATIONS`, mã xe đánh lại tuần tự, nên `STATUS_OVERRIDES` trỏ sai xe.
  evidence:
    - N-03 và N-05 rơi vào KTX đúng như kịch bản mong muốn.
    - N-17 thành xe đạp, mà xe đạp không có pin, nên trạng thái "pin yếu 17%" sai.
    - N-23 đổi bãi.
    - Kịch bản lần năm cần: N-05 pin 82% ở Bãi ký túc xá, N-03 pin yếu 14% ở cùng bãi; tâm Bãi ký túc xá đặt sao cho tuyến tới Bãi giảng đường dài 300 m (UJ-2, 3.300đ).
  triage_2026_12_13: làm ở 3.7 (đặt lại `STATUS_OVERRIDES` theo mã mới)
  resolved_3_7: `STATUS_OVERRIDES` mới (N-03, 04, 05, 07, 12, 29, 36); phần tuyến 300 m tới Bãi giảng đường để story 14.14.

- source_spec: `_bmad-output/implementation-artifacts/spec-3-7-bai-ky-tuc-xa-ranh-co-so-n.md`
  summary: Luồng quản trị khóa xe từ xa dùng N-08 làm xe đang chạy 11 km/h ("Động cơ ngắt ngay"), nhưng theo seed 3.7 N-08 là xe đạp ở Bãi ký túc xá, không có động cơ.
  evidence: EXPERIENCE.md dòng 71, 108, 650–653; epics.md UX-DR16 và story 5.3 (dòng 1724); `web/src/copy/dev.ts:54`. Đổi sang một scooter điện, ví dụ N-28 ở Bãi tòa N1, khi làm story 5.3.
  triage_3_7: chuyển 5.3 (sửa tài liệu và chữ cùng lúc dựng panel xe)
- source_spec: `_bmad-output/implementation-artifacts/spec-3-7-bai-ky-tuc-xa-ranh-co-so-n.md`
  summary: Bãi ký túc xá có trong seed nhưng chưa có mô hình: cảnh 3D của app và giám sát 3D hiện 8 xe KTX đứng trên nền trống phía nam (`Fleet.tsx` xếp theo `row_len`).
  evidence: `campus-n.glb` bỏ qua bãi ngoài mặt bằng (`OFF_PLAN_BAYS` trong `plan.ts`). Mô hình KTX, rạch, cầu thuộc story 14.9.
  triage_3_7: làm ở 14.9
  resolved_14_9: `ktx.glb` dựng Bãi ký túc xá và hai Dock theo `catalog-n.json`; `CampusScene` nạp KTX và đoạn nối; xe đứng trên mặt lát 0,06 m (`KTX_BAY_TOP`).
- source_spec: `_bmad-output/implementation-artifacts/spec-3-7-bai-ky-tuc-xa-ranh-co-so-n.md`
  summary: Gỡ bản thử cổng b sau khi trang `/` mới thay xong: `web/src/routes/dev/thu/` (kèm `data-cu/`, `plan-cu.ts`), `routes/dev/ThuKtx.tsx`, `web/public/models/thu/` (kèm `campus-n-cu.glb`, `relief-abn-cu.glb`), `tools/models/src/build-thu.ts`, và hai dòng loại trừ trong `web/biome.json`, `web/src/styles/tokens.test.ts`.
  evidence: Bản thử giữ khung mặt bằng cũ (lệch 63 m) để khớp các khung đã duyệt; nó không qua biome và luật token.
  triage_3_7: làm ở 14.16
- source_spec: `_bmad-output/implementation-artifacts/spec-3-7-bai-ky-tuc-xa-ranh-co-so-n.md`
  summary: Lint có lỗi từ trước 3.7: `tools/models/src/ktx/*`, `build-thu.ts` (biome: format, import, `useIterableCallbackReturn`), `tools/models/src/lib/textures.ts` (`useLiteralKeys`), `web/src/routes/landing/hud.css` (cảnh báo `noDescendingSpecificity`).
  evidence: `npm run lint -w tools/models` lỗi ở các tệp trên; `hud.css` trùng HEAD. Script `ktx/` là bản thử bmad-ux, làm sạch khi hoàn thiện ở 14.9, 14.10; `hud.css` thuộc trang cũ, gỡ ở 14.16.
  triage_3_7: làm ở 14.9 (ktx, textures), 14.16 (hud.css)
  resolved_14_9: `tools/models` lint sạch (`npm run lint`), GLB không đổi sau khi dọn; `hud.css` còn lại cho 14.16.

- source_spec: `_bmad-output/implementation-artifacts/spec-3-7-bai-ky-tuc-xa-ranh-co-so-n.md`
  summary: Lệnh CLI in chữ Việt sau khi giao dịch đã ghi; trên console Windows cp1252 lệnh thoát mã khác 0 dù CSDL đã đổi.
  evidence: Có từ trước 3.7 (`seed-catalog` ở HEAD đã in "đã thêm"); review 3.7 (Blind Hunter). Sửa bằng `sys.stdout.reconfigure(encoding="utf-8")` trong `main` của `app/cli.py`; hiện README ghi đặt `PYTHONUTF8=1`.
- source_spec: `_bmad-output/implementation-artifacts/spec-3-7-bai-ky-tuc-xa-ranh-co-so-n.md`
  summary: Test vùng scooter chỉ thử ba điểm; cần `ST_Covers` trên cả đường chuyến sáng Bãi ký túc xá → cầu → Bãi giảng đường.
  evidence: Hành lang ranh nam rộng chừng 14 m, có thể lệch khỏi đường nội bộ giữa các điểm thử. Đường nội bộ và tuyến 300 m thuộc story 14.14 (review 3.7, Blind Hunter).
- source_spec: `_bmad-output/implementation-artifacts/spec-3-7-bai-ky-tuc-xa-ranh-co-so-n.md`
  summary: `verify` bỏ qua Bãi ký túc xá; khi có mô hình KTX thật cần kiểm tâm bãi (73,1; 222,7), Dock và `row_len` 12,48 của `catalog-n.json` khớp bãi vẽ trong mô hình, và gốc `KTX_ORIGIN` cộng `LECH_3_7`.
  evidence: `KTX_ORIGIN` trong `tools/models/src/ktx/ktx.ts` vẫn ở khung cũ (cùng bản thử đóng băng); tâm bãi trong seed tính tay từ ktx(56, 0, 34,1) + LECH (review 3.7, Blind Hunter).
  triage_3_7: làm ở 14.9
  resolved_14_9: `verify` kiểm tâm bãi, hai Dock (< 1 m), hàng ô và đế Dock ngoài tường chắn thềm, gốc KTX = bản thử + LECH_3_7, nút gốc `lienket.glb` dời LECH_3_7.
- source_spec: `_bmad-output/implementation-artifacts/spec-14-9-mo-hinh-ktx-rach-cau-duong-noi-bo.md`
  summary: Mặt rạch dùng vật liệu nước tĩnh nên phản chiếu trời, nhìn từ cầu thành dải nhạt; bản thử thay lúc chạy bằng gương phẳng (`takeWater` trong `ThuChuong.tsx`) cho cây, lan can soi xuống nước.
  evidence: Gương phẳng là hiệu ứng của cảnh, không nằm trong GLB; chương 3 (qua cầu) cần nó, giám sát 3D không cần. Nước gợn thuộc chuyển động nền 14.11.
  triage_14_9: làm ở 14.14 (gương), 14.11 (gợn)
- source_spec: `_bmad-output/implementation-artifacts/spec-14-9-mo-hinh-ktx-rach-cau-duong-noi-bo.md`
  summary: Bụi hoa tròn của campus-n (`flower_bush_*`) trông như cục nhựa ở cự ly gần; bản thử thay lúc chạy bằng bụi hoa giấy thẻ lá (`swapBushes`, `thu/bui.glb`). N1 có hai vật liệu khác nhau giữa chương 3 và chương 5 (bài học của epic-14-context).
  evidence: Sửa trong `campus-n.glb`, dùng chung với app và trang `/` cũ; chỉ lộ ở cự ly chương 4, 5.
  triage_14_9: làm ở 14.14
- source_spec: `_bmad-output/implementation-artifacts/spec-14-9-mo-hinh-ktx-rach-cau-duong-noi-bo.md`
  summary: `Daylight` với nắng dưới chừng 10° cho mảng đen cả khi tắt hậu kỳ; ánh dội từ đất màu nâu vàng làm trần ban công KTX ám vàng chanh (bản thử đè lúc chạy `groundColor` #b3afa5 trong `SunTint`).
  evidence: `Daylight.tsx` dùng chung, story 14.9 không sửa: góc bảng tên dùng nắng chiều mặc định thay cho nắng hoàng hôn. Nắng 7:52 của chương 0 và ánh sáng nướng thuộc 14.11, 14.13.
  triage_14_9: làm ở 14.11
- source_spec: `_bmad-output/implementation-artifacts/spec-14-9-mo-hinh-ktx-rach-cau-duong-noi-bo.md`
  summary: `lienket.glb` 1.263 KB: lưới mặt đất 1,25 m không chỉ mục (`toNonIndexed`), 160 lá trên mặt nước, cây hai bờ; `ktx.glb` 1.691 KB (sau soát lượt hai: dương xỉ bằng hình, ô đất, dải lát liền), sát trần 1.700 KB của verify. Lá rơi trong không trung đã bỏ khỏi GLB, chờ hệ hạt lúc chạy.
  evidence: Ngân sách theo chương (lượt đầu ≤ 4 MiB) thuộc 14.11; chương 0 cần `ktx.glb` cùng ba xe, `lienket.glb` tải nền trước chương 3.
  triage_14_9: làm ở 14.11

- source_spec: `_bmad-output/implementation-artifacts/spec-14-9-mo-hinh-ktx-rach-cau-duong-noi-bo.md`
  summary: Hai đầu rạch cụt vuông giữa ruộng; mép ô đất của lienket.glb (chữ nhật) và ktx.glb (chữ nhật xoay) thẳng, khác màu nền ruộng; story 14.12 xem khung nào của máy chương 5 lộ ra rồi kéo dài rạch (hay cho rẽ khỏi ô) và chuyển màu 8–10 m mép đất sang màu ruộng. Soát thẩm mỹ lượt hai thêm: mép thẳng của ô đất KTX phía tây cầu (nhìn chéo từ trên bờ rạch).
  evidence: Giám đốc thẩm mỹ lượt một (N2), ảnh `tm149-review/a/…cam_-175_35_120…`, `…cam_250_35_70…`; có từ bản thử cổng b (cùng script).
- source_spec: `_bmad-output/implementation-artifacts/spec-14-9-mo-hinh-ktx-rach-cau-duong-noi-bo.md`
  summary: Chân trời trống bên phải góc bảng tên (hoàng hôn); thêm vài dải cây dọc bờ ruộng cách 80–150 m trong `farContext()` khi khung máy chương đã chốt (14.12, 14.14).
  evidence: Giám đốc thẩm mỹ lượt một (N5); ảnh thật `ueh-n-ktx-hoang-hon-01.png` có hàng cây, cột đèn, cột điện.
- source_spec: `_bmad-output/implementation-artifacts/spec-14-9-mo-hinh-ktx-rach-cau-duong-noi-bo.md`
  summary: Mép cắt mặt đất campus-n ở z 101 cắt thẳng qua sân lát hồng phía nam N1, lộ tam giác cỏ đậm của lienket.glb ở góc thấp; làm cùng vật liệu, chi tiết quanh N1 (14.14).
  evidence: Giám đốc thẩm mỹ lượt một (nhỏ), ảnh `tm149-review/e/…cam_12_2.5_128…`; cùng mép cắt của bản thử.
- source_spec: `_bmad-output/implementation-artifacts/spec-14-9-mo-hinh-ktx-rach-cau-duong-noi-bo.md`
  summary: Chưa có test cho vị trí, chiều lỗ khoét của `FarFields` (`hole`); khi trang mở đầu hay giám sát 3D truyền `hole` thì xuất `fieldGeometry` và thêm vitest (tâm lỗ không bị phủ, điểm ngoài lỗ có phủ).
  evidence: Lớp Verification Gap; hiện chỉ `/dev/co-so-n` dùng, soát bằng ảnh.
- source_spec: `_bmad-output/implementation-artifacts/spec-14-9-mo-hinh-ktx-rach-cau-duong-noi-bo.md`
  summary: CampusScene vẽ campus-n + ktx + lienket ≈ 1,28 triệu tam giác GPU, trần 1 triệu của verify chỉ áp cho campus-n; story 14.11 đặt ngân sách GPU theo chương khi tải theo chương.
  evidence: report.json (campus-n vẽ 896.158, ktx 124.816, lienket 258.834); lớp Blind Hunter.

## Phân loại lại ngày 13/12/2026 (correct course sau buổi trình 2/12)

Nguồn: `planning-artifacts/sprint-change-proposal-2026-12-13.md`, mục 4.8. Mỗi mục ở trên có dòng `triage_2026_12_13`. Số story theo `epics.md` sau khi gộp.

| Nhóm | Xử lý |
| --- | --- |
| Gắn với cảnh cũ của trang mở đầu (bố cục nhịp 1, 4; nhịp 2b; tốc độ nhịp 3; khổ dọc nhịp 0; tầm thành phố đợt G; "nên sửa" đợt E; khung máy nhịp 3; màn điện thoại 3D nhịp 0; nhịp 5a ghim P; khổ dọc 5b) | Đóng, vì kịch bản mới thay. Bài học chép vào `epic-14-context.md` khi biên soạn lại sau bmad-ux: đàn xe rút gọn trông thô ở 2–5 m; chữ 7–8px trên màn 3D khó đọc; xe phải có trần tốc độ; nền Cơ sở A, B quá nhỏ ở tầm thành phố; cây gần máy lộ đa giác, ruộng xa như bàn cờ |
| Còn đúng với trang mới (nối câu phụ và giá với API; bảng chờ, báo lỗi khi API chậm; trang tĩnh có bảng bãi; khớp bãi theo id; gom mốc tiến độ) | Chuyển vào 14.12–14.16 |
| Mô hình Cơ sở N (chi tiết N1, quảng trường, gạch lát, mái giảng đường và sân trong, "nên sửa" đợt D, kiểm khớp mặt bằng lỏng) | Giữ, làm theo khung máy mới ở 14.9–14.14; phần xe đạp điện, xe đạp sang 14.10 |
| Bản đồ người thuê (gom cụm ở 360, chọn xe bằng bàn phím, lớp nhà Cơ sở N, báo lỗi lớp bản đồ, bảng trượt khổ dọc, phần Người thuê và link QR) | Chuyển vào đơn vị 4.5 |
| Nền tảng (SSE qua Caddy, luồng SSE dùng chung, xoay `SIM_PROVISION_KEY`, `build:models` trong bước kiểm, glyph Be Vietnam Pro, màn đăng nhập thật) | Giữ ở story gốc: 1.5, 3.4, 14.11, 4.5, 2.4 |

- triage_2026_12_14 (story 14.9, soát thẩm mỹ lượt ba, không chặn): (1) đèn rọi bảng tên KTX là 7 nón cụt thẳng hàng, nên là đèn cắm cọc nghiêng 25°, mặt `M.ledLens`, so le; dương xỉ lá chét to, nên N 16–18, lá thuôn (`flora.ts` fernClump); (2) đường nhựa bẻ hướng ở đầu cầu phía KTX là góc vát nhọn, chèn cung bán kính ~8 m quanh (−44; 228) trong `ROAD_S`; (3) vạn tuế dựng bằng ống tròn to, nhìn gần như bạch tuộc.
- triage_2026_12_14 (story 14.10): đàn xe (`Fleet.tsx`) luôn dùng bản rút gọn kể cả khi máy đứng gần, nhìn gần thấy khối hộp; đổi theo khoảng cách (gần < ~15 m dùng bản vừa) ở story 14.11.
- triage_2026_12_15 (story 14.13, 14.14, một lượt review gộp mã và thẩm mỹ, không chặn): (1) tốc độ chuyến KTX → giảng đường và chờ 27 s ở đoạn chạy, chờ người làm đồ án chốt tốc độ (đề xuất 15 km/h); (2) chưa thấy N-05 lăn vào Bãi giảng đường; (3) chốt khóa chưa nâng lên lúc khóa, sảnh kính trắng phía sau chưa đủ chi tiết; (4) N-03 hiện bằng mờ dần; (5) chương 3 chưa thấy rạch, xe buýt nội bộ đứng yên; (6) khổ 1024 các chip sát nhau; (7) hằng số mốc rải rác ngoài `story.ts`; (8) `.md-card-sheet` khai ở `phone.css`; (9) chữ chương 1 mờ nửa chừng trong cú bay "Xem bản đồ xe"; (10) nhãn hàng xe 3D khác nhãn từ API; (11) điện thoại tầm trung vẽ khung đầu sau 42 s trên 4G chậm (đã thêm ảnh chờ ở 14.16); (12) xe đạp điện của đàn xe không còn in mã bên hông (khung duyệt có N-07).
- triage_2026_12_15 (story 14.15, một lượt review; đã sửa 1, 2, 3, 4, 5, 7, 8, 9 và một phần 6): (1) hiệu năng sa bàn trên điện thoại yếu: còn chạy nhánh `discard` khoét lỗ dưới bệ ở saban-tuyen, saban-nen (nên khoét sẵn lúc dựng mô hình) và đổ bóng cả sa bàn khi máy ở cao; đo 390, CPU chậm 4 lần: 13–28 FPS; (2) nhãn cú cẩu chữ thân nhỏ, khung duyệt dùng phông hiển thị; (3) tuyến xe đạp B → A vẽ trước thẻ chốt; (4) vách bệ B chiếm ¼ khung ở 0,912 và vách bệ N thành vòng tối lúc đổi sang sa bàn; (5) chưa có bước chiếu song song trước khi hạ cánh; (6) dấu phanh `depthTest={false}` vẽ xuyên nhà; (7) bề rộng tuyến nhảy bậc 1,25 lần khi máy bay; (8) vật liệu chép của mặt nổi, ruộng xa không gọi dispose khi tháo trang; (9) hằng số trùng: tháp B, tâm A, `SABAN` chép `PRESETS`, `nToBMeters` trùng `routes.ebike.lengthM`, `mapView.ts` gần như chép `landingView.ts`; phút 35, 20 gõ cứng; (10) máy tính bảng khổ ngang vuốt trên bản đồ thì bản đồ trượt, trang không cuộn; (11) lọc loại xe khổ dọc nhưng ghim P vẫn ghi tổng số; (12) chưa có test cho `mapView`.
- triage_2026_12_15 (story 14.16, một lượt review gộp mã và thẩm mỹ; đã sửa các mục chặn và nên sửa): (1) ở phần cuộn thường URL vẫn giữ `#ban-do-xe`; (2) tải danh sách nguồn ảnh hỏng thì không có nút thử lại; (3) `After.tsx` lấy chữ từ `@/copy/admin` (TARIFF_TEXT) thay vì tệp chữ của trang mở đầu; (4) câu trả lời hỏi đáp lặp câu phụ của các chương, chờ người làm đồ án chốt chữ (`.working/redo5/chu-14-16.md`); (5) xóa trang cũ `routes/landing/index.tsx`, `/dev/trang-cu` và bản thử cổng b sau khi demo xong, tách CSS, chữ còn dùng sang `routes/modau`; (6) đo FPS trên điện thoại thật và laptop demo.
