// So cách lái 30 ngày qua với mức thường (FR-52): mỗi lỗi một thanh là số lần thật, vạch đứng là mức
// thường mô hình học được từ các chuyến cùng loại xe, quãng đường, thời gian. Lỗi vượt hẳn thì thanh
// xanh (màu của thứ AI dựa vào), còn lại xám. Dùng ở Lịch sử chuyến của người thuê và hồ sơ bên quản trị.
import type { components } from "@/api/schema";
import { DRIVING_TEXT, RIDING_TEXT as T } from "@/copy/trip";
import { cn } from "@/lib/utils";

export type Riding = components["schemas"]["RidingCompareOut"];

const TICK = "w-0.5 rounded-full bg-ink";

export function RidingCompare({ riding, className }: { riding: Riding; className?: string }) {
  const max = Math.max(1, ...riding.kinds.flatMap((k) => [k.count, k.usual]));
  const at = (n: number) => `${(100 * n) / max}%`;
  return (
    <div className={className}>
      <ul aria-label={T.list} className="m-0 grid list-none gap-3 p-0">
        {riding.kinds.map((k) => (
          <li
            key={k.kind}
            className="grid grid-cols-[104px_minmax(0,1fr)_28px] items-center gap-3 text-body-md text-ink"
          >
            <span className={cn(k.high && "font-semibold")}>{DRIVING_TEXT.kind[k.kind]}</span>
            <span aria-hidden className="relative h-5">
              <span
                className={cn(
                  "absolute inset-y-1 left-0 min-w-0.5 rounded-r-[4px]",
                  k.high ? "bg-chart-1" : "bg-line",
                )}
                style={{ width: at(k.count) }}
              />
              <span
                className={cn(TICK, "absolute inset-y-0 -translate-x-1/2")}
                style={{ left: at(k.usual) }}
              />
            </span>
            <span className="text-right font-semibold num">
              <span aria-hidden>{k.count}</span>
              <span className="sr-only">{T.versus(k.count, usualText(k.usual))}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-3 flex gap-2 text-pretty text-body-md text-ink-secondary">
        <span aria-hidden className={cn(TICK, "mt-1 h-4 shrink-0")} />
        {T.legend}
      </p>
    </div>
  );
}

/** Mức thường đọc bằng số nguyên; dưới nửa lần thì nói "gần 0". */
export function usualText(usual: number): string {
  const n = Math.round(usual);
  return n === 0 ? T.nearZero : n.toLocaleString("vi-VN");
}
