// Chất đất nặn: mặt mờ, lấm tấm vết ấn và vân ngón tay, mép hơi trong như đất sáp dưới đèn. Vân tính trong shader
// theo vị trí trên mô hình nên không cần UV hay ảnh; đứng xa thì vân mờ dần để khỏi nhiễu hạt.
import type { MeshStandardMaterial } from "three";

const NOISE = /* glsl */ `
varying vec3 vClay;
float clayHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float clayNoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(clayHash(i), clayHash(i + vec3(1,0,0)), f.x), mix(clayHash(i + vec3(0,1,0)), clayHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(clayHash(i + vec3(0,0,1)), clayHash(i + vec3(1,0,1)), f.x), mix(clayHash(i + vec3(0,1,1)), clayHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// Vài chỗ có vân ngón tay: vòng xoáy cách nhau 2,6 mm, mỗi ô 6 cm nhiều nhất một vân.
float clayPrint(vec3 p) {
  vec3 c = floor(p / 0.06);
  float on = step(0.45, clayHash(c + 7.0));
  vec3 o = (c + 0.5 + 0.18 * (vec3(clayHash(c), clayHash(c + 3.0), clayHash(c + 5.0)) - 0.5)) * 0.06;
  vec3 q = p - o;
  float r = length(q * vec3(1.0, 0.72, 1.0));
  return on * smoothstep(0.021, 0.012, r) * sin((r + 0.0016 * clayNoise(p * 220.0)) * 2416.0);
}
float clayHeight(vec3 p, float fine) {
  float h = 0.0012 * clayNoise(p * 62.0) + 0.00055 * clayNoise(p * 170.0);
  if (fine > 0.01) h += fine * (0.00011 * clayPrint(p) + 0.00012 * clayNoise(p * 620.0));
  return h;
}
`;

export function makeClay(m: MeshStandardMaterial): MeshStandardMaterial {
  const out = m.clone();
  out.envMapIntensity = 0.75;
  out.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vClay;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvClay = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        diffuseColor.rgb *= 0.93 + 0.14 * clayNoise(vClay * 21.0);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          // Điểm ảnh to hơn vân thì bỏ vân.
          float px = length(fwidth(vClay));
          float far = smoothstep(0.012, 0.003, px);
          if (far > 0.01) {
            float fine = smoothstep(0.0011, 0.0004, px);
            float e = max(0.0005, px * 0.7);
            float h0 = clayHeight(vClay, fine);
            vec3 g = vec3(clayHeight(vClay + vec3(e,0,0), fine), clayHeight(vClay + vec3(0,e,0), fine), clayHeight(vClay + vec3(0,0,e), fine)) - h0;
            // Đạo hàm theo mặt mô hình đổi sang hệ của máy ảnh qua đạo hàm màn hình của vị trí.
            vec3 dx = dFdx(-vViewPosition); vec3 dy = dFdy(-vViewPosition);
            vec3 ox = dFdx(vClay); vec3 oy = dFdy(vClay);
            vec3 r1 = cross(dy, normal); vec3 r2 = cross(normal, dx);
            float det = dot(dx, r1);
            vec3 grad = sign(det) * (dot(g / e, ox) * r1 + dot(g / e, oy) * r2);
            normal = normalize(abs(det) * normal - far * 1.6 * grad);
          }
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        `{
          float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
          outgoingLight += diffuseColor.rgb * rim * 0.16;
        }
        #include <opaque_fragment>`,
      );
  };
  out.customProgramCacheKey = () => "dat-nan";
  return out;
}
