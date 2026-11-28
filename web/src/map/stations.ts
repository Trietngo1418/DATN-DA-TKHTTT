// Ghim Bãi xe trên bản đồ (DESIGN.md "Ghim bãi xe", mockups/app-flow.html).
// Người thuê: viên thuốc trắng viền mực, ô mực chữ "P", số xe sẵn sàng (0 thì chữ đỏ đậm).
// Quản trị: số đỗ trên sức chứa (mono) và tên bãi; bãi thiếu xe thì số nằm trên nền vàng.
// Dựng bằng DOM và textContent, không bao giờ đưa HTML từ dữ liệu vào.
import { MAP_TEXT } from "@/copy/map";
import type { DotMode } from "@/lib/vehicleDot";
import type { MapStation } from "./types";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function stationPinLabel(s: MapStation, mode: DotMode): string {
  return mode === "renter"
    ? MAP_TEXT.stationRenter(s.name, s.available)
    : MAP_TEXT.stationAdmin(s.name, s.parked, s.capacity);
}

/** Bãi thiếu xe (nền vàng): vận hành truyền `short`; không truyền thì coi là thiếu khi không còn xe. */
export function isShort(s: MapStation): boolean {
  return s.short ?? s.parked === 0;
}

/** Số xe sẵn sàng bằng 0 thì chữ đỏ đậm trên ghim người thuê. */
export function availableTone(s: MapStation): "danger" | "ink" {
  return s.available === 0 ? "danger" : "ink";
}

export function stationPin(s: MapStation, mode: DotMode): HTMLElement {
  const root = el(
    "div",
    "pointer-events-none inline-flex select-none items-center gap-1.5 rounded-full border-[1.2px] border-ink bg-card py-0.5 pr-2 pl-0.5",
  );
  root.setAttribute("role", "img");
  root.setAttribute("aria-label", stationPinLabel(s, mode));

  if (mode === "renter") {
    root.append(
      el(
        "span",
        "inline-flex size-[18px] items-center justify-center rounded-[5px] bg-ink font-body text-[11px] font-semibold leading-none text-card",
        "P",
      ),
      el(
        "span",
        `font-body text-[12px] font-semibold leading-none num ${availableTone(s) === "danger" ? "text-danger-strong" : "text-ink"}`,
        String(s.available),
      ),
    );
    return root;
  }

  const short = isShort(s);
  root.className = root.className.replace("pl-0.5", "pl-1");
  root.append(
    el(
      "span",
      `rounded-full px-1.5 py-0.5 font-mono text-label-mono-sm leading-none num ${short ? "bg-yellow text-ink" : "text-ink"}`,
      `${s.parked}/${s.capacity}`,
    ),
    el("span", "font-display-type text-[13px] uppercase leading-none text-ink", s.name),
  );
  return root;
}
