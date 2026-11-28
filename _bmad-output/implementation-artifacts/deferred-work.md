# Việc hoãn lại

- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-khung-repo-docker-compose.md`
  summary: Chạy thật `docker compose up --build` rồi `sh scripts/smoke.sh` để xác nhận 7 dịch vụ lên và bảng I/O của story 1.1.
  evidence: Máy chưa có Docker Desktop và WSL; mới kiểm bằng docker-compose config và Caddy chạy cục bộ.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-khung-repo-docker-compose.md`
  summary: Kiểm tự động `/internal` bị chặn ở tầng Caddy (không chỉ ở FastAPI).
  evidence: Test FastAPI cũ đúng sẵn vì app không có route `/internal`; kiểm thật cần Caddy trong compose (story 1.10 hoặc 3.2).
- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-khung-repo-docker-compose.md`
  summary: Thêm test chọn khu web (`/app`, `/admin`, `/apple` về trang mở đầu) khi dựng React Router.
  evidence: `areaOf` ở `web/src/App.tsx` chưa có test; story 1.6 thay nó và mang trình chạy test web.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-khung-repo-docker-compose.md`
  summary: Kiểm luồng SSE `/api/v1/stream` qua Caddy không bị đệm (chưa xác minh; nếu đúng là mức medium).
  evidence: Đã bỏ nén khỏi `/api`; cần chạy SSE thật qua Caddy ở story 1.5 để chắc.
