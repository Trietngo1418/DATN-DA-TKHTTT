// Xe đạp điện kiểu Việt Nam (story 14.10): gầm thấp như xe tay ga, có bàn đạp. Nhãn QR và mã bên hông theo mã xe
// chính trong dữ liệu nạp (`codes.ts`, N-12), nhãn dùng chung `qrMaterial` với scooter N-05.
//
// Dựng theo bản liệt kê `.working/redo5/xdd-chi-tiet.md` (xe mẫu Yadea i8 H, đã duyệt ở cổng a), theo kiểu xe,
// không chép mẫu xe: không logo, tên hay đường nét riêng của hãng. Thân màu mực ánh ngọc trai, baga sắt,
// motor moay-ơ mặt bạc; phụ kiện chia sẻ (nhãn QR, khóa bánh, dải đèn trạng thái) gắn như N-05, tên nút
// giữ như AD-28.
//
// Bản 3 (22/12/2026): can lại từng mảng trên ảnh ngang và ảnh ba phần tư: yếm trước bản rộng viền crôm, chắn bùn
// trước ôm bánh có thành bên, đầu xe loe đỡ đồng hồ tròn, đèn pha chóa đen có vòng LED, giỏ thép vát đáy, cột yên
// liền khung sau bằng góc lượn, yên vuốt có đường chỉ, chắn bùn sau che nửa bánh, giảm xóc lò xo, lốp béo.
//
// Kích thước đo trên ảnh ngang `xdd-yadea-i8h-side-01.jpg` (khổ 1280, xe quay đầu sang trái, bánh đường kính
// 0,38 m làm thước: 1,59 mm mỗi điểm ảnh): dài 1,6 m, trục cách nhau 1,14 m, ghi đông cao 1,14 m, yên cao
// 0,83 m, sàn cao 0,37 m. Hệ trục: mét, Y lên, đầu xe hướng +X, Z sang trái người lái, gốc ở mặt đất giữa hai
// trục bánh.
import {
  BoxGeometry,
  type BufferGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  type Vector3,
} from "three";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { arc, loft } from "../ktx/loft.ts";
import { blockText } from "../ktx/tex.ts";
import { lodFlat, M, qrMaterial } from "../lib/materials.ts";
import { cylinderZ, decal, merge, place } from "../lib/shapes.ts";
import { openBasket } from "./bikes.ts";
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
  plate,
  polyTube,
  roundedPoly,
  skin,
  softBox,
  steps,
  sweep,
  turn,
  ueh,
  v,
  wireBasket,
  withDetail,
  X,
  Y,
  Z,
} from "./kit.ts";

const S = 0.00159;
/** Điểm ảnh của ảnh ngang (khổ 1280) → mét theo hệ trục xe. */
const Q = (px: number, py: number, z = 0) => v((635 - px) * S, (790 - py) * S, z);

const R = 0.19; // bán kính bánh kể cả lốp
const FRONT = Q(275, 670);
const REAR = Q(995, 670);
const DEG = Math.PI / 180;

const pearlInk: PbrMaterial = {
  name: "ebike-paint-ink-pearl",
  color: "#1f2d40",
  roughness: 0.36,
  metalness: 0.42,
  clearcoat: 1,
  clearcoatRoughness: 0.04,
};
const blackMatte: PbrMaterial = {
  name: "ebike-black-matte",
  color: "#1a1b1d",
  roughness: 0.62,
  metalness: 0,
};
const blackGloss: PbrMaterial = {
  name: "ebike-black-gloss",
  color: "#090b0d",
  roughness: 0.1,
  metalness: 0,
  clearcoat: 1,
  clearcoatRoughness: 0.03,
};
const deckRubber: PbrMaterial = {
  name: "ebike-deck-rubber",
  color: "#7d7e80",
  roughness: 0.82,
  metalness: 0,
};
const seatLeather: PbrMaterial = {
  name: "ebike-seat",
  color: "#857a70",
  roughness: 0.5,
  metalness: 0,
};
const thread: PbrMaterial = {
  name: "ebike-thread",
  color: "#b9aea2",
  roughness: 0.8,
  metalness: 0,
};
const cast: PbrMaterial = {
  name: "ebike-cast",
  color: "#b9bdc1",
  roughness: 0.42,
  metalness: 0.85,
};
const silver: PbrMaterial = { name: "ebike-alloy", color: "#cfd3d6", roughness: 0.2, metalness: 1 };
const amber: PbrMaterial = {
  name: "ebike-amber",
  color: "#e07a14",
  roughness: 0.22,
  metalness: 0,
  emissive: "#a0560c",
  emissiveStrength: 0.35,
};
const redLens: PbrMaterial = {
  name: "ebike-red-lens",
  color: "#b3121a",
  roughness: 0.14,
  metalness: 0,
  clearcoat: 1,
  emissive: "#b3121a",
  emissiveStrength: 0.45,
};
const ledRing: PbrMaterial = {
  name: "ebike-led-ring",
  color: "#f4f8fb",
  roughness: 0.3,
  metalness: 0,
  emissive: "#f4f8fb",
  emissiveStrength: 1.1,
};
const glow: PbrMaterial = {
  name: "ebike-dash-glow",
  color: "#b8ffb0",
  roughness: 0.4,
  metalness: 0,
  emissive: "#b8ffb0",
  emissiveStrength: 1.1,
};
const white: PbrMaterial = { name: "ebike-mark", color: "#ffffff", roughness: 0.42, metalness: 0 };
/** Mã xe chữ trắng hai bên hông sàn. */
const codeDecal = (code: string): PbrMaterial => ({
  name: `ebike-decal-code-${code}`,
  color: "#ffffff",
  roughness: 0.4,
  metalness: 0,
  map: blockText(`ebike-tex-code-${code}`, code, "#ffffff", 128),
  transparent: true,
});

const TIRE_W = 0.078;
/** Lốp béo không săm: hông phồng, vai bo, ba rãnh dọc ở mặt lốp. */
function tireProfile(): [number, number][] {
  const w = TIRE_W / 2;
  const half: [number, number][] = fine()
    ? [
        [0.122, w * 0.66],
        [0.127, w * 0.82],
        [0.138, w * 0.95],
        [0.152, w],
        [0.166, w * 0.93],
        [0.177, w * 0.76],
        [0.184, w * 0.54],
        [0.1864, w * 0.42],
        [0.1835, w * 0.38],
        [0.1845, w * 0.3],
        [0.1882, w * 0.26],
        [0.19, w * 0.09],
        [0.187, w * 0.05],
      ]
    : [
        [0.123, w * 0.7],
        [0.146, w],
        [0.176, w * 0.78],
        [0.19, w * 0.2],
      ];
  return [...half.map(([r, y]) => [r, -y] as [number, number]), ...[...half].reverse()];
}

/** Bánh xe: lốp béo, vành đúc nhiều nan mảnh, đùm phanh trước; bánh sau là motor moay-ơ mặt bạc. */
function wheel(name: string, c: Vector3, motor: boolean): SceneNode {
  const round = fine() ? 88 : 144; // nhân hệ số chi tiết, bản vừa còn 32 đoạn
  const h = 0.03;
  const rimProf: [number, number][] = fine()
    ? [
        [0.121, -h * 0.75],
        [0.1285, -h * 0.82],
        [0.1285, -h],
        [0.1225, -h * 1.02],
        [0.117, -h * 0.82],
        [0.108, -h * 0.72],
        [0.1035, -h * 0.5],
        [0.1035, h * 0.5],
        [0.108, h * 0.72],
        [0.117, h * 0.82],
        [0.1225, h * 1.02],
        [0.1285, h],
        [0.1285, h * 0.82],
        [0.121, h * 0.75],
      ]
    : [
        [0.1285, -h],
        [0.118, -h],
        [0.1035, -h * 0.6],
        [0.1035, h * 0.6],
        [0.118, h],
        [0.1285, h],
      ];
  const alloy: BufferGeometry[] = [turn(rimProf.reverse(), v(0, 0), Z.clone().negate(), round)];
  const bright: BufferGeometry[] = [];
  const dark: BufferGeometry[] = [];
  if (motor) {
    // Vỏ motor: nắp phẳng có bậc, gờ tròn quanh trục, vành vít sát mép.
    if (!fine())
      alloy.push(
        turn(
          [
            [0, -0.045],
            [0.098, -0.037],
            [0.104, 0],
            [0.098, 0.037],
            [0, 0.045],
          ],
          v(0, 0),
          Z,
          64,
        ),
      );
    else
      alloy.push(
        turn(
          [
            [0, -0.052],
            [0.03, -0.052],
            [0.034, -0.046],
            [0.074, -0.043],
            [0.079, -0.039],
            [0.099, -0.037],
            [0.1045, -0.03],
            [0.1045, 0.03],
            [0.099, 0.037],
            [0.079, 0.039],
            [0.074, 0.043],
            [0.034, 0.046],
            [0.03, 0.052],
            [0, 0.052],
          ],
          v(0, 0),
          Z,
          56,
        ),
      );
    if (fine())
      for (let i = 0; i < 10; i++) {
        const a = ((i + 0.5) / 10) * Math.PI * 2;
        for (const s of [1, -1])
          bright.push(
            drum(
              v(Math.cos(a) * 0.0895, Math.sin(a) * 0.0895, 0.0385 * s),
              Z,
              0.0042,
              0.005,
              10,
              0.001,
            ),
          );
        const rib = softBox(0.036, 0.004, 0.004, 0.0015, 1).rotateZ(a);
        alloy.push(both(rib.translate(Math.cos(a) * 0.054, Math.sin(a) * 0.054, 0.0445)));
      }
  } else {
    if (!fine())
      alloy.push(
        turn(
          [
            [0, -0.05],
            [0.024, -0.038],
            [0.057, -0.03],
            [0.057, 0.022],
            [0.024, 0.032],
            [0, 0.05],
          ],
          v(0, 0),
          Z,
          44,
        ),
      );
    else
      alloy.push(
        turn(
          [
            [0, -0.05],
            [0.02, -0.05],
            [0.024, -0.038],
            [0.052, -0.034],
            [0.057, -0.028],
            [0.057, 0.02],
            [0.052, 0.026],
            [0.026, 0.03],
            [0.022, 0.05],
            [0, 0.05],
          ],
          v(0, 0),
          Z,
          40,
        ),
      );
    // Nan đúc mảnh, hơi thon ra vành, xếp hai lớp so le.
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const z = i % 2 ? 0.012 : -0.012;
      const p = (r: number, k: number) => v(Math.cos(a) * r, Math.sin(a) * r, z * k);
      alloy.push(
        polyTube([p(0.052, 1), p(0.106, 1.35)], (t) => 0.0056 - 0.0012 * t, 8, false, "open"),
      );
    }
    // Tay đòn phanh và lò xo hồi.
    if (fine())
      bright.push(
        plate(
          roundedPoly(
            [
              [-0.014, -0.014],
              [0.06, -0.011],
              [0.06, 0.009],
              [-0.014, 0.014],
            ],
            0.009,
          ),
          0.005,
          0.0012,
          4,
          1,
        )
          .rotateZ(2.5)
          .translate(-0.005, 0.012, 0.044),
        drum(v(-0.05, 0.045, 0.045), Z, 0.0065, 0.014, 10),
      );
  }
  bright.push(drum(v(0, 0), Z, 0.0075, motor ? 0.216 : 0.186, 12));
  // Van bơm.
  if (fine()) {
    const a = -1.9;
    const d = v(Math.cos(a), Math.sin(a));
    dark.push(
      bar(
        d.clone().multiplyScalar(0.105),
        d.clone().multiplyScalar(0.078),
        0.004,
        0.003,
        8,
      ).translate(0, 0, motor ? 0.045 : 0.008),
    );
  }
  const parts: Part[] = [
    { name: `${name}_tire`, geometry: turn(tireProfile(), v(0, 0), Z, round), material: M.tire },
    { name: `${name}_rim`, geometry: merge(alloy), material: cast },
    { name: `${name}_bolts`, geometry: merge(bright), material: silver },
  ];
  if (dark.length)
    parts.push({ name: `${name}_valve`, geometry: merge(dark), material: blackMatte });
  return { name, matrix: at(c.x, c.y, c.z), parts };
}

/** Yên đơn: đuôi cao, lưng võng, mũi bo tròn, đường chỉ chạy quanh hông và vắt chéo như ảnh mẫu. */
function seat(): { cover: BufferGeometry; seam: BufferGeometry } {
  const x0 = Q(913, 0).x;
  const x1 = Q(697, 0).x;
  const y = (py: number) => Q(0, py).y;
  const width = curve([
    [0, 0.03, 0],
    [0.025, 0.078, 0],
    [0.1, 0.116, 0],
    [0.3, 0.131, 0],
    [0.62, 0.119, 0],
    [0.86, 0.095, 0],
    [0.97, 0.064, 0],
    [1, 0.024, 0],
  ]);
  const line = curve([
    [0, y(290), y(304)],
    [0.05, y(268), y(320)],
    [0.18, y(261), y(326)],
    [0.45, y(268), y(329)],
    [0.7, y(271), y(329)],
    [0.93, y(273), y(327)],
    [1, y(294), y(311)],
  ]);
  const n = steps(30, 10);
  const m = steps(26, 12);
  const rows: Vector3[][] = [];
  const edge: Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const u = 0.5 - 0.5 * Math.cos((Math.PI * i) / n);
    const x = x0 + (x1 - x0) * u;
    const [w] = width(u);
    const [top, low] = line(u);
    const mid = low + (top - low) * 0.42;
    rows.push(
      Array.from({ length: m }, (_, j) => {
        const f = ((j + 0.5) / m) * Math.PI * 2;
        const e = 0.62;
        const cz = Math.sign(Math.cos(f)) * Math.abs(Math.cos(f)) ** e;
        const sy = Math.sign(Math.sin(f)) * Math.abs(Math.sin(f)) ** e;
        const dip =
          sy > 0 ? 0.006 * Math.exp(-((cz * w) ** 2) / 0.0016) * Math.sin(Math.PI * u) : 0;
        return v(x, mid + sy * (sy > 0 ? top - mid : mid - low) - dip, w * cz);
      }),
    );
    edge.push(v(x, mid + (top - mid) * 0.5, w * 0.985));
  }
  const ring = [...edge, ...edge.map((p) => v(p.x, p.y, -p.z)).reverse()];
  return { cover: skin(rows), seam: polyTube(ring, 0.0014, 4, true) };
}

/** Số bảy đoạn trên mặt đồng hồ (mặt phẳng XY hướng +Z), cao `h`. */
function sevenSeg(text: string, h: number): BufferGeometry {
  const on: Record<string, string> = {
    "0": "abcdef",
    "2": "abged",
    "5": "afgcd",
  };
  const w = h * 0.52;
  const t = h * 0.12;
  const seg: Record<string, [number, number, number, number]> = {
    a: [0, h / 2, w - t, t],
    g: [0, 0, w - t, t],
    d: [0, -h / 2, w - t, t],
    b: [w / 2, h / 4, t, h / 2 - t],
    c: [w / 2, -h / 4, t, h / 2 - t],
    f: [-w / 2, h / 4, t, h / 2 - t],
    e: [-w / 2, -h / 4, t, h / 2 - t],
  };
  return merge(
    [...text].flatMap((ch, i) =>
      [...on[ch]].map((s) => {
        const [x, y, sx, sy] = seg[s];
        return decal(sx, sy).translate(x + (i - (text.length - 1) / 2) * w * 1.5, y, 0);
      }),
    ),
  );
}

type Mats = (m: PbrMaterial) => PbrMaterial;

/** Dựng xe theo mức chi tiết đang đặt; `mat` đổi vật liệu (bản vừa bỏ texture), `labels` là nhãn QR và mã. */
function buildEbike(
  code: string,
  labels: { qr: PbrMaterial; code: PbrMaterial } | null,
  mat: Mats,
): SceneNode[] {
  const paint: BufferGeometry[] = [];
  const black: BufferGeometry[] = [];
  const gloss: BufferGeometry[] = [];
  const chrome: BufferGeometry[] = [];
  const alloy: BufferGeometry[] = [];

  // --- Yếm trước: thân cong từ sàn lên cổ (cột sau) và tấm yếm bản rộng ôm phía trước, viền crôm chạy dọc mép.
  paint.push(
    body(
      [Q(478, 580), Q(468, 520), Q(458, 455), Q(460, 390), Q(476, 310), Q(494, 232)],
      curve([
        [0, 0.056, 0.082],
        [0.16, 0.047, 0.062],
        [0.4, 0.04, 0.054],
        [0.75, 0.038, 0.052],
        [1, 0.045, 0.054],
      ]),
      { segs: 24, radial: 26, pow: 2.8 },
    ),
  );
  const shield = [Q(397, 458), Q(411, 405), Q(432, 335), Q(452, 270), Q(465, 236)];
  const shieldHalf = curve([
    [0, 0.045, 0.088],
    [0.2, 0.05, 0.104],
    [0.6, 0.047, 0.108],
    [0.88, 0.043, 0.09],
    [1, 0.036, 0.066],
  ]);
  paint.push(body(shield, shieldHalf, { segs: 22, radial: 32, pow: 4.2, cap0: 0.02, cap1: 0.03 }));
  const trimLine = [
    Q(402, 442, 0.1015),
    Q(414, 396, 0.1065),
    Q(433, 330, 0.108),
    Q(449, 278, 0.0985),
  ];
  chrome.push(both(sweep(trimLine, 0.0042, 14, 8)));

  // --- Đầu xe loe đỡ đồng hồ: khe hở mảnh với yếm, vành đen bóng nghiêng về người lái.
  const headUp = v(-0.42, 0.907).normalize(); // pháp tuyến mặt đồng hồ
  gloss.push(drum(Q(494, 230), v(-0.12, 1), 0.052, 0.012, 32, 0.001));
  const neck = Q(495, 226);
  const rows: Vector3[][] = [];
  const nr = steps(12, 5);
  const nk = steps(36, 14);
  const headR = curve([
    [0, 0.054, 0],
    [0.35, 0.056, 0],
    [0.75, 0.068, 0],
    [1, 0.074, 0],
  ]);
  const dashC = Q(491, 160);
  for (let i = 0; i <= nr; i++) {
    const t = i / nr;
    const up = v(-0.12, 1)
      .normalize()
      .lerp(headUp, t ** 1.3)
      .normalize();
    const ax = v(up.y, -up.x);
    const c = neck.clone().lerp(dashC, t);
    const [r] = headR(t);
    rows.push(
      Array.from({ length: nk }, (_, j) => {
        const a = (j / nk) * Math.PI * 2;
        return c
          .clone()
          .addScaledVector(ax, Math.cos(a) * r)
          .add(v(0, 0, Math.sin(a) * r * 0.97));
      }),
    );
  }
  paint.push(skin(rows));
  gloss.push(
    turn(
      [
        [0.0755, -0.001],
        [0.077, 0.004],
        [0.0765, 0.019],
        [0.073, 0.0235],
        [0.068, 0.0215],
        [0, 0.0215],
      ],
      dashC,
      headUp,
      44,
    ),
  );
  // Mặt số: tốc độ, vạch pin, vạch trạng thái (nhìn từ phía người lái).
  const onDash = (g: BufferGeometry) => {
    // Mặt phẳng XY của hình → mặt đồng hồ: +Z ra ngoài, +Y về phía đầu xe, +X sang phải người lái.
    const out = g.rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
    out.rotateZ(Math.atan2(-headUp.x, headUp.y));
    const p = dashC.clone().addScaledVector(headUp, 0.0222);
    return out.translate(p.x, p.y, p.z);
  };
  const dashMarks = onDash(
    merge([
      sevenSeg("25", 0.034).translate(0, 0.012, 0),
      ...[0, 1, 2, 3, 4].map((i) => decal(0.0085, 0.007).translate((i - 2) * 0.0105, -0.03, 0)),
      decal(0.07, 0.0014).translate(0, -0.0175, 0),
    ]),
  );

  // --- Đèn pha: vỏ bầu, viền crôm, chóa đen bóng, vòng LED, thấu kính giữa.
  const lampDir = v(1, -0.05).normalize();
  const lampAt = Q(404, 236);
  const lampSegs = fine() ? 44 : 72; // mặt đèn tròn là điểm nhìn chính, bản vừa cũng giữ 16 cạnh
  paint.push(
    turn(
      [
        [0, -0.112],
        [0.03, -0.108],
        [0.052, -0.088],
        [0.066, -0.056],
        [0.0725, -0.02],
        [0.0735, 0],
      ],
      lampAt,
      lampDir,
      lampSegs,
    ),
    body([Q(470, 246), Q(440, 240)], () => [0.036, 0.042], { segs: 3, radial: 20, pow: 2.4 }),
  );
  chrome.push(
    turn(
      !fine()
        ? [
            [0.0735, -0.004],
            [0.0768, 0.006],
            [0.0735, 0.0155],
            [0.0655, 0.0095],
          ]
        : [
            [0.0735, -0.004],
            [0.0765, 0.0],
            [0.0768, 0.011],
            [0.0735, 0.0155],
            [0.0685, 0.0145],
            [0.0665, 0.006],
          ],
      lampAt,
      lampDir,
      lampSegs,
    ),
  );
  gloss.push(
    turn(
      !fine()
        ? [
            [0.0675, 0.008],
            [0.0545, 0.0075],
            [0.0275, -0.001],
          ]
        : [
            [0.0675, 0.008],
            [0.0545, 0.0075],
            [0.046, 0.0015],
            [0.0275, -0.001],
          ],
      lampAt,
      lampDir,
      lampSegs,
    ),
  );
  const led = turn(
    !fine()
      ? [
          [0.0655, 0.0095],
          [0.056, 0.0105],
        ]
      : [
          [0.0655, 0.0085],
          [0.064, 0.0115],
          [0.057, 0.0115],
          [0.0555, 0.0085],
        ],
    lampAt,
    lampDir,
    lampSegs,
  );
  const projector = turn(
    [
      [0.03, -0.002],
      [0.0285, 0.0065],
      [0.0215, 0.0125],
      [0.011, 0.0155],
      [0, 0.0165],
    ],
    lampAt,
    lampDir,
    28,
  );

  // --- Ghi đông crôm chữ U cao, tay nắm có gân, công tắc, tay phanh đầu bi, đèn tròn dưới tay nắm.
  const gy = Q(0, 72).y;
  const gx = Q(538, 0).x;
  for (const s of [1, -1]) {
    chrome.push(
      sweep(
        [
          Q(500, 214, 0.045 * s),
          Q(500, 196, 0.066 * s),
          Q(501, 160, 0.086 * s),
          Q(509, 112, 0.112 * s),
          Q(521, 84, 0.155 * s),
          Q(532, 74, 0.21 * s),
          Q(537, 72, 0.262 * s),
          Q(538, 72, 0.3 * s),
        ],
        0.0112,
        30,
        14,
      ),
    );
    if (fine()) black.push(drum(Q(500, 205, 0.057 * s), v(0, 0.25, s), 0.0165, 0.018, 18, 0.003));
    const g0 = v(gx, gy, 0.283 * s);
    const prof: [number, number][] = [
      [0.012, 0],
      [0.0205, 0.0015],
      [0.0205, 0.007],
    ];
    if (fine())
      for (let i = 0; i < 8; i++) {
        const y = 0.0105 + i * 0.0128;
        prof.push([0.0165, y], [0.0182, y + 0.003], [0.0182, y + 0.0065], [0.0165, y + 0.0095]);
      }
    prof.push([0.0178, 0.115], [0.0192, 0.119], [0.0192, 0.124], [0.014, 0.129], [0, 0.13]);
    black.push(turn(prof, g0, v(-0.05, 0, s), 18));
    // Cụm công tắc và kẹp tay phanh.
    black.push(
      softBox(0.04, 0.037, 0.034, 0.009, 2).translate(gx, gy, 0.262 * s),
      sweep(
        [
          v(gx + 0.016, gy - 0.002, 0.24 * s),
          v(gx + 0.042, gy - 0.008, 0.262 * s),
          v(gx + 0.054, gy - 0.014, 0.31 * s),
          v(gx + 0.05, gy - 0.019, 0.395 * s),
        ],
        (t) => 0.0068 - 0.0022 * t,
        14,
        8,
      ),
    );
    if (fine())
      black.push(
        softBox(0.03, 0.026, 0.03, 0.007, 1).translate(gx - 0.012, gy - 0.026, 0.258 * s),
        drum(v(gx, gy, 0.232 * s), Z, 0.0165, 0.018, 16, 0.002),
      );
    if (fine())
      black.push(new SphereGeometry(0.0085, 12, 8).translate(gx + 0.05, gy - 0.019, 0.397 * s));
    // Đèn tròn dưới tay nắm: vỏ đen, viền crôm, mặt quay ra trước.
    const m = v(gx + 0.012, gy - 0.054, 0.222 * s);
    black.push(
      turn(
        [
          [0, -0.016],
          [0.018, -0.014],
          [0.0255, -0.006],
          [0.0262, 0.004],
        ],
        m,
        X,
        24,
      ),
      bar(v(gx + 0.004, gy - 0.012, 0.226 * s), m, 0.0062, 0.0062, 8),
    );
    chrome.push(
      turn(
        !fine()
          ? [
              [0.0268, 0.003],
              [0.024, 0.0095],
              [0, 0.0095],
            ]
          : [
              [0.0262, 0.003],
              [0.0272, 0.0085],
              [0.024, 0.0105],
              [0.0215, 0.007],
              [0.012, 0.006],
              [0.0105, 0.009],
              [0, 0.0095],
            ],
        m,
        X,
        26,
      ),
    );
    // Bó dây bọc xoắn chạy theo ghi đông xuống cổ xe, dây phanh.
    if (fine())
      black.push(
        sweep(
          [
            v(gx + 0.018, gy - 0.004, 0.236 * s),
            Q(512, 84, 0.185 * s),
            Q(499, 108, 0.128 * s),
            Q(489, 150, 0.098 * s),
            Q(486, 196, 0.074 * s),
            Q(488, 222, 0.045 * s),
          ],
          (t) => (fine() ? 0.0056 + 0.0009 * Math.sign(Math.sin(t * 95)) : 0.0056),
          fine() ? 50 : 26,
          7,
          "open",
        ),
      );
  }

  // --- Chắn bùn trước ôm bánh, nối lên yếm bằng cổ loe; vè cao su đuôi.
  paint.push(
    fender(
      FRONT,
      55,
      194,
      (a) => {
        const nose = Math.max(0, (92 - a) / 37);
        const rear = Math.max(0, (a - 140) / 54);
        return [
          0.272 - 0.014 * nose * nose - 0.02 * rear,
          0.093 - 0.026 * nose * nose + 0.006 * rear,
          0.186 + 0.056 * nose ** 1.5 + 0.012 * rear,
        ];
      },
      { segs: 34, across: 15, pow: 3.1, thick: 0.0035 },
    ),
    body(
      [Q(357, 560), Q(371, 512), Q(388, 470), Q(400, 446)],
      curve([
        [0, 0.088, 0.08],
        [0.35, 0.062, 0.074],
        [0.7, 0.05, 0.07],
        [1, 0.047, 0.069],
      ]),
      { segs: 14, radial: 26, pow: 2.9, cap0: 0.02 },
    ),
  );
  black.push(
    fender(FRONT, 188, 200, (a) => [0.249 - (a - 188) * 0.0008, 0.0965, 0.2], {
      segs: 5,
      across: 10,
      pow: 3.1,
    }),
    drum(Q(396, 448), v(-0.3, 1), 0.05, 0.016, 28, 0.003),
  );

  // --- Phuộc trước ống lồng bạc, má bắt trục, phản quang hổ phách.
  const refl: BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const f0 = Q(338, 560, 0.0655 * s);
    const f1 = Q(303, 668, 0.0655 * s);
    const fm = f0.clone().lerp(f1, 0.3);
    alloy.push(
      bar(f0, fm, 0.0135, 0.0135, 14),
      bar(fm, f1, 0.0185, 0.017, 16, true),
      plate(
        roundedPoly(
          [
            [-0.016, -0.016],
            [0.026, -0.016],
            [0.026, 0.004],
            [-0.004, 0.018],
            [-0.016, 0.016],
          ].map(([x, y]) => [-x, y]),
          0.008,
        ),
        0.013,
        0.002,
        4,
        1,
      ).translate(FRONT.x - 0.006, FRONT.y, 0.0655 * s),
      drum(v(FRONT.x, FRONT.y, 0.077 * s), Z, 0.0115, 0.009, 6, 0.001),
    );
    const d = f1.clone().sub(f0).normalize();
    const rc = fm.clone().lerp(f1, 0.42);
    refl.push(
      softBox(0.021, 0.058, 0.007, 0.0034, 2)
        .rotateZ(Math.atan2(-d.x, -d.y) * -1)
        .translate(rc.x, rc.y, 0.0845 * s),
    );
    if (fine())
      black.push(
        softBox(0.025, 0.063, 0.006, 0.003, 1)
          .rotateZ(Math.atan2(-d.x, -d.y) * -1)
          .translate(rc.x, rc.y, 0.082 * s),
      );
  }
  // Dây phanh trước.
  if (fine())
    black.push(
      sweep(
        [
          Q(412, 470, 0.045),
          Q(404, 540, 0.1),
          Q(392, 590, 0.104),
          Q(368, 650, 0.1),
          Q(330, 690, 0.085),
          Q(302, 676, 0.05),
        ],
        0.0032,
        22,
        6,
        "open",
      ),
    );

  // --- Giỏ thép bạc vát đáy, khay nhựa, tay kẹp; biển teal UEH ở mặt trước.
  const topX0 = Q(396, 0).x;
  const topX1 = Q(166, 0).x;
  const ty = (x: number) => Q(0, 322).y - ((x - topX0) / (topX1 - topX0)) * 0.012;
  const wire = wireBasket({
    top: [topX0, topX1, 0.168],
    bottom: [Q(368, 0).x, Q(198, 0).x, 0.126],
    y0: Q(0, 430).y,
    y1: ty,
    nx: fine() ? 5 : 4,
    nz: fine() ? 5 : 4,
    wire: 0.0028,
    rim: 0.0062,
    mid: [0.62, 0.3],
  });
  black.push(
    softBox(0.21, 0.014, 0.2, 0.006, 1).translate(Q(283, 0).x, Q(0, 425).y, 0),
    softBox(0.022, 0.1, 0.075, 0.009, 2).rotateZ(-0.28).translate(Q(384, 0).x, Q(0, 378).y, 0),
    softBox(0.034, 0.028, 0.046, 0.008, 2).translate(topX1 - 0.004, ty(topX1) - 0.002, 0),
  );
  const px = Q(178, 0).x + 0.007;
  const py = Q(0, 385).y;
  const lean = 0.27;
  const sign = (w: number, h: number, t: number) =>
    plate(
      roundedPoly(
        [
          [-w / 2, -h / 2],
          [w / 2, -h / 2],
          [w / 2, h / 2],
          [-w / 2, h / 2],
        ],
        0.01,
      ),
      t,
      0.001,
      5,
      1,
    )
      .rotateY(Math.PI / 2)
      .rotateZ(-lean);
  const signTeal = sign(0.148, 0.074, 0.005).translate(px, py, 0);
  alloy.push(sign(0.156, 0.082, 0.004).translate(px - 0.0024, py, 0));
  const signMark = ueh(0.036)
    .rotateY(Math.PI / 2)
    .rotateZ(-lean)
    .translate(px + 0.0037, py, 0);

  // --- Sàn: hộp pin sơn bo đáy, nắp cao su xám phồng nhẹ có rãnh, khung gầm đen, tay kéo.
  const dx0 = Q(449, 0).x;
  const dx1 = Q(833, 0).x;
  const dc = (dx0 + dx1) / 2;
  const dz = 0.147;
  const deckShape = (y0: number, y1: number, r0: number, r1: number, o = 0) =>
    roundedPoly(
      [
        [dx1 - o, y0, r0],
        [dx0 + o, y0, r0],
        [dx0 + o, y1, r1],
        [dx1 - o, y1, r1],
      ],
      r0,
    );
  const yb = Q(0, 682).y;
  const yp = Q(0, 597).y;
  paint.push(plate(deckShape(yb, yp, 0.045, 0.012), dz * 2, 0.026, 10, 4));
  const rubber = [
    plate(deckShape(yp + 0.0015, yp + 0.0235, 0.004, 0.006, 0.001), dz * 2 + 0.002, 0.005, 5, 2),
    plate(deckShape(yp + 0.0255, yp + 0.068, 0.006, 0.03, -0.001), dz * 2 + 0.008, 0.02, 8, 4),
  ];
  const padTop = yp + 0.068;
  if (fine())
    for (let i = 0; i < 9; i++)
      rubber.push(
        softBox(0.3, 0.005, 0.011, 0.0024, 1).translate(
          dc + 0.012,
          padTop + 0.0006,
          (i - 4) * 0.024,
        ),
      );
  black.push(
    softBox(0.46, 0.03, 0.2, 0.008, 1).translate(dc, yb - 0.011, 0),
    softBox(0.07, 0.05, 0.17, 0.008, 1).translate(Q(800, 0).x, yb - 0.006, 0),
  );
  for (const s of [1, -1]) {
    const hx = Q(576, 0).x;
    const hy = Q(0, 622).y;
    black.push(softBox(0.168, 0.031, 0.006, 0.0029, 1).translate(hx, hy, (dz + 0.0006) * s));
    chrome.push(
      sweep(
        [
          v(hx + 0.072, hy, (dz + 0.001) * s),
          v(hx + 0.064, hy, (dz + 0.013) * s),
          v(hx, hy, (dz + 0.0165) * s),
          v(hx - 0.064, hy, (dz + 0.013) * s),
          v(hx - 0.072, hy, (dz + 0.001) * s),
        ],
        0.0068,
        16,
        10,
      ),
    );
  }

  // --- Cột yên liền khung sau: đùn một khối có góc lượn lớn, rồi vỏ rộng dưới baga.
  const col = new Shape();
  const P = (a: number, b: number) => {
    const p = Q(a, b);
    return [p.x, p.y] as const;
  };
  col.moveTo(...P(762, 585));
  col.lineTo(...P(764, 392));
  col.lineTo(...P(822, 392));
  col.quadraticCurveTo(...P(823, 419), ...P(846, 420));
  col.lineTo(...P(930, 420));
  col.lineTo(...P(930, 468));
  col.bezierCurveTo(...P(872, 470), ...P(836, 500), ...P(826, 585));
  col.closePath();
  paint.push(plate(col, 0.124, 0.03, 12, 5));
  paint.push(
    body(
      [Q(840, 445), Q(900, 444), Q(1000, 446), Q(1096, 451)],
      curve([
        [0, 0.036, 0.054],
        [0.18, 0.039, 0.082],
        [0.6, 0.04, 0.092],
        [1, 0.036, 0.08],
      ]),
      { segs: 18, radial: 32, pow: 4, cap0: 0.03, cap1: 0.022 },
    ),
  );
  gloss.push(
    body([Q(793, 405), Q(793, 398), Q(793, 387)], () => [0.0475, 0.0635], {
      segs: 3,
      radial: 30,
      pow: 4,
      cap1: 0.003,
    }),
  );
  alloy.push(drum(Q(794, 378), Y, 0.0175, 0.05, 20));
  // Đế yên loe.
  black.push(
    body(
      [Q(800, 374), Q(800, 352), Q(800, 335), Q(800, 322)],
      curve([
        [0, 0.046, 0.05],
        [0.35, 0.058, 0.062],
        [0.7, 0.128, 0.098],
        [1, 0.146, 0.106],
      ]),
      { segs: 12, radial: 28, pow: 2.8 },
    ),
  );
  const { cover, seam } = seat();
  // Dải tay cầm lõm ở hông khung sau.
  if (fine())
    for (const s of [1, -1])
      black.push(
        softBox(0.12, 0.014, 0.004, 0.0019, 1).translate(Q(985, 0).x, Q(0, 437).y, 0.0912 * s),
      );

  // --- Baga thép: khung ống bo góc, nan dọc, bốn chân.
  const rackY = Q(0, 400).y;
  const rx0 = Q(1098, 0).x;
  const rx1 = Q(848, 0).x;
  const rack: BufferGeometry[] = [];
  const corner = (x: number, z: number, a: number) =>
    [0, 1, 2, 3].map((i) => {
      const th = ((a + i / 3) * Math.PI) / 2;
      return v(x + Math.cos(th) * 0.04, rackY, z + Math.sin(th) * 0.04);
    });
  rack.push(
    polyTube(
      [
        ...corner(rx1 - 0.04, 0.062, 0),
        ...corner(rx0 + 0.04, 0.062, 1),
        ...corner(rx0 + 0.04, -0.062, 2),
        ...corner(rx1 - 0.04, -0.062, 3),
      ],
      0.0078,
      10,
      true,
    ),
  );
  for (const z of [-0.05, 0, 0.05])
    rack.push(bar(v(rx1 - 0.004, rackY, z), v(rx0 + 0.004, rackY, z), 0.0048, 0.0048, 8, "open"));
  for (const x of [rx1 - 0.1, rx0 + 0.09])
    rack.push(bar(v(x, rackY - 0.004, -0.1), v(x, rackY - 0.004, 0.1), 0.0052, 0.0052, 8, "open"));
  for (const [x, foot] of [
    [rx1 - 0.05, 880],
    [rx0 + 0.05, 1064],
  ])
    for (const s of [1, -1])
      rack.push(bar(v(x, rackY, 0.098 * s), Q(foot, 430, 0.076 * s), 0.0062, 0.0062, 8, "open"));

  // --- Chắn bùn sau: thành bên buông sâu dần về đuôi che nửa bánh, mép đuôi hất.
  const flatY = 0.047;
  paint.push(
    fender(
      REAR,
      22,
      169,
      (a) => {
        const k = Math.max(0, (a - 138) / 31);
        const x = Math.min(1, Math.max(0, (a - 88) / 42));
        const e = x * x * (3 - 2 * x);
        const deep = Math.min(0.2, Math.max(0.098, flatY / Math.sin(a * DEG)));
        return [0.257 + 0.026 * k * k, 0.092 + 0.008 * k, 0.186 * (1 - e) + deep * e];
      },
      { segs: 44, across: 18, pow: 3.1, thick: 0.0035 },
    ),
  );
  // Ba gân dập nổi ở hông đuôi.
  if (fine())
    for (let i = 0; i < 3; i++)
      paint.push(
        both(
          softBox(0.052 - i * 0.004, 0.0075, 0.006, 0.0028, 1).translate(
            REAR.x - 0.128 - i * 0.01,
            REAR.y + 0.1 - i * 0.019,
            0.0925,
          ),
        ),
      );
  // Giá biển số đen và phản quang đỏ trên lưng chắn bùn.
  const onTail = (g: BufferGeometry, a: number, lift: number) =>
    g
      .rotateZ(a * DEG)
      .translate(REAR.x + Math.cos(a * DEG) * lift, REAR.y + Math.sin(a * DEG) * lift, 0);
  black.push(
    onTail(softBox(0.022, 0.03, 0.05, 0.005, 1), 142, 0.268),
    onTail(softBox(0.006, 0.075, 0.15, 0.0028, 1), 152, 0.283),
  );
  const redParts = [onTail(softBox(0.012, 0.022, 0.056, 0.005, 1), 141, 0.283)];

  // --- Giảm xóc lò xo crôm: nắp tròn trên, ty, lò xo, chụp dưới.
  for (const s of [1, -1]) {
    const a = Q(922, 462, 0.112 * s);
    const b = Q(983, 604, 0.112 * s);
    const dir = b.clone().sub(a).normalize();
    const side = v(-dir.y, dir.x);
    black.push(bar(a, a.clone().lerp(b, 0.55), 0.0135, 0.0135, 12));
    chrome.push(
      drum(a.clone().add(v(0, 0, 0.004 * s)), Z, 0.0315, 0.034, 26, 0.005),
      bar(a.clone().lerp(b, 0.4), b, 0.0085, 0.0085, 12),
    );
    if (fine())
      for (const t of [0.19, 0.89])
        chrome.push(drum(a.clone().lerp(b, t), dir, 0.0235, 0.008, 18, 0.002));
    gloss.push(drum(a.clone().add(v(0, 0, 0.0195 * s)), Z, 0.0235, 0.005, 24, 0.001));
    const turns = fine() ? 9 : 7;
    const n = turns * (fine() ? 11 : 5);
    chrome.push(
      polyTube(
        Array.from({ length: n + 1 }, (_, i) => {
          const t = i / n;
          const w = t * turns * Math.PI * 2;
          return a
            .clone()
            .lerp(b, 0.2 + 0.68 * t)
            .addScaledVector(side, Math.cos(w) * 0.0215)
            .add(v(0, 0, Math.sin(w) * 0.0215));
        }),
        0.0042,
        fine() ? 7 : 5,
        false,
        "open",
      ),
    );
    black.push(softBox(0.042, 0.036, 0.022, 0.008, 1).translate(b.x, b.y - 0.006, 0.106 * s));
  }

  // --- Càng sau hộp đen, má bắt trục, tăng xích, xích lộ, giò đạp, bàn đạp có gân.
  for (const s of [1, -1]) {
    black.push(
      body(
        [Q(828, 634, 0.098 * s), Q(900, 640, 0.098 * s), Q(1012, 662, 0.098 * s)],
        () => [0.0165, 0.0105],
        {
          segs: 8,
          radial: 14,
          pow: 4,
          cap1: 0.01,
        },
      ),
      plate(
        roundedPoly(
          [
            [...P(948, 634)],
            [...P(1024, 620)],
            [...P(1026, 690)],
            [...P(985, 700)],
            [...P(948, 672)],
          ],
          0.012,
        ),
        0.012,
        0.002,
        5,
        1,
      ).translate(0, 0, 0.102 * s),
    );
    alloy.push(
      softBox(0.062, 0.022, 0.008, 0.003, 1).translate(REAR.x - 0.004, REAR.y, 0.1105 * s),
      drum(v(REAR.x, REAR.y, 0.115 * s), Z, 0.0125, 0.01, 6, 0.0015),
    );
    if (fine())
      for (const [x, y] of [
        [968, 632],
        [1010, 628],
        [1008, 684],
      ])
        alloy.push(drum(Q(x, y, 0.1095 * s), Z, 0.005, 0.005, 8, 0.001));
  }
  black.push(softBox(0.03, 0.05, 0.2, 0.008, 1).translate(Q(846, 0).x, Q(0, 636).y, 0));
  const pivot = Q(768, 628);
  // Xích: mắt xen kẽ to nhỏ chạy vòng đĩa trước và líp sau.
  const link: BufferGeometry[] = [];
  {
    const r1 = 0.034;
    const r2 = 0.027;
    const pts: Vector3[] = [];
    const zc = 0.0775;
    const a0 = Math.PI / 2 + 0.02;
    for (let i = 0; i <= 8; i++)
      pts.push(
        v(
          pivot.x + Math.cos(a0 - (i / 8) * Math.PI) * r1,
          pivot.y + Math.sin(a0 - (i / 8) * Math.PI) * r1,
          zc,
        ),
      );
    for (let i = 0; i <= 8; i++)
      pts.push(
        v(
          REAR.x + Math.cos(-a0 - (i / 8) * Math.PI) * r2,
          REAR.y + Math.sin(-a0 - (i / 8) * Math.PI) * r2,
          zc,
        ),
      );
    if (fine()) {
      const loop = [...pts, pts[0]];
      let carry = 0;
      let k = 0;
      for (let i = 0; i + 1 < loop.length; i++) {
        const d = loop[i + 1].clone().sub(loop[i]);
        const l = d.length();
        while (carry < l) {
          const p = loop[i].clone().addScaledVector(d, carry / l);
          link.push(
            new BoxGeometry(0.0118, 0.0075, k % 2 ? 0.0085 : 0.0055)
              .rotateZ(Math.atan2(d.y, d.x))
              .translate(p.x, p.y, p.z),
          );
          k++;
          carry += 0.0125;
        }
        carry -= l;
      }
    } else link.push(polyTube(pts, 0.004, 4, true));
  }
  alloy.push(
    drum(v(REAR.x, REAR.y, 0.0775), Z, 0.0265, 0.005, 26),
    drum(v(pivot.x, pivot.y), Z, 0.0095, 0.336, 14),
  );
  for (const s of [1, -1]) {
    const c0 = v(pivot.x, pivot.y, 0.166 * s);
    const c1 = v(pivot.x + 0.058 * s, pivot.y - 0.066 * s, 0.176 * s);
    black.push(
      drum(c0, Z, 0.0175, 0.022, 18, 0.004),
      polyTube([c0, c0.clone().lerp(c1, 0.5), c1], (t) => 0.0115 - 0.002 * t, 12),
      drum(c1, Z, 0.0125, 0.018, 14, 0.003),
      softBox(0.098, 0.02, 0.074, 0.006, 1).translate(c1.x, c1.y, 0.228 * s),
    );
    if (fine()) black.push(drum(v(pivot.x, pivot.y, 0.154 * s), Z, 0.0215, 0.012, 22, 0.002));
    if (fine())
      for (const f of [1, -1])
        for (let i = 0; i < 4; i++)
          black.push(
            new BoxGeometry(0.086, 0.004, 0.006).translate(
              c1.x,
              c1.y + 0.011 * f,
              (0.204 + i * 0.016) * s,
            ),
          );
    for (const f of [1, -1])
      refl.push(
        softBox(0.004, 0.011, 0.046, 0.0018, 1).translate(c1.x + 0.0485 * f, c1.y, 0.228 * s),
      );
  }
  // Chân chống gập dọc gầm bên trái.
  alloy.push(bar(Q(792, 700, -0.135), Q(886, 708, -0.15), 0.0115, 0.0095, 14));
  black.push(
    softBox(0.05, 0.034, 0.05, 0.008, 1).translate(Q(786, 0).x, Q(0, 694).y, -0.118),
    bar(Q(880, 708, -0.149), Q(916, 709, -0.153), 0.0135, 0.0125, 12, true),
  );

  // --- Đèn hậu chụp đỏ viền crôm, hai xi nhan.
  const tail = Q(1104, 456);
  const tailShape = (o: number) =>
    roundedPoly(
      [
        [-0.052 + o, 0.036 - o],
        [0.052 - o, 0.036 - o],
        [0.03 - o * 0.6, -0.042 + o],
        [-0.03 + o * 0.6, -0.042 + o],
      ],
      0.02,
    );
  const face = (g: BufferGeometry, d: number) =>
    g
      .rotateY(-Math.PI / 2)
      .rotateZ(-0.1)
      .translate(tail.x - d, tail.y, 0);
  chrome.push(face(plate(tailShape(0), 0.02, 0.005, 8, 2), 0));
  redParts.push(face(plate(tailShape(0.007), 0.018, 0.007, 8, 3), 0.01));
  const blinkers: BufferGeometry[] = [];
  for (const s of [1, -1]) {
    black.push(
      bar(
        v(tail.x + 0.008, tail.y - 0.014, 0.04 * s),
        v(tail.x + 0.004, tail.y - 0.014, 0.082 * s),
        0.0065,
        0.0065,
        8,
      ),
    );
    const c = v(tail.x + 0.002, tail.y - 0.014, 0.095 * s);
    chrome.push(
      turn(
        [
          [0, 0.02],
          [0.01, 0.018],
          [0.0165, 0.008],
          [0.017, 0],
        ],
        c,
        X,
        18,
      ),
    );
    blinkers.push(
      turn(
        [
          [0.0163, 0],
          [0.0135, 0.007],
          [0.006, 0.0105],
          [0, 0.011],
        ],
        c,
        X.clone().negate(),
        18,
      ),
    );
  }

  // --- Mặt sau yếm: ổ khóa, nhãn QR quay về người lái; dải đèn trạng thái dưới đèn pha.
  const stemBack = (py0: number) => {
    // Mặt sau của thân cổ ở độ cao điểm ảnh `py0` (đo trên khối thân ở trên).
    const pts = [Q(458, 455), Q(460, 390), Q(476, 310), Q(494, 232)];
    let i = 0;
    while (i < 2 && Q(0, py0).y > pts[i + 1].y) i++;
    const [a, b] = [pts[i], pts[i + 1]];
    const t = (Q(0, py0).y - a.y) / (b.y - a.y);
    const d = b.clone().sub(a).normalize();
    return { p: a.clone().lerp(b, t), n: v(-d.y, d.x), ang: Math.atan2(d.y, d.x) };
  };
  const lock = stemBack(262);
  const lp = lock.p.clone().addScaledVector(lock.n, 0.036);
  gloss.push(drum(lp, lock.n, 0.0155, 0.012, 24, 0.002));
  chrome.push(
    turn(
      [
        [0.0158, 0.004],
        [0.0165, 0.0078],
        [0.0125, 0.0085],
        [0.012, 0.0062],
      ],
      lp,
      lock.n,
      24,
    ),
  );
  const strip = softBox(0.007, 0.0115, 0.1, 0.0034, 2)
    .rotateZ(-0.32)
    .translate(Q(420, 0).x + 0.0125, Q(0, 300).y, 0);

  const sideZ = dz + 0.0014;
  const word = bothSides(() => ueh(0.05), Q(686, 0).x, Q(0, 640).y, sideZ);

  const parts: Part[] = [
    { name: "body_paint", geometry: merge(paint), material: pearlInk },
    { name: "deck_mat", geometry: merge(rubber), material: deckRubber },
    { name: "seat", geometry: cover, material: seatLeather },
    { name: "black_parts", geometry: merge([...black, ...rack, ...link]), material: blackMatte },
    { name: "gloss_parts", geometry: merge(gloss), material: blackGloss },
    { name: "chrome_parts", geometry: merge(chrome), material: M.chrome },
    {
      name: "alloy_parts",
      geometry: merge([...alloy, wire, projector, ...blinkers]),
      material: silver,
    },
    { name: "dash_face", geometry: dashMarks, material: glow },
    { name: "head_lens", geometry: led, material: ledRing },
    { name: "tail_lamp", geometry: merge(redParts), material: redLens },
    { name: "reflectors", geometry: merge(refl), material: amber },
    { name: "basket_sign", geometry: signTeal, material: M.teal },
    { name: "ueh_decal", geometry: merge([word, signMark]), material: white },
  ];
  if (fine()) parts.push({ name: "seat_seam", geometry: seam, material: thread });
  const children: SceneNode[] = [
    wheel("wheel_front", FRONT, false),
    wheel("wheel_rear", REAR, true),
  ];
  if (labels) {
    const w = 0.092;
    const g = decal(w, w / 2.6).translate(Q(500, 0).x, Q(0, 655).y, sideZ);
    parts.push({
      name: "code_decal",
      geometry: merge([
        g,
        place(decal(w, w / 2.6).rotateY(Math.PI), at(Q(500, 0).x, Q(0, 655).y, -sideZ)),
      ]),
      material: labels.code,
    });
    const qw = 0.056;
    const q = stemBack(340);
    const qp = q.p.clone().addScaledVector(q.n, 0.0405);
    children.push({
      name: "qr_label",
      parts: [
        {
          name: "qr_label_mesh",
          geometry: place(
            decal(qw, qw / 0.7273)
              .rotateY(-Math.PI / 2)
              .rotateZ(q.ang - Math.PI / 2),
            at(qp.x, qp.y, 0),
          ),
          material: labels.qr,
        },
      ],
    });
  }
  children.push(
    {
      name: "light_strip",
      parts: [{ name: "light_strip_mesh", geometry: strip, material: M.lightStrip }],
    },
    {
      // Khóa bánh điện tử gắn má càng sau, chốt đâm vào mặt motor.
      name: "wheel_lock",
      matrix: at(REAR.x + 0.085, REAR.y + 0.035, 0.121),
      parts: [
        {
          name: "lock_body",
          geometry: merge([
            softBox(0.052, 0.07, 0.03, 0.01, 2),
            softBox(0.034, 0.03, 0.034, 0.006, 1).translate(0, 0.012, 0),
            drum(v(0, -0.036, 0), Y, 0.0105, 0.008, 16),
          ]),
          material: blackMatte,
        },
        {
          name: "lock_shackle",
          geometry: new TorusGeometry(0.04, 0.0055, steps(8, 5), steps(24, 10), Math.PI * 0.8)
            .rotateZ(Math.PI * 1.1)
            .translate(-0.004, -0.028, -0.004),
          material: { ...M.chrome, name: "chrome-shackle" },
        },
      ],
      children: [
        {
          name: "wheel_lock_pin",
          parts: [
            {
              name: "lock_pin_mesh",
              geometry: bar(v(0, -0.05), v(0, 0.0), 0.0055, 0.0055, 14, true),
              material: M.chrome,
            },
          ],
        },
      ],
    },
  );
  const dress = (n: SceneNode): SceneNode => ({
    ...n,
    parts: n.parts?.map((p) => ({ ...p, material: mat(p.material) })),
    children: n.children?.map(dress),
  });
  return [
    dress({
      name: "ebike",
      extras: { code, kind: "e_bike", source: "xdd-chi-tiet.md" },
      parts,
      children,
    }),
  ];
}

export async function ebikeModel(code = heroCode("e_bike")): Promise<ModelSpec> {
  const labels = { qr: await qrMaterial(code), code: codeDecal(code) };
  const roots = withDetail(1, true, () => buildEbike(code, labels, (m) => m));
  return { name: "ebike", roots, maxTriangles: 75_000, extras: { code, wheelRadius: R } };
}

/**
 * Bản vừa (đàn xe, máy cách 2–8 m; xe chạy ở chương dẫn đường): cùng mã dựng với ít đoạn hơn, pháp tuyến vẫn mượt;
 * không texture, không nhãn mã riêng.
 */
export function ebikeMidModel(code = heroCode("e_bike")): ModelSpec {
  const roots = withDetail(0.222, false, () => buildEbike(code, null, flat));
  return { name: "ebike-mid", roots, maxTriangles: 10_000, extras: { mid: true } };
}

/**
 * Bản rút gọn (đàn xe ở xa): cùng dáng gầm thấp của bản đầy đủ (cổ lái, mỏ chắn bùn, sàn, cột yên, khung sau,
 * chắn bùn sau, yên, giỏ, ghi đông), bánh nhỏ lốp dày, mặt motor bạc ở bánh sau.
 */
export function ebikeLod(): ModelSpec {
  const wheel = (c: Vector3) => new TorusGeometry(R - 0.036, 0.036, 6, 18).translate(c.x, c.y, 0);
  const disc = (c: Vector3, r: number) => cylinderZ(r, 0.06, 10).translate(c.x, c.y, 0);
  const deckX0 = Q(458, 0).x;
  const deckX1 = Q(834, 0).x;
  const deckY0 = Q(0, 690).y;
  const deckY1 = Q(0, 572).y;
  const body = merge([
    loft([Q(478, 580), Q(459, 430), Q(490, 235), Q(491, 160)], () => [0.05, 0.056], 6, 6, 2.4),
    loft([Q(397, 455), Q(432, 335), Q(463, 240)], () => [0.045, 0.1], 3, 6, 3),
    loft([Q(357, 560), Q(396, 446)], () => [0.062, 0.074], 2, 6, 2.4),
    loft(
      arc(FRONT, () => 0.247, 58, 194, 7),
      () => [0.024, 0.088],
      7,
      6,
      2.4,
    ),
    new BoxGeometry(deckX0 - deckX1, deckY1 - deckY0, 0.3).translate(
      (deckX0 + deckX1) / 2,
      (deckY0 + deckY1) / 2,
      0,
    ),
    loft([Q(802, 590), Q(796, 395)], () => [0.05, 0.06], 2, 6, 2.4),
    // Cổ yên nối cột yên lên đáy yên (soát 14.10: yên bản rút gọn lơ lửng 11,5 cm).
    new BoxGeometry(0.06, 0.125, 0.06).translate(Q(796, 0).x, 0.686, 0),
    loft([Q(800, 448), Q(980, 437), Q(1098, 446)], () => [0.054, 0.088], 4, 6, 2.4),
    loft(
      arc(REAR, (t) => 0.258 + 0.022 * t * t, 26, 170, 7),
      () => [0.017, 0.095],
      8,
      4,
      2.4,
    ),
    new SphereGeometry(1, 8, 6)
      .scale(0.09, 0.084, 0.086)
      .translate(Q(418, 0).x - 0.016, Q(0, 232).y, 0),
  ]);
  const seatX0 = Q(702, 0).x;
  const seatX1 = Q(912, 0).x;
  return {
    name: "ebike-lod",
    maxTriangles: 1500,
    roots: [
      {
        name: "ebike-lod_root",
        extras: { lod: true },
        parts: [
          { name: "body", geometry: body, material: lodFlat(pearlInk) },
          {
            name: "wheels",
            geometry: merge([wheel(FRONT), wheel(REAR)]),
            material: lodFlat({ ...M.rubber, doubleSided: true }),
          },
          {
            name: "silver",
            geometry: merge([
              disc(FRONT, 0.1),
              disc(REAR, 0.12),
              openBasket(Q(392, 0).x, Q(165, 0).x, Q(0, 430).y, Q(0, 318).y, 0.34),
              new BoxGeometry(0.04, 0.025, 0.72).translate(Q(530, 0).x, Q(0, 72).y, 0),
              // Cổ ghi đông nối đỉnh cổ lái lên thanh ghi đông (không thì thanh lơ lửng).
              new BoxGeometry(0.03, Q(0, 72).y - Q(0, 160).y + 0.02, 0.03).translate(
                Q(506, 0).x,
                (Q(0, 72).y + Q(0, 160).y) / 2,
                0,
              ),
            ]),
            material: lodFlat(silver),
          },
          {
            name: "seat",
            geometry: new BoxGeometry(seatX0 - seatX1, 0.085, 0.27).translate(
              (seatX0 + seatX1) / 2,
              Q(0, 296).y,
              0,
            ),
            material: lodFlat(seatLeather),
          },
        ],
      },
    ],
  };
}
