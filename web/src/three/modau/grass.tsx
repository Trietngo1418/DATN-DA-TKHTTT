// Ngọn cỏ thật dọc đường chạy của N-05. Chụp một bản đồ mặt đất từ trên xuống (chỗ nào là cỏ, cao bao nhiêu), rồi rải
// bụi cỏ lên đúng những chỗ đó, dày sát mép đường và thưa dần ra xa. Chia từng đoạn 30 m để đoạn khuất khung hình
// không phải vẽ.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  FloatType,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  Quaternion,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { at, DIR, LANE, S_START } from "./chang";
import { seeded } from "./Life";
import { GRASS_NAMES } from "./look";
import { headingAt, pointAt, ROUTE_LEN } from "./route";

/** Đường để rải cỏ dọc theo, và vùng chụp mặt đất quanh nó (m): x0, z0, rộng, sâu. */
export type GrassPath = {
  at: (s: number) => [number, number];
  head: (s: number) => readonly [number, number];
  from: number;
  to: number;
  area: readonly [number, number, number, number];
  /** Rải thêm quanh điểm đầu (bãi xe lúc mở trang). */
  round?: boolean;
};
const HOME: GrassPath = {
  at: pointAt,
  head: (s) => headingAt(s, 4),
  from: 0,
  to: ROUTE_LEN,
  area: [-72, -64, 184, 366],
  round: true,
};
/** Đại lộ xe đạp điện chạy qua, từ cổng trường tới chân cầu. */
export const AVENUE: GrassPath = (() => {
  const [a, b] = [S_START - 20, 452];
  const c = [at(a, -20), at(a, 26), at(b, -20), at(b, 26)];
  const x0 = Math.min(...c.map((p) => p[0]));
  const z0 = Math.min(...c.map((p) => p[1]));
  return {
    at: (s) => at(s, LANE),
    head: () => DIR,
    from: a,
    to: b,
    area: [
      x0,
      z0,
      Math.max(...c.map((p) => p[0])) - x0,
      Math.max(...c.map((p) => p[1])) - z0,
    ] as const,
  };
})();
const PX = 5.6;

const hidden = (o: Object3D | null): boolean => !!o && (!o.visible || hidden(o.parent));

/** Bản đồ mặt đất: 1 ở chỗ cỏ lộ ra trời, và cao độ (m). */
function survey(gl: import("three").WebGLRenderer, world: Object3D, AREA: GrassPath["area"]) {
  const w = Math.round(AREA[2] * PX);
  const h = Math.round(AREA[3] * PX);
  const mat = (grass: boolean) =>
    new ShaderMaterial({
      side: DoubleSide,
      vertexShader:
        "varying float vY; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vY = p.y; gl_Position = projectionMatrix * viewMatrix * p; }",
      fragmentShader: `varying float vY; void main() { gl_FragColor = vec4(${grass ? "1.0" : "0.0"}, vY, 0.0, 1.0); }`,
    });
  const yes = mat(true);
  const no = mat(false);
  const flat = new Scene();
  world.updateMatrixWorld(true);
  world.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || !m.visible || (m as InstancedMesh).isInstancedMesh) return;
    const x = Array.isArray(m.material) ? m.material[0] : m.material;
    if (!x || (x as ShaderMaterial).isShaderMaterial) return;
    // Lớp phủ trong suốt (vệt sáng đèn đường, vạch vùng) không che cỏ.
    if (x.transparent && !x.depthWrite) return;
    // Vệt tuyến của chương bản đồ treo trên đường, đang ẩn (vật liệu không tên).
    if (!x.name && hidden(o)) return;
    const c = new Mesh(m.geometry, GRASS_NAMES.test(x.name) ? yes : no);
    c.matrixAutoUpdate = false;
    c.matrix.copy(m.matrixWorld);
    c.frustumCulled = false;
    flat.add(c);
  });
  const cam = new OrthographicCamera(-AREA[2] / 2, AREA[2] / 2, AREA[3] / 2, -AREA[3] / 2, 1, 300);
  cam.position.set(AREA[0] + AREA[2] / 2, 200, AREA[1] + AREA[3] / 2);
  cam.up.set(0, 0, -1);
  cam.lookAt(cam.position.x, 0, cam.position.z);
  const rt = new WebGLRenderTarget(w, h, { type: FloatType });
  const keep = gl.getRenderTarget();
  gl.setRenderTarget(rt);
  gl.clear();
  gl.render(flat, cam);
  const buf = new Float32Array(w * h * 4);
  gl.readRenderTargetPixels(rt, 0, 0, w, h, buf);
  gl.setRenderTarget(keep);
  rt.dispose();
  yes.dispose();
  no.dispose();
  return (x: number, z: number): number | null => {
    const i = Math.floor((x - AREA[0]) * PX);
    const j = h - 1 - Math.floor((z - AREA[1]) * PX);
    if (i < 1 || j < 1 || i >= w - 1 || j >= h - 1) return null;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      if (buf[((j + b) * w + i + a) * 4] < 0.5) return null;
    return buf[(j * w + i) * 4 + 1];
  };
}

/** Một bụi: chín ngọn cỏ cong, gốc sẫm ngọn sáng; pháp tuyến hướng lên để cỏ ăn nắng như thảm cỏ quanh nó. */
function tuft(): BufferGeometry {
  const r = seeded(5);
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let b = 0; b < 9; b++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.09;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const f = r() * Math.PI * 2;
    const h = 0.07 + r() * 0.075;
    const bend = 0.02 + r() * 0.06;
    const w = 0.0045 + r() * 0.003;
    const base = pos.length / 3;
    for (let k = 0; k <= 2; k++) {
      const t = k / 2;
      const ww = w * (1 - t * 0.92);
      const cx = x + Math.cos(f) * bend * t * t;
      const cz = z + Math.sin(f) * bend * t * t;
      for (const s of [-1, 1]) {
        pos.push(cx - Math.sin(f) * ww * s, h * t * (1 - 0.12 * t), cz + Math.cos(f) * ww * s);
        nor.push(Math.cos(f) * 0.25 * t, 1, Math.sin(f) * 0.25 * t);
        const l = 0.55 + 0.7 * t + (b % 3) * 0.05;
        col.push(l * (0.95 + 0.12 * t), l, l * (0.92 - 0.1 * t));
      }
      if (k < 2) {
        const q = base + k * 2;
        idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

const CHUNK = 30;
/** Ngọn cỏ xa hơn chừng này (m) nhỏ hơn một điểm ảnh: khỏi vẽ. */
const FAR = 70;
const A = new Color("#4d6a30");
const B = new Color("#7a8a45");

export function RoadGrass({
  ready,
  density,
  path = HOME,
}: {
  ready: number;
  density: number;
  path?: GrassPath;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const [chunks, setChunks] = useState<InstancedMesh[]>([]);
  const wait = useRef(0);
  const geo = useMemo(tuft, []);
  const wind = useMemo(() => ({ value: 0 }), []);
  const mat = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide });
    m.name = "co";
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uT = wind;
      sh.vertexShader = `uniform float uT;\n${sh.vertexShader}`.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec2 o = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          float g = sin(uT * 1.6 + dot(o, vec2(0.6, 0.35))) + 0.5 * sin(uT * 3.9 + dot(o, vec2(2.1, 1.7)));
          transformed.xz += g * 0.09 * transformed.y * vec2(0.8, 0.5);
        }`,
      );
      // Hai mặt lá sáng như nhau (pháp tuyến không lật theo mặt nhìn).
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\nnormal = normalize(vNormal);",
      );
    };
    return m;
  }, [wind]);
  useEffect(() => {
    // Đủ ký túc xá, Cơ sở N và đoạn nối thì mới chụp mặt đất.
    if (ready >= 2 && density > 0) wait.current = 14;
  }, [ready, density]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  const built = useRef(false);
  useFrame(({ camera }, dt) => {
    for (const c of chunks) {
      const b = c.boundingSphere;
      c.visible = !b || b.center.distanceTo(camera.position) - b.radius < FAR;
    }
    wind.value += Math.min(dt, 0.1);
    if (built.current || wait.current === 0 || --wait.current > 0) return;
    built.current = true;
    const ground = survey(gl, scene, path.area);
    const start = path.at(path.from);
    const r = seeded(31);
    const m = new Matrix4();
    const q = new Quaternion();
    const p = new Vector3();
    const s = new Vector3();
    const up = new Vector3(0, 1, 0);
    const c = new Color();
    const out: InstancedMesh[] = [];
    for (let from = path.from; from < path.to; from += CHUNK) {
      const list: Matrix4[] = [];
      const tint: Color[] = [];
      const n = Math.round(15000 * density);
      for (let i = 0; i < n; i++) {
        const at0 = from + r() * CHUNK;
        const [x0, z0] = path.at(at0);
        const [hx, hz] = path.head(at0);
        // Dày ở sát đường, thưa dần tới 20 m; đoạn đầu rải thêm quanh bãi (cảnh mở trang nhìn sang cỏ sau hàng xe).
        const round = path.round && from === path.from && i % 2 === 0;
        const a = r() * Math.PI * 2;
        const d = (1.2 + 19 * r() ** 1.7) * (r() < 0.5 ? -1 : 1);
        const x = round ? start[0] + Math.cos(a) * Math.abs(d) : x0 - hz * d;
        const z = round ? start[1] + Math.sin(a) * Math.abs(d) : z0 + hx * d;
        const y = ground(x, z);
        if (y === null) continue;
        const k = 0.8 + r() * 0.7;
        q.setFromAxisAngle(up, r() * 6.283);
        list.push(
          m.compose(p.set(x, y - 0.004, z), q, s.set(k, k * (0.75 + r() * 0.6), k)).clone(),
        );
        const l = 0.85 + r() * 0.3;
        tint.push(
          c
            .copy(A)
            .lerp(B, r() * 0.9)
            .multiplyScalar(l)
            .clone(),
        );
      }
      if (!list.length) continue;
      const im = new InstancedMesh(geo, mat, list.length);
      list.forEach((x, i) => {
        im.setMatrixAt(i, x);
        im.setColorAt(i, tint[i]);
      });
      im.receiveShadow = true;
      im.computeBoundingSphere();
      out.push(im);
    }
    setChunks(out);
  });
  return (
    <>
      {chunks.map((c) => (
        <primitive key={c.uuid} object={c} />
      ))}
    </>
  );
}
