// Biểu đồ của màn Báo cáo thống kê, SVG viết tay theo skill dataviz và DESIGN.md: một trục, nét mảnh,
// lưới chart-grid, chữ dùng màu chữ (không dùng màu chuỗi), chú giải cho từ hai chuỗi, rê chuột ra
// đường dóng và nhãn số. Mỗi biểu đồ đi kèm bảng số (ở màn gọi).
import { useLayoutEffect, useRef, useState } from "react";
import { hourLabel } from "@/copy/reports";
import { cn } from "@/lib/utils";

/** Bề rộng thật của khung biểu đồ (px): viewBox theo đúng bề rộng nên chữ trục luôn đúng cỡ. */
function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(Math.max(320, Math.round(el.clientWidth)));
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
const PAD = { l: 40, r: 16, t: 16, b: 28 };

/** Mốc trục tròn: 0, bước đẹp, tới trên giá trị lớn nhất. */
function ticks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = 0; v <= max + step * 0.999; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

export function Legend({
  items,
}: {
  items: readonly {
    label: string;
    swatch: "solid" | "dash" | "light" | "band" | "range" | string;
  }[];
}) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-help text-ink-secondary">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <svg width="22" height="10" aria-hidden>
            {i.swatch === "solid" ? (
              <line x1="0" x2="22" y1="5" y2="5" className="stroke-ink" strokeWidth="2.5" />
            ) : i.swatch === "dash" ? (
              <line
                x1="0"
                x2="22"
                y1="5"
                y2="5"
                className="stroke-ink-tertiary"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
            ) : i.swatch === "light" ? (
              <line x1="0" x2="22" y1="5" y2="5" className="stroke-line" strokeWidth="1.6" />
            ) : i.swatch === "band" ? (
              <rect x="3" y="0" width="16" height="10" rx="2" className="fill-mist" />
            ) : i.swatch === "range" ? (
              <rect x="3" y="0" width="16" height="10" rx="2" className="fill-ink-tertiary/20" />
            ) : (
              <rect x="5" y="0" width="12" height="10" rx="2" style={{ fill: i.swatch }} />
            )}
          </svg>
          {i.label}
        </li>
      ))}
    </ul>
  );
}

type HourlyProps = {
  actual: readonly number[];
  lastWeek: readonly number[];
  forecast: readonly (number | null)[] | null;
  /** Khoảng dự báo 80% (cận dưới, cận trên theo giờ), vẽ thành dải nhạt quanh nét dự báo. */
  band?: { low: readonly (number | null)[]; high: readonly (number | null)[] } | null;
  peaks: readonly number[];
  /** Giờ hiện tại khi kỳ là hôm nay: thực tế chỉ vẽ tới giờ này. */
  nowHour: number | null;
  nowLabel: string | null;
  label: string;
  tip: (h: number) => string;
  fmt: (n: number) => string;
  /** Chiều cao khung (px), để vừa hàng cố định của lưới. */
  height?: number;
};

const H0 = 5;
const H1 = 23;
const DEFAULT_HEIGHT = 280;

/** Chuyến theo giờ: thực tế nét liền mực, dự báo nét đứt, cùng thứ tuần trước nét nhạt, dải cao điểm. */
export function HourlyChart({
  actual,
  lastWeek,
  forecast,
  band,
  peaks,
  nowHour,
  nowLabel,
  label,
  tip,
  fmt,
  height: HEIGHT = DEFAULT_HEIGHT,
}: HourlyProps) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth();
  const hours = Array.from({ length: H1 - H0 + 1 }, (_, i) => H0 + i);
  const max = Math.max(
    ...hours.map((h) =>
      Math.max(actual[h] ?? 0, lastWeek[h] ?? 0, forecast?.[h] ?? 0, band?.high[h] ?? 0),
    ),
  );
  const ys = ticks(max);
  const top = ys[ys.length - 1];
  const x = (h: number) => PAD.l + ((h - H0) / (H1 - H0)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / top) * (HEIGHT - PAD.t - PAD.b);
  const step = (W - PAD.l - PAD.r) / (H1 - H0);
  const line = (vals: readonly (number | null)[], until = H1) =>
    hours
      .filter((h) => h <= until && vals[h] != null)
      .map((h) => `${x(h).toFixed(1)},${y(vals[h] as number).toFixed(1)}`)
      .join(" ");
  const shownActual = nowHour ?? H1;
  const nowRight = nowHour !== null && x(nowHour) > W - 140;
  return (
    <div ref={box} className="w-full min-w-0">
      <svg
        viewBox={`0 0 ${W} ${HEIGHT}`}
        width={W}
        height={HEIGHT}
        role="img"
        aria-label={label}
        className="block select-none"
        onMouseLeave={() => setHover(null)}
      >
        {peaks
          .filter((h) => h >= H0 && h <= H1)
          .map((h) => (
            <rect
              key={`p${h}`}
              x={x(h) - step / 2}
              y={PAD.t}
              width={step}
              height={HEIGHT - PAD.t - PAD.b}
              className="fill-mist"
            />
          ))}
        {ys.map((v) => (
          <g key={`y${v}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="stroke-chart-grid" />
            <text
              x={PAD.l - 8}
              y={y(v) + 4}
              textAnchor="end"
              className="fill-ink-tertiary text-[13px] num"
            >
              {fmt(v)}
            </text>
          </g>
        ))}
        {hours
          .filter((h) => h % 2 === 0)
          .map((h) => (
            <text
              key={`x${h}`}
              x={x(h)}
              y={HEIGHT - 8}
              textAnchor="middle"
              className="fill-ink-tertiary text-[13px] num"
            >
              {hourLabel(h)}
            </text>
          ))}
        {nowHour !== null && nowLabel ? (
          <g>
            <line
              x1={x(nowHour)}
              x2={x(nowHour)}
              y1={PAD.t}
              y2={HEIGHT - PAD.b}
              className="stroke-ink"
              strokeDasharray="3 3"
            />
            <text
              x={x(nowHour) + (nowRight ? -6 : 6)}
              y={PAD.t + 12}
              textAnchor={nowRight ? "end" : "start"}
              className="fill-ink text-[13px]"
            >
              {nowLabel}
            </text>
          </g>
        ) : null}
        <polyline points={line(lastWeek)} fill="none" className="stroke-line" strokeWidth="1.6" />
        {band ? (
          <polygon
            points={[
              line(band.high),
              hours
                .filter((h) => band.low[h] != null)
                .reverse()
                .map((h) => `${x(h).toFixed(1)},${y(band.low[h] as number).toFixed(1)}`)
                .join(" "),
            ].join(" ")}
            className="fill-ink-tertiary/15"
          />
        ) : null}
        {forecast ? (
          <polyline
            points={line(forecast)}
            fill="none"
            className="stroke-ink-tertiary"
            strokeWidth="2"
            strokeDasharray="7 5"
          />
        ) : null}
        <polyline
          points={line(actual, shownActual)}
          fill="none"
          className="stroke-ink"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {hover !== null ? (
          <g pointerEvents="none">
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.t}
              y2={HEIGHT - PAD.b}
              className="stroke-ink-tertiary"
            />
            {hover <= shownActual ? (
              <circle
                cx={x(hover)}
                cy={y(actual[hover] ?? 0)}
                r="4.5"
                className="fill-ink stroke-card"
                strokeWidth="2"
              />
            ) : null}
            <ChartTip x={x(hover)} text={tip(hover)} width={W} />
          </g>
        ) : null}
        {hours.map((h) => (
          // biome-ignore lint/a11y/noStaticElementInteractions: vùng rê chuột của biểu đồ; số đã có ở bảng số
          <rect
            key={`h${h}`}
            x={x(h) - step / 2}
            y={PAD.t}
            width={step}
            height={HEIGHT - PAD.t - PAD.b}
            fill="transparent"
            onMouseEnter={() => setHover(h)}
          />
        ))}
      </svg>
    </div>
  );
}

/** Nhãn số khi rê chuột: hộp trắng viền kẻ ở đầu biểu đồ, không tràn mép. */
function ChartTip({ x, text, width: W }: { x: number; text: string; width: number }) {
  const w = Math.min(W - 8, text.length * 6.6 + 20);
  const left = Math.max(4, Math.min(W - w - 4, x - w / 2));
  return (
    <g>
      <rect x={left} y={2} width={w} height={24} rx={6} className="fill-card stroke-line" />
      <text x={left + 10} y={18} className="fill-ink text-[13px] num">
        {text}
      </text>
    </g>
  );
}

type Stack = { key: string; color: string; label: string };

type StackedProps = {
  days: readonly { day: string; values: Record<string, number>; previous: number }[];
  stacks: readonly Stack[];
  label: string;
  dayLabel: (day: string) => string;
  tip: (i: number) => string;
  fmt: (n: number) => string;
  /** Chiều cao khung (px), để vừa hàng cố định của lưới. */
  height?: number;
};

/** Cột chồng theo ngày (mỗi loại xe một màu theo thứ tự cố định) và đường tổng kỳ trước. */
export function StackedDays({
  days,
  stacks,
  label,
  dayLabel,
  tip,
  fmt,
  height: HEIGHT = DEFAULT_HEIGHT,
}: StackedProps) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth();
  const totals = days.map((d) => stacks.reduce((s, k) => s + (d.values[k.key] ?? 0), 0));
  const max = Math.max(1, ...totals, ...days.map((d) => d.previous));
  const ys = ticks(max);
  const top = ys[ys.length - 1];
  // Lề trái đủ cho nhãn trục Y dài nhất ("1,5 triệu"): chữ 13px rộng khoảng 7,5px mỗi ký tự.
  const labelW = Math.max(0, ...ys.map((v) => fmt(v).length)) * 7.5;
  const left = Math.max(PAD.l + 24, Math.ceil(labelW) + 12);
  const band = (W - left - PAD.r) / Math.max(1, days.length);
  const barW = Math.max(6, Math.min(36, band * 0.6));
  const cx = (i: number) => left + band * (i + 0.5);
  const y = (v: number) => PAD.t + (1 - v / top) * (HEIGHT - PAD.t - PAD.b);
  const every = Math.ceil(days.length / 10);
  return (
    <div ref={box} className="w-full min-w-0">
      <svg
        viewBox={`0 0 ${W} ${HEIGHT}`}
        width={W}
        height={HEIGHT}
        role="img"
        aria-label={label}
        className="block select-none"
        onMouseLeave={() => setHover(null)}
      >
        {ys.map((v) => (
          <g key={`y${v}`}>
            <line x1={left} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="stroke-chart-grid" />
            <text
              x={left - 8}
              y={y(v) + 4}
              textAnchor="end"
              className="fill-ink-tertiary text-[13px] num"
            >
              {fmt(v)}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          let base = 0;
          return (
            <g key={d.day} opacity={hover === null || hover === i ? 1 : 0.55}>
              {stacks.map((k) => {
                const v = d.values[k.key] ?? 0;
                if (v <= 0) return null;
                const y0 = y(base);
                base += v;
                const y1 = y(base);
                // Khe 2px màu nền giữa các khúc (dataviz: spacer giữa các mảng màu).
                return (
                  <rect
                    key={k.key}
                    x={cx(i) - barW / 2}
                    y={y1}
                    width={barW}
                    height={Math.max(0, y0 - y1 - 2)}
                    rx={2}
                    style={{ fill: k.color }}
                  />
                );
              })}
              {i % every === 0 ? (
                <text
                  x={cx(i)}
                  y={HEIGHT - 8}
                  textAnchor="middle"
                  className="fill-ink-tertiary text-[13px] num"
                >
                  {dayLabel(d.day)}
                </text>
              ) : null}
            </g>
          );
        })}
        <polyline
          points={days.map((d, i) => `${cx(i).toFixed(1)},${y(d.previous).toFixed(1)}`).join(" ")}
          fill="none"
          className="stroke-ink"
          strokeWidth="1.6"
          strokeDasharray="4 3"
        />
        {days.map((d, i) => (
          <circle
            key={`p${d.day}`}
            cx={cx(i)}
            cy={y(d.previous)}
            r="3"
            className="fill-card stroke-ink"
            strokeWidth="1.4"
          />
        ))}
        {hover !== null ? <ChartTip x={cx(hover)} text={tip(hover)} width={W} /> : null}
        {days.map((d, i) => (
          // biome-ignore lint/a11y/noStaticElementInteractions: vùng rê chuột của biểu đồ; số đã có ở bảng số
          <rect
            key={`h${d.day}`}
            x={cx(i) - band / 2}
            y={PAD.t}
            width={band}
            height={HEIGHT - PAD.t - PAD.b}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          />
        ))}
      </svg>
    </div>
  );
}

/** Nút bật bảng số dưới biểu đồ. */
export function TableToggle({
  open,
  onToggle,
  show,
  hide,
  className,
}: {
  open: boolean;
  onToggle: () => void;
  show: string;
  hide: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={cn(
        "cursor-pointer rounded-xs font-semibold text-help text-ink no-underline decoration-1 underline-offset-4 hover:underline focus-visible:underline",
        className,
      )}
    >
      {open ? hide : show}
    </button>
  );
}
