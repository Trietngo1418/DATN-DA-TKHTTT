---
title: 'Story 1.3: Lõi backend: cấu hình, đồng hồ, lỗi chuẩn, Alembic và Swagger'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: 'f569463f9771bdb13b4368d13472e28c25edcd65'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Backend mới có `main.py` với một route health. Chưa có cấu hình tập trung, đồng hồ thay được, dạng lỗi chuẩn (FastAPI vẫn trả `{"detail":...}`), log JSON hay Alembic. Mọi mô-đun từ story 1.4 trở đi đều cần các phần này.

**Approach:** Thêm `app/core/` gồm `config`, `clock`, `errors`, `logging`, `db`. Bọc mọi lỗi về `{error:{code,message,details}}`. Thêm middleware `request_id` và log JSON một dòng có che dữ liệu nhạy cảm. Dựng Alembic async với migration gốc bật `postgis` và `pgcrypto`; container `api` chạy `alembic upgrade head` trước uvicorn. Thêm `app/cli.py export-openapi`, và sửa OpenAPI để mọi phản hồi 422 trỏ vào schema lỗi chuẩn.

## Boundaries & Constraints

**Always:** Chỉ `core/config.py` đọc biến môi trường, `extra="ignore"` vì `.env` còn biến của dịch vụ khác. `now()` trả `datetime` UTC có tzinfo. `code` viết SCREAMING_SNAKE; `message` là tiếng Anh, chỉ để gỡ lỗi. Lỗi 500 không lộ traceback hay chuỗi ngoại lệ ra body. Log ghi path không kèm query, vì EventSource sẽ mang token trên query. Ghim đúng phiên bản: `pydantic-settings==2.16.3` (thêm vào bảng Stack), `alembic==1.20.1`, `pydantic==2.14.4`.

**Never:** Không thêm `structlog` (dùng `logging` thư viện chuẩn). Không tạo bảng nghiệp vụ, không seed, không audit, không `settings_registry` (để story 1.4). Downgrade của migration gốc không `DROP EXTENSION`. Không sửa `spikes/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Lỗi nghiệp vụ | route ném `AppError("VEHICLE_RESERVED", status=409, details={...})` | 409, `{error:{code:"VEHICLE_RESERVED",message,details}}` | N/A |
| Sai kiểu | body/query sai kiểu | 422 `VALIDATION_FAILED`, `details.fields=[{loc,type}]` | không trả `input` gốc (có thể là mật khẩu) |
| Route không có | `GET /api/v1/khong-co` | 404 `NOT_FOUND` | N/A |
| Sai method | `DELETE /api/v1/health` | 405 `METHOD_NOT_ALLOWED` | giữ header `Allow` |
| Ngoại lệ lạ | route raise `RuntimeError("secret")` | 500 `INTERNAL_ERROR`, body không chứa "secret" | log một dòng mức error kèm `request_id` |
| request_id | có header `X-Request-ID` hợp lệ / không có | dùng lại / sinh uuid4; luôn trả lại trong header | giá trị lạ (dài >64, ký tự ngoài `[A-Za-z0-9-]`) thì sinh mới |
| Che log | `extra={"password":"x","otp":"1","token":"t","authorization":...,"api_key":...}` | các khóa này ghi `"***"` | khớp không phân biệt hoa thường, cả dict lồng |

</frozen-after-approval>

## Code Map

- `backend/app/main.py` -- hiện có `HealthOut`, `api_v1`, `app`. Giữ route health và tag `system`; chuyển sang `create_app()` và gắn handler, middleware.
- `backend/tests/test_health.py` -- test health đang có, phải vẫn đạt.
- `backend/Dockerfile` -- đang chỉ COPY `app`; cần COPY thêm `migrations`, `alembic.ini`, `start.sh`.
- `compose.yaml` dịch vụ `api` -- đã có `DATABASE_URL` trỏ `db`, healthcheck `/api/v1/health`; không đổi.
- `.env.example` -- thêm `APP_PROFILE`, `LOG_LEVEL`.
- `backend/tests/test_spikes.py` -- mẫu dò CSDL theo URL và `REQUIRE_DB=1`; dùng lại cách này cho test migration.
- `_bmad-output/planning-artifacts/architecture/.../ARCHITECTURE-SPINE.md` dòng ~425 bảng Stack -- thêm dòng pydantic-settings.

## Tasks & Acceptance

**Execution:**
- [x] `backend/pyproject.toml`, `uv.lock` -- thêm `pydantic==2.14.4`, `pydantic-settings==2.16.3`, `alembic==1.20.1` -- ghim theo Stack.
- [x] `backend/app/core/__init__.py`, `config.py` -- `Settings` (database_url, public_base_url, app_profile `dev|demo|test`, log_level, mqtt_host/port, smtp_host/port) và `get_settings()` có cache.
- [x] `backend/app/core/clock.py` -- `now()`, `set_clock(fn)`, `reset_clock()`, `FakeClock(start).advance(timedelta)`.
- [x] `backend/app/core/errors.py` -- `AppError`, `ErrorBody`/`ErrorOut`, `install_error_handlers(app)` cho AppError, RequestValidationError, StarletteHTTPException (401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 404, 405, còn lại `HTTP_<status>`), Exception.
- [x] `backend/app/core/logging.py` -- formatter JSON một dòng (`at`, `level`, `logger`, `msg`, `request_id`, extra đã che), `contextvar` request_id, middleware ASGI thuần (không `BaseHTTPMiddleware`, để không đệm SSE) ghi một dòng mỗi request.
- [x] `backend/app/core/db.py` -- engine async và `async_sessionmaker` tạo lười từ settings, chưa ai dùng ngoài Alembic.
- [x] `backend/app/main.py` -- `create_app()`, gắn lỗi và logging, `custom_openapi` thay `HTTPValidationError` bằng `ErrorOut`.
- [x] `backend/app/cli.py` -- `python -m app.cli export-openapi [--out PATH]`, mặc định in ra stdout, JSON UTF-8 có thụt lề.
- [x] `backend/alembic.ini`, `backend/migrations/{env.py,script.py.mako,versions/0001_baseline_extensions.py}` -- env async lấy URL từ `get_settings()`; baseline `CREATE EXTENSION IF NOT EXISTS postgis; pgcrypto`.
- [x] `backend/start.sh`, `backend/Dockerfile` -- `alembic upgrade head && exec uvicorn ... --workers 1 --no-access-log`.
- [x] `backend/tests/conftest.py`, `tests/test_core_*.py`, `tests/test_migrations.py` -- test cho mọi dòng của ma trận, đồng hồ giả, OpenAPI (mọi route có `response_model`, `tags`; 422 trỏ `ErrorOut`), CLI, quét `app/` không có `os.environ`/`os.getenv` ngoài `core/config.py`, migration trên CSDL thật (bỏ qua khi không có CSDL, `REQUIRE_DB=1` thì lỗi).
- [x] `backend/README.md`, `.env.example`, bảng Stack -- ghi lệnh Alembic, CLI và biến mới.

**Acceptance Criteria:**
- Given đồng hồ giả đặt lúc 2026-01-01T00:00Z, when gọi `clock.now()` rồi `advance(10 phút)`, then trả đúng mốc và `tzinfo` là UTC.
- Given container `db` đang chạy, when `docker compose up --build api`, then log có dòng Alembic chạy tới head, `pg_extension` có `postgis` và `pgcrypto`, rồi health đạt.
- Given app đang chạy, when mở `/docs` và `/openapi.json`, then cả hai trả 200, và `export-openapi` in ra đúng tài liệu đó.
- Given chạy lại `alembic upgrade head` lần hai, then không lỗi và không thêm revision.

## Design Notes

Dạng lỗi tại một chỗ, các mô-đun sau chỉ cần `raise`:

```python
raise AppError("UNLOCK_REFUSED", "unlock refused", status_code=409,
               details={"reasons": ["BALANCE_LOW", "HAS_DEBT"]})
```

Middleware viết ASGI thuần vì `BaseHTTPMiddleware` gây lỗi khi stream SSE (story 1.5). Tắt access log của uvicorn vì nó in cả query string.

## Verification

**Commands:**
- `cd backend && uv run ruff check && uv run pytest` -- expected: tất cả đạt, test migration chạy thật (không bỏ qua) khi `db` đang lên.
- `docker compose up --build -d && sh scripts/smoke.sh` -- expected: 8/8 đạt.
- `docker compose exec db psql -U ueh -d ueh_xe -c "select extname from pg_extension"` -- expected: có postgis, pgcrypto.

## Implementation Notes

- Mã viết trực tiếp trong phiên chính (không dispatch agent con), theo cách làm đã thống nhất với user.
- Ghim `pydantic-settings==2.16.3`, `alembic==1.20.1`, `pydantic==2.14.4` (kéo theo mako 1.4.3, python-dotenv 1.2.4). Đã thêm pydantic-settings vào bảng Stack.
- `Settings` đọc `.env` ở gốc repo khi chạy ở máy; trong container không có tệp đó, compose nạp qua `env_file`. `database_url` để tùy chọn, `require_database_url()` báo lỗi rõ khi thiếu, nên import app không cần CSDL.
- Bất ngờ: FastAPI 0.165 bọc router con bằng `_IncludedRouter`, nên `app.routes` không còn chứa `APIRoute`. Test "mọi endpoint có response_model và tag" kiểm trên tài liệu OpenAPI: mỗi thao tác phải có tag và có phản hồi 2xx mang schema.
- Bất ngờ: `--no-access-log` của uvicorn chỉ gỡ handler. Khi cho logger `uvicorn.access` đi qua root, log vẫn lọt ra kèm query string. Nay logger này bị tắt hẳn; `RequestContextMiddleware` ghi một dòng mỗi request. Bỏ thêm trường `color_message` (mã màu ANSI) của uvicorn.
- `request_id` truyền thẳng vào `extra` của log request và log lỗi 500, không phụ thuộc lúc format. Contextvar không reset vì handler 500 chạy ở lớp ngoài middleware.
- Thêm ngoài danh sách task, nhưng cần để đạt AC "`/docs` mở được" trên cổng web và tunnel: Caddy và Vite dev chuyển `/docs`, `/docs/*`, `/redoc`, `/openapi.json` sang `api`. `scripts/smoke.sh` kiểm thêm `/openapi.json` 200 và `/docs` là Swagger (10 mục).
- Test migration tạo một CSDL trống tên ngẫu nhiên, chạy `upgrade head` hai lần, kiểm `postgis`, `pgcrypto`, `gen_random_uuid()` và `alembic_version`, rồi `DROP DATABASE ... WITH (FORCE)`.
- Log của Alembic lúc khởi động vẫn là chữ thường (định dạng `fileConfig` của alembic.ini). Nó chạy trước app, không phải log ứng dụng.
- Sau review: 48 passed, smoke 12/12 (thêm `/redoc` và kiểm CSDL đã migrate).
- Đã kiểm thật (trước review): `REQUIRE_DB=1 uv run pytest` 37 passed; `ruff check` và `npm run lint` sạch; `docker compose up --build -d api web` thì log có `Running upgrade -> 0001`, `pg_extension` có postgis và pgcrypto, `alembic_version` = 0001, smoke đạt 10/10. Log không chứa chuỗi token đã gửi qua query.

## Spec Change Log

## Review Triage Log

Ba lớp chạy tuần tự bằng agent Opus: Blind Hunter (B, 14 mục), Edge Case Hunter (E, 21 mục), Verification Gap (V, 3 mục). Không có intent_gap hay bad_spec nên không quay lại sửa spec.

| # | Phát hiện | Verdict | Đường đi | Bằng chứng |
|---|---|---|---|---|
| B1 | Thiếu lifespan, không dispose engine, không có `get_session`, `db.py` chưa test | false | reject | Spec không đòi lifespan (MQTT, scheduler, SSE đến ở story sau); chưa ai tạo engine nên không có gì để dispose. |
| B2/E16 | `build_openapi` bỏ `description`, `openapi_tags`, `servers`, `webhooks`... | low | patch | Đúng: chỉ truyền title, version, routes. Nay truyền đủ tham số của app; có test. |
| B3 | Chỉ 422 trỏ `ErrorOut`; 401/404/409/500 không có kiểu lỗi trong OpenAPI | medium | patch | Story 1.6 sinh kiểu bằng openapi-typescript sẽ thiếu kiểu lỗi. Thêm phản hồi `default` = `ErrorOut` cho mọi thao tác; có test. |
| B4/E7/E8 | `HTTPException` có `detail` là dict thì mất; 422, 500 tự ném ra mã `HTTP_422`, `HTTP_500` | low | patch | Đúng. Dict nay vào `details`; 422 thành `VALIDATION_FAILED`, 500 thành `INTERNAL_ERROR`; có test. |
| B5 | Che log: hụt header gạch ngang (`x-api-key`, `proxy-authorization`); không che `msg` và traceback | low | patch (một phần) | Tên có gạch ngang lọt thật, nay quy `-` về `_`. Che `msg`, traceback hay thêm `passwd`, `pin`... thì không có cách chung, bác. |
| B6 | Mỗi lỗi 500 ra hai dòng log error (`app.errors` và `uvicorn.error`) | medium | patch | Chạy uvicorn thật đã thấy hai dòng. Thêm filter bỏ dòng "Exception in ASGI application" của uvicorn; có test. |
| B7 | Healthcheck 5 giây một lần làm ngập log INFO | low | patch | Đúng, khoảng 720 dòng mỗi giờ. Health trả 200 thì ghi mức DEBUG; đã kiểm log container còn 0 dòng; có test. |
| B8 | Docstring nói pgcrypto để dùng `gen_random_uuid` là sai | low | patch | `gen_random_uuid()` có trong lõi từ PG13. Sửa docstring; test đổi sang `digest()` để thật sự thử pgcrypto. Giữ extension vì spine yêu cầu. |
| B9 | Revision sinh mã hex ngẫu nhiên, lệch kiểu `0001` | low | patch | README hướng dẫn `--rev-id 0002`. |
| B10 | Downgrade chưa test | false | reject | Downgrade gốc cố ý là no-op (spec cấm DROP EXTENSION), không có gì để kiểm. |
| B11/E10 | `LOG_LEVEL=info` hay `CRITICAL` làm api chết lúc khởi động | medium | patch | Đúng với Literal phân biệt hoa thường. Thêm validator quy hoa/thường và `CRITICAL`; có test. |
| B12 | Swagger mở công khai trên tên miền demo | false | reject | Cố ý: NFR-17 và AC đòi giảng viên mở `/docs`. |
| B13 | Import `app.main` cấu hình lại log; smoke thiếu `/redoc` | low | patch (một phần) | Thêm kiểm `/redoc`. Cấu hình log lúc import là cách chạy bình thường của uvicorn, bác. |
| B14/E20 | Regex luật env, clock bị lách bằng import đổi tên | low | reject | Muốn chặn phải quét AST, tốn công; đây là lưới an toàn, không phải bằng chứng. |
| E1 | Model Pydantic trong `extra` bị in repr kèm mật khẩu | low | reject | Chưa ai gọi như vậy; muốn chặn phải thêm nhánh xử lý. |
| E2 | Khóa `extra` tên `level`, `at`, `exc` ghi đè trường lõi | low | patch | Đúng. Ghi extra trước, trường lõi sau; có test. |
| E3 | set, khóa không phải chuỗi, cấu trúc tự tham chiếu | low | reject | Hiếm, muốn chặn phải thêm phần dò vòng. |
| E4 | `X-Request-ID` có xuống dòng ở cuối lọt qua `$` | false | patch (rẻ) | h11 từ chối header có xuống dòng nên không xảy ra; vẫn đổi sang `fullmatch` vì chỉ là sửa một chữ. |
| E5 | Client ngắt trước khi có response vẫn ghi status 500 | low | patch | Đúng. Status nay là `None` nếu chưa bắt đầu, 500 chỉ khi app ném lỗi. |
| E6 | Header `x-request-id` trùng | false | reject | Không lớp nào bên dưới đặt header này; phản hồi 500 đi qua lớp ngoài middleware. |
| E9 | `AppError` nhận mã có `
`; nhận status dưới 400 | low | patch (một phần) | `fullmatch` chặn `
`, có test. Thêm kiểm status thì bác (thêm điều kiện, chưa ai gọi sai). |
| E11 | `MQTT_PORT=` để trống làm hỏng ép kiểu | low | patch | Bật `env_ignore_empty`; có test. |
| E12 | `DATABASE_URL` dùng driver đồng bộ | low | reject | `.env.example` và compose đều dùng asyncpg. |
| E13 | `asyncio.run` trong env.py khi đã có event loop | low | reject | Chưa ai gọi Alembic từ code async. |
| E14 | Chạy alembic từ gốc repo không import được `app` | low | patch | Đổi `prepend_sys_path = %(here)s`. |
| E15 | Engine cache dùng chung giữa nhiều event loop | maybe-false | defer | Chưa ai dùng `get_engine`. Muốn biết thì chờ test async đầu tiên ở story 1.4. |
| E17 | Path item có khóa không phải thao tác làm `.get` hỏng | false | reject | `get_openapi` của FastAPI chỉ sinh khóa method ở path item. |
| E18 | Tên schema đụng `ErrorOut`, `ValidationError` | low | reject | Chưa có model nào trùng tên. |
| E19 | `--out` trỏ vào thư mục chưa có | low | patch | Tạo thư mục cha; có test. |
| E21 | Spec chỉ liệt kê 401/403/404/405, code ánh thêm 400/409/413/415/429 | low | patch | Lệch spec. Bỏ các mã thêm; chỉ giữ thêm 422, 500 vì trùng mã chuẩn của handler riêng. |
| V1 | Test migration tự bỏ qua; smoke không kiểm lược đồ | medium | patch | README ghi lệnh `REQUIRE_DB=1 uv run pytest`; smoke kiểm `alembic_version` và hai extension (đạt 12/12). |
| V2 | Proxy `/redoc` và Vite chưa được kiểm | low | patch (một phần) + defer | Smoke kiểm `/redoc`. Proxy Vite hoãn tới khi web có trình chạy test (story 1.6). |
| V3 | `LOG_LEVEL` chưa có test ở tầng app | low | patch | Thêm test đặt `LOG_LEVEL=warning` rồi kiểm mức của root. |
