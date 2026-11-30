# Việc hoãn lại

- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-khung-repo-docker-compose.md`
  summary: Kiểm luồng SSE `/api/v1/stream` qua Caddy không bị đệm (chưa xác minh; nếu đúng là mức medium).
  evidence: Đã bỏ nén khỏi `/api`; cần chạy SSE thật qua Caddy ở story 1.5 để chắc.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-a-1-6-1-7-khung-frontend-linh-kien.md`
  summary: Client SSE cần một luồng dùng chung cho cả phiên (provider/hook), trạng thái `unauthorized` khi `/api/v1/stream` trả 401, và độ trễ ngẫu nhiên khi nối lại.
  evidence: `openStream` hiện là hàm tạo luồng rời; EventSource không cho biết mã HTTP nên 401 sẽ nối lại mãi. Làm cùng story 1.5 khi có endpoint stream thật (review đợt A, Blind Hunter).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-a-1-6-1-7-khung-frontend-linh-kien.md`
  summary: Nhãn "Còn 26 xe ở Cơ sở N" và hai nút trên trang mở đầu tạm đang là chữ cố định; nối số xe thật từ API công khai và trỏ "Đăng nhập" tới màn đăng nhập.
  evidence: Đợt C dựng API công khai và seed 50 xe; Epic 2 có màn đăng nhập. Trang mở đầu tạm sẽ bị bản điện ảnh (đợt E–G) thay.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-b-1-9-13-1-ban-do-geo-duong-ong-mo-hinh.md`
  summary: Bản đồ người thuê ở khổ 360 cần gom cụm chấm theo bãi khi nhìn xa, và cần cách chọn xe bằng bàn phím hoặc trình đọc màn hình (danh sách xe thay cho chấm trên canvas).
  evidence: Review đợt B (Blind Hunter, giám đốc thẩm mỹ). Chấm trong cùng bãi sát nhau khi khung hẹp; chấm chỉ bấm được bằng chuột hoặc chạm. Làm ở Epic 4 (bản đồ người thuê, story 4.4).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-b-1-9-13-1-ban-do-geo-duong-ong-mo-hinh.md`
  summary: Chạy `build:models` trong bước kiểm tự động (so GLB sinh lại với GLB đã commit), và sinh glyph Be Vietnam Pro thay Noto Sans cho nhãn bản đồ.
  evidence: Đường ống hiện chỉ có mô hình mẫu; khi đợt D thêm mô hình thật thì GLB đã commit có thể lệch mã nguồn. DESIGN chỉ định ba phông, Noto là tạm (review đợt B).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-c-3-1-4-1-du-lieu-nap-san-bang-gia-api-cong-khai.md`
  summary: Cách xoay `SIM_PROVISION_KEY` (băm lại khóa cho Xe giả lập đã có) và ghim giá trị mã thiết bị, mã QR tất định.
  evidence: Đổi khóa sau khi nạp thì Trình giả lập không xác thực được với Xe cũ; chưa có Trình giả lập hay in QR dùng các giá trị này (review đợt C). Làm ở Epic 3.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Mục kiểm phép khớp mặt bằng Cơ sở N với OSM trong `tools/models/src/verify.ts` quá lỏng (chỉ 2 đỉnh đại lộ, không kiểm trục dọc đại lộ).
  evidence: Chưa kiểm chứng. Đo lại phép khớp lệch X0 khoảng 12 m hoặc lệch vuông góc tới 19 m rồi tính lại số backend qua planToScene thì mọi mục vẫn đạt; cần lấy mẫu dọc đoạn đại lộ (tim hai làn gần py 440 và 497) và một mốc dọc đại lộ (giữa ranh giới OSM gần x 305).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Tòa N1 thiếu trụ trắng sâu khung khoang giữa, mái đón công-xôn có nan và đèn âm, tường má bậc granite đen, chậu lớn và bụi hoa dày.
  evidence: Giám đốc thẩm mỹ đợt D, mục phải sửa 5; người làm đồ án chọn để sang đợt E (29/11).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Quảng trường thiếu bồn hoa hai bên thềm, dải bụi hoa đỏ cam mép nam, cây thật thay đĩa trên đảo hồ.
  evidence: Giám đốc thẩm mỹ đợt D, mục phải sửa 6 (phần còn lại; chữ UEH giữ theo phối cảnh đã chốt).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Gạch lát quảng trường và vỉa hè xám trắng gần cháy sáng; ảnh 360 là gạch be hồng hoa văn bát giác, viền đá xám.
  evidence: Giám đốc thẩm mỹ đợt D, mục phải sửa 7.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: Mái giảng đường cần phủ gần kín pin mặt trời theo flycam; sân trong cần tường trắng có hành lang, nền cỏ, lối chữ thập, cây bàng.
  evidence: Giám đốc thẩm mỹ đợt D, mục phải sửa 8.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-d-13-2-13-3-13-4-mo-hinh-xe-co-so-n.md`
  summary: 12 mục nên sửa của giám đốc thẩm mỹ đợt D: xe đạp điện (chắn bùn, giỏ, motor), xe đạp (yên, chắn bùn, màu đội xe), bóng lấm tấm, mảng be trùng cao độ, cổng và công viên (phông chữ, ô tô), mái che bãi tôn sóng, hàng rào và tay vịn, nhựa đường, đèn đĩa bạc, nội thất sau kính, người và xe, hậu kỳ ống kính.
  evidence: Chọn theo khung máy quay của trang mở đầu ở đợt E.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Bố cục nhịp 1 và nhịp 4 (đợt F): N-05 chi tiết phải là chủ thể giữa khung; hàng xe phía sau cách khoảng 8 m nên dùng mô hình chi tiết (bản rút gọn trông thô ở 2–5 m) và xếp hàng gọn; ở Bãi tòa N1 đàn xe rút gọn che ô đỗ.
  evidence: Ảnh chụp đợt E ở u 0,16 và 0,72: đàn xe rút gọn chen sát máy, N-05 mảnh và tối ở 5 m. Đợt E đã chừa trống 4 m quanh chỗ N-05 đứng; thêm ebike.glb, bike.glb (≈ 1,1 MB) phải tính lại ngân sách 4 MiB.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Nhịp 2b (đợt F): khung máy phải thấy rõ tuyến vẽ dần trên mặt đường về Bãi tòa N1; hiện tuyến chỉ là vệt mảnh ở xa vì mắt máy sát bánh trước nhìn về đường bắc cách 17 m.
  evidence: Ảnh u 0,33 đợt E; khóa 2b đổi từ v4 bằng planToScene nên điểm nhìn gần hơn 1,7 lần.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Tốc độ chuyến nhịp 3 (story 14.6): tuyến thật dài khoảng 0,3 km mà chuyến kéo khoảng 8 giây, tức nhanh hơn xe thật; AC 14.6 đòi "cuộn mạnh xe vẫn không nhanh hơn xe thật". Mắt máy đợt E cao 1,2 m (AC ghi 1,1 m) cần chỉnh theo ghi đông của mô hình CAD.
  evidence: Trần tiến độ chuyến lấy đúng số của v4 (0,235/8 mỗi giây) đã duyệt; v4 dùng mặt bằng to hơn thật 1,7 lần.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Khổ dọc nhịp 0 (story 14.8): điện thoại khổng lồ bị tiêu đề và câu phụ che; EXPERIENCE ghi tên dịch vụ ở trên, điện thoại giữa và bớt nghiêng, hai nút xếp dọc ở đáy, câu phụ chuyển xuống nhịp 1.
  evidence: Ảnh 390 × 844 u 0 đợt E. Đợt E chỉ có khóa máy dọc (pt của v4) và bộ đếm một dòng.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Tầm thành phố (đợt G): nhãn ba Cơ sở và ba Loại xe, chú giải "Scooter chạy trong vạch", khung cuối nhịp 6 trùng điểm ảnh với lớp MapLibre; nền Cơ sở A, B trên mặt nổi chỉ khoảng 12 điểm ảnh ở 5b nên cần nhãn hoặc ghim để nhận ra.
  evidence: Ảnh u 0,9 và 1 đợt E: mặt nổi đọc ra đường, kênh, sông nhưng ba Cơ sở chưa nổi bật.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-e-14-2-14-3-14-4-dien-thoai-studio-mat-noi-may-quay.md`
  summary: Mục "nên sửa" của giám đốc thẩm mỹ đợt E: phông studio lộ mép ở `/dev/dien-thoai`, màn chuyến vẽ tuyến rỗng hai viền, mái đỏ thuần của nhà thể thao (đổi `#b8735f`), chấm teal tối đi qua ACES, màn mờ nhịp 1 và 4 phủ rộng (độ đậm 0,92 tới 30% bề ngang), câu phụ nhịp 3 ở 390 đè tán cọ, cây gần máy lộ đa giác, ruộng xa như bàn cờ khi máy cao.
  evidence: Review thẩm mỹ đợt E (Review Triage Log, dòng T-nên). Làm cùng đợt F theo khung máy.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Nối câu phụ nhịp 0, `SCOOTER_TARIFF` và chữ màn điện thoại với bảng giá API thay vì viết cứng.
  evidence: Seed đổi giá thì bảng nhịp 6 đổi theo còn điện thoại và câu phụ giữ số cũ (Blind Hunter B3).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Bảng nhịp 6 cần dòng chờ và dòng báo không lấy được số khi API công khai chậm hoặc lỗi.
  evidence: Hiện bảng ẩn hẳn, câu phụ vẫn nói số lấy từ hệ thống (B4).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Trang tĩnh dự phòng thêm bảng bãi và giá sinh viên như nhịp 6.
  evidence: Máy không WebGL mất phần thông tin ra quyết định (B5).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Khớp bãi theo id thay tên, hợp nhất ba cách đếm số xe (bảng, đàn xe, nhãn nhịp 0), gắn thẻ pin theo từng xe thật.
  evidence: Đổi tên bãi trong CSDL thì đàn xe về 0 im lặng; bảng và cảnh lệch 1 xe (B6, B7, B8).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Gom các mốc tiến độ rời rạc (phoneState, BayGlow, LowBatteryScooter) về `story.ts` gắn với `HOLDS`, thêm test cho `smoothRoute`, `chase3Params`, `photoShift`, `batteryAmount`.
  evidence: Chỉnh một nhịp phải sửa nhiều tệp, test không bắt lệch (B12, B15).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Khung máy nhịp 3: tránh bồn cỏ sau tiêu đề, nâng xe khỏi mép dưới ở 1440.
  evidence: Giám đốc thẩm mỹ T3, T11.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: (Đã làm 30/11, trừ đường nối nền studio nhịp 0) Khổ dọc 390: màn mờ từ mép trên đậm hơn, xe trong khung nhịp 2b và 3, nhịp 0 nút Đăng nhập trong viên thuốc và đường nối nền studio.
  evidence: Giám đốc thẩm mỹ T9, T10, T17; làm ở story 14.8.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-f-14-5-14-6-nhip-0-toi-4.md`
  summary: Màn điện thoại 3D nhịp 0: chữ phụ 7–8px khó đọc, mảnh nhãn đường ló ra trái thẻ, vòng sóng ghim N-05 thành lưỡi liềm.
  evidence: Giám đốc thẩm mỹ T15, T16, T17.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Lớp bản đồ nhịp 6 báo lỗi nhỏ và nút thử lại khi API công khai lỗi.
  evidence: Hiện hạ cánh vào bản đồ không có chấm xe, im lặng (Edge Case E11).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Chấm xe và thẻ xe dùng được bằng bàn phím, trình đọc màn hình: danh sách xe thay thế, Esc đóng thẻ, trả focus.
  evidence: Chỉ mở thẻ được bằng chuột hoặc chạm canvas (Blind Hunter B14).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Màn đăng nhập thật bằng email trường thay trang đăng nhập tạm `/app/dang-nhap`; thống nhất cách trình với slide.
  evidence: Trang tạm ghi 'sẽ có ở đây' có thể bị coi là yêu cầu chưa làm (B19).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Khổ dọc nhịp 6: bảng trượt 'Bãi nào còn xe' thu gọn khi chạm bản đồ để bấm được chấm ở Cơ sở N.
  evidence: Cơ sở N nằm dưới bảng trượt ở 390 px (B8, E15).
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Phần Người thuê của story 4.4 (số dư, nút quét, giữ xe) và deep link QR `/app/x/<qr_token>`.
  evidence: Đợt G chỉ làm phần Khách theo kế hoạch trình 2/12.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Bản đồ `/app` thêm lớp nhà, sân của Cơ sở N từ mặt bằng mô hình (OSM chưa có nhà trong khuôn viên).
  evidence: Khuôn viên trông trống trên bản đồ xe.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Lớp bản đồ nhịp 6 ẩn nhãn địa danh 'Khu phố …' để khung sạch như khung 3D.
  evidence: Giám đốc thẩm mỹ T15.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Khổ dọc nhịp 5b: một phần ba trên trống, lộ mép mặt nổi A–B–N.
  evidence: Giám đốc thẩm mỹ T17; làm ở 14.8.
- source_spec: `_bmad-output/implementation-artifacts/spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md`
  summary: Nhịp 5a: ghim P phẳng HTML kèm số xe thật trên ba bãi để kể 'nhiều xe ở các bãi'.
  evidence: Giám đốc thẩm mỹ T19.
