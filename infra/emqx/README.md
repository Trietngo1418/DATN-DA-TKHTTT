# Cấu hình EMQX

Story 3.2: thiết bị xác thực bằng Mã thiết bị, mỗi thiết bị chỉ chạm chủ đề của mình (AD-6, `docs/api/device-contract.md`).

| Tệp | Vai trò |
|---|---|
| `entrypoint.sh` | chép cấu hình vào `/opt/emqx/etc`, thay địa chỉ cổng nội bộ và token, sinh `auth-built-in-db-bootstrap.csv` từ `.env`, rồi chạy entrypoint gốc của ảnh |
| `emqx.conf` | chuỗi xác thực (CSDL tích hợp → HTTP `/internal/mqtt/auth`) và nguồn phân quyền (`acl.conf` → HTTP `/internal/mqtt/acl`), `no_match = deny` |
| `acl.conf` | quyền của tài khoản `sim`; `backend` là superuser |

Biến cần có trong `.env`: `INTERNAL_API_TOKEN`, `MQTT_BACKEND_PASSWORD`, `MQTT_SIM_PASSWORD`. Thiếu thì container `mqtt` dừng ngay và in tên biến thiếu. `EMQX_INTERNAL_BASE_URL` (mặc định `http://api:8001`) chỉ đổi khi thử EMQX riêng với backend chạy ở máy, ví dụ `http://host.docker.internal:18001`.

EMQX chỉ nạp tài khoản dịch vụ khi CSDL tích hợp chưa có tài khoản đó. Đổi mật khẩu trong `.env` sau lần chạy đầu thì xóa volume `emqx-data` hoặc đổi trên bảng điều khiển (http://localhost:18083).

Thử nhanh bằng `mosquitto_pub` (mã sai bị từ chối, NFR-14):

```sh
mosquitto_pub -h 127.0.0.1 -p 1883 -i dev-000000000000 -u dev-000000000000 -P sai -t v1/dev/dev-000000000000/telemetry -m '{}'
# Connection error: Connection Refused: not authorised.
```
