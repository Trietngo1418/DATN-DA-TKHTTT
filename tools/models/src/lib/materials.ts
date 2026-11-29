// Bộ vật liệu dùng chung cho mọi xe, để ba Loại xe đứng cạnh nhau có cùng mức hoàn thiện.
// Màu lấy từ tokens.css; vân nhám tự sinh để sơn, nhựa, nhôm không phẳng lì.
import type { PbrMaterial } from "../gltf.ts";
import { token } from "../tokens.ts";
import { chain, grainRoughness, qrLabel, spokes, treadNormal, wordDecal } from "./textures.ts";

const grainSoft = grainRoughness("grain-soft", { base: 0.34, amp: 0.05, metal: 0, seed: 11 });
const grainMatte = grainRoughness("grain-matte", { base: 0.62, amp: 0.08, metal: 0, seed: 23 });
const brushed = grainRoughness("brushed", { base: 0.32, amp: 0.1, metal: 1, seed: 37, streak: 12 });
const rubberGrain = grainRoughness("rubber-grain", { base: 0.86, amp: 0.06, metal: 0, seed: 41 });

/** Sơn thân xe có lớp phủ bóng (clearcoat), màu theo token. */
export function paint(name: string, tokenName: string, clearcoat = 1): PbrMaterial {
  return {
    name,
    color: token(tokenName),
    roughness: 1,
    metalness: 0.12,
    roughnessMap: grainSoft,
    clearcoat,
    clearcoatRoughness: 0.06,
  };
}

export const M = {
  teal: paint("paint-teal", "vehicle-teal"),
  ink: paint("paint-ink", "ink", 0.7),
  graphite: paint("paint-graphite", "ink-secondary", 0.6),
  aluminium: {
    name: "aluminium-brushed",
    color: token("line"),
    roughness: 1,
    metalness: 1,
    roughnessMap: brushed,
  } satisfies PbrMaterial,
  chrome: {
    name: "chrome",
    color: token("card"),
    roughness: 0.12,
    metalness: 1,
  } satisfies PbrMaterial,
  rubber: {
    name: "rubber",
    color: token("ink"),
    roughness: 1,
    metalness: 0,
    roughnessMap: rubberGrain,
  } satisfies PbrMaterial,
  tire: {
    name: "tire",
    color: token("ink"),
    roughness: 1,
    metalness: 0,
    roughnessMap: rubberGrain,
    normalMap: treadNormal("tread-normal"),
    normalScale: 0.9,
  } satisfies PbrMaterial,
  plastic: {
    name: "plastic-matte",
    color: token("ink-secondary"),
    roughness: 1,
    metalness: 0,
    roughnessMap: grainMatte,
  } satisfies PbrMaterial,
  plasticLight: {
    name: "plastic-light",
    color: token("mist"),
    roughness: 1,
    metalness: 0,
    roughnessMap: grainMatte,
  } satisfies PbrMaterial,
  grip: {
    name: "grip-pad",
    color: token("ink-secondary"),
    roughness: 1,
    metalness: 0,
    roughnessMap: rubberGrain,
  } satisfies PbrMaterial,
  lens: {
    name: "lens",
    color: token("card"),
    roughness: 0.05,
    metalness: 0,
    emissive: token("card"),
    emissiveStrength: 2.5,
  } satisfies PbrMaterial,
  tailLight: {
    name: "tail-light",
    color: token("danger"),
    roughness: 0.2,
    metalness: 0,
    emissive: token("danger"),
    emissiveStrength: 2,
  } satisfies PbrMaterial,
  /** Dải đèn trạng thái: đỏ khi khóa; trang mở đầu đổi màu phát sáng sang bạc hà khi mở khóa. */
  lightStrip: {
    name: "light-strip",
    color: token("danger"),
    roughness: 0.25,
    metalness: 0,
    emissive: token("danger"),
    emissiveStrength: 3,
  } satisfies PbrMaterial,
  uehDecal: {
    name: "decal-ueh",
    color: token("card"),
    roughness: 0.4,
    metalness: 0,
    map: wordDecal("tex-ueh", "UEH", token("card"), 256),
    transparent: true,
  } satisfies PbrMaterial,
  spokes: {
    name: "spokes",
    color: token("card"),
    roughness: 0.25,
    metalness: 1,
    map: spokes("tex-spokes", token("line")),
    transparent: true,
    doubleSided: true,
  } satisfies PbrMaterial,
  chain: {
    name: "chain",
    color: token("card"),
    roughness: 0.35,
    metalness: 1,
    map: chain("tex-chain", token("ink-tertiary")),
    transparent: true,
    doubleSided: true,
  } satisfies PbrMaterial,
};

/**
 * Vật liệu phẳng cho bản rút gọn (xe ở xa): giữ màu và độ kim loại, bỏ mọi texture, để GLB rút gọn nhẹ
 * và cả đàn xe dùng chung ít vật liệu.
 */
export function lodFlat(m: PbrMaterial): PbrMaterial {
  return {
    name: `${m.name}-lod`,
    color: m.color,
    roughness: 0.6,
    metalness: m.metalness > 0.5 ? 0.6 : 0,
    ...(m.doubleSided ? { doubleSided: true } : {}),
  };
}

/** Nhãn QR trên hộp pin, vẽ cho đúng mã xe. */
export async function qrMaterial(code: string): Promise<PbrMaterial> {
  return {
    name: `qr-label-${code}`,
    color: token("card"),
    roughness: 0.55,
    metalness: 0,
    map: await qrLabel(`tex-qr-${code}`, `UEH-XE:${code}`, code, token("ink"), token("card")),
    transparent: true,
  };
}
