// Mặt đất của cả trang mở đầu là ảnh vệ tinh thật (Esri World Imagery, ghép bằng `tools/models/ve_tinh.py`): ruộng, ao,
// kênh, phố quanh Cơ sở N rồi ra tận B, A là một mặt liền, không đổi cảnh giữa đường. Ba lớp độ nét trộn trong một
// shader: cả vùng, hành lang N – B – A, quanh Cơ sở N. Chừa ô của đoạn nối cho lòng rạch.
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  Color,
  ImageBitmapLoader,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector2,
  Vector4,
} from "three";
import type { GroundRect } from "@/three/scene/FarFields";
import { at, DIR, RIVER } from "./chang";
import dat from "./dat.json";

type Layer = "vung" | "tuyen" | "n";
/** Chương đã tải tới đâu thì tải lớp nào: quanh Cơ sở N trước, cả vùng khi sắp lên cao. */
const LAYERS: readonly { name: Layer; from: number }[] = [
  { name: "n", from: 1 },
  { name: "vung", from: 2 },
  { name: "tuyen", from: 3 },
];
/** Màu đất khi ảnh chưa tới hoặc ngoài vùng ảnh. */
const BARE = new Color("#5d6f45");
/** Mặt đất nằm thấp hơn sân khuôn viên (m). */
export const EARTH_Y = -0.3;

/** Biến shader của ảnh mặt đất, dùng chung cho mặt đất, mái nhà phố và cỏ khuôn viên nhìn từ trên cao. */
const U: Record<string, { value: unknown }> = {
  uHole: { value: new Vector4(0, 0, 0, 0) },
  uBare: { value: BARE },
  // Lòng sông của chặng N → B (`chang.ts`): gốc và hướng của trục đường, hai mép bờ theo s; tắt khi mép bằng 0.
  uRivA: { value: new Vector4(...at(0, 0), ...DIR) },
  uRivS: { value: new Vector2(0, 0) },
};
/** Khoét mặt đất ở lòng sông khi phim trường đang hiện. */
export function cutRiver(on: boolean): void {
  (U.uRivS.value as Vector2).set(on ? RIVER[0] : 0, on ? RIVER[1] : 0);
}
for (const { name } of LAYERS) {
  const [x0, z0, x1, z1] = dat[name].box;
  U[`t_${name}`] = { value: null };
  U[`on_${name}`] = { value: 0 };
  U[`b_${name}`] = { value: new Vector4(x0, z0, x1 - x0, z1 - z0) };
}
export const EARTH_UNIFORMS: Readonly<Record<string, { value: unknown }>> = U;

const layer = (n: Layer, feather: string) => `
    {
      vec2 q = (p - b_${n}.xy) / b_${n}.zw;
      vec2 e = min(q, 1.0 - q) * b_${n}.zw;
      float w = on_${n} * clamp(min(e.x, e.y) / ${feather}, 0.0, 1.0);
      g = mix(g, texture2D(t_${n}, vec2(q.x, 1.0 - q.y)).rgb, w);
    }`;
/** Hàm GLSL `earthAt(vec2 xz)`: màu mặt đất (tuyến tính) tại điểm cảnh. Ảnh vệ tinh chụp trưa, tương phản gắt: nâng
 * vùng tối, bớt rực để hợp với nắng của cảnh. */
export const EARTH_GLSL = `
  uniform vec3 uBare;
  ${LAYERS.map(({ name: n }) => `uniform sampler2D t_${n}; uniform float on_${n}; uniform vec4 b_${n};`).join("\n  ")}
  vec3 earthAt(vec2 p) {
    vec3 g = uBare;
    ${layer("vung", "2500.0")}
    ${layer("tuyen", "900.0")}
    ${layer("n", "140.0")}
    g = pow(g, vec3(0.74)) * 0.92;
    return mix(vec3(dot(g, vec3(0.3, 0.6, 0.1))), g, 0.86);
  }
`;

export function Earth({ ready, hole }: { ready: number; hole?: GroundRect }) {
  const gl = useThree((s) => s.gl);
  const mat = useMemo(() => {
    const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.name = "dat";
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = `varying vec3 vE;\n${sh.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvE = (modelMatrix * vec4(transformed, 1.0)).xyz;",
      )}`;
      sh.fragmentShader =
        `varying vec3 vE;\nuniform vec4 uHole;\nuniform vec4 uRivA;\nuniform vec2 uRivS;\n${EARTH_GLSL}${sh.fragmentShader}`
          .replace(
            "void main() {",
            "void main() {\n  if (all(greaterThan(vE.xz, uHole.xy)) && all(lessThan(vE.xz, uHole.zw))) discard;\n  { vec2 q = vE.xz - uRivA.xy; float s = dot(q, uRivA.zw); if (s > uRivS.x && s < uRivS.y && abs(q.y * uRivA.z - q.x * uRivA.w) < 900.0) discard; }",
          )
          .replace(
            "#include <color_fragment>",
            "#include <color_fragment>\ndiffuseColor.rgb = earthAt(vE.xz);",
          );
    };
    return m;
  }, []);
  useEffect(() => () => mat.dispose(), [mat]);
  useEffect(() => {
    if (hole) (U.uHole.value as Vector4).set(...hole);
  }, [hole]);
  useEffect(() => {
    for (const { name, from } of LAYERS) {
      if (ready < from || U[`on_${name}`].value === 1 || U[`${name}_req`]) continue;
      U[`${name}_req`] = { value: 1 };
      // Giải mã ngoài luồng chính: ảnh 3–12 triệu điểm mà giải mã lúc đưa lên card thì phim khựng gần 0,2 giây.
      new ImageBitmapLoader()
        .setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" })
        .loadAsync(`/modau/dat-${name}.webp`)
        .then((bmp) => {
          const t = new CanvasTexture(bmp);
          t.flipY = false;
          t.colorSpace = SRGBColorSpace;
          t.minFilter = LinearMipmapLinearFilter;
          t.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
          gl.initTexture(t);
          U[`t_${name}`].value = t;
          U[`on_${name}`].value = 1;
        })
        .catch((e: unknown) => console.error(`Không tải được ảnh mặt đất ${name}`, e));
    }
  }, [ready, gl]);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={EARTH_Y} receiveShadow material={mat}>
      <planeGeometry args={[60000, 60000]} />
    </mesh>
  );
}
