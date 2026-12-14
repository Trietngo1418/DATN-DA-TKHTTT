# Backend FastAPI

Project uv, Python 3.13. Chạy cả hệ thống bằng `docker compose up` ở gốc repo (xem README gốc). Hợp đồng MQTT nằm ở `docs/api/device-contract.md`.

Phát triển ở máy (cần `.env` ở gốc repo và container `db` đang chạy):

```
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
uv run ruff check
REQUIRE_DB=1 uv run pytest   # bỏ REQUIRE_DB=1 thì test cần CSDL chỉ bị bỏ qua khi db tắt
```

Tài liệu API: `/docs` (Swagger), `/redoc`, `/openapi.json`. Xuất ra tệp:

```
uv run python -m app.cli export-openapi --out openapi.json
```

## Lõi dùng chung (`app/core/`)

- `config.py`: chỗ duy nhất đọc biến môi trường (`get_settings()`). Biến mới thêm vào `Settings` và `.env.example`.
- `clock.py`: `now()` trả giờ UTC có múi giờ. Không gọi `datetime.now()` ở chỗ khác. Kiểm thử dùng fixture `fake_clock`.
- `errors.py`: lỗi luôn có dạng `{"error": {"code", "message", "details"}}`. Lỗi nghiệp vụ thì `raise AppError("MA_LOI", "...", status_code=409, details={...})`.
- `logging.py`: log JSON một dòng có `request_id` (nhận từ header `X-Request-ID` hoặc tự sinh, trả lại trong header). Khóa như `password`, `otp`, `token`, `authorization`, `api_key` được ghi thành `***`.
- `db.py`: engine async và `async_sessionmaker`.

## Migration

Mọi thay đổi lược đồ đi qua Alembic (`migrations/versions/`). Container `api` tự chạy `alembic upgrade head` khi khởi động (`start.sh`). Tạo migration mới:

```
uv run alembic revision --rev-id 0002 -m "mô tả ngắn"
```

Đánh số revision liên tiếp (`0002`, `0003`...) bằng `--rev-id` để tên tệp xếp đúng thứ tự như `0001_baseline_extensions.py`.

## Dữ liệu nạp sẵn

`api` tự chạy `python -m app.cli seed-catalog --if-empty` sau `alembic upgrade head`: CSDL trống
thì nạp 3 Cơ sở, 6 Bãi xe, 10 Dock sạc, Vùng hoạt động, 6 dòng Bảng giá và 50 Xe giả lập; đã có
dữ liệu thì bỏ qua. Chạy tay: `uv run python -m app.cli seed-catalog` (chạy lại không tạo trùng).

CSDL đã nạp theo seed cũ (ví dụ trước story 3.7: chưa có Bãi ký túc xá, mặt bằng Cơ sở N còn lệch
63 m) thì `seed-catalog` thường dừng và báo lỗi, còn `api` lúc khởi động chỉ ghi cảnh báo. Khi đó chạy
`docker compose exec api python -m app.cli seed-catalog --sync` (hoặc ở máy:
`uv run python -m app.cli seed-catalog --sync`).

Lệnh đồng bộ thêm hàng còn thiếu và ghi đè cho khớp dữ liệu nạp:
- ranh Cơ sở, vị trí, bán kính và sức chứa Bãi xe, bãi và vị trí của Dock (theo mã), Vùng hoạt động;
- loại, bãi, trạng thái, pin và vị trí của Xe (theo mã).

Lệnh không xóa hàng nào và giữ mã thiết bị, mã QR đã có. Nó đặt lại trạng thái và pin của mọi Xe nạp
sẵn, nên chỉ chạy khi không có chuyến đang chạy. Chạy lần hai báo 0 thay đổi. Trên Windows đặt
`PYTHONUTF8=1` để in được chữ Việt.

Cần `SIM_PROVISION_KEY` trong `.env` (64 ký tự hex) để suy ra khóa bí mật của Xe giả lập:
`python -c "import secrets; print(secrets.token_hex(32))"`. CSDL chỉ lưu bản băm của khóa.
Đổi khóa sau khi đã nạp thì Trình giả lập không xác thực được với các Xe cũ.

## Tài khoản và quyền (Epic 2)

Mô-đun `app/modules/accounts` sở hữu bảng `user_account` (D1). Ma trận quyền PRD §2.4 nằm ở
`app/core/permissions.py`: enum `Perm`, bảng `ROLE_PERMS`, dependency `current_user` và
`require(Perm.…)`. Mọi endpoint ngoài `/public`, `/auth`, `/payments` phải khai báo
`Depends(require(Perm.…))`; `tests/test_permissions.py` quét router và trượt nếu thiếu. Cách gắn
vào router xem docstring đầu tệp `permissions.py`.

JWT HS256 hạn 8 giờ, nhận từ header `Authorization: Bearer` (Swagger: nút Authorize) hoặc cookie
httpOnly `ueh_session`. Khóa ký đọc từ `JWT_SECRET`; bỏ trống ở hồ sơ `dev` thì mỗi lần khởi động
sinh khóa ngẫu nhiên.

Tạo Quản trị viên hoặc Nhân viên vận hành:

```
uv run python -m app.cli create-admin --email quantri2@ueh.edu.vn --role admin --name "Tên"
docker compose exec api python -m app.cli create-admin --email ... --password ...
```

Mật khẩu từ 8 ký tự, tối đa 72 byte UTF-8 (giới hạn của bcrypt); CSDL chỉ lưu bản băm.

Tài khoản mẫu (`uv run python -m app.cli seed-accounts`, `api` tự chạy khi khởi động; đã có thì
bỏ qua). Mật khẩu chung: `ueh-demo-2026`. Đổi mật khẩu các tài khoản này trước khi mở demo ra
internet qua tunnel.

| Email | Vai trò |
| --- | --- |
| `quantri@ueh.edu.vn` | Quản trị viên (`admin`) |
| `vanhanh@ueh.edu.vn` | Nhân viên vận hành (`operator`) |
| `lananh.nguyen@st.ueh.edu.vn` | Người thuê, Sinh viên |
| `ha.pham@ueh.edu.vn` | Người thuê, Giảng viên/Nhân viên |

### Đăng ký, OTP và thư

`POST /api/v1/auth/register` tạo Người thuê chờ kích hoạt và gửi mã OTP 6 số qua cổng thư
`app/integrations/email` (SMTP; kiểm thử dùng `FakeSender` qua fixture `outbox`). Khi phát triển
thư tới Mailpit: xem ở http://127.0.0.1:8025. Backend chạy ở máy thì đặt `SMTP_HOST=127.0.0.1`
(compose mở cổng 1025 của Mailpit). Hạn mã lấy từ cấu hình `otp_ttl_minutes` (mặc định 10 phút).

### Đăng nhập, khóa tạm và đặt lại mật khẩu

`POST /api/v1/auth/login` đặt cookie phiên; sai mật khẩu luôn trả `INVALID_CREDENTIALS` (không lộ
email có tồn tại). Sai 5 lần liền thì Khóa đăng nhập tạm thời `login_lock_minutes` phút (cấu hình
FR-55, mặc định 15, hồ sơ demo 2): trả `LOGIN_LOCKED` 429 kèm `retry_after_s`. `POST
/api/v1/auth/logout` xóa cookie. `POST /api/v1/auth/password/forgot` gửi link một lần
`{PUBLIC_BASE_URL}/app/dat-mat-khau?token=…`, hạn `PASSWORD_RESET_TTL_MINUTES` (mặc định 30);
đặt lại xong thì `token_version` tăng nên mọi phiên cũ thoát. Bảng `auth_token` giữ bản băm của
link, dùng chung cho link đặt mật khẩu lần đầu của nhân viên (`purpose="set_password"`).

### Hồ sơ và đổi mật khẩu

`GET /api/v1/me/profile` (mọi vai trò), `PATCH /api/v1/me/profile` (chỉ Người thuê, quyền
`PROFILE_EDIT`; nhân viên 403): họ tên, số điện thoại 10 số bắt đầu bằng 0 (`PHONE_INVALID`).
`POST /api/v1/me/password` (mọi vai trò): sai mật khẩu cũ `WRONG_PASSWORD`; đổi xong
`token_version` tăng nên máy khác thoát, máy đang đổi được cấp cookie mới.
