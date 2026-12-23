// Điều khiển cảm ứng của màn lái: cần lái trượt ngang (tay trái), ga và phanh (tay phải), cần đi bộ. Mỗi nút
// giữ con trỏ riêng nên bấm được nhiều ngón cùng lúc. Kéo ga hay phanh lên trên là vặn hết cỡ.
import { type PointerEvent, type ReactNode, type RefObject, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { Controls } from "./controls";

const PAD = "pointer-events-auto touch-none select-none bg-card/85 text-ink backdrop-blur-md";
const clamp = (v: number) => Math.min(1, Math.max(-1, v));

/** Cần lái: ngón tay lệch bao nhiêu thì tay lái bẻ bấy nhiêu, thả ra thì về giữa. */
export function SteerPad({
  label,
  onSteer,
}: {
  label: string;
  /** −1…1, dương là trái; undefined khi thả tay. */
  onSteer: (v: number | undefined) => void;
}) {
  const [at, setAt] = useState<number | null>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const v = clamp((e.clientX - b.left - b.width / 2) / (b.width / 2 - 30));
    setAt(v);
    onSteer(-v);
  };
  const up = () => {
    setAt(null);
    onSteer(undefined);
  };
  return (
    <div
      role="slider"
      aria-label={label}
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={Math.round((at ?? 0) * 100)}
      tabIndex={-1}
      className={cn(PAD, "relative h-[76px] w-[184px] rounded-full")}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => (at === null ? undefined : move(e))}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <Chevron className="-translate-y-1/2 absolute top-1/2 left-4" />
      <Chevron className="-translate-y-1/2 absolute top-1/2 right-4 rotate-180" />
      <span
        className="-translate-x-1/2 -translate-y-1/2 absolute top-1/2 size-[60px] rounded-full bg-ink"
        style={{ left: `calc(50% + ${(at ?? 0) * 58}px)` }}
      />
    </div>
  );
}

function Chevron({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={cn("size-5", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

/** Ga hoặc phanh: giữ là chạy, kéo ngón lên 34px là hết cỡ. */
export function HoldPad({
  label,
  big,
  onHold,
  children,
}: {
  label: string;
  big?: boolean;
  onHold: (on: boolean, full: boolean) => void;
  children: ReactNode;
}) {
  const from = useRef(0);
  const [state, setState] = useState<"off" | "on" | "full">("off");
  const set = (s: "off" | "on" | "full") => {
    if (s === state) return;
    setState(s);
    onHold(s !== "off", s === "full");
  };
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        PAD,
        "flex flex-col items-center justify-center rounded-full font-semibold text-body-md",
        big ? "size-[104px]" : "size-[80px]",
        state !== "off" && "bg-ink text-card",
        state === "full" && "ring-4 ring-yellow",
      )}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = e.clientY;
        set("on");
      }}
      onPointerMove={(e) => {
        if (state !== "off") set(from.current - e.clientY > 34 ? "full" : "on");
      }}
      onPointerUp={() => set("off")}
      onPointerCancel={() => set("off")}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/** Cần đi bộ hai chiều. */
export function WalkPad({
  label,
  onWalk,
}: {
  label: string;
  onWalk: (forward: number, side: number) => void;
}) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - b.left - b.width / 2) / 36;
    let y = (e.clientY - b.top - b.height / 2) / 36;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    setAt({ x, y });
    onWalk(-y, x);
  };
  const up = () => {
    setAt(null);
    onWalk(0, 0);
  };
  return (
    <div
      role="application"
      aria-label={label}
      className={cn(PAD, "relative size-[108px] rounded-full")}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => (at ? move(e) : undefined)}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <span
        className="-translate-x-1/2 -translate-y-1/2 absolute size-[48px] rounded-full bg-ink"
        style={{
          left: `calc(50% + ${(at?.x ?? 0) * 28}px)`,
          top: `calc(50% + ${(at?.y ?? 0) * 28}px)`,
        }}
      />
    </div>
  );
}

/** Kéo ngón tay hay chuột trên cảnh để nhìn quanh. */
export function LookLayer({ controls }: { controls: RefObject<Controls> }) {
  const at = useRef<{ id: number; x: number; y: number } | null>(null);
  const move = (e: PointerEvent) => {
    const a = at.current;
    if (!a || a.id !== e.pointerId) return;
    controls.current.drag.yaw += (e.clientX - a.x) * 0.0045;
    controls.current.drag.pitch += (e.clientY - a.y) * 0.0045;
    a.x = e.clientX;
    a.y = e.clientY;
  };
  const up = () => {
    at.current = null;
  };
  return (
    <div
      className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        at.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    />
  );
}
