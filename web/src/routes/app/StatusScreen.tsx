// Màn chờ xe toàn màn (Đang mở khóa NT-09, Đang khóa xe NT-14) và trạng thái thất bại của chúng:
// một dấu hiệu lớn ở giữa (vòng chờ, dấu chéo, dấu tích), tiêu đề cỡ display, một câu giải thích và
// các nút ở đáy. Vòng chờ chỉ quay khi người dùng không bật giảm chuyển động.
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { cn } from "@/lib/utils";
import { OfflineBanner } from "./AccountBar";

type StatusScreenProps = {
  documentTitle: string;
  /** Chờ xe (vòng quay), thất bại, xong, hoặc không có gì để chờ (khóa trên nền xám). */
  tone: "waiting" | "failed" | "done" | "idle";
  title: ReactNode;
  note?: ReactNode;
  error?: string | null;
  actions?: ReactNode;
  /** Hình thay cho dấu hiệu tròn khi chờ hoặc xong (xe 3D của màn Đang mở khóa, story 13.7). */
  visual?: ReactNode;
};

export function StatusScreen({
  documentTitle,
  tone,
  title,
  note,
  error,
  actions,
  visual,
}: StatusScreenProps) {
  return (
    <main className="flex min-h-dvh flex-col bg-card md:justify-center px-gutter-mobile pt-[calc(2rem+var(--offline-gap,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-gutter-desktop">
      <title>{documentTitle}</title>
      <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col items-center justify-center gap-6 text-center md:flex-none">
        {visual && (tone === "waiting" || tone === "done") ? (
          visual
        ) : tone === "waiting" ? (
          <span aria-hidden className="relative grid size-28 place-items-center">
            <span className="absolute inset-0 rounded-full border-[6px] border-mist border-t-ink motion-safe:animate-spin" />
            <Icon name="lock" size={36} />
          </span>
        ) : (
          <span
            aria-hidden
            className={cn(
              "grid size-28 place-items-center rounded-full",
              tone === "failed"
                ? "bg-danger-surface text-danger-strong"
                : tone === "done"
                  ? "bg-mint text-ink"
                  : "bg-mist text-ink",
            )}
          >
            <Icon name={tone === "failed" ? "x" : tone === "done" ? "check" : "lock"} size={40} />
          </span>
        )}
        <div role="status" className="flex flex-col gap-3">
          <h1 className="m-0 text-balance font-display-type text-display-xs uppercase leading-[1.04] text-ink">
            {title}
          </h1>
          {note ? <p className="m-0 text-pretty text-body-lg text-ink-secondary">{note}</p> : null}
        </div>
        {error ? (
          <p role="alert" className="m-0 text-pretty text-body-md text-danger-strong">
            {error}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="mx-auto mt-8 flex w-full max-w-[440px] flex-col gap-3">{actions}</div>
      ) : null}
      <OfflineBanner />
    </main>
  );
}
