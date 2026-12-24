// Điều khiển cảm ứng của màn lái: cần lái trượt ngang (tay trái), cần ga phanh (tay phải), cần đi bộ. Mỗi cần
// giữ con trỏ riêng nên hai tay bấm được cùng lúc.
import { type PointerEvent, type RefObject, useRef, useState } from "react";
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

export type Grip = "off" | "full" | "go" | "brake" | "panic";
/** Mốc giữa cần (0 trên cùng, 1 dưới cùng) chia bốn nấc. */
const FULL_TO = 0.27;
const GO_TO = 0.56;
const BRAKE_TO = 0.78;

export const gripAt = (at: number): Exclude<Grip, "off"> =>
  at < FULL_TO ? "full" : at < GO_TO ? "go" : at < BRAKE_TO ? "brake" : "panic";

/**
 * Ga và phanh trên một cần đứng, một ngón cái làm hết: đẩy lên là ga, lên hết là vặn hết ga; kéo xuống là phanh,
 * xuống hết là bóp phanh hết cỡ. Từ hết ga gạt thẳng xuống phanh gấp, không phải nhấc tay tìm nút khác.
 */
export function GripPad({
  labels,
  onGrip,
}: {
  labels: Record<Exclude<Grip, "off">, string>;
  onGrip: (g: Grip) => void;
}) {
  const [grip, setGrip] = useState<Grip>("off");
  const finger = useRef<number | null>(null);
  const set = (g: Grip) => {
    if (g === grip) return;
    setGrip(g);
    onGrip(g);
    if (g === "full" || g === "panic") navigator.vibrate?.(15);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    set(gripAt((e.clientY - b.top) / b.height));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    set("off");
  };
  const zone = (g: Exclude<Grip, "off">, size: string, on: string) => (
    <span
      data-grip={g}
      className={cn(
        "flex items-center justify-center px-2 text-center font-semibold leading-tight",
        g === "full" || g === "panic" ? "text-[13px]" : "text-body-lg",
        size,
        grip === g ? on : "text-ink",
      )}
    >
      {labels[g]}
    </span>
  );
  return (
    <div
      role="application"
      aria-label={`${labels.go}, ${labels.brake}`}
      className={cn(
        PAD,
        "flex h-[248px] w-[112px] flex-col overflow-hidden rounded-[36px] [@media(max-height:360px)]:h-[212px]",
      )}
      onPointerDown={(e) => {
        if (finger.current !== null) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => (finger.current === e.pointerId ? move(e) : undefined)}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      {zone("full", "h-[27%] bg-yellow/50", "bg-yellow")}
      {zone("go", "h-[29%]", "bg-ink text-card")}
      {zone("brake", "h-[22%] border-ink/25 border-t-2", "bg-ink text-card")}
      {zone("panic", "h-[22%] bg-yellow/50", "bg-yellow")}
    </div>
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
