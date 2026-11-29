// Chấm loại xe trong cảnh 3D (story 14.3): tròn teal là scooter điện, tam giác mực là xe đạp điện, vuông xám là
// xe đạp (cùng mã hình với chấm trên bản đồ 2D, `lib/vehicleDot.ts`). Vẽ bằng điểm (point sprite) nên luôn quay
// về phía máy; hình vẽ bằng hàm khoảng cách trong shader, có viền trắng. Cỡ theo khoảng cách như bản thử v4:
// clamp(0,32 · tiêu cự px / độ sâu, 11, 34) · DPR, chấm nhấn to gấp 1,6.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BufferAttribute, BufferGeometry, Color, ShaderMaterial } from "three";
import type { DotType } from "./screens";

/** Ngoài ba Loại xe: chấm xám thoi (cơ sở UEH khác) và tròn (KTX) của mạng lưới UEH, không tên. */
export type MarkType = DotType | "campus" | "dorm";
export type Dot = {
  x: number;
  y: number;
  z: number;
  type: MarkType;
  accent?: boolean;
  scale?: number;
};

const SHAPE: Record<MarkType, number> = { e_scooter: 0, e_bike: 1, bike: 2, campus: 3, dorm: 0 };
const FILL: Record<MarkType, string> = {
  e_scooter: "#005f69",
  e_bike: "#0d0d0c",
  bike: "#5e5e5e",
  campus: "#8a8a88",
  dorm: "#8a8a88",
};

export function TypeDots({
  dots,
  opacity,
  animate,
}: {
  dots: Dot[];
  opacity: () => number;
  /** Cập nhật vị trí mỗi khung (chấm chạy theo tuyến); trả true khi có đổi. */
  animate?: (positions: Float32Array) => boolean;
}) {
  const dpr = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const pos = new Float32Array(dots.length * 3);
    const col = new Float32Array(dots.length * 3);
    const shape = new Float32Array(dots.length);
    const scale = new Float32Array(dots.length);
    const c = new Color();
    dots.forEach((d, i) => {
      pos.set([d.x, d.y, d.z], i * 3);
      c.set(FILL[d.type]).convertSRGBToLinear();
      col.set([c.r, c.g, c.b], i * 3);
      shape[i] = SHAPE[d.type];
      scale[i] = d.scale ?? (d.accent ? 1.6 : 1);
    });
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("color", new BufferAttribute(col, 3));
    g.setAttribute("shape", new BufferAttribute(shape, 1));
    g.setAttribute("scale", new BufferAttribute(scale, 1));
    g.computeBoundingSphere();
    return g;
  }, [dots]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: { uFocal: { value: 1000 }, uDpr: { value: 1 }, uOpacity: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec3 color;
          attribute float shape;
          attribute float scale;
          uniform float uFocal;
          uniform float uDpr;
          varying vec3 vColor;
          varying float vShape;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            float depth = max(-mv.z, 0.01);
            gl_PointSize = clamp(0.32 * uFocal / depth, 11.0, 34.0) * uDpr * scale;
            vColor = color;
            vShape = shape;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          varying vec3 vColor;
          varying float vShape;
          float sdTri(vec2 p) {
            // Tam giác đều đỉnh hướng lên (gl_PointCoord: y xuống).
            p.y = -p.y + 0.12;
            const float k = sqrt(3.0);
            p.x = abs(p.x) - 0.82;
            p.y = p.y + 0.82 / k;
            if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
            p.x -= clamp(p.x, -1.64, 0.0);
            return -length(p) * sign(p.y);
          }
          void main() {
            vec2 p = gl_PointCoord * 2.0 - 1.0;
            float d;
            if (vShape < 0.5) d = length(p) - 0.78;
            else if (vShape < 1.5) d = sdTri(p);
            else if (vShape < 2.5) { vec2 q = abs(p) - vec2(0.64); d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.08; }
            else d = (abs(p.x) + abs(p.y)) * 0.7071 - 0.62;
            float aa = fwidth(d) * 1.2;
            float body = 1.0 - smoothstep(-aa, aa, d);
            float ring = 1.0 - smoothstep(-aa, aa, d - 0.2);
            if (ring < 0.01) discard;
            vec3 col = mix(vec3(0.98, 0.98, 0.976), vColor, body);
            gl_FragColor = vec4(col, ring * uOpacity);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(({ camera, size }) => {
    const proj = camera.projectionMatrix.elements;
    material.uniforms.uFocal.value = (proj[5] * size.height) / 2;
    material.uniforms.uDpr.value = dpr;
    const o = opacity();
    material.uniforms.uOpacity.value = o;
    material.visible = o > 0.002;
    if (animate && o > 0.002) {
      const attr = geometry.getAttribute("position") as BufferAttribute;
      if (animate(attr.array as Float32Array)) attr.needsUpdate = true;
    }
  });
  return <points geometry={geometry} material={material} renderOrder={8} frustumCulled={false} />;
}
