"""Mẫu thư tiếng Việt. Mỗi mẫu có bản chữ thường và bản HTML đơn giản (không ảnh, không CSS ngoài).

Giọng theo luật chữ của EXPERIENCE.md: gọi "bạn", câu ngắn, không "chúng tôi", không chấm than.
"""

from html import escape

from app.integrations.email import EmailMessage

SERVICE = "Xe hai bánh UEH"


def _html(paragraphs: list[str], highlight: str | None = None, link: str | None = None) -> str:
    parts = [f"<p>{escape(p)}</p>" for p in paragraphs]
    if highlight:
        parts.insert(
            1,
            '<p style="font:600 28px/1.2 monospace;letter-spacing:6px;margin:16px 0">'
            f"{escape(highlight)}</p>",
        )
    if link:
        parts.insert(1, f'<p><a href="{escape(link, quote=True)}">{escape(link)}</a></p>')
    body = "".join(parts)
    return (
        '<!doctype html><html lang="vi"><body style="font:15px/1.5 sans-serif;color:#0d0d0c">'
        f'{body}<p style="color:#5e5e5e">{SERVICE}</p></body></html>'
    )


def activation_otp(to: str, code: str, ttl_minutes: int) -> EmailMessage:
    lines = [
        f"Mã kích hoạt tài khoản {SERVICE} của bạn:",
        f"Mã dùng được một lần và hết hạn sau {ttl_minutes} phút.",
        "Bạn không đăng ký thì cứ bỏ qua thư này, tài khoản sẽ không được kích hoạt.",
    ]
    text = f"{lines[0]}\n\n{code}\n\n{lines[1]}\n{lines[2]}\n\n{SERVICE}\n"
    return EmailMessage(
        to=to,
        subject=f"Mã kích hoạt {code}",
        text=text,
        html=_html(lines, highlight=code),
    )


def password_reset(to: str, link: str, ttl_minutes: int) -> EmailMessage:
    lines = [
        f"Có yêu cầu đặt lại mật khẩu tài khoản {SERVICE} của bạn. "
        "Mở link này để đặt mật khẩu mới:",
        f"Link dùng được một lần và hết hạn sau {ttl_minutes} phút.",
        "Bạn không yêu cầu thì cứ bỏ qua thư này, mật khẩu cũ vẫn dùng được.",
    ]
    text = f"{lines[0]}\n\n{link}\n\n{lines[1]}\n{lines[2]}\n\n{SERVICE}\n"
    return EmailMessage(
        to=to,
        subject="Đặt lại mật khẩu",
        text=text,
        html=_html(lines, link=link),
    )


def staff_invite(to: str, link: str, ttl_hours: int) -> EmailMessage:
    """Thư mời nhân viên mới đặt mật khẩu lần đầu (story 6.4, FR-32)."""
    lines = [
        f"Quản trị viên vừa tạo tài khoản nhân viên {SERVICE} cho bạn. "
        "Mở link này để đặt mật khẩu rồi đăng nhập:",
        f"Link dùng được một lần và hết hạn sau {ttl_hours} giờ. "
        "Hết hạn thì nhờ Quản trị viên gửi lại thư mời.",
    ]
    text = f"{lines[0]}\n\n{link}\n\n{lines[1]}\n\n{SERVICE}\n"
    return EmailMessage(
        to=to,
        subject="Đặt mật khẩu tài khoản nhân viên",
        text=text,
        html=_html(lines, link=link),
    )
