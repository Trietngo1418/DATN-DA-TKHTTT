// Khối đen đầu trang và dòng số của các màn số liệu quản trị (luật trình bày 14/12/2026, theo
// `reports/Operations.tsx`): một số display lớn, một câu kết luận 20px, một dòng việc cần làm 16px,
// một nút đảo màu; tối đa hai việc sau là dòng 16px có chấm dưới đường kẻ mảnh. Không nhãn mono,
// không chú thích nhỏ.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Icon } from "@/components/Icon";
import { cn } from "@/lib/utils";

export type HeroTone = "alert" | "warn" | "calm";

/** Nút đảo màu trên khối đen. */
export const heroButtonClass =
  "inline-flex h-11 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg bg-card px-5 font-medium text-body-lg text-ink transition-colors hover:bg-mist disabled:cursor-not-allowed disabled:opacity-60";

export type HeroRow = {
  key: string;
  text: ReactNode;
  tone: "alert" | "warn";
  to?: string;
  /** Nút phụ bên phải dòng (ví dụ "Vào bảo trì"). */
  action?: ReactNode;
};

export function HeroBlock({
  figure,
  unit,
  title,
  line,
  tone,
  action,
  rows = [],
  figureClass = "text-display-lg",
}: {
  figure: string;
  unit?: string | null;
  title: ReactNode;
  line?: ReactNode;
  tone: HeroTone;
  action?: ReactNode;
  rows?: HeroRow[];
  figureClass?: string;
}) {
  return (
    <section className="flex flex-col justify-center rounded-2xl bg-ink px-8 py-7 text-card">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-8">
        <p
          className={cn(
            "m-0 whitespace-nowrap font-display-type uppercase leading-none num",
            figureClass,
          )}
        >
          {figure}
          {unit ? <span className="ml-3 text-display-sm">{unit}</span> : null}
        </p>
        <div className="flex min-w-0 flex-col items-start gap-2">
          <h2 className="m-0 flex items-start gap-3 text-pretty font-semibold text-title-dialog">
            {tone === "calm" ? null : (
              <span
                aria-hidden
                className={cn(
                  "mt-2 size-3 shrink-0 rounded-full",
                  tone === "alert" ? "bg-danger" : "bg-warning",
                )}
              />
            )}
            {title}
          </h2>
          {line ? <p className="m-0 text-body-lg text-card/70">{line}</p> : null}
          {action ? <div className="mt-3">{action}</div> : null}
        </div>
      </div>
      {rows.length ? (
        <ul className="m-0 mt-6 flex list-none flex-col gap-1 border-card/15 border-t p-0 pt-4">
          {rows.map((r) => {
            const body = (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "size-2.5 shrink-0 rounded-full",
                    r.tone === "alert" ? "bg-danger" : "bg-warning",
                  )}
                />
                <span className="min-w-0 flex-1">{r.text}</span>
              </>
            );
            return (
              <li key={r.key} className="flex items-center gap-3">
                {r.to ? (
                  <Link
                    to={r.to}
                    className="-mx-3 flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-body-lg text-card/85 no-underline hover:bg-card/10"
                  >
                    {body}
                    <Icon name="chev" size={16} className="shrink-0 text-card/50" />
                  </Link>
                ) : (
                  <span className="flex min-w-0 flex-1 items-center gap-3 py-2 text-body-lg text-card/85">
                    {body}
                  </span>
                )}
                {r.action}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

/** Dòng số: nhãn trái 16px, số phải 32px; dòng có vấn đề nổi, dòng bằng 0 nhạt và không có dòng phụ. */
export function NumberRow({
  label,
  value,
  detail,
  tone,
  dense = false,
}: {
  label: string;
  value: string;
  detail?: string | null;
  tone: "alert" | "ok" | "zero";
  /** Đệm dọc 10px thay vì 12px, cho thẻ có chiều cao cố định. */
  dense?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 border-line border-t first:border-t-0 first:pt-0",
        dense ? "py-2.5" : "py-3",
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className={cn("text-body-lg", tone === "zero" ? "text-ink-tertiary" : "text-ink")}>
          {label}
        </span>
        {detail && tone !== "zero" ? (
          <span title={detail} className="truncate text-body-md text-ink-secondary">
            {detail}
          </span>
        ) : null}
      </div>
      <span
        className={cn(
          "shrink-0 whitespace-nowrap font-display-type text-display-2xs num",
          tone === "alert"
            ? "text-danger-strong"
            : tone === "zero"
              ? "text-ink-tertiary"
              : "text-ink",
        )}
      >
        {value}
      </span>
    </div>
  );
}
