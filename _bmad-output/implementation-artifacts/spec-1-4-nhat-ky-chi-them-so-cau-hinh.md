---
title: 'Story 1.4: Nhật ký thao tác chỉ thêm và sổ cấu hình có kiểu'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: 'ff58ae9ed7d4b986f706049d7223a39a1ccf6671'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Chưa có bảng nghiệp vụ nào. Các thao tác nhạy cảm từ Epic 2 trở đi cần ghi nhật ký không sửa được (NFR-10, AD-17). Các mô-đun cũng cần đọc 6 nhóm cấu hình FR-55 có kiểu và có miền hợp lệ (AD-18) ngay từ đầu.

**Approach:** Migration 0002 tạo bảng `audit_log` (có trigger chặn UPDATE, DELETE, TRUNCATE) và bảng `system_setting`. Thêm `core.audit.record(...)` ghi trong phiên của người gọi. Thêm `core/settings_registry.py` khai báo danh sách đóng. Thêm `app/modules/catalog/settings.py` có `get`/`set`, cache trong bộ nhớ; `set` ghi nhật ký giá trị cũ và mới trong cùng giao dịch.

## Boundaries & Constraints

**Always:** `record` và `set` nhận `AsyncSession` của người gọi, không tự commit; người gọi mở `session.begin()`. Thời điểm `at` lấy từ `clock.now()`. Giá trị trong bảng thắng giá trị mặc định. Kiểu là `int` (bool không được nhận). Cache xóa khi `set`, và xóa lần nữa sau commit. Khóa và tên dùng đúng từ điển của spine (`hard_brake`, `hard_accel`, `overspeed`, `fall`; `e_scooter`, `e_bike`, `bike`).

**Never:** Không làm endpoint hay màn Cấu hình, Nhật ký (Epic 6). Không tạo `user_account`; `actor_id` là uuid cho phép NULL (NULL nghĩa là hệ thống), FK thêm ở Epic 2. Không đưa chu kỳ job, ngưỡng KPI hay ngưỡng pin vào registry. Không thêm `pytest-asyncio`; test async chạy bằng `asyncio.run` như các test đang có.

**Quyết định (tự chọn theo quyền chạy tự động, ghi lại vào memlog):**
- Hạn OTP mặc định 10 phút, miền 1–60. Tài liệu không ghi số này.
- `APP_PROFILE=demo` chỉ hạ mặc định của Khóa đăng nhập tạm thời và mốc mất kết nối khi đỗ, từ 15 xuống 2 phút. Thời gian Đặt giữ giữ 10 phút, vì kiểm chứng FR-55 đổi nó từ 10 xuống 2 ngay trong buổi demo.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Bảng trống | `get(s, "reservation_hold_minutes")` | `10` (int) | N/A |
| Hồ sơ demo | `APP_PROFILE=demo`, bảng trống | `login_lock_minutes` = 2, `offline_parked_minutes` = 2 | N/A |
| Ghi hợp lệ | `set(s, "score_weight_hard_brake", 10, actor=u)` rồi commit | lần `get` sau trả 10; có 1 dòng audit `old=8, new=10` | N/A |
| Ngoài miền | trọng số `-1` | 422 `SETTING_OUT_OF_RANGE`, `details={key,min,max}` | không ghi dòng nào |
| Sai kiểu | `"10"`, `True`, `1.5` | 422 `SETTING_INVALID_TYPE` | không ghi dòng nào |
| Khóa lạ | `set(s, "abc", 1)` | 422 `SETTING_UNKNOWN` | `get` khóa lạ ném `KeyError` (lỗi lập trình) |
| Rollback | `record` hoặc `set` rồi giao dịch rollback | 0 dòng audit, giá trị cũ giữ nguyên | cache không giữ giá trị chưa commit |
| Sửa nhật ký | `UPDATE`/`DELETE`/`TRUNCATE audit_log` | CSDL báo lỗi | thông báo lỗi có chữ `audit_log is append-only` |

</frozen-after-approval>

## Code Map

- `backend/app/core/db.py` -- `get_engine`/`get_sessionmaker` có `lru_cache`. Thêm `Base(DeclarativeBase)` ở đây. Mục deferred E15 lo engine cache bị dùng chung qua nhiều event loop.
- `backend/migrations/env.py` -- `target_metadata = None`. Đổi thành `Base.metadata`, import model của audit và catalog.
- `backend/migrations/versions/0001_baseline_extensions.py` -- mẫu cho revision `0002`.
- `backend/tests/test_migrations.py` -- fixture `empty_db` tạo CSDL tạm, kèm `_dsn`, `_reachable` và `REQUIRE_DB`. Chuyển phần dùng chung sang `tests/conftest.py` làm fixture `migrated_db` (upgrade head).
- `backend/app/core/errors.py` -- `AppError(code, message, status_code=, details=)` dùng cho 422.
- `backend/app/core/config.py` -- `get_settings().app_profile`; test đổi hồ sơ bằng `get_settings.cache_clear()` và `monkeypatch.setenv`.
- Spine: AD-17, AD-18, D10, D18; thư mục `.memlog.md` của kiến trúc ghi hai quyết định ở trên.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/core/db.py` -- thêm `Base` và `dispose_engine()` (dispose rồi xóa cache) -- cần cho metadata và cho test qua nhiều event loop.
- [x] `backend/app/core/audit.py` -- model `AuditLog` (`id` uuid `gen_random_uuid()`, `at` timestamptz, `actor_id` uuid null, `action`, `entity`, `entity_id` text, `old_value`, `new_value` jsonb null) và `async def record(session, actor, action, entity, entity_id, old=None, new=None)`; chỉ `session.add` và flush.
- [x] `backend/app/core/settings_registry.py` -- `SettingDef` dạng dataclass đóng băng (`key`, `group`, `default`, `demo_default`, `min`, `max`, `unit`), `REGISTRY` gồm 12 khóa thuộc 6 nhóm (xem Design Notes), `default_for(key, profile)`, `validate(key, value)` ném `AppError`.
- [x] `backend/app/modules/catalog/{__init__,models,repo,settings,router,schemas,service}.py` -- `models.SystemSetting` (`key` text PK, `value` jsonb, `updated_by` uuid null, `updated_at`); `repo` đọc và upsert một dòng; `settings.get/set/clear_cache`. Ba tệp `router`, `schemas`, `service` chỉ có docstring nói việc đến ở Epic 6.
- [x] `backend/migrations/versions/0002_audit_log_system_setting.py` -- tạo hai bảng, index `(entity, entity_id)` và `at`, hàm `audit_log_reject()`, trigger BEFORE UPDATE/DELETE (mỗi dòng) và BEFORE TRUNCATE (mỗi lệnh). Downgrade xóa trigger, hàm và hai bảng.
- [x] `backend/migrations/env.py` -- `target_metadata = Base.metadata`.
- [x] `backend/tests/conftest.py`, `tests/test_migrations.py` -- fixture `migrated_db` dùng chung; test migration kiểm thêm hai bảng.
- [x] `backend/tests/test_core_audit.py`, `tests/test_settings_registry.py`, `tests/test_catalog_settings.py` -- mọi dòng của ma trận. Test registry chạy không cần CSDL. Thêm một test gọi `get_sessionmaker()` trong hai lần `asyncio.run` để xử lý mục deferred E15.
- [x] `_bmad-output/implementation-artifacts/deferred-work.md`, `.memlog.md` của kiến trúc -- đóng mục E15 theo kết quả test; ghi hai quyết định.

**Acceptance Criteria:**
- Given CSDL đã migrate, when `alembic upgrade head` rồi `downgrade 0001` rồi `upgrade head`, then không lỗi, và `audit_log`, `system_setting` có lại cùng trigger.
- Given registry, when liệt kê, then có đúng 6 nhóm và mỗi mặc định nằm trong miền của chính nó.
- Given ghi `set` hợp lệ trong một giao dịch đã commit, when đọc `audit_log`, then có đúng một dòng `action="setting.updated"`, `entity="system_setting"`, `entity_id=<key>`, kèm giá trị cũ và mới.

## Design Notes

Registry (khóa → mặc định, miền, đơn vị):

| Nhóm | Khóa | Mặc định | Miền |
|---|---|---|---|
| otp | `otp_ttl_minutes` | 10 | 1–60 |
| reservation | `reservation_hold_minutes` | 10 | 1–30 |
| login_lock | `login_lock_minutes` | 15 (demo 2) | 1–1440 |
| offline | `offline_parked_minutes` / `offline_moving_seconds` | 15 (demo 2) / 60 | 1–120 / 10–600 |
| driving_score | `score_weight_{hard_brake,hard_accel,overspeed,fall}` | 8/5/10/20 | 0–100 |
| speed_limit | `speed_limit_kmh_{e_scooter,e_bike,bike}` | 15/25/25 | 5–40 |

Mẫu gọi ở service đời sau:

```python
async with session.begin():
    hold = await settings.get(session, "reservation_hold_minutes")
    resv.expires_at = clock.now() + timedelta(minutes=hold)  # chép lên bản ghi (AD-18)
```

## Verification

**Commands:**
- `cd backend && uv run ruff check && REQUIRE_DB=1 uv run pytest` -- expected: tất cả đạt, không bỏ qua test CSDL nào.
- `docker compose up --build -d api && sh scripts/smoke.sh` -- expected: smoke đạt, `alembic_version` = 0002.

## Implementation Notes

- Mã viết trực tiếp trong phiên chính, theo cách làm đã thống nhất với user.
- `settings.set` khóa dòng bằng `SELECT ... FOR UPDATE` trước khi lấy giá trị cũ cho nhật ký. Cache xóa ngay khi `set`, và xóa lại qua listener `after_commit`/`after_rollback` gắn một lần trên `sync_session`. Có test chứng minh giá trị chưa commit không còn trong cache sau rollback.
- `record` nhận `entity_id` kiểu `str | UUID`, lưu thành text. Lỗi của trigger dùng `ERRCODE insufficient_privilege` và chuỗi `audit_log is append-only`.
- Mục deferred E15 là lỗi thật: chạy `get_sessionmaker()` qua hai lần `asyncio.run` thì lần hai hỏng (`'NoneType' object has no attribute 'send'`). Đã thêm `core.db.dispose_engine()`, và `lifespan` trong `main.py` gọi nó khi tắt app (mỗi `TestClient` là một loop riêng). Có test cho cả hai. Mục E15 đã xóa khỏi `deferred-work.md`.
- Thêm ngoài danh sách task: tách `tests/dbutil.py`, và fixture `migrated_db` sao từ một CSDL mẫu đã migrate một lần mỗi phiên test (`CREATE DATABASE ... TEMPLATE`).
- Bất ngờ: trên Windows, `localhost` thử IPv6 trước rồi mới lùi về IPv4, mất khoảng 2 giây mỗi kết nối, nên cả bộ test mất 4 phút 22 giây. Đã đổi `DATABASE_URL` trong `.env.example` và `.env` của máy sang `127.0.0.1`; `dbutil` cũng tự đổi `localhost`. Nay chạy 9 giây. Compose không đổi, vì trong container host là `db`.
- Đã kiểm thật: `REQUIRE_DB=1 uv run pytest` 82 passed, 0 skipped; `ruff check` sạch. `docker compose up --build -d api` có log `Running upgrade 0001 -> 0002`, `alembic_version` = 0002, `audit_log` có 2 trigger, smoke đạt.

## Spec Change Log

## Review Triage Log

Ba lớp chạy tuần tự bằng agent Opus: Blind Hunter (B, 14 mục), Edge Case Hunter (E, 10 mục), Verification Gap (V, 3 mục và 1 mục khác). Không có intent_gap hay bad_spec, nên không quay lại sửa spec.

| # | Phát hiện | Verdict | Đường đi | Bằng chứng |
|---|---|---|---|---|
| B1/E1/E9 | Người đọc đang chờ CSDL ghi giá trị cũ vào cache sau khi phiên khác commit | medium | patch | Có thật: đọc cache, await, rồi mới ghi. Thêm bộ đếm `_generation`; có test giả lập lần xóa xen giữa. |
| B2/E2 | `get` trong giao dịch đang ghi dở nạp giá trị chưa commit vào cache chung | medium | patch | Có thật; test rollback cũ cho thấy giá trị 2 đã vào cache. Phiên có cờ `_DIRTY` thì đọc thẳng CSDL, không nạp cache. |
| B10/E4 | Rollback savepoint, hoặc đóng phiên không commit, không xóa cache | medium | patch | `after_rollback` không chạy khi savepoint kết thúc. Đổi sang `after_transaction_end`; có test savepoint. |
| V1 | Bỏ listener `after_commit` thì không test nào trượt | medium | patch | Thêm test hai phiên đọc trước commit. Đã thử phá: đổi listener về `after_commit` thì 4 test trượt. |
| B3/E3/V-khác | Hai lần ghi đầu cùng một khóa: FOR UPDATE không khóa được gì, dòng sau lỗi 500 vì trùng khóa | low | patch | Có thật khi chưa có dòng. Thêm `pg_advisory_xact_lock(hashtext(key))`; có test hai tác vụ, bỏ khóa thì test trượt. |
| V3 | Chưa có test nào ghim `FOR UPDATE` | low | patch | Test hai lần ghi cùng lúc ở trên kiểm `old_value` nối tiếp đúng thứ tự (20→10, 10→12). |
| E6 | `old`/`new` chứa UUID, datetime, Decimal thì lỗi tuần tự hóa và làm hỏng thao tác | medium | patch | Có thật với JSONB. Dùng `jsonable_encoder`; có test. |
| E7 | `dispose()` ném lỗi thì cache giữ engine chết | low | patch | Bọc `try/finally`. |
| E8 | Lỗi ở `yield` của lifespan thì bỏ qua `dispose` | low | patch | Bọc `try/finally`. |
| B4 | Docstring nói SQL thẳng cũng không sửa được, nhưng chủ bảng tắt được trigger | low | patch | Đúng. Thu hẹp câu chữ; tách vai trò CSDL là ngoài phạm vi đồ án. |
| B5/V2 | Không có kiểm model khớp migration (index, nullable) | medium | patch | Thêm test `compare_metadata` ra rỗng trên CSDL ở head. |
| B6 | `get` tin giá trị JSONB mà không kiểm lại | low | reject | Chỉ `set` ghi bảng, và `set` luôn kiểm; kiểm lại khi đọc là thêm nhánh cho trường hợp chưa xảy ra. |
| B7 | Khóa lạ: `get` ném KeyError, `set` trả 422 | false | reject | Cố ý: `get` chỉ do mã gọi (khóa lạ là lỗi lập trình); `set` nhận dữ liệu người dùng ở Epic 6. |
| B8 | Lưu lại đúng giá trị cũ vẫn ghi một dòng nhật ký | low | patch | Không đổi gì thì không phải lần "sửa" theo FR-55. Bỏ qua khi giá trị bằng giá trị đang lưu; có test. |
| B9 | Miền hợp lệ ngoài OTP cũng chưa có nguồn; test chưa ghim đúng 12 khóa | low | patch | Ghi miền là giả định trong memlog; test kiểm đúng tập 12 khóa và mặc định OTP. |
| B11 | Patch thiếu spec và sprint-status | false | reject | Cố ý: lớp review mù không được đọc spec. |
| B12 | `get`/`set` che hàm có sẵn của Python | low | reject | Spine gọi đúng tên `catalog.settings.get/set`; trong tệp không dùng `set()` có sẵn. |
| B13 | Sửa `localhost` ở hai chỗ | low | reject | Cố ý: `.env.example` cho máy mới, `dbutil` cho máy đã có `.env` cũ. |
| B14 | Downgrade xóa trigger thừa, thiếu cảnh báo mất lịch sử | low | patch | Bỏ hai dòng thừa, thêm cảnh báo vào docstring. |

Sau khi vá: `REQUIRE_DB=1 uv run pytest` 89 passed, ruff sạch, smoke 12/12 trên container dựng lại.
