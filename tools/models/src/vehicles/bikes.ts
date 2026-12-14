// Xe đạp của đội xe (story 14.10): kiểu xe đạp chia sẻ đang chạy ở TP.HCM (xe TNGO ở Quận 1), theo bản liệt kê
// 28 mục `.working/redo5/xd-chi-tiet.md` (người làm đồ án duyệt 14/12/2026). Dựng theo kiểu xe, không chép mẫu
// xe: không logo, chữ, tên công ty. Phối màu đội xe đã chốt: khung, phuộc, vỏ đĩa, ống che xích than chì bóng;
// chắn bùn trắng ngà; tấm ốp hai bánh teal viền trắng; chữ UEH trắng trên ốp sau.
//
// Khung thấp bước qua, bánh 24 inch lốp đặc tổ ong (Ø 0,61 m), trục cách nhau 1,1 m, dài 1,75 m, ghi đông cao 1,0 m,
// yên cao 0,86 m. Phụ kiện chia sẻ: nhãn QR và mã xe trên biển mã dưới mặt trước giỏ, khóa bánh ở giá khóa sau
// cột yên (nút `wheel_lock`, `wheel_lock_pin` như N-05), không dải đèn trạng thái.
//
// Hệ trục: mét, Y lên, đầu xe hướng +X, +Z là bên phải người lái (bên xích), gốc ở mặt đất giữa hai trục bánh.
import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Shape,
  ShapeGeometry,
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
  tr,
  tube,
} from "../lib/shapes.ts";
import { heroCode } from "./codes.ts";

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

const R = 0.305; // bán kính bánh kể cả lốp (24 inch)
const TW = 0.044; // bề rộng lốp
const FRONT = v(0.55, R);
const REAR = v(-0.55, R);
const BB = v(-0.08, 0.27);
const SEAT_TOP = v(-0.205, 0.8);
const HEAD_BOT = v(0.405, 0.7);
const HEAD_TOP = v(0.355, 0.85);
const FENDER_R = 0.335;
/** Điểm trên ống đứng (cột yên), t = 0 ở cốt giữa, 1 ở đỉnh. */
const seatAt = (t: number) => BB.clone().lerp(SEAT_TOP, t);

const ivory: PbrMaterial = {
  name: "bike-ivory",
  color: "#ece7da",
  roughness: 0.38,
  metalness: 0,
  clearcoat: 0.5,
  clearcoatRoughness: 0.12,
};
const blackMatte: PbrMaterial = {
  name: "bike-black-matte",
  color: "#1b1c1e",
  roughness: 0.78,
  metalness: 0,
};
const rimWhite: PbrMaterial = {
  name: "bike-rim",
  color: "#e4e6e7",
  roughness: 0.3,
  metalness: 0.45,
};
const silver: PbrMaterial = { name: "bike-alloy", color: "#c9ccd0", roughness: 0.3, metalness: 1 };
const screen: PbrMaterial = {
  name: "bike-screen",
  color: "#10151a",
  roughness: 0.15,
  metalness: 0,
};
const tireWall: PbrMaterial = {
  name: "bike-tire-wall",
  color: "#2e2f31",
  roughness: 0.9,
  metalness: 0,
};
const holeBlack: PbrMaterial = {
  name: "bike-tire-holes",
  color: "#000000",
  roughness: 1,
  metalness: 0,
};
const amber: PbrMaterial = {
  name: "bike-amber",
  color: "#e08a1e",
  roughness: 0.3,
  metalness: 0,
  emissive: "#a0560c",
  emissiveStrength: 0.4,
};
const codeDecal = (code: string): PbrMaterial => ({
  name: `bike-decal-code-${code}`,
  color: "#ffffff",
  roughness: 0.4,
  metalness: 0,
  map: blockText(`bike-tex-code-${code}`, code, "#ffffff", 128),
  transparent: true,
});

/**
 * Nan hoa: `count` nan mỗi bên (đùm bán kính `hub`, mặt bích ±`flange`), đầu nan ở bán kính `rim`, đan ba chéo.
 * Tâm bánh ở gốc, trục bánh song song Z.
 */
export function spokeSet(rim: number, hub: number, flange: number, count: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const up = v(0, 1, 0);
  for (const side of [1, -1]) {
    for (let i = 0; i < count; i++) {
      const a = ((i + (side > 0 ? 0 : 0.5)) / count) * Math.PI * 2;
      const lead = (i % 2 ? 1 : -1) * 0.6;
      const p0 = v(Math.cos(a + lead) * hub, Math.sin(a + lead) * hub, side * flange);
      const p1 = v(Math.cos(a) * rim, Math.sin(a) * rim, 0);
      const d = p1.clone().sub(p0);
      const g = new BoxGeometry(0.0022, d.length(), 0.0022);
      const q = new Quaternion().setFromUnitVectors(up, d.normalize());
      g.applyMatrix4(new Matrix4().compose(p0.clone().lerp(p1, 0.5), q, v(1, 1, 1)));
      parts.push(g);
    }
  }
  return merge(parts);
}

/** Lỗ tổ ong trên hai mặt bên lốp đặc: hai hàng lỗ lục giác so le. */
function honeycomb(): BufferGeometry {
  const holes: BufferGeometry[] = [];
  const n = 64;
  for (const [row, r] of [
    [0, R - 0.0105],
    [1, R - 0.0215],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const a = ((i + row * 0.5) / n) * Math.PI * 2;
      for (const s of [1, -1]) {
        const g = new ShapeGeometry(hexShape(0.0046), 1);
        if (s < 0) g.rotateY(Math.PI);
        holes.push(g.translate(Math.cos(a) * r, Math.sin(a) * r, s * 0.0222));
      }
    }
  }
  return merge(holes);
}

function hexShape(r: number): Shape {
  const s = new Shape();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    if (k === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

/** Bánh 24 inch: lốp đặc lỗ tổ ong, vành rộng trắng bạc, 36 nan, đùm phanh. */
function wheel(name: string, c: Vector3, rear: boolean): SceneNode {
  const hubR = rear ? 0.05 : 0.04;
  const parts: Part[] = [
    { name: `${name}_tire`, geometry: tire(R, TW, 96), material: M.tire },
    // Thành lốp đặc lấp khe giữa vành và lốp (soát 14.10: hở 1 cm nhìn xuyên được); xám than để lỗ đen còn thấy.
    { name: `${name}_wall`, geometry: hoop(R - 0.014, 0.043, 0.014, 96), material: tireWall },
    { name: `${name}_holes`, geometry: honeycomb(), material: holeBlack },
    { name: `${name}_rim`, geometry: hoop(R - 0.026, 0.028, 0.032, 96), material: rimWhite },
    {
      name: `${name}_spokes`,
      geometry: spokeSet(R - 0.056, 0.026, 0.034, 18),
      material: silver,
    },
    { name: `${name}_hub`, geometry: cylinderZ(hubR, rear ? 0.12 : 0.09, 28), material: silver },
    { name: `${name}_axle`, geometry: cylinderZ(0.009, 0.16, 12), material: M.chrome },
  ];
  return { name, matrix: at(c.x, c.y, c.z), parts };
}

/**
 * Tấm ốp bánh trước (hai bên, tam giác cong) ở nửa sau phía trên bánh: cạnh trên dưới chắn bùn từ phuộc ra sau,
 * cạnh trước dọc phuộc xuống mũi ở trục bánh, cạnh sau lõm.
 */
function frontPanelShape(off: number): Shape {
  const r = FENDER_R - 0.013 + off;
  const a0 = 106 - off * 120;
  const a1 = 160 + off * 60;
  const deg = Math.PI / 180;
  const s = new Shape();
  s.moveTo(-0.005 + off, 0.05 - off);
  for (let i = 0; i <= 16; i++) {
    const a = (a0 + ((a1 - a0) * i) / 16) * deg;
    s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  s.quadraticCurveTo(-0.12 - off, 0.15 - off, -0.005 + off, 0.05 - off);
  return s;
}

/** Tấm ốp bánh sau (hai bên): cạnh trên dưới chắn bùn, mép dưới lượn sóng ở nửa sau, mép trước đứng. */
function rearPanelShape(off: number): Shape {
  const r = FENDER_R - 0.013 + off;
  const a0 = 12;
  const a1 = 162 + off * 60;
  const s = new Shape();
  s.moveTo(0.322 + off, 0.012 - off);
  for (let i = 0; i <= 24; i++) {
    const a = ((a0 + ((a1 - a0) * i) / 24) * Math.PI) / 180;
    s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  // Mép dưới từ đuôi về trước: lõm xuống, gờ sóng, vòng qua trên đùm, chạy dọc gióng xích.
  s.quadraticCurveTo(-0.27 - off, 0.045 - off, -0.205 - off * 0.2, 0.06 - off);
  s.quadraticCurveTo(-0.15, 0.075 - off, -0.11, 0.045 - off);
  s.quadraticCurveTo(-0.07, 0.02 - off, -0.03, 0.058 - off);
  s.quadraticCurveTo(0.03, 0.075 - off, 0.08, 0.028 - off);
  s.lineTo(0.14, 0.02 - off);
  s.lineTo(0.322 + off, 0.012 - off);
  return s;
}

/** Tấm ốp phẳng teal có viền trắng phía sau lưng, đặt ở hai bên bánh (`z` là nửa khoảng cách hai tấm). */
function panels(name: string, shape: (off: number) => Shape, c: Vector3, z: number): Part[] {
  const teal: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const face = new ExtrudeGeometry(shape(0), {
      depth: 0.004,
      bevelEnabled: false,
      curveSegments: 6,
    });
    const edge = new ExtrudeGeometry(shape(0.009), {
      depth: 0.003,
      bevelEnabled: false,
      curveSegments: 6,
    });
    // Mặt teal nhô ra ngoài 2 mm so với tấm viền.
    const zf = s > 0 ? z : -z - 0.004;
    const ze = s > 0 ? z - 0.002 : -z - 0.001;
    teal.push(face.translate(c.x, c.y, zf));
    trim.push(edge.translate(c.x, c.y, ze));
  }
  return [
    { name: `${name}_panels`, geometry: merge(teal), material: M.teal },
    { name: `${name}_trim`, geometry: merge(trim), material: ivory },
  ];
}

/** Chắn bùn trắng ngà ôm trên bánh (`a0`→`a1` độ, 0 là phía trước), mép cuối hơi loe. */
function fender(c: Vector3, a0: number, a1: number, half: number): BufferGeometry {
  return loft(
    arc(c, () => FENDER_R, a0, a1, 15),
    // Bản chắn bùn dày 3 cm theo hướng kính: nhìn ngang thấy thành chắn bùn trắng như xe mẫu.
    ramp([
      [0, 0.011, half * 0.85],
      [0.12, 0.015, half],
      [0.88, 0.015, half],
      [1, 0.012, half * 1.05],
    ]),
    40,
    12,
    5,
  );
}

/** Giỏ lưới sắt đen trước đầu xe, khung hộp chữ nhật. */
function basket(x0: number, x1: number, y0: number, y1: number, w: number): BufferGeometry {
  const r = 0.0042;
  const rods: BufferGeometry[] = [];
  for (const y of [y0, y1]) {
    rods.push(
      rod(v(x0, y, -w / 2), v(x1, y, -w / 2), r, 6, false),
      rod(v(x0, y, w / 2), v(x1, y, w / 2), r, 6, false),
      rod(v(x0, y, -w / 2), v(x0, y, w / 2), r, 6, false),
      rod(v(x1, y, -w / 2), v(x1, y, w / 2), r, 6, false),
    );
  }
  for (const [x, z] of [
    [x0, -w / 2],
    [x0, w / 2],
    [x1, -w / 2],
    [x1, w / 2],
  ])
    rods.push(rod(v(x, y0, z), v(x, y1, z), r, 6, false));
  // Lưới: nan đứng ở bốn thành, nan ngang ở đáy, một vòng nan giữa thành.
  const ym = (y0 + y1) / 2;
  for (let i = 1; i < 6; i++) {
    const x = x0 + ((x1 - x0) * i) / 6;
    for (const z of [-w / 2, w / 2]) rods.push(rod(v(x, y0, z), v(x, y1, z), r * 0.75, 5, false));
    rods.push(rod(v(x, y0, -w / 2), v(x, y0, w / 2), r * 0.75, 5, false));
  }
  for (let i = 1; i < 7; i++) {
    const z = -w / 2 + (w * i) / 7;
    for (const x of [x0, x1]) rods.push(rod(v(x, y0, z), v(x, y1, z), r * 0.75, 5, false));
    rods.push(rod(v(x0, y0, z), v(x1, y0, z), r * 0.75, 5, false));
  }
  for (const [a, b] of [
    [v(x0, ym, -w / 2), v(x1, ym, -w / 2)],
    [v(x0, ym, w / 2), v(x1, ym, w / 2)],
    [v(x0, ym, -w / 2), v(x0, ym, w / 2)],
    [v(x1, ym, -w / 2), v(x1, ym, w / 2)],
  ])
    rods.push(rod(a, b, r * 0.75, 5, false));
  return merge(rods);
}

/** Yên rộng bọc đen nhám: thân sau rộng, mũi hẹp. */
function saddle(c: Vector3): BufferGeometry {
  // Một khối vuốt liền (đuôi rộng, mũi thon) trên tấm đế; tọa độ theo tâm yên c.
  const dx = c.x + 0.235;
  const dy = c.y - 0.835;
  return merge([
    loft(
      [
        v(-0.34 + dx, 0.838 + dy),
        v(-0.25 + dx, 0.842 + dy),
        v(-0.16 + dx, 0.835 + dy),
        v(-0.1 + dx, 0.825 + dy),
      ],
      ramp([
        [0, 0.026, 0.1],
        [0.4, 0.03, 0.105],
        [0.75, 0.026, 0.055],
        [1, 0.02, 0.035],
      ]),
      24,
      20,
      2.6,
    ),
    roundedBox(0.2, 0.02, 0.15, 0.05, 0.008).translate(c.x, c.y - 0.04, 0),
  ]);
}

export async function bikeModel(code = heroCode("bike")): Promise<ModelSpec> {
  const qr = await qrMaterial(code);

  // Khung bước qua: ống chéo to tiết diện bầu, cong xuống sát cốt giữa rồi nối vào ống đứng.
  const downPts = [
    v(0.392, 0.79),
    v(0.325, 0.645),
    v(0.235, 0.515),
    v(0.14, 0.415),
    v(0.045, 0.335),
    v(-0.035, 0.305),
    v(-0.096, 0.33),
  ];
  const downTube = loft(
    downPts,
    ramp([
      [0, 0.03, 0.025],
      [0.5, 0.032, 0.026],
      [1, 0.028, 0.024],
    ]),
    48,
    18,
    2.3,
  );
  const headTube = rod(HEAD_BOT, HEAD_TOP, 0.024, 20);
  const headCaps = merge([
    new CylinderGeometry(0.029, 0.029, 0.012, 20)
      .rotateZ(0.32)
      .translate(HEAD_TOP.x, HEAD_TOP.y, 0),
    new CylinderGeometry(0.029, 0.029, 0.014, 20)
      .rotateZ(0.32)
      .translate(HEAD_BOT.x, HEAD_BOT.y, 0),
  ]);
  const seatTube = rod(BB, SEAT_TOP, 0.019, 18);
  const seatCollar = new CylinderGeometry(0.022, 0.022, 0.025, 18).translate(
    SEAT_TOP.x,
    SEAT_TOP.y - 0.01,
    0,
  );
  const bbShell = cylinderZ(0.024, 0.09, 20).translate(BB.x, BB.y, 0);
  const stays: BufferGeometry[] = [];
  for (const s of [1, -1]) {
    stays.push(rod(v(BB.x - 0.02, BB.y, 0.03 * s), v(REAR.x, REAR.y, 0.07 * s), 0.011, 10));
    // Gióng yên: tách ra ngoài ngay dưới ống đứng, chạy ngoài tấm ốp sau xuống trục.
    const st = seatAt(0.86);
    const u = (k: number, z: number) =>
      v(REAR.x + (st.x - REAR.x) * k, REAR.y + (st.y - REAR.y) * k, z * s);
    stays.push(
      tube(
        [v(st.x - 0.01, st.y, 0.02 * s), u(0.86, 0.064), u(0.55, 0.07), u(0, 0.072)],
        0.0095,
        10,
        20,
      ),
    );
  }
  // Phuộc thẳng cùng màu khung: đầu phuộc dưới cổ, hai chân xuống trục bánh trước.
  const crown = roundedBox(0.05, 0.03, 0.14, 0.012, 0.005, 2)
    .rotateZ(-0.32)
    .translate(HEAD_BOT.x + 0.006, HEAD_BOT.y - 0.025, 0);
  const forkLegs = [1, -1].map((s) =>
    tube(
      [
        v(HEAD_BOT.x + 0.012, HEAD_BOT.y - 0.035, 0.064 * s),
        v(0.47, 0.5, 0.064 * s),
        v(FRONT.x, FRONT.y, 0.064 * s),
      ],
      0.0125,
      10,
      16,
    ),
  );

  // Vỏ đĩa xích tròn bên phải và ống che xích kín tới trục sau.
  const ringCover = new LatheGeometry(
    [
      new Vector2(0.001, -0.016),
      new Vector2(0.108, -0.016),
      new Vector2(0.118, -0.006),
      new Vector2(0.118, 0.006),
      new Vector2(0.108, 0.016),
      new Vector2(0.001, 0.016),
    ],
    40,
  )
    .rotateX(Math.PI / 2)
    .translate(BB.x, BB.y, 0.066);
  const chainCase = loft(
    [v(BB.x - 0.06, BB.y + 0.004, 0.068), v(-0.32, 0.29, 0.07), v(REAR.x + 0.02, REAR.y, 0.072)],
    ramp([
      [0, 0.07, 0.014],
      [0.25, 0.05, 0.014],
      [1, 0.032, 0.012],
    ]),
    24,
    14,
    4,
  );

  // Giò đạp đen, bàn đạp khung nhôm bạc có miếng phản quang cam.
  const ca = -0.5; // góc đùi đĩa bên phải (rad)
  const crankEnd = (s: 1 | -1) =>
    v(BB.x + Math.cos(ca) * 0.165 * s, BB.y + Math.sin(ca) * 0.165 * s, 0.1 * s);
  const cranks = [1, -1].map((s) => {
    const e = crankEnd(s as 1 | -1);
    return rod(v(BB.x, BB.y, 0.092 * s), e, 0.011, 8);
  });
  const pedalCage = (s: 1 | -1) => {
    const e = crankEnd(s);
    return roundedBox(0.1, 0.024, 0.08, 0.006, 0.003, 2).translate(e.x, e.y, e.z + 0.05 * s);
  };
  const pedalBody = (s: 1 | -1) => {
    const e = crankEnd(s);
    return roundedBox(0.07, 0.028, 0.06, 0.008, 0.004, 2).translate(e.x, e.y, e.z + 0.05 * s);
  };
  const pedalRefl = (s: 1 | -1) => {
    const e = crankEnd(s);
    return [1, -1].map((f) =>
      roundedBox(0.004, 0.014, 0.04, 0.002, 0.001, 1).translate(
        e.x + 0.051 * f,
        e.y,
        e.z + 0.05 * s,
      ),
    );
  };

  // Chân chống nghiêng bạc bên trái, bắt ở gióng xích sau cốt giữa.
  const standTop = v(BB.x - 0.13, BB.y + 0.02, -0.05);
  const standFoot = v(BB.x - 0.24, 0.012, -0.2);
  const stand = merge([
    rod(standTop, standFoot, 0.0095, 10),
    roundedBox(0.05, 0.04, 0.03, 0.008, 0.003, 2).translate(standTop.x, standTop.y, -0.045),
    roundedBox(0.035, 0.012, 0.028, 0.006, 0.002, 1).translate(
      standFoot.x,
      standFoot.y - 0.004,
      standFoot.z,
    ),
  ]);

  // Cột yên bạc, kẹp nhả nhanh; yên rộng đen.
  const postTop = v(-0.222, 0.81);
  const seatPost = rod(seatAt(0.92), postTop, 0.0135, 14);
  const qrLever = merge([
    rod(
      v(SEAT_TOP.x, SEAT_TOP.y - 0.008, 0.024),
      v(SEAT_TOP.x + 0.05, SEAT_TOP.y - 0.02, 0.03),
      0.005,
      6,
    ),
    cylinderZ(0.008, 0.014, 10).translate(SEAT_TOP.x, SEAT_TOP.y - 0.008, 0.026),
  ]);
  const saddleC = v(-0.235, 0.835);
  const saddleRails = merge([
    rod(
      v(postTop.x - 0.06, postTop.y + 0.01, 0.03),
      v(postTop.x + 0.06, postTop.y + 0.01, 0.03),
      0.004,
      6,
    ),
    rod(
      v(postTop.x - 0.06, postTop.y + 0.01, -0.03),
      v(postTop.x + 0.06, postTop.y + 0.01, -0.03),
      0.004,
      6,
    ),
    roundedBox(0.04, 0.02, 0.07, 0.006, 0.003, 2).translate(postTop.x, postTop.y, 0),
  ]);

  // Cổ lái: ống đứng (quill) lên tới pô tăng, ghi đông cong về người lái, tay nắm đen, tay phanh bạc.
  const clamp = v(0.36, 0.965);
  const quill = rod(HEAD_TOP, v(0.345, 0.93), 0.014, 14);
  const stemNeck = tube([v(0.345, 0.925), v(0.35, 0.955), clamp], 0.016, 12, 10);
  const bar = (s: 1 | -1) =>
    tube(
      [
        clamp,
        v(0.35, 0.968, 0.1 * s),
        v(0.29, 0.985, 0.2 * s),
        v(0.22, 0.995, 0.26 * s),
        v(0.2, 0.998, 0.29 * s),
      ],
      0.011,
      10,
      28,
    );
  const grip = (s: 1 | -1) =>
    tube([v(0.215, 0.997, 0.255 * s), v(0.196, 0.999, 0.315 * s)], 0.0175, 14, 4);
  const lever = (s: 1 | -1) =>
    merge([
      roundedBox(0.03, 0.022, 0.025, 0.006, 0.003, 2).translate(0.235, 0.995, 0.225 * s),
      tube(
        [v(0.245, 0.99, 0.23 * s), v(0.275, 0.982, 0.27 * s), v(0.262, 0.98, 0.31 * s)],
        0.0045,
        6,
        10,
      ),
    ]);

  // Giỏ lưới đen trước đầu xe, giá đỡ bắt vào cổ lái, hai thanh chống xuống trục bánh trước.
  const bx0 = 0.445;
  const bx1 = 0.74;
  const by0 = 0.76;
  const by1 = 0.97;
  const bw = 0.36;
  const basketG = merge([
    basket(bx0, bx1, by0, by1, bw),
    roundedBox(0.07, 0.035, 0.12, 0.008, 0.003, 2).translate(0.41, 0.77, 0),
    rod(v(HEAD_TOP.x + 0.02, 0.8, 0), v(bx0, by0 + 0.01, 0), 0.008, 8),
    ...[1, -1].map((s) =>
      rod(v(bx1 - 0.03, by0, 0.11 * s), v(FRONT.x + 0.012, FRONT.y + 0.01, 0.072 * s), 0.0055, 6),
    ),
  ]);

  // Hộp điều khiển đen ghép khối vuông trên cổ lái sau giỏ (định vị, khóa thông minh).
  const ctrl = merge([
    roundedBox(0.075, 0.12, 0.13, 0.014, 0.006, 3).translate(0.4, 0.93, 0),
    roundedBox(0.055, 0.032, 0.105, 0.01, 0.004, 2).translate(0.4, 1.005, 0),
    roundedBox(0.04, 0.05, 0.05, 0.008, 0.003, 2).translate(0.375, 0.87, 0),
  ]);
  const ctrlFace = roundedBox(0.004, 0.05, 0.08, 0.004, 0.001, 1).translate(0.3615, 0.945, 0);

  // Biển mã dưới mặt trước giỏ: tấm teal viền trắng ngà, mã chữ trắng bên trái, nhãn QR bên phải.
  const plateX = bx1 + 0.006;
  const plateY = by0 + 0.045;
  const plate = roundedBox(0.006, 0.08, 0.21, 0.01, 0.002, 1).translate(plateX, plateY, 0);
  const plateRim = roundedBox(0.004, 0.088, 0.218, 0.012, 0.0015, 1).translate(
    plateX - 0.002,
    plateY,
    0,
  );
  const qrH = 0.07;
  const qrDecal = decal(qrH * (1024 / 1408), qrH)
    .rotateY(Math.PI / 2)
    .translate(plateX + 0.0035, plateY, -0.058);
  const codeW = 0.11;
  const codePlate = decal(codeW, codeW / 2.6)
    .rotateY(Math.PI / 2)
    .translate(plateX + 0.0035, plateY, 0.04);
  const screws = [1, -1].map((s) =>
    cylinderZ(0.005, 0.004, 10)
      .rotateY(Math.PI / 2)
      .translate(plateX + 0.003, plateY + 0.03, 0.09 * s),
  );

  // Chắn bùn trắng ngà hai bánh, phản quang đỏ cuối chắn bùn sau.
  const frontFender = fender(FRONT, 14, 150, 0.04);
  const rearFender = fender(REAR, 12, 170, 0.046);
  // Thanh giằng chắn bùn trước; chắn bùn sau bắt vào tấm ốp nên không có giằng lộ ra.
  const fenderStays = [1, -1].map((s) =>
    rod(v(FRONT.x + 0.24, FRONT.y + 0.21, 0.04 * s), v(FRONT.x, FRONT.y, 0.058 * s), 0.003, 5),
  );
  const tailA = (170 * Math.PI) / 180;
  const tail = v(
    REAR.x + Math.cos(tailA) * (FENDER_R + 0.004),
    REAR.y + Math.sin(tailA) * (FENDER_R + 0.004),
  );
  const tailRefl = roundedBox(0.018, 0.05, 0.06, 0.01, 0.004, 2)
    .rotateZ(tailA - Math.PI)
    .translate(tail.x - 0.004, tail.y + 0.01, 0);

  // Giá khóa đen dài sau ống đứng, từ dưới yên xuống gần chắn bùn sau; khóa bánh ở đầu dưới.
  const back = v(-0.9733, -0.2296);
  const along = (t: number, d: number) => seatAt(t).add(back.clone().multiplyScalar(d));
  const bracket = merge([
    loft([along(0.9, 0.034), along(0.7, 0.04), along(0.5, 0.05)], () => [0.012, 0.022], 12, 10, 4),
    ...[0.86, 0.6].map((t) => {
      const p = seatAt(t);
      return new CylinderGeometry(0.023, 0.023, 0.022, 16).rotateZ(-0.23).translate(p.x, p.y, 0);
    }),
  ]);
  const lockAt = along(0.44, 0.06);
  // Nút khóa nghiêng theo giá khóa (−0,23 rad): chốt nhấc theo trục Y của nút là đúng trục của chốt.
  const lockBody = roundedBox(0.052, 0.085, 0.056, 0.012, 0.005, 2);
  const lockPin = rod(v(0, -0.03, 0), v(0, 0.03, 0), 0.0055, 16).translate(0, -0.05, 0);

  // Chữ UEH trắng trên tấm ốp sau, hai bên.
  const panelZ = 0.05;
  const ueh = (s: 1 | -1) =>
    place(
      decal(0.13, 0.13 / 1.86).rotateY(s > 0 ? 0 : Math.PI),
      at(REAR.x + 0.03, REAR.y + 0.19, s > 0 ? panelZ + 0.0045 : -panelZ - 0.0045),
    );

  const roots: SceneNode[] = [
    {
      name: "bike",
      extras: { code, kind: "bike", source: "xd-chi-tiet.md" },
      parts: [
        {
          name: "frame",
          geometry: merge([
            downTube,
            headTube,
            seatTube,
            seatCollar,
            bbShell,
            ...stays,
            crown,
            ...forkLegs,
            ringCover,
            chainCase,
          ]),
          material: M.graphite,
        },
        { name: "head_caps", geometry: headCaps, material: M.chrome },
        { name: "fenders", geometry: merge([frontFender, rearFender]), material: ivory },
        { name: "fender_stays", geometry: merge(fenderStays), material: silver },
        ...panels("front", frontPanelShape, FRONT, 0.046),
        ...panels("rear", rearPanelShape, REAR, panelZ),
        { name: "ueh_decal", geometry: merge([ueh(1), ueh(-1)]), material: M.uehDecal },
        {
          name: "black_parts",
          geometry: merge([
            saddle(saddleC),
            basketG,
            ctrl,
            bracket,
            ...cranks,
            pedalBody(1),
            pedalBody(-1),
            grip(1),
            grip(-1),
            saddleRails,
          ]),
          material: blackMatte,
        },
        { name: "ctrl_face", geometry: ctrlFace, material: screen },
        {
          name: "silver_parts",
          geometry: merge([
            seatPost,
            qrLever,
            quill,
            stemNeck,
            bar(1),
            bar(-1),
            lever(1),
            lever(-1),
            stand,
            pedalCage(1),
            pedalCage(-1),
            ...screws,
          ]),
          material: silver,
        },
        {
          name: "pedal_reflectors",
          geometry: merge([...pedalRefl(1), ...pedalRefl(-1)]),
          material: amber,
        },
        { name: "tail_reflector", geometry: tailRefl, material: M.tailLight },
        { name: "code_plate", geometry: plate, material: M.teal },
        { name: "code_plate_rim", geometry: plateRim, material: ivory },
        { name: "code_decal", geometry: codePlate, material: codeDecal(code) },
      ],
      children: [
        wheel("wheel_front", FRONT, false),
        wheel("wheel_rear", REAR, true),
        { name: "qr_label", parts: [{ name: "qr_label_mesh", geometry: qrDecal, material: qr }] },
        {
          name: "wheel_lock",
          matrix: tr(lockAt.x, lockAt.y, 0, 0, 0, -0.23),
          parts: [{ name: "lock_body", geometry: lockBody, material: blackMatte }],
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
  return { name: "bike", roots, maxTriangles: 45_000, extras: { code, wheelRadius: R } };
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
          { name: "frame", geometry: frame, material: lodFlat(M.graphite) },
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
