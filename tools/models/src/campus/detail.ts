// Chi tiết tầng trệt nhìn từ mặt đường, dùng chung cho nhà Cơ sở N, nhà thấp hai đầu cầu và ký túc xá: tấm ốp có
// ron, chân tường đá, cửa sổ lõm khung thật, cửa đi, cửa cuốn, cửa chớp, ống thoát nước, cục nóng, đèn tường.
// Mọi hàm viết vào một bộ lưới theo vật liệu (`Kit`), tọa độ theo khung mặt tường (x phải, y lên, z ra ngoài).
import type { Part, PbrMaterial } from "../gltf.ts";
import {
  bakeAo,
  cutLines,
  type Frame,
  fbm,
  hash,
  Mb,
  Occluder,
  type Rgb,
  refine,
  tint,
} from "./kit.ts";
import { ALU, DARK, GLASS, mat, steps, WHITE_PAINT } from "./n1.ts";
import { concrete } from "./tex.ts";

export type Kit = {
  /** Tường sơn, tấm ốp (nhân màu đỉnh). */
  wall: Mb;
  /** Mảng tường rộng: chia nhỏ khi nướng bóng rồi gộp vào `wall`. */
  plain: Mb;
  /** Đá hoặc bê tông: chân tường, bậc, bậu cửa. */
  stone: Mb;
  /** Khung nhôm sẫm, lòng tối. */
  dark: Mb;
  /** Nhôm và thép sáng. */
  alu: Mb;
  /** Ô kính, mỗi ô một mặt phẳng UV 0–1. */
  glass: Mb;
};

/** Tên `k-stone` để lớp vân đá của trang mở đầu nhận ra (web/src/three/modau/look.tsx). */
export const STONE: PbrMaterial = {
  ...mat("k-stone", "#f2efe8", 0.76),
  map: concrete("tex-stone-trim"),
};

export const newKit = (): Kit => ({
  wall: new Mb(),
  plain: new Mb(),
  stone: new Mb(),
  dark: new Mb(),
  alu: new Mb(),
  glass: new Mb(),
});

export const GREY = (k: number): Rgb => [k, k, k * 1.01];
/** Kính nhìn từ ngoài vào ban ngày: xanh xám sẫm, lệch sắc theo ô. */
export const DAY_GLASS: Rgb = [0.27, 0.35, 0.4];

export type Rect = [number, number, number, number]; // x0, x1, y0, y1

/** Bỏ các ô chữ nhật `cuts` khỏi danh sách ô `rs`. */
export function minus(rs: Rect[], cuts: Rect[]): Rect[] {
  let out = rs;
  for (const [cx0, cx1, cy0, cy1] of cuts) {
    const next: Rect[] = [];
    for (const [x0, x1, y0, y1] of out) {
      if (cx0 >= x1 - 1e-4 || cx1 <= x0 + 1e-4 || cy0 >= y1 - 1e-4 || cy1 <= y0 + 1e-4) {
        next.push([x0, x1, y0, y1]);
        continue;
      }
      const a = Math.max(x0, cx0);
      const b = Math.min(x1, cx1);
      if (cx0 > x0 + 0.02) next.push([x0, a, y0, y1]);
      if (cx1 < x1 - 0.02) next.push([b, x1, y0, y1]);
      if (cy0 > y0 + 0.02) next.push([a, b, y0, Math.max(y0, cy0)]);
      if (cy1 < y1 - 0.02) next.push([a, b, Math.min(y1, cy1), y1]);
    }
    out = next;
  }
  return out;
}

/** Tấm ốp phẳng nhô `t` trên mặt tường, ron hở `gap` nhìn thấy nền sẫm, mép tấm vát. */
export function panels(
  k: Kit,
  f: Frame,
  area: Rect,
  o: {
    w: number;
    h: number;
    t?: number;
    z?: number;
    gap?: number;
    cuts?: Rect[];
    c?: Rgb;
    vary?: number;
    seed?: number;
    /** Hàng lẻ lệch nửa tấm. */
    brick?: boolean;
    into?: Mb;
    backing?: boolean;
    /** Mép vát của tấm (m); 0 cho tấm ở cao, nhìn xa. */
    b?: number;
  },
): void {
  const [ax0, ax1, ay0, ay1] = area;
  const t = o.t ?? 0.03;
  const z = o.z ?? 0;
  const g = (o.gap ?? 0.014) / 2;
  const c = o.c ?? [1, 1, 1];
  const mb = o.into ?? k.wall;
  const ys = steps(ay0, ay1, o.h);
  if (o.backing !== false)
    for (const [x0, x1, y0, y1] of minus([area], o.cuts ?? []))
      k.dark.face(f, x0, x1, y0, y1, z + 0.004);
  for (let j = 0; j + 1 < ys.length; j++) {
    const xs = steps(ax0, ax1, o.w);
    const w = xs[1] - xs[0];
    const row = o.brick && j % 2 ? [ax0, ...xs.slice(0, -1).map((x) => x + w / 2), ax1] : xs;
    for (let i = 0; i + 1 < row.length; i++)
      for (const [x0, x1, y0, y1] of minus(
        [[row[i], row[i + 1], ys[j], ys[j + 1]]],
        o.cuts ?? [],
      )) {
        if (x1 - x0 < 0.05 || y1 - y0 < 0.05) continue;
        const v = 1 - (o.vary ?? 0.05) * hash(i, j, (o.seed ?? 3) + Math.round(x0 * 7));
        mb.box(f, x0 + g, x1 - g, y0 + g, y1 - g, z, z + t, {
          b: o.b ?? 0.008,
          skip: "k",
          c: [c[0] * v, c[1] * v, c[2] * v],
        });
      }
  }
}

/** Tường phẳng có lỗ, chia tại mép lỗ. */
export function plainWall(mb: Mb, f: Frame, area: Rect, cuts: Rect[], c?: Rgb, uv = 1): void {
  const xs = cutLines(
    cuts.flatMap((q) => [q[0], q[1]]),
    area[0],
    area[1],
  );
  const ys = cutLines(
    cuts.flatMap((q) => [q[2], q[3]]),
    area[2],
    area[3],
  );
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < ys.length; j++) {
      const x = (xs[i] + xs[i + 1]) / 2;
      const y = (ys[j] + ys[j + 1]) / 2;
      if (cuts.some((q) => x > q[0] && x < q[1] && y > q[2] && y < q[3])) continue;
      mb.face(f, xs[i], xs[i + 1], ys[j], ys[j + 1], 0, { c, uv });
    }
}

/** Bốn má của một lỗ tường, sâu `d`. */
export function reveal(mb: Mb, f: Frame, [x0, x1, y0, y1]: Rect, d: number, c?: Rgb): void {
  const p = f.pt.bind(f);
  mb.quad(p(x0, y0, 0), p(x1, y0, 0), p(x1, y0, -d), p(x0, y0, -d), { n: [0, 1, 0], c });
  mb.quad(p(x0, y1, -d), p(x1, y1, -d), p(x1, y1, 0), p(x0, y1, 0), { n: [0, -1, 0], c });
  mb.quad(p(x0, y0, 0), p(x0, y0, -d), p(x0, y1, -d), p(x0, y1, 0), { c });
  mb.quad(p(x1, y0, -d), p(x1, y0, 0), p(x1, y1, 0), p(x1, y1, -d), { c });
}

/** Một ô kính phẳng UV 0–1, nghiêng lệch rất nhẹ để phản chiếu gãy theo ô. */
export function pane(
  k: Kit,
  f: Frame,
  [x0, x1, y0, y1]: Rect,
  z: number,
  c: Rgb = DAY_GLASS,
  into: Mb = k.glass,
): void {
  const i = Math.round((f.o.x + x0) * 20);
  const j = Math.round((f.o.z + y0) * 20);
  const v = 0.78 + 0.44 * hash(i, j, 5);
  into.quad(f.pt(x0, y0, z), f.pt(x1, y0, z), f.pt(x1, y1, z), f.pt(x0, y1, z), {
    n: f.dir((hash(i, j, 1) - 0.5) * 0.02, (hash(i, j, 2) - 0.5) * 0.016, 1),
    c: [c[0] * v, c[1] * v, c[2] * v],
  });
}

export type Glaze = {
  /** Các đường chia đứng và ngang (tính theo khung tường); mặc định chia đều theo `col`, `row`. */
  xs?: number[];
  ys?: number[];
  col?: number;
  /** Bề rộng đố giữa và khung ngoài, độ dày khung. */
  w?: number;
  edge?: number;
  t?: number;
  c?: Rgb;
  /** Lưới nhận khung (mặc định nhôm sẫm). */
  into?: Mb;
  frame?: Rgb;
  /** Lưới nhận ô kính (mặc định kính đục phản chiếu của bộ). */
  pane?: Mb;
  /** Ô mở: khung cánh dày thêm (chỉ số cột, hàng). */
  sash?: (i: number, j: number) => boolean;
  b?: number;
};

/** Ô kính có khung thật tại độ sâu `z` (mặt kính): khung ngoài, đố, cánh mở. */
export function glaze(k: Kit, f: Frame, r: Rect, z: number, o: Glaze = {}): void {
  const [x0, x1, y0, y1] = r;
  const mb = o.into ?? k.dark;
  const w = o.w ?? 0.045;
  const e = o.edge ?? 0.055;
  const t = o.t ?? 0.07;
  const c = o.frame;
  const b = o.b ?? 0.008;
  const xs = o.xs ?? steps(x0, x1, o.col ?? 1.1);
  const ys = o.ys ?? [y0, y1];
  const z0 = z - 0.02;
  const z1 = z + t;
  // Khung ngoài.
  mb.box(f, x0, x1, y0, y0 + e, z0, z1, { b, skip: "klrd", c });
  mb.box(f, x0, x1, y1 - e, y1, z0, z1, { b, skip: "klrt", c });
  mb.box(f, x0, x0 + e, y0 + e, y1 - e, z0, z1, { b, skip: "ktdl", c });
  mb.box(f, x1 - e, x1, y0 + e, y1 - e, z0, z1, { b, skip: "ktdr", c });
  for (const x of xs.slice(1, -1))
    mb.box(f, x - w / 2, x + w / 2, y0 + e, y1 - e, z0, z1 - 0.008, { b, skip: "ktd", c });
  for (const y of ys.slice(1, -1))
    mb.box(f, x0 + e, x1 - e, y - w / 2, y + w / 2, z0, z1 - 0.012, { b, skip: "klr", c });
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < ys.length; j++) {
      const q: Rect = [
        xs[i] + (i ? w / 2 : e),
        xs[i + 1] - (i + 2 < xs.length ? w / 2 : e),
        ys[j] + (j ? w / 2 : e),
        ys[j + 1] - (j + 2 < ys.length ? w / 2 : e),
      ];
      pane(k, f, q, z, o.c, o.pane);
      if (o.sash?.(i, j)) {
        const s = 0.045;
        const zs = z1 + 0.012;
        mb.box(f, q[0], q[1], q[2], q[2] + s, z, zs, { b, skip: "k", c });
        mb.box(f, q[0], q[1], q[3] - s, q[3], z, zs, { b, skip: "k", c });
        mb.box(f, q[0], q[0] + s, q[2] + s, q[3] - s, z, zs, { b, skip: "ktd", c });
        mb.box(f, q[1] - s, q[1], q[2] + s, q[3] - s, z, zs, { b, skip: "ktd", c });
        // Tay nắm nhỏ.
        const xh = q[1] - s / 2;
        const yh = (q[2] + q[3]) / 2;
        k.alu.box(f, xh - 0.012, xh + 0.012, yh - 0.06, yh + 0.06, zs, zs + 0.03, {
          b: 0.005,
          skip: "k",
        });
      }
    }
}

/** Cửa sổ lõm trong tường: má, khung kính, bậu đá nhô có vát, gờ mưa trên. Lỗ tường do người gọi chừa. */
export function windowIn(
  k: Kit,
  f: Frame,
  r: Rect,
  o: Glaze & { d?: number; sill?: boolean; hood?: number; wall?: Rgb; bars?: boolean } = {},
): void {
  const d = o.d ?? 0.16;
  const [x0, x1, y0, y1] = r;
  reveal(k.wall, f, r, d, o.wall);
  glaze(k, f, r, -d, o);
  if (o.sill !== false)
    k.stone.box(f, x0 - 0.07, x1 + 0.07, y0 - 0.07, y0 + 0.012, -d + 0.05, 0.075, {
      b: 0.012,
      skip: "k",
      c: GREY(0.72),
    });
  if (o.hood)
    k.wall.box(f, x0 - 0.12, x1 + 0.12, y1 + 0.08, y1 + 0.17, -0.01, o.hood, {
      b: 0.015,
      skip: "k",
      c: o.wall,
    });
  if (o.bars) {
    // Song sắt bảo vệ: thanh đứng tròn mỗi 11 cm, ba thanh ngang dẹt.
    const n = Math.max(2, Math.round((x1 - x0) / 0.115));
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      k.dark.rod(f.pt(x, y0 + 0.01, -0.035), f.pt(x, y1 - 0.01, -0.035), 0.007, 5);
    }
    for (const t of [0.08, 0.5, 0.92]) {
      const y = y0 + (y1 - y0) * t;
      k.dark.box(f, x0, x1, y - 0.014, y + 0.014, -0.042, -0.028, { b: 0, skip: "lr" });
    }
  }
}

/** Cửa kính khung nhôm mở hai cánh (hoặc một): đố đứng dày, đố chân cao, tay nắm ống inox, ngưỡng, ô thoáng. */
export function glassDoor(
  k: Kit,
  f: Frame,
  r: Rect,
  z: number,
  o: { leaves?: number; transom?: number; c?: Rgb; frame?: Rgb; into?: Mb; pane?: Mb } = {},
): void {
  const [x0, x1, y0, y1] = r;
  const mb = o.into ?? k.dark;
  const c = o.frame;
  const n = o.leaves ?? 2;
  const top = o.transom ? y1 - o.transom : y1 - 0.06;
  const e = 0.06;
  mb.box(f, x0, x0 + e, y0, y1, z - 0.03, z + 0.09, { b: 0.008, skip: "kl", c });
  mb.box(f, x1 - e, x1, y0, y1, z - 0.03, z + 0.09, { b: 0.008, skip: "kr", c });
  mb.box(f, x0 + e, x1 - e, y1 - e, y1, z - 0.03, z + 0.09, { b: 0.008, skip: "klrt", c });
  if (o.transom) {
    mb.box(f, x0 + e, x1 - e, top - 0.03, top + 0.05, z - 0.03, z + 0.1, {
      b: 0.008,
      skip: "klr",
      c,
    });
    pane(k, f, [x0 + e, x1 - e, top + 0.05, y1 - e], z, o.c, o.pane);
  }
  k.alu.box(f, x0, x1, y0 - 0.005, y0 + 0.018, z - 0.08, z + 0.14, { b: 0.006, skip: "kd" });
  const w = (x1 - x0 - e * 2) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + e + w * i + 0.006;
    const b = a + w - 0.012;
    const s = 0.07;
    const [t0, t1] = [y0 + 0.025, top - 0.035];
    mb.box(f, a, a + s, t0, t1, z - 0.02, z + 0.045, { b: 0.008, skip: "k", c });
    mb.box(f, b - s, b, t0, t1, z - 0.02, z + 0.045, { b: 0.008, skip: "k", c });
    mb.box(f, a + s, b - s, t0, t0 + 0.2, z - 0.02, z + 0.04, { b: 0.008, skip: "klr", c });
    mb.box(f, a + s, b - s, t1 - 0.08, t1, z - 0.02, z + 0.04, { b: 0.008, skip: "klr", c });
    pane(k, f, [a + s, b - s, t0 + 0.2, t1 - 0.08], z, o.c, o.pane);
    // Tay nắm ống dài phía mép giữa.
    const xh = (n === 1 ? true : i % 2 === 0) ? b - s / 2 : a + s / 2;
    const yh = y0 + 1.05;
    k.alu.rod(f.pt(xh, yh - 0.3, z + 0.105), f.pt(xh, yh + 0.3, z + 0.105), 0.015, 8);
    for (const dy of [-0.22, 0.22])
      k.alu.rod(f.pt(xh, yh + dy, z + 0.04), f.pt(xh, yh + dy, z + 0.105), 0.009, 6);
  }
}

/** Cửa thép sơn: khuôn, cánh có ô chớp dưới, tay gạt, bản lề. */
export function steelDoor(
  k: Kit,
  f: Frame,
  r: Rect,
  z: number,
  c: Rgb = [0.42, 0.45, 0.47],
  leaves = 1,
): void {
  const [x0, x1, y0, y1] = r;
  const e = 0.07;
  k.wall.box(f, x0, x0 + e, y0, y1, z - 0.02, z + 0.1, { b: 0.01, skip: "kl", c });
  k.wall.box(f, x1 - e, x1, y0, y1, z - 0.02, z + 0.1, { b: 0.01, skip: "kr", c });
  k.wall.box(f, x0 + e, x1 - e, y1 - e, y1, z - 0.02, z + 0.1, { b: 0.01, skip: "klrt", c });
  const w = (x1 - x0 - 2 * e) / leaves;
  k.dark.face(f, x0, x1, y0, y1, z - 0.01);
  for (let i = 0; i < leaves; i++) {
    const a = x0 + e + w * i + 0.006;
    const b = a + w - 0.012;
    k.wall.box(f, a, b, y0 + 0.02, y1 - e - 0.006, z, z + 0.05, { b: 0.008, skip: "k", c });
    // Hai ô chìm: gờ nổi quanh ô chớp dưới.
    louvre(
      k,
      f,
      [a + 0.14, b - 0.14, y0 + 0.2, y0 + 0.62],
      z + 0.052,
      [c[0] * 0.85, c[1] * 0.85, c[2] * 0.85],
      0.07,
    );
    const xh = i % 2 === 0 && leaves > 1 ? b - 0.06 : leaves > 1 ? a + 0.06 : b - 0.08;
    const dir = xh > (a + b) / 2 ? -1 : 1;
    k.alu.box(f, xh - 0.022, xh + 0.022, y0 + 0.95, y0 + 1.12, z + 0.05, z + 0.058, {
      b: 0.003,
      skip: "k",
    });
    k.alu.rod(f.pt(xh, y0 + 1.06, z + 0.05), f.pt(xh, y0 + 1.06, z + 0.1), 0.01, 6);
    k.alu.rod(f.pt(xh, y0 + 1.06, z + 0.1), f.pt(xh + dir * 0.12, y0 + 1.06, z + 0.1), 0.01, 6);
  }
}

/** Ô chớp nhôm: khung vát và lá nghiêng. */
export function louvre(
  k: Kit,
  f: Frame,
  [x0, x1, y0, y1]: Rect,
  z: number,
  c: Rgb = GREY(0.55),
  pitch = 0.11,
): void {
  const e = 0.035;
  k.dark.face(f, x0, x1, y0, y1, z);
  k.wall.box(f, x0, x1, y0, y0 + e, z - 0.01, z + 0.045, { b: 0.006, skip: "k", c });
  k.wall.box(f, x0, x1, y1 - e, y1, z - 0.01, z + 0.045, { b: 0.006, skip: "k", c });
  k.wall.box(f, x0, x0 + e, y0 + e, y1 - e, z - 0.01, z + 0.045, { b: 0.006, skip: "ktd", c });
  k.wall.box(f, x1 - e, x1, y0 + e, y1 - e, z - 0.01, z + 0.045, { b: 0.006, skip: "ktd", c });
  const n = Math.max(2, Math.round((y1 - y0 - 2 * e) / pitch));
  const h = (y1 - y0 - 2 * e) / n;
  for (let i = 0; i < n; i++) {
    const y = y0 + e + h * i;
    k.wall.quad(
      f.pt(x0 + e, y, z + 0.036),
      f.pt(x1 - e, y, z + 0.036),
      f.pt(x1 - e, y + h * 0.94, z + 0.008),
      f.pt(x0 + e, y + h * 0.94, z + 0.008),
      { c },
    );
  }
}

/** Cửa cuốn: lá thép gợn 9 cm, ray hai bên, hộp cuốn, thanh đáy. */
export function rollerDoor(
  k: Kit,
  f: Frame,
  [x0, x1, y0, y1]: Rect,
  z: number,
  c: Rgb = [0.62, 0.65, 0.68],
): void {
  const n = Math.max(3, Math.round((y1 - y0 - 0.12) / 0.09));
  const h = (y1 - y0 - 0.12) / n;
  for (let i = 0; i < n; i++) {
    const y = y0 + 0.12 + h * i;
    const p = (q: number, zz: number, x: number) => f.pt(x, y + h * q, z + zz);
    const v = 0.94 + 0.06 * hash(i, 3, 8);
    const cc: Rgb = [c[0] * v, c[1] * v, c[2] * v];
    k.wall.quad(p(0, 0, x0), p(0, 0, x1), p(0.3, 0.018, x1), p(0.3, 0.018, x0), { c: cc });
    k.wall.quad(p(0.3, 0.018, x0), p(0.3, 0.018, x1), p(0.8, 0.018, x1), p(0.8, 0.018, x0), {
      c: cc,
    });
    k.wall.quad(p(0.8, 0.018, x0), p(0.8, 0.018, x1), p(1, 0, x1), p(1, 0, x0), {
      c: [cc[0] * 0.8, cc[1] * 0.8, cc[2] * 0.8],
    });
  }
  k.wall.box(f, x0, x1, y0, y0 + 0.12, z - 0.01, z + 0.05, {
    b: 0.01,
    skip: "klr",
    c: [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8],
  });
  for (const [a, b] of [
    [x0 - 0.02, x0 + 0.07],
    [x1 - 0.07, x1 + 0.02],
  ])
    k.wall.box(f, a, b, y0, y1, z - 0.02, z + 0.08, {
      b: 0.01,
      skip: "k",
      c: [c[0] * 0.75, c[1] * 0.75, c[2] * 0.76],
    });
  k.alu.box(
    f,
    (x0 + x1) / 2 - 0.09,
    (x0 + x1) / 2 + 0.09,
    y0 + 0.05,
    y0 + 0.08,
    z + 0.05,
    z + 0.075,
    { b: 0.006, skip: "k" },
  );
}

/** Ống thoát nước mưa D110: phễu, đai, khớp nối, cút xả ra rãnh. */
export function downpipe(
  mb: Mb,
  f: Frame,
  x: number,
  y0: number,
  y1: number,
  c: Rgb = GREY(0.82),
  r = 0.055,
): void {
  const z = r + 0.045;
  mb.rod(f.pt(x, y0 + 0.16, z), f.pt(x, y1, z), r, 8, c);
  mb.rod(f.pt(x, y0 + 0.17, z), f.pt(x, y0 + 0.05, z + 0.11), r, 8, c);
  mb.rod(f.pt(x, y0 + 0.24, z), f.pt(x, y0 + 0.14, z), r * 1.14, 8, c);
  const N = 7;
  for (let y = y0 + 1.1; y < Math.min(y1 - 0.2, y0 + 8); y += 1.9) {
    mb.rod(f.pt(x, y - 0.018, z), f.pt(x, y + 0.018, z), r * 1.22, N, [
      c[0] * 0.8,
      c[1] * 0.8,
      c[2] * 0.8,
    ]);
    mb.box(f, x - 0.018, x + 0.018, y - 0.018, y + 0.018, 0, z, { b: 0, skip: "kf", c });
  }
  for (let y = y0 + 2.8; y < Math.min(y1 - 0.3, y0 + 12); y += 3.8)
    mb.rod(f.pt(x, y - 0.05, z), f.pt(x, y + 0.05, z), r * 1.14, N, c);
}

/** Cục nóng máy lạnh treo tường trên hai ke thép, lưới quạt tròn, ống đồng bọc xuống tường. */
export function wallAc(k: Kit, f: Frame, x: number, y: number, o: { pipe?: number } = {}): void {
  const [w, h, d] = [0.84, 0.58, 0.3];
  const z = 0.1;
  k.wall.box(f, x - w / 2, x + w / 2, y, y + h, z, z + d, { b: 0.022, c: [0.86, 0.86, 0.84] });
  const cx = x - 0.13;
  const cy = y + h / 2;
  const zf = z + d;
  // Vòng quạt: vành, lòng tối, nan tròn đồng tâm và nan chữ thập.
  k.dark.rod(f.pt(cx, cy, zf), f.pt(cx, cy, zf + 0.004), 0.235, 3, [1, 1, 1], 0.235);
  fan(k.dark, f, cx, cy, zf + 0.004, 0.235);
  for (const rr of [0.24, 0.13]) ring(k.wall, f, cx, cy, zf + 0.012, rr, 0.007, [0.8, 0.8, 0.79]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + 0.4;
    const [dx, dy] = [Math.cos(a) * 0.24, Math.sin(a) * 0.24];
    k.wall.rod(
      f.pt(cx - dx, cy - dy, zf + 0.012),
      f.pt(cx + dx, cy + dy, zf + 0.012),
      0.005,
      4,
      [0.8, 0.8, 0.79],
    );
  }
  // Rãnh gió và nắp van bên phải.
  k.dark.box(f, x + 0.17, x + 0.175, y + 0.05, y + h - 0.05, zf - 0.002, zf + 0.002, {
    b: 0,
    skip: "k",
  });
  k.wall.box(f, x + w / 2, x + w / 2 + 0.05, y + 0.08, y + 0.3, z + 0.05, z + 0.2, {
    b: 0.012,
    skip: "l",
    c: [0.78, 0.78, 0.77],
  });
  for (const s of [-1, 1]) {
    const bx = x + s * 0.28;
    k.dark.box(f, bx - 0.02, bx + 0.02, y - 0.045, y, 0, z + d + 0.02, { b: 0, skip: "k" });
    k.dark.box(f, bx - 0.02, bx + 0.02, y - 0.38, y - 0.04, 0, 0.03, { b: 0, skip: "k" });
    k.dark.rod(f.pt(bx, y - 0.34, 0.02), f.pt(bx, y - 0.05, z + d - 0.04), 0.012, 5);
  }
  if (o.pipe) {
    const px = x + w / 2 + 0.09;
    k.wall.rod(
      f.pt(x + w / 2 + 0.03, y + 0.16, z + 0.12),
      f.pt(px, y + 0.1, 0.05),
      0.022,
      6,
      GREY(0.86),
    );
    k.wall.rod(f.pt(px, y + 0.11, 0.05), f.pt(px, y - o.pipe, 0.05), 0.022, 6, GREY(0.86));
  }
}

/** Mặt tròn đặc quay ra ngoài. */
export function fan(
  mb: Mb,
  f: Frame,
  x: number,
  y: number,
  z: number,
  r: number,
  c?: Rgb,
  seg = 12,
): void {
  const n = f.dir(0, 0, 1);
  const o = mb.v(f.pt(x, y, z), n, [0.5, 0.5], c);
  const ids = Array.from({ length: seg }, (_, i) => {
    const a = (i / seg) * Math.PI * 2;
    return mb.v(
      f.pt(x + Math.cos(a) * r, y + Math.sin(a) * r, z),
      n,
      [0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2],
      c,
    );
  });
  for (let i = 0; i < seg; i++) mb.i.push(o, ids[i], ids[(i + 1) % seg]);
}

/** Vành tròn dẹt quay ra ngoài. */
export function ring(
  mb: Mb,
  f: Frame,
  x: number,
  y: number,
  z: number,
  r: number,
  w: number,
  c?: Rgb,
  seg = 12,
): void {
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const b = ((i + 1) / seg) * Math.PI * 2;
    const p = (t: number, q: number) => f.pt(x + Math.cos(t) * q, y + Math.sin(t) * q, z);
    mb.quad(p(a, r - w), p(a, r + w), p(b, r + w), p(b, r - w), { n: f.dir(0, 0, 1), c });
  }
}

/** Đèn hắt tường: hộp nhôm vát, mặt kính mờ trên dưới. */
export function wallLight(k: Kit, f: Frame, x: number, y: number): void {
  k.dark.box(f, x - 0.055, x + 0.055, y - 0.14, y + 0.14, 0.03, 0.13, { b: 0.01, skip: "k" });
  k.dark.box(f, x - 0.035, x + 0.035, y - 0.05, y + 0.05, 0, 0.04, { b: 0, skip: "k" });
}

/** Tủ điện, họng chờ: hộp thép sơn có khe cánh. */
export function wallBox(
  k: Kit,
  f: Frame,
  [x0, x1, y0, y1]: Rect,
  c: Rgb = [0.6, 0.62, 0.62],
  d = 0.16,
): void {
  k.wall.box(f, x0, x1, y0, y1, 0, d, { b: 0.012, skip: "k", c });
  k.wall.box(f, x0 + 0.03, x1 - 0.03, y0 + 0.03, y1 - 0.03, d, d + 0.012, {
    b: 0.005,
    skip: "k",
    c,
  });
  k.dark.box(
    f,
    x1 - 0.09,
    x1 - 0.065,
    (y0 + y1) / 2 - 0.04,
    (y0 + y1) / 2 + 0.04,
    d + 0.012,
    d + 0.03,
    { b: 0, skip: "k" },
  );
}

/** Chân tường: đá ốp từng tấm dày `t`, cao `h`, mép trên vát rộng. */
export function plinth(
  k: Kit,
  f: Frame,
  x0: number,
  x1: number,
  o: { h?: number; t?: number; c?: Rgb; cuts?: Rect[]; w?: number; y?: number } = {},
): void {
  const h = o.h ?? 0.45;
  const t = o.t ?? 0.05;
  const y = o.y ?? 0;
  const c = o.c ?? GREY(0.42);
  const xs = steps(x0, x1, o.w ?? 1.2);
  for (let i = 0; i + 1 < xs.length; i++)
    for (const [a, b] of minus(
      [[xs[i], xs[i + 1], y, y + h]],
      (o.cuts ?? [])
        .filter((q) => q[2] < y + h && q[3] > y)
        .map((q) => [q[0], q[1], y - 1, y + 9] as Rect),
    )) {
      const v = 0.92 + 0.12 * hash(i, 2, Math.round(x0 * 3));
      k.stone.box(f, a + 0.004, b - 0.004, y - 0.1, y + h, -0.02, t, {
        b: 0.014,
        skip: "kd",
        c: [c[0] * v, c[1] * v, c[2] * v],
      });
    }
}

/** Bậc cửa: `n` bậc đá có mũi bậc, phủ trước cửa rộng `x0..x1`, mặt trên ở `top`. */
export function stoop(
  k: Kit,
  f: Frame,
  x0: number,
  x1: number,
  top: number,
  o: { n?: number; depth?: number; c?: Rgb; landing?: number } = {},
): void {
  const n = o.n ?? Math.max(1, Math.round(top / 0.16));
  const r = top / n;
  const d = o.depth ?? 0.32;
  const L = o.landing ?? 0.9;
  const c = o.c ?? GREY(0.62);
  for (let i = 0; i < n; i++) {
    const z1 = L + d * (n - 1 - i);
    const y1 = r * (i + 1);
    k.stone.box(f, x0, x1, i ? y1 - r : -0.1, y1 - 0.035, 0, z1 - 0.02, {
      b: 0,
      skip: "ktd",
      c: [c[0] * 0.86, c[1] * 0.86, c[2] * 0.86],
    });
    k.stone.box(f, x0 - 0.015, x1 + 0.015, y1 - 0.035, y1, 0, z1, { b: 0.008, skip: "k", c });
  }
}

/** Trạng thái hoàn thiện: chia nhỏ mảng tường, nướng bóng tiếp xúc, thêm vệt ố nhẹ ở chân tường. */
export function kitParts(
  prefix: string,
  k: Kit,
  o: {
    ground?: number | null;
    occ?: Occluder;
    far?: number;
    limit?: number;
    dirt?: boolean;
    ao?: boolean /** Nhân UV của tường (vân lặp thưa hơn). */;
    uv?: number;
    wall?: PbrMaterial;
    stone?: PbrMaterial;
  } = {},
): Part[] {
  const ground = o.ground === undefined ? 0 : o.ground;
  const wide = k.plain.empty ? null : refine(k.plain.geo(), () => o.limit ?? 0.8);
  const defs: [string, Mb, PbrMaterial, boolean][] = [
    ["wall", k.wall, o.wall ?? WHITE_PAINT, true],
    ["stone", k.stone, o.stone ?? STONE, true],
    ["frames", k.dark, DARK, true],
    ["alu", k.alu, ALU, true],
    ["glass", k.glass, GLASS, false],
  ];
  const geos = defs
    .filter(([, m]) => !m.empty)
    .map(([n, m, material, ao]) => ({ n, g: m.geo(), material, ao }));
  const on = o.ao !== false;
  const occ = o.occ ?? new Occluder(on ? [...geos.map((q) => q.g), ...(wide ? [wide] : [])] : []);
  const ao = { far: o.far ?? 1.5, floor: 0.34, ground };
  const parts: Part[] = geos.map(({ n, g, material, ao: dark }) => {
    if (dark && on) bakeAo(g, occ, ao);
    if (n === "wall" && o.dirt !== false) weather(g, o.ground ?? 0);
    return { name: `${prefix}_${n}`, geometry: g, material };
  });
  if (wide) {
    if (on) bakeAo(wide, occ, ao);
    if (o.dirt !== false) weather(wide, o.ground ?? 0);
    const i = parts.findIndex((q) => q.name === `${prefix}_wall`);
    if (i < 0)
      parts.push({ name: `${prefix}_wall`, geometry: wide, material: o.wall ?? WHITE_PAINT });
    else parts[i].geometry = new Mb().add(parts[i].geometry).add(wide).geo();
  }
  if (o.uv) {
    const q = parts.find((x) => x.name === `${prefix}_wall`)?.geometry.getAttribute("uv");
    if (q) for (let i = 0; i < q.count; i++) q.setXY(i, q.getX(i) * o.uv, q.getY(i) * o.uv);
  }
  return parts;
}

/** Tường ngoài trời: sẫm nhẹ sát đất, vệt lớn mờ theo nhiễu. */
export function weather(g: Parameters<typeof tint>[0], y0 = 0): void {
  tint(g, (x, y, z, ny) => {
    if (ny > 0.7) return 0.95;
    const h = y - y0;
    const s = Math.max(0, 1 - h / 0.9);
    const n = fbm((x + z) * 0.35, y * 0.5 + (x - z) * 0.2, 4, 3) - 0.5;
    const k = 1 - 0.13 * s * s - 0.07 * (n + 0.5);
    return [k, k * (1 - 0.015 * s), k * (1 - 0.04 * s)];
  });
}
