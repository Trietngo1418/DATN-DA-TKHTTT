// Xe đạp của đội xe (story 14.10): kiểu xe đạp chia sẻ đang chạy ở TP.HCM (xe TNGO ở Quận 1), theo bản liệt kê
// 28 mục `.working/redo5/xd-chi-tiet.md` (người làm đồ án duyệt 14/12/2026). Dựng theo kiểu xe, không chép mẫu
// xe: không logo, chữ, tên công ty. Phối màu đội xe đã chốt: khung, phuộc, vỏ đĩa, ống che xích than chì bóng;
// chắn bùn trắng ngà; tấm ốp hai bánh teal viền trắng; chữ UEH trắng trên ốp.
//
// Bản 2 (22/12/2026): dựng lại toàn bộ hình theo ba ảnh TNGO trong `imports/photos/`: ống chéo bầu cong liền vào ống
// đứng, chắn bùn tôn dập có thành bên, giỏ thép vát đáy treo trên hai ống đen, vỏ xích liền khối, nan hoa đan tiếp
// tuyến, yên vuốt có đường chỉ, dây phanh. Kích thước, trục bánh, tên nút giữ như bản 1.
//
// Khung thấp bước qua, bánh 24 inch lốp đặc tổ ong (Ø 0,61 m), trục cách nhau 1,1 m, dài 1,75 m, ghi đông cao 1,0 m,
// yên cao 0,86 m. Phụ kiện chia sẻ: nhãn QR và mã xe trên biển mã dưới mặt trước giỏ, khóa bánh ở giá khóa sau
// cột yên (nút `wheel_lock`, `wheel_lock_pin` như N-05), không dải đèn trạng thái.
//
// Hệ trục: mét, Y lên, đầu xe hướng +X, +Z là bên phải người lái (bên xích), gốc ở mặt đất giữa hai trục bánh.
import {
  BoxGeometry,
  type BufferGeometry,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  type Vector3,
} from "three";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { arc, loft } from "../ktx/loft.ts";
import { blockText } from "../ktx/tex.ts";
import { lodFlat, M, qrMaterial } from "../lib/materials.ts";
import { cylinderZ, decal, merge, tr } from "../lib/shapes.ts";
import { heroCode } from "./codes.ts";
import {
  bar,
  body,
  both,
  bothSides,
  curve,
  drum,
  fender,
  fine,
  flat,
  mirrored,
  plate,
  polyTube,
  roundedPoly,
  skin,
  softBox,
  spokes,
  steps,
  sweep,
  turn,
  ueh,
  v,
  wireBasket,
  withDetail,
  X,
  Z,
} from "./kit.ts";

const R = 0.305; // bán kính bánh kể cả lốp (24 inch)
const TW = 0.044; // bề rộng lốp
const FRONT = v(0.55, R);
const REAR = v(-0.55, R);
const BB = v(-0.08, 0.27);
const SEAT_TOP = v(-0.205, 0.8);
const HEAD_BOT = v(0.405, 0.7);
const HEAD_TOP = v(0.355, 0.85);
/** Trục lái, hướng lên. */
const STEER = HEAD_TOP.clone().sub(HEAD_BOT).normalize();
/** Sống lưng chắn bùn. */
const FENDER_R = 0.337;
/** Điểm trên ống đứng (cột yên), t = 0 ở cốt giữa, 1 ở đỉnh. */
const seatAt = (t: number) => BB.clone().lerp(SEAT_TOP, t);
const SEAT_DIR = SEAT_TOP.clone().sub(BB).normalize();

const graphite: PbrMaterial = {
  name: "bike-paint-graphite",
  color: "#454b50",
  roughness: 0.36,
  metalness: 0.45,
  clearcoat: 1,
  clearcoatRoughness: 0.05,
};
const ivory: PbrMaterial = {
  name: "bike-ivory",
  color: "#efece3",
  roughness: 0.34,
  metalness: 0,
  clearcoat: 0.7,
  clearcoatRoughness: 0.1,
};
const blackSatin: PbrMaterial = {
  name: "bike-black-satin",
  color: "#17181a",
  roughness: 0.44,
  metalness: 0.1,
};
const blackMatte: PbrMaterial = {
  name: "bike-black-matte",
  color: "#1d1e20",
  roughness: 0.74,
  metalness: 0,
};
const rimWhite: PbrMaterial = {
  name: "bike-rim",
  color: "#dfe2e3",
  roughness: 0.32,
  metalness: 0.35,
};
const silver: PbrMaterial = {
  name: "bike-alloy",
  color: "#c9ccd0",
  roughness: 0.24,
  metalness: 1,
};
const screen: PbrMaterial = {
  name: "bike-screen",
  color: "#0c1013",
  roughness: 0.08,
  metalness: 0,
  clearcoat: 1,
  clearcoatRoughness: 0.03,
};
/** Cao su lốp đặc: xám than để lỗ tổ ong đen còn đọc được. */
const tireGrey: PbrMaterial = { ...M.tire, name: "bike-tire", color: "#303134" };
const holeBlack: PbrMaterial = {
  name: "bike-tire-holes",
  color: "#000000",
  roughness: 1,
  metalness: 0,
};
const amber: PbrMaterial = {
  name: "bike-amber",
  color: "#e08a1e",
  roughness: 0.22,
  metalness: 0,
  emissive: "#a0560c",
  emissiveStrength: 0.35,
};
const redLens: PbrMaterial = {
  name: "bike-red-lens",
  color: "#b3121a",
  roughness: 0.14,
  metalness: 0,
  clearcoat: 1,
  emissive: "#b3121a",
  emissiveStrength: 0.35,
};
const glass: PbrMaterial = {
  name: "bike-lamp-glass",
  color: "#b9c4ca",
  roughness: 0.1,
  metalness: 0.55,
  clearcoat: 1,
};
const white: PbrMaterial = { name: "bike-mark", color: "#ffffff", roughness: 0.42, metalness: 0 };
const mint: PbrMaterial = {
  name: "bike-led",
  color: "#b8ffb0",
  roughness: 0.3,
  metalness: 0,
  emissive: "#b8ffb0",
  emissiveStrength: 1.2,
};
const codeDecal = (code: string): PbrMaterial => ({
  name: `bike-decal-code-${code}`,
  color: "#ffffff",
  roughness: 0.4,
  metalness: 0,
  map: blockText(`bike-tex-code-${code}`, code, "#ffffff", 128),
  transparent: true,
});

/** Tiết diện lốp đặc: chân lốp ôm vành, hông phồng, vai bo, mặt lốp có hai rãnh dọc. */
function tireProfile(): [number, number][] {
  const w = TW / 2;
  if (!fine())
    return [
      [R - 0.034, -w * 0.6],
      [R - 0.022, -w],
      [R - 0.007, -w * 0.9],
      [R, -w * 0.4],
      [R, w * 0.4],
      [R - 0.007, w * 0.9],
      [R - 0.022, w],
      [R - 0.034, w * 0.6],
    ];
  const half: [number, number][] = [
    [R - 0.034, w * 0.62],
    [R - 0.029, w * 0.86],
    [R - 0.02, w],
    [R - 0.011, w * 0.97],
    [R - 0.005, w * 0.82],
    [R - 0.0015, w * 0.55],
  ];
  const groove: [number, number][] = fine()
    ? [
        [R - 0.0006, w * 0.32],
        [R - 0.003, w * 0.28],
        [R - 0.003, w * 0.16],
        [R, w * 0.12],
      ]
    : [[R, w * 0.15]];
  const top = [...half, ...groove];
  return [...top.map(([r, y]) => [r, -y] as [number, number]), ...[...top].reverse()];
}

/** Lỗ tổ ong trên hai hông lốp đặc: hai hàng so le, mỗi lỗ là một mặt lục giác đặt sát hông. */
function honeycomb(): BufferGeometry {
  const holes: BufferGeometry[] = [];
  const n = 68;
  for (const [row, r, z, size] of [
    [0, R - 0.0115, TW / 2 - 0.0002, 0.0046],
    [1, R - 0.0215, TW / 2 + 0.0002, 0.0048],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = ((i + row * 0.5) / n) * Math.PI * 2;
      const s = new Shape();
      for (let j = 0; j < 6; j++) {
        const b = a + ((j + 0.5) / 6) * Math.PI * 2;
        const x = Math.cos(a) * r + Math.cos(b) * size;
        const y = Math.sin(a) * r + Math.sin(b) * size;
        if (j) s.lineTo(x, y);
        else s.moveTo(x, y);
      }
      s.closePath();
      const g = new ShapeGeometry(s, 1);
      holes.push(g.clone().translate(0, 0, z), mirrored(g.translate(0, 0, z)));
    }
  return merge(holes);
}

/** Bánh 24 inch: lốp đặc lỗ tổ ong, vành sâu trắng bạc, 36 nan đan ba chéo, đùm phanh, phản quang nan hoa. */
function wheel(name: string, c: Vector3, rear: boolean): SceneNode {
  const o = R - 0.03;
  const h = 0.0165;
  const round = fine() ? 88 : 112; // nhân hệ số chi tiết còn 73 và 36 đoạn
  // Vành hai lớp: hai mép ôm lốp, má vát dần vào đáy bo.
  const rimProfile: [number, number][] = fine()
    ? [
        [o + 0.003, -h * 0.6],
        [o + 0.003, -h],
        [o - 0.011, -h],
        [o - 0.022, -h * 0.8],
        [o - 0.0295, -h * 0.36],
        [o - 0.0295, h * 0.36],
        [o - 0.022, h * 0.8],
        [o - 0.011, h],
        [o + 0.003, h],
        [o + 0.003, h * 0.6],
      ]
    : [
        [o + 0.001, -h],
        [o - 0.018, -h * 0.9],
        [o - 0.029, -h * 0.3],
        [o - 0.029, h * 0.3],
        [o - 0.018, h * 0.9],
        [o + 0.001, h],
      ];
  const rim = turn(rimProfile.reverse(), v(0, 0), Z.clone().negate(), round);
  const f = rear ? 0.03 : 0.028; // hai mặt bích
  const fr = rear ? 0.036 : 0.029; // bán kính lỗ nan
  const shell: [number, number][] = !fine()
    ? [
        [0.017, -f - 0.012],
        [fr + 0.004, -f],
        [0.018, -f + 0.006],
        [0.018, f - 0.006],
        [fr + 0.004, f],
        [0.017, f + 0.012],
      ]
    : [
        [0, -f - 0.012],
        [0.016, -f - 0.012],
        [0.018, -f - 0.004],
        [fr + 0.005, -f - 0.0015],
        [fr + 0.005, -f + 0.0015],
        [0.021, -f + 0.006],
        [0.0165, 0],
        [0.021, f - 0.006],
        [fr + 0.005, f - 0.0015],
        [fr + 0.005, f + 0.0015],
        [0.018, f + 0.004],
        [0.016, f + 0.012],
        [0, f + 0.012],
      ];
  const hub = [
    turn(shell, v(0, 0), Z, 28),
    drum(v(0, 0), Z, 0.0048, rear ? 0.168 : 0.158, 10),
    ...(fine() ? [1, -1] : []).map((s) =>
      drum(v(0, 0, s * (rear ? 0.078 : 0.073)), Z, 0.0092, 0.008, 6, 0.001),
    ),
  ];
  // Tang trống phanh bên trái, tay đòn phanh.
  const drumR = rear ? 0.045 : 0.041;
  hub.push(
    turn(
      [
        [0, -0.052],
        [0.02, -0.052],
        [0.026, -0.049],
        [drumR - 0.004, -0.047],
        [drumR, -0.044],
        [drumR, -f - 0.001],
        [0, -f - 0.001],
      ],
      v(0, 0),
      Z,
      32,
    ),
  );
  const parts: Part[] = [
    {
      name: `${name}_tire`,
      geometry: turn(tireProfile(), v(0, 0), Z, round),
      material: tireGrey,
    },
    { name: `${name}_rim`, geometry: rim, material: rimWhite },
    { name: `${name}_spokes`, geometry: spokes(R - 0.058, fr, f, 36), material: silver },
    { name: `${name}_hub`, geometry: merge(hub), material: silver },
  ];
  // Phản quang nan hoa: thanh trắng bo tròn kẹp giữa nan (ảnh vỉa hè Quận 1).
  if (fine()) {
    parts.push({ name: `${name}_comb`, geometry: honeycomb(), material: holeBlack });
    const a = rear ? 2.2 : -1.15;
    const g = softBox(0.074, 0.02, 0.014, 0.007, 1).rotateZ(a + Math.PI / 2);
    parts.push({
      name: `${name}_reflector`,
      geometry: g.translate(Math.cos(a) * 0.178, Math.sin(a) * 0.178, 0.004),
      material: glass,
    });
  }
  return { name, matrix: at(c.x, c.y, c.z), parts };
}

const DEG = Math.PI / 180;

/**
 * Tấm ốp bánh trước (hai bên, tam giác cong) ở nửa sau phía trên bánh: cạnh trên dưới chắn bùn từ phuộc ra sau,
 * cạnh trước dọc phuộc xuống mũi ở trục bánh, cạnh sau lõm.
 */
function frontPanelShape(off: number): Shape {
  const r = FENDER_R - 0.024 + Math.min(off, 0.004);
  const a0 = 105 - off * 200;
  const a1 = 171 + off * 170;
  const s = new Shape();
  s.moveTo(-0.012 + off * 1.2, 0.034 - off);
  for (let i = 0; i <= steps(18, 8); i++) {
    const a = (a0 + ((a1 - a0) * i) / steps(18, 8)) * DEG;
    s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  s.bezierCurveTo(-0.21, 0.085 - off, -0.1, 0.07 - off, -0.012 + off * 1.2, 0.034 - off);
  return s;
}

/** Tấm ốp bánh sau (hai bên): cạnh trên dưới chắn bùn, đáy chạy dọc gióng xích rồi lượn vòng trên đùm ra đuôi. */
function rearPanelShape(off: number): Shape {
  const r = FENDER_R - 0.024 + Math.min(off, 0.004);
  const a0 = 6 - off * 140;
  const a1 = 163 + off * 130;
  const s = new Shape();
  s.moveTo(r * Math.cos(a0 * DEG), r * Math.sin(a0 * DEG));
  for (let i = 1; i <= steps(30, 13); i++) {
    const a = (a0 + ((a1 - a0) * i) / steps(30, 13)) * DEG;
    s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  s.bezierCurveTo(-0.26, 0.135 - off, -0.17, 0.165 - off, -0.1, 0.125 - off);
  s.bezierCurveTo(-0.05, 0.098 - off, -0.01, 0.085 - off, 0.03, 0.082 - off);
  s.bezierCurveTo(0.07, 0.078 - off, 0.075, 0.034 - off, 0.105, 0.031 - off);
  return s;
}

/** Tấm ốp teal dày 4 mm mép bo, viền trắng ngà ở lưng, hai bên bánh (`z` là mặt ngoài). */
function panels(
  name: string,
  shape: (off: number) => Shape,
  c: Vector3,
  z: number,
): [Part, BufferGeometry] {
  const teal = plate(shape(0), 0.005, 0.0015, 10, 2).translate(c.x, c.y, z - 0.0025);
  const trim = plate(shape(0.0085), 0.004, 0.0012, 10, 1).translate(c.x, c.y, z - 0.005);
  return [{ name: `${name}_panels`, geometry: both(teal), material: M.teal }, both(trim)];
}

/** Yên xe đạp phố: đuôi rộng vểnh nhẹ, lưng võng, mũi thon; đường chỉ viền quanh mép. */
function saddle(): { cover: BufferGeometry; piping: BufferGeometry } {
  const x0 = -0.372;
  const x1 = -0.088;
  const width = curve([
    [0, 0.05, 0],
    [0.09, 0.09, 0],
    [0.27, 0.103, 0],
    [0.55, 0.056, 0],
    [0.82, 0.027, 0],
    [0.96, 0.021, 0],
    [1, 0.011, 0],
  ]);
  const crown = curve([
    [0, 0.846, 0.02],
    [0.12, 0.867, 0.044],
    [0.3, 0.866, 0.05],
    [0.6, 0.852, 0.04],
    [0.9, 0.852, 0.03],
    [1, 0.843, 0.016],
  ]);
  const n = steps(24, 9);
  const m = steps(20, 10);
  const rows: Vector3[][] = [];
  const edgeR: Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const u = 0.5 - 0.5 * Math.cos((Math.PI * i) / n);
    const x = x0 + (x1 - x0) * u;
    const [w] = width(u);
    const [top, deep] = crown(u);
    const low = top - deep;
    const row: Vector3[] = [];
    for (let j = 0; j <= m; j++) {
      const f = Math.PI * (j / m);
      const cz = Math.sign(Math.cos(f)) * Math.abs(Math.cos(f)) ** 0.72;
      const z = w * cz;
      const dip = 0.007 * Math.exp(-((z / 0.016) ** 2)) * Math.sin(Math.PI * Math.min(1, u * 1.1));
      row.push(v(x, low + deep * Math.sin(f) ** 0.62 - Math.max(0, dip), z));
    }
    // Mặt dưới thụt vào thành gờ.
    row.push(v(x, low - 0.004, -w * 0.86), v(x, low - 0.004, w * 0.86));
    rows.push(row);
    edgeR.push(v(x, low + deep * 0.3, w * 1.006));
  }
  const ring = [...edgeR, ...edgeR.map((p) => v(p.x, p.y, -p.z)).reverse()];
  return { cover: skin(rows), piping: polyTube(ring, 0.0016, 4, true) };
}

/** Vỏ xích liền khối: đường bao ôm vòng đĩa trước và líp sau (hình giọt nước nằm). */
function chainCaseShape(r1: number, r2: number): Shape {
  const d = REAR.clone().sub(BB);
  const dir = Math.atan2(d.y, d.x);
  const beta = Math.acos((r1 - r2) / d.length());
  const s = new Shape();
  s.absarc(BB.x, BB.y, r1, dir + beta, dir - beta + Math.PI * 2, false);
  s.absarc(REAR.x, REAR.y, r2, dir - beta + Math.PI * 2, dir + beta + Math.PI * 2, false);
  s.closePath();
  return s;
}

type Mats = (m: PbrMaterial) => PbrMaterial;

/** Dựng xe theo mức chi tiết đang đặt; `mat` đổi vật liệu (bản vừa bỏ texture), `labels` là nhãn QR và mã. */
function buildBike(
  code: string,
  labels: { qr: PbrMaterial; code: PbrMaterial } | null,
  mat: Mats,
): SceneNode[] {
  const frame: BufferGeometry[] = [];
  const black: BufferGeometry[] = [];
  const matte: BufferGeometry[] = [];
  const alloy: BufferGeometry[] = [];
  const cream: BufferGeometry[] = [];

  // --- Khung: một ống bầu từ cổ lái cong xuống gầm rồi vòng lên ôm ống đứng, không có mối gãy ở cốt giữa.
  const s3 = seatAt(0.3);
  const s5 = seatAt(0.46);
  frame.push(
    body(
      [
        v(0.383, 0.792),
        v(0.335, 0.672),
        v(0.268, 0.555),
        v(0.187, 0.446),
        v(0.095, 0.354),
        v(0.005, 0.307),
        v(-0.068, 0.327),
        v(s3.x + 0.012, s3.y),
        v(s5.x, s5.y),
      ],
      curve([
        [0, 0.05, 0.026],
        [0.2, 0.042, 0.029],
        [0.55, 0.034, 0.0285],
        [0.8, 0.028, 0.025],
        [1, 0.018, 0.0185],
      ]),
      { segs: 46, radial: 22, pow: 2.35 },
    ),
    drum(HEAD_BOT.clone().lerp(HEAD_TOP, 0.5), STEER, 0.0265, 0.156, 24, 0.002),
    bar(seatAt(0.02), SEAT_TOP, 0.0195, 0.0195, 20),
    drum(BB, Z, 0.027, 0.084, 24, 0.002),
  );
  // Vòng hàn, cổ dê yên.
  frame.push(drum(seatAt(0.975), SEAT_DIR, 0.0245, 0.03, 22, 0.003));
  const chainStay = (s: number) =>
    sweep(
      [
        v(BB.x - 0.012, BB.y + 0.004, 0.024 * s),
        v(BB.x - 0.12, BB.y + 0.013, 0.043 * s),
        v(REAR.x + 0.14, REAR.y - 0.006, 0.062 * s),
        v(REAR.x + 0.012, REAR.y, 0.0665 * s),
      ],
      (t) => 0.0135 - 0.004 * t,
      14,
      12,
    );
  const st = seatAt(0.86);
  const along = (k: number, z: number) =>
    v(REAR.x + (st.x - REAR.x) * k, REAR.y + (st.y - REAR.y) * k, z);
  const seatStay = (s: number) =>
    sweep(
      [
        v(st.x + 0.002, st.y + 0.004, 0.014 * s),
        along(0.93, 0.045 * s),
        along(0.82, 0.0625 * s),
        along(0.5, 0.0665 * s),
        along(0.03, 0.0665 * s),
      ],
      (t) => 0.0115 - 0.002 * t,
      22,
      12,
    );
  for (const s of [1, -1]) {
    frame.push(chainStay(s), seatStay(s));
    // Má bắt trục sau.
    frame.push(
      plate(
        roundedPoly(
          [
            [-0.018, -0.02],
            [0.05, -0.012],
            [0.052, 0.008],
            [0.022, 0.05],
            [0.002, 0.048],
            [-0.02, 0.014],
          ],
          0.012,
        ),
        0.006,
        0.0012,
        4,
        1,
      ).translate(REAR.x, REAR.y, 0.0665 * s),
    );
  }

  // --- Phuộc: vai cong liền từ cổ lái xuống hai chân thon, mũi chân đưa nhẹ ra trước.
  const crown = HEAD_BOT.clone().addScaledVector(STEER, -0.026);
  for (const s of [1, -1])
    frame.push(
      sweep(
        [
          v(crown.x, crown.y + 0.002, 0),
          v(crown.x + 0.005, crown.y - 0.006, 0.03 * s),
          v(crown.x + 0.02, crown.y - 0.04, 0.0575 * s),
          v(0.467, 0.53, 0.0635 * s),
          v(0.512, 0.405, 0.065 * s),
          v(FRONT.x - 0.003, FRONT.y + 0.008, 0.066 * s),
        ],
        (t) => 0.0165 - 0.0068 * t,
        30,
        14,
      ),
      drum(v(FRONT.x, FRONT.y, 0.066 * s), Z, 0.0165, 0.006, 16),
    );
  alloy.push(
    drum(HEAD_BOT.clone().addScaledVector(STEER, -0.007), STEER, 0.0315, 0.014, 26, 0.003),
    drum(HEAD_TOP.clone().addScaledVector(STEER, 0.006), STEER, 0.03, 0.013, 26, 0.003),
    drum(HEAD_TOP.clone().addScaledVector(STEER, 0.0165), STEER, 0.0235, 0.009, 6, 0.001),
  );

  // --- Vỏ xích liền khối bên phải, gân nổi quanh mép, nắp tròn đen ở trục giữa.
  const cz = 0.0685;
  frame.push(plate(chainCaseShape(0.107, 0.043), 0.029, 0.006, 20, 2).translate(0, 0, cz));
  frame.push(
    turn(
      [
        [0.07, 0],
        [0.094, 0],
        [0.096, 0.0035],
        [0.092, 0.0065],
        [0.075, 0.0065],
        [0.07, 0.0045],
      ],
      v(BB.x, BB.y, cz + 0.0148),
      Z,
      44,
    ),
  );
  black.push(
    turn(
      [
        [0.069, 0],
        [0.069, 0.003],
        [0.05, 0.004],
        [0.032, 0.01],
        [0, 0.011],
      ],
      v(BB.x, BB.y, cz + 0.0145),
      Z,
      36,
    ),
  );
  if (fine())
    for (const [x, y] of [
      [-0.21, 0.337],
      [-0.21, 0.238],
      [-0.4, 0.326],
      [-0.4, 0.265],
      [-0.572, 0.305],
    ])
      alloy.push(drum(v(x, y, cz + 0.0155), Z, 0.0045, 0.003, 10, 0.0008));

  // --- Giò đạp rèn đen, bàn đạp khung nhôm răng cưa, phản quang hổ phách.
  const ca = -0.5; // góc đùi đĩa bên phải (rad)
  // Đùi đĩa và bàn đạp là nút riêng (`crank`, `pedal_r`, `pedal_l`), gốc ở trục quay, để đạp xe thì quay được.
  const crankBlack: BufferGeometry[] = [];
  const crankAlloy: BufferGeometry[] = [];
  const pedals: SceneNode[] = [];
  for (const s of [1, -1]) {
    const zi = s > 0 ? 0.0965 : 0.06;
    const zo = s > 0 ? 0.104 : 0.088;
    const e = v(BB.x + Math.cos(ca) * 0.165 * s, BB.y + Math.sin(ca) * 0.165 * s, zo * s);
    const b0 = v(BB.x, BB.y, zi * s);
    const padBlack: BufferGeometry[] = [];
    const padAlloy: BufferGeometry[] = [];
    const refl: BufferGeometry[] = [];
    crankBlack.push(
      polyTube(
        [b0, b0.clone().lerp(e, 0.12), b0.clone().lerp(e, 0.5), b0.clone().lerp(e, 0.9), e],
        (t) => 0.0125 - 0.0035 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)),
        10,
        false,
        true,
      ),
      drum(b0, Z, 0.0185, 0.022, 20, 0.003),
      drum(e, Z, 0.0135, 0.017, 16, 0.003),
    );
    crankAlloy.push(drum(b0.clone().setZ((zi + 0.0115) * s), Z, 0.0095, 0.002, 14, 0.0005));
    const pz = (zo + 0.058) * s;
    crankAlloy.push(drum(v(e.x, e.y, (zo + 0.02) * s), Z, 0.0065, 0.035, 10));
    // Khung bàn đạp: hai má dọc, hai thanh ngang có răng.
    for (const f of [1, -1]) {
      padAlloy.push(softBox(0.0055, 0.021, 0.088, 0.002, 1).translate(e.x + 0.046 * f, e.y, pz));
      padAlloy.push(softBox(0.094, 0.021, 0.0055, 0.002, 1).translate(e.x, e.y, pz + 0.043 * f));
      if (fine())
        for (let i = 0; i < 5; i++)
          padAlloy.push(
            new BoxGeometry(0.004, 0.005, 0.006).translate(
              e.x + 0.046 * f,
              e.y + 0.0122,
              pz + (i - 2) * 0.017,
            ),
          );
      refl.push(softBox(0.004, 0.0135, 0.052, 0.0018, 1).translate(e.x + 0.0505 * f, e.y, pz));
    }
    padBlack.push(
      softBox(0.05, 0.023, 0.078, 0.007, 1).translate(e.x, e.y, pz),
      drum(v(e.x, e.y, pz), Z, 0.0115, 0.084, 14),
    );
    const side = s > 0 ? "r" : "l";
    const own = (list: BufferGeometry[]) => merge(list).translate(-e.x, -e.y, 0);
    pedals.push({
      name: `pedal_${side}`,
      matrix: tr(e.x - BB.x, e.y - BB.y, 0),
      parts: [
        { name: `pedal_body_${side}`, geometry: own(padBlack), material: blackSatin },
        { name: `pedal_frame_${side}`, geometry: own(padAlloy), material: silver },
        { name: `pedal_reflectors_${side}`, geometry: own(refl), material: amber },
      ],
    });
  }
  const crank: SceneNode = {
    name: "crank",
    matrix: tr(BB.x, BB.y, 0),
    parts: [
      {
        name: "crank_arms",
        geometry: merge(crankBlack).translate(-BB.x, -BB.y, 0),
        material: blackSatin,
      },
      {
        name: "crank_caps",
        geometry: merge(crankAlloy).translate(-BB.x, -BB.y, 0),
        material: silver,
      },
    ],
    children: pedals,
  };

  // --- Chân chống nhôm bên trái: má kẹp, khớp đen, ống hai cỡ, đế cao su.
  const k0 = v(BB.x - 0.13, BB.y + 0.0, -0.056);
  const k1 = v(BB.x - 0.215, 0.012, -0.19);
  const km = k0.clone().lerp(k1, 0.42);
  alloy.push(
    softBox(0.058, 0.036, 0.026, 0.006, 1).translate(k0.x, k0.y + 0.012, k0.z + 0.002),
    bar(k0, km, 0.0125, 0.0105, 12),
    bar(km, k1, 0.008, 0.0075, 10),
  );
  matte.push(
    bar(km.clone().lerp(k0, 0.12), km.clone().lerp(k1, 0.05), 0.0128, 0.0118, 12),
    softBox(0.05, 0.013, 0.032, 0.005, 1).translate(k1.x, 0.0068, k1.z - 0.004),
  );

  // --- Yên, cột yên nhôm, kẹp nhả nhanh, ray yên.
  const post = v(-0.2235, 0.822);
  const { cover, piping } = saddle();
  matte.push(cover);
  alloy.push(bar(seatAt(0.93), post, 0.0138, 0.0138, 18));
  const clampY = SEAT_TOP.y - 0.012;
  alloy.push(
    drum(v(SEAT_TOP.x + 0.022, clampY, 0), Z, 0.0062, 0.058, 12),
    sweep(
      [
        v(SEAT_TOP.x + 0.022, clampY, 0.03),
        v(SEAT_TOP.x + 0.006, clampY - 0.012, 0.037),
        v(SEAT_TOP.x - 0.034, clampY - 0.022, 0.036),
      ],
      (t) => 0.0036 + 0.0022 * t,
      8,
      8,
    ),
  );
  black.push(
    piping,
    softBox(0.042, 0.03, 0.05, 0.009, 1).translate(post.x, post.y - 0.006, 0),
    drum(v(post.x, post.y - 0.004, 0), Z, 0.008, 0.066, 12),
  );
  for (const s of [1, -1])
    alloy.push(
      sweep(
        [
          v(-0.34, 0.832, 0.05 * s),
          v(-0.3, 0.812, 0.03 * s),
          v(-0.21, 0.81, 0.024 * s),
          v(-0.15, 0.818, 0.016 * s),
          v(-0.118, 0.832, 0.008 * s),
        ],
        0.0036,
        14,
        6,
      ),
    );

  // --- Cổ lái: cột crôm, pô tăng đen, ghi đông nhôm cong về người lái, tay nắm có gân, tay phanh.
  const quill = HEAD_TOP.clone().addScaledVector(STEER, 0.1);
  const clamp = v(0.35, 0.972);
  alloy.push(bar(HEAD_TOP, quill, 0.0142, 0.0142, 18));
  black.push(
    body(
      [quill.clone().addScaledVector(STEER, -0.018), quill.clone().add(v(0.002, 0.014)), clamp],
      curve([
        [0, 0.019, 0.019],
        [0.5, 0.0195, 0.0185],
        [1, 0.018, 0.022],
      ]),
      { segs: 8, radial: 16, pow: 2.6 },
    ),
    drum(clamp, Z, 0.0195, 0.052, 20, 0.003),
  );
  if (fine())
    for (const z of [0.014, -0.014])
      alloy.push(drum(v(clamp.x + 0.0185, clamp.y, z), X, 0.0042, 0.005, 8));
  const gripA = v(0.246, 1.003, 0.232);
  const gripB = v(0.168, 1.0, 0.31);
  const gd = gripB.clone().sub(gripA).normalize();
  const gn = v(-gd.z, 0, gd.x).multiplyScalar(-1); // vuông góc tay nắm, phía trước
  alloy.push(
    sweep(
      [
        v((gripA.x + gripB.x) / 2, gripA.y - 0.0015, -(gripA.z + gripB.z) / 2),
        v(gripA.x, gripA.y, -gripA.z),
        v(0.293, 0.997, -0.18),
        v(0.335, 0.981, -0.105),
        v(clamp.x, clamp.y, -0.035),
        v(clamp.x, clamp.y, 0.035),
        v(0.335, 0.981, 0.105),
        v(0.293, 0.997, 0.18),
        gripA,
        gripA.clone().lerp(gripB, 0.5),
      ],
      0.0112,
      44,
      12,
    ),
  );
  const g0 = (s: number) => v(gripA.x, gripA.y, gripA.z * s);
  const gdir = (s: number) => v(gd.x, gd.y, gd.z * s);
  for (const s of [1, -1]) {
    const len = gripA.distanceTo(gripB) + 0.006;
    const prof: [number, number][] = [
      [0.012, 0],
      [0.0185, 0.001],
      [0.0185, 0.006],
    ];
    if (fine())
      for (let i = 0; i < 8; i++) {
        const y = 0.0095 + i * 0.0118;
        prof.push([0.0155, y], [0.0172, y + 0.0025], [0.0172, y + 0.006], [0.0155, y + 0.0085]);
      }
    prof.push([0.0165, len - 0.008], [0.0178, len - 0.004], [0.013, len], [0, len + 0.001]);
    matte.push(turn(prof, g0(s), gdir(s), 15));
    // Kẹp tay phanh và lá phanh uốn dọc tay nắm.
    const n = v(gn.x, 0, gn.z * s);
    const base = g0(s).addScaledVector(gdir(s), -0.024);
    black.push(drum(base, gdir(s), 0.0165, 0.02, 16, 0.002));
    const L = (d: number, out: number, y: number) =>
      g0(s)
        .addScaledVector(gdir(s), d)
        .addScaledVector(n, out)
        .add(v(0, y, 0));
    black.push(
      softBox(0.026, 0.017, 0.022, 0.006, 1)
        .rotateY(Math.atan2(-gdir(s).z, gdir(s).x))
        .translate(...L(-0.024, 0.02, -0.004).toArray()),
    );
    alloy.push(
      sweep(
        [
          L(-0.026, 0.026, -0.005),
          L(0.0, 0.041, -0.007),
          L(0.045, 0.047, -0.012),
          L(0.088, 0.041, -0.016),
        ],
        (t) => 0.0056 - 0.0014 * t,
        12,
        8,
      ),
    );
    // Dây phanh: vỏ đen võng ra trước rồi chui xuống cạnh cổ lái.
    const c0 = L(-0.036, 0.024, -0.004);
    matte.push(
      sweep(
        [
          c0,
          v(0.325, 1.018, 0.165 * s),
          v(0.386, 0.985, 0.086 * s),
          v(0.392, 0.89, 0.044 * s),
          v(0.398, 0.79, 0.034 * s),
          s > 0 ? v(0.385, 0.735, 0.038) : v(0.424, 0.688, -0.036),
          s > 0 ? v(0.356, 0.7, 0.022) : v(0.447, 0.6, -0.068),
        ],
        0.0027,
        fine() ? 34 : 30,
        6,
        "open",
      ),
    );
  }
  // Chuông crôm tay trái.
  const bell = v(0.312, 1.004, -0.142);
  alloy.push(
    turn(
      [
        [0.0205, 0],
        [0.0215, 0.003],
        [0.019, 0.011],
        [0.012, 0.0175],
        [0.004, 0.0195],
        [0, 0.0195],
      ],
      bell,
      v(0.25, 1, 0),
      22,
    ),
  );
  black.push(drum(bell.clone().add(v(-0.001, -0.004)), v(0.25, 1, 0), 0.0175, 0.012, 14));

  // --- Giỏ thép đen vát đáy treo trên hai ống uốn từ pô tăng xuống dưới đáy giỏ, khay lưới đáy.
  const by0 = 0.765;
  black.push(
    wireBasket({
      top: [0.448, 0.772, 0.188],
      bottom: [0.476, 0.722, 0.146],
      y0: by0,
      y1: (x) => 0.972 + (x - 0.448) * 0.03,
      nx: 6,
      nz: 6,
      wire: 0.0026,
      rim: 0.0058,
      mid: [0.62, 0.34],
    }),
  );
  for (const s of [1, -1])
    black.push(
      sweep(
        [
          v(clamp.x + 0.004, clamp.y + 0.002, 0.052 * s),
          v(0.395, 0.968, 0.056 * s),
          v(0.432, 0.93, 0.058 * s),
          v(0.452, 0.85, 0.058 * s),
          v(0.468, 0.775, 0.058 * s),
          v(0.505, 0.755, 0.058 * s),
          v(0.62, 0.755, 0.058 * s),
          v(0.705, 0.756, 0.058 * s),
        ],
        0.0078,
        30,
        10,
      ),
    );
  black.push(
    drum(v(clamp.x + 0.004, clamp.y + 0.002, 0), Z, 0.0085, 0.118, 12),
    drum(v(0.452, 0.85, 0), Z, 0.0062, 0.118, 10),
    softBox(0.05, 0.03, 0.05, 0.007, 1).translate(0.428, 0.8, 0),
    softBox(0.2, 0.007, 0.2, 0.003, 1).translate(0.6, by0 + 0.002, 0),
  );
  if (fine())
    for (let i = 0; i < 6; i++)
      black.push(
        softBox(0.012, 0.004, 0.18, 0.0018, 1).translate(0.523 + i * 0.031, by0 + 0.007, 0),
      );

  // --- Hộp điều khiển sau giỏ: thân, nắp thu sóng, mặt quét quay về người lái có đèn trạng thái.
  const tilt = (g: BufferGeometry) => g.rotateZ(0.2).translate(0.413, 0.95, 0);
  black.push(
    tilt(softBox(0.052, 0.098, 0.1, 0.012, 2)),
    tilt(softBox(0.062, 0.02, 0.112, 0.008, 2).translate(0.002, 0.057, 0)),
    tilt(softBox(0.034, 0.05, 0.05, 0.008, 1).translate(0.004, -0.07, 0)),
  );
  if (fine())
    for (let i = 0; i < 4; i++)
      black.push(
        tilt(softBox(0.004, 0.005, 0.07, 0.0015, 1).translate(0.026, -0.03 + i * 0.013, 0)),
      );
  const face = tilt(softBox(0.004, 0.062, 0.076, 0.0018, 1).translate(-0.0265, 0.006, 0));
  const led = tilt(
    turn(
      [
        [0.0125, 0],
        [0.0125, 0.0012],
        [0.0098, 0.0012],
        [0.0098, 0],
      ].reverse() as [number, number][],
      v(-0.0284, 0.01, 0),
      X.clone().negate(),
      24,
    ),
  );

  // --- Đèn trước tròn dưới miệng giỏ, biển mã teal có dải trắng UEH.
  const lamp = v(0.758, 0.905);
  black.push(
    turn(
      [
        [0, -0.034],
        [0.014, -0.033],
        [0.026, -0.022],
        [0.031, -0.004],
        [0.031, 0.006],
        [0.028, 0.008],
        [0.0265, 0.004],
      ],
      lamp,
      X,
      26,
    ),
    softBox(0.02, 0.034, 0.02, 0.004, 1).translate(0.742, 0.935, 0),
  );
  const lampGlass = turn(
    [
      [0.0266, 0.003],
      [0.024, 0.0065],
      [0.017, 0.002],
      [0.0085, 0.001],
      [0.0075, 0.007],
      [0, 0.0095],
    ],
    lamp,
    X,
    24,
  );
  const plateX = 0.756;
  const plateY = 0.812;
  const sign = (w: number, h: number, t: number, b: number) =>
    plate(
      roundedPoly(
        [
          [-w / 2, -h / 2],
          [w / 2, -h / 2],
          [w / 2, h / 2],
          [-w / 2, h / 2],
        ],
        0.009,
      ),
      t,
      b,
      5,
      1,
    ).rotateY(Math.PI / 2);
  const W = 0.232;
  const H = 0.104;
  const tealPlate = sign(W, H, 0.005, 0.001).translate(plateX, plateY, 0);
  cream.push(sign(W + 0.009, H + 0.009, 0.004, 0.001).translate(plateX - 0.0022, plateY, 0));
  // Dải trắng trên biển mang chữ UEH teal: đàn xe ẩn mã riêng thì biển vẫn có chữ.
  const band = plateY + H / 2 - 0.0175;
  cream.push(new BoxGeometry(0.0012, 0.023, W - 0.012).translate(plateX + 0.0028, band, 0));
  const plateMark = ueh(0.0145)
    .rotateY(Math.PI / 2)
    .translate(plateX + 0.0044, band, 0);
  alloy.push(
    drum(v(plateX + 0.003, band, 0.098), X, 0.0045, 0.004, 10, 0.001),
    drum(v(plateX + 0.003, band, -0.098), X, 0.0045, 0.004, 10, 0.001),
  );
  black.push(softBox(0.03, 0.06, 0.11, 0.004, 1).translate(plateX - 0.02, plateY + 0.004, 0));

  // --- Chắn bùn tôn dập trắng ngà có thành bên; đuôi sau hất ra, đèn đỏ.
  const frontFender = fender(
    FRONT,
    26,
    176,
    (a) => {
      const tip = Math.max(0, (46 - a) / 20);
      return [FENDER_R + 0.012 * tip * tip, 0.036 - 0.004 * tip, FENDER_R - 0.031 + 0.026 * tip];
    },
    { segs: 30, across: 10, pow: 2.7 },
  );
  const rearFender = fender(
    REAR,
    3,
    178,
    (a) => {
      const k = Math.max(0, (a - 152) / 26);
      return [FENDER_R + 0.034 * k * k, 0.042, FENDER_R - 0.033 + 0.034 * k * k];
    },
    { segs: 34, across: 10, pow: 2.7 },
  );
  cream.push(frontFender, rearFender);
  for (const s of [1, -1])
    alloy.push(
      bar(
        v(FRONT.x + 0.262, FRONT.y + 0.172, 0.033 * s),
        v(FRONT.x + 0.006, FRONT.y + 0.004, 0.0585 * s),
        0.0024,
        0.0024,
        6,
        "open",
      ),
    );
  const [frontPanels, frontTrim] = panels("front", frontPanelShape, FRONT, 0.044);
  const [rearPanels, rearTrim] = panels("rear", rearPanelShape, REAR, 0.05);
  cream.push(frontTrim, rearTrim);
  // Vít bắt tấm ốp.
  if (fine())
    for (const [c, x, y, z] of [
      [FRONT, -0.05, 0.075, 0.0445],
      [FRONT, -0.1, 0.285, 0.0445],
      [FRONT, -0.272, 0.108, 0.0445],
      [REAR, 0.27, 0.05, 0.0505],
      [REAR, 0.135, 0.05, 0.0505],
      [REAR, -0.262, 0.152, 0.0505],
    ] as const)
      for (const s of [1, -1])
        alloy.push(drum(v(c.x + x, c.y + y, z * s), Z, 0.0055, 0.003, 10, 0.001));
  const ta = 163 * DEG;
  const tailAt = v(REAR.x + Math.cos(ta) * 0.349, REAR.y + Math.sin(ta) * 0.349);
  const lens = softBox(0.024, 0.036, 0.052, 0.009, 2)
    .rotateZ(ta - Math.PI)
    .translate(tailAt.x - 0.009, tailAt.y + 0.003, 0);
  black.push(
    softBox(0.014, 0.046, 0.06, 0.006, 1)
      .rotateZ(ta - Math.PI)
      .translate(tailAt.x + 0.001, tailAt.y, 0),
  );

  // --- Giá khóa đen sau ống đứng, khóa bánh ở đầu dưới.
  const back = v(-0.9733, -0.2296);
  const off = (t: number, d: number) => seatAt(t).add(back.clone().multiplyScalar(d));
  black.push(
    body([off(0.88, 0.032), off(0.7, 0.038), off(0.52, 0.05)], () => [0.0115, 0.02], {
      segs: 8,
      radial: 14,
      pow: 4,
      cap0: 0.008,
    }),
    drum(seatAt(0.82), SEAT_DIR, 0.0232, 0.024, 20, 0.003),
    drum(seatAt(0.6), SEAT_DIR, 0.0232, 0.024, 20, 0.003),
  );
  const lockAt = off(0.44, 0.06);
  // Nút khóa nghiêng theo giá khóa (−0,23 rad): chốt nhấc theo trục Y của nút là đúng trục của chốt.
  const lockBody = merge([
    softBox(0.05, 0.088, 0.058, 0.013, 2),
    softBox(0.03, 0.05, 0.064, 0.008, 1).translate(-0.004, 0.004, 0),
    drum(v(0, -0.045, 0), v(0, 1, 0), 0.0105, 0.008, 16),
  ]);
  const lockPin = bar(v(0, -0.08), v(0, -0.02), 0.0055, 0.0055, 14, true);

  // --- Chữ UEH trắng trên tấm ốp sau và trên ống chéo.
  const word = bothSides(() => ueh(0.066), REAR.x + 0.03, REAR.y + 0.197, 0.051);

  // Nhãn QR bên phải biển, mã chữ trắng bên trái.
  const low = plateY - 0.0135;
  const parts: Part[] = [
    { name: "frame", geometry: merge(frame), material: graphite },
    { name: "fenders", geometry: merge(cream), material: ivory },
    frontPanels,
    rearPanels,
    { name: "ueh_decal", geometry: word, material: white },
    { name: "black_parts", geometry: merge(black), material: blackSatin },
    { name: "soft_parts", geometry: merge(matte), material: blackMatte },
    { name: "silver_parts", geometry: merge(alloy), material: silver },
    { name: "ctrl_face", geometry: face, material: screen },
    { name: "ctrl_led", geometry: led, material: mint },
    { name: "head_lamp", geometry: lampGlass, material: glass },
    { name: "tail_reflector", geometry: lens, material: redLens },
    { name: "code_plate", geometry: merge([tealPlate, plateMark]), material: M.teal },
  ];
  const children: SceneNode[] = [
    wheel("wheel_front", FRONT, false),
    wheel("wheel_rear", REAR, true),
    crank,
  ];
  if (labels) {
    const codeW = 0.118;
    parts.push({
      name: "code_decal",
      geometry: decal(codeW, codeW / 2.6)
        .rotateY(Math.PI / 2)
        .translate(plateX + 0.0036, low, 0.042),
      material: labels.code,
    });
    const qrH = 0.072;
    children.push({
      name: "qr_label",
      parts: [
        {
          name: "qr_label_mesh",
          geometry: decal(qrH * (1024 / 1408), qrH)
            .rotateY(Math.PI / 2)
            .translate(plateX + 0.0036, low, -0.068),
          material: labels.qr,
        },
      ],
    });
  }
  children.push({
    name: "wheel_lock",
    matrix: tr(lockAt.x, lockAt.y, 0, 0, 0, -0.23),
    parts: [{ name: "lock_body", geometry: lockBody, material: blackSatin }],
    children: [
      {
        name: "wheel_lock_pin",
        parts: [{ name: "lock_pin_mesh", geometry: lockPin, material: M.chrome }],
      },
    ],
  });
  const dress = (n: SceneNode): SceneNode => ({
    ...n,
    parts: n.parts?.map((p) => ({ ...p, material: mat(p.material) })),
    children: n.children?.map(dress),
  });
  return [
    dress({
      name: "bike",
      extras: { code, kind: "bike", source: "xd-chi-tiet.md" },
      parts,
      children,
    }),
  ];
}

export async function bikeModel(code = heroCode("bike")): Promise<ModelSpec> {
  const labels = { qr: await qrMaterial(code), code: codeDecal(code) };
  const roots = withDetail(0.83, true, () => buildBike(code, labels, (m) => m));
  return { name: "bike", roots, maxTriangles: 45_000, extras: { code, wheelRadius: R } };
}

/**
 * Bản vừa (đàn xe, máy cách 2–8 m): cùng mã dựng với ít đoạn hơn, pháp tuyến vẫn mượt; không texture, không nhãn mã
 * riêng.
 */
export function bikeMidModel(code = heroCode("bike")): ModelSpec {
  const roots = withDetail(0.32, false, () => buildBike(code, null, flat));
  return { name: "bike-mid", roots, maxTriangles: 10_000, extras: { mid: true } };
}

/** Giỏ hở miệng cho bản rút gọn: đáy và bốn thành mỏng (hộp đặc nhìn như thùng giấy). */
export function openBasket(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  w: number,
): BufferGeometry {
  const t = 0.006;
  const L = x1 - x0;
  const H = y1 - y0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return merge([
    new BoxGeometry(L, t, w).translate(cx, y0, 0),
    new BoxGeometry(t, H, w).translate(x0, cy, 0),
    new BoxGeometry(t, H, w).translate(x1, cy, 0),
    new BoxGeometry(L, H, t).translate(cx, cy, w / 2),
    new BoxGeometry(L, H, t).translate(cx, cy, -w / 2),
  ]);
}

/** Bản rút gọn (đàn xe ở xa): bánh, chắn bùn, tấm ốp teal, khung, giỏ, yên theo đúng dáng bản đầy đủ. */
export function bikeLodModel(): ModelSpec {
  const wheel = (c: Vector3) => new TorusGeometry(R - 0.02, 0.021, 6, 20).translate(c.x, c.y, 0);
  const rimRing = (c: Vector3) => new TorusGeometry(R - 0.045, 0.012, 4, 18).translate(c.x, c.y, 0);
  const fenders = merge([
    loft(
      arc(FRONT, () => FENDER_R, 14, 150, 7),
      () => [0.007, 0.04],
      8,
      4,
      2,
    ),
    loft(
      arc(REAR, () => FENDER_R, 12, 170, 8),
      () => [0.007, 0.046],
      9,
      4,
      2,
    ),
  ]);
  const panel = (shape: Shape, c: Vector3) => new ShapeGeometry(shape, 2).translate(c.x, c.y, 0);
  const frame = merge([
    loft(
      [v(0.392, 0.79), v(0.235, 0.515), v(0.045, 0.335), v(-0.096, 0.33)],
      () => [0.03, 0.025],
      6,
      6,
      2,
    ),
    new BoxGeometry(0.038, 0.56, 0.038).rotateZ(0.23).translate(-0.143, 0.535, 0),
    new BoxGeometry(0.04, 0.17, 0.045).rotateZ(0.32).translate(0.38, 0.775, 0),
    ...[1, -1].map((z) =>
      new BoxGeometry(0.024, 0.42, 0.024).rotateZ(0.32).translate(0.475, 0.5, 0.064 * z),
    ),
    new BoxGeometry(0.47, 0.022, 0.12).rotateZ(-0.075).translate(-0.31, 0.288, 0),
    new BoxGeometry(0.5, 0.02, 0.1).rotateZ(0.85).translate(-0.37, 0.52, 0),
    cylinderZ(0.118, 0.03, 10).translate(BB.x, BB.y, 0.066),
  ]);
  const black = merge([
    openBasket(0.445, 0.74, 0.76, 0.97, 0.36),
    new BoxGeometry(0.075, 0.12, 0.13).translate(0.4, 0.93, 0),
    new BoxGeometry(0.24, 0.06, 0.2).translate(-0.24, 0.84, 0),
  ]);
  const bar = merge([
    new BoxGeometry(0.04, 0.025, 0.6).translate(0.29, 0.985, 0),
    new BoxGeometry(0.03, 0.14, 0.03).translate(0.35, 0.92, 0),
  ]);
  return {
    name: "bike-lod",
    maxTriangles: 1500,
    roots: [
      {
        name: "bike-lod_root",
        extras: { lod: true },
        parts: [
          { name: "frame", geometry: frame, material: lodFlat(graphite) },
          {
            name: "wheels",
            geometry: merge([wheel(FRONT), wheel(REAR)]),
            material: lodFlat({ ...M.rubber, doubleSided: true }),
          },
          {
            name: "rims",
            geometry: merge([rimRing(FRONT), rimRing(REAR)]),
            material: lodFlat(rimWhite),
          },
          { name: "fenders", geometry: fenders, material: lodFlat(ivory) },
          {
            name: "panels",
            geometry: merge([
              panel(frontPanelShape(0.004), FRONT),
              panel(rearPanelShape(0.004), REAR),
            ]),
            material: lodFlat({ ...M.teal, doubleSided: true }),
          },
          { name: "black", geometry: black, material: lodFlat(blackMatte) },
          { name: "bar", geometry: bar, material: lodFlat(silver) },
        ],
      },
    ],
  };
}
