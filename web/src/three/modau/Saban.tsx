// Vạch Vùng hoạt động của scooter điện và đoạn đầu tuyến xe đạp điện, hiện ở đỉnh cú cẩu (chương 5c). Đổi theo `live.u` trong
// useFrame, không render lại React.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  type Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
} from "three";
import catalog from "../../../../tools/models/data/catalog-n.json";
import { geoToScene } from "../geo";
import { exitDrawn, zoneOpacity } from "./chang";
import { live } from "./live";
import { EBIKE_PATH, type Path, type XZ } from "./sabanGeo";

/* ---------- vạch Vùng hoạt động ---------- */

/** Ranh Cơ sở N theo dữ liệu nạp (story 3.7: nối qua cầu sang khu đất KTX), khung cảnh. */
const ZONE: XZ[] = catalog.boundary.map(([lon, lat]) => {
  const p = geoToScene(lon, lat);
  return [p.x, p.z] as XZ;
});

function norm(x: number, z: number): [number, number] {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
}

/** Dải phẳng dọc vòng kín, từ độ lệch `o0` tới `o1` m theo pháp tuyến hướng vào trong; alpha `a0` → `a1`. */
function ribbon(
  ring: XZ[],
  y: number,
  o0: number,
  o1: number,
  a0: number,
  a1: number,
): BufferGeometry {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++)
    area += ring[i][0] * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * ring[i][1];
  const sgn = area > 0 ? 1 : -1;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = ring[i];
    const a = ring[(i - 1 + n) % n];
    const b = ring[(i + 1) % n];
    const n1 = norm(-(p[1] - a[1]) * sgn, (p[0] - a[0]) * sgn);
    const n2 = norm(-(b[1] - p[1]) * sgn, (b[0] - p[0]) * sgn);
    const m = norm(n1[0] + n2[0], n1[1] + n2[1]);
    const k = Math.min(2, 1 / Math.max(0.5, m[0] * n1[0] + m[1] * n1[1]));
    for (const [o, al] of [
      [o0, a0],
      [o1, a1],
    ]) {
      pos.push(p[0] + m[0] * o * k, y, p[1] + m[1] * o * k);
      col.push(1, 1, 1, al);
    }
    const j = (i + 1) % n;
    idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

/** Vạch bạc hà sáng (vượt 1 để nổi qua tone mapping như bản thử). */
const ZONE_LINE: [number, number, number] = [0.55, 1.75, 0.62];

/** Vạch Vùng hoạt động ở thang 150 m: viền liền dán mặt đất, quầng hắt vào trong; đoạn bị cây che vẫn hiện mờ. */
function ZoneLine() {
  const geos = useMemo(
    () => ({ core: ribbon(ZONE, 1.0, -1.1, 1.1, 1, 1), glow: ribbon(ZONE, 0.9, 1.1, 12, 0.42, 0) }),
    [],
  );
  useEffect(
    () => () => {
      geos.core.dispose();
      geos.glow.dispose();
    },
    [geos],
  );
  const group = useRef<Group>(null);
  const mats = useRef<(MeshBasicMaterial | null)[]>([]);
  useFrame(() => {
    const o = zoneOpacity(live.u);
    if (group.current) group.current.visible = o > 0.01;
    const base = [1, 1, 0.28];
    mats.current.forEach((m, i) => {
      if (m) m.opacity = o * base[i];
    });
  });
  return (
    <group ref={group} visible={false}>
      <mesh geometry={geos.glow} renderOrder={4}>
        <meshBasicMaterial
          ref={(m) => {
            mats.current[0] = m;
          }}
          color={ZONE_LINE}
          vertexColors
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={geos.core} renderOrder={5}>
        <meshBasicMaterial
          ref={(m) => {
            mats.current[1] = m;
          }}
          color={ZONE_LINE}
          transparent
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={geos.core} renderOrder={6}>
        <meshBasicMaterial
          ref={(m) => {
            mats.current[2] = m;
          }}
          color={ZONE_LINE}
          transparent
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/* ---------- tuyến, xe, nhà dọc tuyến ---------- */

/** Dải phẳng theo nét (miter giới hạn), nửa rộng `half`. */
function stripGeometry(line: readonly XZ[], half: number): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const nz = (b[0] - a[0]) / l;
    const y = 0;
    pos.push(
      line[i][0] + nx * half,
      y,
      line[i][1] + nz * half,
      line[i][0] - nx * half,
      y,
      line[i][1] - nz * half,
    );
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

const TEAL = new Color("#0b7f88");

/** Một tuyến: lõi và quầng cùng màu; vẽ tới tỉ lệ `drawn` bằng drawRange (không dựng lại hình). */
type Line = { core: Mesh; halo: Mesh; segs: number };

function makeLine(path: Path, half: number, color: Color): Line {
  const pts = path.pts;
  const mk = (h: number, y: number, halo: boolean): Mesh => {
    const g = stripGeometry(pts, h);
    const m = new Mesh(g, basic(color, halo));
    m.position.y = y;
    m.renderOrder = halo ? 7 : 8;
    m.frustumCulled = false;
    return m;
  };
  return { core: mk(half, 1.45, false), halo: mk(half * 1.9, 1.3, true), segs: pts.length - 1 };
}

function basic(color: Color, halo: boolean): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    transparent: halo,
    opacity: halo ? 0.2 : 1,
    depthWrite: !halo,
  });
}

function disposeLine(l: Line | null) {
  if (!l) return;
  for (const m of [l.core, l.halo]) {
    m.geometry.dispose();
    (m.material as Material).dispose();
  }
}

/** Chương 5c: đoạn đầu tuyến xe đạp điện, dẹt sát mặt nổi (cùng nét lõi, quầng như tuyến trên sa bàn). */
function ExitLine() {
  const line = useMemo(() => makeLine(EBIKE_PATH, 1.4, TEAL), []);
  const group = useRef<Group>(null);
  useEffect(() => () => disposeLine(line), [line]);
  useFrame(() => {
    const t = exitDrawn(live.u);
    const g = group.current;
    if (!g) return;
    g.visible = t > 0.001;
    if (!g.visible) return;
    const n = Math.round(line.segs * t) * 6;
    line.core.geometry.setDrawRange(0, n);
    line.halo.geometry.setDrawRange(0, n);
  });
  return (
    <group ref={group} position-y={0.3} visible={false}>
      <primitive object={line.halo} />
      <primitive object={line.core} />
    </group>
  );
}

/** Lớp vẽ trên khuôn viên ở đỉnh cú cẩu. */
export function CraneLines() {
  return (
    <>
      <ZoneLine />
      <ExitLine />
    </>
  );
}
