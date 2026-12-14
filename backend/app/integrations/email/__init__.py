"""Cổng gửi thư (AD-31): adapter SMTP (Mailpit khi phát triển, SMTP thật khi demo) và adapter
giả cho kiểm thử.

Dùng: `await email.get_sender().send(EmailMessage(...))`. Kiểm thử thay bằng `FakeSender` qua
`set_sender` (fixture `outbox` trong conftest). Mẫu thư tiếng Việt ở `templates.py`.

Gửi thư là việc phụ: service gọi sau khi giao dịch CSDL đã commit; gửi hỏng thì trả `False`
và ghi log, không làm hỏng thao tác chính.
"""

import asyncio
import logging
import smtplib
from dataclasses import dataclass
from email.message import EmailMessage as MimeMessage
from email.utils import formatdate, make_msgid
from typing import Protocol

from app.core.config import get_settings

log = logging.getLogger("app.email")

SMTP_TIMEOUT_S = 10


@dataclass(frozen=True, slots=True)
class EmailMessage:
    to: str
    subject: str
    text: str
    html: str | None = None


class EmailSender(Protocol):
    async def send(self, message: EmailMessage) -> None: ...


class SmtpSender:
    """Gửi qua SMTP theo `SMTP_HOST`, `SMTP_PORT` (và tài khoản nếu có)."""

    def _build(self, message: EmailMessage) -> MimeMessage:
        settings = get_settings()
        mime = MimeMessage()
        mime["From"] = settings.smtp_from
        mime["To"] = message.to
        mime["Subject"] = message.subject
        mime["Date"] = formatdate(localtime=False)
        mime["Message-ID"] = make_msgid(domain="xe.ueh.local")
        mime.set_content(message.text)
        if message.html:
            mime.add_alternative(message.html, subtype="html")
        return mime

    def _send_sync(self, mime: MimeMessage) -> None:
        settings = get_settings()
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=SMTP_TIMEOUT_S) as smtp:
            if settings.smtp_starttls:
                smtp.starttls()
            if settings.smtp_user and settings.smtp_password:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(mime)

    async def send(self, message: EmailMessage) -> None:
        # smtplib chặn luồng; chạy trong thread để không giữ vòng asyncio (AD-1).
        await asyncio.to_thread(self._send_sync, self._build(message))


class FakeSender:
    """Giữ thư trong bộ nhớ để kiểm thử đọc lại."""

    def __init__(self, *, fail: bool = False) -> None:
        self.sent: list[EmailMessage] = []
        self.fail = fail

    async def send(self, message: EmailMessage) -> None:
        if self.fail:
            raise OSError("fake SMTP failure")
        self.sent.append(message)


_sender: EmailSender | None = None


def get_sender() -> EmailSender:
    global _sender
    if _sender is None:
        _sender = SmtpSender()
    return _sender


def set_sender(sender: EmailSender | None) -> None:
    """Thay adapter (kiểm thử); `None` thì lần sau dùng lại SMTP."""
    global _sender
    _sender = sender


async def deliver(message: EmailMessage) -> bool:
    """Gửi một thư; lỗi mạng hay SMTP thì ghi log và trả `False`. Không log nội dung thư."""
    try:
        await get_sender().send(message)
    except (OSError, smtplib.SMTPException) as e:
        log.error("email send failed", extra={"error": type(e).__name__})
        return False
    return True
