// Đoạn nối KTX → Cơ sở N (story 14.9, dựng từ bản thử cổng b 13/12/2026): rạch hai bờ cây, cầu bê tông có lan
// can, đường từ đường bao KTX qua cầu lên nút giao phía tây nam tòa N1, nhà mái tôn xanh cạnh đầu cầu, lá khô
// nổi trên mặt nước. Vị trí đo trên ảnh vệ tinh Esri đã đặt lưới (`do-lech/route-grid.png`, 3,4 điểm ảnh mỗi
// mét): cầu ở x −48..−40, z 182–222; nhà mái xanh x −78..−51, z 225–249; tòa N1 góc nam ở (−41, 138).
// Các số trong tệp viết ở KHUNG MẶT BẰNG CŨ (trước story 3.7), như lúc đo; nút gốc dời `LECH_3_7` (44, −45) đưa cả
// đoạn nối sang khung mới, cùng campus-n và KTX. `linkGround`, `deckY` nhận tọa độ khung cũ: điểm cảnh trừ
// LECH_3_7 trước khi gọi. Mặt đất của đoạn nối thấp hơn mặt đất campus-n và KTX 3 cm, để chỗ chồng nhau vẫn
// thấy mặt đất của hai mô hình kia. Lá rơi trong không trung là hệ hạt lúc chạy (story 14.11), không nằm ở đây.
import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4, Vector3 } from "three";
import {
  downpipe,
  GREY,
  glassDoor,
  glaze,
  type Kit,
  kitParts,
  louvre,
  newKit,
  plainWall,
  plinth,
  type Rect,
  reveal,
  rollerDoor,
  steelDoor,
  stoop,
  wallAc,
  wallBox,
  wallLight,
  windowIn,
} from "../campus/detail.ts";
import { Frame, hash, Mb, type Rgb, type V3 } from "../campus/kit.ts";
import { LECH_3_7, SOUTH_EDGE_Z } from "../campus/plan.ts";
import { palmGeometry, rng, treeGeometry } from "../campus/props.ts";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { clipZ, merge, roundedBox, tube } from "../lib/shapes.ts";
import {
  BANK,
  BW,
  BX,
  BZ0,
  BZ1,
  CANAL,
  canalDist,
  deckY,
  fillet,
  JOIN,
  linkGround,
  linkRoadY,
  ROAD_N,
  ROAD_S,
  smooth,
  WATER_HALF,
} from "./canal.ts";
import { add, type Bag, bagParts, M, mat, quad, TEX } from "./ktx.ts";
import { type Corner, EAST, LINE, LINK_BEND, LINK_START, LINK_W, WEST, YARD } from "./ngaba.ts";

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

const WATER_Y = -0.85;

const MW = {
  water: mat("l-water", "#2f4a43", 0.06, 0.0, { clearcoat: 1, clearcoatRoughness: 0.02 }),
  asphalt: mat("l-asphalt", "#55575a", 0.92, 0, { map: TEX.speckle }),
  lineWhite: mat("l-line", "#e9e7e1", 0.7),
  tin: mat("l-tin", "#ffffff", 0.42, 0.35),
  wall: mat("l-wall", "#ffffff", 0.86),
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

/** Mép nối với mặt bằng Cơ sở N (khung cũ). */
const EDGE_N = SOUTH_EDGE_Z - LECH_3_7[1];
/** Phần còn lại phía nam mặt z = `z0`. */
function keepSouth(g: BufferGeometry, z0: number): BufferGeometry {
  // `clipZ` giữ phía z nhỏ: xoay nửa vòng quanh trục đứng, cắt, rồi xoay lại.
  const turn = new Matrix4().makeRotationY(Math.PI);
  const c = clipZ(g.clone().applyMatrix4(turn), -z0);
  return c.applyMatrix4(turn);
}

/**
 * Đường nhựa hai vạch trắng mép theo đường gấp khúc `pts`, rộng `w`. `ends`: bề rộng ở đầu (`start`) hay cuối
 * (`end`) đường, thu dần trong 5 m (đầu cầu: mặt cầu hẹp hơn đường).
 */
function road(
  bag: Bag,
  k: Kit,
  raw: [number, number][],
  w: number,
  y: (x: number, z: number) => number,
  ends: {
    start?: number;
    end?: number;
    trim0?: number;
    trim1?: number;
    joinZ?: number;
    open?: [number, number];
    bend?: number;
  } = {},
): void {
  const pts = fillet(raw, ends.bend ?? 9);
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
    const ts = Array.from({ length: n }, (_, k) => k / n);
    // Chỗ vạch bắt đầu sau góc bo: thêm đúng một điểm mẫu.
    if (i === 0 && ends.open) {
      const l = Math.hypot(bx - ax, bz - az);
      ts.push(...ends.open.map((s) => s / l));
      ts.sort((p, q) => p - q);
    }
    for (const t of ts) {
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
  /** Gần mép nối với khuôn viên (4 m cuối): nhựa nở ra và nâng lên cho khớp bó vỉa, mặt đường bên kia. */
  const near = (z: number): number => {
    if (ends.joinZ === undefined) return 0;
    const t = Math.max(0, Math.min(1, 1 - (z - ends.joinZ) / 4));
    return t * t * (3 - 2 * t);
  };
  const ew = (i: number): number => hw(i) + JOIN.wide * near(dense[i][1]);
  const lift0 = (z: number): number => JOIN.up * near(z);
  const strip = (
    half0: (i: number) => number,
    half1: (i: number) => number,
    lift: number,
    from = 0,
  ): BufferGeometry => {
    const pos: number[] = [];
    const uv: number[] = [];
    const edge = dense.map(([x, z], i) => ({ x, z, ox: offs[i][0], oz: offs[i][1] }));
    for (let i = 0; i < edge.length - 1; i++) {
      if (along[i] < from - 1e-6) continue;
      const a = edge[i];
      const b = edge[i + 1];
      const p = (e: typeof a, h: number) => [
        e.x + e.ox * h,
        y(e.x + e.ox * h, e.z + e.oz * h) + lift0(e.z + e.oz * h) + lift,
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
      (i) => -ew(i),
      (i) => ew(i),
      0.05,
    ),
  );
  add(
    bag,
    MW.lineWhite,
    strip(
      (i) => hw(i) - LINE[1],
      (i) => hw(i) - LINE[0],
      0.06,
      ends.open?.[1],
    ),
  );
  add(
    bag,
    MW.lineWhite,
    strip(
      (i) => -hw(i) + LINE[0],
      (i) => -hw(i) + LINE[1],
      0.06,
      ends.open?.[0],
    ),
  );
  // Bó vỉa bê tông thấp hai mép: đoạn đúc 1 m, mép vát, nhô 4 cm trên cỏ; bỏ ở chỗ đường nhập vào đường khác và
  // sát đầu cầu.
  const pos = (i: number, off: number): V3 => {
    const x = dense[i][0] + offs[i][0] * off;
    const z = dense[i][1] + offs[i][1] * off;
    return [x, y(x, z) + lift0(z), z];
  };
  for (const s of [-1, 1])
    for (let i = 0; i + 1 < dense.length; i++) {
      const from = ends.open ? ends.open[s < 0 ? 0 : 1] - 1e-6 : (ends.trim0 ?? 0);
      if (along[i] < from || total - along[i + 1] < (ends.trim1 ?? 0)) continue;
      const sec: [number, number][] = [
        [0, 0.045],
        [0.015, 0.1],
        [0.04, 0.12],
        [0.17, 0.12],
        [0.2, 0.09],
        [0.21, -0.12],
      ];
      const v = 0.8 + 0.12 * hash(i, s + 3, 9);
      for (let q = 0; q + 1 < sec.length; q++) {
        const at = (ii: number, k0: number): V3 => {
          const c = pos(ii, s * (ew(ii) + sec[k0][0]));
          return [c[0], c[1] + sec[k0][1], c[2]];
        };
        const uv: [number, number][] = [
          [along[i], q * 0.3],
          [along[i + 1], q * 0.3],
          [along[i + 1], q * 0.3 + 0.3],
          [along[i], q * 0.3 + 0.3],
        ];
        const P = [at(i, q), at(i + 1, q), at(i + 1, q + 1), at(i, q + 1)];
        const up =
          (P[1][2] - P[0][2]) * (P[3][0] - P[0][0]) - (P[1][0] - P[0][0]) * (P[3][2] - P[0][2]);
        const c: Rgb = [v, v, v * 0.98];
        const fwd = q === sec.length - 2 || Math.abs(up) < 1e-6 ? s > 0 : up > 0;
        if (fwd) k.stone.quad(P[0], P[1], P[2], P[3], { c, uv });
        else k.stone.quad(P[3], P[2], P[1], P[0], { c, uv: [uv[3], uv[2], uv[1], uv[0]] });
      }
    }
}

/**
 * Góc bo ở ngã ba với đường bao ký túc xá: nhựa lấp phần giữa góc nhọn cũ và cung bo, vạch mép chạy đồng tâm với cung nên
 * tiếp tuyến với vạch thẳng ở cả hai đầu. `kerb`: bó vỉa nổi như đường ra cầu, hạ dần về dải viền phẳng của đường bao;
 * không thì chỉ có dải viền phẳng.
 */
function cornerPatch(bag: Bag, k: Kit, c: Corner, kerb: boolean): void {
  const flat = (a: [number, number][], y: number) => {
    const pos: number[] = [];
    for (let t = 0; t + 2 < a.length; t += 3) {
      const [p, q, r] = [a[t], a[t + 1], a[t + 2]];
      const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
      for (const [x, z] of up > 0 ? [p, q, r] : [p, r, q]) pos.push(x, y, z);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    const uv: number[] = [];
    for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / 5, pos[i + 2] / 5);
    g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  };
  /** Điểm thứ i của cung, dịch `d` mét về phía lòng đường (âm là vào cỏ). */
  const at = (i: number, d: number): [number, number] => {
    const f = (c.r + d) / c.r;
    return [c.c[0] + (c.arc[i][0] - c.c[0]) * f, c.c[1] + (c.arc[i][1] - c.c[1]) * f];
  };
  const n = c.arc.length - 1;
  const band = (d0: number, d1: number) =>
    Array.from({ length: n }, (_, i) => [
      at(i, d0),
      at(i + 1, d0),
      at(i + 1, d1),
      at(i, d0),
      at(i + 1, d1),
      at(i, d1),
    ]).flat();
  add(
    bag,
    MW.asphalt,
    flat(
      Array.from({ length: n }, (_, i) => [c.p, c.arc[i], c.arc[i + 1]]).flat() as [
        number,
        number,
      ][],
      0.052,
    ),
  );
  add(bag, MW.lineWhite, flat(band(LINE[0], LINE[1]), 0.06));
  if (!kerb) {
    k.stone.add(flat(band(-0.25, 0), 0.053), [0.78, 0.77, 0.73]);
    return;
  }
  const sec: [number, number][] = [
    [0, 0.045],
    [0.015, 0.1],
    [0.04, 0.12],
    [0.17, 0.12],
    [0.2, 0.09],
    [0.21, -0.12],
  ];
  for (let i = 0; i < n; i++)
    for (let q = 0; q + 1 < sec.length; q++) {
      // Một phần ba cuối cung: bó vỉa thấp dần về dải viền phẳng.
      const low = (j: number) => 1 - 0.62 * Math.max(0, (j / n - 0.62) / 0.38);
      const v = (j: number, s: number): V3 => {
        const [x, z] = at(j, -sec[s][0]);
        return [x, sec[s][1] > 0 ? sec[s][1] * low(j) + 0.01 * (1 - low(j)) : sec[s][1], z];
      };
      const P = [v(i, q), v(i + 1, q), v(i + 1, q + 1), v(i, q + 1)];
      const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]];
      const e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
      const f = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      // Mặt trước quay ra lòng đường, mặt trên ngửa, mặt sau quay vào cỏ.
      const [ox, oz] = [c.arc[i][0] - c.c[0], c.arc[i][1] - c.c[1]];
      const back = q === sec.length - 2 ? -1 : 1;
      const good = q === 0 || back < 0 ? (f[0] * ox + f[2] * oz) * back > 0 : f[1] > 0;
      const tone = 0.8 + 0.12 * hash(i, q, 5);
      const col: Rgb = [tone, tone, tone * 0.98];
      if (good) k.stone.quad(P[0], P[1], P[2], P[3], { c: col });
      else k.stone.quad(P[3], P[2], P[1], P[0], { c: col });
    }
}

/** Khung đặt trong hệ đoạn nối: gốc (x, y, z), mặt quay về (nx, nz). */
const fr = (x: number, y: number, z: number, nx: number, nz: number) =>
  new Frame([x, y, z], [nx, nz]);

/**
 * Cầu bản bê tông: dầm biên có gờ nước, gờ chắn bánh vát mép từng đoạn đúc 2,5 m, lan can cột thép bản thon đầu
 * hàn trên bản đế bắt bu lông, tay vịn ống lớn và ba thanh ống nhỏ, trụ đầu cầu có mũ vát, khe co giãn, ống thoát
 * nước mặt cầu, tường cánh dốc theo bờ rạch, trụ giữa đứng dưới nước.
 */
function bridge(bag: Bag, k: Kit): void {
  const n = 32;
  const len = BZ1 - BZ0;
  const inner = BW / 2 - 0.9; // mép lòng đường
  const x0 = BX - inner;
  const x1 = BX + inner;
  const zAt = (i: number) => BZ0 + (len * i) / n;
  const deck: BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const [za, zb] = [zAt(i), zAt(i + 1)];
    const [ya, yb] = [deckY(za), deckY(zb)];
    // Mặt nhựa theo đúng tọa độ như đường hai đầu cầu (một vòng vân mỗi 5 m).
    const g = quad(
      V(x0, ya + 0.05, za),
      V(x0, yb + 0.05, zb),
      V(x1, yb + 0.05, zb),
      V(x1, ya + 0.05, za),
    );
    const uv = g.getAttribute("uv");
    const p = g.getAttribute("position");
    for (let q = 0; q < uv.count; q++) uv.setXY(q, p.getX(q) / 5, p.getZ(q) / 5);
    add(bag, MW.asphalt, g);
    // Bản đáy và mặt bên dầm biên liền theo cung (hai bậc: gờ trên nhô, dầm dưới lùi).
    for (const s of [-1, 1]) {
      const lip = BX + s * (BW / 2 + 0.06);
      const web = BX + s * (BW / 2 - 0.1);
      const strip = (xa: number, da: number, xb: number, db: number) => {
        const q = [V(xa, ya + da, za), V(xa, yb + da, zb), V(xb, yb + db, zb), V(xb, ya + db, za)];
        deck.push(s > 0 ? quad(q[3], q[2], q[1], q[0]) : quad(q[0], q[1], q[2], q[3]));
      };
      strip(lip, -0.16, lip, 0.3);
      strip(lip - s * 0.05, -0.2, lip, -0.16);
      strip(web, -0.2, lip - s * 0.05, -0.2);
      strip(web, -0.72, web, -0.2);
    }
    deck.push(
      quad(
        V(BX - BW / 2 + 0.1, ya - 0.72, za),
        V(BX + BW / 2 - 0.1, ya - 0.72, za),
        V(BX + BW / 2 - 0.1, yb - 0.72, zb),
        V(BX - BW / 2 + 0.1, yb - 0.72, zb),
      ),
    );
  }
  // Mặt đứng dầm biên quay ra ngoài: `quad` tính pháp tuyến theo chiều đỉnh, kiểm lại cho chắc.
  for (const g of deck) outward(g);
  add(bag, M.concrete, merge(deck));

  // Gờ chắn bánh và lề hẹp: đoạn đúc 2,5 m, mép vát 3 cm, khe 1 cm.
  const seg = 16;
  for (const s of [-1, 1])
    for (let i = 0; i < seg; i++) {
      const za = BZ0 + (len * i) / seg + 0.005;
      const zb = BZ0 + (len * (i + 1)) / seg - 0.005;
      slopeBar(
        k.stone,
        za,
        zb,
        [
          [BX + s * inner, 0.0],
          [BX + s * (inner + 0.03), 0.19],
          [BX + s * (inner + 0.07), 0.22],
          [BX + s * (BW / 2 + 0.03), 0.24],
          [BX + s * (BW / 2 + 0.06), 0.21],
        ],
        s,
        i,
      );
    }

  // Lan can.
  const X = BW / 2 - 0.22;
  const top = (z: number) => deckY(z) + 0.23;
  const bays = Math.round((len - 1.6) / 1.9);
  for (const s of [-1, 1]) {
    const x = BX + s * X;
    for (let i = 0; i <= bays; i++) {
      const z = BZ0 + 0.8 + ((len - 1.6) * i) / bays;
      const y = top(z);
      const f = fr(x, y, z, s, 0);
      // Bản đế, bốn bu lông.
      k.alu.box(f, -0.09, 0.09, 0, 0.018, -0.1, 0.1, { b: 0.005, skip: "d" });
      for (const [a, b] of [
        [-0.06, -0.07],
        [0.06, -0.07],
        [-0.06, 0.07],
        [0.06, 0.07],
      ])
        k.dark.rod(f.pt(a, 0.018, b), f.pt(a, 0.036, b), 0.011, 6);
      // Cột: hai bản thép 10 mm thon từ 16 cm xuống 7 cm, cách nhau 5 cm, nghiêng nhẹ vào trong ở đầu.
      for (const dx of [-0.03, 0.03]) plate(k.alu, f, dx, 0.01, 1.0);
      for (const h of [0.28, 0.52, 0.76])
        k.alu.rod(f.pt(-0.034, h, profileZ(h)), f.pt(0.034, h, profileZ(h)), 0.028, 8);
    }
    // Thanh ống theo cung cầu, nối qua mọi cột, hai đầu cắm vào trụ đầu cầu.
    const rail = (h: number, r: number, dz: number, m: Mb) => {
      const N = 32;
      for (let i = 0; i < N; i++) {
        const [za, zb] = [
          BZ0 + 0.1 + ((len - 0.2) * i) / N,
          BZ0 + 0.1 + ((len - 0.2) * (i + 1)) / N,
        ];
        m.rod([x + s * dz, top(za) + h, za], [x + s * dz, top(zb) + h, zb], r, r > 0.03 ? 12 : 8);
      }
    };
    rail(1.03, 0.042, profileZ(1.0), k.alu);
    for (const h of [0.28, 0.52, 0.76]) rail(h, 0.019, profileZ(h), k.alu);
    // Trụ đầu cầu: thân vát, mũ nhô, chân đế; vạch phản quang trắng đỏ.
    for (const [z, dir] of [
      [BZ0, -1],
      [BZ1, 1],
    ] as const) {
      const f = fr(x, deckY(z), z + dir * 0.12, 0, dir);
      k.stone.box(f, -0.27, 0.27, -0.5, 0.42, -0.27, 0.27, { b: 0.02, skip: "d", c: GREY(0.66) });
      k.stone.box(f, -0.22, 0.22, 0.42, 1.24, -0.22, 0.22, { b: 0.035, skip: "d", c: GREY(0.74) });
      k.stone.box(f, -0.27, 0.27, 1.24, 1.33, -0.27, 0.27, { b: 0.03, c: GREY(0.66) });
      for (const [a, c] of [
        [0.66, [0.72, 0.09, 0.06] as Rgb],
        [0.8, [0.93, 0.93, 0.92] as Rgb],
        [0.94, [0.72, 0.09, 0.06] as Rgb],
      ] as const)
        k.wall.box(f, -0.13, 0.13, a, a + 0.12, 0.215, 0.228, { b: 0.004, skip: "k", c });
      // Tường cánh: chạy ra 4,2 m, hạ dần theo bờ, mép trên vát.
      const L = 4.2;
      const w = 0.3;
      const y0 = deckY(z);
      const zw = z + dir * 0.35;
      const xo = x + s * 0.05;
      const A = (t: number): [number, number] => [xo + s * t * 1.5, zw + dir * L * t];
      const N = 5;
      for (let i = 0; i < N; i++) {
        const [t0, t1] = [i / N, (i + 1) / N];
        const [p0, p1] = [A(t0), A(t1)];
        const [h0, h1] = [y0 + 0.36 - 0.32 * t0, y0 + 0.36 - 0.32 * t1];
        wing(k.stone, p0, p1, h0, h1, -1.4, w, s * dir, i === N - 1);
      }
    }
  }
  // Khe co giãn hai đầu: hai nẹp thép, khe cao su tối.
  for (const z of [BZ0 + 0.18, BZ1 - 0.18]) {
    const y = deckY(z) + 0.05;
    const f = fr(BX, y, z, 0, 1);
    for (const d of [-0.055, 0.055])
      k.alu.box(f, -inner, inner, -0.02, 0.008, d - 0.025, d + 0.025, {
        b: 0.004,
        skip: "dlr",
        c: GREY(0.6),
      });
    k.dark.box(f, -inner, inner, -0.02, 0.003, -0.03, 0.03, { b: 0, skip: "dlrkf" });
  }
  // Hố thu nước sát gờ và ống xả thò dưới dầm.
  for (const s of [-1, 1])
    for (const z of [BZ0 + 7, BZ0 + 20, BZ1 - 7]) {
      const y = deckY(z);
      const f = fr(BX + s * (inner - 0.16), y + 0.05, z, s, 0);
      k.dark.box(f, -0.24, 0.24, -0.02, 0.004, -0.11, 0.11, { b: 0, skip: "d" });
      for (let i = 0; i < 9; i++)
        k.alu.box(f, -0.22 + i * 0.052, -0.196 + i * 0.052, 0, 0.012, -0.1, 0.1, {
          b: 0.002,
          skip: "d",
          c: GREY(0.45),
        });
      const xo = BX + s * (BW / 2 + 0.02);
      k.wall.rod([xo, y - 0.3, z], [xo + s * 0.1, y - 1.02, z], 0.055, 10, GREY(0.7));
    }
  // Mố hai bờ và trụ giữa: xà mũ trên ba cọc tròn.
  for (const z of [BZ0 + 3.5, BZ1 - 3.5]) {
    const f = fr(BX, 0, z, 0, 1);
    k.stone.box(f, -BW / 2 - 0.3, BW / 2 + 0.3, -2.3, deckY(z) - 0.72, -0.45, 0.45, {
      b: 0.03,
      c: GREY(0.56),
    });
  }
  for (const z of [(BZ0 + BZ1) / 2 - 5.5, (BZ0 + BZ1) / 2 + 5.5]) {
    const f = fr(BX, deckY(z) - 0.72, z, 0, 1);
    k.stone.box(f, -BW / 2 + 0.15, BW / 2 - 0.15, -0.55, 0.01, -0.45, 0.45, {
      b: 0.04,
      skip: "t",
      c: GREY(0.6),
    });
    for (const dx of [-2.6, 0, 2.6])
      k.stone.rod(f.pt(dx, -3, 0), f.pt(dx, -0.52, 0), 0.32, 18, GREY(0.55));
  }
}

/** Độ nghiêng ra ngoài của tay vịn so với chân cột (m) tại độ cao h. */
const profileZ = (h: number) => 0.045 * h;

/** Bản thép đứng thon đầu, dày `t`, mặt dẹt vuông góc với lan can. */
function plate(m: Mb, f: Frame, dx: number, t: number, h: number): void {
  const zAt = (y: number): [number, number] => {
    const w = 0.08 - 0.042 * (y / h) ** 0.8;
    return [profileZ(y) - w, profileZ(y) + w];
  };
  const N = 4;
  for (let i = 0; i < N; i++) {
    const [a, b] = [0.015 + ((h - 0.015) * i) / N, 0.015 + ((h - 0.015) * (i + 1)) / N];
    const [a0, a1] = zAt(a);
    const [b0, b1] = zAt(b);
    const [l, r] = [dx - t / 2, dx + t / 2];
    m.quad(f.pt(r, a, a1), f.pt(r, a, a0), f.pt(r, b, b0), f.pt(r, b, b1));
    m.quad(f.pt(l, a, a0), f.pt(l, a, a1), f.pt(l, b, b1), f.pt(l, b, b0));
    m.quad(f.pt(l, a, a1), f.pt(r, a, a1), f.pt(r, b, b1), f.pt(l, b, b1));
    m.quad(f.pt(r, a, a0), f.pt(l, a, a0), f.pt(l, b, b0), f.pt(r, b, b0));
  }
}

/** Thanh gờ dọc cầu theo mặt cắt `sec` (x, cao so với mặt cầu) đi từ trong ra ngoài, nắp hai đầu. */
function slopeBar(
  m: Mb,
  za: number,
  zb: number,
  sec: [number, number][],
  s: number,
  id: number,
): void {
  const v = 0.86 + 0.1 * hash(id, s + 2, 6);
  const c: Rgb = [v, v, v * 0.98];
  const N = 2;
  for (let j = 0; j < N; j++) {
    const [z0, z1] = [za + ((zb - za) * j) / N, za + ((zb - za) * (j + 1)) / N];
    const [y0, y1] = [deckY(z0), deckY(z1)];
    for (let i = 0; i + 1 < sec.length; i++) {
      const [p, q] = [sec[i], sec[i + 1]];
      const a: V3 = [p[0], y0 + p[1], z0];
      const b: V3 = [p[0], y1 + p[1], z1];
      const d: V3 = [q[0], y1 + q[1], z1];
      const e: V3 = [q[0], y0 + q[1], z0];
      const uv: [number, number][] = [
        [z0, i],
        [z1, i],
        [z1, i + 0.4],
        [z0, i + 0.4],
      ];
      if (s > 0) m.quad(a, b, d, e, { c, uv });
      else m.quad(e, d, b, a, { c, uv: [uv[3], uv[2], uv[1], uv[0]] });
    }
  }
}

/** Một khúc tường cánh nghiêng: hai mặt, mặt trên vát, nắp cuối. */
function wing(
  m: Mb,
  p: [number, number],
  q: [number, number],
  h0: number,
  h1: number,
  y0: number,
  w: number,
  side: number,
  end: boolean,
): void {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const nx = (-(q[1] - p[1]) / L) * (w / 2);
  const nz = ((q[0] - p[0]) / L) * (w / 2);
  const b = 0.03;
  const P = (o: [number, number], k: number, y: number): V3 => [o[0] + nx * k, y, o[1] + nz * k];
  const c = GREY(0.62);
  const kb = 1 - (b * 2) / w;
  const quadOut = (a: V3, bb: V3, cc: V3, d: V3, out: V3) => {
    const u = V(bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]).cross(
      V(d[0] - a[0], d[1] - a[1], d[2] - a[2]),
    );
    const uv: [number, number][] = [
      [a[0] + a[2], a[1]],
      [bb[0] + bb[2], bb[1]],
      [cc[0] + cc[2], cc[1]],
      [d[0] + d[2], d[1]],
    ];
    if (u.x * out[0] + u.y * out[1] + u.z * out[2] > 0) m.quad(a, bb, cc, d, { c, uv });
    else m.quad(d, cc, bb, a, { c, uv: [uv[3], uv[2], uv[1], uv[0]] });
  };
  for (const s of [-1, 1]) {
    quadOut(P(p, s, y0), P(q, s, y0), P(q, s, h1 - b), P(p, s, h0 - b), [nx * s, 0, nz * s]);
    quadOut(P(p, s, h0 - b), P(q, s, h1 - b), P(q, s * kb, h1), P(p, s * kb, h0), [
      nx * s,
      0.1,
      nz * s,
    ]);
  }
  quadOut(P(p, -kb, h0), P(q, -kb, h1), P(q, kb, h1), P(p, kb, h0), [0, 1, 0]);
  if (end)
    quadOut(P(q, -1, y0), P(q, 1, y0), P(q, 1, h1 - b), P(q, -1, h1 - b), [
      q[0] - p[0],
      0,
      q[1] - p[1],
    ]);
  void side;
}

/** Lật tam giác của mặt dầm nếu pháp tuyến quay vào tim cầu (hoặc lên, với mặt đáy). */
function outward(g: BufferGeometry): void {
  const p = g.getAttribute("position");
  const n = g.getAttribute("normal");
  const cx = p.getX(0) - BX;
  const bad = Math.abs(n.getX(0)) > 0.5 ? n.getX(0) * cx < 0 : n.getY(0) > 0;
  if (!bad) return;
  for (let i = 0; i < p.count; i += 3) {
    const [x, y, z] = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)];
    p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
    p.setXYZ(i + 2, x, y, z);
  }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
}

type ShedSpec = {
  x: number;
  z: number;
  yaw: number;
  L: number;
  W: number;
  H: number;
  /** Màu tôn mái, màu tường. */
  tin: Rgb;
  wall: Rgb;
  /** Mặt dài phía −z và +z: khoang cửa theo thứ tự từ trái qua (nhìn từ ngoài). */
  front: string;
  rear: string;
  seed: number;
};

/**
 * Nhà kho mái tôn một tầng: khung cột nhô, tường xây có chân đá, mái tôn sóng vuông có nóc, máng xối và ống xuống,
 * cửa cuốn, cửa sổ song sắt lõm, cửa thép, mái hắt, quạt hút, cục nóng, bậc cửa.
 */
function shedHouse(k: Kit, roof: Mb, q: ShedSpec): void {
  const cx = q.x;
  const cz = q.z;
  const dir = (a: number): [number, number] => [Math.sin(q.yaw + a), Math.cos(q.yaw + a)];
  const { L, W, H, wall: c } = q;
  const rise = (W / 2) * 0.21;
  const faceAt = (a: number, d: number) => {
    const [nx, nz] = dir(a);
    return fr(cx + nx * d, 0, cz + nz * d, nx, nz);
  };
  const long = [
    { f: faceAt(0, W / 2), plan: q.front },
    { f: faceAt(Math.PI, W / 2), plan: q.rear },
  ];
  for (const { f, plan } of long) {
    const n = plan.length;
    const bw = L / n;
    const cuts: Rect[] = [];
    [...plan].forEach((kind, i) => {
      const xc = -L / 2 + bw * (i + 0.5);
      const y = 0.18;
      const r: Record<string, Rect> = {
        R: [xc - bw * 0.36, xc + bw * 0.36, y, y + 3.05],
        W: [xc - bw * 0.27, xc + bw * 0.27, y + 0.95, y + 2.35],
        D: [xc - 0.5, xc + 0.5, y, y + 2.2],
        G: [xc - bw * 0.32, xc + bw * 0.32, y, y + 2.6],
      };
      const hole = r[kind];
      if (!hole) {
        // Khoang đặc: chớp thoáng cao và cục nóng.
        louvre(k, f, [xc - 0.6, xc + 0.6, y + 2.6, y + 3.1], 0.005, GREY(0.62));
        wallAc(k, f, xc + 0.2, y + 1.55, { pipe: 1.5 });
        return;
      }
      cuts.push(hole);
      const [a, b, y0, y1] = hole;
      if (kind === "R") {
        reveal(k.wall, f, hole, 0.22, c);
        rollerDoor(k, f, hole, -0.2, q.seed % 2 ? [0.55, 0.6, 0.62] : [0.36, 0.44, 0.5]);
        k.wall.box(f, a - 0.12, b + 0.12, y1, y1 + 0.3, -0.05, 0.12, {
          b: 0.02,
          skip: "k",
          c: [c[0] * 0.92, c[1] * 0.92, c[2] * 0.92],
        });
      } else if (kind === "D") {
        reveal(k.wall, f, hole, 0.16, c);
        steelDoor(k, f, hole, -0.14, [0.2, 0.3, 0.36]);
      } else if (kind === "G") {
        reveal(k.wall, f, hole, 0.18, c);
        const m = (a + b) / 2;
        glaze(k, f, [a, m - 0.85, y0, y1], -0.14, { col: 0.9, ys: [y0, y0 + 0.75, y1 - 0.5, y1] });
        glaze(k, f, [m + 0.85, b, y0, y1], -0.14, { col: 0.9, ys: [y0, y0 + 0.75, y1 - 0.5, y1] });
        glassDoor(k, f, [m - 0.85, m + 0.85, y0, y1], -0.14, { transom: 0.45 });
      } else {
        windowIn(k, f, hole, {
          d: 0.18,
          ys: [y0, y1 - 0.42, y1],
          col: 0.62,
          sash: (_i, j) => j === 0,
          bars: true,
          into: k.alu,
          frame: GREY(0.62),
          wall: c,
        });
      }
      // Mái hắt tôn trên cửa, hai ke chống.
      if (kind !== "W") {
        const [p0, p1, h] = [a - 0.3, b + 0.3, y1 + (kind === "R" ? 0.52 : 0.35)];
        const D = kind === "R" ? 1.3 : 0.95;
        corrugated(roof, f, p0, p1, [h + 0.28, 0], [h, D], q.tin, 0.2);
        for (const x of [p0 + 0.12, p1 - 0.12]) {
          k.dark.box(f, x - 0.02, x + 0.02, h + 0.2, h + 0.24, 0, 0.05, { b: 0 });
          k.dark.rod(f.pt(x, h - 0.45, 0), f.pt(x, h - 0.01, D - 0.12), 0.016, 6);
          k.dark.rod(f.pt(x, h + 0.24, 0), f.pt(x, h - 0.01, D - 0.04), 0.014, 6);
        }
        stoop(k, f, a - 0.25, b + 0.25, 0.18, {
          n: 1,
          landing: kind === "R" ? 1.5 : 1.1,
          c: GREY(0.52),
        });
      } else
        k.wall.box(f, a - 0.15, b + 0.15, y1 + 0.12, y1 + 0.2, -0.01, 0.42, {
          b: 0.015,
          skip: "k",
          c,
        });
    });
    plainWall(k.plain, f, [-L / 2, L / 2, 0, H], cuts, c);
    plinth(k, f, -L / 2, L / 2, { h: 0.42, t: 0.035, cuts, c: GREY(0.4), w: bw / 4 });
    // Cột nhô giữa các khoang và giằng đầu tường.
    for (let i = 0; i <= n; i++) {
      const x = Math.max(-L / 2 + 0.13, Math.min(L / 2 - 0.13, -L / 2 + bw * i));
      k.wall.box(f, x - 0.13, x + 0.13, 0.42, H - 0.28, -0.02, 0.07, {
        b: 0.015,
        skip: "kd",
        c: [c[0] * 0.95, c[1] * 0.95, c[2] * 0.95],
      });
    }
    k.wall.box(f, -L / 2, L / 2, H - 0.28, H, -0.02, 0.09, {
      b: 0.015,
      skip: "k",
      c: [c[0] * 0.95, c[1] * 0.95, c[2] * 0.95],
    });
    // Máng xối chữ U dưới mép mái, ống xuống ở hai đầu và giữa.
    const ze = 0.62;
    const ye = H + 0.05;
    k.alu.box(f, -L / 2 - 0.5, L / 2 + 0.5, ye - 0.16, ye - 0.145, ze - 0.08, ze + 0.08, {
      b: 0,
      c: GREY(0.72),
    });
    for (const dz of [-0.08, 0.08])
      k.alu.box(f, -L / 2 - 0.5, L / 2 + 0.5, ye - 0.16, ye, ze + dz - 0.008, ze + dz + 0.008, {
        b: 0.003,
        c: GREY(0.72),
      });
    for (const x of [-L / 2 + 0.42, L / 2 - 0.42]) {
      downpipe(k.wall, f, x, 0, H - 0.5, GREY(0.7), 0.05);
      k.wall.rod(f.pt(x, H - 0.52, 0.095), f.pt(x, ye - 0.15, ze), 0.05, 10, GREY(0.7));
    }
    // Hai mái dốc.
    corrugated(
      roof,
      f,
      -L / 2 - 0.55,
      L / 2 + 0.55,
      [H + 0.14 + rise, -W / 2],
      [H + 0.1 - 0.62 * 0.21, 0.66],
      q.tin,
      0.25,
    );
    // Xà gồ và diềm mái.
    k.alu.box(f, -L / 2 - 0.55, L / 2 + 0.55, H - 0.06, H + 0.0, 0.5, 0.56, {
      b: 0.004,
      skip: "lr",
      c: GREY(0.55),
    });
  }
  // Hai đầu hồi: tường tam giác, cửa thoáng, quạt hút.
  for (const a of [Math.PI / 2, -Math.PI / 2]) {
    const f = faceAt(a, L / 2);
    const h: Rect[] = [
      [-W * 0.3 - 0.8, -W * 0.3 + 0.8, 1.15, 2.5],
      [W * 0.3 - 0.8, W * 0.3 + 0.8, 1.15, 2.5],
      [-0.55, 0.55, 0.18, 2.35],
    ];
    plainWall(k.plain, f, [-W / 2, W / 2, 0, H], h, c);
    const n = f.dir(0, 0, 1);
    const v = [f.pt(-W / 2, H, 0), f.pt(W / 2, H, 0), f.pt(0, H + rise, 0)].map((p, i) =>
      k.plain.v(
        p,
        n,
        [
          [-W / 2, 0],
          [W / 2, 0],
          [0, -rise],
        ][i] as [number, number],
        c,
      ),
    );
    k.plain.i.push(v[0], v[1], v[2]);
    for (const r of h.slice(0, 2))
      windowIn(k, f, r, {
        d: 0.18,
        ys: [r[2], r[3] - 0.42, r[3]],
        col: 0.55,
        sash: (_i, j) => j === 0,
        bars: true,
        into: k.alu,
        frame: GREY(0.62),
        wall: c,
      });
    reveal(k.wall, f, h[2], 0.16, c);
    steelDoor(k, f, h[2], -0.14, [0.2, 0.3, 0.36]);
    stoop(k, f, -0.8, 0.8, 0.18, { n: 1, landing: 1.0, c: GREY(0.52) });
    k.wall.box(f, -0.8, 0.8, 2.55, 2.64, -0.01, 0.6, { b: 0.015, skip: "k", c });
    plinth(k, f, -W / 2, W / 2, { h: 0.42, t: 0.035, cuts: [h[2]], c: GREY(0.4), w: 1.1 });
    k.wall.box(f, -W / 2, W / 2, H - 0.28, H, -0.02, 0.07, {
      b: 0.015,
      skip: "k",
      c: [c[0] * 0.95, c[1] * 0.95, c[2] * 0.95],
    });
    for (const x of [-W / 2 + 0.13, -W * 0.13, W * 0.13, W / 2 - 0.13])
      k.wall.box(f, x - 0.13, x + 0.13, 0.42, H - 0.28, -0.02, 0.07, {
        b: 0.015,
        skip: "kd",
        c: [c[0] * 0.95, c[1] * 0.95, c[2] * 0.95],
      });
    louvre(k, f, [-0.8, 0.8, H + 0.35, H + 0.35 + Math.min(0.9, rise * 0.45)], 0.005, GREY(0.6));
    wallAc(k, f, W * 0.13 + 1.0 - 1.9, 2.95);
    wallLight(k, f, 0.95, 2.1);
    wallBox(k, f, [1.0, 1.42, 1.1, 1.7]);
    // Diềm tôn chạy theo mép mái.
    for (const s of [-1, 1]) {
      const [xa, ya] = [0, H + 0.14 + rise + 0.05];
      const [xb, yb] = [s * (W / 2 + 0.66), H + 0.1 - 0.62 * 0.21 + 0.05];
      const z = 0.56;
      const P = (x: number, y: number, zz: number): V3 => f.pt(x, y, zz);
      const o = { c: [q.tin[0] * 0.8, q.tin[1] * 0.8, q.tin[2] * 0.8] as Rgb };
      if (s > 0) roof.quad(P(xa, ya - 0.22, z), P(xb, yb - 0.22, z), P(xb, yb, z), P(xa, ya, z), o);
      else roof.quad(P(xb, yb - 0.22, z), P(xa, ya - 0.22, z), P(xa, ya, z), P(xb, yb, z), o);
    }
  }
  // Úp nóc.
  const f = faceAt(0, 0);
  const yr = H + 0.14 + rise;
  for (const s of [-1, 1]) {
    const a = f.pt(-L / 2 - 0.57, yr + 0.07, 0);
    const b = f.pt(L / 2 + 0.57, yr + 0.07, 0);
    const cc = f.pt(L / 2 + 0.57, yr + 0.0, s * 0.32);
    const d = f.pt(-L / 2 - 0.57, yr + 0.0, s * 0.32);
    if (s > 0) roof.quad(d, cc, b, a, { c: q.tin });
    else roof.quad(a, b, cc, d, { c: q.tin });
  }
}

/**
 * Tôn sóng vuông chạy từ mép trên (y, z) tới mép dưới, trải ngang [x0, x1]; gân nhô 3 cm mỗi `pitch` mét, có mặt
 * dưới sẫm.
 */
function corrugated(
  m: Mb,
  f: Frame,
  x0: number,
  x1: number,
  hi: [number, number],
  lo: [number, number],
  c: Rgb,
  pitch: number,
): void {
  const dy = lo[0] - hi[0];
  const dz = lo[1] - hi[1];
  const l = Math.hypot(dy, dz);
  const n: [number, number] = [dz / l, -dy / l]; // (y, z) pháp tuyến lên trên
  const P = (x: number, t: number, h: number): V3 =>
    f.pt(x, hi[0] + dy * t + n[0] * h, hi[1] + dz * t + n[1] * h);
  const N = f.dir(0, n[0], n[1]);
  const cols = Math.max(2, Math.round((x1 - x0) / pitch));
  const w = (x1 - x0) / cols;
  const R = 0.03;
  for (let i = 0; i < cols; i++) {
    const a = x0 + w * i;
    const v = 0.93 + 0.1 * hash(i, Math.round(hi[0] * 9), 3);
    const cc: Rgb = [c[0] * v, c[1] * v, c[2] * v];
    const sh: Rgb = [cc[0] * 0.8, cc[1] * 0.8, cc[2] * 0.8];
    const q = [a, a + w * 0.62, a + w * 0.72, a + w * 0.9, a + w];
    const h = [0, 0, R, R, 0];
    for (let j = 0; j < 4; j++) {
      const flat = h[j] === h[j + 1];
      m.quad(
        P(q[j], 1, h[j]),
        P(q[j + 1], 1, h[j + 1]),
        P(q[j + 1], 0, h[j + 1]),
        P(q[j], 0, h[j]),
        {
          n: flat ? N : undefined,
          c: flat ? cc : sh,
        },
      );
    }
  }
  const nd = f.dir(0, -n[0], -n[1]);
  m.quad(P(x0, 0, -0.01), P(x1, 0, -0.01), P(x1, 1, -0.01), P(x0, 1, -0.01), {
    n: nd,
    c: [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55],
  });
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

/** Nhà thấp hai đầu cầu (khung cũ): kho mái xanh đo trên ảnh vệ tinh; ký hiệu khoang xem `shedHouse`. */
const SHEDS: ShedSpec[] = [
  {
    x: -64.5,
    z: 237,
    yaw: -0.33,
    L: 26,
    W: 17,
    H: 4.2,
    tin: [0.075, 0.18, 0.42],
    wall: [0.74, 0.72, 0.66],
    front: "WRDWGW",
    rear: "WWDRxW",
    seed: 1,
  },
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
  const yRoad = linkRoadY;
  const k = newKit();
  const tin = new Mb();
  road(bag, k, ROAD_S, LINK_W, yRoad, {
    end: BW - 1.8,
    trim1: 1.5,
    open: [LINK_START(-1), LINK_START(1)],
    bend: LINK_BEND,
  });
  for (const c of [WEST, EAST]) cornerPatch(bag, k, c, true);
  cornerPatch(bag, k, YARD, false);
  // Phía N1: đường dừng đúng mép nam của campus-n, nơi nhựa đường của khuôn viên nối tiếp (`LINK` ở street.ts).
  const north: Bag = new Map();
  const kn = newKit();
  road(north, kn, ROAD_N, 7, yRoad, { start: BW - 1.8, trim0: 1.5, joinZ: EDGE_N });
  for (const [m, list] of north) for (const g of list) add(bag, m, keepSouth(g, EDGE_N));
  k.stone.add(keepSouth(kn.stone.geo(), EDGE_N));
  bridge(bag, k);
  for (const q of SHEDS) shedHouse(k, tin, q);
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
  parts.push(...kitParts("link_low", k, { ground: null, wall: MW.wall, limit: 0.7 }));
  parts.push({ name: "link_low_roof", geometry: tin.geo(), material: MW.tin });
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
