// Chuyển động nền của trang mở đầu (story 14.11, mức đời sống 1 của EXPERIENCE.md): lá rơi, cây lay theo gió (bóng
// lá lay theo), mặt rạch gợn, xe của đội chạy theo làn qua cầu. Không có người. Tắt hết khi người xem bật giảm
// chuyển động (`prefers-reduced-motion`): cảnh đứng yên như ảnh chụp.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Color,
  DataTexture,
  DoubleSide,
  InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  MeshDepthMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  RGBADepthPacking,
  RGBAFormat,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { LECH_3_7 } from "../../../../tools/models/src/campus/plan";
import { linkRoadY, ROAD_N, ROAD_S } from "../../../../tools/models/src/ktx/canal";
import { live } from "./live";
import { n05RideS, RIDE_TOTAL, S_BRIDGE_IN } from "./ride";
import type { Pose } from "./Vehicles";

/** Người xem có bật giảm chuyển động không (theo dõi cả khi đổi lúc đang mở trang). */
export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduce(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduce;
}

/** Số giả ngẫu nhiên tất định (mulberry32): mỗi lần mở trang lá rơi giống nhau, ảnh chụp so được. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- Gió trên tán cây

/** Lưới tán lá của campus-n, ktx, lienket (tên nút trong GLB). */
const FOLIAGE =
  /^(tree_leaves|tree_core|palm_fronds|link_tree_leaves|link_tree_core|link_palm_fronds|ktx_palm_fronds|flower_bush)/;

const WIND_VERTEX = /* glsl */ `
#ifdef USE_INSTANCING
  vec2 windAt = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
#else
  vec2 windAt = vec2(modelMatrix[3][0], modelMatrix[3][2]);
#endif
  float windH = max(transformed.y, 0.0);
  float windPh = uWindTime * 1.1 + dot(windAt, vec2(0.37, 0.21));
  transformed.x += (sin(windPh) * 0.012 + sin(uWindTime * 3.7 + transformed.z * 2.3) * 0.004) * windH;
  transformed.z += cos(windPh * 0.83) * 0.009 * windH;
`;

function windify(mat: Material, time: { value: number }): void {
  mat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uWindTime = time;
    shader.vertexShader = `uniform float uWindTime;\n${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>\n${WIND_VERTEX}`,
    );
  };
  // Khóa biến thể shader riêng để không dùng chung chương trình đã biên dịch của vật liệu không có gió.
  mat.customProgramCacheKey = () => "modau-wind";
}

/**
 * Tán lá lay theo gió: chép vật liệu tán lá của cây trong `root` (không động vào vật liệu của GLB trong bộ nhớ đệm
 * mà giám sát 3D và app dùng chung), thêm độ lệch đỉnh theo chiều cao, và vật liệu đổ bóng cùng độ lệch để bóng
 * lá trên sân lay theo. Trả về đồng hồ gió để `useFrame` tăng.
 */
export function addWind(root: Object3D, time: { value: number }): void {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || !FOLIAGE.test(o.name)) return;
    const src = Array.isArray(m.material) ? m.material[0] : m.material;
    const mat = src.clone();
    windify(mat, time);
    m.material = mat;
    const std = src as MeshStandardMaterial;
    const depth = new MeshDepthMaterial({
      depthPacking: RGBADepthPacking,
      map: std.map ?? null,
      alphaTest: std.alphaTest || 0,
      side: std.side,
    });
    windify(depth, time);
    m.customDepthMaterial = depth;
  });
}

export function Wind({ time }: { time: { value: number } }) {
  useFrame((_, dt) => {
    time.value += Math.min(dt, 0.1);
  });
  return null;
}

// ---------------------------------------------------------------- Lá rơi

/** Vùng lá rơi: tâm (x, z), nửa rộng, nửa dài (m), đỉnh tán và mặt đất (y). */
export type LeafZone = { x: number; z: number; hx: number; hz: number; top: number; floor: number };

const LEAF_COLORS = ["#5f7d3a", "#6f8a3c", "#8a8d3e", "#b49a4a", "#9b6b34"].map(
  (c) => new Color(c),
);

type Leaf = { p: Vector3; v: number; ph: number; spin: Vector3; zone: number };

export function FallingLeaves({
  zones,
  count = 140,
}: {
  zones: readonly LeafZone[];
  count?: number;
}) {
  const mesh = useMemo(() => {
    const g = new PlaneGeometry(0.07, 0.11, 1, 2);
    // Gập nhẹ theo gân lá giữa.
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.abs(pos.getX(i)) * 0.35);
    g.computeVertexNormals();
    const m = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.85 });
    const im = new InstancedMesh(g, m, count);
    im.castShadow = true;
    im.frustumCulled = false;
    return im;
  }, [count]);
  const leaves = useRef<Leaf[]>([]);
  const rand = useMemo(() => seeded(1411), []);
  useEffect(() => {
    const r = seeded(2026);
    leaves.current = Array.from({ length: count }, (_, i) => {
      const zone = i % zones.length;
      const z = zones[zone];
      return {
        p: new Vector3(
          z.x + (r() * 2 - 1) * z.hx,
          z.floor + r() * (z.top - z.floor),
          z.z + (r() * 2 - 1) * z.hz,
        ),
        v: 0.35 + r() * 0.45,
        ph: r() * Math.PI * 2,
        spin: new Vector3(r() * 3, r() * 2, r() * 3),
        zone,
      };
    });
    leaves.current.forEach((_, i) => {
      mesh.setColorAt(i, LEAF_COLORS[i % LEAF_COLORS.length]);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return () => {
      // InstancedMesh.dispose không giải phóng hình và vật liệu của nó.
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    };
  }, [mesh, count, zones]);
  const m4 = useMemo(() => new Matrix4(), []);
  const q = useMemo(() => new Quaternion(), []);
  const e = useMemo(() => new Vector3(), []);
  const one = useMemo(() => new Vector3(1, 1, 1), []);
  useFrame(({ clock }, dt0) => {
    const dt = Math.min(dt0, 0.1);
    const t = clock.getElapsedTime();
    leaves.current.forEach((l, i) => {
      const z = zones[l.zone];
      l.p.y -= l.v * dt;
      l.p.x += Math.sin(t * 1.3 + l.ph) * 0.35 * dt;
      l.p.z += Math.cos(t * 0.9 + l.ph) * 0.25 * dt + 0.12 * dt;
      if (l.p.y < z.floor) {
        l.p.set(z.x + (rand() * 2 - 1) * z.hx, z.top, z.z + (rand() * 2 - 1) * z.hz);
      }
      e.set(t * l.spin.x + l.ph, t * l.spin.y, t * l.spin.z + l.ph);
      q.setFromAxisAngle(e.clone().normalize(), e.length());
      mesh.setMatrixAt(i, m4.compose(l.p, q, one));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

// ---------------------------------------------------------------- Mặt nước gợn

/** Bản đồ pháp tuyến sóng lăn tăn, lặp liền (tổng các sóng sin có số sóng nguyên), dựng lúc chạy. */
export function rippleNormalMap(size = 128): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const waves = [
    [3, 1, 0.0],
    [-2, 4, 1.7],
    [5, -3, 0.6],
    [1, 6, 2.4],
    [-7, 2, 4.1],
  ];
  const h = (u: number, v: number) =>
    waves.reduce(
      (a, [kx, ky, ph]) => a + Math.sin(2 * Math.PI * (kx * u + ky * v) + ph) / Math.hypot(kx, ky),
      0,
    );
  const d = 1 / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const dx = (h(u + d, v) - h(u - d, v)) * 0.6;
      const dy = (h(u, v + d) - h(u, v - d)) * 0.6;
      const n = new Vector3(-dx, -dy, 1).normalize();
      const i = (y * size + x) * 4;
      data[i] = (n.x * 0.5 + 0.5) * 255;
      data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  const tex = new DataTexture(data, size, size, RGBAFormat);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------- Xe chạy theo làn

/** Tim đường nhựa từ đường bao KTX qua cầu lên phía tây nam N1, ở khung hiện tại (lienket.ts viết ở khung cũ). */
const ROAD = [...ROAD_S, ...ROAD_N].map(
  ([x, z]) => [x + LECH_3_7[0], z + LECH_3_7[1]] as [number, number],
);
const roadY = (x: number, z: number) => linkRoadY(x - LECH_3_7[0], z - LECH_3_7[1]);

type Lane = { pts: [number, number][]; cum: number[]; len: number };

/** Làn bên phải theo chiều đi (đi bên phải), lệch tim đường `offset` mét. */
export function laneOf(pts: readonly [number, number][], offset: number): Lane {
  const out: [number, number][] = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    // Bên phải của hướng (dx, dz) trong hệ x đông, z nam: (−dz, dx).
    return [p[0] + (-dz / l) * offset, p[1] + (dx / l) * offset];
  });
  const cum = [0];
  for (let i = 1; i < out.length; i++)
    cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, cum, len: cum[cum.length - 1] };
}

/** Vị trí và hướng (góc quanh trục y, mô hình hướng +X) ở quãng `s` mét dọc làn. */
export function along(lane: Lane, s: number): { x: number; z: number; yaw: number } {
  const d = Math.max(0, Math.min(lane.len, s));
  let i = 1;
  while (i < lane.cum.length - 1 && lane.cum[i] < d) i++;
  const a = lane.pts[i - 1];
  const b = lane.pts[i];
  const f = (d - lane.cum[i - 1]) / (lane.cum[i] - lane.cum[i - 1] || 1);
  return {
    x: a[0] + (b[0] - a[0]) * f,
    z: a[1] + (b[1] - a[1]) * f,
    yaw: Math.atan2(-(b[1] - a[1]), b[0] - a[0]),
  };
}

const SOUTH = laneOf([...ROAD].reverse(), 1.75);

/** Quãng (m) dọc làn ngược chiều của điểm gần (x, z) nhất. */
function laneS(lane: Lane, x: number, z: number): number {
  let best = 0;
  let bd = Number.POSITIVE_INFINITY;
  for (let i = 1; i < lane.pts.length; i++) {
    const [ax, az] = lane.pts[i - 1];
    const [bx, bz] = lane.pts[i];
    const vx = bx - ax;
    const vz = bz - az;
    const l2 = vx * vx + vz * vz || 1;
    const k = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
    const d = Math.hypot(ax + vx * k - x, az + vz * k - z);
    if (d < bd) {
      bd = d;
      best = lane.cum[i - 1] + Math.sqrt(l2) * k;
    }
  }
  return best;
}

/** Xe đạp ngược chiều (EXPERIENCE chương 3: "một xe đạp của đội xe chạy ngược chiều"): ở đầu cầu nó cách máy chừng
 * 60 m (làn bên kia, z hiện tại 170), chạy bằng 0,8 tốc độ N-05 nên hai xe gặp nhau giữa cầu. Vị trí theo quãng
 * N-05 đã đi (tiến độ cuộn), không theo đồng hồ: cuộn ngược thì chạy ngược, giảm chuyển động vẫn đứng đúng chỗ. Chỉ
 * hiện khi N-05 đang chạy. */
const BIKE_AT_BRIDGE = laneS(SOUTH, -45.75 + LECH_3_7[0], 215 + LECH_3_7[1]);
const BIKE_PACE = 0.8;

/** Xe chạy: bộ tư thế cho `LodVehicles` và hàm dời xe mỗi khung theo `live.u`. */
export function useTraffic(): { poses: Pose[]; step: (t: number) => void } {
  return useMemo(() => {
    const poses: Pose[] = [{ type: 2, matrix: new Matrix4() }];
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const p = new Vector3();
    const s = new Vector3();
    const step = () => {
      const hero = n05RideS(live.u);
      const riding = hero > 0.01 && hero < RIDE_TOTAL - 0.01;
      const d = BIKE_AT_BRIDGE + (hero - S_BRIDGE_IN) * BIKE_PACE;
      const a = along(SOUTH, d);
      const fade = riding ? Math.min(1, d / 3, (SOUTH.len - d) / 3) : 0;
      p.set(a.x, roadY(a.x, a.z) + 0.02, a.z);
      q.setFromAxisAngle(up, a.yaw);
      s.setScalar(Math.max(0.001, fade));
      poses[0].matrix.compose(p, q, s);
    };
    step();
    return { poses, step };
  }, []);
}
