// Dải tuyến vẽ dần theo một tham số tiến độ (story 14.3): một dải phẳng bám mặt đất dọc đường (x, z), bề
// rộng tính theo điểm ảnh màn hình (đổi ra mét theo khoảng lùi của máy mỗi khung, có cận dưới bằng mét) nên
// nhìn rõ cả ở tầm 120 m lẫn tầm thành phố. Phần sau `progress` bị bỏ, đầu tuyến bo mềm. Hai lớp: viền teal
// và lõi bạc hà (như tuyến trong app).
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from "three";
import type { XZ } from "./path";
import { live } from "./store";

function stripGeometry(points: XZ[], y: number): BufferGeometry {
  const n = points.length;
  const pos = new Float32Array(n * 2 * 3);
  const nrm = new Float32Array(n * 2 * 2);
  const side = new Float32Array(n * 2);
  const along = new Float32Array(n * 2);
  let total = 0;
  const acc: number[] = [0];
  for (let i = 1; i < n; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    acc.push(total);
  }
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    const tx = b[0] - a[0];
    const tz = b[1] - a[1];
    const tl = Math.hypot(tx, tz) || 1;
    let nx = -tz / tl;
    let nz = tx / tl;
    // Góc nối: kéo dài theo phân giác (giới hạn ở góc nhọn).
    if (i > 0 && i < n - 1) {
      const p = points[i - 1];
      const q = points[i];
      const sl = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const k = 1 / Math.max(0.45, nx * (-(q[1] - p[1]) / sl) + nz * ((q[0] - p[0]) / sl));
      nx *= k;
      nz *= k;
    }
    for (let s = 0; s < 2; s++) {
      const j = i * 2 + s;
      pos.set([points[i][0], y, points[i][1]], j * 3);
      nrm.set([nx, nz], j * 2);
      side[j] = s ? 1 : -1;
      along[j] = total > 0 ? acc[i] / total : 0;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("offsetDir", new BufferAttribute(nrm, 2));
  g.setAttribute("side", new BufferAttribute(side, 1));
  g.setAttribute("along", new BufferAttribute(along, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function stripMaterial(color: string): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uColor: { value: new Color(color) },
        uHalf: { value: 1 },
        uProgress: { value: 1 },
        uOpacity: { value: 1 },
        uLength: { value: 1 },
      },
    ]),
    vertexShader: /* glsl */ `
      attribute vec2 offsetDir;
      attribute float side;
      attribute float along;
      uniform float uHalf;
      varying float vAlong;
      varying float vSide;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position + vec3(offsetDir.x, 0.0, offsetDir.y) * side * uHalf;
        vAlong = along;
        vSide = side;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uProgress;
      uniform float uOpacity;
      uniform float uLength;
      uniform float uHalf;
      varying float vAlong;
      varying float vSide;
      #include <fog_pars_fragment>
      void main() {
        if (vAlong > uProgress) discard;
        // Đầu tuyến bo mềm theo chiều dài một nửa bề rộng; mép dải mịn để không răng cưa.
        float head = clamp((uProgress - vAlong) * uLength / max(uHalf, 1e-3), 0.0, 1.0);
        float edge = 1.0 - smoothstep(0.82, 1.0, abs(vSide));
        gl_FragColor = vec4(uColor, uOpacity * edge * smoothstep(0.0, 1.0, head));
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/**
 * Dải tuyến. `progress` (0–1) và `opacity` đọc mỗi khung qua hàm, để nơi dùng nối thẳng vào tiến độ cuộn mà
 * không vẽ lại React. `px` là bề rộng lõi tính bằng điểm ảnh, `minM` là cận dưới bằng mét.
 */
export function RouteStrip({
  points,
  y = 0.08,
  px = 4,
  minM = 0.7,
  progress,
  opacity,
  core = "#d1ffca",
  edge = "#005f69",
  overAlt = Number.POSITIVE_INFINITY,
}: {
  points: XZ[];
  y?: number;
  px?: number;
  minM?: number;
  progress: () => number;
  opacity: () => number;
  core?: string;
  edge?: string;
  /** Máy cao hơn mức này (m) thì dải vẽ đè lên nhà (nhìn từ trên cao, nhà cao tầng quanh A, B che đứt dải). */
  overAlt?: number;
}) {
  const geometry = useMemo(() => stripGeometry(points, y), [points, y]);
  const length = useMemo(() => {
    let l = 0;
    for (let i = 1; i < points.length; i++)
      l += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    return l;
  }, [points]);
  const mats = useMemo(
    () => ({ edge: stripMaterial(edge), core: stripMaterial(core) }),
    [edge, core],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      mats.edge.dispose();
      mats.core.dispose();
    },
    [geometry, mats],
  );
  useFrame(() => {
    // Mét mỗi điểm ảnh tại điểm nhìn của máy.
    const mPerPx = live.frameH / Math.max(1, live.h);
    const half = Math.max(minM, px * mPerPx) / 2;
    const p = progress();
    const o = opacity();
    mats.core.uniforms.uHalf.value = half;
    mats.edge.uniforms.uHalf.value = half * 1.7;
    const over = live.alt > overAlt;
    for (const m of [mats.core, mats.edge]) {
      m.depthTest = !over;
      m.uniforms.uProgress.value = p;
      m.uniforms.uOpacity.value = o;
      m.uniforms.uLength.value = length;
      m.visible = o > 0.002 && p > 0.0005;
    }
  });
  return (
    <>
      <mesh geometry={geometry} material={mats.edge} renderOrder={4} frustumCulled={false} />
      <mesh geometry={geometry} material={mats.core} renderOrder={5} frustumCulled={false} />
    </>
  );
}
