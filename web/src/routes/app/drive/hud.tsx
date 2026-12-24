// Chữ và số của màn lái trên DOM, đè lên canvas: tốc độ, đích cần tới, cước, điểm lái, sự kiện vừa xảy ra.
import type { ReactNode } from "react";
import { DRIVE_TEXT as D } from "@/copy/drive";
import { DRIVING_TEXT } from "@/copy/trip";
import { cn } from "@/lib/utils";

/** Nút tròn nổi trên cảnh. */
export const CIRCLE =
  "pointer-events-auto inline-flex size-touch shrink-0 cursor-pointer items-center justify-center rounded-full bg-card/90 text-ink backdrop-blur-md";
export const HUD_CARD = "rounded-xl bg-card/90 text-ink backdrop-blur-md";

/** Một phím. */
export function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-7 min-w-7 items-center justify-center rounded-xs border-[1.2px] border-ink bg-card px-1.5 font-body font-semibold text-[13px] text-ink leading-none">
      {children}
    </kbd>
  );
}

export function KeyRows({
  rows,
  className,
}: {
  rows: readonly (readonly [readonly string[], string])[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        HUD_CARD,
        "m-0 grid grid-cols-[auto_auto] items-center gap-x-3 gap-y-1.5 px-4 py-3",
        className,
      )}
    >
      {rows.map(([keys, name]) => (
        <div key={name} className="contents">
          <dt className="flex gap-1">
            {keys.map((k) => (
              <Key key={k}>{k}</Key>
            ))}
          </dt>
          <dd className="m-0 text-body-md">{name}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Tốc độ: số to nhất màn, cạnh biển giới hạn. Vượt giới hạn thì cả ô đổi đỏ. */
export function Speed({
  kmh,
  limit,
  over,
  small,
}: {
  kmh: number;
  limit: number;
  over: boolean;
  small?: boolean;
}) {
  return (
    <div
      role="img"
      aria-label={DRIVING_TEXT.overspeed(String(Math.round(kmh)), limit)}
      className={cn(
        HUD_CARD,
        "flex items-center gap-3 py-1.5 pr-2.5 pl-4 transition-colors duration-150",
        over && "bg-danger-strong text-card",
      )}
    >
      <span className="flex items-baseline gap-2">
        <span
          className={cn(
            "w-[2ch] text-right font-display-type num",
            small ? "text-[44px] leading-none" : "text-display-md",
          )}
        >
          {Math.round(kmh)}
        </span>
        <span className="font-semibold text-body-md">{D.unitSpeed}</span>
      </span>
      <span className="grid size-10 shrink-0 place-items-center rounded-full border-[4px] border-danger-strong bg-card font-bold text-[16px] text-ink num outline-2 outline-card">
        {limit}
      </span>
    </div>
  );
}

/** Mũi tên chỉ hướng tới bãi so với đầu xe (rad, dương là bên trái). */
export function Arrow({ turn }: { turn: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-6 shrink-0"
      style={{ transform: `rotate(${(-turn * 180) / Math.PI}deg)` }}
      fill="currentColor"
    >
      <path d="M12 2.5l7.5 18-7.5-4.2-7.5 4.2z" />
    </svg>
  );
}

/** Nhãn sự kiện nổi: tên và số điểm bị trừ. */
export function EventFlash({ name, points }: { name: string; points: number }) {
  return (
    <div
      role="status"
      className={cn(
        HUD_CARD,
        "flex items-center gap-3 px-5 py-2.5 motion-safe:animate-[rise-in_180ms_ease-out]",
      )}
    >
      <span className="font-semibold text-body-lg leading-tight sm:text-[24px]">{name}</span>
      {points ? (
        <span className="font-display-type text-display-2xs text-danger-strong num">−{points}</span>
      ) : null}
    </div>
  );
}
