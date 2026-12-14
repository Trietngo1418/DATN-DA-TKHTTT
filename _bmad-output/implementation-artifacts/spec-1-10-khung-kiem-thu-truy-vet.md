---
title: 'Story 1.10: Khung kiểm thử theo cột Kiểm chứng và bảng truy vết'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '84a7219'
route: 'build-parallel'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/build-parallel-brief.md'
---

## Intent

Thầy trừ điểm mỗi yêu cầu không demo được (PRD §0, AD-32). Story này cho mỗi kiểm thử cách gắn mã yêu cầu, và một script liệt kê 79 yêu cầu kèm kiểm tra tương ứng, để các nhóm sau điền dần và phiên chính biết còn thiếu gì trước buổi bảo vệ.

## Tasks

- [x] `backend/tests/conftest.py`: đăng ký marker `req`, chặn mã sai dạng lúc thu thập; fixture `api` (httpx.AsyncClient trên app thật, lifespan, CSDL tạm đã migrate, đồng hồ giả).
- [x] `backend/tests/test_acceptance_khung.py`: mẫu acceptance NFR-17 ("mở trang /docs") và kiểm tra khung (đồng hồ giả, PostGIS thật).
- [x] Gắn `@pytest.mark.req("NFR-17")` cho test `/docs` sẵn có.
- [x] `web/e2e/nfr-01-kho-360.spec.ts`: mẫu Playwright `test.describe("NFR-01 …")`, phần tự động của NFR-01 (360 px không cuộn ngang, `lang="vi"`). Hai khổ 360 và 1366 đã có ở `playwright.config.ts`.
- [x] `scripts/trace.py` (thư viện chuẩn): đọc PRD, quét marker pytest, `describe` của Playwright và Vitest, dòng có mã trong `docs/demo/checklist.md`; in bảng 79 dòng; mã thoát 1 khi thiếu hoặc có mã lạ; `--missing`, `--markdown`.
- [x] `docs/demo/checklist.md`: bảng kiểm thủ công, dòng NFR-16.
- [x] `backend/tests/test_trace.py`, `scripts/README.md`.

## Acceptance Criteria

- Given Postgres thật (container `db`), when `uv run pytest` trong `backend/`, then kiểm thử acceptance chạy với `httpx.AsyncClient`, đồng hồ giả, marker `req` đã đăng ký.
- Given Playwright hai khổ 360 và 1366, when `npx playwright test e2e/nfr-01-kho-360.spec.ts`, then kiểm thử mẫu chạy được, tên dạng `test.describe("NFR-01 …")`.
- Given `python scripts/trace.py`, then in bảng 79 dòng và thoát mã 1; ngày 14/12 báo "Có kiểm tra: 3/79. Còn thiếu: 76." (NFR-01, NFR-16, NFR-17).

## Verification

- `cd backend && uv run pytest -q tests/test_trace.py tests/test_acceptance_khung.py`
- `python scripts/trace.py --missing`
- `cd web && npx vite build && npx playwright test e2e/nfr-01-kho-360.spec.ts`

## Hoãn

- Chưa có profile compose `test` riêng: kiểm thử chạy ở máy với container `db` của compose (Postgres thật), mỗi test một CSDL tạm. Adapter giả (AI, VNPay, tìm đường, email) đến cùng story của từng adapter.
- Chưa chặn CI khi thiếu: chưa có CI; phiên chính chạy `trace.py` trước buổi bảo vệ, Epic 15 phải đạt 79/79.
- Không gắn mã cho test chỉ kiểm một phần câu Kiểm chứng (ví dụ FR-35 mới có hàm Cước, chưa có ngày hiệu lực); story của yêu cầu đó gắn khi viết đủ.
