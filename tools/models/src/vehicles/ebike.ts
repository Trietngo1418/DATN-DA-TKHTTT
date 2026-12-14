// Xe đạp điện kiểu Việt Nam (story 14.10): gầm thấp như xe tay ga, có bàn đạp. Chuyển từ bản thử cổng b
// (`ktx/xdd.ts`, 13/12/2026, đã duyệt) vào đường build chính, hình giữ nguyên; nhãn QR và mã bên hông theo mã
// xe chính trong dữ liệu nạp (`codes.ts`, N-12), nhãn dùng chung `qrMaterial` với scooter N-05.
//
// Dựng theo bản liệt kê `.working/redo5/xdd-chi-tiet.md` (xe mẫu Yadea i8 H, đã duyệt ở cổng a), theo kiểu xe,
// không chép mẫu xe: không logo, tên hay đường nét riêng của hãng. Thân màu mực ánh ngọc trai, baga sắt,
// motor moay-ơ mặt bạc; phụ kiện chia sẻ (nhãn QR, khóa bánh, dải đèn trạng thái) gắn như N-05, tên nút
// giữ như AD-28.
//
// Bản 2 (13/12, sau khi người làm đồ án thấy bản 1 "nhìn rất kỳ lạ"): thân nhựa không còn là biên dạng đùn
// phẳng mà là các khối vuốt theo đường cong (`loft`, tiết diện siêu elip như nhựa đúc): cổ lái mảnh loe ở
// chân, mỏ chắn bùn trước, cột yên, khung sau mảnh, chắn bùn sau ôm nửa trên bánh, đèn pha tròn nhô trước cổ.
//
// Kích thước đo trên ảnh ngang `xdd-yadea-i8h-side-01.jpg` (khổ 1280, xe quay đầu sang trái, bánh đường kính
// 0,38 m làm thước: 1,59 mm mỗi điểm ảnh): dài 1,6 m, trục cách nhau 1,14 m, ghi đông cao 1,14 m, yên cao
// 0,83 m, sàn cao 0,37 m. Hệ trục: mét, Y lên, đầu xe hướng +X, Z sang trái người lái, gốc ở mặt đất giữa hai
// trục bánh.
import {
  BoxGeometry,
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  LatheGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { arc, loft, ramp } from "../ktx/loft.ts";
import { blockText } from "../ktx/tex.ts";
import { lodFlat, M, qrMaterial } from "../lib/materials.ts";
import {
  cylinderZ,
  decal,
  hoop,
  merge,
  place,
  rod,
  roundedBox,
  tire,
  tube,
} from "../lib/shapes.ts";
import { openBasket } from "./bikes.ts";
import { heroCode } from "./codes.ts";

const S = 0.00159;
const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);
/** Điểm ảnh của ảnh ngang (khổ 1280) → mét theo hệ trục xe. */
const Q = (px: number, py: number, z = 0) => v((635 - px) * S, (790 - py) * S, z);

const R = 0.19; // bán kính bánh kể cả lốp
const FRONT = Q(275, 670);
const REAR = Q(995, 670);

const pearlInk: PbrMaterial = {
  name: "ebike-paint-ink-pearl",
  color: "#1f2c3d",
  roughness: 0.3,
  metalness: 0.3,
  clearcoat: 1,
  clearcoatRoughness: 0.06,
};
const blackMatte: PbrMaterial = {
  name: "ebike-black-matte",
  color: "#1b1c1e",
  roughness: 0.78,
  metalness: 0,
};
const deckRubber: PbrMaterial = {
  name: "ebike-deck-rubber",
  color: "#8a8c8f",
  roughness: 0.92,
  metalness: 0,
};
const seatLeather: PbrMaterial = {
  name: "ebike-seat",
  color: "#8b8078",
  roughness: 0.62,
  metalness: 0,
  clearcoat: 0.25,
};
const silver: PbrMaterial = { name: "ebike-alloy", color: "#c9ccd0", roughness: 0.3, metalness: 1 };
const amber: PbrMaterial = {
  name: "ebike-amber",
  color: "#e08a1e",
  roughness: 0.3,
  metalness: 0,
  emissive: "#a0560c",
  emissiveStrength: 0.4,
};
/** Mã xe chữ trắng hai bên hông sàn. */
const codeDecal = (code: string): PbrMaterial => ({
  name: `ebike-decal-code-${code}`,
  color: "#ffffff",
  roughness: 0.4,
  metalness: 0,
  map: blockText(`ebike-tex-code-${code}`, code, "#ffffff", 128),
  transparent: true,
});

/** Bánh xe: lốp, vành hợp kim nhiều nan đúc, đùm (motor ở bánh sau). */
function wheel(name: string, c: Vector3, motor: boolean): SceneNode {
  const spokes: ReturnType<typeof roundedBox>[] = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r0 = motor ? 0.1 : 0.04;
    const r1 = R - 0.06;
    const mid = (r0 + r1) / 2;
    spokes.push(
      roundedBox(r1 - r0, 0.014, 0.02, 0.005, 0.002)
        .rotateZ(a)
        .translate(Math.cos(a) * mid, Math.sin(a) * mid, 0),
    );
  }
  const parts: Part[] = [
    { name: `${name}_tire`, geometry: tire(R, 0.075, 96), material: M.tire },
    {
      name: `${name}_rim`,
      geometry: merge([hoop(R - 0.048, 0.05, 0.022, 72), ...spokes]),
      material: silver,
    },
  ];
  if (motor) {
    // Motor moay-ơ mặt bạc: mặt tròn, vành vít quanh mép, cụm phanh đùm.
    const face = new LatheGeometry(
      [
        new Vector2(0.001, 0.06),
        new Vector2(0.09, 0.058),
        new Vector2(0.112, 0.05),
        new Vector2(0.118, 0.0),
        new Vector2(0.112, -0.05),
        new Vector2(0.09, -0.058),
        new Vector2(0.001, -0.06),
      ],
      40,
    ).rotateX(Math.PI / 2);
    const bolts = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return cylinderZ(0.007, 0.13, 8).translate(Math.cos(a) * 0.098, Math.sin(a) * 0.098, 0);
    });
    parts.push({ name: `${name}_motor`, geometry: face, material: silver });
    parts.push({ name: `${name}_bolts`, geometry: merge(bolts), material: M.chrome });
    parts.push({
      name: `${name}_brake`,
      geometry: roundedBox(0.09, 0.016, 0.01, 0.004, 0.002)
        .rotateZ(0.5)
        .translate(0.04, 0.03, 0.068),
      material: blackMatte,
    });
  } else {
    parts.push({ name: `${name}_hub`, geometry: cylinderZ(0.05, 0.11, 24), material: silver });
    parts.push({ name: `${name}_drum`, geometry: cylinderZ(0.032, 0.13, 20), material: M.chrome });
  }
  return { name, matrix: at(c.x, c.y, c.z), parts };
}

/** Giỏ trước bằng thép mạ bạc, ô vuông, giá đỡ bắt vào cổ lái. */
function basket(): BufferGeometry {
  const x0 = Q(392, 0).x;
  const x1 = Q(165, 0).x;
  const y0 = Q(0, 430).y;
  const y1 = Q(0, 318).y;
  const w = 0.34;
  const r = 0.0045;
  const rods: BufferGeometry[] = [];
  for (const y of [y0, y1]) {
    rods.push(
      rod(v(x0, y, -w / 2), v(x1, y, -w / 2), r, 6),
      rod(v(x0, y, w / 2), v(x1, y, w / 2), r, 6),
    );
    rods.push(
      rod(v(x0, y, -w / 2), v(x0, y, w / 2), r, 6),
      rod(v(x1, y, -w / 2), v(x1, y, w / 2), r, 6),
    );
  }
  for (let i = 0; i <= 5; i++) {
    const x = x0 + ((x1 - x0) * i) / 5;
    rods.push(
      rod(v(x, y0, -w / 2), v(x, y1, -w / 2), r * 0.8, 6, false),
      rod(v(x, y0, w / 2), v(x, y1, w / 2), r * 0.8, 6, false),
    );
    rods.push(rod(v(x, y0, -w / 2), v(x, y0, w / 2), r * 0.8, 6, false));
  }
  for (let i = 1; i < 6; i++) {
    const z = -w / 2 + (w * i) / 6;
    rods.push(
      rod(v(x1, y0, z), v(x1, y1, z), r * 0.8, 6, false),
      rod(v(x0, y0, z), v(x1, y0, z), r * 0.8, 6, false),
    );
  }
  rods.push(
    rod(v(x0, y1 - 0.03, 0.06), Q(452, 372, 0.04), 0.009, 8),
    rod(v(x0, y1 - 0.03, -0.06), Q(452, 372, -0.04), 0.009, 8),
  );
  rods.push(
    rod(v(x0, y0 + 0.01, 0.06), Q(440, 450, 0.04), 0.008, 8),
    rod(v(x0, y0 + 0.01, -0.06), Q(440, 450, -0.04), 0.008, 8),
  );
  return merge(rods);
}

/** Baga sắt sau (thay đệm ngồi phụ, theo AC story 14.10), nằm trên khung sau. */
function rack(): BufferGeometry {
  const y = Q(0, 400).y;
  const xa = Q(852, 0).x;
  const xb = Q(1092, 0).x;
  const w = 0.2;
  const r = 0.008;
  const rods = [
    rod(v(xa, y, -w / 2), v(xb, y, -w / 2), r, 8),
    rod(v(xa, y, w / 2), v(xb, y, w / 2), r, 8),
    rod(v(xb, y, -w / 2), v(xb, y, w / 2), r, 8),
    rod(v(xa, y, -w / 2), v(xa, y, w / 2), r, 8),
  ];
  for (let i = 1; i < 5; i++) {
    const x = xa + ((xb - xa) * i) / 5;
    rods.push(rod(v(x, y, -w / 2), v(x, y, w / 2), r * 0.7, 6, false));
  }
  for (const s of [1, -1]) {
    rods.push(rod(v(xa + 0.02, y, (w / 2) * s), Q(870, 425, 0.08 * s), r, 8));
    rods.push(rod(v(xb, y, (w / 2) * s), Q(1080, 430, 0.07 * s), r, 8));
  }
  return merge(rods);
}

export async function ebikeModel(code = heroCode("e_bike")): Promise<ModelSpec> {
  const qr = await qrMaterial(code);

  // Cổ lái: ống ốp nhựa nghiêng về sau, loe ở chân nơi nối sàn và mỏ chắn bùn.
  const stemPts = [Q(440, 600), Q(452, 520), Q(466, 430), Q(480, 330), Q(494, 235), Q(507, 160)];
  const stemHalf = ramp([
    [0, 0.1, 0.09],
    [0.28, 0.066, 0.068],
    [0.7, 0.058, 0.062],
    [1, 0.054, 0.058],
  ]);
  const stem = loft(stemPts, stemHalf, 40, 28, 3.2);
  // Mỏ chắn bùn trước: từ chân cổ lái vươn ra trước, ôm trên bánh, mép trước mỏng dần.
  const beak = loft(
    [Q(462, 548), Q(420, 508), Q(352, 484), Q(285, 488), Q(228, 506), Q(196, 532), Q(188, 552)],
    ramp([
      [0, 0.065, 0.088],
      [0.35, 0.052, 0.088],
      [0.75, 0.036, 0.08],
      [1, 0.014, 0.062],
    ]),
    40,
    28,
    3,
  );
  // Ốp chân phía sau bánh trước: nối mỏ chắn bùn xuống mặt trước hộp sàn.
  const shield = loft(
    [Q(418, 505), Q(420, 580), Q(436, 660), Q(452, 690)],
    ramp([
      [0, 0.045, 0.08],
      [1, 0.045, 0.11],
    ]),
    16,
    24,
    3,
  );
  // Sàn để chân (hộp pin) và tấm cao su có gân.
  const deckX0 = Q(458, 0).x;
  const deckX1 = Q(834, 0).x;
  const deckY0 = Q(0, 690).y;
  const deckY1 = Q(0, 572).y;
  const deck = roundedBox(deckX0 - deckX1, deckY1 - deckY0, 0.3, 0.045, 0.014).translate(
    (deckX0 + deckX1) / 2,
    (deckY0 + deckY1) / 2,
    0,
  );
  const padY = deckY1 + 0.014;
  const pad = roundedBox(deckX0 - deckX1 - 0.03, 0.03, 0.28, 0.012, 0.005).translate(
    (deckX0 + deckX1) / 2,
    padY,
    0,
  );
  const ribs = Array.from({ length: 11 }, (_, i) =>
    roundedBox(0.012, 0.006, 0.25, 0.002, 0.001).translate(
      deckX0 - 0.05 - ((deckX0 - deckX1 - 0.1) * i) / 10,
      padY + 0.016,
      0,
    ),
  );
  const skid = roundedBox(deckX0 - deckX1 - 0.06, 0.022, 0.24, 0.008, 0.003).translate(
    (deckX0 + deckX1) / 2,
    deckY0 - 0.008,
    0,
  );
  const handle = (s: 1 | -1) =>
    roundedBox(0.16, 0.016, 0.012, 0.006, 0.002).translate(Q(575, 0).x, Q(0, 622).y, 0.152 * s);

  // Cột yên ốp nhựa, vòng crôm ở đỉnh.
  const column = loft(
    [Q(802, 590), Q(800, 500), Q(796, 395)],
    ramp([
      [0, 0.058, 0.08],
      [0.3, 0.05, 0.062],
      [1, 0.046, 0.058],
    ]),
    20,
    28,
    3.2,
  );
  const ring = new CylinderGeometry(1, 1, 0.022, 28)
    .scale(0.05, 1, 0.06)
    .translate(Q(796, 0).x, Q(0, 392).y, 0);
  const seatStem = new CylinderGeometry(0.028, 0.028, 0.07, 16).translate(
    Q(796, 0).x,
    Q(0, 372).y,
    0,
  );
  // Khung sau mảnh dưới baga, gờ nối xuống cột yên.
  const rearFrame = loft(
    [Q(800, 448), Q(880, 440), Q(980, 437), Q(1068, 440), Q(1098, 446)],
    ramp([
      [0, 0.06, 0.092],
      [0.4, 0.054, 0.09],
      [1, 0.046, 0.078],
    ]),
    32,
    28,
    3.4,
  );
  const fillet = loft(
    [Q(806, 560), Q(830, 512), Q(872, 478), Q(912, 462)],
    ramp([
      [0, 0.03, 0.075],
      [1, 0.024, 0.07],
    ]),
    16,
    24,
    3,
  );
  // Chắn bùn sau to: ôm nửa trên bánh sau từ sát hộp sàn tới đuôi vểnh.
  const rearFender = loft(
    arc(REAR, (t) => 0.258 + 0.022 * t * t, 26, 170, 13),
    ramp([
      [0, 0.016, 0.085],
      [0.3, 0.017, 0.1],
      [0.85, 0.018, 0.098],
      [1, 0.014, 0.08],
    ]),
    48,
    28,
    3,
  );
  // Ba gân ngang dập nổi gần đuôi chắn bùn.
  const fRibs = [148, 154, 160].map((a) => {
    const r = 0.258 + 0.022 * ((a - 26) / 144) ** 2 + 0.017;
    return loft(
      arc(REAR, () => r, a - 1.6, a + 1.6, 3),
      () => [0.004, 0.06],
      4,
      12,
      2,
    );
  });

  // Yên đơn đệm dày, đế đen.
  const seatX0 = Q(702, 0).x;
  const seatX1 = Q(912, 0).x;
  const seat = roundedBox(seatX0 - seatX1, 0.085, 0.27, 0.042, 0.02)
    .rotateZ(-0.035)
    .translate((seatX0 + seatX1) / 2, Q(0, 296).y, 0);
  const seatBase = roundedBox(Q(718, 0).x - Q(895, 0).x, 0.045, 0.21, 0.012, 0.005).translate(
    (Q(718, 0).x + Q(895, 0).x) / 2,
    Q(0, 338).y,
    0,
  );

  // Đèn pha tròn trong vỏ bầu nhô trước cổ lái; đồng hồ trên đỉnh cổ.
  const head = Q(418, 232);
  const pod = new SphereGeometry(1, 32, 20)
    .scale(0.09, 0.084, 0.086)
    .translate(head.x - 0.016, head.y, 0);
  const podNeck = loft([Q(470, 238), Q(440, 234)], () => [0.04, 0.05], 4, 20, 2.4);
  const lampAxis = (g: BufferGeometry) =>
    g
      .rotateY(Math.PI / 2)
      .rotateZ(-0.12)
      .translate(head.x + 0.07, head.y - 0.006, 0);
  const lampRing = lampAxis(new TorusGeometry(0.064, 0.009, 10, 36));
  const lampLens = new CylinderGeometry(0.062, 0.062, 0.016, 36)
    .rotateZ(Math.PI / 2)
    .rotateZ(-0.12)
    .translate(head.x + 0.07, head.y - 0.006, 0);
  const lampDrl = lampAxis(new TorusGeometry(0.044, 0.005, 8, 32)).translate(0.004, 0, 0);
  const top = Q(508, 158);
  const dash = roundedBox(0.13, 0.034, 0.17, 0.014, 0.006)
    .rotateZ(0.42)
    .translate(top.x - 0.01, top.y + 0.01, 0);
  const dashFace = roundedBox(0.1, 0.004, 0.13, 0.002, 0.001)
    .rotateZ(0.42)
    .translate(top.x - 0.018, top.y + 0.029, 0);

  // Ghi đông crôm chữ U cao, tay nắm cao su, gương tròn trên cần.
  const bar = (s: 1 | -1) =>
    tube(
      [
        Q(506, 150, 0),
        Q(500, 105, 0.03 * s),
        Q(508, 82, 0.15 * s),
        Q(530, 72, 0.26 * s),
        Q(540, 70, 0.3 * s),
      ],
      0.011,
      10,
      24,
    );
  const gripG = (s: 1 | -1) =>
    new CylinderGeometry(0.018, 0.018, 0.11, 16)
      .rotateX(Math.PI / 2)
      .translate(Q(542, 0).x, Q(0, 70).y, 0.35 * s);
  const switchBox = roundedBox(0.04, 0.032, 0.035, 0.008, 0.003).translate(
    Q(540, 0).x,
    Q(0, 72).y,
    0.29,
  );
  const mirror = (s: 1 | -1) => [
    rod(Q(522, 78, 0.24 * s), Q(512, 44, 0.3 * s), 0.005, 6),
    new CylinderGeometry(0.034, 0.034, 0.012, 24)
      .rotateZ(Math.PI / 2)
      .translate(Q(511, 0).x, Q(0, 38).y, 0.3 * s),
  ];
  const levers = [1, -1].map((s) => rod(Q(526, 78, 0.24 * s), Q(510, 92, 0.33 * s), 0.006, 6));

  // Truyền động: đùi đĩa ngắn gắn sau hộp sàn, bàn đạp gập, xích mảnh.
  const pivot = Q(768, 632);
  const crank = (s: 1 | -1) =>
    rod(
      v(pivot.x, pivot.y, 0.16 * s),
      v(pivot.x + 0.06 * s, pivot.y - 0.075 * s, 0.17 * s),
      0.011,
      8,
    );
  const pedal = (s: 1 | -1) =>
    roundedBox(0.09, 0.02, 0.07, 0.006, 0.003).translate(
      pivot.x + 0.06 * s,
      pivot.y - 0.075 * s,
      0.21 * s,
    );
  const sprocket = cylinderZ(0.045, 0.01, 24).translate(pivot.x, pivot.y, 0.09);
  const chain = tube(
    [
      v(pivot.x, pivot.y + 0.045, 0.09),
      v(REAR.x + 0.02, REAR.y + 0.035, 0.09),
      v(REAR.x - 0.02, REAR.y - 0.03, 0.09),
      v(pivot.x - 0.02, pivot.y - 0.042, 0.09),
      v(pivot.x, pivot.y + 0.045, 0.09),
    ],
    0.005,
    6,
    80,
    false,
  );
  // Càng sau, hai giảm xóc lò xo crôm, chân chống nghiêng.
  const swing = [1, -1].map((s) =>
    rod(Q(872, 612, 0.095 * s), v(REAR.x, REAR.y, 0.095 * s), 0.017, 10),
  );
  const swingLink = roundedBox(0.09, 0.06, 0.2, 0.012, 0.004).translate(
    Q(866, 0).x,
    Q(0, 606).y,
    0,
  );
  const shockTop = Q(930, 452);
  const shockBot = Q(988, 618);
  const shock = (s: 1 | -1) => [
    rod(v(shockTop.x, shockTop.y, 0.1 * s), v(shockBot.x, shockBot.y, 0.1 * s), 0.009, 10),
    tube(
      Array.from({ length: 34 }, (_, i) => {
        const t = 0.12 + (i / 33) * 0.7;
        const a = (i / 33) * Math.PI * 2 * 7;
        const p = shockTop.clone().lerp(shockBot, t);
        return v(p.x + Math.cos(a) * 0.019, p.y, 0.1 * s + Math.sin(a) * 0.019);
      }),
      0.0036,
      5,
      120,
      false,
    ),
  ];
  const stand = rod(Q(832, 688, -0.1), Q(905, 722, -0.15), 0.011, 8);
  // Phuộc trước, phản quang hổ phách.
  const forkTop = Q(342, 505);
  const fork = [1, -1].map((s) =>
    rod(v(FRONT.x, FRONT.y, 0.07 * s), v(forkTop.x, forkTop.y, 0.065 * s), 0.016, 12),
  );
  const reflector = (s: 1 | -1) =>
    roundedBox(0.05, 0.022, 0.004, 0.004, 0.001)
      .rotateZ(-1.2)
      .translate(FRONT.x + 0.045, FRONT.y + 0.1, 0.088 * s);
  // Đèn hậu cuối khung sau, hai xi nhan, giá biển số đen và phản quang đỏ dưới đuôi chắn bùn.
  const tailC = Q(1102, 446);
  const tailLamp = roundedBox(0.045, 0.055, 0.12, 0.014, 0.005).translate(tailC.x, tailC.y, 0);
  const blinkers = [1, -1].map((s) =>
    new SphereGeometry(0.017, 12, 8).translate(tailC.x + 0.012, tailC.y - 0.005, 0.085 * s),
  );
  const plate = roundedBox(0.008, 0.11, 0.16, 0.003, 0.001)
    .rotateZ(-0.3)
    .translate(Q(1128, 0).x, Q(0, 700).y, 0);
  const plateArm = rod(Q(1110, 640), Q(1126, 680), 0.008, 6);

  // Nhãn QR và mã xe ở mặt sau cổ lái (quay về người lái); dải đèn trạng thái ở mặt trước dưới đèn pha.
  const stemCurve = new CatmullRomCurve3(stemPts, false, "centripetal");
  const onStem = (t: number, side: 1 | -1, lift: number) => {
    const p = stemCurve.getPointAt(t);
    const T = stemCurve.getTangentAt(t);
    const N = v(T.y, -T.x, 0).normalize();
    const [a] = stemHalf(t);
    return { p: p.addScaledVector(N, side * (a + lift)), ang: Math.atan2(N.y, N.x) };
  };
  const qrW = 0.058;
  const qa = onStem(0.55, -1, 0.0025);
  const qrDecal = place(
    decal(qrW, qrW / 0.7273)
      .rotateY(-Math.PI / 2)
      .rotateZ(qa.ang),
    at(qa.p.x, qa.p.y, 0),
  );
  const sa = onStem(0.42, 1, 0.002);
  const strip = roundedBox(0.006, 0.09, 0.05, 0.002, 0.001)
    .rotateZ(sa.ang)
    .translate(sa.p.x, sa.p.y, 0);
  const uehSide = (s: 1 | -1) =>
    place(
      decal(0.1, 0.1 / 1.86).rotateY(s > 0 ? 0 : Math.PI),
      at(Q(560, 0).x, Q(0, 655).y, 0.1515 * s),
    );
  const codeSide = (s: 1 | -1) =>
    place(
      decal(0.1, 0.1 / 2.6).rotateY(s > 0 ? 0 : Math.PI),
      at(Q(690, 0).x, Q(0, 655).y, 0.1515 * s),
    );
  // Khóa bánh điện tử ở bánh sau.
  const lockBody = roundedBox(0.05, 0.066, 0.028, 0.012, 0.005);
  const lockPin = rod(v(0, -0.03, 0), v(0, 0.03, 0), 0.0055, 16);
  const lockShackle = new CylinderGeometry(
    0.058,
    0.058,
    0.012,
    32,
    1,
    true,
    Math.PI * 0.15,
    Math.PI * 0.7,
  )
    .rotateX(Math.PI / 2)
    .translate(0, -0.045, 0);

  const roots: SceneNode[] = [
    {
      name: "ebike",
      extras: { code, kind: "e_bike", source: "xdd-chi-tiet.md" },
      parts: [
        {
          name: "body_paint",
          geometry: merge([
            stem,
            beak,
            shield,
            column,
            rearFrame,
            fillet,
            rearFender,
            ...fRibs,
            pod,
            podNeck,
          ]),
          material: pearlInk,
        },
        { name: "deck_box", geometry: deck, material: pearlInk },
        { name: "deck_mat", geometry: merge([pad, ...ribs]), material: deckRubber },
        { name: "seat", geometry: seat, material: seatLeather },
        {
          name: "black_parts",
          geometry: merge([
            seatBase,
            seatStem,
            skid,
            plate,
            plateArm,
            ...swing,
            swingLink,
            dash,
            switchBox,
            sprocket,
          ]),
          material: blackMatte,
        },
        { name: "dash_face", geometry: dashFace, material: M.lens },
        {
          name: "chrome_parts",
          geometry: merge([
            ring,
            lampRing,
            bar(1),
            bar(-1),
            ...mirror(1),
            ...mirror(-1),
            ...levers,
            ...shock(1),
            ...shock(-1),
            ...fork,
            stand,
            handle(1),
            handle(-1),
          ]),
          material: M.chrome,
        },
        {
          name: "grips",
          geometry: merge([gripG(1), gripG(-1), crank(1), crank(-1), pedal(1), pedal(-1)]),
          material: M.rubber,
        },
        { name: "chain", geometry: chain, material: blackMatte },
        { name: "basket", geometry: basket(), material: silver },
        { name: "rack", geometry: rack(), material: blackMatte },
        { name: "head_lens", geometry: merge([lampLens, lampDrl]), material: M.lens },
        { name: "tail_lamp", geometry: merge([tailLamp, ...blinkers]), material: M.tailLight },
        { name: "reflectors", geometry: merge([reflector(1), reflector(-1)]), material: amber },
        { name: "ueh_decal", geometry: merge([uehSide(1), uehSide(-1)]), material: M.uehDecal },
        {
          name: "code_decal",
          geometry: merge([codeSide(1), codeSide(-1)]),
          material: codeDecal(code),
        },
      ],
      children: [
        wheel("wheel_front", FRONT, false),
        wheel("wheel_rear", REAR, true),
        { name: "qr_label", parts: [{ name: "qr_label_mesh", geometry: qrDecal, material: qr }] },
        {
          name: "light_strip",
          parts: [{ name: "light_strip_mesh", geometry: strip, material: M.lightStrip }],
        },
        {
          name: "wheel_lock",
          matrix: at(REAR.x + 0.08, REAR.y + 0.07, 0.115),
          parts: [
            { name: "lock_body", geometry: lockBody, material: M.plastic },
            {
              name: "lock_shackle",
              geometry: lockShackle,
              material: { ...M.chrome, name: "chrome-shackle", doubleSided: true },
            },
          ],
          children: [
            {
              name: "wheel_lock_pin",
              parts: [{ name: "lock_pin_mesh", geometry: lockPin, material: M.chrome }],
            },
          ],
        },
      ],
    },
  ];
  return { name: "ebike", roots, maxTriangles: 75_000, extras: { code, wheelRadius: R } };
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
    loft(
      [Q(440, 600), Q(466, 430), Q(494, 235), Q(507, 160)],
      ramp([
        [0, 0.1, 0.09],
        [0.3, 0.064, 0.066],
        [1, 0.054, 0.058],
      ]),
      6,
      6,
      2.4,
    ),
    loft(
      [Q(462, 548), Q(352, 484), Q(228, 506), Q(188, 552)],
      ramp([
        [0, 0.065, 0.088],
        [1, 0.02, 0.066],
      ]),
      5,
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
