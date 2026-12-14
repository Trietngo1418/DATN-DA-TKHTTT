// Link QR dán trên xe: `PUBLIC_BASE_URL/app/x/<qr_token>` (story 4.5). Route `/app/*` nhận phần sau `/app/`.

/** Mã QR trong phần đường dẫn sau `/app/` (ví dụ "x/AbC123"); đường dẫn khác thì null. */
export function qrTokenOf(splat: string | undefined): string | null {
  const m = /^x\/([^/?#]+)\/?$/.exec(splat ?? "");
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

/** Đường dẫn trong app của một mã QR (giữ để quay lại sau khi đăng nhập). */
export function qrPath(token: string): string {
  return `/app/x/${encodeURIComponent(token)}`;
}
