// Người cho bản thử trang mở đầu lần năm (cổng b của bmad-ux, 13/12/2026), mức đời sống 2: sinh viên đi bộ ở
// xa và Lan đứng lái scooter. Dựng bằng khối vuốt theo khớp, không có nét mặt: người luôn quay lưng hoặc đứng
// xa máy (luật của người làm đồ án: người chất lượng cao, đứng xa, không thấy mặt).
//
// Tỷ lệ theo người Việt: nữ cao 1,60 m, nam 1,70 m; chân dài 0,83 chiều cao chuẩn, vai ở 0,81. Tư thế đặt bằng
// vị trí cổ chân và cổ tay; gối và khuỷu tính bằng IK hai khớp.
//
// Hệ trục: mét, Y lên, người hướng +X, Z sang phải người. Mỗi người là một nút gốc, gót chạm y = 0. Riêng
// `lan_scooter` có gốc trùng gốc mô hình scooter N-05 (sàn cao 0,16 m, tay nắm ở x 0,20, cao 0,99, cách
// tâm 0,18), nên đặt cùng vị trí và góc quay với xe.
import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Matrix4,
  SphereGeometry,
  Vector3,
} from "three";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { merge } from "../lib/shapes.ts";
import { mat, TEX } from "./ktx.ts";
import { type Half, ramp } from "./loft.ts";

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/**
 * Khối vuốt theo đường cong 3D: tiết diện siêu elip, trục a theo hướng trước – sau của đoạn (vuông góc với tiếp
 * tuyến và trục `side`), trục b theo `side` chiếu lên mặt cắt. Bịt hai đầu.
 */
function sweep(
  pts: Vector3[],
  half: Half,
  segs = 22,
  radial = 18,
  pow = 2,
  side = v(0, 0, 1),
): BufferGeometry {
  const curve = new CatmullRomCurve3(pts, false, "centripetal");
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const e = 2 / pow;
  const sgn = (x: number) => (x < 0 ? -1 : 1);
  const centers: Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const T = curve.getTangentAt(t).normalize();
    const S = side.clone().sub(T.clone().multiplyScalar(side.dot(T)));
    if (S.lengthSq() < 1e-8) S.set(1, 0, 0);
    S.normalize();
    const F = T.clone().cross(S).normalize();
    const [a, b] = half(t);
    centers.push(p);
    for (let j = 0; j < radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const cx = sgn(c) * Math.abs(c) ** e * a;
      const cy = sgn(s) * Math.abs(s) ** e * b;
      pos.push(p.x + F.x * cx + S.x * cy, p.y + F.y * cx + S.y * cy, p.z + F.z * cx + S.z * cy);
      uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b = i * radial + ((j + 1) % radial);
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + ((j + 1) % radial);
      idx.push(a, c, b, b, c, d);
    }
  for (const [ring, flip] of [
    [0, true],
    [segs, false],
  ] as const) {
    const ci = pos.length / 3;
    const p = centers[ring];
    pos.push(p.x, p.y, p.z);
    uv.push(0.5, ring / segs);
    for (let j = 0; j < radial; j++) {
      const a = ring * radial + j;
      const b = ring * radial + ((j + 1) % radial);
      if (flip) idx.push(ci, a, b);
      else idx.push(ci, b, a);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** Khối elip tâm c, bán trục (rx, ry, rz). */
const ell = (c: Vector3, rx: number, ry: number, rz: number, ws = 22, hs = 16) =>
  new SphereGeometry(1, ws, hs).scale(rx, ry, rz).translate(c.x, c.y, c.z).toNonIndexed();

/** IK hai khớp: trả về khớp giữa và điểm cuối (kéo về tầm với nếu đích quá xa). `pole` là hướng khớp giữa nhô ra. */
function ik(
  root: Vector3,
  target: Vector3,
  l1: number,
  l2: number,
  pole: Vector3,
): [Vector3, Vector3] {
  const d = target.clone().sub(root);
  let len = d.length();
  const max = (l1 + l2) * 0.999;
  if (len > max) {
    d.setLength(max);
    len = max;
  }
  const dir = d.clone().normalize();
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const pl = pole
    .clone()
    .sub(dir.clone().multiplyScalar(pole.dot(dir)))
    .normalize();
  const mid = root.clone().add(dir.clone().multiplyScalar(a)).add(pl.multiplyScalar(h));
  return [mid, root.clone().add(d)];
}

const lerp = (a: Vector3, b: Vector3, t: number) => a.clone().lerp(b, t);

// ---------- vật liệu ----------
const fabric = (name: string, color: string, rough = 0.94) =>
  mat(`ng-${name}`, color, rough, 0, { map: TEX.mottle });
const SKIN = mat("ng-skin", "#c39878", 0.62);
const HAIR = mat("ng-hair", "#16110e", 0.48);
const HELMET: PbrMaterial = {
  name: "helmet-white",
  color: "#f2f1ec",
  roughness: 0.35,
  metalness: 0,
  clearcoat: 0.6,
};
const HELMET_STRIPE: PbrMaterial = {
  name: "helmet-stripe",
  color: "#005f69",
  roughness: 0.4,
  metalness: 0,
};
const RUBBER = mat("ng-sole", "#d9d5cc", 0.8);

type Look = {
  height: number;
  male: boolean;
  top: PbrMaterial;
  /** Tay áo: 0,45 là cộc tới giữa bắp tay, 1 là tới khuỷu, 1,9 là dài tới gần cổ tay. */
  sleeve: number;
  bottom: PbrMaterial;
  skirt?: boolean;
  shoes: PbrMaterial;
  hair: "tail" | "long" | "short";
  bag?: { kind: "backpack" | "tote"; m: PbrMaterial };
  /** Mũ bảo hiểm nửa đầu trắng (đi xe đạp điện phải đội mũ, FR-48). */
  helmet?: boolean;
};

type Pose = {
  pelvis: Vector3;
  /** Nghiêng thân về trước (rad). */
  lean: number;
  /** Cổ chân trái (z âm), phải (z dương). */
  ankles: [Vector3, Vector3];
  /** Bàn chân ngóc mũi (rad, dương là mũi lên) và xoay quanh trục đứng (dương là mũi sang trái). */
  pitch: [number, number];
  yaw: [number, number];
  wrists: [Vector3, Vector3];
};

type Bag = Map<PbrMaterial, BufferGeometry[]>;
function put(bag: Bag, m: PbrMaterial, g: BufferGeometry): void {
  const list = bag.get(m) ?? [];
  list.push(g);
  bag.set(m, list);
}

function shoe(k: number, ankle: Vector3, pitch: number, yaw: number): BufferGeometry {
  const g = sweep(
    [
      v(-0.06 * k, -0.035 * k),
      v(0.02 * k, -0.04 * k),
      v(0.1 * k, -0.05 * k),
      v(0.165 * k, -0.056 * k),
    ],
    ramp([
      [0, 0.04 * k, 0.036 * k],
      [0.35, 0.042 * k, 0.044 * k],
      [0.75, 0.028 * k, 0.043 * k],
      [1, 0.016 * k, 0.03 * k],
    ]),
    16,
    16,
    2.6,
  );
  return g.applyMatrix4(
    new Matrix4()
      .makeTranslation(ankle.x, ankle.y, ankle.z)
      .multiply(new Matrix4().makeRotationY(yaw))
      .multiply(new Matrix4().makeRotationZ(pitch)),
  );
}

function person(look: Look, pose: Pose): Part[] {
  const k = look.height / 1.6;
  const bag: Bag = new Map();
  const { pelvis, lean } = pose;
  /** Điểm trên trục thân ở độ cao h (tính từ khớp hông), lệch trước x, ngang z. */
  const spine = (h: number, x = 0, z = 0) =>
    v(
      pelvis.x + h * Math.sin(lean) + x * Math.cos(lean),
      pelvis.y + h * Math.cos(lean) - x * Math.sin(lean),
      pelvis.z + z,
    );
  const m = look.male;
  const shW = (m ? 0.19 : 0.165) * k;
  const hipW = (m ? 0.088 : 0.085) * k;
  const thigh = 0.39 * k;
  const shin = 0.37 * k;
  const ua = 0.27 * k;
  const fa = 0.235 * k;

  // Thân dưới: quần hoặc váy.
  if (look.skirt) {
    put(
      bag,
      look.bottom,
      sweep(
        [spine(0.2 * k), spine(0.05 * k), spine(-0.15 * k), spine(-0.4 * k)],
        ramp([
          [0, 0.088 * k, 0.13 * k],
          [0.3, 0.11 * k, 0.165 * k],
          [1, 0.2 * k, 0.215 * k],
        ]),
        16,
        26,
        2.2,
      ),
    );
  } else {
    put(
      bag,
      look.bottom,
      sweep(
        [spine(-0.07 * k), spine(0.02 * k), spine(0.12 * k), spine(0.21 * k)],
        ramp([
          [0, 0.07 * k, 0.1 * k],
          [0.3, (m ? 0.1 : 0.106) * k, (m ? 0.155 : 0.165) * k],
          [0.75, 0.092 * k, (m ? 0.145 : 0.135) * k],
          [1, 0.09 * k, (m ? 0.142 : 0.13) * k],
        ]),
        14,
        22,
        2.3,
      ),
    );
  }
  // Áo: vạt áo thả ngoài quần, ngực, nách, vai.
  put(
    bag,
    look.top,
    sweep(
      [
        spine(0.07 * k),
        spine(0.17 * k),
        spine(0.31 * k, 0.005),
        spine(0.4 * k),
        spine(0.47 * k),
        spine(0.515 * k),
      ],
      ramp([
        [0, 0.112 * k, (m ? 0.16 : 0.168) * k],
        [0.22, 0.1 * k, (m ? 0.158 : 0.145) * k],
        [0.52, (m ? 0.12 : 0.118) * k, (m ? 0.182 : 0.158) * k],
        [0.72, 0.106 * k, (m ? 0.19 : 0.168) * k],
        [0.9, 0.08 * k, (m ? 0.17 : 0.15) * k],
        [1, 0.05 * k, 0.062 * k],
      ]),
      26,
      26,
      2.4,
    ),
  );
  // Cổ, đầu.
  put(
    bag,
    SKIN,
    sweep(
      [spine(0.47 * k), spine(0.53 * k, 0.005), spine(0.59 * k, 0.012)],
      () => [0.043 * k, 0.045 * k],
      6,
      14,
    ),
  );
  const head = spine(0.655 * k, 0.012 * k);
  put(bag, SKIN, ell(head, 0.092 * k, 0.112 * k, 0.077 * k));
  // Tai: hai khối nhỏ hai bên, phần lớn bị tóc che.
  for (const s of [-1, 1])
    put(bag, SKIN, ell(spine(0.64 * k, 0.0, s * 0.077 * k), 0.018 * k, 0.03 * k, 0.012 * k, 10, 8));
  // Mũ bảo hiểm: vỏ trắng dẹt trùm đỉnh đầu tới ngang trán, sọc xanh ngọc giữa đỉnh.
  if (look.helmet) {
    put(bag, HELMET, ell(spine(0.7 * k, -0.004 * k), 0.11 * k, 0.086 * k, 0.099 * k));
    put(bag, HELMET_STRIPE, ell(spine(0.705 * k, -0.004 * k), 0.112 * k, 0.083 * k, 0.03 * k));
  }
  // Tóc.
  if (look.hair === "short") {
    put(bag, HAIR, ell(spine(0.672 * k, 0.0), 0.096 * k, 0.104 * k, 0.082 * k));
  } else {
    put(bag, HAIR, ell(spine(0.665 * k, -0.01 * k), 0.097 * k, 0.114 * k, 0.083 * k));
    if (look.hair === "tail") {
      const root = spine(0.7 * k, -0.088 * k);
      put(bag, HAIR, ell(root, 0.026 * k, 0.026 * k, 0.028 * k, 12, 10));
      put(
        bag,
        HAIR,
        sweep(
          [
            root,
            spine(0.64 * k, -0.13 * k),
            spine(0.55 * k, -0.125 * k),
            spine(0.47 * k, -0.108 * k),
          ],
          ramp([
            [0, 0.024 * k, 0.026 * k],
            [0.3, 0.032 * k, 0.034 * k],
            [1, 0.006 * k, 0.008 * k],
          ]),
          16,
          12,
        ),
      );
    } else {
      // Tóc xõa: tấm tóc dày rủ qua gáy xuống giữa lưng.
      put(
        bag,
        HAIR,
        sweep(
          [
            spine(0.68 * k, -0.07 * k),
            spine(0.6 * k, -0.1 * k),
            spine(0.5 * k, -0.115 * k),
            spine(0.36 * k, -0.118 * k),
          ],
          ramp([
            [0, 0.04 * k, 0.07 * k],
            [0.35, 0.034 * k, 0.085 * k],
            [1, 0.012 * k, 0.06 * k],
          ]),
          16,
          18,
          2.6,
        ),
      );
    }
  }

  // Chân.
  for (const [i, s] of [
    [0, -1],
    [1, 1],
  ] as const) {
    const hip = v(pelvis.x, pelvis.y, pelvis.z + s * hipW);
    const [knee, ankle] = ik(hip, pose.ankles[i], thigh, shin, v(1, 0, s * 0.15));
    const pts = [hip, lerp(hip, knee, 0.5), knee, lerp(knee, ankle, 0.5), ankle];
    if (look.skirt) {
      put(
        bag,
        SKIN,
        sweep(
          pts,
          ramp([
            [0, 0.07 * k, 0.07 * k],
            [0.5, 0.047 * k, 0.045 * k],
            [0.7, 0.05 * k, 0.047 * k],
            [1, 0.032 * k, 0.03 * k],
          ]),
        ),
      );
    } else {
      put(
        bag,
        look.bottom,
        sweep(
          pts,
          ramp([
            [0, 0.08 * k, 0.078 * k],
            [0.25, 0.068 * k, 0.066 * k],
            [0.5, 0.054 * k, 0.052 * k],
            [0.7, 0.056 * k, 0.054 * k],
            [1, 0.05 * k, 0.05 * k],
          ]),
        ),
      );
      // Mắt cá lộ ra giữa ống quần và giày.
      put(
        bag,
        SKIN,
        sweep([lerp(knee, ankle, 0.9), ankle], () => [0.03 * k, 0.03 * k], 3, 12),
      );
    }
    put(bag, look.shoes, shoe(k, ankle, pose.pitch[i], pose.yaw[i]));
    // Đế giày sáng màu.
    const sole = shoe(k, ankle, pose.pitch[i], pose.yaw[i]);
    sole.applyMatrix4(new Matrix4().makeTranslation(-ankle.x, -ankle.y, -ankle.z));
    sole.applyMatrix4(new Matrix4().makeScale(1.03, 1.0, 1.04));
    sole.applyMatrix4(new Matrix4().makeTranslation(ankle.x, ankle.y - 0.012 * k, ankle.z));
    put(bag, RUBBER, sole);
  }

  // Tay.
  for (const [i, s] of [
    [0, -1],
    [1, 1],
  ] as const) {
    const sh = spine(0.455 * k, -0.005, s * shW);
    const [elbow, wrist] = ik(sh, pose.wrists[i], ua, fa, v(-1, -0.1, s * 0.35));
    put(
      bag,
      SKIN,
      sweep(
        [sh, lerp(sh, elbow, 0.5), elbow, lerp(elbow, wrist, 0.5), wrist],
        ramp([
          [0, 0.042 * k, 0.042 * k],
          [0.5, 0.034 * k, 0.034 * k],
          [1, 0.025 * k, 0.027 * k],
        ]),
        18,
        14,
      ),
    );
    // Tay áo.
    const end =
      look.sleeve <= 1 ? lerp(sh, elbow, look.sleeve) : lerp(elbow, wrist, look.sleeve - 1);
    const sleevePts =
      look.sleeve <= 1
        ? [lerp(sh, elbow, -0.12), lerp(sh, end, 0.5), end]
        : [lerp(sh, elbow, -0.12), elbow, end];
    put(
      bag,
      look.top,
      sweep(
        sleevePts,
        ramp([
          [0, 0.05 * k, 0.05 * k],
          [1, look.sleeve <= 1 ? 0.046 * k : 0.04 * k, look.sleeve <= 1 ? 0.046 * k : 0.04 * k],
        ]),
        10,
        16,
      ),
    );
    // Vai áo tròn nối thân với tay áo.
    put(
      bag,
      look.top,
      ell(spine(0.452 * k, -0.005, s * (shW - 0.012 * k)), 0.052 * k, 0.05 * k, 0.047 * k, 16, 12),
    );
    // Bàn tay: khối dẹt theo hướng cẳng tay.
    const d = wrist.clone().sub(elbow).normalize();
    put(
      bag,
      SKIN,
      sweep(
        [
          wrist,
          wrist.clone().add(d.clone().multiplyScalar(0.07 * k)),
          wrist.clone().add(d.clone().multiplyScalar(0.15 * k)),
        ],
        ramp([
          [0, 0.022 * k, 0.026 * k],
          [0.45, 0.024 * k, 0.04 * k],
          [1, 0.012 * k, 0.022 * k],
        ]),
        8,
        12,
        2.2,
        v(0, 0, 1),
      ),
    );
  }

  // Túi.
  if (look.bag?.kind === "backpack") {
    const bm = look.bag.m;
    const back = (h: number, extra: number) => spine(h, -(0.118 * k + extra));
    put(
      bag,
      bm,
      sweep(
        [back(0.15 * k, 0.07 * k), back(0.3 * k, 0.082 * k), back(0.46 * k, 0.062 * k)],
        ramp([
          [0, 0.062 * k, 0.13 * k],
          [0.5, 0.08 * k, 0.142 * k],
          [1, 0.05 * k, 0.122 * k],
        ]),
        14,
        24,
        3.6,
      ),
    );
    // Ngăn trước, quai xách trên đỉnh.
    put(
      bag,
      bm,
      sweep(
        [back(0.17 * k, 0.15 * k), back(0.3 * k, 0.16 * k)],
        () => [0.03 * k, 0.1 * k],
        6,
        20,
        3.6,
      ),
    );
    put(
      bag,
      bm,
      sweep(
        [back(0.475 * k, 0.045 * k), back(0.5 * k, 0.06 * k), back(0.475 * k, 0.08 * k)],
        () => [0.006 * k, 0.018 * k],
        8,
        8,
        2,
        v(0, 0, 1),
      ),
    );
    // Hai quai đeo vắt qua vai.
    for (const s of [-1, 1]) {
      const z = (w: number) => s * w * k;
      put(
        bag,
        bm,
        sweep(
          [
            spine(0.43 * k, -0.13 * k, z(0.085)),
            spine(0.5 * k, -0.06 * k, z(0.1)),
            spine(0.505 * k, 0.04 * k, z(0.105)),
            spine(0.42 * k, 0.115 * k, z(0.11)),
            spine(0.28 * k, 0.122 * k, z(0.12)),
            spine(0.2 * k, 0.05 * k, z(0.155)),
            spine(0.17 * k, -0.1 * k, z(0.14)),
          ],
          () => [0.008 * k, 0.022 * k],
          40,
          8,
          2.6,
          v(0, 0, s),
        ),
      );
    }
  } else if (look.bag?.kind === "tote") {
    const bm = look.bag.m;
    // Túi vải đeo vai phải, thõng cạnh hông.
    const top = spine(0.08 * k, -0.02 * k, 0.215 * k);
    put(
      bag,
      bm,
      sweep(
        [top, spine(-0.1 * k, -0.025 * k, 0.225 * k), spine(-0.25 * k, -0.03 * k, 0.225 * k)],
        ramp([
          [0, 0.15 * k, 0.025 * k],
          [1, 0.17 * k, 0.04 * k],
        ]),
        10,
        20,
        4,
      ),
    );
    for (const x of [-0.09, 0.07])
      put(
        bag,
        bm,
        sweep(
          [
            spine(0.08 * k, x * k, 0.215 * k),
            spine(0.3 * k, x * 0.5 * k, 0.19 * k),
            spine(0.47 * k, 0, 0.16 * k),
          ],
          () => [0.004 * k, 0.014 * k],
          14,
          8,
          2,
          v(0, 0, 1),
        ),
      );
  }
  return [...bag.entries()].map(([mm, list]) => ({
    name: mm.name,
    geometry: merge(list),
    material: mm,
  }));
}

// ---------- dáng ----------
/** Dáng đi giữa bước: chân `lead` bước trước, sải `stride` (1 là sải thường). */
function walk(look: Look, lead: 0 | 1, stride = 1): Pose {
  const k = look.height / 1.6;
  const s = stride;
  const fz = (i: 0 | 1) => (i === 0 ? -1 : 1) * 0.075 * k;
  const back: 0 | 1 = lead === 0 ? 1 : 0;
  const ankles: [Vector3, Vector3] = [v(0, 0, 0), v(0, 0, 0)];
  ankles[lead] = v(0.25 * k * s, 0.085 * k, fz(lead));
  ankles[back] = v(-0.25 * k * s, (0.085 + 0.05 * s) * k, fz(back));
  const pitch: [number, number] = [0, 0];
  pitch[lead] = 0.2 * s;
  pitch[back] = -0.5 * s;
  // Tay đánh ngược chân.
  const wrists: [Vector3, Vector3] = [v(0, 0, 0), v(0, 0, 0)];
  const zs = (i: 0 | 1) => (i === 0 ? -1 : 1) * (look.male ? 0.215 : 0.195) * k;
  wrists[back] = v(0.13 * k * s, 0.86 * k, zs(back) * 0.95);
  wrists[lead] = v(-0.16 * k * s, 0.87 * k, zs(lead));
  return {
    pelvis: v(0, (0.8 + 0.02 * (1 - s)) * k, 0),
    lean: 0.05,
    ankles,
    pitch,
    yaw: [0.05, -0.05],
    wrists,
  };
}

/** Đứng chờ, trụ một chân, tay phải cầm điện thoại trước ngực. */
function stand(look: Look): Pose {
  const k = look.height / 1.6;
  return {
    pelvis: v(0, 0.825 * k, 0.012),
    lean: 0.02,
    ankles: [v(0.03 * k, 0.075 * k, -0.11 * k), v(-0.02 * k, 0.075 * k, 0.1 * k)],
    pitch: [0, 0],
    yaw: [0.18, -0.22],
    wrists: [v(-0.02 * k, 0.8 * k, -0.22 * k), v(0.2 * k, 1.04 * k, 0.07 * k)],
  };
}

/** Lan đứng trên sàn scooter N-05: chân trái trước, chân phải sau xoay mũi ra ngoài, hai tay nắm ghi đông. */
function ride(): Pose {
  return {
    pelvis: v(-0.06, 0.97, 0),
    lean: 0.12,
    ankles: [v(0.06, 0.235, -0.02), v(-0.16, 0.235, 0.03)],
    pitch: [0, 0],
    yaw: [0, -0.45],
    wrists: [v(0.19, 1.0, -0.165), v(0.19, 1.0, 0.165)],
  };
}

/** Ngồi lái xe đạp điện thu/xdd.glb (gốc trùng gốc xe): yên cao 0,83 m lùi sau, chân đặt trên sàn 0,37 m,
 * tay nắm cao 1,14 m cách tâm 0,33 m. */
function sit(): Pose {
  return {
    pelvis: v(-0.3, 0.93, 0),
    lean: 0.22,
    ankles: [v(0.08, 0.44, -0.13), v(0.08, 0.44, 0.13)],
    pitch: [0, 0],
    yaw: [0, 0],
    wrists: [v(0.12, 1.13, -0.33), v(0.12, 1.13, 0.33)],
  };
}

const LOOKS: Record<string, Look> = {
  // Lan: áo thun trắng, quần jean, giày trắng, balo xanh than, tóc buộc đuôi ngựa.
  lan: {
    height: 1.6,
    male: false,
    top: fabric("tee-white", "#eceae4"),
    sleeve: 0.5,
    bottom: fabric("jeans", "#3d5273", 0.92),
    shoes: fabric("shoe-white", "#e8e5de", 0.7),
    hair: "tail",
    bag: { kind: "backpack", m: fabric("bag-navy", "#25304a", 0.8) },
  },
  // Nam: sơ mi xanh nhạt cộc tay, quần tây sẫm, balo đen.
  b: {
    height: 1.7,
    male: true,
    top: fabric("shirt-blue", "#a8c1d8"),
    sleeve: 0.62,
    bottom: fabric("trousers-dark", "#2b2d31"),
    shoes: fabric("shoe-dark", "#34322f", 0.7),
    hair: "short",
    bag: { kind: "backpack", m: fabric("bag-black", "#1c1d20", 0.78) },
  },
  // Nữ: áo kiểu xanh lá nhạt tay lỡ, váy dài ngang gối màu be, túi vải, tóc xõa.
  c: {
    height: 1.58,
    male: false,
    top: fabric("blouse-green", "#c5d6bb"),
    sleeve: 1.35,
    bottom: fabric("skirt-beige", "#d6c4a3"),
    skirt: true,
    shoes: fabric("shoe-cream", "#efe8db", 0.7),
    hair: "long",
    bag: { kind: "tote", m: fabric("tote", "#e6dcc6") },
  },
  // Nam đứng chờ: áo thun đen, jean sáng, không túi.
  d: {
    height: 1.72,
    male: true,
    top: fabric("tee-black", "#242528"),
    sleeve: 0.55,
    bottom: fabric("jeans-light", "#5f7190", 0.92),
    shoes: fabric("shoe-white", "#e8e5de", 0.7),
    hair: "short",
  },
};

export function nguoiModel(): ModelSpec {
  const roots: SceneNode[] = [
    { name: "lan_scooter", parts: person(LOOKS.lan, ride()) },
    { name: "lan_xdd", parts: person({ ...LOOKS.lan, helmet: true }, sit()) },
    { name: "nguoi_a", parts: person(LOOKS.lan, walk(LOOKS.lan, 0)) },
    { name: "nguoi_b", parts: person(LOOKS.b, walk(LOOKS.b, 1)) },
    { name: "nguoi_c", parts: person(LOOKS.c, walk(LOOKS.c, 0, 0.75)) },
    { name: "nguoi_d", parts: person(LOOKS.d, stand(LOOKS.d)) },
  ];
  // Xếp hàng ngang theo Z để xem cả bộ trong trình xem mô hình; bản thử lấy từng nút theo tên và đặt lại vị trí.
  roots.forEach((r, i) => {
    r.matrix = at(0, 0, i * 0.9);
    for (const p of r.parts ?? []) p.name = `${r.name}_${p.name}`;
  });
  return {
    name: "nguoi",
    roots,
    maxTriangles: 120_000,
    extras: { note: "người không mặt, chỉ dùng ở xa hoặc quay lưng" },
  };
}
