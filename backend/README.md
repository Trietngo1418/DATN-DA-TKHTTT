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
## Cổng AI (`app/integrations/ai/`, story 9.1)

Năm tính năng mô hình ngôn ngữ (chatbot, phân loại ảnh Báo hỏng, chấm Ảnh trả xe, chấm Ảnh đội mũ,
phân loại khiếu nại) chỉ gọi qua `LlmPort` (`get_llm()`). Cổng đặt timeout riêng (chatbot 5 giây,
bốn hàm còn lại 10 giây), không thử lại, đầu ra JSON theo enum ở `core/enums.py`; lỗi, quá hạn,
sai schema hay model từ chối đều trả kết quả dự phòng theo bảng "Gọi mô hình ngôn ngữ" của spine.
Prompt nằm ở `prompts/*.md`, đầu tệp có `version`; sửa prompt thì tăng số này.

Khóa API chỉ đặt trong `.env` của server (NFR-19), không bao giờ vào `web/`:

```
ANTHROPIC_API_KEY=<khóa lấy ở console.anthropic.com, Settings > API Keys>
AI_MODEL=claude-opus-5-5      # đổi model ở đây
AI_EFFORT=low
```

**Chế độ thay thế khi không có khóa.** `AI_PROVIDER=auto` (mặc định) mà chưa có
`ANTHROPIC_API_KEY` thì backend tự dùng `FakeLlm`: không cần mạng, kết quả tất định, log ghi
`ai_fake_mode` lúc khởi tạo. Đặt `AI_PROVIDER=fake` để ép chế độ này cả khi đã có khóa (demo mất
mạng, kiểm thử). `FakeLlm` chấm ảnh theo tên tệp:

| Ảnh | Tên tệp | Kết quả |
| --- | --- | --- |
| Báo hỏng | có `tire`/`lop`, `brake`/`phanh`, `handlebar`, `chain`/`pedal`/`xich`, `broken`/`gay` | loại lỗi tương ứng, còn lại `other` |
| Báo hỏng | có `major`/`nang` | mức nặng, còn lại mức nhẹ |
| Ảnh trả xe | có `fail`/`nghieng` | không đạt, còn lại đạt |
| Ảnh đội mũ | có `no`/`khongmu` | không đội mũ, còn lại có mũ |
| mọi ảnh | có `error`/`loi`, `slow`/`cham` | giả lỗi dịch vụ, giả quá hạn |

Khiếu nại trùng một mẫu trong `tests/fixtures/ai/complaints.json` trả đúng nhãn mẫu, còn lại đoán
theo từ khóa; chatbot trả lời theo từ khóa từ số liệu của chính người hỏi.

Đo độ trễ thật (cần khóa): 20 câu chatbot và 10 ảnh mẫu, in trung vị và p95, `--memlog` ghi vào
memlog kiến trúc; `--model` để đo model khác:

```
uv run python -m app.integrations.ai.latency --memlog
uv run python -m app.integrations.ai.latency --model claude-sonnet-5-5
```

Đánh giá trên bộ mẫu gán nhãn (`tests/fixtures/ai/`, xem `CREDITS.md`), ghi kết quả vào `model_run`:

```
uv run python -m app.ml.eval.llm --task complaint   # damage | return | helmet | complaint
```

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
## Dữ liệu lịch sử và khung học máy (`app/ml/`, story 11.1)

Lịch sử giả lập nằm ở các bảng `hist_*` riêng (Người thuê, Chuyến, Sự kiện lái, Báo hỏng, bảo trì),
chỉ trỏ tới danh mục nên cần `seed-catalog` trước. Lệnh ghi đè toàn bộ `hist_*`, cùng seed và cùng
ngày kết thúc thì ra đúng cùng dữ liệu; mọi mốc thời gian trước 0 giờ ngày kết thúc:

```
uv run python -m app.cli seed-history                 # hồ sơ ml: 9 tuần, ~6.000 Chuyến
uv run python -m app.cli seed-history --profile report --end 2026-12-14   # 3 tuần, ~1.000 Chuyến
docker compose exec api python -m app.cli seed-history
```

Luật sinh dữ liệu và rủi ro "mô hình học lại đúng luật gài sẵn": `docs/du-lieu-lich-su-hoc-may.md`.

### Bộ dữ liệu demo: Chuyến mẫu và một tuần vận hành (`seed-trips`, B0)

`seed-trips` lấy Chuyến từ cùng trình sinh với `hist_*`, nên bảng `trip`, báo cáo và dự báo kể
cùng một câu chuyện. Chạy hai lệnh với cùng `--seed`, `--end`, `--demo` (sau `seed-catalog`):

```
uv run python -m app.cli seed-history --demo
uv run python -m app.cli seed-trips --demo --reset   # 63 ngày, ~6.400 Chuyến, khoảng 1 phút
```

- `--demo` thêm nhóm "tan lớp ở tòa N1": 14 Người thuê lấy xe ở Bãi tòa N1 lúc 16–17 giờ các ngày
  thường, nên bãi này hết xe đúng giờ đó và dự báo báo thiếu. Nhóm này chạy luồng số riêng; không
  có `--demo` thì `hist_*` giữ nguyên như trước.
- Chuyến tính Cước bằng `compute_fare`, trừ Ví bằng `wallet.apply_txn` đúng lúc trả xe. Sự kiện lái
  ghi vào `driving_event`, có Điểm lái và trọng số như hook đóng Chuyến. Tài khoản mẫu
  `hrNNNN.mau@…` không có mật khẩu.
- Tuần vận hành tính theo lúc chạy lệnh:
  - lịch sử trạng thái, bảo trì, Báo hỏng, lệnh xe, Đặt giữ, khiếu nại có hoàn tiền;
  - một Xe bảo trì hơn hai ngày, phiếu nặng quá hạn;
  - một phiếu chưa ai nhận quá 24 giờ;
  - hai Xe nằm không quá 48 giờ;
  - một Xe pin yếu, một Xe mất kết nối;
  - một Xe mở khóa hỏng 3 trong 5 lần trong 24 giờ;
  - cờ vi phạm cũ hơn một ngày đã có người xét.
- Chuyến từ 0 giờ hôm nay chép từ cùng giờ tuần trước. Các mốc "24 giờ qua", "nằm không" tính theo
  lúc chạy, nên chạy lại `seed-history --demo` rồi `seed-trips --demo --reset` ngay trước buổi demo.
  `--end` chỉ nhận hôm nay hoặc tối đa 3 ngày trước, `--days` từ 2.
- Chạy lại cùng tham số thì không đổi gì. Tham số khác thì lệnh dừng và báo lỗi; `--reset` xóa mọi
  dữ liệu mẫu (Chuyến `is_seed`, dòng có khóa `5eed5eed…`, bản tin của lệnh cũ trước B0), tính lại
  Ví, rồi ghi lại. Tài khoản mẫu của lệnh cũ (`sv.mauNN`, `gv.mauNN`) còn lại, ví về 0.

Năm mô hình (`app/ml/models/`): `range` (quãng đường còn đi được), `anomaly` (Isolation Forest),
`risk` (Nguy cơ hỏng 7 ngày), `forecast` (lượt thuê theo Bãi xe và khung 3 giờ), `cluster` (Nhóm
hành vi). Mọi mô hình đọc lịch sử qua `app/ml/data.py`; mỗi lần chạy ghi một dòng `model_run` và tệp
`<ML_MODELS_DIR>/<mô hình>/<run_id>.joblib`. Job theo lịch ở `app/jobs/registry.py`
(`ml.range.train`, `ml.anomaly.train`, `ml.risk.run`, `ml.forecast.run` hằng ngày lúc
`ML_DAILY_AT`, `ml.cluster.run` hằng tuần vào `ML_WEEKLY_DAY`), chỉ chạy khi `SCHEDULER_ENABLED=true`
(compose bật cho `api`). Huấn luyện chạy ở tiến trình con nên `/health` vẫn trả ngay.

Đánh giá bằng một lệnh, seed cố định, bảng có mốc đơn giản; mặc định sinh lại lịch sử trong bộ nhớ
(seed 20261214, hết ngày 14/12/2026) nên không cần CSDL và lần nào cũng ra cùng số:

```
uv run python -m app.ml.eval all --no-db       # range | anomaly | risk | forecast | cluster | all
uv run python -m app.ml.eval risk --source db  # chấm trên dữ liệu hist_* đang có, ghi model_run
```

### Kết quả cho màn hình và nút "Chạy lại" (Epic 11)

Lần chạy thành công ghi bảng kết quả trong cùng giao dịch với dòng `model_run` (`app/ml/results.py`),
nên màn hình chỉ đọc lần chạy thành công mới nhất và không thấy danh sách dở dang.

- Nguy cơ hỏng (story 11.5, bảng `failure_risk`): `GET /api/v1/staff/failure-risk` (quyền
  `forecast.view`) trả mọi Xe xếp giảm dần, 1–3 yếu tố kèm mã (tên đặc trưng ở `app/ml/factors.py`),
  chữ và giá trị. Hệ thống không tự chuyển Xe sang bảo trì.
- `POST /api/v1/staff/failure-risk/runs` chạy lại ngay (`trigger=manual`, chỉ Quản trị viên vì cần
  thêm `settings.manage`), trả 202 kèm `run_id`; bấm lần hai khi chưa xong trả 409
  `ML_RUN_IN_PROGRESS`. Theo dõi bằng `GET /api/v1/staff/ml/runs/{run_id}`.
- Dự báo lượt thuê (story 11.6, bảng `demand_forecast`): `GET /api/v1/staff/forecasts[?station_id=]`
  (quyền `forecast.view`) trả 7 ngày × 6 khung 3 giờ cho mỗi Bãi xe, kèm gợi ý `add` (Thêm xe),
  `remove` (Bớt xe), `keep` (Giữ) so với số Xe sẵn sàng đang đỗ lúc gọi.
  `POST /api/v1/staff/forecasts/runs` chạy lại như Nguy cơ hỏng.
- Nhóm hành vi (story 11.7, bảng `behavior_cluster`, `cluster_member`): chỉ Quản trị viên
  (`behavior.view`). `GET /api/v1/staff/behavior-clusters` trả số tổng hợp và tâm cụm, nhóm dưới
  5 người gộp vào "Khác", không có tên hay mã Người thuê. `PATCH /api/v1/staff/behavior-clusters/{id}`
  đổi tên (ghi Nhật ký thao tác; job tuần sau giữ tên cho nhóm cùng tên gợi ý).
  `POST /api/v1/staff/behavior-clusters/runs` chạy lại.
- Quãng đường còn đi được (story 11.3): `GET /api/v1/public/vehicles/{code}/range` dùng mô hình
  `range` đã nạp trong bộ nhớ (`app/ml/live.py`), kèm `source` (`model` hoặc `estimate` khi chưa
  học lần nào). Thẻ xe và bản đồ công khai (`range_m`) dùng cùng số khi mô hình đã nạp.
- Bất thường (story 11.3, FR-44): job `alerts.scan` mỗi phút có thêm bước học máy chấm Isolation
  Forest trên bản tin 2 phút gần nhất và Chuyến đang chạy, rồi mở Cảnh báo `fall`, `odd_route`,
  `odd_battery_drain` (nguồn `ml`) qua `fleet.open_alert`, cùng khóa gộp với Cảnh báo ngưỡng.
- Quá lâu chưa trả (22/12, bổ sung FR-27): bước `trips.long_trips.scan` của `alerts.scan` mở Cảnh báo
  `long_trip` cho Chuyến mở quá `LONG_TRIP_MINUTES` (mặc định 180). Mốc mất kết nối đi theo chu kỳ Xe
  thật sự gửi: Xe đã khóa giữa Chuyến dùng mốc của Xe đỗ (`fleet.status.reports_often`).
- Chatbot (story 9.8, FR-41): `POST /api/v1/me/chat` (`app/modules/support/chat.py`) lấy Bảng giá,
  số dư, Nợ cước và 5 Chuyến gần nhất của chính người hỏi rồi gọi `LlmPort.chat`. Không có khóa AI
  thì `FakeLlm` trả lời theo từ khóa. `reply = null` nghĩa là AI lỗi hay quá 5 giây; màn
  `/app/tro-giup` hiện "Chatbot đang tạm bận".
- Khiếu nại (story 9.9, FR-50): `app/modules/wallet/complaint_ai.py` nghe `wallet.complaint_submitted`,
  gọi `triage_complaint` với dữ liệu đúng Chuyến (kể cả Báo hỏng trong Chuyến) rồi ghi
  `ai_category`, `ai_summary` trong giao dịch riêng. AI lỗi thì giữ "chưa phân loại".
- Đánh giá Ảnh đội mũ, Ảnh trả xe (story 9.4, 9.5; NFR-21): `uv run python -m app.ml.eval.llm --task
  helmet --synthetic` (hoặc `return`) chấm 30 ảnh vẽ tổng hợp có nhãn, ghi `model_run`; thiếu
  mẫu hay dưới 70% thì thoát mã 3. Không có khóa AI thì `FakeLlm` chấm theo tên tệp: 30/30 chỉ kiểm
  khung, `metrics.passed = null`.
- Báo hỏng (story 9.3, FR-42): `app/modules/maintenance/damage_ai.py` nghe
  `maintenance.damage_report_created`, gửi ảnh đầu và lời mô tả tới `classify_damage_photo`, ghi
  `ai_category`, `ai_severity`; trường loại, mức nào nhân viên chưa sửa thì chép sang cột chính
  thức, mức nặng thì Xe vào bảo trì theo luật story 7.3. AI lỗi thì phiếu giữ "chưa phân loại".
