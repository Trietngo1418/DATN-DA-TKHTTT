// Khối đen đầu trang và dòng số của các màn số liệu quản trị (luật trình bày 14/12/2026, theo
// `reports/Operations.tsx`): một số display lớn, một câu kết luận 20px, một dòng việc cần làm 16px,
// một nút đảo màu; tối đa hai việc sau là dòng 16px có chấm dưới đường kẻ mảnh. Không nhãn mono,
// không chú thích nhỏ.
import type { ReactNode } from "react";
import { Link } from "react-router";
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
  className,
}: {
  figure: string;
  unit?: string | null;
  title: ReactNode;
  line?: ReactNode;
  tone: HeroTone;
  action?: ReactNode;
  rows?: HeroRow[];
  figureClass?: string;
  /** Ô lưới của khối (ví dụ `col-span-8`, luật bố cục R1, R3). */
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex min-h-64 min-w-0 flex-col gap-4 rounded-2xl bg-ink p-7 text-card",
        className,
      )}
    >
      {/* Số lớn và câu kết luận chung một dải ngang, nút ngay dưới câu (luật R3). */}
      <div className="flex min-h-0 flex-1 items-center gap-8">
        <p
          className={cn(
            "m-0 shrink-0 whitespace-nowrap font-display-type uppercase leading-none num",
            figureClass,
          )}
        >
          {figure}
          {unit ? <span className="ml-3 text-display-sm">{unit}</span> : null}
        </p>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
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
          {line ? <p className="m-0 text-pretty text-body-lg text-card/75">{line}</p> : null}
          {action ? <div className="mt-2">{action}</div> : null}
        </div>
      </div>
      {/* Tối đa hai việc sau, chung một hàng ở đáy, mỗi việc một dòng (luật R7). */}
      {rows.length ? (
        <ul className="m-0 flex list-none gap-6 border-card/15 border-t p-0 pt-3">
          {rows.slice(0, 2).map((r) => {
            const body = (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    r.tone === "alert" ? "bg-danger" : "bg-warning",
                  )}
                />
                <span className="truncate">{r.text}</span>
              </>
            );
            return (
              <li key={r.key} className="flex min-w-0 flex-1 items-center gap-3">
                {r.to ? (
                  <Link
                    to={r.to}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-body-md text-card/80 no-underline hover:text-card"
                  >
                    {body}
                  </Link>
                ) : (
                  <span className="flex min-w-0 flex-1 items-center gap-2.5 text-body-md text-card/80">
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
