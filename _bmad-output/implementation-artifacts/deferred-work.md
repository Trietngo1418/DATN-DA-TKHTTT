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
