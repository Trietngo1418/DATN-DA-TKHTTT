// Sa bàn chương 6 (bản thử cổng b): ghép GLB sa bàn (tools/models/src/ktx/saban.ts) vào cảnh.
// - "dao": bốn đảo đất cắt tròn (N, chỗ qua kênh, B, A) xếp gần nhau trên mặt bàn, mép đất nhiều lớp; mọi vật
//   liệu trong đảo bị cắt tròn đúng mép bằng shader (không cắt được bằng mặt phẳng).
// - "tuyen": dải phố liền dọc tuyến ở tọa độ thật, nền đất phẳng tan vào sương.
// - "lai" (bản C, lai A và B): dải phố liền của bản B đặt trên nền bản đồ in phẳng (saban-nen) phủ kín mặt bàn;
//   N, B, A nhô lên thành bệ cao LAI_H có taluy đất (đảo của bản A đặt đúng vị trí thật); tuyến leo taluy lên bệ.
// Tuyến vẽ thành dải teal viền trắng như tuyến trong app; đoạn qua khe giữa hai đảo vẽ đứt.
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import {
  BufferGeometry,
  CylinderGeometry,
  type DirectionalLight,
  Float32BufferAttribute,
  type Group,
  Group as GroupCtor,
  type Material,
  type Mesh,
  type Object3D,
  Vector2,
  Vector3,
} from "three";
import { loadModel } from "@/three/models";
import { sunDirection } from "@/three/scene/Daylight";
import { BIKE_LINE, EBIKE_LINE, ISLANDS, type IslandName, LAI_H, LAI_ISLES, LAI_SLOPE, LAYOUT, laiLift, type RouteRun, routeRuns, type XZ } from "./saban-geo";

export { LAI_H };

/** Độ sâu mép đất của đảo (m). */
export const SKIRT = 18;

const CLIPPABLE = new Set(["MeshStandardMaterial", "MeshPhysicalMaterial", "MeshBasicMaterial", "MeshLambertMaterial"]);
/** Cắt tròn mọi vật liệu dưới `root`: bỏ điểm ảnh có hình chiếu ngang cách tâm `c` quá `r` (hệ cảnh). */
export function clipTo(root: Object3D, c: XZ, r: number): void {
  const center = new Vector2(c[0], c[1]);
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const patch = (mat: Material): Material => {
      if (!CLIPPABLE.has(mat.type)) return mat;
      const x = mat.clone();
      x.onBeforeCompile = (sh) => {
        sh.uniforms.uClipC = { value: center };
        sh.uniforms.uClipR = { value: r };
        sh.vertexShader = `varying vec3 vClipW;\n${sh.vertexShader.replace(
          "#include <project_vertex>",
          "#include <project_vertex>\n  vClipW = (inverse(viewMatrix) * mvPosition).xyz;",
        )}`;
        sh.fragmentShader = `varying vec3 vClipW;\nuniform vec2 uClipC;\nuniform float uClipR;\n${sh.fragmentShader.replace(
          "void main() {",
          "void main() {\n  if (length(vClipW.xz - uClipC) > uClipR) discard;",
        )}`;
      };
      x.customProgramCacheKey = () => "clip-tron";
      return x;
    };
    m.material = Array.isArray(m.material) ? m.material.map(patch) : patch(m.material);
  });
}

/** Khoét tròn: bỏ điểm ảnh nằm trong bất kỳ vòng nào (tâm x, z, bán kính) — dải phố và nền dưới các bệ. */
export function clipOut(root: Object3D, rings: [number, number, number][]): void {
  const u = rings.map(([x, z, r]) => new Vector3(x, z, r));
  const n = u.length;
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const patch = (mat: Material): Material => {
      if (!CLIPPABLE.has(mat.type)) return mat;
      const x = mat.clone();
      x.onBeforeCompile = (sh) => {
        sh.uniforms.uHoles = { value: u };
        sh.vertexShader = `varying vec3 vClipW;\n${sh.vertexShader.replace(
          "#include <project_vertex>",
          "#include <project_vertex>\n  vClipW = (inverse(viewMatrix) * mvPosition).xyz;",
        )}`;
        sh.fragmentShader = `varying vec3 vClipW;\nuniform vec3 uHoles[${n}];\n${sh.fragmentShader.replace(
          "void main() {",
          `void main() {\n  for (int i = 0; i < ${n}; i++) { if (length(vClipW.xz - uHoles[i].xy) < uHoles[i].z) discard; }`,
        )}`;
      };
      x.customProgramCacheKey = () => `clip-khoet-${n}`;
      return x;
    };
    m.material = Array.isArray(m.material) ? m.material.map(patch) : patch(m.material);
  });
}

/** Taluy của bệ bản lai: nón cụt hở từ mặt bệ (bán kính r) xuống mặt bàn (r + LAI_SLOPE), màu theo lớp đất. */
function slopeGeometry(r: number): BufferGeometry {
  const g = new CylinderGeometry(r, r + LAI_SLOPE, LAI_H, 200, 8, true);
  const pos = g.getAttribute("position");
  const col: number[] = [];
  // Như mép đảo bản A: vạch sáng ở mép trên, lớp mặt sẫm, đất nâu ấm, đáy sẫm hơn.
  const bands: [number, [number, number, number]][] = [
    [0.04, [0.92, 0.9, 0.85]],
    [0.14, [0.36, 0.35, 0.3]],
    [0.55, [0.47, 0.4, 0.33]],
    [0.82, [0.4, 0.35, 0.3]],
    [1.01, [0.33, 0.29, 0.25]],
  ];
  for (let i = 0; i < pos.count; i++) {
    const t = 0.5 - pos.getY(i) / LAI_H;
    const c = (bands.find(([e]) => t <= e) ?? bands[bands.length - 1])[1];
    col.push(c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2);
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  return g;
}
function Plinth({ at, r }: { at: XZ; r: number }) {
  const slope = useMemo(() => slopeGeometry(r), [r]);
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh rotation-x={-Math.PI / 2} position-y={LAI_H - 0.3} receiveShadow>
        <circleGeometry args={[r, 200]} />
        <meshStandardMaterial color="#cfc6b2" roughness={1} />
      </mesh>
      <mesh geometry={slope} position-y={LAI_H / 2 - 0.05} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={1} />
      </mesh>
    </group>
  );
}

/** Mép đất của đảo: trụ hở, màu theo lớp (lớp mặt sẫm, đất nâu ấm, đáy sẫm hơn), một vạch sáng ở mép trên. */
function skirtGeometry(r: number): BufferGeometry {
  const g = new CylinderGeometry(r, r * 0.992, SKIRT, 200, 8, true);
  const pos = g.getAttribute("position");
  const col: number[] = [];
  const bands: [number, [number, number, number]][] = [
    [0.025, [0.9, 0.88, 0.83]],
    [0.09, [0.36, 0.35, 0.3]],
    [0.45, [0.45, 0.39, 0.33]],
    [0.75, [0.39, 0.34, 0.29]],
    [1.01, [0.31, 0.27, 0.23]],
  ];
  for (let i = 0; i < pos.count; i++) {
    const t = 0.5 - pos.getY(i) / SKIRT; // 0 ở mép trên, 1 ở đáy
    const c = (bands.find(([e]) => t <= e) ?? bands[bands.length - 1])[1];
    col.push(c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2);
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  return g;
}

function IslandBase({ at, r }: { at: XZ; r: number }) {
  const skirt = useMemo(() => skirtGeometry(r), [r]);
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.3} receiveShadow>
        <circleGeometry args={[r, 200]} />
        <meshStandardMaterial color="#cfc6b2" roughness={1} />
      </mesh>
      <mesh geometry={skirt} position-y={-SKIRT / 2 - 0.05} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={1} />
      </mesh>
    </group>
  );
}

/** Ghép GLB sa bàn. `onLoad` gọi một lần khi xong (để cờ chụp ảnh chờ). */
export function SabanWorld({ mode, onLoad }: { mode: "dao" | "tuyen" | "lai"; onLoad: () => void }) {
  const [root, setRoot] = useState<Group | null>(null);
  useEffect(() => {
    let alive = true;
    if (mode === "lai") {
      Promise.all(["/models/thu/saban-tuyen.glb", "/models/thu/saban-nen.glb", "/models/thu/saban-dao.glb"].map((u) => loadModel(u))).then(([tuyen, nen, dao]) => {
        if (!alive) return;
        const holes = LAI_ISLES.map((n) => [ISLANDS[n].c[0], ISLANDS[n].c[1], ISLANDS[n].r + LAI_SLOPE] as [number, number, number]);
        const t = tuyen.scene.clone();
        const f = nen.scene.clone();
        const d = dao.scene.clone();
        for (const s of [t, f, d])
          s.traverse((o) => {
            const m = o as Mesh;
            if (!m.isMesh) return;
            m.castShadow = !/landuse|water|road|mark|walk|park/.test(o.name);
            m.receiveShadow = true;
          });
        clipOut(t, holes);
        clipOut(f, holes);
        for (const name of Object.keys(ISLANDS) as IslandName[]) {
          const node = d.getObjectByName(name);
          if (!node) continue;
          if (!LAI_ISLES.includes(name)) {
            node.visible = false;
            continue;
          }
          const c = ISLANDS[name].c;
          node.position.set(c[0], LAI_H, c[1]);
          clipTo(node, c, ISLANDS[name].r);
        }
        const g = new GroupCtor();
        g.add(t, f, d);
        setRoot(g);
      });
      return () => {
        alive = false;
      };
    }
    loadModel(mode === "dao" ? "/models/thu/saban-dao.glb" : "/models/thu/saban-tuyen.glb").then((gltf) => {
      if (!alive) return;
      const s = gltf.scene.clone();
      s.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        m.castShadow = !/landuse|water|road|mark|walk/.test(o.name);
        m.receiveShadow = true;
      });
      if (mode === "dao") {
        for (const name of Object.keys(ISLANDS) as IslandName[]) {
          const node = s.getObjectByName(name);
          if (!node) continue;
          const L = LAYOUT[name];
          node.position.set(L[0], 0, L[1]);
          clipTo(node, L, ISLANDS[name].r);
        }
      }
      setRoot(s);
    });
    return () => {
      alive = false;
    };
  }, [mode]);
  useEffect(() => {
    if (root) onLoad();
  }, [root, onLoad]);
  return (
    <>
      {mode === "dao" ? (
        <>
          {(Object.keys(ISLANDS) as IslandName[]).map((n) => (
            <IslandBase key={n} at={LAYOUT[n]} r={ISLANDS[n].r} />
          ))}
          <mesh rotation-x={-Math.PI / 2} position-y={-SKIRT - 0.2} receiveShadow>
            <planeGeometry args={[30000, 30000]} />
            <meshStandardMaterial color="#e6e0d3" roughness={1} />
          </mesh>
        </>
      ) : mode === "lai" ? (
        <>
          {LAI_ISLES.map((n) => (
            <Plinth key={n} at={ISLANDS[n].c} r={ISLANDS[n].r} />
          ))}
          <mesh rotation-x={-Math.PI / 2} position-y={-0.3} receiveShadow>
            <planeGeometry args={[40000, 40000]} />
            <meshStandardMaterial color="#e4ddcf" roughness={1} />
          </mesh>
        </>
      ) : (
        <mesh rotation-x={-Math.PI / 2} position-y={-0.3} receiveShadow>
          <planeGeometry args={[40000, 40000]} />
          <meshStandardMaterial color="#cfc6b2" roughness={1} />
        </mesh>
      )}
      {root ? <primitive object={root} /> : null}
    </>
  );
}

/** Dải phẳng theo nét (miter giới hạn), độ cao y (cộng độ nâng `lift` nếu có), nửa rộng `half`. */
function stripGeometry(line: XZ[], half: number, y0: number, lift?: (x: number, z: number) => number): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const nz = (b[0] - a[0]) / l;
    const y = y0 + (lift ? lift(line[i][0], line[i][1]) : 0);
    pos.push(line[i][0] + nx * half, y, line[i][1] + nz * half, line[i][0] - nx * half, y, line[i][1] - nz * half);
    if (i > 0) {
      const q = (i - 1) * 2;
      idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
function dashes(line: XZ[], dash: number, gap: number): XZ[][] {
  const out: XZ[][] = [];
  const [a, b] = [line[0], line[line.length - 1]];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let s = 0; s < L; s += dash + gap) {
    const e = Math.min(L, s + dash);
    out.push([
      [a[0] + ((b[0] - a[0]) * s) / L, a[1] + ((b[1] - a[1]) * s) / L],
      [a[0] + ((b[0] - a[0]) * e) / L, a[1] + ((b[1] - a[1]) * e) / L],
    ]);
  }
  return out;
}
function cut(runs: RouteRun[], t: number): RouteRun[] {
  if (t >= 1) return runs;
  const total = runs.reduce((s, r) => s + len(r.pts), 0);
  let left = total * t;
  const out: RouteRun[] = [];
  for (const r of runs) {
    const l = len(r.pts);
    if (left >= l) {
      out.push(r);
      left -= l;
      continue;
    }
    const pts: XZ[] = [r.pts[0]];
    let acc = 0;
    for (let i = 1; i < r.pts.length; i++) {
      const d = Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
      if (acc + d >= left) {
        const k = (left - acc) / d;
        pts.push([r.pts[i - 1][0] + (r.pts[i][0] - r.pts[i - 1][0]) * k, r.pts[i - 1][1] + (r.pts[i][1] - r.pts[i - 1][1]) * k]);
        break;
      }
      acc += d;
      pts.push(r.pts[i]);
    }
    if (pts.length > 1) out.push({ ...r, pts });
    break;
  }
  return out;
}
function len(p: XZ[]): number {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return s;
}

const TEAL = "#0b7f88";
const BIKE_INK = "#2b3440";

/** Tuyến gợi ý trên sa bàn: xe đạp điện N → B (teal), xe đạp B → A (mực), đã vẽ tới tỉ lệ `drawn`. */
/** Dời đường gấp khúc sang ngang `d` m (pháp tuyến bên phải chiều đi): hai tuyến chung đoạn đi song song. */
function offsetLine(pts: [number, number][], d: number): [number, number][] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / L) * d, p[1] + ((b[0] - a[0]) / L) * d] as [number, number];
  });
}

export function RouteLine({ mode, drawn, bike, half, brake }: { mode: "dao" | "tuyen" | "lai"; drawn: number; bike: boolean; half: number; brake?: [number, number] }) {
  const geos = useMemo(() => {
    const out: { g: BufferGeometry; color: string; y: number; halo?: boolean }[] = [];
    const lift = mode === "lai" ? laiLift : undefined;
    const m = mode === "lai" ? "tuyen" : mode;
    const add = (runs: RouteRun[], color: string, shift = 0) => {
      for (const r of runs) {
        const pts = shift ? offsetLine(r.pts, shift) : r.pts;
        const parts = r.gap ? dashes(pts, half * 5, half * 3.5) : [pts];
        for (const p of parts) {
          // Sửa sau soát lượt hai: bỏ viền trắng nổi như dải phân cách; quầng cùng màu trong mờ quanh nét lõi.
          out.push({ g: stripGeometry(p, half * 1.9, 1.3, lift), color, y: 0, halo: true });
          out.push({ g: stripGeometry(p, half, 1.45, lift), color, y: 0 });
        }
      }
    };
    add(cut(routeRuns(EBIKE_LINE, m), drawn), TEAL);
    // Tuyến xe đạp B → A chung đoạn đầu với tuyến tới B: dời sang ngang một bề rộng tuyến để tuyến tới không bị che.
    if (bike) add(routeRuns(BIKE_LINE, m), BIKE_INK, half * 3.2);
    return out;
  }, [mode, drawn, bike, half]);
  return (
    <>
      {geos.map((x, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: danh sách cố định theo bộ đặt sẵn
        <mesh key={i} geometry={x.g} renderOrder={x.halo ? 7 : 8}>
          <meshBasicMaterial
            color={x.color}
            toneMapped={false}
            polygonOffset
            polygonOffsetFactor={-2}
            transparent={x.halo}
            opacity={x.halo ? 0.2 : 1}
            depthWrite={!x.halo}
          />
        </mesh>
      ))}
      {brake ? (
        // Dấu phanh gấp: chấm hổ phách viền trắng nằm trên tuyến (FR-52, điểm lái trừ một lần).
        <group position={[brake[0], 1.6 + (mode === "lai" ? laiLift(brake[0], brake[1]) : 0), brake[1]]} rotation-x={-Math.PI / 2} renderOrder={9}>
          <mesh>
            <circleGeometry args={[Math.max(half * 1.6, 6.5), 40]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} depthTest={false} />
          </mesh>
          <mesh position-z={0.05}>
            <circleGeometry args={[Math.max(half * 1.1, 4.4), 40]} />
            <meshBasicMaterial color="#e08a1e" toneMapped={false} depthTest={false} />
          </mesh>
        </group>
      ) : null}
    </>
  );
}

/** Vùng bóng đổ của nắng cho tầm sa bàn: dời đèn, nới khung bóng (Daylight dùng chung không sửa). */
export function ShadowTune({ azimuth, elevation, focus, extent, depth }: { azimuth: number; elevation: number; focus: [number, number, number]; extent: number; depth: number }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const t = window.setTimeout(() => {
      const dir = sunDirection(azimuth, elevation);
      scene.traverse((o) => {
        const l = o as DirectionalLight;
        if (!l.isDirectionalLight || !l.castShadow) return;
        l.position.copy(new Vector3(...focus).addScaledVector(dir, depth));
        l.target.position.set(...focus);
        l.target.updateMatrixWorld();
        const c = l.shadow.camera;
        c.left = c.bottom = -extent;
        c.right = c.top = extent;
        c.near = Math.max(1, depth - extent * 1.6);
        c.far = depth + extent * 1.6;
        c.updateProjectionMatrix();
        l.shadow.needsUpdate = true;
      });
    }, 50);
    return () => window.clearTimeout(t);
  }, [scene, azimuth, elevation, focus, extent, depth]);
  return null;
}
