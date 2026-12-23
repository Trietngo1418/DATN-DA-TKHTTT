// Thế giới va chạm của màn lái: gom lưới của mô hình nền, dò mặt đất, đẩy thân xe và người ra khỏi vật cản.
//
// Thân xe là ba hình tròn dọc theo xe (bánh sau, giữa, bánh trước và tay lái). Mọi mặt dốc đứng của mọi lưới
// quanh xe, kể cả lưới mặt đất (thành sân thượng, bó bồn cây), được cắt theo tầm cao thân xe thành các đoạn
// thẳng trên mặt bằng; hình tròn nào chạm đoạn nào thì bị đẩy ra. Vì vậy không phụ thuộc mặt trước, mặt sau của
// tường, không lọt khe giữa hai tia, và xe quệt xiên thì trượt dọc tường thay vì đứng khựng.
import {
  Box3,
  type BufferGeometry,
  DoubleSide,
  type InstancedMesh,
  type Intersection,
  type Material,
  type Mesh,
  type Object3D,
  Raycaster,
  Vector3,
} from "three";
import { acceleratedRaycast, type ExtendedTriangle, MeshBVH } from "three-mesh-bvh";
import type { Shove } from "./physics";
import { addInstances, cornersOfPost, Posts, trunkOnLine } from "./posts";

/** Mặt chạy được (như cảnh giám sát 3D) và mặt nước. */
export const GROUND =
  /^(ground_|plaza_(ramps|slope)|campus_ground|link_ground|link_l-asphalt|link_k-concrete|ktx_ground|ktx_k-(paver|lane|granite|stone)|bai_.*_pad)/;
export const WATER = /^(ground_water|ground_pool|link_water)$/;
/** Bậc thang, tường bồn cây, tường sân thượng: có trong lớp mặt đất nhưng xe không leo lên. */
export const NO_RIDE = /steps|stairs|terrace_wall|bed_wall|cheek_walls/;
/** Không chặn xe: lá, hoa, vạch sơn, bóng đèn. Mái, dầm trên cao tự lọt vì nằm trên tầm thân xe. */
const SOFT =
  /leaves|fronds|blossom|fern|bamboo|cycad|young|life_|lines|stripe|solar|light|led|glow|sign_text|letters|footprint/;
/** Vật vẽ hàng loạt mà xe đâm phải (lưới còn lại vẽ hàng loạt là lá, cỏ, hoa). */
const SOLID =
  /trunk|palm_shaft|lamp.*_body|bollards|planters|car_body|bench_stone|hedge|balls|guard_frames|cycad/;

/** Gờ thấp hơn mức này thì bánh leo qua, cao hơn là vật cản (m). */
export const STEP_UP = 0.24;
export const STEP_DOWN = 0.8;
/** Thấp hơn mức này là lòng rạch: mặt nước không phủ kín mép bờ nên phải chặn theo cao độ (m). */
const SUNK = -0.5;
/** Khe hở giữa hai mảng mặt đất mà bánh xe lướt qua được (m). */
const CRACK = 0.25;
/** Thân xe: bán kính, tầm cao trên mặt đất (m). */
const ROUND = 0.19;
const BODY_TOP = 1.1;
/** Người đi bộ: bán kính, tầm cao tính va chạm (m). */
const WAIST = 0.2;
/** Mặt nghiêng hơn chừng này so với phương ngang (|ny| nhỏ hơn) mới là tường. */
const STEEP = 0.6;
/** Gom vật cản rộng ra ngần này quanh xe để dùng lại cho nhiều bước (m). */
const REACH = 1.7;
const MARGIN = 0.8;
const Y_SLACK = 0.04;
const NEAR_R = 30;
const NEAR_MOVE = 8;

type Item = { mesh: Mesh; box: Box3; ground: boolean };
export type Hit = { name: string; y: number };

const v = [new Vector3(), new Vector3(), new Vector3()] as const;
const ab = new Vector3();
const ac = new Vector3();
const n = new Vector3();
const query = new Box3();
const bounds = new Box3();
const origin = new Vector3();
const down = new Vector3(0, -1, 0);
const hits: Intersection[] = [];

function isInside(o: Object3D, parent: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (p === parent) return true;
  return false;
}

/** Cắt tam giác theo tầm cao [y0, y1], ghi các cạnh trên mặt bằng vào `out` (x1, z1, x2, z2). */
export function slice(
  a: Vector3,
  b: Vector3,
  c: Vector3,
  y0: number,
  y1: number,
  out: number[],
): void {
  let poly = [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z];
  for (const [y, sign] of [
    [y0, 1],
    [y1, -1],
  ] as const) {
    const next: number[] = [];
    for (let i = 0; i < poly.length; i += 3) {
      const j = (i + 3) % poly.length;
      const di = (poly[i + 1] - y) * sign;
      const dj = (poly[j + 1] - y) * sign;
      if (di >= 0) next.push(poly[i], poly[i + 1], poly[i + 2]);
      if (di >= 0 !== dj >= 0) {
        const t = di / (di - dj);
        for (let k = 0; k < 3; k++) next.push(poly[i + k] + (poly[j + k] - poly[i + k]) * t);
      }
    }
    poly = next;
    if (poly.length < 6) return;
  }
  for (let i = 0; i < poly.length; i += 3) {
    const j = (i + 3) % poly.length;
    if (poly.length === 6 && i === 3) break;
    if (Math.hypot(poly[j] - poly[i], poly[j + 2] - poly[i + 2]) > 1e-4)
      out.push(poly[i], poly[i + 2], poly[j], poly[j + 2]);
  }
}

/** Đoạn ăn sâu nhất vào hình tròn: hướng đẩy ra và độ sâu; không chạm thì null. */
export function deepest(
  edges: readonly number[],
  x: number,
  z: number,
  r: number,
  out: { x: number; z: number; d: number },
): boolean {
  out.d = 0;
  for (let i = 0; i < edges.length; i += 4) {
    const ex = edges[i + 2] - edges[i];
    const ez = edges[i + 3] - edges[i + 1];
    const t = Math.min(
      1,
      Math.max(0, ((x - edges[i]) * ex + (z - edges[i + 1]) * ez) / (ex * ex + ez * ez || 1)),
    );
    const dx = x - edges[i] - ex * t;
    const dz = z - edges[i + 1] - ez * t;
    const d = Math.hypot(dx, dz);
    if (r - d <= out.d) continue;
    out.d = r - d;
    if (d > 1e-6) {
      out.x = dx / d;
      out.z = dz / d;
    } else {
      const len = Math.hypot(ex, ez) || 1;
      out.x = -ez / len;
      out.z = ex / len;
    }
  }
  return out.d > 0;
}

export class World {
  private readonly items: Item[] = [];
  /** Chỗ ba hình tròn dọc thân xe, và trục bánh cách giữa xe bao xa (m). */
  private readonly along: readonly number[];
  private readonly axle: number;
  readonly posts = new Posts();
  /** Lưới mặt đất, cho phần đặt vạch và xe. */
  readonly ground: Mesh[] = [];
  private near: Item[] = [];
  private all: Mesh[] = [];
  private cx = Number.NaN;
  private cz = Number.NaN;
  private readonly ray = new Raycaster();
  /** Cạnh vật cản quanh chỗ gom gần nhất, riêng cho xe và cho người. */
  private readonly kept = {
    body: { x: Number.NaN, z: 0, y: 0, edges: [] as number[] },
    walker: { x: Number.NaN, z: 0, y: 0, edges: [] as number[] },
  };

  /** Gom lưới của mô hình nền, dựng BVH một lần (vài trăm mili giây, trước khi bắt đầu lái). */
  constructor(root: Object3D, skip: Object3D | null, size = { reach: 0.35, axle: 0.42 }) {
    this.along = [size.reach, -size.reach, 0];
    this.axle = size.axle;
    (this.ray as Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
    root.updateMatrixWorld(true);
    root.traverseVisible((o) => {
      const m = o as Mesh & { isInstancedMesh?: boolean };
      if (m.isInstancedMesh && SOLID.test(o.name)) addInstances(this.posts, o as InstancedMesh);
      if (!m.isMesh || m.isInstancedMesh || (skip && isInside(o, skip))) return;
      if (SOFT.test(o.name) && !GROUND.test(o.name)) return;
      const g = m.geometry as BufferGeometry & { boundsTree?: MeshBVH };
      if (!g.attributes.position) return;
      if (!g.boundsTree) g.boundsTree = new MeshBVH(g);
      m.raycast = acceleratedRaycast;
      if (!g.boundingBox) g.computeBoundingBox();
      const box = (g.boundingBox as Box3).clone().applyMatrix4(m.matrixWorld);
      const isGround = GROUND.test(o.name) || WATER.test(o.name);
      this.items.push({ mesh: m, box, ground: isGround });
      if (isGround) this.ground.push(m);
    });
  }

  /** Giữ lại các lưới quanh (x, z); đi xa thì tự lọc lại. */
  around(x: number, z: number): void {
    if (Math.hypot(x - this.cx, z - this.cz) < NEAR_MOVE) return;
    this.cx = x;
    this.cz = z;
    this.near = this.items.filter(
      ({ box: b }) =>
        b.max.x >= x - NEAR_R &&
        b.min.x <= x + NEAR_R &&
        b.max.z >= z - NEAR_R &&
        b.min.z <= z + NEAR_R,
    );
    this.all = this.near.map((i) => i.mesh);
  }

  /** Cao độ mặt đất dưới (x, z), dò từ trên cao xuống lớp mặt đất; nước thì null. */
  heightAt(x: number, z: number): number | null {
    this.ray.set(origin.set(x, 60, z), down);
    this.ray.far = 120;
    hits.length = 0;
    const h = this.ray.intersectObjects(this.ground, false, hits)[0];
    return h && !WATER.test(h.object.name) ? h.point.y : null;
  }

  /** Mặt trên cùng dưới (x, z), dò từ ngang ngực (cao độ `from`) xuống. */
  surface(x: number, z: number, from: number, out: Hit): Hit | null {
    this.ray.set(origin.set(x, from + STEP_UP + 0.1, z), down);
    this.ray.far = STEP_UP + STEP_DOWN + 0.5;
    hits.length = 0;
    const h = this.ray.intersectObjects(this.all, false, hits)[0];
    if (!h) return null;
    out.name = h.object.name;
    out.y = h.point.y;
    return out;
  }

  /** Mặt đất ở (x, z) chạy được khi đang ở cao độ `y`? Trả cao độ, hoặc null. */
  private floor(x: number, z: number, y: number, slack = 0): number | null {
    const at = this.surface(x, z, y, floorHit);
    if (!at || at.y < SUNK || WATER.test(at.name) || NO_RIDE.test(at.name)) return null;
    const dy = at.y - y;
    return dy <= STEP_UP + slack && dy >= -STEP_DOWN ? at.y : null;
  }

  /**
   * Xe đi từ `from` tới `to` được không, xét mặt đất dưới giữa xe và dưới bánh dẫn hướng. Trả cao độ mới,
   * null là không đi được. Đang ở sẵn chỗ xấu (mép nước, bậc thang) thì cho đi để thoát ra.
   */
  roll(
    from: { x: number; z: number },
    to: { x: number; z: number },
    y: number,
    lead = this.axle,
  ): number | null {
    const len = Math.hypot(to.x - from.x, to.z - from.z);
    if (len < 1e-9) return y;
    const ux = (to.x - from.x) / len;
    const uz = (to.z - from.z) / len;
    // Khe hẹp giữa hai mảng mặt đất: quanh đó có mặt đất thì bánh vẫn lướt qua. Nước, bậc thang thì không.
    const holds = (x: number, z: number, slack: number) => {
      if (this.floor(x, z, y, slack) !== null) return true;
      const at = this.surface(x, z, y, floorHit);
      if (at && (at.y < SUNK || WATER.test(at.name) || NO_RIDE.test(at.name))) return false;
      return SIDES.some(([a, b]) => this.floor(x + a * CRACK, z + b * CRACK, y, slack) !== null);
    };
    if (!holds(to.x, to.z, 0) && holds(from.x, from.z, 0)) return null;
    if (
      lead > 0 &&
      !holds(to.x + ux * lead, to.z + uz * lead, 0.1) &&
      holds(from.x + ux * lead, from.z + uz * lead, 0.1)
    )
      return null;
    return this.floor(to.x, to.z, y) ?? y;
  }

  private edges(who: "body" | "walker", x: number, z: number, y: number, y0: number, y1: number) {
    const k = this.kept[who];
    if (Math.hypot(x - k.x, z - k.z) < MARGIN && Math.abs(y - k.y) < Y_SLACK) return k.edges;
    k.x = x;
    k.z = z;
    k.y = y;
    const out = k.edges;
    out.length = 0;
    this.collect(x, z, REACH, y + y0, y + y1, out);
    return out;
  }

  /** Cạnh của mọi mặt dốc đứng trong ô vuông quanh (x, z), cắt theo tầm cao. */
  collect(x: number, z: number, half: number, y0: number, y1: number, out: number[]): void {
    query.min.set(x - half, y0, z - half);
    query.max.set(x + half, y1, z + half);
    for (const it of this.near) {
      if (!it.box.intersectsBox(query)) continue;
      const mw = it.mesh.matrixWorld;
      const tree = (it.mesh.geometry as BufferGeometry & { boundsTree: MeshBVH }).boundsTree;
      tree.shapecast({
        intersectsBounds: (b: Box3) => bounds.copy(b).applyMatrix4(mw).intersectsBox(query),
        intersectsTriangle: (t: ExtendedTriangle) => {
          v[0].copy(t.a).applyMatrix4(mw);
          v[1].copy(t.b).applyMatrix4(mw);
          v[2].copy(t.c).applyMatrix4(mw);
          n.crossVectors(ab.subVectors(v[1], v[0]), ac.subVectors(v[2], v[0])).normalize();
          if (Math.abs(n.y) < STEEP) slice(v[0], v[1], v[2], y0, y1, out);
          return false;
        },
      });
    }
    for (const p of this.posts.around(x, z)) {
      const c = cornersOfPost(p);
      for (let i = 0; i < 4; i++) {
        const a = c[i];
        const b = c[(i + 1) % 4];
        out.push(a.x, a.z, b.x, b.z);
      }
    }
  }

  /** Đẩy thân xe ở (x, z), hướng `yaw`, ra khỏi vật cản. null là không chạm gì. */
  shove(x: number, z: number, yaw: number, y: number): Shove | null {
    const edges = this.edges("body", x, z, y, STEP_UP, BODY_TOP);
    if (!edges.length) return null;
    const s: Shove = { x, z, yaw, stuck: false };
    let touched = false;
    for (let i = 0; i < 8; i++) {
      let best = 0;
      let bx = 0;
      let bz = 0;
      let at = 0;
      const c = Math.cos(s.yaw);
      const k = -Math.sin(s.yaw);
      for (const a of this.along)
        if (deepest(edges, s.x + c * a, s.z + k * a, ROUND, pen) && pen.d > best) {
          best = pen.d;
          bx = pen.x;
          bz = pen.z;
          at = a;
        }
      if (best < 1e-3) return touched ? s : null;
      touched = true;
      s.x += bx * best;
      s.z += bz * best;
      // Chạm ở đầu hay đuôi thì thân xe xoay theo, nên quệt xiên là trượt dọc tường.
      if (at !== 0) s.yaw += ((c * -bz + k * bx) * best) / at;
    }
    s.stuck = true;
    return s;
  }

  /** Đẩy người đi bộ ra khỏi tường, cây, cọc; kẹt giữa hai vật thì null. */
  shoveWalker(x: number, z: number, y: number): { x: number; z: number } | null {
    const edges = this.edges("walker", x, z, y, 0.45, 1.5);
    const p = { x, z };
    for (let i = 0; i < 6; i++) {
      if (!deepest(edges, p.x, p.z, WAIST, pen) || pen.d < 1e-3) return p;
      p.x += pen.x * pen.d;
      p.z += pen.z * pen.d;
    }
    return null;
  }

  /** Vật cản gần nhất cách (x, z) bao xa, tối đa `max` (m). Cho phần tìm đường. */
  gap(x: number, z: number, y: number, max: number): number {
    tile.length = 0;
    this.collect(x, z, max, y + STEP_UP, y + BODY_TOP, tile);
    return deepest(tile, x, z, max, pen) ? max - pen.d : max;
  }

  /** Từ (x, z) cao `y` nhìn ra (tx, tz) cao `ty` thì vướng tường ở phần thứ mấy (0…1)? Cho máy quay. */
  sight(x: number, y: number, z: number, tx: number, ty: number, tz: number): number {
    const len = Math.hypot(tx - x, ty - y, tz - z);
    if (len < 1e-3) return 1;
    n.set((tx - x) / len, (ty - y) / len, (tz - z) / len);
    this.ray.set(origin.set(x, y, z), n);
    this.ray.far = len;
    // Tường một mặt nhìn từ phía sau vẫn phải chặn máy quay.
    let d = len;
    for (const m of this.all) {
      const mat = m.material as Material;
      const side = mat.side;
      mat.side = DoubleSide;
      hits.length = 0;
      const h = this.ray.intersectObject(m, false, hits)[0];
      mat.side = side;
      if (h && h.distance < d) d = h.distance;
    }
    return Math.min(d / len, trunkOnLine(this.posts, x, z, tx, tz));
  }
}

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const floorHit: Hit = { name: "", y: 0 };
const pen = { x: 0, z: 0, d: 0 };
const tile: number[] = [];
