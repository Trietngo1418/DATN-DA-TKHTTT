# Script dự án

`trace.py` (story 1.10, AD-32): đọc 55 FR + 24 NFR từ PRD, tìm kiểm tra gắn mã và in bảng truy vết 79 dòng. Thoát mã 1 khi còn yêu cầu chưa có kiểm tra.

```
python scripts/trace.py              # cả bảng
python scripts/trace.py --missing    # chỉ yêu cầu còn thiếu
python scripts/trace.py --markdown trace.md
```

Cách gắn mã cho kiểm tra mới:
- pytest: `@pytest.mark.req("FR-13")` trên hàm test (nhiều mã thì liệt kê), hoặc `pytestmark = pytest.mark.req(...)` cho cả tệp. Kiểm thử acceptance dùng fixture `api` (httpx.AsyncClient, CSDL tạm, đồng hồ giả), mẫu ở `backend/tests/test_acceptance_khung.py`.
- Playwright, Vitest: tên `test.describe("FR-24 …")`, mã đứng đầu. Mẫu ở `web/e2e/nfr-01-kho-360.spec.ts`; hai khổ 360 px và 1366 px ở `web/playwright.config.ts`.
- Thủ công: một dòng bảng có mã trong `docs/demo/checklist.md`, chỉ cho việc máy không kiểm được hoặc việc cần cả stack đang chạy.

`smoke.sh`: kiểm nhanh sau `docker compose up` (health, ba khu web, `/internal` bị chặn, đủ 7 dịch vụ).

`demo-init.sh`: khởi tạo stack demo bằng một lệnh (bật stack, migrate, dữ liệu mẫu, năm mô hình học máy, kiểm đổ xe mở Cảnh báo); chạy lại an toàn. Cách dùng ở `docs/demo/khoi-tao.md`.

`cai-khoa.py`: hỏi khóa ngrok, VNPay sandbox, openrouteservice, Anthropic và số hotline, thử khóa với dịch vụ thật, ghi `.env`, dựng lại stack; `--tunnel bat|tat` đổi tunnel. Cách dùng ở `docs/demo/khoi-tao.md`.

`do-hieu-nang.py` (story 15.1): đo NFR-03, NFR-07, NFR-08 trên stack đang chạy bằng tài khoản mẫu, in bảng kết quả, thoát mã 1 khi có mốc trượt. Lệnh để lại 5 Chuyến thật của Người thuê mẫu, nên đo trên stack thử. Chạy `cd backend && uv run python ../scripts/do-hieu-nang.py --base http://localhost:8080`; kết quả và cách đo cảnh 3D ở `docs/demo/do-hieu-nang.md`.
