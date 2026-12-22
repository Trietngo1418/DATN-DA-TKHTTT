// Biểu đồ của Báo cáo thống kê bản 21/12/2026 (hướng D1 "tiêu đề là kết luận"): mỗi hình tự nói kết
// luận, không chú giải rời, không câu giải thích hình. Đỏ chỉ cho thiếu hoặc hụt; xanh chart-1 cho phần
// của dự báo, mô hình; xám cho phần còn lại. Chữ dùng màu chữ, không dùng màu chuỗi (skill dataviz).
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ticks, useWidth } from "./charts";

/** Thanh phần trăm có vạch ngưỡng (độ khớp của mô hình phân nhóm). */
export function ThresholdBars({
  rows,
  threshold,
}: {
  rows: readonly { label: string; value: number; text: string; ok: boolean }[];
  threshold: number;
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {rows.map((r) => (
        <li key={r.label} className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3 text-body-md">
            <span className="text-ink">{r.label}</span>
            <span className={cn("font-semibold num", r.ok ? "text-ink" : "text-danger-strong")}>
              {r.text}
            </span>
          </span>
          <span className="relative block h-2.5 rounded-xs bg-mist">
            <span
              className={cn("block h-full rounded-xs", r.ok ? "bg-chart-1" : "bg-danger")}
              style={{ width: `${Math.max(1, r.value * 100)}%` }}
            />
            <span
              aria-hidden
              className="absolute -top-1 -bottom-1 w-0.5 bg-ink"
              style={{ left: `${threshold * 100}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Lưới thiếu xe theo bãi và khung giờ: chỉ tô ô thiếu                  */
/* ------------------------------------------------------------------ */

export const shade = (gap: number) =>
  gap >= 0
    ? "bg-mist"
    : gap <= -6
      ? "bg-danger font-semibold text-card"
      : gap <= -3
        ? "bg-danger/55 font-semibold text-ink"
        : "bg-danger-surface text-danger-strong";

/* ------------------------------------------------------------------ */
/* Chuyến theo giờ: cột mỗi giờ, giờ cao điểm đậm, vạch mảnh để so       */
/* ------------------------------------------------------------------ */

export function HourBars({
  values,
  other,
  peaks,
  label,
  hourText,
  valueText,
  tip,
}: {
  values: readonly number[];
  /** Số để so (tuần trước, dự báo): một vạch ngang trên mỗi cột; null là không có. */
  other: readonly (number | null)[];
  peaks: readonly number[];
  label: string;
  hourText: (h: number) => string;
  valueText: (v: number) => string;
  tip: (h: number) => string;
}) {
  const [box, W] = useWidth();
  // Bỏ các giờ đêm không có chuyến nào ở hai đầu.
  const used = values.map((v, h) => v > 0 || (other[h] ?? 0) > 0);
  const from = Math.max(0, used.indexOf(true));
  const to = Math.max(from, used.lastIndexOf(true));
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const H = 240;
  const pad = { t: 26, b: 28 };
  const step = W / hours.length;
  const bw = Math.min(52, step * 0.7);
  const max = Math.max(1, ...hours.map((h) => Math.max(values[h], other[h] ?? 0)));
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  return (
    <div ref={box} className="w-full min-w-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={label}
        className="block select-none"
      >
        {hours.map((h, i) => {
          const cx = (i + 0.5) * step;
          const peak = peaks.includes(h);
          const o = other[h];
          return (
            <g key={h}>
              <title>{tip(h)}</title>
              <rect x={i * step} y={0} width={step} height={H} className="fill-transparent" />
              <rect
                x={cx - bw / 2}
                y={y(values[h])}
                width={bw}
                height={Math.max(0, y(0) - y(values[h]))}
                rx={3}
                className={peak ? "fill-vehicle-teal" : "fill-line"}
              />
              {o != null && o > 0 ? (
                <line
                  x1={cx - bw / 2 - 4}
                  x2={cx + bw / 2 + 4}
                  y1={y(o)}
                  y2={y(o)}
                  className="stroke-ink"
                  strokeWidth={2}
                />
              ) : null}
              {peak ? (
                <text
                  x={cx}
                  y={y(Math.max(values[h], o ?? 0)) - 8}
                  textAnchor="middle"
                  className="fill-ink font-semibold text-body-lg num"
                >
                  {valueText(values[h])}
                </text>
              ) : null}
              <text
                x={cx}
                y={H - 6}
                textAnchor="middle"
                className={cn(
                  "text-body-md num",
                  peak ? "fill-ink font-semibold" : "fill-ink-secondary",
                )}
              >
                {hourText(h)}
              </text>
            </g>
          );
        })}
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-line" />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Thanh lệch chiều theo loại xe: âm đỏ, dương xám đậm                  */
/* ------------------------------------------------------------------ */

export type DeltaRow = {
  key: string;
  label: ReactNode;
  value: number;
  text: string;
  total?: boolean;
};

export function DeltaBars({
  rows,
  label,
  scale,
  compact = false,
}: {
  rows: readonly DeltaRow[];
  label: string;
  /** Giá trị ứng với nửa bề rộng; mặc định là trị tuyệt đối lớn nhất của `rows`. */
  scale?: number;
  /** Một thanh trong ô bảng: không cột tên, thanh thấp hơn. */
  compact?: boolean;
}) {
  const max = scale ?? Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div role="img" aria-label={label} className="flex flex-col">
      {rows.map((r) => {
        // Chừa chỗ cho nhãn số: thanh dài nhất chiếm 55% nửa trục.
        const bw = `${Math.min(55, (Math.abs(r.value) / max) * 55)}%`;
        const neg = r.value < 0;
        const bar = cn(
          compact ? "h-4" : "h-7",
          "rounded-xs",
          neg ? "bg-danger" : "bg-ink-tertiary",
        );
        const num = cn(
          "whitespace-nowrap text-body-md num",
          neg
            ? "font-semibold text-danger-strong"
            : r.value
              ? "text-ink-secondary"
              : "text-ink-tertiary",
        );
        return (
          <div
            key={r.key}
            className={cn(
              "grid items-center",
              compact
                ? "grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
                : "grid-cols-[136px_minmax(0,1fr)_minmax(0,1fr)] py-2",
              r.total && "mt-1 border-line border-t pt-3",
            )}
          >
            {compact ? null : (
              <span className={cn("text-body-lg text-ink", r.total && "font-semibold")}>
                {r.label}
              </span>
            )}
            <span className={cn("relative border-ink border-r-[1.5px]", compact ? "h-6" : "h-9")}>
              {neg ? (
                <>
                  <span
                    className={cn(bar, "absolute top-1/2 right-0 -translate-y-1/2")}
                    style={{ width: bw }}
                  />
                  <span
                    className={cn(num, "absolute top-1/2 -translate-y-1/2 pr-2")}
                    style={{ right: bw }}
                  >
                    {r.text}
                  </span>
                </>
              ) : null}
            </span>
            <span className={cn("relative", compact ? "h-6" : "h-9")}>
              {neg ? null : (
                <>
                  {r.value ? (
                    <span
                      className={cn(bar, "absolute top-1/2 left-0 -translate-y-1/2")}
                      style={{ width: bw }}
                    />
                  ) : null}
                  <span
                    className={cn(num, "absolute top-1/2 -translate-y-1/2 pl-2")}
                    style={{ left: r.value ? bw : 0 }}
                  >
                    {r.text}
                  </span>
                </>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Doanh thu mỗi ngày 30 ngày: nền cuối tuần, kỳ đang xem đậm, hai vạch */
/* trung bình ngày thường và cuối tuần                                   */
/* ------------------------------------------------------------------ */

const isWeekend = (d: string) => {
  const w = new Date(`${d}T00:00:00Z`).getUTCDay();
  return w === 0 || w === 6;
};

export function DailyBars({
  days,
  from,
  text,
  label,
  tip,
  tickText,
  dayText,
}: {
  days: readonly { day: string; total: number }[];
  /** Ngày đầu của kỳ đang xem: từ ngày này cột đậm. */
  from: string;
  text: { weekday: string; weekend: string; avg: (v: number) => string };
  label: string;
  tip: (d: { day: string; total: number }) => string;
  tickText: (v: number) => string;
  dayText: (d: string) => string;
}) {
  const [box, W] = useWidth();
  const H = 260;
  const pad = { l: 84, r: 128, t: 12, b: 28 };
  const n = Math.max(1, days.length);
  const step = (W - pad.l - pad.r) / n;
  const bw = Math.max(3, step - 4);
  const max = Math.max(1, ...days.map((d) => d.total));
  const ys = ticks(max, 3);
  const topV = ys[ys.length - 1];
  const y = (v: number) => pad.t + (1 - v / topV) * (H - pad.t - pad.b);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const wd = avg(days.filter((d) => !isWeekend(d.day)).map((d) => d.total));
  const we = avg(days.filter((d) => isWeekend(d.day)).map((d) => d.total));
  const x = (i: number) => pad.l + i * step;
  const lines = [
    { key: "wd", v: wd, name: text.weekday },
    { key: "we", v: we, name: text.weekend },
  ].filter((l): l is { key: string; v: number; name: string } => l.v !== null && l.v > 0);
  // Hai nhãn vạch đứng sát nhau thì đẩy nhãn dưới xuống cho khỏi đè.
  const labelY = lines.map((l) => y(l.v));
  if (labelY.length === 2 && Math.abs(labelY[0] - labelY[1]) < 40)
    labelY[1] = labelY[0] + (labelY[1] >= labelY[0] ? 40 : -40);
  return (
    <div ref={box} className="w-full min-w-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={label}
        className="block select-none"
      >
        {days.map((d, i) =>
          isWeekend(d.day) ? (
            <rect
              key={`w${d.day}`}
              x={x(i)}
              y={pad.t}
              width={step}
              height={H - pad.t - pad.b}
              className="fill-mist"
            />
          ) : null,
        )}
        {ys.map((v) => (
          <g key={`t${v}`}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="stroke-chart-grid" />
            <text
              x={pad.l - 8}
              y={y(v) + 4}
              textAnchor="end"
              className="fill-ink-tertiary text-body-sm num"
            >
              {tickText(v)}
            </text>
          </g>
        ))}
        {days.map((d, i) => (
          <rect
            key={d.day}
            x={x(i) + (step - bw) / 2}
            y={y(d.total)}
            width={bw}
            height={Math.max(0, y(0) - y(d.total))}
            rx={2}
            className={d.day >= from ? "fill-vehicle-teal" : "fill-line"}
          >
            <title>{tip(d)}</title>
          </rect>
        ))}
        {lines.map((l, k) => (
          <g key={l.key}>
            <line
              x1={pad.l}
              x2={W - pad.r + 8}
              y1={y(l.v)}
              y2={y(l.v)}
              className="stroke-ink"
              strokeDasharray="4 4"
              strokeWidth={1.25}
            />
            <text x={W - pad.r + 14} y={labelY[k] - 4} className="fill-ink-secondary text-body-md">
              {l.name}
            </text>
            <text
              x={W - pad.r + 14}
              y={labelY[k] + 14}
              className="fill-ink font-semibold text-body-md num"
            >
              {text.avg(l.v)}
            </text>
          </g>
        ))}
        {days.map((d, i) =>
          i % 7 === (n - 1) % 7 ? (
            <text
              key={`x${d.day}`}
              x={x(i) + step / 2}
              y={H - 8}
              textAnchor="middle"
              className="fill-ink-tertiary text-body-sm num"
            >
              {dayText(d.day)}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}
