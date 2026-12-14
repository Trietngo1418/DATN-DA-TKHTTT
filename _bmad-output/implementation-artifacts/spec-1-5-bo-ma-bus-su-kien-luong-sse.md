---
title: 'Story 1.5: Bộ mã dùng chung, bus sự kiện sau commit và luồng SSE'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: '2afe4b8'
route: 'build-parallel'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/build-parallel-brief.md'
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

## Intent

Các nhóm IoT, thuê xe, quản trị cần một cách chung để đẩy cập nhật tới app và web quản trị (AD-3, AD-19). `core/enums.py` đã có từ story 3.x nhưng OpenAPI mới xuất enum nào được endpoint dùng. Story này thêm bus sự kiện chỉ phát sau commit, sổ schema sự kiện SSE, một endpoint `GET /api/v1/stream` lọc theo vai trò, và đưa đủ bộ mã vào `components.schemas`.

Xác thực của luồng là tham số của `build_stream_router(principal=...)`. Trước khi story 2.1 gộp, mặc định dùng token thử ký HMAC bằng `STREAM_DEV_KEY` (không phải JWT). Story 2.1 gắn `current_user` bằng một dòng trong `main.py`.

## Tasks

- [x] `core/events.py`: `Event` (tên, `data`, `renter_id`, `staff`, `views`), `emit(session, event)` phát sau commit, `publish(event)` phát ngay, `subscribe(pattern, handler)`. Hook `after_commit` và `after_transaction_end` của SQLAlchemy.
- [x] `core/sse_events.py`: `SsePayload` (`id`, `at`), sổ `SSE_EVENTS` khai bằng `@sse_event("<mô-đun>.<quá_khứ>")`, sự kiện đầu `stream.connected`, `install_openapi(spec)` thêm schema, `SseEventName`, `SseEventMap`.
- [x] `core/sse.py`: `StreamPrincipal`, `SseHub` (hàng đợi riêng mỗi kết nối, lọc vai trò, chặn trường tiền cho `operator`), `build_stream_router(principal=...)`, token thử `sign_dev_token` / `dev_token_principal`.
- [x] `core/enums.py`: `enum_schemas()` cho mọi `StrEnum` của AD-33.
- [x] `main.py`: lifespan bật, tắt hub; gắn router luồng; OpenAPI thêm enum và schema SSE (chỉ thêm dòng).
- [x] `core/config.py`, `.env.example`: `STREAM_DEV_KEY`.
- [x] `cli.py`: `stream-token --role ... [--user ...]` in token thử.
- [x] Test: bus (rollback, commit đúng một lần, xử lý lỗi handler, async handler), hub (lọc vai trò, `views`, chặn Cước cho `operator`, tràn hàng đợi), endpoint (401, nhận `stream.connected` và sự kiện đúng schema qua ASGI thật), OpenAPI (enum, schema SSE), CHECK của CSDL khớp enum.
- [x] `web`: `npm run gen:api`.

## Acceptance Criteria

- Given `core/enums.py`, when xuất OpenAPI, then mọi `StrEnum` ở đó có trong `components.schemas`; mọi cột dựng bằng `check_sql` trong CSDL đã migrate có CHECK đúng tập giá trị của enum.
- Given service gọi `events.emit(session, ev)` trong `async with session.begin()`, when giao dịch rollback, then không handler nào nhận; commit thì nhận đúng một lần, sau commit.
- Given token thử hợp lệ mở `GET /api/v1/stream`, when backend phát sự kiện khai báo trong `core/sse_events.py`, then client nhận `event` và `data` đúng schema, chỉ khi vai trò được nhận; không token hoặc token sai thì 401 mã `UNAUTHENTICATED`.
- Caddy đã có `flush_interval -1` cho `/api/*` (story 1.1); endpoint trả `X-Accel-Buffering: no`, ping 15 giây một lần.

## Cách dùng (cho module khác)

```python
from app.core import events
from app.core.sse_events import SsePayload, sse_event

# core/sse_events.py: khai schema một lần
@sse_event("fleet.command_succeeded")
@sse_event("fleet.command_failed")
class VehicleCommandResult(SsePayload):
    vehicle_id: uuid.UUID

# service.py: trong giao dịch
async with session.begin():
    ...
    events.emit(session, events.Event(
        "fleet.command_succeeded",
        VehicleCommandResult(id=cmd.id, at=clock.now(), vehicle_id=cmd.vehicle_id),
        renter_id=trip.renter_id,   # Người thuê nào nhận; None là không Người thuê nào
        staff=True,                 # operator và admin có nhận không
        views={"operator": ...},    # schema riêng cho một vai trò; None là ẩn với vai trò đó
    ))
```

Handler việc phụ (thông báo, tính lại) đăng ký bằng `events.subscribe("trips.trip_ended", fn)`; `fn` sync hoặc async, lỗi chỉ ghi log.

## Verification

- `cd backend && uv run pytest -q tests/test_core_events.py tests/test_sse.py tests/test_enums_openapi.py`
- Thủ công: đặt `STREAM_DEV_KEY` (≥ 32 ký tự) trong `.env`, chạy api, `uv run python -m app.cli stream-token --role admin`, rồi `curl -N -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/stream` thấy `event: stream.connected`.

## Hoãn

- Không dùng thư viện `sse-starlette` như spine ghi: FastAPI 0.165 có sẵn `EventSourceResponse` (cùng định dạng dây, có ping, `X-Accel-Buffering: no`), bớt một phụ thuộc.
- Không phát lại sự kiện theo `Last-Event-ID`; mất kết nối thì giao diện tải lại (AD-3 chấp nhận).
- Không giới hạn số luồng mỗi người dùng ở server; client giữ đúng một luồng (`web/src/lib/sse.ts`).
- Sự kiện phát trong savepoint (`begin_nested`) bị rollback vẫn phát nếu giao dịch ngoài commit. Service không phát trong savepoint.
- Token thử không có hạn; chỉ bật khi đặt `STREAM_DEV_KEY`. Bỏ khi story 2.1 gắn `current_user`.
