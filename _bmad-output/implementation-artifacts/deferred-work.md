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
