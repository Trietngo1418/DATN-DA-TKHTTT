// Biểu đồ của Báo cáo thống kê bản 21/12/2026 (hướng D1 "tiêu đề là kết luận"): mỗi hình tự nói kết
// luận, không chú giải rời, không câu giải thích hình. Đỏ chỉ cho thiếu hoặc hụt; xanh chart-1 cho phần
// của dự báo, mô hình; xám cho phần còn lại. Chữ dùng màu chữ, không dùng màu chuỗi (skill dataviz).
import type { ReactNode } from "react";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ticks, useWidth } from "./charts";

/* ------------------------------------------------------------------ */
/* Thanh thiếu, dư theo bãi, mũi tên chở xe                            */
/* ------------------------------------------------------------------ */

export type GapRow = {
  key: string;
  name: string;
  /** Âm là thiếu. */
  gap: number;
  /** Khoảng của `gap` theo khoảng dự báo của mô hình. */
  low: number;
  high: number;
  strong?: boolean;
};
export type GapMove = { fromKey: string; toKey: string; n: number; label: string };

const ROW_H = 56;
const BAR_H = 28;
const NAME_W = 140;
const LANE_W = 64;

export function GapArrows({
  rows,
  moves,
  text,
  label,
}: {
  rows: readonly GapRow[];
  moves: readonly GapMove[];
  text: {
    short: string;
    spare: string;
    shortN: (n: number) => string;
    spareN: (n: number) => string;
    even: string;
    range: (a: number, b: number) => string;
  };
  label: string;
}) {
  const [box, W0] = useWidth();
  const W = Math.min(W0, 920);
  const maxShort = Math.max(1, ...rows.map((r) => Math.max(0, -r.low, -r.gap)));
  const maxSpare = Math.max(1, ...rows.map((r) => Math.max(0, r.gap)));
  const lanes = moves.length * LANE_W + (moves.length ? 24 : 0);
  // Chỗ cho nhãn "dư 7" sau thanh dư.
  const spareLabel = 64;
  const unit = Math.max(
    6,
    Math.min(30, (W - NAME_W - lanes - spareLabel - 16) / (maxShort + maxSpare)),
  );
  const axis = NAME_W + maxShort * unit + 8;
  const px = (v: number) => axis + v * unit;
  const top = 30;
  const H = top + rows.length * ROW_H + 4;
  const y = (i: number) => top + i * ROW_H + ROW_H / 2;
  const rowOf = new Map(rows.map((r, i) => [r.key, i]));
  const laneX0 = px(maxSpare) + spareLabel + 8;
  // Vòng trong cho bãi cho ở gần, để hai mũi tên không cắt nhau.
  const ordered = [...moves].sort(
    (a, b) => (rowOf.get(a.fromKey) ?? 0) - (rowOf.get(b.fromKey) ?? 0),
  );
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
        <text
          x={axis - 10}
          y={16}
          textAnchor="end"
          className="fill-danger-strong font-semibold text-body-md"
        >
          {text.short}
        </text>
        <text x={axis + 10} y={16} className="fill-ink-tertiary text-body-md">
          {text.spare}
        </text>
        {rows.map((r, i) => {
          const cy = y(i);
          const name = (
            <text
              x={0}
              y={cy + 5}
              className={cn("fill-ink text-body-lg", r.strong && "font-semibold")}
            >
              {r.name}
            </text>
          );
          if (r.gap < 0) {
            const lo = Math.max(0, -r.high);
            const hi = Math.max(-r.low, -r.gap);
            const w = -r.gap * unit;
            const inside = w > 84;
            return (
              <g key={r.key}>
                {name}
                <title>{text.range(lo, hi)}</title>
                {hi > lo ? (
                  <rect
                    x={px(-hi)}
                    y={cy - BAR_H / 2 - 5}
                    width={(hi - lo) * unit}
                    height={BAR_H + 10}
                    rx={4}
                    className="fill-danger opacity-15"
                  />
                ) : null}
                <rect
                  x={px(r.gap)}
                  y={cy - BAR_H / 2}
                  width={w}
                  height={BAR_H}
                  rx={4}
                  className="fill-danger"
                />
                <text
                  x={inside ? px(r.gap) + 12 : px(-hi) - 10}
                  y={cy + 5}
                  textAnchor={inside ? "start" : "end"}
                  className={cn(
                    "font-semibold text-body-lg num",
                    inside ? "fill-card" : "fill-danger-strong",
                  )}
                >
                  {text.shortN(-r.gap)}
                </text>
              </g>
            );
          }
          if (r.gap > 0)
            return (
              <g key={r.key}>
                {name}
                <rect
                  x={axis}
                  y={cy - BAR_H / 2}
                  width={r.gap * unit}
                  height={BAR_H}
                  rx={4}
                  className="fill-line"
                />
                <text
                  x={px(r.gap) + 8}
                  y={cy + 5}
                  className="fill-ink-secondary font-semibold text-body-lg num"
                >
                  {text.spareN(r.gap)}
                </text>
              </g>
            );
          return (
            <g key={r.key}>
              {name}
              <text x={axis + 10} y={cy + 5} className="fill-ink-tertiary text-body-md">
                {text.even}
              </text>
            </g>
          );
        })}
        <line
          x1={axis}
          x2={axis}
          y1={top - 4}
          y2={H - 4}
          className="stroke-ink"
          strokeWidth={1.5}
        />
        {ordered.map((m, j) => {
          const from = rowOf.get(m.fromKey);
          const to = rowOf.get(m.toKey);
          if (from === undefined || to === undefined) return null;
          const fromGap = rows[from].gap;
          const y0 = y(from);
          // Làn trong (bãi cho gần) cắm thấp hơn để hai mũi tên không cắt nhau.
          const y1 = y(to) + (ordered.length > 1 ? ((ordered.length - 1) / 2 - j) * 10 : 0);
          const xr = laneX0 + j * LANE_W;
          const xs = px(fromGap) + spareLabel;
          const tip = axis + 3;
          const r = 8;
          const up = y1 < y0;
          const d = `M${xs} ${y0} H${xr - r} Q${xr} ${y0} ${xr} ${y0 + (up ? -r : r)} V${y1 + (up ? r : -r)} Q${xr} ${y1} ${xr - r} ${y1} H${tip + 10}`;
          const my = (y0 + y1) / 2;
          return (
            <g key={`${m.fromKey}-${m.toKey}`}>
              <path d={d} fill="none" className="stroke-ink" strokeWidth={1.5} />
              <path d={`M${tip} ${y1} l10 -5.5 v11z`} className="fill-ink" />
              <rect x={xr + 6} y={my - 14} width={LANE_W - 10} height={24} className="fill-card" />
              <text x={xr + 10} y={my + 4} className="fill-ink font-semibold text-body-lg num">
                {m.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hai thanh lệch: mô hình so với cách cũ                               */
/* ------------------------------------------------------------------ */

export function ErrorBars({
  rows,
}: {
  rows: readonly { label: string; value: number; text: string; model?: boolean }[];
}) {
  const max = Math.max(0.2, ...rows.map((r) => r.value));
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <span className={cn("text-body-md", r.model ? "text-ink" : "text-ink-secondary")}>
            {r.label}
          </span>
          <span className="flex items-center gap-2">
            <span
              className={cn("h-3.5 rounded-xs", r.model ? "bg-chart-1" : "bg-line")}
              style={{ width: `${(r.value / max) * 70}%` }}
            />
            <span
              className={cn(
                "whitespace-nowrap text-body-md num",
                r.model ? "font-semibold text-ink" : "text-ink-secondary",
              )}
            >
              {r.text}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Mười chấm: chấm đặc là phần trúng. */
export function TenDots({ hit, label }: { hit: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="flex gap-1.5">
      {Array.from({ length: 10 }, (_, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: mười chấm cố định
          key={i}
          className={cn(
            "size-4 rounded-full border-2 border-chart-1",
            i < hit ? "bg-chart-1" : "bg-transparent",
          )}
        />
      ))}
    </span>
  );
}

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

export type GridRow = { key: string; name: string; cells: (number | null)[]; total?: boolean };

const shade = (gap: number) =>
  gap >= 0
    ? "bg-mist"
    : gap <= -6
      ? "bg-danger font-semibold text-card"
      : gap <= -3
        ? "bg-danger/55 font-semibold text-ink"
        : "bg-danger-surface text-danger-strong";

export function ShortGrid({
  cols,
  rows,
  cellText,
  label,
}: {
  cols: readonly string[];
  rows: readonly GridRow[];
  cellText: (gap: number) => string;
  label: string;
}) {
  return (
    <table className="border-separate border-spacing-1 text-body-lg" aria-label={label}>
      <thead>
        <tr>
          <th className="pr-6" />
          {cols.map((c) => (
            <th
              key={c}
              className="w-28 pb-1 text-center font-normal text-body-md text-ink-secondary"
            >
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <th
              scope="row"
              className={cn(
                "whitespace-nowrap py-2 pr-6 text-left text-ink",
                r.total ? "font-semibold" : "font-normal",
              )}
            >
              {r.name}
            </th>
            {r.cells.map((g, i) => (
              <td
                // biome-ignore lint/suspicious/noArrayIndexKey: cột là khung giờ cố định
                key={i}
                className={cn(
                  "h-11 rounded-sm text-center num",
                  g === null ? "bg-transparent" : shade(g),
                )}
              >
                {g !== null && g < 0 ? cellText(g) : ""}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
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
            className={d.day >= from ? "fill-ink" : "fill-line"}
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

/* ------------------------------------------------------------------ */
/* Quả tạ: phần người (chấm rỗng) và phần doanh thu (chấm đặc)          */
/* ------------------------------------------------------------------ */

export type DumbbellRow = {
  key: string;
  name: string;
  a: number;
  b: number;
  aText: string;
  bText: string;
  strong?: boolean;
};

export function Dumbbell({ rows, label }: { rows: readonly DumbbellRow[]; label: string }) {
  const max = Math.min(1, Math.max(0.1, ...rows.flatMap((r) => [r.a, r.b])) * 1.08);
  // Giá trị lớn nhất nằm ở 78% bề ngang để nhãn bên phải còn chỗ.
  const pos = (v: number) => `${(v / max) * 78}%`;
  const axis = ticks(max * 100, 5).filter((t) => t <= max * 100);
  return (
    <div role="img" aria-label={label} className="flex flex-col">
      <div className="grid grid-cols-[240px_minmax(0,1fr)] pb-1">
        <span />
        <span className="relative h-5">
          {axis.map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2 text-body-sm text-ink-tertiary num"
              style={{ left: pos(t / 100) }}
            >
              {formatNumber(t)}%
            </span>
          ))}
        </span>
      </div>
      {rows.map((r) => {
        const lo = Math.min(r.a, r.b);
        const hi = Math.max(r.a, r.b);
        const left = (v: number, t: string, bold: boolean) => (
          <span
            className={cn(
              "absolute top-1/2 -translate-x-full -translate-y-1/2 whitespace-nowrap pr-3 text-body-md num",
              bold ? "font-semibold" : "text-ink-secondary",
              bold && (r.strong ? "text-chart-1" : "text-ink"),
            )}
            style={{ left: pos(v) }}
          >
            {t}
          </span>
        );
        const right = (v: number, t: string, bold: boolean) => (
          <span
            className={cn(
              "absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-3 text-body-md num",
              bold ? "font-semibold" : "text-ink-secondary",
              bold && (r.strong ? "text-chart-1" : "text-ink"),
            )}
            style={{ left: pos(v) }}
          >
            {t}
          </span>
        );
        const aFirst = r.a <= r.b;
        // Đầu trái quá gần trục 0: nhãn trái không còn chỗ, xếp nó sau nhãn phải.
        const crowded = Math.min(r.a, r.b) / max < 0.22;
        return (
          <div
            key={r.key}
            className={cn(
              "grid grid-cols-[240px_minmax(0,1fr)] items-center rounded-md py-3",
              r.strong && "bg-mist",
            )}
          >
            <span className={cn("pl-3 text-body-lg text-ink", r.strong && "font-semibold")}>
              {r.name}
            </span>
            <span className="relative h-6">
              {axis.map((t) => (
                <span
                  key={t}
                  aria-hidden
                  className="absolute -top-3 -bottom-3 w-px bg-chart-grid"
                  style={{ left: pos(t / 100) }}
                />
              ))}
              <span
                aria-hidden
                className={cn(
                  "absolute top-1/2 h-0.5 -translate-y-1/2",
                  r.strong ? "bg-chart-1" : "bg-ink-tertiary",
                )}
                style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)})` }}
              />
              <span
                aria-hidden
                className={cn(
                  "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-card",
                  r.strong ? "border-chart-1" : "border-ink-secondary",
                )}
                style={{ left: pos(r.a) }}
              />
              <span
                aria-hidden
                className={cn(
                  "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full",
                  r.strong ? "bg-chart-1" : "bg-ink",
                )}
                style={{ left: pos(r.b) }}
              />
              {crowded ? (
                <span
                  className="absolute top-1/2 flex -translate-y-1/2 gap-3 whitespace-nowrap pl-3 text-body-md num"
                  style={{ left: pos(Math.max(r.a, r.b)) }}
                >
                  {/* Nhãn của chấm xa hơn đứng trước, sát chấm đó. */}
                  {r.b >= r.a ? (
                    <>
                      <span className={cn("font-semibold", r.strong ? "text-chart-1" : "text-ink")}>
                        {r.bText}
                      </span>
                      <span className="text-ink-secondary">{r.aText}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-ink-secondary">{r.aText}</span>
                      <span className={cn("font-semibold", r.strong ? "text-chart-1" : "text-ink")}>
                        {r.bText}
                      </span>
                    </>
                  )}
                </span>
              ) : (
                <>
                  {aFirst ? left(r.a, r.aText, false) : right(r.a, r.aText, false)}
                  {aFirst ? right(r.b, r.bText, true) : left(r.b, r.bText, true)}
                </>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
