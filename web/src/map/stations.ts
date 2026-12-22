// Ghim Bãi xe trên bản đồ (DESIGN.md "Ghim bãi xe", mockups/app-flow.html).
// Người thuê: viên thuốc trắng viền mực, ô mực chữ "P", số xe sẵn sàng (0 thì chữ đỏ đậm).
// Quản trị: số đỗ trên sức chứa (mono) và tên bãi; bãi thiếu xe thì số nằm trên nền vàng.
// Dựng bằng DOM và textContent, không bao giờ đưa HTML từ dữ liệu vào.
import { MAP_TEXT } from "@/copy/map";
import type { DotMode } from "@/lib/vehicleDot";
import type { MapStation, StationBoard, StationTag } from "./types";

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

const TAG_TONE: Record<StationTag["tone"], string> = {
  bad: "bg-danger-strong text-card",
  warn: "bg-card text-ink ring-[1.5px] ring-warning ring-inset",
  plain: "bg-card text-ink ring-1 ring-ink-tertiary ring-inset",
};

/** Thẻ mã xe, bấm mở xe. */
export function vehicleTag(t: StationTag, onPick?: (vehicleId: string) => void): HTMLElement {
  const b = el(
    "button",
    `pointer-events-auto cursor-pointer whitespace-nowrap rounded-md px-2 py-1 font-body text-[13px] font-semibold leading-none num ${TAG_TONE[t.tone]}`,
    t.text,
  );
  b.type = "button";
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    onPick?.(t.vehicleId);
  });
  return b;
}

/** Ghim bãi của bản đồ đội xe: số to là số xe dùng được, dòng dưới là số xe cần; thẻ xe có việc ở dưới. */
export function stationBoardPin(
  b: StationBoard,
  onPick?: () => void,
  onPickVehicle?: (vehicleId: string) => void,
): HTMLElement {
  const root = el("div", "pointer-events-none flex select-none flex-col items-center gap-1.5");
  const card = el(
    "button",
    `pointer-events-auto inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-lg bg-card py-2 pr-3.5 pl-3 text-left hover:bg-mist ${b.worst ? "ring-2 ring-danger" : "ring-1 ring-line"}`,
  );
  card.type = "button";
  card.setAttribute("aria-label", MAP_TEXT.stationBoard(b.name, b.count, b.line));
  card.append(
    el(
      "span",
      `font-display-type text-[34px] leading-none num ${b.worst || (b.short && b.count === 0) ? "text-danger-strong" : "text-ink"}`,
      String(b.count),
    ),
  );
  const words = el("span", "flex flex-col gap-1 font-body text-[14px] leading-none");
  words.append(el("span", "font-semibold text-ink", b.name));
  if (b.line)
    words.append(
      el("span", `num ${b.short ? "text-danger-strong" : "text-ink-secondary"}`, b.line),
    );
  card.append(words);
  card.addEventListener("click", (e) => {
    e.stopPropagation();
    onPick?.();
  });
  root.append(card);
  if (b.tags.length) {
    const row = el("div", "flex max-w-[300px] flex-wrap justify-center gap-1");
    for (const t of b.tags) row.append(vehicleTag(t, onPickVehicle));
    root.append(row);
  }
  return root;
}

type Box = { x: number; y: number; w: number; h: number };

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Đặt các ghim quanh điểm bãi sao cho không đè nhau: thử trên, phải, trái, dưới; lấy chỗ đè ít nhất,
 * bằng nhau thì theo thứ tự đó. Trả về độ lệch của cạnh đáy giữa ghim so với điểm (neo `bottom`).
 */
export function placePins(
  pins: readonly { x: number; y: number; w: number; h: number; gap: number }[],
): [number, number][] {
  const placed: Box[] = [];
  return pins.map((p, i) => {
    const side = p.w / 2 + p.gap;
    const options: [number, number][] = [
      [0, -p.gap],
      [side, p.h / 2],
      [-side, p.h / 2],
      [0, p.h + p.gap],
    ];
    let best = options[0];
    let least = Number.POSITIVE_INFINITY;
    for (const o of options) {
      const box = { x: p.x + o[0] - p.w / 2 - 4, y: p.y + o[1] - p.h - 4, w: p.w + 8, h: p.h + 8 };
      let hit = 0;
      for (const b of placed) hit += overlap(box, b);
      // Không che điểm của bãi khác.
      pins.forEach((q, k) => {
        if (k !== i) hit += 4 * overlap(box, { x: q.x - 8, y: q.y - 8, w: 16, h: 16 });
      });
      if (hit < least) {
        least = hit;
        best = o;
      }
    }
    placed.push({ x: p.x + best[0] - p.w / 2, y: p.y + best[1] - p.h, w: p.w, h: p.h });
    return best;
  });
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
