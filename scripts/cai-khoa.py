"""Cài các khóa của dịch vụ ngoài vào `.env` rồi dựng lại stack.

Người làm chỉ đăng ký tài khoản và dán khóa; script mở đúng trang, đưa sẵn nội dung cần điền, thử
khóa với dịch vụ thật trước khi ghi, sao lưu `.env`, dựng lại stack và chạy kiểm nhanh.

    python scripts/cai-khoa.py                  # hỏi lần lượt, Enter để bỏ qua mục nào chưa có
    python scripts/cai-khoa.py ors anthropic    # chỉ hỏi các mục nêu tên
    python scripts/cai-khoa.py --tunnel tat     # tắt tunnel, đưa PUBLIC_BASE_URL về localhost
    python scripts/cai-khoa.py --tunnel bat     # bật lại bằng token và tên miền đã lưu

Chỉ dùng thư viện chuẩn. Khóa nhập vào hiện dấu *, không in ra màn hình hay log.
"""

import argparse
import contextlib
import getpass
import json
import re
import secrets
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

IPN_PATH = "/api/v1/payments/vnpay/ipn"
MUC = ("ngrok", "vnpay", "ors", "anthropic", "hotline")


# --- .env -----------------------------------------------------------------------------------------


def doc_env(text: str) -> dict[str, str]:
    out = {}
    for line in text.splitlines():
        m = re.match(r"^([A-Za-z_][A-Za-z0-9_]*)=(.*)$", line)
        if m:
            out[m[1]] = m[2].strip().strip("'\"")
    return out


def sua_env(text: str, moi: dict[str, str]) -> str:
    """Thay đúng dòng `KEY=`, giữ nguyên chú thích và thứ tự; khóa chưa có thì thêm cuối tệp."""
    for key, value in moi.items():
        if not re.fullmatch(r"[A-Za-z0-9._:/@%+=,\-]*", value):
            raise ValueError(f"{key} có ký tự lạ, kiểm lại chỗ dán (thừa dấu cách hay dấu nháy?)")
        line = f"{key}={value}"
        text, n = re.subn(rf"(?m)^{key}=.*$", lambda _m, s=line: s, text)
        if n == 0:
            text = text.rstrip("\n") + f"\n{line}\n"
    return text


# --- Thử khóa với dịch vụ thật --------------------------------------------------------------------


def goi(url: str, *, data: dict | None = None, headers: dict[str, str] | None = None):
    """(mã HTTP, URL cuối, nội dung). Mất mạng thì ném URLError."""
    body = json.dumps(data).encode() if data is not None else None
    hd = {"User-Agent": "Mozilla/5.0", **(headers or {})}
    try:
        with urllib.request.urlopen(
            urllib.request.Request(url, data=body, headers=hd), timeout=30
        ) as r:
            return r.status, r.url, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, url, e.read().decode("utf-8", "replace")


class _KhongTheo(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def chuyen_toi(url: str) -> tuple[int, str]:
    """(mã HTTP, địa chỉ chuyển hướng), không mở trang đích."""
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.build_opener(_KhongTheo).open(req, timeout=30) as r:
            return r.status, ""
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Location") or ""


def thu_ors(key: str, env: dict[str, str]) -> str | None:
    """Trả lý do hỏng, hoặc None khi khóa dùng được."""
    base = env.get("ROUTING_BASE_URL") or "https://api.heigit.org/openrouteservice"
    code, _, body = goi(
        f"{base.rstrip('/')}/v2/directions/cycling-regular/geojson",
        data={"coordinates": [[106.667, 10.706], [106.670, 10.710]]},
        headers={"Authorization": key, "Content-Type": "application/json"},
    )
    if code == 200:
        return None
    if code in (401, 403):
        return "openrouteservice từ chối khóa này (chép thiếu, hoặc tài khoản chưa xác nhận email)"
    return f"openrouteservice trả mã {code}: {body[:160]}"


def thu_vnpay(tmn: str, secret: str, env: dict[str, str]) -> str | None:
    from app.integrations import vnpay

    cong = env.get("VNPAY_PAY_URL") or "https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html"
    gw = vnpay.Gateway(tmn, secret, cong, False)
    params = vnpay.pay_params(
        gw,
        txn_ref="KT" + secrets.token_hex(6),
        amount=10_000,
        order_info="Kiem tra khoa sandbox",
        return_url="https://example.com/",
        ip_addr="127.0.0.1",
        now=datetime.now(UTC),
    )
    # Chỉ đọc chỗ VNPay chuyển tới: mã đúng thì sang trang chọn cách trả tiền, sai thì sang Error.
    code, toi = chuyen_toi(vnpay.signed_url(gw.pay_url, params, secret))
    loi = re.search(r"Error\.html\?code=(\d+)", toi)
    if loi:
        ly_do = {"70": "sai chuỗi bí mật (HashSecret)", "72": "không có mã website (TmnCode) này"}
        return f"VNPay báo lỗi {loi[1]}: {ly_do.get(loi[1], 'xem tài liệu VNPay')}"
    if "PaymentMethod" in toi:
        return None
    return f"VNPay không mở trang thanh toán (mã {code})"


def thu_anthropic(key: str, env: dict[str, str]) -> str | None:
    code, _, body = goi(
        "https://api.anthropic.com/v1/messages",
        data={
            "model": env.get("AI_MODEL") or "claude-opus-5-6",
            "max_tokens": 16,
            "messages": [{"role": "user", "content": "ping"}],
        },
        headers={
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        },
    )
    if code == 200:
        return None
    if code == 401:
        return "Anthropic không nhận khóa này"
    if "credit balance" in body:
        return (
            "khóa đúng nhưng tổ chức Console chưa có credit. Vào claude.ai > Settings > Billing > "
            "API credits, liên kết đúng tổ chức đã tạo khóa"
        )
    with contextlib.suppress(ValueError, KeyError, TypeError):
        body = json.loads(body)["error"]["message"]
    return f"Anthropic trả mã {code}: {body[:200]}"


# --- Hỏi người dùng -------------------------------------------------------------------------------


def mo(url: str) -> None:
    print(f"  Mở trang: {url}")
    webbrowser.open(url)


def hoi(nhan: str) -> str:
    return input(f"  {nhan}: ").strip().strip("'\"")


def hoi_khoa(nhan: str) -> str:
    kw = {"echo_char": "*"} if sys.version_info >= (3, 14) else {}
    return getpass.getpass(f"  {nhan} (Enter để bỏ qua): ", **kw).strip().strip("'\"")


def lap_toi_khi_dat(hoi_va_thu):
    """Gọi `hoi_va_thu()` -> (giá trị mới | None, lý do hỏng | None) tới khi đạt hay bỏ qua."""
    while True:
        moi, loi = hoi_va_thu()
        if moi is None:
            print("  Bỏ qua.")
            return {}
        if loi is None:
            print("  Đạt.")
            return moi
        print(f"  TRƯỢT: {loi}. Dán lại, hoặc Enter để bỏ qua.")


def mien_sach(raw: str) -> str:
    return re.sub(r"^https?://", "", raw.strip()).strip("/").lower()


def muc_ngrok(env: dict[str, str]) -> dict[str, str]:
    print("\n[ngrok] Địa chỉ HTTPS để điện thoại quét QR và VNPay gọi về")
    print("  Đăng ký bằng nút Google hay GitHub, trang sẽ đưa tới authtoken.")
    mo("https://dashboard.ngrok.com/get-started/your-authtoken")

    def mot_luot():
        token = hoi_khoa("Authtoken")
        if not token:
            return None, None
        mo("https://dashboard.ngrok.com/domains")
        mien = mien_sach(hoi("Tên miền ở mục Domains"))
        if not re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", mien):
            return {}, f"tên miền {mien!r} không đúng dạng ten-gi-do.ngrok-free.app"
        return {
            "TUNNEL_TOKEN": token,
            "TUNNEL_DOMAIN": mien,
            "COMPOSE_PROFILES": "tunnel",
            "PUBLIC_BASE_URL": f"https://{mien}",
        }, None

    return lap_toi_khi_dat(mot_luot)


def muc_vnpay(env: dict[str, str]) -> dict[str, str]:
    print("\n[VNPay sandbox] Cổng nạp tiền thử nghiệm")
    mien = env.get("TUNNEL_DOMAIN")
    if not mien:
        print("  Form VNPay cần địa chỉ công khai: làm mục ngrok trước rồi chạy lại mục này.")
        return {}
    print("  Điền form bằng ba dòng sau, cộng email của mình:")
    print("    Tên website : UEH E-Scooter")
    print(f"    Địa chỉ     : https://{mien}")
    print(f"    IPN URL     : https://{mien}{IPN_PATH}")
    mo("https://pay.vnpaytest.vn/dev-registration")
    print("  VNPay gửi email có hai giá trị vnp_TmnCode và vnp_HashSecret.")

    def mot_luot():
        tmn = hoi("vnp_TmnCode (Enter để bỏ qua)")
        if not tmn:
            return None, None
        secret = hoi_khoa("vnp_HashSecret")
        if not secret:
            return None, None
        return {"VNPAY_TMN_CODE": tmn, "VNPAY_HASH_SECRET": secret}, thu_vnpay(tmn, secret, env)

    return lap_toi_khi_dat(mot_luot)


def muc_ors(env: dict[str, str]) -> dict[str, str]:
    print("\n[openrouteservice] Tuyến đường gợi ý trên bản đồ")
    print("  Đăng ký (nút GitHub là nhanh nhất), xác nhận email, rồi chép khóa API.")
    mo("https://account.heigit.org/signup")

    def mot_luot():
        key = hoi_khoa("Khóa API")
        return ({"ORS_API_KEY": key}, thu_ors(key, env)) if key else (None, None)

    return lap_toi_khi_dat(mot_luot)


def muc_anthropic(env: dict[str, str]) -> dict[str, str]:
    print("\n[Anthropic] Đọc ảnh hư hỏng, trợ lý hỏi đáp và tóm tắt")
    print("  1. claude.ai > Settings > Billing > API credits: liên kết một tổ chức Console")
    print("     để nhận credit API hằng tháng của gói Max hay Ultra.")
    print("  2. Trong đúng tổ chức đó, tạo khóa API.")
    mo("https://claude.ai/settings/billing")
    mo("https://platform.claude.com/settings/keys")

    def mot_luot():
        key = hoi_khoa("Khóa API")
        return ({"ANTHROPIC_API_KEY": key}, thu_anthropic(key, env)) if key else (None, None)

    return lap_toi_khi_dat(mot_luot)


def muc_hotline(env: dict[str, str]) -> dict[str, str]:
    print("\n[Hotline] Số hiện ở màn Trợ giúp, đang là số mẫu 028 0000 0000 nếu chưa đặt")

    def mot_luot():
        so = re.sub(r"\D", "", hoi("Số điện thoại (Enter để bỏ qua)"))
        if not so:
            return None, None
        loi = None if 8 <= len(so) <= 11 else "số phải có 8 tới 11 chữ số"
        return {"VITE_HELP_HOTLINE": so}, loi

    return lap_toi_khi_dat(mot_luot)


def tunnel(env: dict[str, str], che_do: str) -> dict[str, str]:
    if che_do == "tat":
        cong = env.get("WEB_PORT") or "8080"
        return {"COMPOSE_PROFILES": "", "PUBLIC_BASE_URL": f"http://localhost:{cong}"}
    if not (env.get("TUNNEL_TOKEN") and env.get("TUNNEL_DOMAIN")):
        sys.exit("Chưa có TUNNEL_TOKEN và TUNNEL_DOMAIN: chạy `python scripts/cai-khoa.py ngrok`.")
    return {"COMPOSE_PROFILES": "tunnel", "PUBLIC_BASE_URL": f"https://{env['TUNNEL_DOMAIN']}"}


# --- Dựng lại stack -------------------------------------------------------------------------------


def dung_lai(env: dict[str, str]) -> int:
    print("\nDựng lại stack, mất vài phút...")
    co_tunnel = env.get("COMPOSE_PROFILES") == "tunnel"
    if not co_tunnel:
        subprocess.run(["docker", "compose", "--profile", "tunnel", "stop", "tunnel"], cwd=ROOT)
    if subprocess.run(["docker", "compose", "up", "-d", "--build", "--wait"], cwd=ROOT).returncode:
        print("TRƯỢT: stack không lên. Xem `docker compose ps`, rồi `docker compose logs`.")
        return 1
    cong = env.get("WEB_PORT") or "8080"
    sai = 0
    for goc in [f"http://localhost:{cong}"] + ([env["PUBLIC_BASE_URL"]] if co_tunnel else []):
        code, ly_do = 0, ""
        for _ in range(10):
            try:
                code, _, _ = goi(f"{goc}/api/v1/health", headers={"User-Agent": "cai-khoa"})
            except (urllib.error.URLError, OSError) as e:
                ly_do = str(e)
            if code == 200:
                break
            time.sleep(3)
        print(f"{'đạt  ' if code == 200 else 'TRƯỢT'} {goc}/api/v1/health -> {code or ly_do}")
        sai |= code != 200
    if sai and co_tunnel:
        print("Tunnel hỏng thì xem `docker compose logs tunnel` và mục lỗi ở docs/tunnel.md.")
    return int(sai)


def main() -> int:
    ap = argparse.ArgumentParser(description="Cài khóa dịch vụ ngoài vào .env rồi dựng lại stack")
    ap.add_argument("muc", nargs="*", help=f"mục cần cài, mặc định tất cả: {', '.join(MUC)}")
    ap.add_argument("--tunnel", choices=("bat", "tat"), help="chỉ bật hay tắt tunnel")
    ap.add_argument("--env", type=Path, default=ROOT / ".env", help=argparse.SUPPRESS)
    ap.add_argument("--khong-dung-lai", action="store_true", help="chỉ ghi .env")
    a = ap.parse_args()
    if la := [m for m in a.muc if m not in MUC]:
        ap.error(f"không có mục {', '.join(la)}; chọn trong: {', '.join(MUC)}")
    if not a.env.exists():
        sys.exit(f"Chưa có {a.env}: chép .env.example thành .env trước (docs/demo/khoi-tao.md).")

    goc = a.env.read_text(encoding="utf-8")
    env, moi = doc_env(goc), {}
    if a.tunnel:
        moi = tunnel(env, a.tunnel)
    else:
        for ten in [m for m in MUC if m in (a.muc or MUC)]:
            try:
                moi |= globals()[f"muc_{ten}"](env | moi)
            except (urllib.error.URLError, OSError) as e:
                print(f"  Không thử được khóa vì lỗi mạng ({e}). Bỏ qua mục này.")
            except (KeyboardInterrupt, EOFError):
                print("\nDừng hỏi, giữ các mục đã đạt.")
                break
    if not moi:
        print("\nKhông có gì thay đổi.")
        return 0

    text = sua_env(goc, moi)
    ban_luu = a.env.with_name(f"{a.env.name}.truoc-{datetime.now():%Y%m%d-%H%M%S}")
    shutil.copy2(a.env, ban_luu)
    a.env.write_text(text, encoding="utf-8", newline="\n")
    print(f"\nĐã ghi {', '.join(moi)} vào {a.env.name} (bản cũ: {ban_luu.name}).")
    return 0 if a.khong_dung_lai else dung_lai(env | moi)


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())
