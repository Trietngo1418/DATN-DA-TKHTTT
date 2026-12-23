// Màn đi tới xe quét mã trong cảnh 3D (23/12): thẻ mở đầu một nút, rồi đi bộ tới xe, đưa mã QR vào khung. Đọc
// được mã thì màn quét xử lý y như mã từ máy ảnh thật. Điện thoại cầm máy đi được như bước chụp ảnh trả xe.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { DRIVE_TEXT as D } from "@/copy/drive";
import { SCAN_TEXT as T } from "@/copy/trip";
import { cn } from "@/lib/utils";
import { type Controls, newControls } from "../drive/controls";
import { Arrow, CIRCLE, HUD_CARD, KeyRows } from "../drive/hud";
import { LookLayer, WalkPad } from "../drive/pads";
import { useSensing } from "../drive/sensing";
import { warmTracker } from "../drive/track";
import { askMotion } from "../drive/xr";
import type { ParkedCar, ScanLive } from "./ScanScene";

const ScanScene = lazy(() => import("./ScanScene"));

const KEYS: Record<string, [axis: "forward" | "side", value: number]> = {
  KeyW: ["forward", 1],
  ArrowUp: ["forward", 1],
  KeyS: ["forward", -1],
  ArrowDown: ["forward", -1],
  KeyD: ["side", 1],
  ArrowRight: ["side", 1],
  KeyA: ["side", -1],
  ArrowLeft: ["side", -1],
};

export function ScanWalk({
  lot,
  cars,
  chosen,
  reading,
  status,
  found,
  disabled,
  onRead,
  onClose,
  onEnterCode,
  onCamera,
}: {
  lot: { id: string; name: string; x: number; z: number };
  cars: readonly ParkedCar[];
  chosen: string | null;
  /** Nhận mã được lúc này không (đang kiểm tra hay hộp thoại mở thì thôi). */
  reading: boolean;
  status: string | null;
  /** Vừa đọc được mã: khung chuyển xanh. */
  found: boolean;
  disabled: boolean;
  onRead: (text: string) => void;
  onClose: () => void;
  onEnterCode: () => void;
  /** Sang quét bằng máy ảnh thật. */
  onCamera: () => void;
}) {
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const controls = useRef<Controls>({ ...newControls(), stage: "photo" });
  const live = useRef<ScanLive>({ turn: 0, far: 0, aimed: null });
  const [ready, setReady] = useState(false);
  const [walking, setWalking] = useState(false);
  const [sensing, setSensing] = useState(false);
  const [hint, setHint] = useState<string>(D.walkStick);
  useEffect(() => {
    if (touch) warmTracker();
  }, [touch]);
  useSensing(walking && sensing, controls, (real) => setHint(real ? D.walkReal : D.walkSteps));

  const go = async () => {
    setWalking(true);
    if (!touch) return;
    // Xin quyền phải nằm trong chính lượt bấm này.
    const ok = await askMotion();
    setSensing(ok);
    if (ok) setHint(D.walkSteps);
  };

  useEffect(() => {
    if (!walking) return;
    const held = new Set<string>();
    const apply = () => {
      const walk = { forward: 0, side: 0 };
      for (const k of held) {
        const [axis, v] = KEYS[k] as (typeof KEYS)[string];
        walk[axis] = Math.max(-1, Math.min(1, walk[axis] + v));
      }
      controls.current.walk = walk;
    };
    const set = (e: KeyboardEvent, on: boolean) => {
      if (!KEYS[e.code] || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      if (on) held.add(e.code);
      else held.delete(e.code);
      apply();
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    const blur = () => {
      held.clear();
      apply();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [walking]);

  const [hud, setHud] = useState({ far: 0, turn: 0, aimed: false });
  useEffect(() => {
    if (!walking) return;
    const timer = setInterval(() => {
      const l = live.current;
      const next = {
        far: Math.round(l.far),
        turn: Math.round(l.turn * 10) / 10,
        aimed: l.aimed !== null,
      };
      setHud((h) =>
        h.far === next.far && h.turn === next.turn && h.aimed === next.aimed ? h : next,
      );
    }, 80);
    return () => clearInterval(timer);
  }, [walking]);

  if (import.meta.env.DEV) {
    (window as unknown as { __quet?: unknown }).__quet = { live, controls };
  }
  const lit = found || hud.aimed;
  const corner = cn(
    "absolute size-10 transition-colors",
    lit ? "border-mint" : "border-card",
    found && "border-status-available",
  );
  return (
    <div className="absolute inset-0 select-none overflow-hidden bg-canvas text-ink [-webkit-touch-callout:none]">
      <div className="absolute inset-0">
        <Suspense fallback={null}>
          <ScanScene
            lot={lot}
            cars={cars}
            chosen={chosen}
            controls={controls}
            live={live}
            reading={walking && reading}
            effects={!touch}
            onRead={onRead}
            onReady={useCallback(() => setReady(true), [])}
            onError={onCamera}
          />
        </Suspense>
      </div>
      {walking ? <LookLayer controls={controls} /> : null}

      <div className="pointer-events-none absolute inset-0 pt-[max(0.75rem,calc(env(safe-area-inset-top)+var(--offline-gap,0px)))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]">
        <div className="relative h-full w-full">
          <div className="absolute top-0 left-0 flex max-w-full flex-col items-start gap-2">
            <div className="flex max-w-full items-center gap-2">
              <button type="button" aria-label={T.close} onClick={onClose} className={CIRCLE}>
                <Icon name="back" size={18} />
              </button>
              {walking ? (
                <p
                  className={cn(
                    HUD_CARD,
                    "m-0 flex min-h-touch min-w-0 items-center gap-2.5 rounded-pill px-4 py-1.5 font-semibold text-body-md leading-tight",
                  )}
                >
                  {chosen && !hud.aimed ? <Arrow turn={hud.turn} /> : null}
                  <span className="min-w-0">
                    {hud.aimed ? T.hint : T.walkTo(chosen)}
                    {chosen && !hud.aimed ? (
                      <span className="whitespace-nowrap num"> {hud.far} m</span>
                    ) : null}
                  </span>
                </p>
              ) : null}
            </div>
            {walking && touch && !hud.aimed ? (
              <p className={cn(HUD_CARD, "m-0 rounded-pill px-4 py-2 text-body-md leading-tight")}>
                {hint}
              </p>
            ) : null}
          </div>

          {walking ? (
            <div
              aria-hidden
              className="-translate-x-1/2 -translate-y-1/2 absolute top-1/2 left-1/2 aspect-square w-[min(62vw,52vh,300px)]"
            >
              <span className={cn(corner, "top-0 left-0 rounded-tl-2xl border-t-4 border-l-4")} />
              <span className={cn(corner, "top-0 right-0 rounded-tr-2xl border-t-4 border-r-4")} />
              <span
                className={cn(corner, "bottom-0 left-0 rounded-bl-2xl border-b-4 border-l-4")}
              />
              <span
                className={cn(corner, "right-0 bottom-0 rounded-br-2xl border-r-4 border-b-4")}
              />
            </div>
          ) : null}
          {walking && status ? (
            <p
              role="status"
              className={cn(
                HUD_CARD,
                "-translate-x-1/2 absolute top-[calc(50%+min(31vw,26vh,150px)+16px)] left-1/2 m-0 w-max max-w-[88%] px-4 py-2 text-center font-semibold text-body-md",
              )}
            >
              {status}
            </p>
          ) : null}
          {walking && touch ? (
            <div className="absolute bottom-0 left-0">
              <WalkPad
                label={D.walkPad}
                onWalk={(forward, side) => {
                  controls.current.walk = { forward, side };
                }}
              />
            </div>
          ) : null}
          {walking ? (
            <div className="absolute right-0 bottom-0 flex flex-col items-end gap-3">
              {touch ? null : (
                <KeyRows
                  rows={[
                    [["W", "A", "S", "D"], D.keys.walk],
                    [[D.keys.drag], D.keys.look],
                  ]}
                />
              )}
              <Button
                variant="ghost"
                size="md"
                className="pointer-events-auto bg-card"
                disabled={disabled}
                onClick={onEnterCode}
              >
                {T.enterCode}
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {walking ? null : (
        <div className="absolute inset-0 grid place-items-center bg-canvas/30 p-4">
          <div className={cn(HUD_CARD, "flex w-full max-w-[380px] flex-col gap-3 p-6")}>
            <h1 className="m-0 text-balance font-semibold text-title-dialog">
              {T.walkTitle(chosen, lot.name)}
            </h1>
            {status ? (
              <p role="status" className="m-0 text-pretty text-body-md">
                {status}
              </p>
            ) : null}
            <Button size="lg" disabled={!ready} onClick={go}>
              {ready ? T.walkStart : D.loading}
            </Button>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="md"
                className="flex-1"
                disabled={disabled}
                onClick={onEnterCode}
              >
                {T.enterCode}
              </Button>
              <Button variant="ghost" size="md" className="flex-1" onClick={onCamera}>
                {T.realCamera}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
