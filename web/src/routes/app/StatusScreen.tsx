// Màn chờ xe toàn màn (Đang mở khóa NT-09, Đang khóa xe NT-14) và trạng thái thất bại của chúng:
// một dấu hiệu lớn ở giữa (vòng chờ, dấu chéo, dấu tích), tiêu đề, một câu và các nút ở đáy. Chờ
// xe là vòng chờ không xác định, không thanh phần trăm (EXPERIENCE.md, Màn chờ lệnh xe); có hình
// xe 3D thì vòng chờ to đặt ngay dưới hình. Quá hạn mà máy chủ chưa chốt (`stuck`) thì vòng dừng
// quay, thay bằng dấu chấm than. Vòng chỉ quay khi người dùng không bật giảm chuyển động.
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { cn } from "@/lib/utils";
import { OfflineBanner } from "./AccountBar";

type StatusScreenProps = {
  documentTitle: string;
  /** Chờ xe (vòng quay), thất bại, xong, hoặc không có gì để chờ (khóa trên nền xám). */
  tone: "waiting" | "failed" | "done" | "idle";
  /** Đang chờ mà đã quá hạn: dừng vòng quay để không giả vờ là sắp xong. */
  stuck?: boolean;
  title: ReactNode;
  note?: ReactNode;
  error?: string | null;
  actions?: ReactNode;
  /** Hình thay cho dấu hiệu tròn khi chờ hoặc xong (xe 3D của màn Đang mở khóa, story 13.7). */
  visual?: ReactNode;
  /** Câu riêng của màn cho dải mất mạng (ví dụ khi chuyến vẫn tính cước). */
  offlineText?: string;
};

/** Vòng chờ không xác định; quá hạn thì đứng yên với dấu chấm than. */
function Waiting({ stuck, size }: { stuck: boolean; size: "lg" | "md" }) {
  const box = size === "lg" ? "size-28" : "size-12";
  if (stuck) {
    return (
      <span aria-hidden className={cn("grid place-items-center rounded-full bg-mist", box)}>
        <Icon name="alert" size={size === "lg" ? 36 : 22} />
      </span>
    );
  }
  return (
    <span aria-hidden className={cn("relative grid place-items-center", box)}>
      <span
        className={cn(
          "absolute inset-0 rounded-full border-mist border-t-ink motion-safe:animate-spin",
          size === "lg" ? "border-[6px]" : "border-[5px]",
        )}
      />
      {size === "lg" ? <Icon name="lock" size={36} /> : null}
    </span>
  );
}

export function StatusScreen({
  documentTitle,
  tone,
  stuck = false,
  title,
  note,
  error,
  actions,
  visual,
  offlineText,
}: StatusScreenProps) {
  return (
    <main className="flex min-h-dvh flex-col bg-card md:justify-center px-gutter-mobile pt-[calc(2rem+var(--offline-gap,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-gutter-desktop">
      <title>{documentTitle}</title>
      <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col items-center justify-center gap-6 text-center md:flex-none">
        {visual && (tone === "waiting" || tone === "done") ? (
          <>
            {visual}
            {tone === "waiting" ? <Waiting stuck={stuck} size="md" /> : null}
          </>
        ) : tone === "waiting" ? (
          <Waiting stuck={stuck} size="lg" />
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
          <h1 className="m-0 text-balance font-semibold text-ink text-title-page">{title}</h1>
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
      <OfflineBanner text={offlineText} />
    </main>
  );
}
