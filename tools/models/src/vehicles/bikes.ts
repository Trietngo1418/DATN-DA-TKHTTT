// Xe đạp điện và xe đạp (story 13.3): mức chi tiết vừa, đồng đều vật liệu với scooter N-05.
// Mét, Y lên, đầu xe hướng +X, gốc giữa hai bánh trên mặt đất. Bánh 26 inch (Ø 0,66 m),
// chiều dài cơ sở 1,08 m. Xe đạp điện: khung thấp bước qua, pin trên ống chéo, giỏ trước.
// Xe đạp: khung kim cương; nan hoa và xích là texture.
import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  LatheGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { at, type ModelSpec, type Part, type SceneNode } from "../gltf.ts";
import { lodFlat, M } from "../lib/materials.ts";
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

const R = 0.33;
const TW = 0.048;
const FRONT = 0.55;
const REAR = -0.53;
const BB = new Vector3(0, 0.29, 0);
const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/** Bánh nan hoa: lốp gân, vành, đùm, hai đĩa nan hoa (texture trong suốt). */
function spokedWheel(name: string, x: number, hubR: number): SceneNode {
  const disc = (z: number) => {
    const g = new CircleGeometry(R - TW * 0.7, 48);
    return z > 0 ? g.translate(0, 0, z) : g.rotateY(Math.PI).translate(0, 0, z);
  };
  const parts: Part[] = [
    { name: `${name}_tire`, geometry: tire(R, TW, 120), material: M.tire },
    {
      name: `${name}_rim`,
      geometry: hoop(R - TW * 0.62, TW * 0.6, 0.028, 96),
      material: M.aluminium,
    },
    {
      name: `${name}_hub`,
      geometry: cylinderZ(hubR, 0.1, 28),
      material: hubR > 0.04 ? M.graphite : M.chrome,
    },
    { name: `${name}_spokes`, geometry: merge([disc(0.018), disc(-0.018)]), material: M.spokes },
  ];
  return { name, matrix: at(x, R, 0), parts };
}

/** Yên xe: khối thon dài, mũi hẹp, trên cọc yên. */
function saddle(x: number, y: number): Part[] {
  const body = new LatheGeometry(
    [
      new Vector2(0.001, -0.13),
      new Vector2(0.03, -0.12),
      new Vector2(0.05, -0.04),
      new Vector2(0.075, 0.06),
      new Vector2(0.08, 0.1),
      new Vector2(0.001, 0.115),
    ],
    24,
  )
    .scale(1, 1, 0.38)
    .rotateZ(-Math.PI / 2)
    .translate(x, y, 0);
  return [{ name: "saddle", geometry: body, material: M.rubber }];
}

function grips(x: number, y: number, half: number): Part {
  const g = (z: number) =>
    new CylinderGeometry(0.017, 0.017, 0.11, 20).rotateX(Math.PI / 2).translate(x, y, z);
  return {
    name: "grips",
    geometry: merge([g(-half + 0.055), g(half - 0.055)]),
    material: M.rubber,
  };
}

/** Giỏ trước bằng nan thép: khung chữ nhật và các nan dọc, ngang. */
function basket(cx: number, cy: number): Part {
  const L = 0.3;
  const H = 0.2;
  const W = 0.34;
  const rods = [];
  const r = 0.0035;
  // Viền trên và đáy.
  for (const y of [cy, cy + H]) {
    rods.push(rod(v(cx - L / 2, y, -W / 2), v(cx + L / 2, y, -W / 2), r, 8));
    rods.push(rod(v(cx - L / 2, y, W / 2), v(cx + L / 2, y, W / 2), r, 8));
    rods.push(rod(v(cx - L / 2, y, -W / 2), v(cx - L / 2, y, W / 2), r, 8));
    rods.push(rod(v(cx + L / 2, y, -W / 2), v(cx + L / 2, y, W / 2), r, 8));
  }
  // Nan đứng quanh thành giỏ.
  for (let i = 0; i <= 6; i++) {
    const x = cx - L / 2 + (L * i) / 6;
    rods.push(rod(v(x, cy, -W / 2), v(x, cy + H, -W / 2), r * 0.8, 6, false));
    rods.push(rod(v(x, cy, W / 2), v(x, cy + H, W / 2), r * 0.8, 6, false));
  }
  for (let i = 1; i < 8; i++) {
    const z = -W / 2 + (W * i) / 8;
    rods.push(rod(v(cx - L / 2, cy, z), v(cx - L / 2, cy + H, z), r * 0.8, 6, false));
    rods.push(rod(v(cx + L / 2, cy, z), v(cx + L / 2, cy + H, z), r * 0.8, 6, false));
    rods.push(rod(v(cx - L / 2, cy, z), v(cx + L / 2, cy, z), r * 0.8, 6, false));
  }
  return { name: "basket", geometry: merge(rods), material: M.graphite };
}

function fender(x: number, from: number, len: number): Part {
  const g = new CylinderGeometry(R + 0.03, R + 0.03, 0.07, 56, 1, true, from, len)
    .rotateX(Math.PI / 2)
    .translate(x, R, 0);
  return {
    name: `fender_${x > 0 ? "front" : "rear"}`,
    geometry: g,
    material: { ...M.graphite, name: "paint-graphite-shell", doubleSided: true },
  };
}

/** Giò đạp, bàn đạp và đĩa xích quanh trục giữa. */
function drivetrain(withChain: boolean): Part[] {
  const ring = new LatheGeometry(
    [
      new Vector2(0.03, -0.003),
      new Vector2(0.095, -0.003),
      new Vector2(0.095, 0.003),
      new Vector2(0.03, 0.003),
    ],
    48,
  )
    .rotateX(Math.PI / 2)
    .translate(BB.x, BB.y, 0.072);
  const crank = (side: 1 | -1) =>
    roundedBox(0.03, 0.17, 0.016, 0.012, 0.005).translate(BB.x, BB.y - side * 0.07, side * 0.09);
  const pedal = (side: 1 | -1) =>
    roundedBox(0.1, 0.022, 0.07, 0.008, 0.004).translate(BB.x, BB.y - side * 0.155, side * 0.125);
  const parts: Part[] = [
    { name: "chainring", geometry: ring, material: M.chrome },
    {
      name: "cranks",
      geometry: merge([crank(1), crank(-1), cylinderZ(0.022, 0.16, 24).translate(BB.x, BB.y, 0)]),
      material: M.graphite,
    },
    { name: "pedals", geometry: merge([pedal(1), pedal(-1)]), material: M.rubber },
  ];
  if (withChain) {
    // Xích: vòng ống dẹt quanh đĩa trước và líp sau, mắt xích là texture chạy dọc vòng.
    const z = 0.072;
    const loop = [
      v(BB.x, BB.y + 0.095, z),
      v(REAR + 0.05, R + 0.045, z),
      v(REAR - 0.045, R, z),
      v(REAR + 0.04, R - 0.045, z),
      v(BB.x - 0.05, BB.y - 0.088, z),
      v(BB.x + 0.095, BB.y, z),
    ];
    const g = tube([...loop, loop[0]], 0.0055, 6, 160, false)
      .scale(1, 1, 0.5)
      .translate(0, 0, z * 0.5);
    parts.push({ name: "chain", geometry: g, material: M.chain });
    parts.push({
      name: "cog",
      geometry: cylinderZ(0.045, 0.006, 24).translate(REAR, R, z),
      material: M.chrome,
    });
  }
  return parts;
}

export function ebikeModel(): ModelSpec {
  const headTop = v(0.38, 0.84);
  const headBot = v(0.42, 0.66);
  const seatTop = v(-0.13, 0.82);
  const down = [headBot, v(0.3, 0.46), v(0.12, 0.31), BB];
  const downTube = tube(down, 0.029, 20, 48);
  const head = rod(headBot, headTop, 0.024, 20);
  const seatTube = rod(BB, seatTop, 0.022, 18);
  const chainStays = merge([
    rod(BB, v(REAR, R, 0.06), 0.013, 12),
    rod(BB, v(REAR, R, -0.06), 0.013, 12),
  ]);
  const seatStays = merge([
    rod(v(-0.1, 0.7, 0), v(REAR, R, 0.062), 0.011, 12),
    rod(v(-0.1, 0.7, 0), v(REAR, R, -0.062), 0.011, 12),
  ]);
  const fork = merge([
    tube([headBot, v(0.48, 0.48, 0.055), v(FRONT, R, 0.055)], 0.013, 12, 24),
    tube([headBot, v(0.48, 0.48, -0.055), v(FRONT, R, -0.055)], 0.013, 12, 24),
  ]);
  const stem = tube([headTop, v(0.37, 0.96), v(0.33, 1.02)], 0.016, 16, 16);
  const bar = tube(
    [
      v(0.25, 1.02, -0.3),
      v(0.31, 1.03, -0.14),
      v(0.33, 1.02, 0),
      v(0.31, 1.03, 0.14),
      v(0.25, 1.02, 0.3),
    ],
    0.012,
    14,
    48,
    false,
  );
  const seatPost = rod(seatTop, v(-0.155, 0.93), 0.014, 14);
  // Pin trên ống chéo: khối bo theo hướng ống, sơn teal, chữ UEH hai bên.
  const ang = Math.atan2(down[0].y - down[2].y, down[0].x - down[2].x);
  const batt = roundedBox(0.36, 0.085, 0.09, 0.03, 0.01);
  const battM = tr(0.26, 0.5, 0, 0, 0, ang);
  const ueh = (side: 1 | -1) =>
    place(
      decal(0.11, 0.11 / 1.86).rotateY(side > 0 ? 0 : Math.PI),
      tr(0.26, 0.5, side * 0.0462, 0, 0, ang),
    );
  const rack = merge([
    rod(v(-0.2, 0.75, 0.09), v(-0.62, 0.75, 0.09), 0.006, 8),
    rod(v(-0.2, 0.75, -0.09), v(-0.62, 0.75, -0.09), 0.006, 8),
    rod(v(-0.62, 0.75, 0.09), v(REAR, R, 0.07), 0.006, 8),
    rod(v(-0.62, 0.75, -0.09), v(REAR, R, -0.07), 0.006, 8),
  ]);
  const tail = roundedBox(0.02, 0.03, 0.08, 0.008, 0.004).translate(-0.635, 0.75, 0);
  const head1 = roundedBox(0.03, 0.05, 0.06, 0.012, 0.006).translate(0.62, 0.72, 0);
  const lens = roundedBox(0.006, 0.036, 0.046, 0.01, 0.002).translate(0.637, 0.72, 0);
  const guard = roundedBox(0.5, 0.06, 0.012, 0.025, 0.004)
    .rotateZ(-0.05)
    .translate(-0.24, 0.29, 0.085);
  const stand = rod(v(-0.1, 0.26, -0.05), v(-0.24, 0.012, -0.16), 0.008, 10);
  const roots: SceneNode[] = [
    {
      name: "ebike",
      extras: { kind: "e_bike" },
      parts: [
        {
          name: "frame",
          geometry: merge([downTube, head, seatTube, chainStays, seatStays]),
          material: M.ink,
        },
        { name: "fork", geometry: fork, material: M.ink },
        { name: "cockpit", geometry: merge([stem, bar, seatPost]), material: M.graphite },
        grips(0.25, 1.02, 0.3),
        ...saddle(-0.16, 0.95),
        { name: "battery", geometry: place(batt, battM), material: M.teal },
        { name: "ueh_decal", geometry: merge([ueh(1), ueh(-1)]), material: M.uehDecal },
        basket(0.62, 0.78),
        fender(FRONT, Math.PI * 0.5, Math.PI * 0.62),
        fender(REAR, Math.PI * -0.08, Math.PI * 0.75),
        { name: "rack", geometry: rack, material: M.graphite },
        { name: "tail_light", geometry: tail, material: M.tailLight },
        { name: "head_light", geometry: head1, material: M.plastic },
        { name: "head_lens", geometry: lens, material: M.lens },
        { name: "chain_guard", geometry: guard, material: M.plastic },
        { name: "kickstand", geometry: stand, material: M.graphite },
        ...drivetrain(false),
      ],
      children: [spokedWheel("wheel_front", FRONT, 0.022), spokedWheel("wheel_rear", REAR, 0.06)],
    },
  ];
  return { name: "ebike", roots, maxTriangles: 40_000 };
}

export function bikeModel(): ModelSpec {
  const headTop = v(0.37, 0.8);
  const headBot = v(0.4, 0.64);
  const seatTop = v(-0.15, 0.82);
  const frame = merge([
    rod(headBot, headTop, 0.019, 18),
    rod(v(0.375, 0.77), v(-0.14, 0.79), 0.016, 16),
    rod(headBot, BB, 0.019, 18),
    rod(BB, seatTop, 0.017, 16),
    rod(BB, v(REAR, R, 0.06), 0.011, 12),
    rod(BB, v(REAR, R, -0.06), 0.011, 12),
    rod(v(-0.14, 0.78, 0), v(REAR, R, 0.06), 0.01, 12),
    rod(v(-0.14, 0.78, 0), v(REAR, R, -0.06), 0.01, 12),
  ]);
  const fork = merge([
    tube([headBot, v(0.47, 0.47, 0.05), v(FRONT, R, 0.05)], 0.012, 12, 24),
    tube([headBot, v(0.47, 0.47, -0.05), v(FRONT, R, -0.05)], 0.012, 12, 24),
  ]);
  const stem = tube([headTop, v(0.38, 0.9), v(0.42, 0.94)], 0.014, 14, 12);
  const bar = rod(v(0.42, 0.94, -0.29), v(0.42, 0.94, 0.29), 0.011, 14, false);
  const seatPost = rod(seatTop, v(-0.17, 0.93), 0.013, 14);
  const brake = (x: number) => roundedBox(0.03, 0.04, 0.09, 0.01, 0.004).translate(x, R + 0.33, 0);
  const roots: SceneNode[] = [
    {
      name: "bike",
      extras: { kind: "bike" },
      parts: [
        { name: "frame", geometry: frame, material: M.graphite },
        { name: "fork", geometry: fork, material: M.graphite },
        { name: "cockpit", geometry: merge([stem, bar, seatPost]), material: M.aluminium },
        grips(0.42, 0.94, 0.29),
        ...saddle(-0.18, 0.955),
        { name: "brakes", geometry: merge([brake(FRONT), brake(REAR)]), material: M.plastic },
        ...drivetrain(true),
      ],
      children: [spokedWheel("wheel_front", FRONT, 0.02), spokedWheel("wheel_rear", REAR, 0.02)],
    },
  ];
  return { name: "bike", roots, maxTriangles: 30_000 };
}

/** Bản rút gọn chung cho xe hai bánh cỡ 26 inch. */
function bikeLod(name: string, frameColor: typeof M.ink, low: boolean): ModelSpec {
  // Lốp là vòng xuyến dày 5 cm: nhìn từ xa vẫn ra khối lốp, lòng bánh để trống như bánh nan hoa.
  const wheel = (x: number) => new TorusGeometry(R - 0.025, 0.026, 6, 20).translate(x, R, 0);
  const frame = low
    ? merge([
        new BoxGeometry(0.62, 0.065, 0.065).rotateZ(0.6).translate(0.2, 0.47, 0),
        new BoxGeometry(0.065, 0.55, 0.065).rotateZ(0.25).translate(-0.07, 0.56, 0),
        new BoxGeometry(0.26, 0.07, 0.13).translate(-0.12, 0.86, 0),
        new BoxGeometry(0.3, 0.2, 0.34).translate(0.62, 0.86, 0),
        new BoxGeometry(0.36, 0.085, 0.09).rotateZ(0.6).translate(0.26, 0.5, 0),
      ])
    : merge([
        new BoxGeometry(0.52, 0.05, 0.05).translate(0.12, 0.78, 0),
        new BoxGeometry(0.6, 0.05, 0.05).rotateZ(0.65).translate(0.2, 0.46, 0),
        new BoxGeometry(0.05, 0.55, 0.05).rotateZ(0.27).translate(-0.07, 0.56, 0),
        new BoxGeometry(0.26, 0.07, 0.13).translate(-0.12, 0.88, 0),
      ]);
  return {
    name,
    maxTriangles: 1500,
    roots: [
      {
        name: `${name}_root`,
        extras: { lod: true },
        parts: [
          { name: "frame", geometry: frame, material: lodFlat(frameColor) },
          {
            name: "wheels",
            geometry: merge([wheel(FRONT), wheel(REAR)]),
            material: lodFlat({ ...M.rubber, doubleSided: true }),
          },
          {
            name: "bar",
            geometry: new BoxGeometry(0.04, 0.03, 0.6).translate(0.36, 0.99, 0),
            material: lodFlat(M.graphite),
          },
          // Xe đạp điện giữ hộp pin teal trên ống chéo: nhìn từ xa vẫn phân biệt được với xe đạp.
          ...(low
            ? [
                {
                  name: "battery",
                  geometry: new BoxGeometry(0.34, 0.1, 0.1).rotateZ(0.6).translate(0.25, 0.56, 0),
                  material: lodFlat(M.teal),
                },
              ]
            : []),
        ],
      },
    ],
  };
}

export const ebikeLod = () => bikeLod("ebike-lod", M.ink, true);
export const bikeLodModel = () => bikeLod("bike-lod", M.graphite, false);
