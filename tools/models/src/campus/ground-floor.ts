// Tầng trệt của N1 và N2 ở tầm mắt người đi đường: chân tường đá, tấm ốp có ron, cửa thép, cửa cuốn, cửa chớp,
// ống thoát nước, cục nóng, đèn tường. Mặt sau và hai mặt bên N1 không có ảnh chụp gần: cách chia khoang suy từ
// hàng cột trong ảnh flycam, phần cửa kỹ thuật là phỏng theo nhà cùng loại.
import type { Part } from "../gltf.ts";
import {
  downpipe,
  GREY,
  glassDoor,
  glaze,
  type Kit,
  kitParts,
  louvre,
  newKit,
  panels,
  plinth,
  type Rect,
  rollerDoor,
  steelDoor,
  stoop,
  wallAc,
  wallBox,
  wallLight,
} from "./detail.ts";
import type { Frame } from "./kit.ts";
import { N1, planFrame } from "./n1.ts";
import { PX, planToScene } from "./plan.ts";

/** Cao độ mặt lát quanh nhà. */
const G = 0.14;

type Item = "door" | "door2" | "roller" | "vent" | "glass" | "ac" | "none";

/**
 * Một khoang tường trệt giữa hai trụ: tấm ốp nhô 10 cm trước mặt tường nên cửa đặt sát tường cũ nằm lõm lại.
 */
function bay(
  k: Kit,
  f: Frame,
  a: number,
  b: number,
  top: number,
  items: Item[],
  seed: number,
): void {
  const T = 0.11;
  const w = (b - a) / items.length;
  const cuts: Rect[] = [];
  const h0 = G + 0.5;
  items.forEach((kind, i) => {
    const xc = a + w * (i + 0.5);
    const size: Partial<Record<Item, [number, number, number]>> = {
      door: [0.52, G + 0.16, 2.2],
      door2: [0.95, G + 0.16, 2.3],
      glass: [Math.min(1.7, w * 0.4), G + 0.16, 2.65],
      roller: [Math.min(1.6, w * 0.42), G + 0.04, 2.75],
    };
    const s = size[kind];
    if (s) {
      const r: Rect = [xc - s[0], xc + s[0], s[1], s[1] + s[2]];
      cuts.push(r);
      // Khuôn đá quanh lỗ cửa: hai trụ và lanh tô, vát mép.
      const e = 0.12;
      k.stone.box(f, r[0] - e, r[0], G, r[3] + e, 0, T + 0.05, {
        b: 0.015,
        skip: "kd",
        c: GREY(0.5),
      });
      k.stone.box(f, r[1], r[1] + e, G, r[3] + e, 0, T + 0.05, {
        b: 0.015,
        skip: "kd",
        c: GREY(0.5),
      });
      k.stone.box(f, r[0], r[1], r[3], r[3] + e, 0, T + 0.05, {
        b: 0.015,
        skip: "klr",
        c: GREY(0.5),
      });
      if (kind === "roller") rollerDoor(k, f, r, 0.02, [0.55, 0.58, 0.6]);
      else if (kind === "glass") {
        const m = 0.8;
        glaze(k, f, [r[0], xc - m, r[2], r[3]], 0.03, { col: 0.8, ys: [r[2], r[2] + 2.15, r[3]] });
        glaze(k, f, [xc + m, r[1], r[2], r[3]], 0.03, { col: 0.8, ys: [r[2], r[2] + 2.15, r[3]] });
        glassDoor(k, f, [xc - m, xc + m, r[2], r[3]], 0.03, { transom: 0.5 });
      } else steelDoor(k, f, r, 0.02, [0.4, 0.44, 0.47], kind === "door2" ? 2 : 1);
      if (kind !== "roller") {
        const sf = f.shift(0, G, T);
        stoop(k, sf, r[0] - 0.3, r[1] + 0.3, 0.16, { n: 1, landing: 1.15, c: GREY(0.55) });
        // Mái hắt bê tông mỏng, mép vát, gờ nhỏ nước.
        k.wall.box(f, r[0] - 0.35, r[1] + 0.35, r[3] + 0.22, r[3] + 0.34, 0, 1.15, {
          b: 0.02,
          skip: "k",
        });
        k.wall.box(f, r[0] - 0.35, r[1] + 0.35, r[3] + 0.19, r[3] + 0.22, 1.05, 1.1, {
          b: 0,
          skip: "tk",
        });
        wallLight(k, f.shift(0, 0, T), r[1] + 0.42, G + 2.15);
        wallBox(k, f.shift(0, 0, T), [r[0] - 0.95, r[0] - 0.5, G + 1.05, G + 1.65], GREY(0.62));
      }
    } else if (kind === "vent") {
      const r: Rect = [xc - w * 0.32, xc + w * 0.32, top - 1.15, top - 0.4];
      cuts.push(r);
      louvre(k, f, r, 0.03, GREY(0.6), 0.1);
    } else if (kind === "ac") {
      wallAc(k, f.shift(0, 0, T), xc - 0.55, G + 1.75, { pipe: 1.2 });
      wallAc(k, f.shift(0, 0, T), xc + 0.55, G + 1.75);
    }
  });
  panels(k, f, [a, b, h0, top - 0.02], {
    w: 1.45,
    h: 0.88,
    t: 0.035,
    z: T - 0.035,
    cuts,
    vary: 0.05,
    seed,
    b: 0,
  });
  plinth(k, f, a, b, { y: G, h: 0.5, t: T + 0.035, cuts, c: GREY(0.33), w: 1.45 });
  // Gờ đá trên cùng đón bậu cửa sổ.
  k.stone.box(f, a, b, top - 0.02, top + 0.06, 0, T + 0.05, { b: 0.015, skip: "k", c: GREY(0.72) });
}

/** Chân trụ ốp đá, mép vát, cho trụ rộng 2w nhô tới zf. */
function pierFoot(k: Kit, f: Frame, x: number, w: number, zf: number): void {
  k.stone.box(f, x - w - 0.05, x + w + 0.05, G - 0.1, G + 0.62, -0.05, zf + 0.05, {
    b: 0.02,
    skip: "kd",
    c: GREY(0.33),
  });
}

export function groundFloors(): Part[] {
  const k1 = newKit();
  const k = newKit();
  // ---------- N1: mặt sau và hai mặt bên ----------
  const top = N1.y0 + 1.05 - 0.12;
  const W = N1.half;
  const D = N1.depth / 2;
  const back = planFrame([469.5, 78], [0, -1]);
  bay(k1, back, -W + 0.92, -5.64, top, ["vent", "ac", "door2", "vent", "none"], 11);
  bay(k1, back, 5.64, W - 0.92, top, ["none", "vent", "roller", "door", "ac", "vent"], 12);
  const west = planFrame([431.5, 101.5], [-1, 0]);
  bay(k1, west, -D + 0.92, -3.84, top, ["vent", "door", "vent"], 13);
  bay(k1, west, 3.84, D - 4.2, top, ["vent", "ac"], 14);
  bay(k1, west, D - 4.2, D, top, ["none"], 15);
  const east = planFrame([507.5, 101.5], [1, 0]);
  bay(k1, east, 3.84, D - 0.92, top, ["vent", "door2", "vent"], 16);
  bay(k1, east, -D + 4.2, -3.84, top, ["ac", "vent"], 17);
  bay(k1, east, -D, -D + 4.2, top, ["none"], 18);
  for (const [f, xs] of [
    [back, [-5.2, 0, 5.2, -W + 0.5, W - 0.5]],
    [west, [-3.4, 0, 3.4, -D + 0.5]],
    [east, [-3.4, 0, 3.4, D - 0.5]],
  ] as [Frame, number[]][]) {
    for (const x of xs) pierFoot(k1, f, x, Math.abs(x) > 6 ? 0.5 : 0.42, 0.38);
    // Ống thoát nước mái chạy trong góc trụ giữa.
    const m = Math.max(...xs.filter((x) => Math.abs(x) < 6));
    for (const s of [-1, 1])
      downpipe(k1.wall, f.shift(0, 0, 0.1), s * (m + 0.6), G, 33.5, GREY(0.86), 0.06);
  }
  // Mặt tiền: ốp đá chân các trụ và chân kính.
  const front = planFrame([469.5, 125], [0, 1]);
  for (const px of [7.2, 10.1, 13.0, 15.9, 18.8])
    for (const s of [-1, 1]) pierFoot(k1, front, px * s, 0.26, 0.12);

  // ---------- N2 ----------
  const edge = (ax: number, ay: number, bx: number, by: number, n: [number, number]) => ({
    f: planFrame([(ax + bx) / 2, (ay + by) / 2], n),
    h: (Math.hypot(bx - ax, by - ay) * PX) / 2,
  });
  const F = 4.2;
  for (const side of [-1, 1] as const) {
    const x = side < 0 ? 280 : 382;
    const { f, h } = edge(x, 202, x, 328, [side, 0]);
    // Lối vào giữa: khung cửa thật đặt trong lỗ lùi 0,6 m, bậc thềm rộng.
    glassDoor(k, f, [-1.7, 0, G + 0.05, 2.5], -0.42, { transom: 0 });
    glassDoor(k, f, [0, 1.7, G + 0.05, 2.5], -0.42, { transom: 0 });
    stoop(k, f.shift(0, G, 0), -3.7, 3.7, 0.06, { n: 1, landing: 1.6, c: GREY(0.5) });
    const door: Rect = [-3.4, 3.4, 0, 3.1];
    plinth(k, f, -h, h, { y: G, h: 0.46, t: 0.05, cuts: [door], c: GREY(0.36), w: 1.4 });
    // Gờ phân tầng.
    for (const [a, b] of [
      [-h, -4.75],
      [4.75, h],
    ])
      k.wall.box(f, a, b, F - 0.12, F + 0.06, -0.02, 0.1, { b: 0.02, skip: "k" });
    for (const s of [-1, 1]) {
      downpipe(k.wall, f, s * (h - 2.95), G, 20.5, GREY(0.84), 0.06);
      downpipe(k.wall, f, s * 5.35, G, 20.5, GREY(0.84), 0.06);
      for (const y of [F + 0.35, F * 2 + 0.35]) wallAc(k, f, s * (h - 3.75), y);
      wallLight(k, f, s * 3.75, 2.5);
    }
  }
  for (const [side, x0, x1] of [
    [-1, 280, 314.5],
    [1, 347, 382],
  ] as const)
    for (const ns of [-1, 1] as const) {
      const y = ns < 0 ? 202 : 328;
      const { f, h } = edge(x0, y, x1, y, [0, ns]);
      const [p, q] = [planToScene([x0, y]), planToScene([x1, y])];
      const out = f.r.x * (q[0] - p[0]) + f.r.z * (q[1] - p[1]) > 0 ? side : -side;
      plinth(k, f, -h, h, { y: G, h: 0.36, t: 0.05, c: GREY(0.36), w: 1.4 });
      k.wall.box(f, -h, h, F - 0.12, F + 0.06, -0.02, 0.1, { b: 0.02, skip: "k" });
      k.wall.box(f, -h, h, F * 4 - 0.12, F * 4 + 0.06, -0.02, 0.1, { b: 0.02, skip: "k" });
      const X = (v: number) => out * v;
      downpipe(k.wall, f, X(h - 2.75), G, 20.8, GREY(0.84), 0.06);
      downpipe(k.wall, f, X(-h + 0.5), G, 20.8, GREY(0.84), 0.06);
      for (let i = 0; i < 5; i++)
        wallAc(k, f, X(-h + 2.5), i * F + 0.55 + (i ? 0 : 0.3), { pipe: 0 });
      wallLight(k, f, X(-0.05 + 0.4), 2.9);
      wallBox(k, f, [X(-h + 4.4) - 0.3, X(-h + 4.4) + 0.3, 1.1, 1.9], GREY(0.66));
    }

  // Bóng tiếp xúc nướng chung với cả khối nhà trong `contactShade` của model.ts.
  const o = { ground: G, ao: false };
  return [...kitParts("n1_base", k1, o), ...kitParts("gd_base", k, o)];
}
