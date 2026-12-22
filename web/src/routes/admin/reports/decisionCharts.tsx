// Biểu đồ của Báo cáo thống kê bản 21/12/2026 (hướng D1 "tiêu đề là kết luận"): mỗi hình tự nói kết
// luận, không chú giải rời, không câu giải thích hình. Đỏ chỉ cho thiếu hoặc hụt; xanh chart-1 cho phần
// của dự báo, mô hình; xám cho phần còn lại. Chữ dùng màu chữ, không dùng màu chuỗi (skill dataviz).
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useChartTip } from "./ChartTip";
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
  /** Ruột thẻ rê chuột; `max` là số lớn nhất của biểu đồ. */
  tip: (h: number, max: number) => ReactNode;
}) {
  const [box, W] = useWidth();
  const hover = useChartTip();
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
              <rect
                x={i * step}
                y={0}
                width={step}
                height={H - pad.b}
                rx={6}
                className={hover.active === `h${h}` ? "fill-mist" : "fill-transparent"}
              />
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
              {/* Vùng rê chuột nằm trên cùng, cả cột đều trúng. */}
              <rect
                x={i * step}
                y={0}
                width={step}
                height={H}
                className="fill-transparent"
                {...hover.on(
                  `h${h}`,
                  () => tip(h, max),
                  y(Math.max(values[h], o ?? 0)) - (peak ? pad.t : 0),
                )}
              />
            </g>
          );
        })}
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-line" />
      </svg>
      {hover.node}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lưới bãi theo giờ: đậm dần theo phần chỗ đỗ đã dùng, vàng là hết chỗ   */
/* ------------------------------------------------------------------ */

/** Trung bình giờ đó đỗ từ ngần này sức chứa là coi như hết chỗ. */
export const LOT_FULL = 0.95;
const LOT_STEPS = [
  "bg-mist",
  "bg-vehicle-teal/15",
  "bg-vehicle-teal/35",
  "bg-vehicle-teal/55",
  "bg-vehicle-teal/75",
] as const;

export function lotShade(ratio: number): string {
  if (ratio >= LOT_FULL) return "bg-warning";
  return LOT_STEPS[Math.max(0, Math.min(LOT_STEPS.length - 1, Math.floor(ratio * 5)))];
}

/** Thang màu của lưới: vắng tới đầy, rồi ô "hết chỗ". */
export function LotScale({ low, high, full }: { low: string; high: string; full: string }) {
  return (
    <span className="flex items-center gap-2 text-body-md text-ink-secondary">
      {low}
      <span aria-hidden className="flex gap-0.5">
        {LOT_STEPS.map((c) => (
          <span key={c} className={cn("h-3 w-5 rounded-xs", c)} />
        ))}
      </span>
      {high}
      <span aria-hidden className="ml-3 h-3 w-5 rounded-xs bg-warning" />
      {full}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Thanh có mốc tốt: nền tô đoạn "mức tốt", thanh là số thật             */
/* ------------------------------------------------------------------ */

export function TargetBar({
  value,
  max,
  good,
  text,
}: {
  value: number;
  max: number;
  /** Đoạn mức tốt trên trục, cùng đơn vị với `value`. */
  good: readonly [number, number];
  text: string;
}) {
  const at = (v: number) => `${Math.max(0, Math.min(1, v / max)) * 100}%`;
  const short = value < good[0];
  return (
    <span className="flex items-center gap-3">
      <span className="relative hidden h-6 min-w-14 flex-1 md:block">
        <span
          aria-hidden
          className="absolute inset-y-0 rounded-xs bg-mint"
          style={{ left: at(good[0]), right: `calc(100% - ${at(good[1])})` }}
        />
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-line" />
        <span
          className={cn(
            "absolute top-1/2 left-0 h-3 -translate-y-1/2 rounded-xs",
            short ? "bg-ink-tertiary" : "bg-vehicle-teal",
          )}
          style={{ width: at(value) }}
        />
      </span>
      <span className="w-12 text-right font-semibold text-body-lg num">{text}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Doanh thu mỗi ngày 30 ngày: nền cuối tuần, kỳ đang xem đậm, hai vạch */
/* trung bình ngày thường và cuối tuần                                   */
/* ------------------------------------------------------------------ */

export const isWeekend = (d: string) => {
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
  /** Ruột thẻ rê chuột: ngày, số lớn nhất của trục, trung bình của loại ngày đó. */
  tip: (d: { day: string; total: number }, max: number, avg: number | null) => ReactNode;
  tickText: (v: number) => string;
  dayText: (d: string) => string;
}) {
  const [box, W] = useWidth();
  const hover = useChartTip();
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
            className={cn(
              d.day >= from ? "fill-vehicle-teal" : "fill-line",
              hover.active && hover.active !== d.day && "opacity-45",
            )}
          />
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
        {days.map((d, i) => (
          <rect
            key={`h${d.day}`}
            x={x(i)}
            y={pad.t}
            width={step}
            height={H - pad.t - pad.b}
            className="fill-transparent"
            {...hover.on(d.day, () => tip(d, topV, isWeekend(d.day) ? we : wd), y(d.total) - pad.t)}
          />
        ))}
      </svg>
      {hover.node}
    </div>
  );
}
