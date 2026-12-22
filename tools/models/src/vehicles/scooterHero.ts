// Scooter N-05 bản cận cảnh cho trang mở đầu: cùng thiết kế SolidWorks với `scooter.ts` nhưng lấy lưới chia mịn
// (`step/export_mesh.py --hero`), mỗi chi tiết CAD là một nút riêng (gốc ở tâm chi tiết) để cảnh tháo rời rồi ráp lại
// được, và có UV hộp theo mét thật để sơn, cao su, nhôm mang vân. Phụ kiện của hệ thống chia sẻ (nhãn QR, chữ UEH,
// dải đèn, khóa bánh, dây phanh, chân chống) gắn thêm, không đổi chi tiết CAD nào.
// Hệ trục như scooter.ts: mét, Y lên, đầu xe hướng +X, gốc giữa hai điểm chạm đất.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MeshoptSimplifier } from "meshoptimizer";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Matrix4,
  Quaternion,
  TorusGeometry,
  Vector3,
} from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { qrMaterial } from "../lib/materials.ts";
import { decal, merge, place, rod, roundedBox, tube } from "../lib/shapes.ts";
import { grainRoughness, makePng, wordDecal } from "../lib/textures.ts";
import { token } from "../tokens.ts";
import { heroCode } from "./codes.ts";

type MeshPart = {
  name: string;
  path: string;
  positions: [number, number];
  indices: [number, number];
  min: [number, number, number];
  max: [number, number, number];
};

const DATA = new URL("../../data/", import.meta.url);
const meta = JSON.parse(
  readFileSync(fileURLToPath(new URL("scooter-hero.mesh.json", DATA)), "utf8"),
) as { parts: MeshPart[] };
const bin = readFileSync(fileURLToPath(new URL("scooter-hero.mesh.bin", DATA)));

/* ---------- vân tự sinh ---------- */

/** Mặt sàn cao su: núm tròn nổi xếp so le, ảnh pháp tuyến lặp mỗi 4 cm. */
const studNormal = makePng("hero-stud-normal", 256, 256, (x, y) => {
  const cell = 64;
  const row = Math.floor(y / 32);
  const fx = (((x + (row % 2) * 32) % cell) - 32) / 20;
  const fy = ((y % 32) - 16) / 14;
  const r = Math.hypot(fx, fy * 1.0);
  // Vành núm: dốc quanh r = 0,72, đỉnh phẳng.
  const slope = r > 0.001 ? Math.exp(-(((r - 0.72) / 0.16) ** 2)) * 0.85 : 0;
  const nx = (fx / Math.max(r, 0.001)) * slope;
  const ny = (fy / Math.max(r, 0.001)) * slope;
  const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
  return [
    Math.round((nx * 0.5 + 0.5) * 255),
    Math.round((ny * 0.5 + 0.5) * 255),
    Math.round((nz * 0.5 + 0.5) * 255),
    255,
  ];
});

const coat = grainRoughness("hero-coat", { base: 0.36, amp: 0.07, metal: 0, seed: 3, size: 256 });
const satin = grainRoughness("hero-satin", { base: 0.52, amp: 0.09, metal: 0, seed: 5, size: 256 });
const brushed = grainRoughness("hero-brushed", {
  base: 0.34,
  amp: 0.12,
  metal: 1,
  seed: 9,
  size: 256,
  streak: 14,
});
const rubber = grainRoughness("hero-rubber", { base: 0.84, amp: 0.1, metal: 0, seed: 15 });

const mat = (m: PbrMaterial): PbrMaterial => ({ doubleSided: true, ...m });

const H = {
  /** Trụ lái, hộp mạch: sơn teal phủ bóng. */
  teal: mat({
    name: "hero-teal",
    color: token("vehicle-teal"),
    roughness: 1,
    metalness: 0.15,
    roughnessMap: coat,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  }),
  /** Khung sàn: sơn tĩnh điện xám đen. */
  frame: mat({
    name: "hero-frame",
    color: "#23282a",
    roughness: 1,
    metalness: 0.35,
    roughnessMap: satin,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
  }),
  alu: mat({
    name: "hero-alu",
    color: "#d3d6d8",
    roughness: 1,
    metalness: 1,
    roughnessMap: brushed,
  }),
  gun: mat({
    name: "hero-gun",
    color: "#6d7376",
    roughness: 1,
    metalness: 1,
    roughnessMap: brushed,
  }),
  chrome: mat({ name: "hero-chrome", color: "#eef0f1", roughness: 0.14, metalness: 1 }),
  brass: mat({ name: "hero-brass", color: "#c9a35a", roughness: 0.24, metalness: 1 }),
  spring: mat({
    name: "hero-spring",
    color: token("chart-2"),
    roughness: 0.32,
    metalness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  }),
  deck: mat({
    name: "hero-deck",
    color: "#1b1d1e",
    roughness: 0.78,
    metalness: 0,
    normalMap: studNormal,
    normalScale: 1,
  }),
  plate: mat({
    name: "hero-plate",
    color: "#2c3234",
    roughness: 1,
    metalness: 0.55,
    roughnessMap: satin,
  }),
  tire: mat({
    name: "hero-tire",
    color: "#17181a",
    roughness: 1,
    metalness: 0,
    roughnessMap: rubber,
  }),
  grip: mat({
    name: "hero-grip",
    color: "#1c1e20",
    roughness: 1,
    metalness: 0,
    roughnessMap: rubber,
  }),
  plastic: mat({ name: "hero-plastic", color: "#1a1c1d", roughness: 0.42, metalness: 0 }),
  cable: mat({ name: "hero-cable", color: "#141516", roughness: 0.5, metalness: 0 }),
  strip: mat({
    name: "hero-strip",
    color: token("danger"),
    roughness: 0.25,
    metalness: 0,
    emissive: token("danger"),
    emissiveStrength: 3,
  }),
  glass: mat({
    name: "hero-display",
    color: "#0b0c0d",
    roughness: 0.08,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  }),
} as const;

/* ---------- quy tắc theo tên chi tiết CAD ---------- */

type Rule = { m: PbrMaterial; keep: number; group: string };
const RULES: [RegExp, Rule][] = [
  [/^tay_lai/, { m: H.teal, keep: 1, group: "stem" }],
  [/^Khung_San/, { m: H.frame, keep: 0.8, group: "frame" }],
  [/^NAP_GIUA/, { m: H.deck, keep: 1, group: "plate_mid" }],
  [/^NAP_TRUOC/, { m: H.plate, keep: 1, group: "plate_front" }],
  [/^NAP_DUOI/, { m: H.plate, keep: 1, group: "plate_rear" }],
  [/^khop_duoi/, { m: H.gun, keep: 0.8, group: "arm" }],
  [/^Khop_noi/, { m: H.gun, keep: 1, group: "link" }],
  [/^khop_truoc/, { m: H.alu, keep: 1, group: "fork" }],
  [/^khop_gap/, { m: H.alu, keep: 1, group: "fold" }],
  [/^Chot_lap/, { m: H.chrome, keep: 1, group: "fold_pin" }],
  [/^chot_banh/, { m: H.chrome, keep: 1, group: "axle" }],
  [/^Component[89]/, { m: H.spring, keep: 0.4, group: "spring" }],
  [/^(Main Body|Second Body)/, { m: H.alu, keep: 0.3, group: "shock" }],
  [/^(Nut|Bolt|Cap|Adjust)/, { m: H.chrome, keep: 0.5, group: "shock" }],
  [/^Off road tire/, { m: H.tire, keep: 0.85, group: "tire" }],
  [/^Wheel assembly/, { m: H.alu, keep: 0.4, group: "rim" }],
  [/^Drum brake/, { m: H.gun, keep: 0.4, group: "drum" }],
  [/^(22x7mm|M6x16mm)/, { m: H.chrome, keep: 0.8, group: "hub" }],
  [/^mx grip/, { m: H.grip, keep: 0.55, group: "grip" }],
  [/^Brake\.step/, { m: H.plastic, keep: 0.4, group: "brake" }],
  [/^E30561/, { m: H.plastic, keep: 0.6, group: "display" }],
  [/^0__0/, { m: H.glass, keep: 1, group: "display" }],
  [/^Switch_/, { m: H.plastic, keep: 0.4, group: "switch" }],
  [
    /^Switch A/,
    {
      m: { ...H.strip, name: "hero-switch", emissive: undefined, emissiveStrength: undefined },
      keep: 0.8,
      group: "switch",
    },
  ],
  [/^IEC320/, { m: H.plastic, keep: 0.6, group: "socket" }],
  [/^\?{4}16/, { m: H.brass, keep: 0.22, group: "keys" }],
  [/^(\?{4}17|o_k|Part2)/, { m: H.chrome, keep: 0.6, group: "keys" }],
];

/** UV hộp: mỗi tam giác chiếu theo trục trội của pháp tuyến, 1 đơn vị UV = `tile` mét. */
function boxUv(g: BufferGeometry, tile: number): BufferGeometry {
  const p = g.getAttribute("position");
  const uv = new Float32Array(p.count * 2);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c);
    const n = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)];
    const k = n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2;
    for (let j = 0; j < 3; j++) {
      const x = p.getX(i + j);
      const y = p.getY(i + j);
      const z = p.getZ(i + j);
      uv[(i + j) * 2] = (k === 0 ? z : x) / tile;
      uv[(i + j) * 2 + 1] = (k === 1 ? z : y) / tile;
    }
  }
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  return g;
}

function geometry(p: MeshPart, keep: number, withUv: boolean): BufferGeometry {
  const pos = new Float32Array(bin.buffer, bin.byteOffset + p.positions[0], p.positions[1] * 3);
  const src = new Uint32Array(bin.buffer, bin.byteOffset + p.indices[0], p.indices[1]);
  // Mặt STEP chia lưới riêng nên đỉnh trên đường biên nhân đôi: hàn lại trước khi rút gọn.
  const remap = MeshoptSimplifier.generatePositionRemap(pos, 3);
  let idx: Uint32Array = Uint32Array.from(src, (i) => remap[i]);
  if (keep < 1) {
    const target = Math.floor((idx.length * keep) / 3) * 3;
    [idx] = MeshoptSimplifier.simplify(idx, pos, 3, target, 0.004, ["Permissive"]);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(new BufferAttribute(idx, 1));
  const out = toCreasedNormals(g, (30 * Math.PI) / 180);
  return withUv ? boxUv(out, 0.08) : out;
}

const center = (p: MeshPart) =>
  new Vector3((p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2);

/** Trục trụ lái đo trên mặt cắt CAD: x theo y. */
const stemX = (y: number) => 0.3228 - 0.2478 * (y - 0.5);
const STEM_DIR = new Vector3(-0.2478, 1, 0).normalize();

/** Chữ UEH ôm quanh ống lái: miếng trụ mỏng, chữ đọc dọc theo ống. */
function stemDecal(y: number, len: number, r: number, facing: number): BufferGeometry {
  const arc = 1.7;
  const g = new CylinderGeometry(r, r, len, 28, 1, true, facing - arc / 2, arc);
  // CylinderGeometry: u theo cung, v theo chiều cao. Chữ nằm dọc ống nên đổi vai u và v.
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), 1 - uv.getX(i));
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), STEM_DIR);
  return g.applyMatrix4(
    new Matrix4().compose(new Vector3(stemX(y), y, 0), q, new Vector3(1, 1, 1)),
  );
}

export async function scooterHeroModel(code = heroCode("e_scooter")): Promise<ModelSpec> {
  await MeshoptSimplifier.ready;
  const qr = await qrMaterial(code);
  const wheels: Record<"front" | "rear", { hub: Vector3; nodes: SceneNode[] }> = {
    front: { hub: new Vector3(), nodes: [] },
    rear: { hub: new Vector3(), nodes: [] },
  };
  for (const p of meta.parts)
    if (/^Off road tire/.test(p.name)) wheels[p.min[0] > 0 ? "front" : "rear"].hub = center(p);

  const roots: SceneNode[] = [];
  meta.parts.forEach((p, i) => {
    if (/^hop_mach_dk/.test(p.name)) return;
    const rule = RULES.find(([re]) => re.test(p.name))?.[1];
    if (!rule) throw new Error(`Chi tiết "${p.name}" chưa có quy tắc`);
    const c = center(p);
    const isWheel = p.path.includes("scooter wheel");
    const w = p.min[0] > 0 ? wheels.front : wheels.rear;
    const tex = Boolean(rule.m.roughnessMap || rule.m.normalMap);
    // Trống phanh đứng yên theo càng xe; phần còn lại của cụm bánh quay quanh trục.
    const spins = isWheel && rule.group !== "drum";
    const origin = spins ? w.hub : new Vector3();
    const node: SceneNode = {
      name: `${rule.group}_${i}`,
      matrix: at(c.x - origin.x, c.y - origin.y, c.z - origin.z),
      extras: { group: rule.group, side: isWheel ? (p.min[0] > 0 ? "front" : "rear") : undefined },
      parts: [
        {
          name: `m_${rule.group}_${i}`,
          geometry: geometry(p, rule.keep, tex).translate(-c.x, -c.y, -c.z),
          material: rule.m,
        },
      ],
    };
    if (spins) w.nodes.push(node);
    else roots.push(node);
  });
  for (const k of ["front", "rear"] as const)
    roots.push({
      name: `wheel_${k}`,
      matrix: at(wheels[k].hub.x, wheels[k].hub.y, wheels[k].hub.z),
      extras: { group: `wheel_${k}` },
      children: wheels[k].nodes,
    });

  /* ---------- hộp mạch: giữ kích thước CAD, bo cạnh, thêm khe nắp và ốc ---------- */
  const box = meta.parts.find((p) => /^hop_mach_dk/.test(p.name)) as MeshPart;
  const bc = center(box);
  const size = new Vector3(
    box.max[0] - box.min[0],
    box.max[1] - box.min[1],
    box.max[2] - box.min[2],
  );
  const boxNode: SceneNode = {
    name: "box",
    matrix: at(bc.x, bc.y, bc.z),
    extras: { group: "box" },
  };
  const lidH = 0.022;
  const body = roundedBox(size.x, size.y - lidH - 0.0012, size.z, 0.009, 0.003, 6).translate(
    0,
    -(lidH + 0.0012) / 2,
    0,
  );
  const lid = roundedBox(size.x, lidH, size.z, 0.009, 0.004, 6).translate(
    0,
    size.y / 2 - lidH / 2,
    0,
  );
  const seam = new BoxGeometry(size.x - 0.006, 0.004, size.z - 0.006).translate(
    0,
    size.y / 2 - lidH - 0.0006,
    0,
  );
  const screws: BufferGeometry[] = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      screws.push(
        new CylinderGeometry(0.0034, 0.0038, 0.0022, 20).translate(
          sx * (size.x / 2 - 0.011),
          size.y / 2 + 0.0009,
          sz * (size.z / 2 - 0.011),
        ),
        new CylinderGeometry(0.0016, 0.0016, 0.0006, 6).translate(
          sx * (size.x / 2 - 0.011),
          size.y / 2 + 0.0021,
          sz * (size.z / 2 - 0.011),
        ),
      );
  const boxed = (g: BufferGeometry) => boxUv(g.index ? g.toNonIndexed() : g, 0.08);
  const qrW = 0.062;
  boxNode.parts = [
    { name: "box_body", geometry: boxed(merge([body, lid])), material: H.teal },
    { name: "box_seam", geometry: seam, material: H.cable },
    { name: "box_screws", geometry: merge(screws), material: H.chrome },
    {
      name: "qr_mesh",
      geometry: place(
        decal(qrW, qrW / 0.7273).rotateY(Math.PI / 2),
        at(size.x / 2 + 0.0008, -0.004, 0.038),
      ),
      material: qr,
    },
    {
      name: "ueh_box",
      geometry: place(decal(0.07, 0.07 / 1.86), at(0, 0.004, size.z / 2 + 0.0008)),
      material: UEH,
    },
  ];
  roots.push(boxNode);

  /* ---------- màn LED trên nắp hộp: tấm để cảnh vẽ số pin lúc chạy ---------- */
  const led = meta.parts.find((p) => /^0__0/.test(p.name)) as MeshPart;
  const lc = center(led);
  roots.push({
    name: "led",
    matrix: at(lc.x, led.max[1] + 0.0012, lc.z),
    extras: { group: "display" },
    parts: [
      {
        name: "led_face",
        // Mặt chữ ngửa lên, đỉnh chữ hướng về đầu xe, đọc xuôi từ chỗ người đứng lái.
        geometry: decal(0.05, 0.021)
          .rotateX(-Math.PI / 2)
          .rotateY(-Math.PI / 2)
          .rotateZ((1.93 * Math.PI) / 180),
        material: mat({ name: "hero-led", color: "#0b0c0d", roughness: 0.2, metalness: 0 }),
      },
    ],
  });

  /* ---------- chữ UEH trên ống lái ---------- */
  const stemPart = meta.parts.find((p) => /^tay_lai/.test(p.name)) as MeshPart;
  const sc = center(stemPart);
  roots.push({
    name: "stem_ueh",
    matrix: at(sc.x, sc.y, sc.z),
    extras: { group: "stem" },
    parts: [
      {
        name: "stem_ueh_mesh",
        geometry: merge([
          stemDecal(0.8, 0.13, 0.01775, 0),
          stemDecal(0.8, 0.13, 0.01775, Math.PI),
        ]).translate(-sc.x, -sc.y, -sc.z),
        material: UEH,
      },
    ],
  });

  /* ---------- dải đèn trạng thái ---------- */
  const deck = meta.parts.find((p) => /^NAP_GIUA/.test(p.name)) as MeshPart;
  const dc = center(deck);
  const stripLen = deck.max[0] - deck.min[0] - 0.03;
  const strip = (z: number) =>
    roundedBox(stripLen, 0.006, 0.004, 0.0028, 0.0012).translate(0, 0, z);
  roots.push({
    name: "light_strip",
    matrix: at(dc.x, 0.1335, 0),
    extras: { group: "plate_mid" },
    parts: [
      {
        name: "light_strip_mesh",
        geometry: merge([strip(deck.max[2] + 0.0015), strip(deck.min[2] - 0.0015)]),
        material: H.strip,
      },
    ],
  });

  /* ---------- khóa bánh sau: thân khóa trên càng, vòng khóa ôm lốp, chốt trượt ---------- */
  const rh = wheels.rear.hub;
  const lockR = 0.112;
  roots.push({
    name: "lock",
    matrix: at(rh.x, rh.y, rh.z),
    extras: { group: "lock" },
    parts: [
      {
        name: "lock_body",
        geometry: roundedBox(0.05, 0.034, 0.075, 0.012, 0.005, 6)
          .rotateZ(-0.9)
          .translate(lockR * Math.cos(0.72), lockR * Math.sin(0.72) + 0.012, 0),
        material: H.plastic,
      },
    ],
    children: [
      {
        name: "lock_pin",
        parts: [
          {
            name: "lock_pin_mesh",
            geometry: rod(
              new Vector3(0.06, 0.055, -0.045),
              new Vector3(0.06, 0.055, 0.045),
              0.0055,
              20,
            ),
            material: H.chrome,
          },
        ],
      },
    ],
  });

  /* ---------- dây phanh: từ cụm tay phanh ôm dọc trụ lái xuống trống phanh trước ---------- */
  const along = (y: number, dx: number, z: number) => new Vector3(stemX(y) + dx, y, z);
  const wire = tube(
    [
      new Vector3(0.262, 0.968, 0.06),
      new Vector3(0.292, 0.93, 0.052),
      along(0.86, 0.034, 0.026),
      along(0.7, 0.024, 0.02),
      along(0.52, 0.022, 0.021),
      new Vector3(0.372, 0.41, 0.03),
      new Vector3(0.402, 0.33, 0.05),
      new Vector3(0.415, 0.24, 0.066),
      new Vector3(0.418, 0.17, 0.062),
      new Vector3(0.424, 0.135, 0.04),
    ],
    0.0027,
    12,
    160,
  );
  const clip = (y: number) => {
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), STEM_DIR);
    return new TorusGeometry(0.0205, 0.0016, 8, 40).applyMatrix4(
      new Matrix4().compose(
        new Vector3(stemX(y) + 0.002, y, 0.001),
        q,
        new Vector3(1.08, 1.08, 1.8),
      ),
    );
  };
  const wc = new Vector3(0.34, 0.6, 0.03);
  roots.push({
    name: "cable",
    matrix: at(wc.x, wc.y, wc.z),
    extras: { group: "cable" },
    parts: [
      {
        name: "cable_mesh",
        geometry: merge([wire, clip(0.6), clip(0.745)]).translate(-wc.x, -wc.y, -wc.z),
        material: H.cable,
      },
    ],
  });

  /* ---------- chân chống: gốc ở bản lề để gập được ---------- */
  const hinge = new Vector3(0.03, 0.082, -0.079);
  roots.push({
    name: "kickstand",
    matrix: at(hinge.x, hinge.y, hinge.z),
    extras: { group: "kickstand" },
    parts: [
      {
        name: "kickstand_mesh",
        geometry: merge([
          rod(new Vector3(0, 0, -0.004), new Vector3(-0.012, -0.076, -0.052), 0.0052, 20),
          new CylinderGeometry(0.011, 0.012, 0.007, 28).translate(-0.013, -0.0785, -0.053),
          roundedBox(0.034, 0.024, 0.01, 0.005, 0.002).translate(0, 0.002, 0.002),
        ]),
        material: H.gun,
      },
    ],
  });

  const count = (n: SceneNode): Part[] => [
    ...(n.parts ?? []),
    ...(n.children ?? []).flatMap(count),
  ];
  if (!roots.flatMap(count).length) throw new Error("scooter-hero trống");
  return {
    name: "scooter-hero",
    roots: [{ name: "scooter", extras: { code, kind: "e_scooter" }, children: roots }],
    maxTriangles: 320_000,
    extras: { code, wheelRadius: 0.1 },
  };
}

const UEH: PbrMaterial = {
  name: "hero-ueh",
  color: token("card"),
  roughness: 0.38,
  metalness: 0,
  map: wordDecal("hero-ueh-tex", "UEH", token("card"), 384),
  transparent: true,
};
