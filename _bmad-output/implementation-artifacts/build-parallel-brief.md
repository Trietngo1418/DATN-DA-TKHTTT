# Hướng dẫn chung cho agent build song song (14/12 → 23/12/2026)

Hạn nộp đồ án 23/12/2026. Mỗi agent làm một nhóm story, tuần tự trong nhóm, trên worktree riêng. Phiên chính gộp mã, chạy test tổng và cập nhật `sprint-status.yaml`.

## Mức hoàn thiện (người làm đồ án đã chốt)
- Mỗi yêu cầu (FR/NFR) phải **chạy được và kiểm chứng được** theo cột "Cách kiểm chứng" trong `docs/yeu-cau-he-thong.md`. Thầy trừ điểm mỗi yêu cầu không làm được, nên ưu tiên phủ đủ yêu cầu hơn đánh bóng.
- Làm đủ AC chính của story trong `_bmad-output/planning-artifacts/epics.md`. AC phụ tốn công mà không ảnh hưởng kiểm chứng thì ghi vào phần "Hoãn" của spec, không làm.
- Giao diện theo `DESIGN.md` và `EXPERIENCE.md` (`_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/`), dùng linh kiện có sẵn trong `web/src/components`. Không đánh bóng thêm.

## Đọc trước
- `epics.md`: phần story được giao, đúng khóa trong `sprint-status.yaml`. Story gộp ghi "gộp từ x + y": làm cả hai.
- PRD: `_bmad-output/planning-artifacts/prds/prd-ueh-escooter-sharing-2026-11-03/prd.md` (FR, NFR liên quan).
- Kiến trúc: `_bmad-output/planning-artifacts/architecture/architecture-ueh-escooter-sharing-2026-11-28/ARCHITECTURE-SPINE.md` (các AD).
- Mẫu mã: `backend/app/modules/fleet`, `catalog`, `discovery` (models, repo, service, router, schemas); `backend/app/core`; test trong `backend/tests` (fixture `migrated_db` tạo CSDL tạm riêng cho từng test). Web: `web/src/routes/app`, `web/src/api` (client sinh từ OpenAPI), `web/src/components`.
- Tệp chưa commit ở bản gốc (ví dụ `.claude/skills/design-hybrid/`) đọc được ở `C:\Users\ngotr\Desktop\DATN\...`, chỉ đọc, không ghi vào bản gốc.

## Cách làm mỗi story
1. Viết spec ngắn `_bmad-output/implementation-artifacts/spec-<số>-<tên-ngắn>.md`: Intent, Tasks (checkbox), AC, Verification, "Hoãn". Không cần chờ duyệt.
2. Viết mã, kèm test cho logic chính (pytest; vitest cho logic web). Không cần e2e.
3. Kiểm trước khi commit:
   - backend: `cd backend && uv run ruff format app tests && uv run ruff check app tests && uv run pytest -q` (Postgres dev ở 127.0.0.1:5432 đang chạy; test tự tạo CSDL tạm);
   - web (nếu có sửa): `cd web && npm run gen:api` khi API đổi, rồi `npx tsc -b && npx vitest run && npx biome check src && npm run lint:copy`.
4. Commit cục bộ trên nhánh worktree, mỗi story một commit, cuối lời commit có dòng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. **Không push.**

## Ranh giới
- Migration Alembic: dùng đúng dải số được giao (ví dụ `0010`–`0019`), revision là chuỗi số đó; migration đầu tiên của nhóm đặt `down_revision = "0003"` (head hiện tại), các migration sau nối tiếp trong nhóm. Phiên chính nối lại chuỗi khi gộp.
- Không sửa: `tools/models/**`, `web/src/three/**`, `web/src/routes/landing/**`, `web/src/routes/dev/thu/**`, `web/public/models/**`, `sprint-status.yaml`, `deferred-work.md` (ghi việc hoãn vào spec của mình).
- Sửa tệp dùng chung (`backend/app/main.py`, `web/src/router.tsx`, `pyproject.toml`, `package.json`) thì chỉ thêm dòng, không sắp xếp lại, để gộp dễ.
- Chữ trên giao diện: tiếng Việt, câu ngắn, theo luật chữ trong `EXPERIENCE.md`; `npm run lint:copy` phải đạt. Không đặt chữ marketing mới cho trang mở đầu.
- Bí mật (khóa VNPay, khóa AI, mật khẩu) đọc từ biến môi trường, thêm khóa giả vào `.env.example`; không ghi bí mật thật vào repo.

## Báo cáo cuối (ngắn, ≤ 40 dòng)
- Story đã xong (mã commit), FR/NFR phủ được và cách kiểm chứng nhanh (lệnh hay thao tác).
- Kết quả test (số test đạt).
- Phần hoãn hay lệch khỏi epics.md, việc phiên chính cần làm khi gộp (biến môi trường mới, migration, dịch vụ docker).
