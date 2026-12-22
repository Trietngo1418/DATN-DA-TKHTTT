// Kéo một xe trên bản đồ đội xe tới chỗ mới (22/12): nắm chấm xe hoặc thẻ mã xe, thả lên bảng số của một
// bãi thì xe vào bãi đó, thả lên mặt đường thì đứng đúng điểm thả. Chỉ dùng chuột; cảm ứng để kéo bản đồ.
import type { Map as MapLibre, MapMouseEvent } from "maplibre-gl";
import { nearestHit } from "./vehicles";

export type DropPlace = { stationId: string } | { lon: number; lat: number };

const START_PX = 6;

export function installVehicleDrag(
  map: MapLibre,
  opts: {
    /** Mã xe để hiện cạnh chuột; null: xe này không kéo được. */
    codeOf: (vehicleId: string) => string | null;
    onDrop: (vehicleId: string, to: DropPlace) => void;
  },
): () => void {
  const box = map.getCanvasContainer();
  let stop: (() => void) | null = null;
  let holding = false;

  const vehicleAt = (e: PointerEvent): string | null => {
    const tag = (e.target as Element).closest<HTMLElement>("[data-vehicle]");
    if (tag) return tag.dataset.vehicle ?? null;
    if (e.target !== map.getCanvas() || !map.getLayer("vehicle-hit")) return null;
    const r = box.getBoundingClientRect();
    const at = { x: e.clientX - r.left, y: e.clientY - r.top };
    const hits = map.queryRenderedFeatures([at.x, at.y], { layers: ["vehicle-hit"] }).map((f) => ({
      id: f.properties?.id,
      lngLat:
        f.geometry.type === "Point"
          ? ([f.geometry.coordinates[0], f.geometry.coordinates[1]] as [number, number])
          : null,
    }));
    return nearestHit(hits, at, (ll) => map.project(ll));
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || e.pointerType === "touch") return;
    const id = vehicleAt(e);
    const code = id && opts.codeOf(id);
    if (!id || !code) return;
    holding = true;
    const { clientX, clientY } = e;
    let ghost: HTMLElement | null = null;
    let lot: HTMLElement | null = null;
    const mark = (next: HTMLElement | null) => {
      if (next === lot) return;
      lot?.classList.remove("drop-lot");
      next?.classList.add("drop-lot");
      lot = next;
    };
    const move = (ev: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < START_PX) return;
        ghost = document.createElement("div");
        ghost.className =
          "pointer-events-none fixed top-0 left-0 z-50 flex flex-col items-center font-body";
        const text = document.createElement("span");
        text.className =
          "rounded-md bg-card px-2.5 py-1.5 font-semibold text-[15px] text-ink leading-none ring-2 ring-ink num";
        text.textContent = code;
        const pin = document.createElement("span");
        pin.className = "mt-1 size-3 rounded-full border-2 border-card bg-ink box-content";
        ghost.append(text, pin);
        document.body.append(ghost);
        document.documentElement.classList.add("dragging-car");
      }
      // Chấm mực dưới thẻ là đúng điểm thả.
      ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, calc(-100% + 8px))`;
      mark(
        document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-station]") ??
          null,
      );
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", esc, true);
      document.documentElement.classList.remove("dragging-car");
      mark(null);
      ghost?.remove();
      ghost = null;
      holding = false;
      stop = null;
    };
    const up = (ev: PointerEvent) => {
      const moved = ghost !== null;
      const station = lot?.dataset.station;
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      end();
      if (!moved) return;
      const swallow = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      if (station) opts.onDrop(id, { stationId: station });
      else if (under && box.contains(under)) {
        // Thả lên khung việc hay thanh công cụ thì coi như bỏ.
        const r = box.getBoundingClientRect();
        const p = map.unproject([ev.clientX - r.left, ev.clientY - r.top]);
        opts.onDrop(id, { lon: p.lng, lat: p.lat });
      }
    };
    const esc = (k: KeyboardEvent) => {
      if (k.key !== "Escape" || !ghost) return;
      k.stopPropagation();
      end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", esc, true);
    stop = end;
  };
  // Đang nắm xe thì bản đồ đứng yên.
  const hold = (e: MapMouseEvent) => {
    if (holding) e.preventDefault();
  };
  box.addEventListener("pointerdown", down, true);
  map.on("mousedown", hold);
  return () => {
    stop?.();
    box.removeEventListener("pointerdown", down, true);
    map.off("mousedown", hold);
  };
}
