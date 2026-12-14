// Nhãn QR của Xe (story 5.8, FR-28): ảnh SVG do backend vẽ từ `PUBLIC_BASE_URL/app/x/<qr_token>`,
// tải về hoặc in. In bằng một khung ẩn chỉ chứa nhãn (mã QR, mã xe in to), không in cả màn.
import { Button } from "@/components/Button";
import { VEHICLES_TEXT as T } from "@/copy/admin";
import { cn } from "@/lib/utils";
import { qrSrc } from "./vehicleData";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** In nhãn: khung ẩn dựng trang A6 gồm mã QR và mã xe, in xong thì gỡ khung. */
export function printLabel(id: string, code: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return;
  }
  const src = new URL(qrSrc(id), window.location.origin).href;
  doc.open();
  doc.write(
    `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(code)}</title>` +
      "<style>@page{size:A6;margin:10mm}body{margin:0;font-family:system-ui,sans-serif;" +
      "display:flex;flex-direction:column;align-items:center;gap:6mm}" +
      "img{width:70mm;height:70mm}b{font-size:28pt;letter-spacing:.04em}</style></head>" +
      `<body><img alt="" src="${escapeHtml(src)}"><b>${escapeHtml(code)}</b></body></html>`,
  );
  doc.close();
  const img = doc.querySelector("img");
  const go = () => {
    win.focus();
    win.print();
    window.setTimeout(() => frame.remove(), 1000);
  };
  if (img && !img.complete) img.addEventListener("load", go, { once: true });
  else go();
}

export function QrLabel({
  id,
  code,
  url,
  className,
}: {
  id: string;
  code: string;
  url: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start gap-4", className)}>
      <img
        src={qrSrc(id)}
        alt={T.qrAlt(code)}
        width={128}
        height={128}
        className="size-32 shrink-0 rounded-sm border border-line bg-card"
      />
      <div className="flex min-w-0 flex-col gap-2">
        <p className="break-all font-mono text-label-mono-sm text-ink-tertiary">{url}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="md" asChild>
            <a href={qrSrc(id, true)} download={`qr-${code}.svg`} className="no-underline">
              {T.qrDownload}
            </a>
          </Button>
          <Button variant="ghost" size="md" onClick={() => printLabel(id, code)}>
            {T.qrPrint}
          </Button>
        </div>
      </div>
    </div>
  );
}
