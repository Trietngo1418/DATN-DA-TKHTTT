---
title: 'Story 1.2: Spike GeoAlchemy2 + asyncpg và scikit-learn + pandas'
type: 'chore'
created: '2026-11-28'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Spine chưa kiểm sâu hai tổ hợp thư viện (câu hỏi mở 6): GeoAlchemy2 0.21 + asyncpg 0.32 trên SQLAlchemy 2.1 async, và scikit-learn 1.9.1 + pandas 3.1.1. Nếu một trong hai hỏng thì phải biết trước khi viết nghiệp vụ không gian (Epic 4, 5) và học máy (Epic 11).

**Approach:** Thêm đúng các phiên bản đã ghim vào `backend/pyproject.toml`. Viết hai script spike ở `backend/spikes/`: một script tạo bảng tạm `geography(Point,4326)`, ghi hai điểm, chạy `ST_DWithin` qua `AsyncSession` trên container `db` thật; một script huấn luyện IsolationForest và một hồi quy trên DataFrame giả, lưu và nạp bằng joblib, so dự đoán trước và sau. Bọc hai script bằng test pytest; test không gian tự bỏ qua khi không có CSDL. Ghi kết quả vào `.memlog.md` của kiến trúc. Nếu trượt thì thử phương án lùi (psycopg 3, hoặc pandas 2.x) và sửa bảng Stack.

</frozen-after-approval>

## Implementation Notes

- Hai spike đạt ngay lần đầu, không phải thử psycopg 3 hay hạ pandas. Kết quả chi tiết ghi ở `.memlog.md` kiến trúc; bảng Stack giữ nguyên.
- Tệp: `backend/pyproject.toml` và `backend/uv.lock` (thêm `sqlalchemy[asyncio]` 2.1.9, asyncpg 0.32.0, geoalchemy2 0.21.0, scikit-learn 1.9.1, pandas 3.1.1, joblib 1.6.0 ghim đúng), `backend/spikes/{__init__,geo_spike,ml_spike}.py`, `backend/tests/test_spikes.py`.
- Spike không gian tạo bảng tên ngẫu nhiên `spike_point_xxxxxxxx` rồi xóa trong `finally`, nên chạy lại không để rác và không đụng lược đồ thật. Chưa có Alembic (story 1.3), nên dùng `metadata.create_all` cho bảng tạm này.
- Script đọc URL từ đối số hoặc `DATABASE_URL`. Luật "chỉ đọc cấu hình qua `core/config.py`" áp cho `app/` từ story 1.3; `spikes/` nằm ngoài `app/`.
- Bất ngờ: cửa sổ lệnh Windows dùng cp1252, in "ĐẠT" thì lỗi. Đã thêm `sys.stdout.reconfigure(encoding="utf-8")`.
- Test không gian tự bỏ qua khi không mở được cổng 5432. Trên máy này đã chạy thật: 3 passed.

## Review Triage Log

Một lớp review (Blind Hunter); oneshot không chạy Edge Case Hunter và Verification Gap.

| Phát hiện | Verdict | Đường đi | Bằng chứng |
|---|---|---|---|
| `make_model` gọi hai lần dồn lớp và bảng vào `Base` chung | low | patch | Thấy thật khi gọi lặp. Đổi sang `Table` với `MetaData` riêng mỗi lần. |
| Ghi điểm bằng `ST_GeogFromText` f-string, bỏ qua bind của `Geography` | medium | patch | Spike không thử đúng đường mã thật. Đổi sang `WKTElement(srid=4326)`. |
| Đọc lại chỉ kiểm kiểu Python, không kiểm tọa độ, SRID | medium | patch | Đảo lon/lat vẫn qua. Thêm ST_X/ST_Y/ST_SRID. |
| `spatial_index=False` che phần DDL GiST | medium | patch | Bảng thật có GiST. Bật và kiểm `pg_indexes`. |
| `CREATE EXTENSION` cần quyền cao, che việc image có PostGIS | low | patch | Thay bằng `SELECT postgis_lib_version()`. |
| Hàm kiểm CSDL luôn dò localhost:5432 | low | patch | Lấy host, cổng từ URL. |
| Test không gian bỏ qua lặng lẽ | low | patch | Thêm `REQUIRE_DB=1` biến bỏ qua thành lỗi. |
| URL mặc định chép mật khẩu dev | low | patch | Ưu tiên `DATABASE_URL` từ môi trường trước. |
| joblib nạp lại cùng tiến trình | low | reject | Phiên bản ghim cố định trong image; nạp khác tiến trình là việc của Epic 11. Đã kiểm không có cảnh báo khi nạp. |
| Không chạm thay đổi của pandas 3 (chuỗi, ngày giờ) | medium | patch | Rủi ro thật cho FR-44/45. Thêm cột Loại xe, mã xe, `started_at` có múi giờ, OneHotEncoder. |
| numpy import trực tiếp nhưng không khai | low | patch | Ghim `numpy==2.5.5`. |
| sklearn, pandas làm image api nặng | false | reject | AD-22 chốt học máy chạy trong tiến trình api. |
| CLI kiểm yếu hơn pytest | low | patch | Một hàm `check()` dùng chung. |
| `== 5` dựa vào trùng `contamination` | low | patch | Kiểm 5 dòng bơm vào là 5 điểm thấp nhất. |
| Thiếu kiểu trả về | low | patch | Đã thêm khi viết lại (`Table`, `WKTElement`, `dict[str, Any]`). |
