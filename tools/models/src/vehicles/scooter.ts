// Scooter điện N-05 (story 13.2) dựng từ chính thiết kế SolidWorks của nhóm (cụm `mophongchuyendong.step`
// trong `#12 xe điện (1)`), không vẽ lại. `step/export_mesh.py` chuyển STEP thành lưới trong
// `data/scooter-n05.mesh.{json,bin}`; file này rút gọn những chi tiết quá dày (gai lốp, chìa khóa), gán vật
// liệu PBR theo tên chi tiết, tách hai bánh thành nút riêng, rồi gắn bộ phụ kiện của hệ thống chia sẻ:
// nhãn QR và chữ UEH trên hộp mạch, dải đèn trạng thái hai bên sàn, giá điện thoại, khóa bánh sau.
// Hệ trục: mét, Y lên, đầu xe hướng +X, gốc ở giữa hai điểm chạm đất.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MeshoptSimplifier } from "meshoptimizer";
import { BufferAttribute, BufferGeometry, CylinderGeometry, Vector3 } from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { lodFlat, M, qrMaterial } from "../lib/materials.ts";
import { cylinderZ, decal, merge, place, rod, roundedBox } from "../lib/shapes.ts";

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
  readFileSync(fileURLToPath(new URL("scooter-n05.mesh.json", DATA)), "utf8"),
) as { parts: MeshPart[] };
const bin = readFileSync(fileURLToPath(new URL("scooter-n05.mesh.bin", DATA)));

/** Tỉ lệ tam giác giữ lại khi rút gọn, theo tên chi tiết (mặc định giữ nguyên). */
const KEEP: [RegExp, number][] = [
  [/^\?\?\?\?16/, 0.14], // ba chìa khóa: lưới gốc rất dày (gần 10 nghìn tam giác mỗi chìa)
  [/^\?\?\?\?17/, 0.3],
  [/^Off road tire/, 0.27],
  [/^Brake\.step/, 0.3],
  [/^IEC320/, 0.25],
  [/^Switch_/, 0.4],
  [/^E30561/, 0.4],
  [/^Component[89]/, 0.6], // lò xo giảm xóc
  [/^Main Body|^Second Body/, 0.6],
  [/^Wheel assembly|^Drum brake-2/, 0.7],
  [/^22x7mm Bearing|^M6x16mm Screw/, 0.5],
  [/^mx grip/, 0.75],
];

/** Vật liệu theo tên chi tiết; chi tiết không khớp quy tắc nào thì báo lỗi để không lọt vật liệu mặc định. */
const MATERIAL: [RegExp, PbrMaterial][] = [
  [/^tay_lai/, M.teal], // trụ lái và ghi đông: màu nhận diện của đội xe
  [/^Khung_San/, M.ink],
  [/^NAP_GIUA/, M.grip], // tấm sàn giữa: lót cao su chống trượt
  [/^NAP_(TRUOC|DUOI)/, M.graphite],
  [/^khop_duoi/, M.graphite],
  [/^(khop_truoc|khop_gap_duoi|Khop_noi_phuoc)/, M.aluminium],
  [/^(chot_banh|Chot_lap_taynam|Bolt|Nut|Adjust Nut|Cap)/, M.chrome],
  [/^Component[89]/, M.graphite],
  [/^(Main Body|Second Body)/, M.aluminium],
  [/^Off road tire/, M.rubber],
  [/^Wheel assembly/, M.aluminium],
  [/^Drum brake/, M.graphite],
  [/^(22x7mm Bearing|M6x16mm Screw)/, M.chrome],
  [/^(E30561|0__0|Switch|IEC320|Part2)/, M.plastic],
  [/^mx grip/, M.rubber],
  [/^Brake\.step/, M.graphite],
  [/^(\?\?\?\?1[67]|o_k)/, M.chrome],
];

// Chi tiết CAD không có UV: thay bản đồ vân nhám bằng độ nhám trung bình của chính bản đồ đó, để lưới
// không phải mang UV (UV chiếu theo trục tràn khỏi [0,1] nên không lượng tử hóa được, làm GLB nặng gấp đôi).
const GRAIN: Record<string, number> = {
  "grain-soft": 0.34,
  "grain-matte": 0.62,
  brushed: 0.32,
  "rubber-grain": 0.86,
};
/**
 * Vật liệu cho chi tiết lấy từ STEP: bỏ texture (UV chiếu trục làm GLB nặng gấp đôi) và vẽ hai mặt. Lưới STEP
 * rút gọn có mặt quay ngược chiều (mép giữa các mặt hở): vẽ một mặt thì nhìn từ trên xuống sàn xe, bánh sau
 * bị thủng (trang mở đầu, nhịp 1).
 */
function cad(m: PbrMaterial): PbrMaterial {
  const { roughnessMap, normalMap, normalScale, map, ...rest } = m;
  const roughness = roughnessMap ? (GRAIN[roughnessMap.name] ?? m.roughness) : m.roughness;
  return { ...rest, name: `${m.name}-cad`, roughness, doubleSided: true };
}

function pick<T>(rules: [RegExp, T][], name: string): T | undefined {
  return rules.find(([re]) => re.test(name))?.[1];
}

/** Lưới của một chi tiết: hàn đỉnh trùng, rút gọn theo KEEP, pháp tuyến có gãy cạnh. */
function partGeometry(p: MeshPart, keepOverride?: number, error = 0.012): BufferGeometry {
  const pos = new Float32Array(bin.buffer, bin.byteOffset + p.positions[0], p.positions[1] * 3);
  const src = new Uint32Array(bin.buffer, bin.byteOffset + p.indices[0], p.indices[1]);
  // Mỗi mặt STEP được chia lưới riêng nên đỉnh trên đường biên bị nhân đôi: hàn lại trước khi rút gọn.
  const remap = MeshoptSimplifier.generatePositionRemap(pos, 3);
  let idx: Uint32Array = Uint32Array.from(src, (i) => remap[i]);
  // Chi tiết khác trên 800 tam giác giữ 65%: chênh lệch dưới 1% kích thước, mắt không thấy.
  const keep = keepOverride ?? pick(KEEP, p.name) ?? (idx.length > 2400 ? 0.65 : 1);
  if (keep < 1) {
    const target = Math.max(12, Math.floor((idx.length * keep) / 3) * 3);
    [idx] = MeshoptSimplifier.simplify(idx, pos, 3, target, error, ["Permissive"]);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(new BufferAttribute(idx, 1));
  return toCreasedNormals(g, (32 * Math.PI) / 180);
}

const center = (p: MeshPart) =>
  new Vector3((p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2);

function find(name: RegExp): MeshPart {
  const p = meta.parts.find((q) => name.test(q.name));
  if (!p) throw new Error(`Không thấy chi tiết ${name} trong scooter-n05.mesh.json`);
  return p;
}

const isWheel = (p: MeshPart) => p.path.includes("scooter wheel");
const tires = meta.parts.filter((p) => p.name.startsWith("Off road tire"));
if (tires.length !== 2) throw new Error(`Cần đúng hai lốp, thấy ${tires.length}`);
const [rearTire, frontTire] = [...tires].sort((a, b) => a.min[0] - b.min[0]);
const REAR = center(rearTire);
const FRONT = center(frontTire);
const R = (rearTire.max[1] - rearTire.min[1]) / 2;

/** Gộp các chi tiết cùng vật liệu thành một lưới (ít draw call), chuyển gốc về `origin`. */
function grouped(
  parts: MeshPart[],
  prefix: string,
  origin = new Vector3(),
  material: (m: PbrMaterial) => PbrMaterial = cad,
  keep?: (p: MeshPart) => number | undefined,
  error?: number,
): Part[] {
  const byMat = new Map<string, { m: PbrMaterial; g: BufferGeometry[] }>();
  for (const p of parts) {
    const base = pick(MATERIAL, p.name);
    if (!base) throw new Error(`Chi tiết "${p.name}" chưa có vật liệu trong bảng MATERIAL`);
    const m = material(base);
    const g = partGeometry(p, keep?.(p), error).translate(-origin.x, -origin.y, -origin.z);
    const slot = byMat.get(m.name) ?? { m, g: [] };
    slot.g.push(g);
    byMat.set(m.name, slot);
  }
  return [...byMat.values()].map(({ m, g }) => ({
    name: `${prefix}_${m.name}`,
    geometry: merge(g),
    material: m,
  }));
}

/** Hộp mạch điều khiển: trong STEP là khối hộp cạnh sắc; giữ đúng kích thước, chỉ bo cạnh cho bắt sáng. */
function controlBox(r: number, bevel: number) {
  const box = find(/^hop_mach_dk/);
  const c = center(box);
  const size = new Vector3(
    box.max[0] - box.min[0],
    box.max[1] - box.min[1],
    box.max[2] - box.min[2],
  );
  const geo = roundedBox(size.x, size.y, size.z, r, bevel).translate(c.x, c.y, c.z);
  return { box, c, size, geo };
}

export async function scooterModel(code = "N-05"): Promise<ModelSpec> {
  await MeshoptSimplifier.ready;
  const qr = await qrMaterial(code);

  const body = meta.parts.filter((p) => !isWheel(p) && !p.name.startsWith("hop_mach_dk"));
  const front = meta.parts.filter((p) => isWheel(p) && p.min[0] > 0);
  const rear = meta.parts.filter((p) => isWheel(p) && p.min[0] <= 0);

  const { box, c: bc, geo: boxGeo } = controlBox(0.01, 0.005);

  // Nhãn QR ở mặt hộp quay về phía người lái (+X), chữ UEH ở mặt bên phải (+Z).
  const qrW = 0.062;
  const qrDecal = place(
    decal(qrW, qrW / 0.7273).rotateY(Math.PI / 2),
    at(box.max[0] + 0.0012, bc.y, bc.z + 0.045),
  );
  const ueh = place(decal(0.074, 0.074 / 1.86), at(bc.x, bc.y + 0.01, box.max[2] + 0.0012));

  // Dải đèn trạng thái dọc hai mép tấm sàn giữa (nút light_strip, đỏ khi khóa, bạc hà khi mở).
  const deck = find(/^NAP_GIUA/);
  const stripLen = deck.max[0] - deck.min[0] - 0.04;
  const stripX = (deck.min[0] + deck.max[0]) / 2;
  const strip = (z: number) =>
    roundedBox(stripLen, 0.007, 0.004, 0.003, 0.0012).translate(stripX, deck.min[1] - 0.006, z);
  const stripZ = deck.max[2] + 0.0015;

  // Giá kẹp điện thoại (nút phone_mount) trên ghi đông, lệch trái để tránh cụm phanh và ổ khóa.
  const grip = find(/^mx grip/);
  const barY = (grip.min[1] + grip.max[1]) / 2;
  const barX = (grip.min[0] + grip.max[0]) / 2;
  const mountBase = cylinderZ(0.017, 0.026, 24);
  const mountArm = rod(new Vector3(0, 0.012, 0), new Vector3(-0.014, 0.055, 0), 0.007, 12);
  const cradleBack = roundedBox(0.01, 0.13, 0.078, 0.01, 0.0035)
    .rotateZ(0.45)
    .translate(-0.026, 0.09, 0);
  const cradleLip = roundedBox(0.03, 0.01, 0.074, 0.004, 0.002)
    .rotateZ(0.4)
    .translate(0.006, 0.034, 0);
  const cradleJaw = (z: number) =>
    roundedBox(0.02, 0.028, 0.008, 0.004, 0.002).rotateZ(0.45).translate(-0.034, 0.14, z);

  // Khóa bánh sau (nút wheel_lock): thân khóa cạnh càng sau, chốt nhấc 3 cm khi mở.
  const arm = find(/^khop_duoi/);
  const lockZ = arm.max[2] + 0.017;
  const lockBody = roundedBox(0.05, 0.066, 0.028, 0.012, 0.005);
  const lockPin = rod(new Vector3(0, -0.03, 0), new Vector3(0, 0.03, 0), 0.0055, 16);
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
      name: "scooter",
      extras: { code, kind: "e_scooter", source: "mophongchuyendong.step" },
      parts: [
        ...grouped(body, "body"),
        { name: "control_box", geometry: boxGeo, material: cad(M.teal) },
        { name: "ueh_decal", geometry: ueh, material: M.uehDecal },
      ],
      children: [
        {
          name: "wheel_front",
          matrix: at(FRONT.x, FRONT.y, FRONT.z),
          parts: grouped(front, "wf", FRONT),
        },
        {
          name: "wheel_rear",
          matrix: at(REAR.x, REAR.y, REAR.z),
          parts: grouped(rear, "wr", REAR),
        },
        { name: "qr_label", parts: [{ name: "qr_label_mesh", geometry: qrDecal, material: qr }] },
        {
          name: "light_strip",
          parts: [
            {
              name: "light_strip_mesh",
              geometry: merge([strip(stripZ), strip(-stripZ)]),
              material: M.lightStrip,
            },
          ],
        },
        {
          name: "phone_mount",
          matrix: at(barX + 0.012, barY + 0.012, -0.045),
          extras: { anchor: "phone" },
          parts: [
            { name: "mount_base", geometry: merge([mountBase, mountArm]), material: M.graphite },
            {
              name: "mount_cradle",
              geometry: merge([cradleBack, cradleLip, cradleJaw(0.044), cradleJaw(-0.044)]),
              material: M.plastic,
            },
          ],
        },
        {
          name: "wheel_lock",
          matrix: at(REAR.x + 0.07, REAR.y + 0.065, lockZ),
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
  return { name: "scooter-n05", roots, maxTriangles: 60_000, extras: { code, wheelRadius: R } };
}

/** Bản rút gọn cho xe ở xa (đàn xe): cùng hình học STEP, rút gọn mạnh, vật liệu phẳng, ≤ 1.500 tam giác. */
export async function scooterLod(): Promise<ModelSpec> {
  await MeshoptSimplifier.ready;
  const flat = lodFlat;
  // Chỉ giữ các khối tạo dáng; chi tiết nhỏ hơn vài cm không thấy được ở khoảng cách đàn xe.
  const shape = meta.parts.filter((p) =>
    /^(tay_lai|Khung_San|NAP_|khop_truoc|khop_duoi|Off road tire|mx grip)/.test(p.name),
  );
  const keep: [RegExp, number][] = [
    [/^Off road tire/, 0.009],
    [/^tay_lai/, 0.1],
    [/^Khung_San/, 0.06],
    [/^khop_/, 0.08],
    [/^mx grip/, 0.05],
  ];
  const parts = grouped(shape, "lod", new Vector3(), flat, (p) => pick(keep, p.name), 0.5);
  parts.push({
    name: "lod_control_box",
    geometry: controlBox(0.005, 0).geo,
    material: flat(M.teal),
  });
  return {
    name: "scooter-lod",
    maxTriangles: 1500,
    roots: [{ name: "scooter_lod", extras: { kind: "e_scooter", lod: true }, parts }],
  };
}
