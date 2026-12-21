// HUD của màn lái thử: chữ và đồng hồ trên DOM, đè lên canvas. Hình tự nói việc đang xảy ra: thanh gia
// tốc có vạch phanh gấp, tăng tốc gấp; cung nghiêng có vùng đổ; vượt vạch thì đổi màu. Số to nhất là
// tốc độ. Không khối nền mực: thẻ nền giấy mờ, chữ mực.
import type { ReactNode } from "react";
import { DRIVE_TEXT as D } from "@/copy/drive";
import { formatDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";
import { G } from "./physics";

export const HUD_CARD =
  "rounded-xl bg-card/90 shadow-[0_8px_24px_rgba(13,13,12,0.12)] backdrop-blur-md";

/** Một phím. */
export function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-7 min-w-7 items-center justify-center rounded-xs border-[1.2px] border-ink bg-card px-1.5 font-body font-semibold text-[13px] text-ink leading-none">
      {children}
    </kbd>
  );
}

/** Tốc độ: số to nhất màn. */
export function Speed({ kmh }: { kmh: number }) {
  return (
    <div className="flex items-baseline gap-2 text-ink">
      <span className="w-[2ch] text-right font-display-type text-display-md num">
        {Math.round(kmh)}
      </span>
      <span className="font-semibold text-body-lg">{D.unitSpeed}</span>
    </div>
  );
}

/** Thang thanh gia tốc (m/s²) mỗi bên. */
const ACCEL_SPAN = 9;

/**
 * Thanh gia tốc dọc: giữa là 0, trái là giảm tốc, phải là tăng tốc. Hai vạch ngưỡng có tên sự kiện ngay
 * dưới; phần thanh vượt vạch tô đỏ.
 */
export function AccelBar({
  ax,
  brake,
  accel,
  brakeName,
  accelName,
}: {
  ax: number;
  brake: number;
  accel: number;
  brakeName: string;
  accelName: string;
}) {
  const pos = (a: number) =>
    50 + (Math.max(-ACCEL_SPAN, Math.min(ACCEL_SPAN, a)) / ACCEL_SPAN) * 50;
  const over = ax <= brake || ax >= accel;
  const from = Math.min(50, pos(ax));
  const to = Math.max(50, pos(ax));
  return (
    <div className="flex w-[300px] flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="font-semibold text-body-md text-ink">{D.accel}</span>
        <span
          className={cn("font-semibold text-body-lg num", over ? "text-danger-strong" : "text-ink")}
        >
          {formatDecimal(ax / G)} {D.unitG}
        </span>
      </div>
      <div className="relative h-3.5 rounded-full bg-ink/12">
        {/* Vùng vượt ngưỡng hai đầu: nền đỏ nhạt cho thấy trước chỗ sẽ bị tính. */}
        <div
          className="absolute inset-y-0 left-0 rounded-l-full bg-danger/25"
          style={{ width: `${pos(brake)}%` }}
        />
        <div
          className="absolute inset-y-0 right-0 rounded-r-full bg-danger/25"
          style={{ width: `${100 - pos(accel)}%` }}
        />
        <div
          className={cn("absolute inset-y-0 rounded-full", over ? "bg-danger" : "bg-ink")}
          style={{ left: `${from}%`, width: `${Math.max(0.6, to - from)}%` }}
        />
        <div className="absolute -inset-y-1 left-1/2 w-px bg-ink-tertiary" />
        <div
          className="absolute -inset-y-1.5 w-0.5 bg-danger-strong"
          style={{ left: `${pos(brake)}%` }}
        />
        <div
          className="absolute -inset-y-1.5 w-0.5 bg-danger-strong"
          style={{ left: `${pos(accel)}%` }}
        />
      </div>
      <div className="relative h-5 text-body-sm text-ink-secondary">
        <span
          className="absolute -translate-x-1/2 whitespace-nowrap"
          style={{ left: `${pos(brake)}%` }}
        >
          {brakeName}
        </span>
        <span
          className="absolute -translate-x-1/2 whitespace-nowrap"
          style={{ left: `${pos(accel)}%` }}
        >
          {accelName}
        </span>
      </div>
    </div>
  );
}

const R = 64;
const CX = 80;
const CY = 76;

/** Cung trên vòng đồng hồ; góc tính từ phương thẳng đứng, dương là nghiêng trái. */
function arc(from: number, to: number): string {
  const pt = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return [CX - Math.sin(rad) * R, CY - Math.cos(rad) * R] as const;
  };
  const [x1, y1] = pt(from);
  const [x2, y2] = pt(to);
  const sweep = to < from ? 1 : 0;
  return `M ${x1} ${y1} A ${R} ${R} 0 0 ${sweep} ${x2} ${y2}`;
}

/**
 * Cung nghiêng: kim là thân xe nhìn từ sau. Hai đầu cung đỏ là vùng đổ, vạch ở ngưỡng đổ của hệ thống;
 * kim chạm vạch thì đổi đỏ.
 */
export function LeanGauge({
  lean,
  fall,
  fallName,
}: {
  lean: number;
  fall: number;
  fallName: string;
}) {
  const a = Math.max(-90, Math.min(90, lean));
  const over = Math.abs(lean) >= fall;
  const rad = (a * Math.PI) / 180;
  const tip = [CX - Math.sin(rad) * (R - 8), CY - Math.cos(rad) * (R - 8)];
  const tick = (deg: number) => {
    const r = (deg * Math.PI) / 180;
    return {
      x1: CX - Math.sin(r) * (R - 9),
      y1: CY - Math.cos(r) * (R - 9),
      x2: CX - Math.sin(r) * (R + 9),
      y2: CY - Math.cos(r) * (R + 9),
    };
  };
  return (
    <div className="flex w-[180px] flex-col items-center gap-0.5">
      <div className="flex w-full items-baseline justify-between">
        <span className="font-semibold text-body-md text-ink">{D.lean}</span>
        <span
          className={cn("font-semibold text-body-lg num", over ? "text-danger-strong" : "text-ink")}
        >
          {Math.round(Math.abs(lean))}°
        </span>
      </div>
      <svg viewBox="0 0 160 92" className="w-[160px]" aria-hidden>
        <path
          d={arc(90, -90)}
          fill="none"
          className="stroke-ink/12"
          strokeWidth={10}
          strokeLinecap="round"
        />
        <path d={arc(90, fall)} fill="none" className="stroke-danger/30" strokeWidth={10} />
        <path d={arc(-fall, -90)} fill="none" className="stroke-danger/30" strokeWidth={10} />
        <line {...tick(fall)} className="stroke-danger-strong" strokeWidth={2} />
        <line {...tick(-fall)} className="stroke-danger-strong" strokeWidth={2} />
        <line
          x1={CX}
          y1={CY}
          x2={tip[0]}
          y2={tip[1]}
          className={over ? "stroke-danger" : "stroke-ink"}
          strokeWidth={4}
          strokeLinecap="round"
        />
        <circle cx={CX} cy={CY} r={5} className={over ? "fill-danger" : "fill-ink"} />
      </svg>
      <span className="-mt-1 text-body-sm text-ink-secondary">{fallName}</span>
    </div>
  );
}

/** Nhãn sự kiện nổi: tên và số điểm bị trừ. */
export function EventFlash({
  name,
  points,
  hint,
}: {
  name: string;
  /** Điểm trừ; bỏ trống khi xe chưa có Chuyến (không trừ vào đâu). */
  points?: number;
  hint?: ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn(
        HUD_CARD,
        "flex items-center gap-4 px-6 py-3 motion-safe:animate-[rise-in_180ms_ease-out]",
      )}
    >
      <span className="font-semibold text-[28px] text-ink leading-tight">{name}</span>
      {points ? (
        <span className="font-display-type text-display-2xs text-danger-strong num">−{points}</span>
      ) : null}
      {hint}
    </div>
  );
}
