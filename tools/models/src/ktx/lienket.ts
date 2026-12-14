// Đoạn nối KTX → Cơ sở N (story 14.9, dựng từ bản thử cổng b 13/12/2026): rạch hai bờ cây, cầu bê tông có lan
// can, đường từ đường bao KTX qua cầu lên nút giao phía tây nam tòa N1, nhà mái tôn xanh cạnh đầu cầu, lá khô
// nổi trên mặt nước. Vị trí đo trên ảnh vệ tinh Esri đã đặt lưới (`do-lech/route-grid.png`, 3,4 điểm ảnh mỗi
// mét): cầu ở x −48..−40, z 182–222; nhà mái xanh x −78..−51, z 225–249; tòa N1 góc nam ở (−41, 138).
// Các số trong tệp viết ở KHUNG MẶT BẰNG CŨ (trước story 3.7), như lúc đo; nút gốc dời `LECH_3_7` (44, −45) đưa cả
// đoạn nối sang khung mới, cùng campus-n và KTX. `linkGround`, `deckY` nhận tọa độ khung cũ: điểm cảnh trừ
// LECH_3_7 trước khi gọi. Mặt đất của đoạn nối thấp hơn mặt đất campus-n và KTX 3 cm, để chỗ chồng nhau vẫn
// thấy mặt đất của hai mô hình kia. Lá rơi trong không trung là hệ hạt lúc chạy (story 14.11), không nằm ở đây.
import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4, Vector3 } from "three";
import { LECH_3_7 } from "../campus/plan.ts";
import { palmGeometry, rng, treeGeometry } from "../campus/props.ts";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { merge, rod, roundedBox, tube } from "../lib/shapes.ts";
import { BANK, CANAL, canalDist, WATER_HALF } from "./canal.ts";
import { add, type Bag, bagParts, box, M, mat, quad, TEX } from "./ktx.ts";

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

const WATER_Y = -0.85;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Cao độ mặt đất: lòng rạch sâu 2 m, bờ dốc. */
export function linkGround(x: number, z: number): number {
  const d = canalDist(x, z);
  return -0.03 - 2.0 * (1 - smooth(WATER_HALF - 1.5, BANK, d));
}

/** Cầu: dọc trục z ở x = BX, từ Z0 (bắc) tới Z1 (nam), mặt cầu vồng nhẹ. */
const BX = -44;
const BZ0 = 182;
const BZ1 = 222;
const BW = 8;
/** Dài dốc nối hai đầu cầu (m), mẫu đường 1,5 m trùng mép dốc. */
const RAMP = 3;
export function deckY(z: number): number {
  const t = Math.max(0, Math.min(1, (z - BZ0) / (BZ1 - BZ0)));
  return 0.12 + 0.6 * Math.sin(Math.PI * t);
}

const MW = {
  water: mat("l-water", "#2f4a43", 0.06, 0.0, { clearcoat: 1, clearcoatRoughness: 0.02 }),
  asphalt: mat("l-asphalt", "#55575a", 0.92, 0, { map: TEX.speckle }),
  lineWhite: mat("l-line", "#e9e7e1", 0.7),
  rail: mat("l-rail", "#d8dbdc", 0.4, 0.55),
  tinBlue: mat("l-tin-blue", "#2f5fa8", 0.45, 0.45),
  wallGrey: mat("l-wall", "#d9d6cf", 0.9, 0, { map: TEX.mottle }),
  leafDry: mat("l-leaf-dry", "#b68a3c", 0.8, 0, { doubleSided: true }),
  leafGreen: mat("l-leaf-green", "#7d9a3a", 0.8, 0, { doubleSided: true }),
} satisfies Record<string, PbrMaterial>;

/** Mặt đất có màu theo đỉnh: cỏ, bờ đất ẩm gần nước, mảng đất trống như ảnh vệ tinh. */
function ground(): Part {
  const x0 = -180;
  const x1 = 170;
  const z0 = 138;
  const z1 = 238;
  const step = 1.25;
  const nx = Math.round((x1 - x0) / step);
  const nz = Math.round((z1 - z0) / step);
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const hash = (i: number, j: number) =>
    ((Math.imul(i * 73856093, 1) ^ Math.imul(j, 19349663)) >>> 0) / 2 ** 32;
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step;
      const z = z0 + j * step;
      const y = linkGround(x, z);
      pos.push(x, y, z);
      uv.push(x / 6, z / 6);
      const d = canalDist(x, z);
      const wet = 1 - smooth(WATER_HALF, BANK + 1.5, d);
      const patch =
        0.5 + 0.5 * Math.sin(x * 0.045 + Math.cos(z * 0.06) * 2.4) * Math.cos(z * 0.05 - x * 0.02);
      const dirt = Math.max(0, patch - 0.7) * 2.6 * (d > 18 ? 1 : 0);
      const n = hash(i, j) * 0.1;
      const grass = [0.3 + n, 0.44 + n * 0.6, 0.12];
      const mud = [0.34, 0.3, 0.2];
      const sand = [0.58, 0.5, 0.38];
      const c = grass.map((g, k) => g * (1 - wet) + mud[k] * wet);
      col.push(...c.map((g, k) => g * (1 - dirt) + sand[k] * dirt));
    }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { name: "link_ground", geometry: g.toNonIndexed(), material: M.grass };
}

/** Mặt nước rạch: dải theo đường tâm, rộng hơn lòng nước một chút để mép chìm dưới bờ. */
function water(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const pts: [number, number][] = [];
  for (let i = 0; i < CANAL.length - 1; i++) {
    const [ax, az] = CANAL[i];
    const [bx, bz] = CANAL[i + 1];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4);
    for (let k = 0; k < n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  pts.push(CANAL[CANAL.length - 1]);
  const w = WATER_HALF + 1.6;
  const side: [number, number, number, number][] = pts.map(([x, z], i) => {
    const [px, pz] = pts[Math.max(0, i - 1)];
    const [nx, nz] = pts[Math.min(pts.length - 1, i + 1)];
    const tx = nx - px;
    const tz = nz - pz;
    const l = Math.hypot(tx, tz) || 1;
    const ox = (-tz / l) * w;
    const oz = (tx / l) * w;
    return [x + ox, z + oz, x - ox, z - oz];
  });
  for (let i = 0; i < side.length - 1; i++) {
    const [a0x, a0z, b0x, b0z] = side[i];
    const [a1x, a1z, b1x, b1z] = side[i + 1];
    // Thứ tự đỉnh ngược chiều kim đồng hồ nhìn từ trên xuống, để mặt trước quay lên (bản trước quay xuống nên bị
    // bỏ khi vẽ).
    const q = [
      [a0x, a0z],
      [a1x, a1z],
      [b0x, b0z],
      [b0x, b0z],
      [a1x, a1z],
      [b1x, b1z],
    ];
    for (const [x, z] of q) {
      pos.push(x, WATER_Y, z);
      uv.push(x / 8, z / 8);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // Mọi tam giác quay mặt lên.
  const nrm = g.getAttribute("normal");
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  return g;
}

/** Dải đường theo polyline (x, z), rộng w, cao độ theo hàm y; kèm vạch trắng hai mép. */
/**
 * Đường nhựa hai vạch trắng mép theo đường gấp khúc `pts`, rộng `w`. `ends`: bề rộng ở đầu (`start`) hay cuối
 * (`end`) đường, thu dần trong 5 m (đầu cầu: mặt cầu hẹp hơn đường).
 */
function road(
  bag: Bag,
  pts: [number, number][],
  w: number,
  y: (x: number, z: number) => number,
  ends: { start?: number; end?: number } = {},
): void {
  // Pháp tuyến vát tại mỗi đỉnh gốc (dài vát tối đa gấp 2): mép và vạch là đường thẳng song song tim trên từng
  // đoạn, nối vát ở góc. Bản trước lấy pháp tuyến theo dây cung giữa hai điểm mẫu kề nhau nên vạch ở góc trong
  // gập thành móc chữ T.
  const segN = pts.slice(1).map((b, i) => {
    const a = pts[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
  const miter = pts.map((_, i) => {
    const n0 = segN[Math.max(0, i - 1)];
    const n1 = segN[Math.min(segN.length - 1, i)];
    const mx = n0[0] + n1[0];
    const mz = n0[1] + n1[1];
    const ml = Math.hypot(mx, mz) || 1;
    const k = Math.min(2, 1 / Math.max(0.5, (mx / ml) * n1[0] + (mz / ml) * n1[1]));
    return [(mx / ml) * k, (mz / ml) * k];
  });
  const dense: [number, number][] = [];
  const offs: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      dense.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      offs.push([
        miter[i][0] + (miter[i + 1][0] - miter[i][0]) * t,
        miter[i][1] + (miter[i + 1][1] - miter[i][1]) * t,
      ]);
    }
  }
  dense.push(pts[pts.length - 1]);
  offs.push(miter[pts.length - 1] as [number, number]);
  const along = [0];
  for (let i = 1; i < dense.length; i++)
    along.push(
      along[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]),
    );
  const total = along[along.length - 1];
  const TAPER = 5;
  /** Nửa bề rộng đường tại điểm thứ i. */
  const hw = (i: number): number => {
    let h = w / 2;
    if (ends.start !== undefined && along[i] < TAPER)
      h = ends.start / 2 + (w / 2 - ends.start / 2) * (along[i] / TAPER);
    if (ends.end !== undefined && total - along[i] < TAPER)
      h = ends.end / 2 + (w / 2 - ends.end / 2) * ((total - along[i]) / TAPER);
    return h;
  };
  const strip = (
    half0: (i: number) => number,
    half1: (i: number) => number,
    lift: number,
  ): BufferGeometry => {
    const pos: number[] = [];
    const uv: number[] = [];
    const edge = dense.map(([x, z], i) => ({ x, z, ox: offs[i][0], oz: offs[i][1] }));
    for (let i = 0; i < edge.length - 1; i++) {
      const a = edge[i];
      const b = edge[i + 1];
      const p = (e: typeof a, h: number) => [
        e.x + e.ox * h,
        y(e.x + e.ox * h, e.z + e.oz * h) + lift,
        e.z + e.oz * h,
      ];
      const q = [
        p(a, half0(i)),
        p(a, half1(i)),
        p(b, half0(i + 1)),
        p(a, half1(i)),
        p(b, half1(i + 1)),
        p(b, half0(i + 1)),
      ];
      for (const [qx, qy, qz] of q) {
        pos.push(qx, qy, qz);
        uv.push(qx / 5, qz / 5);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const nrm = g.getAttribute("normal");
    for (let i = 0; i < nrm.count; i++)
      if (nrm.getY(i) < 0) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
    // Đảo thứ tự đỉnh nếu tam giác úp xuống.
    const p = g.getAttribute("position");
    for (let t = 0; t < p.count; t += 3) {
      const a = V(p.getX(t), p.getY(t), p.getZ(t));
      const b = V(p.getX(t + 1), p.getY(t + 1), p.getZ(t + 1));
      const c = V(p.getX(t + 2), p.getY(t + 2), p.getZ(t + 2));
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      if (n.y < 0) {
        const bx = [p.getX(t + 1), p.getY(t + 1), p.getZ(t + 1)];
        p.setXYZ(t + 1, c.x, c.y, c.z);
        p.setXYZ(t + 2, bx[0], bx[1], bx[2]);
      }
    }
    g.computeVertexNormals();
    return g;
  };
  add(
    bag,
    MW.asphalt,
    strip(
      (i) => -hw(i),
      (i) => hw(i),
      0.05,
    ),
  );
  add(
    bag,
    MW.lineWhite,
    strip(
      (i) => hw(i) - 0.35,
      (i) => hw(i) - 0.22,
      0.06,
    ),
  );
  add(
    bag,
    MW.lineWhite,
    strip(
      (i) => -hw(i) + 0.22,
      (i) => -hw(i) + 0.35,
      0.06,
    ),
  );
}

function bridge(bag: Bag): void {
  const n = 24;
  const len = BZ1 - BZ0;
  // Bản mặt cầu và dầm: từng đoạn theo cung.
  for (let i = 0; i < n; i++) {
    const za = BZ0 + (len * i) / n;
    const zb = BZ0 + (len * (i + 1)) / n;
    const ya = deckY(za);
    const yb = deckY(zb);
    const ym = (ya + yb) / 2;
    // Mặt nhựa và mặt lề là dải nghiêng liền theo cung (khối hộp phẳng từng đoạn trông như bậc thang).
    const x0 = BX - BW / 2 + 0.9;
    const x1 = BX + BW / 2 - 0.9;
    add(
      bag,
      MW.asphalt,
      quad(
        V(x0, ya + 0.05, za),
        V(x0, yb + 0.05, zb),
        V(x1, yb + 0.05, zb),
        V(x1, ya + 0.05, za),
        (x1 - x0) / 4,
        (zb - za) / 4,
      ),
    );
    add(bag, M.concrete, box(BX - BW / 2, ym - 0.75, za, BX + BW / 2, Math.min(ya, yb) + 0.04, zb));
    // Lề bộ hành hai bên: mặt nghiêng cao 0,17 m, vách đứng phía lòng đường.
    for (const s of [-1, 1]) {
      const xi = BX + s * (BW / 2 - 0.9);
      const xo = BX + s * (BW / 2);
      const [l, r] = s < 0 ? [xo, xi] : [xi, xo];
      add(
        bag,
        M.stone,
        quad(V(l, ya + 0.17, za), V(l, yb + 0.17, zb), V(r, yb + 0.17, zb), V(r, ya + 0.17, za)),
      );
      const face =
        s < 0
          ? quad(
              V(xi, ya + 0.05, za),
              V(xi, yb + 0.05, zb),
              V(xi, yb + 0.17, zb),
              V(xi, ya + 0.17, za),
            )
          : quad(
              V(xi, ya + 0.05, za),
              V(xi, ya + 0.17, za),
              V(xi, yb + 0.17, zb),
              V(xi, yb + 0.05, zb),
            );
      add(bag, M.stone, face);
    }
  }
  // Lan can thép sơn sáng: cột mỗi 2 m, tay vịn tròn, hai thanh ngang.
  for (const s of [-1, 1]) {
    const x = BX + s * (BW / 2 - 0.12);
    const top: Vector3[] = [];
    const mid: Vector3[] = [];
    const low: Vector3[] = [];
    for (let z = BZ0 + 0.4; z <= BZ1 - 0.4 + 1e-6; z += 2) {
      const y = deckY(z) + 0.17;
      add(bag, MW.rail, roundedBox(0.1, 1.0, 0.1, 0.02, 0.005).translate(x, y + 0.5, z));
    }
    for (let k = 0; k <= 40; k++) {
      const z = BZ0 + 0.4 + ((len - 0.8) * k) / 40;
      const y = deckY(z) + 0.17;
      top.push(V(x, y + 1.02, z));
      mid.push(V(x, y + 0.62, z));
      low.push(V(x, y + 0.25, z));
    }
    add(bag, MW.rail, tube(top, 0.04, 10, 80, true));
    add(bag, MW.rail, tube(mid, 0.022, 8, 80, false));
    add(bag, MW.rail, tube(low, 0.022, 8, 80, false));
    // Mố cầu hai đầu.
    for (const z of [BZ0, BZ1])
      add(bag, M.concrete, box(x - 0.25 * s, -2.1, z - 1.2, x + 0.35 * s, 0.4, z + 1.2));
  }
  // Mố chắn đất hai bờ (tường bê tông dưới đầu cầu).
  for (const z of [BZ0 + 3.5, BZ1 - 3.5])
    add(
      bag,
      M.concrete,
      box(BX - BW / 2 - 0.4, -2.2, z - 0.4, BX + BW / 2 + 0.4, deckY(z) - 0.7, z + 0.4),
    );
}

/** Nhà mái tôn xanh cạnh đầu cầu (kho, nhà tạm): tường trắng ngà, mái tôn sóng hai mái. */
function blueShed(bag: Bag): void {
  const c = V(-64.5, 0, 237);
  const yaw = -0.33;
  const t = new Matrix4().makeTranslation(c.x, 0, c.z).multiply(new Matrix4().makeRotationY(yaw));
  const L = 26;
  const W = 17;
  const H = 4.2;
  add(bag, MW.wallGrey, roundedBox(L, H, W, 0.05, 0.01, 1).translate(0, H / 2, 0), t);
  // Mái: hai tấm nghiêng, sóng tôn bằng các gân dọc.
  for (const s of [-1, 1]) {
    const slope = 0.22;
    const plate = roundedBox(L + 1.2, 0.06, W / 2 + 0.7, 0.01, 0.002, 1)
      .rotateX(s * slope)
      .translate(0, H + 0.95, (s * (W / 2 + 0.7)) / 2);
    add(bag, MW.tinBlue, plate, t);
    for (let x = -L / 2; x <= L / 2; x += 0.6) {
      const rib = roundedBox(0.05, 0.05, W / 2 + 0.7, 0.01, 0.002, 1)
        .rotateX(s * slope)
        .translate(x, H + 0.99, (s * (W / 2 + 0.7)) / 2);
      add(bag, MW.tinBlue, rib, t);
    }
  }
  // Hồi tam giác, cửa cuốn xám, cửa sổ.
  for (const sx of [-1, 1])
    add(
      bag,
      MW.wallGrey,
      roundedBox(0.2, 1.9, W * 0.7, 0.01, 0.002, 1).translate((sx * L) / 2, H + 0.8, 0),
      t,
    );
  add(bag, M.galv, roundedBox(4, 3.2, 0.1, 0.01, 0.002, 1).translate(-5, 1.6, W / 2 + 0.02), t);
  for (const x of [2, 6, 10])
    add(
      bag,
      M.granite,
      roundedBox(1.6, 1.1, 0.08, 0.01, 0.002, 1).translate(x, 2.4, W / 2 + 0.02),
      t,
    );
}

/** Đèn đường mạ kẽm như ở KTX (cột 7 m một tay). */
function lamp(bag: Bag, x: number, z: number, yaw: number): void {
  const t = new Matrix4().makeTranslation(x, 0, z).multiply(new Matrix4().makeRotationY(yaw));
  const H = 7;
  add(bag, M.galv, new CylinderGeometry(0.07, 0.11, H, 10).translate(0, H / 2, 0), t);
  add(
    bag,
    M.galv,
    tube(
      [V(0, H - 1.4, 0), V(0.4, H - 0.4, 0), V(1.2, H + 0.05, 0), V(1.7, H + 0.1, 0)],
      0.045,
      8,
      16,
      false,
    ),
    t,
  );
  add(bag, M.ledHead, roundedBox(0.62, 0.08, 0.32, 0.03, 0.01, 1).translate(1.95, H + 0.1, 0), t);
}

/** Lá rơi: thẻ lá nhỏ trên mặt nước và vài lá đang rơi trên đường gần cầu. */
function leaves(): Part[] {
  const r = rng(91);
  const card = () => roundedBox(0.09, 0.004, 0.05, 0.02, 0.001, 1);
  const dry: BufferGeometry[] = [];
  const green: BufferGeometry[] = [];
  for (let i = 0; i < 160; i++) {
    const x = BX - 30 + r() * 60;
    const z = 194 + r() * 14;
    if (canalDist(x, z) > WATER_HALF) continue;
    const g = card()
      .rotateY(r() * 6.28)
      .translate(x, WATER_Y + 0.01, z);
    (r() < 0.7 ? dry : green).push(g);
  }
  return [
    { name: "life_leaves_dry", geometry: merge(dry), material: MW.leafDry },
    { name: "life_leaves_green", geometry: merge(green), material: MW.leafGreen },
  ];
}

/** Cây hai bờ rạch (cây lá rộng, ít cau), chừa đầu cầu và lòng đường. */
function bankTrees(parts: Part[]): void {
  const r = rng(53);
  const inst: Matrix4[][] = [[], [], []];
  const colors: [number, number, number][][] = [[], [], []];
  const palmInst: Matrix4[] = [];
  for (let i = 0; i < CANAL.length - 1; i++) {
    const [ax, az] = CANAL[i];
    const [bx, bz] = CANAL[i + 1];
    const l = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / l;
    const nz = (bx - ax) / l;
    for (let s = 0; s < l; s += 5 + r() * 4)
      for (const side of [-1, 1]) {
        const off = BANK + 1 + r() * 6;
        const x = ax + ((bx - ax) * s) / l + nx * off * side;
        const z = az + ((bz - az) * s) / l + nz * off * side;
        if (Math.abs(x - BX) < BW / 2 + 5) continue; // đầu cầu
        if (x > -60 && x < -30 && z < 185 && z > 138) continue; // đường lên N1
        if (r() < 0.12) continue;
        if (r() < 0.12) {
          palmInst.push(
            new Matrix4()
              .makeTranslation(x, linkGround(x, z), z)
              .multiply(new Matrix4().makeScale(0.45, 0.36 + r() * 0.08, 0.45)),
          );
          continue;
        }
        const sp = Math.floor(r() * 3);
        const k = 0.95 + r() * 0.5;
        inst[sp].push(
          new Matrix4()
            .makeTranslation(x, linkGround(x, z), z)
            .multiply(new Matrix4().makeRotationY(r() * 6.28))
            .multiply(new Matrix4().makeScale(k, k * (0.9 + r() * 0.3), k)),
        );
        const light = 0.85 + r() * 0.25;
        colors[sp].push([light, light, light * 0.92]);
      }
  }
  for (let sp = 0; sp < 3; sp++) {
    if (!inst[sp].length) continue;
    const g = treeGeometry(sp, true);
    parts.push(
      { name: `link_tree_trunk_${sp}`, geometry: g.trunk, material: M.trunk, instances: inst[sp] },
      {
        name: `link_tree_core_${sp}`,
        geometry: g.core,
        material: M.crownCore,
        instances: inst[sp],
      },
      {
        name: `link_tree_leaves_${sp}`,
        geometry: g.leaves,
        material: M.leaves,
        instances: inst[sp],
        instanceColors: colors[sp],
      },
    );
  }
  const palm = palmGeometry();
  if (palmInst.length)
    parts.push(
      { name: "link_palm_trunk", geometry: palm.trunk, material: M.palmTrunk, instances: palmInst },
      { name: "link_palm_fronds", geometry: palm.fronds, material: M.palm, instances: palmInst },
    );
}

/**
 * Tim đường nhựa (hệ cũ). Phía KTX: đầu đường nằm trong lòng đường bao KTX (cách tim 1,8 m, đường bao bê tông
 * thấp hơn nhựa 2 cm; gò sân đã hạ phẳng quanh đường bao nên không còn phủ mất cuối đường nhựa). Vào cầu thẳng
 * 5 m: bẻ góc ngay đầu cầu làm gãy vạch mép, mố đè nhựa.
 */
const ROAD_S: [number, number][] = [
  [-22, 246],
  [-34, 236],
  [BX, BZ1 + 6],
  [BX, BZ1],
];
const ROAD_N: [number, number][] = [
  [BX, BZ0],
  // Ra khỏi cầu thẳng 6 m như đầu phía KTX: nắp đường vuông góc với mép cầu, không hở khe chéo.
  [BX, BZ0 - 6],
  [-44.5, 170],
  [-46, 152],
  [-50, 140],
  [-58, 131],
];
/** Cột đèn (x, z, góc xoay): tay đèn chĩa ra lòng đường. */
const LAMPS: [number, number, number][] = [
  [-39.5, 160, Math.PI],
  [-39.5, 140, Math.PI],
  [-36, 226.5, -2.247],
];

export function lienketModel(): ModelSpec {
  const bag: Bag = new Map();
  const parts: Part[] = [ground(), { name: "link_water", geometry: water(), material: MW.water }];
  // Đường: từ đường bao KTX (−22, 244) xuống đầu cầu nam, qua cầu, lên phía tây nam tòa N1.
  // Mặt cầu, và dốc 3 m ở hai đầu cầu từ mặt đường (0) lên mặt cầu: đường nhựa tự lên dốc tới mép cầu nên vạch mép
  // chạy tới gờ cầu (bản trước có tấm dốc riêng đè lên cuối đường, vạch dừng cụt trước cầu).
  const yRoad = (x: number, z: number) => {
    if (Math.abs(x - BX) < BW) {
      if (z >= BZ0 && z <= BZ1) return deckY(z);
      if (z > BZ0 - RAMP && z < BZ0) return deckY(BZ0) * (1 - (BZ0 - z) / RAMP);
      if (z > BZ1 && z < BZ1 + RAMP) return deckY(BZ1) * (1 - (z - BZ1) / RAMP);
    }
    return Math.max(0, linkGround(x, z));
  };
  road(bag, ROAD_S, 7, yRoad, { end: BW - 1.8 });
  road(bag, ROAD_N, 7, yRoad, { start: BW - 1.8 });
  bridge(bag);
  blueShed(bag);
  for (const [x, z, yaw] of LAMPS) {
    // Chân cột cách tim đường > nửa bề rộng + 1 m (soát lượt hai: cột từng đứng giữa lòng đường đầu cầu).
    for (const pts of [ROAD_S, ROAD_N])
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 7 / 2 + 1)
          throw new Error(`Cột đèn đoạn nối (${x}; ${z}) đứng trong lòng đường`);
      }
    lamp(bag, x, z, yaw);
  }
  bankTrees(parts);
  parts.push(...bagParts(bag, "link"));
  const root: SceneNode = {
    name: "link_site",
    matrix: at(LECH_3_7[0], 0, LECH_3_7[1]),
    parts,
    children: [{ name: "life_leaves", parts: leaves() }],
  };
  return {
    name: "lienket",
    roots: [root],
    maxTriangles: 125_000,
    extras: {
      attribution:
        "Rạch, cầu, đường, nhà mái tôn: đo trên ảnh vệ tinh Esri World Imagery đã đặt lưới hệ cảnh.",
    },
  };
}

void rod;
