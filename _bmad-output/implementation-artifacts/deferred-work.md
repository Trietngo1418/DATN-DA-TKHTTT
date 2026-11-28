# Việc hoãn lại

- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-khung-repo-docker-compose.md`
  summary: Thêm test chọn khu web (`/app`, `/admin`, `/apple` về trang mở đầu) khi dựng React Router.
  evidence: `areaOf` ở `web/src/App.tsx` chưa có test; story 1.6 thay nó và mang trình chạy test web.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-khung-repo-docker-compose.md`
  summary: Kiểm luồng SSE `/api/v1/stream` qua Caddy không bị đệm (chưa xác minh; nếu đúng là mức medium).
  evidence: Đã bỏ nén khỏi `/api`; cần chạy SSE thật qua Caddy ở story 1.5 để chắc.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-3-loi-backend-config-clock-loi-alembic-swagger.md`
  summary: Kiểm engine async cache trong `core/db.py` có bị dùng chung giữa nhiều event loop không (TestClient, asyncio.run).
  evidence: Chưa ai gọi `get_engine`. Muốn biết thì chạy test async đầu tiên có truy vấn ở story 1.4; nếu gặp "attached to a different loop" thì đây là mức medium.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-3-loi-backend-config-clock-loi-alembic-swagger.md`
  summary: Thêm kiểm cho proxy Vite dev `/docs`, `/redoc`, `/openapi.json` khi web có trình chạy test.
  evidence: Luật proxy trong `web/vite.config.ts` chưa được chạy thử tự động; smoke chỉ kiểm đường đi qua Caddy.
