"""Cấu hình ứng dụng. Đây là chỗ DUY NHẤT trong `app/` được đọc biến môi trường.

Giá trị lấy từ biến môi trường, rồi tới tệp `.env` ở gốc repo (khi chạy ở máy).
Trong compose, `env_file: .env` đã nạp sẵn nên tệp không cần có trong container.
"""

import hmac
import re
from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/app/core/config.py -> parents[3] là gốc repo.
_REPO_ENV = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=_REPO_ENV,
        env_file_encoding="utf-8",
        # .env còn biến của db, mqtt, backup... mà backend không dùng.
        extra="ignore",
        # MQTT_PORT= để trống trong .env thì dùng mặc định, không lỗi ép kiểu.
        env_ignore_empty=True,
    )

    database_url: str | None = None
    public_base_url: str = "http://localhost:8080"
    # demo rút ngắn các mốc thời gian (AD-23); test dùng trong kiểm thử.
    app_profile: Literal["dev", "demo", "test"] = "dev"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"

    mqtt_host: str = "mqtt"
    mqtt_port: int = 1883
    smtp_host: str = "mailpit"
    smtp_port: int = 1025
    # VNPay sandbox (AD-14). auto: có TMN code và hash secret thì gọi sandbox, không thì cổng giả
    # nội bộ (kiểm thử, demo khi chưa có tunnel). IPN URL đặt cố định ở trang merchant sandbox:
    # PUBLIC_BASE_URL + /api/v1/payments/vnpay/ipn.
    vnpay_adapter: Literal["auto", "sandbox", "fake"] = "auto"
    vnpay_tmn_code: str | None = None
    vnpay_hash_secret: str | None = None
    vnpay_pay_url: str = "https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html"
    # Màn Kết quả nạp tiền của app; return URL chuyển người dùng về đây kèm ?don=<id đơn>.
    topup_result_path: str = "/app/vi/nap-tien/ket-qua"
    # Tìm đường (AD-31): host mới của HeiGIT; khóa miễn phí ở openrouteservice.org.
    # ROUTING_ADAPTER=fake dùng tuyến giả, không gọi mạng (kiểm thử, demo mất mạng).
    routing_adapter: Literal["ors", "fake"] = "ors"
    routing_base_url: str = "https://api.heigit.org/openrouteservice"
    ors_api_key: str | None = None
    # Mailpit không cần đăng nhập; SMTP thật khi demo (Gmail mật khẩu ứng dụng, Brevo) thì điền
    # SMTP_USER, SMTP_PASSWORD và bật SMTP_STARTTLS (AD-31).
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_starttls: bool = False
    smtp_from: str = "Xe hai bánh UEH <khong-tra-loi@xe.ueh.local>"
    # Khóa suy ra khóa bí mật của Xe giả lập: HMAC(SIM_PROVISION_KEY, mã thiết bị) (AD-6).
    sim_provision_key: str | None = None
    # Khóa ký JWT HS256 (AD-15), ít nhất 32 ký tự. Bỏ trống ở hồ sơ dev/test thì mỗi lần
    # khởi động sinh khóa ngẫu nhiên (khởi động lại là phải đăng nhập lại); hồ sơ demo bắt buộc.
    jwt_secret: str | None = None
    # Cookie phiên có cờ Secure. Trình duyệt vẫn nhận cookie Secure trên http://localhost.
    session_cookie_secure: bool = True
    # Khóa ký token thử của luồng SSE, chỉ dùng tới khi story 2.1 gắn đăng nhập thật.
    stream_dev_key: str | None = None

    # Cổng AI (AD-20). auto: có ANTHROPIC_API_KEY thì gọi Anthropic, không có thì dùng FakeLlm
    # (demo mất mạng, kiểm thử). Khóa chỉ nằm ở .env của server (NFR-19).
    ai_provider: Literal["auto", "anthropic", "fake"] = "auto"
    anthropic_api_key: str | None = None
    ai_model: str = "claude-opus-5-5"
    # Chatbot trả lời ngắn, gọi nhiều: dùng model rẻ và nhanh hơn. Bỏ trống thì theo `ai_model`.
    ai_chat_model: str | None = "claude-sonnet-5-5"
    # Mỗi Người thuê hỏi chatbot tối đa bao nhiêu câu một ngày (giờ Việt Nam), để chặn lạm dụng.
    chat_daily_limit: int = 40
    ai_effort: Literal["low", "medium", "high", "xhigh", "max"] = "low"
    # Model từ chối vì chính sách thì API chạy lại trên model dự phòng mặc định; "off" để tắt.
    ai_fallbacks: Literal["default", "off"] = "default"

    # Job theo lịch (AD-23): bật trong compose (api); mặc định tắt để test và lệnh CLI không chạy.
    scheduler_enabled: bool = False
    # Học máy (AD-22): tệp mô hình ở <ML_MODELS_DIR>/<mô hình>/<run_id>.joblib (volume compose).
    ml_models_dir: Path = Path("models")
    # Ảnh tải lên (AD-24): thư mục của adapter cục bộ (compose: volume `media`), cỡ tối đa mỗi ảnh.
    media_dir: Path = Path("media")
    media_max_upload_bytes: int = 10_000_000
    # Giờ chạy job học máy hằng ngày (giờ Việt Nam) và thứ chạy job hằng tuần (ml.cluster.run).
    ml_daily_at: str = "02:00"
    ml_weekly_day: Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"] = "mon"

    @field_validator("public_base_url")
    @classmethod
    def _base_url(cls, value: str) -> str:
        """Gốc của mọi URL tuyệt đối (QR, link thư, return URL VNPay; AD-29): chỉ scheme và host,
        bỏ dấu "/" cuối, để nối đường dẫn không sinh "//"."""
        v = value.strip().rstrip("/")
        u = urlsplit(v)
        if u.scheme not in ("http", "https") or not u.netloc or u.path or u.query or u.fragment:
            raise ValueError(
                "PUBLIC_BASE_URL phải là gốc URL không có đường dẫn, ví dụ https://ten.ngrok-free.app"
            )
        return v

    @field_validator("ml_daily_at")
    @classmethod
    def _hhmm(cls, value: str) -> str:
        if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value.strip()):
            raise ValueError("ML_DAILY_AT phải có dạng HH:MM, ví dụ 02:00")
        return value.strip()

    @field_validator("ai_provider", "ai_effort", "ai_fallbacks", mode="before")
    @classmethod
    def _lower_ai(cls, value: object) -> object:
        return value.strip().lower() if isinstance(value, str) else value

    # Thiết bị IoT (story 3.2, AD-6). Mặc định tắt để kiểm thử và lệnh CLI không nối broker;
    # compose bật cho dịch vụ api.
    mqtt_enabled: bool = False
    # Tài khoản dịch vụ của backend trong CSDL tích hợp của EMQX (bootstrap ở infra/emqx).
    mqtt_backend_username: str = "backend"
    mqtt_backend_password: str | None = None
    # Cổng nội bộ chỉ EMQX gọi (xác thực, ACL thiết bị); 0 là tắt. Caddy không proxy cổng này.
    internal_port: int = 0
    # Token bí mật EMQX gửi trong header X-Internal-Token khi gọi /internal/mqtt/*.
    internal_api_token: str | None = None
    # Lịch chạy trong tiến trình (AD-23): quét mất kết nối, hết hạn Lệnh xe...
    scheduler_enabled: bool = False
    # Ngưỡng pin yếu của Xe điện (%, AD-7); không thuộc danh sách cấu hình FR-55.
    low_battery_pct: int = 20
    # Chuyến mở quá mốc này thì báo "quá lâu chưa trả" (phút). Chuyến dài nhất trong lịch sử là 138
    # phút, nên chuyến bình thường không chạm mốc. Không thuộc danh sách cấu hình FR-55.
    long_trip_minutes: int = 180
    # Chu kỳ quét Xe quá mốc mất kết nối (giây).
    status_scan_seconds: int = 10
    # Job `alerts.scan`: pin yếu, mất kết nối, bước học máy (AD-10, spine: 1 phút).
    alerts_scan_seconds: int = 60
    # Job hủy Đặt giữ quá hạn (FR-08, mục job của spine: 15 giây).
    reservation_expire_seconds: int = 15
    # FR-10: số dư tối thiểu để mở khóa (đồng). Ngoài danh sách FR-55 nên nằm ở .env.
    min_unlock_balance: int = 10_000
    # FR-12: Cước tạm tính chạm phần trăm này của số dư thì nhắc người thuê một lần mỗi Chuyến.
    fare_warn_pct: int = 80
    # Hạn link đặt lại mật khẩu trong thư (FR-04). Không thuộc danh sách FR-55 nên ở .env (AD-18).
    password_reset_ttl_minutes: int = 30

    @field_validator("log_level", mode="before")
    @classmethod
    def _upper_level(cls, value: object) -> object:
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("app_profile", mode="before")
    @classmethod
    def _lower_profile(cls, value: object) -> object:
        return value.strip().lower() if isinstance(value, str) else value

    def require_sim_provision_key(self) -> str:
        key = self.sim_provision_key or ""
        # 64 ký tự hex (32 byte ngẫu nhiên); giá trị mẫu trong .env.example bị từ chối.
        if not re.fullmatch(r"[0-9a-f]{64}", key):
            raise RuntimeError(
                "SIM_PROVISION_KEY phải là 64 ký tự hex: "
                'python -c "import secrets; print(secrets.token_hex(32))"'
            )
        return self.sim_provision_key

    def internal_token_ok(self, presented: str | None) -> bool:
        """So token của EMQX với `INTERNAL_API_TOKEN` (so thời gian hằng). Chưa đặt thì từ chối."""
        expected = self.internal_api_token or ""
        if len(expected) < 32 or presented is None:
            return False
        return hmac.compare_digest(expected.encode(), presented.encode())

    def require_database_url(self) -> str:
        if not self.database_url:
            raise RuntimeError("Thiếu DATABASE_URL: đặt trong .env hoặc biến môi trường.")
        return self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()
