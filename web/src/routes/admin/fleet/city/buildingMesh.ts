// Dựng lưới tam giác cho nhà khối của một ô bản đồ (bản đồ 3D toàn vùng). Dữ liệu OSM ở đây hầu như chỉ
// có mặt bằng: nhà nào có chiều cao thật thì dùng, còn lại suy từ diện tích và mã nhà, nên cùng một nhà
// luôn cao như nhau. Mái và tường lấy màu từ ảnh vệ tinh theo tọa độ trong ô (`uv`). Hàm thuần, có test.
import { Earcut } from "three/src/extras/Earcut.js";

export type Ring = readonly { x: number; y: number }[];

export type RawBuilding = {
  id: number;
  /** Vỏ rồi tới các lỗ, tọa độ trong ô (0…extent, có thể lấn ra ngoài phần đệm). */
  rings: readonly Ring[];
  height?: number;
  minHeight?: number;
  /** Phần của tòa nhà (`building_part`): dựng từ `minHeight`, không suy chiều cao. */
  part?: boolean;
};

export type TileMesh = {
  position: Float32Array;
  normal: Int8Array;
  uv: Float32Array;
  /** Theo đỉnh: dọc chân tường (m), cao độ (m), chiều cao nhà (m), hạt giống 0…1. */
  info: Float32Array;
  index: Uint32Array;
  count: number;
  maxHeight: number;
};

const FLOOR = 3.3;

/** Số giả ngẫu nhiên 0…1 ổn định theo mã nhà. */
export function seedOf(id: number): number {
  let h = (id ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Chiều cao nhà (m). `areaM2` là null khi nhà bị cắt ở mép ô: hai nửa phải cao bằng nhau nên lúc đó chỉ
 * dựa vào mã nhà. Nhà ống Sài Gòn thường 2–5 tầng; khu chợ, xưởng rộng thì thấp và mái cao hơn một tầng.
 */
export function buildingHeight(b: { id: number; height?: number; areaM2: number | null }): number {
  if (b.height !== undefined && Number.isFinite(b.height) && b.height > 0)
    return Math.min(Math.max(b.height, 2.5), 300);
  const s = seedOf(b.id);
  const floors = (lo: number, hi: number) => lo + Math.floor(s * (hi - lo + 1));
  const a = b.areaM2;
  if (a === null) return floors(3, 4) * FLOOR + 0.8;
  if (a < 30) return 3.4 + s * 2.4;
  if (a < 150) return floors(2, 5) * FLOOR + 0.8;
  if (a < 700) return floors(3, 6) * FLOOR + 0.8;
  if (a < 3000) return floors(3, 5) * 3.6 + 1;
  return floors(2, 3) * 4.6 + 1;
}

/** Diện tích có dấu theo chiều vòng (trục y xuống: vỏ ngoài của MVT dương). */
export function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    a += (r[j].x - r[i].x) * (r[i].y + r[j].y);
  return a / 2;
}

/** Bỏ điểm đóng vòng trùng điểm đầu. */
function open(r: Ring): Ring {
  const a = r[0];
  const b = r[r.length - 1];
  return r.length > 1 && a.x === b.x && a.y === b.y ? r.slice(0, -1) : r;
}

/** Tâm nhà nằm trong phần đệm của ô thì nhà thuộc ô bên cạnh. */
function placement(shell: Ring, extent: number): "inside" | "edge" | "outside" {
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = x0;
  let y1 = x1;
  for (const p of shell) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  if (x1 <= 0 || y1 <= 0 || x0 >= extent || y0 >= extent) return "outside";
  return x0 < 0 || y0 < 0 || x1 > extent || y1 > extent ? "edge" : "inside";
}

export type HeightOverride = (centroid: { x: number; y: number }) => number | "skip" | undefined;

/**
 * Lưới của mọi nhà trong ô. Tọa độ ra là mét từ góc tây bắc ô (+X đông, +Y lên, +Z nam).
 * `override` nhận tâm nhà (tọa độ ô): trả chiều cao đo tay, hoặc "skip" để bỏ nhà đã có mô hình riêng. `lean`: ảnh vệ tinh
 * chụp nghiêng đẩy mái đi bao nhiêu mét (đông, nam) cho mỗi mét cao, để mái lấy đúng màu của mình.
 */
export function buildTileMesh(
  buildings: readonly RawBuilding[],
  extent: number,
  sizeM: number,
  override?: HeightOverride,
  lean: readonly [number, number] = [0, 0],
): TileMesh {
  const k = sizeM / extent;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const info: number[] = [];
  const idx: number[] = [];
  let maxHeight = 0;
  const vertex = (
    x: number,
    y: number,
    z: number,
    n: readonly [number, number, number],
    u: number,
    v: number,
    i: readonly [number, number, number, number],
  ) => {
    pos.push(x, y, z);
    nor.push(n[0], n[1], n[2], 0);
    uv.push(u, v);
    info.push(i[0], i[1], i[2], i[3]);
    return pos.length / 3 - 1;
  };

  for (const b of buildings) {
    const rings = b.rings.map(open).filter((r) => r.length >= 3);
    if (!rings.length) continue;
    const shell = rings[0];
    const where = placement(shell, extent);
    if (where === "outside") continue;
    const signed = ringArea(shell);
    const area = Math.abs(signed) * k * k;
    if (area < 6) continue;
    let cx = 0;
    let cy = 0;
    for (const p of shell) {
      cx += p.x / shell.length;
      cy += p.y / shell.length;
    }
    const fixed = override?.({ x: cx, y: cy });
    if (fixed === "skip") continue;
    const base = b.part ? Math.max(0, b.minHeight ?? 0) : 0;
    const h =
      fixed ??
      buildingHeight({ id: b.id, height: b.height, areaM2: where === "edge" ? null : area });
    if (h <= base + 0.5) continue;
    maxHeight = Math.max(maxHeight, h);
    const seed = seedOf(b.id);
    const lx = (lean[0] * h) / sizeM;
    const lz = (lean[1] * h) / sizeM;

    // Mái.
    const flat: number[] = [];
    const holes: number[] = [];
    rings.forEach((r, i) => {
      if (i > 0) holes.push(flat.length / 2);
      for (const p of r) flat.push(p.x, p.y);
    });
    const start = pos.length / 3;
    for (let i = 0; i < flat.length; i += 2)
      vertex(
        flat[i] * k,
        h,
        flat[i + 1] * k,
        [0, 127, 0],
        flat[i] / extent + lx,
        flat[i + 1] / extent + lz,
        [0, h, h, seed],
      );
    for (const t of Earcut.triangulate(flat, holes.length ? holes : undefined, 2))
      idx.push(start + t);

    // Tường: màu lấy từ dải mái cách mép chừng 1,5 m vào trong, không lấy trúng mặt đường sát chân.
    rings.forEach((r) => {
      // Tường quay mặt ra ngoài: vỏ theo chiều vòng, lỗ (sân trong) thì ngược lại.
      const out = (Math.sign(ringArea(r)) || 1) * (r === shell ? 1 : -1);
      let run = 0;
      for (let i = 0; i < r.length; i++) {
        const a = r[i];
        const c = r[(i + 1) % r.length];
        const dx = (c.x - a.x) * k;
        const dz = (c.y - a.y) * k;
        const len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        const nx = (dz / len) * out;
        const nz = (-dx / len) * out;
        const n = [Math.round(nx * 127), 0, Math.round(nz * 127)] as const;
        const inset = Math.min(1.5, Math.sqrt(area) * 0.2);
        const ua = (a.x * k - nx * inset) / sizeM + lx;
        const va = (a.y * k - nz * inset) / sizeM + lz;
        const uc = (c.x * k - nx * inset) / sizeM + lx;
        const vc = (c.y * k - nz * inset) / sizeM + lz;
        const p0 = vertex(a.x * k, base, a.y * k, n, ua, va, [run, base, h, seed]);
        vertex(c.x * k, base, c.y * k, n, uc, vc, [run + len, base, h, seed]);
        vertex(c.x * k, h, c.y * k, n, uc, vc, [run + len, h, h, seed]);
        vertex(a.x * k, h, a.y * k, n, ua, va, [run, h, h, seed]);
        idx.push(p0, p0 + 1, p0 + 2, p0, p0 + 2, p0 + 3);
        run += len;
      }
    });
  }
  return {
    position: new Float32Array(pos),
    normal: new Int8Array(nor),
    uv: new Float32Array(uv),
    info: new Float32Array(info),
    index: new Uint32Array(idx),
    count: idx.length / 3,
    maxHeight,
  };
}
