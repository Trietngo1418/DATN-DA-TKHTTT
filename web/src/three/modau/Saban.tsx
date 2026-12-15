// Phố quanh Cơ sở N trong cú cẩu và sa bàn chương 6 của trang mở đầu mới (story 14.15), theo bản thử cổng b
// (`routes/dev/thu/Saban.tsx`, `ThuChuong.tsx`). Mọi thứ đổi theo `live.u` trong useFrame, không render lại React:
// - cú cẩu 5 → 5c: mặt nổi A–B–N (relief-abn) mọc từ mép khuôn viên ra xa, ruộng xa lui dần; vạch Vùng hoạt động
//   của scooter điện hiện quanh ranh Cơ sở N (nối qua cầu sang KTX, story 3.7);
// - rời đỉnh cú cẩu: sa bàn bản C thay mặt nổi; bệ N, B, A mọc lên (mặt bàn lún xuống −LAI_H), tuyến N → B vẽ dần;
// - chương 6: xe đạp điện (phóng 6 lần như quân cờ, không người lái theo mức 1) chạy đúng tuyến, dấu phanh gấp
//   trước B, tuyến xe đạp B → A.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  type MeshStandardMaterial,
  type Object3D,
  RGBADepthPacking,
  Shape,
  ShapeGeometry,
  Path as ShapePath,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { loadModel } from "@/three/models";
import type { GroundRect } from "@/three/scene/FarFields";
import catalog from "../../../../tools/models/data/catalog-n.json";
import { geoToScene } from "../geo";
import { chapterOf, modelUrl } from "./assets";
import { live } from "./live";
import {
  along,
  BIKE_PATH,
  BRAKE_T,
  bikeDrawn,
  EBIKE_PATH,
  exitDrawn,
  ISLE_NAMES,
  ISLES,
  LAI_H,
  LAI_SLOPE,
  lift01,
  offsetLine,
  type Path,
  plinthHeight,
  revealRadius,
  riderT,
  riderVisible,
  routeDrawn,
  U_SWAP,
  type XZ,
  zoneOpacity,
} from "./sabanGeo";

/* ---------- cắt tròn bằng shader ---------- */

const CLIPPABLE = new Set([
  "MeshStandardMaterial",
  "MeshPhysicalMaterial",
  "MeshBasicMaterial",
  "MeshLambertMaterial",
  "MeshDepthMaterial",
]);

/** Bán kính phố đang hiện quanh Cơ sở N (cú cẩu): mặt nổi chỉ vẽ trong vòng, ruộng xa chỉ vẽ ngoài vòng. */
export const REVEAL = { c: new Vector2(...ISLES.dao_n.c), r: { value: 1e6 } };

/**
 * Chép vật liệu (vật liệu của GLB dùng chung bộ nhớ đệm với trang khác) và chèn phép bỏ điểm ảnh theo khoảng cách
 * ngang tới tâm `c`: `keep` "in" giữ phần trong bán kính `r`, "out" giữ phần ngoài; `holes` khoét thêm các vòng,
 * `box` khoét một ô chữ nhật.
 */
function patch(
  mat: Material,
  opts: {
    c?: Vector2;
    r?: { value: number };
    keep?: "in" | "out";
    holes?: Vector3[];
    /** Ô chữ nhật bỏ trống (x0, z0, x1, z1). */
    box?: { value: Vector4 };
  },
): Material {
  if (!CLIPPABLE.has(mat.type)) return mat;
  const x = mat.clone();
  const n = opts.holes?.length ?? 0;
  x.onBeforeCompile = (sh) => {
    sh.uniforms.uClipC = { value: opts.c ?? new Vector2() };
    sh.uniforms.uClipR = opts.r ?? { value: 1e9 };
    if (n) sh.uniforms.uHoles = { value: opts.holes };
    if (opts.box) sh.uniforms.uBox = opts.box;
    sh.vertexShader = `varying vec3 vClipW;\n${sh.vertexShader.replace(
      "#include <project_vertex>",
      // Tọa độ thế giới tính thẳng từ ma trận vật (không nghịch đảo ma trận nhìn ở mỗi đỉnh: nặng trên điện thoại).
      `#include <project_vertex>
  vec4 clipW = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    clipW = batchingMatrix * clipW;
  #endif
  #ifdef USE_INSTANCING
    clipW = instanceMatrix * clipW;
  #endif
  vClipW = (modelMatrix * clipW).xyz;`,
    )}`;
    const test = opts.keep === "out" ? "<" : ">";
    const box = opts.box
      ? "if (all(greaterThan(vClipW.xz, uBox.xy)) && all(lessThan(vClipW.xz, uBox.zw))) discard;\n"
      : "";
    const holes = n
      ? `for (int i = 0; i < ${n}; i++) { if (length(vClipW.xz - uHoles[i].xy) < uHoles[i].z) discard; }\n`
      : "";
    sh.fragmentShader = `varying vec3 vClipW;\nuniform vec2 uClipC;\nuniform float uClipR;\n${n ? `uniform vec3 uHoles[${n}];\n` : ""}${opts.box ? "uniform vec4 uBox;\n" : ""}${sh.fragmentShader.replace(
      "void main() {",
      `void main() {\n  if (length(vClipW.xz - uClipC) ${test} uClipR) discard;\n  ${holes}${box}`,
    )}`;
  };
  x.customProgramCacheKey = () => `md-clip-${opts.keep ?? "in"}-${n}${opts.box ? "-box" : ""}`;
  return x;
}

function patchAll(root: Object3D, opts: Parameters<typeof patch>[1]) {
  // Lượt vẽ bóng dùng vật liệu chiều sâu riêng: không cắt theo thì nhà đã bị cắt khỏi hình vẫn đổ bóng xuống mặt
  // bệ, thành những mảng xám không có vật nào ở trên.
  const depth = patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), opts);
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.customDepthMaterial = depth;
    m.material = Array.isArray(m.material)
      ? m.material.map((x) => patch(x, opts))
      : patch(m.material, opts);
  });
}

/** Ruộng xa (FarFields): bỏ phần trong bán kính phố đang hiện. Gọi một lần với lưới của FarFields. */
export function clipFields(mesh: Mesh) {
  const mat = mesh.material as Material;
  if (mat.userData.mdReveal) return;
  const x = patch(mat, { c: REVEAL.c, r: REVEAL.r, keep: "out" });
  x.userData.mdReveal = true;
  mesh.material = x;
}

/* ---------- phố trong cú cẩu ---------- */

const S5B = 0.675;

/**
 * Màu đất, nước, công viên của mặt nổi khi nó nối tiếp khuôn viên: mặt nổi vốn là bản đồ xám của trang cũ, để nguyên
 * thì đồng cỏ các chương trước hóa thành mảng xám ngay sau lưng N1. Cùng sắc với `saban.ts` (sb-open, sb-water).
 */
const RELIEF_TINT: Record<string, string> = {
  "relief-ground": "#a8bf8c",
  "relief-park": "#8fae66",
  "relief-water": "#4f9aa0",
  // Đại lộ chạy tiếp ra ngoài khuôn viên phải là mặt nhựa như đoạn trong khuôn viên, không phải vệt trắng.
  "relief-road-major": "#6b6870",
  "relief-road-minor": "#b4b0a6",
};
/** Ô lòng rạch của đoạn nối (như lỗ của ruộng xa): mặt nổi nằm cao hơn mặt nước nên phải chừa ra. */
const LINK_HOLE = { value: new Vector4() };

/** Mặt nổi A–B–N quanh khuôn viên trong cú cẩu (bản thử 5-cau), mọc theo `REVEAL`. */
function CityReveal({ ready, hole }: { ready: number; hole?: GroundRect }) {
  useEffect(() => {
    if (hole) LINK_HOLE.value.set(...hole);
  }, [hole]);
  const [root, setRoot] = useState<Group | null>(null);
  const due = ready >= chapterOf("relief-abn.glb");
  useEffect(() => {
    if (!due) return;
    let alive = true;
    loadModel(modelUrl("relief-abn.glb"))
      .then((g) => {
        if (!alive) return;
        const s = g.scene.clone();
        s.position.y = -0.15;
        s.traverse((o) => {
          o.castShadow = false;
          o.receiveShadow = false;
        });
        patchAll(s, { c: REVEAL.c, r: REVEAL.r, keep: "in", box: LINK_HOLE });
        s.traverse((o) => {
          const x = (o as Mesh).material as MeshStandardMaterial | undefined;
          const tint = x?.name ? RELIEF_TINT[x.name] : undefined;
          if (x && tint) x.color.set(tint);
        });
        s.visible = false;
        setRoot(s);
      })
      .catch((e: unknown) => console.error("Không tải được relief-abn.glb", e));
    return () => {
      alive = false;
    };
  }, [due]);
  useFrame(() => {
    const u = live.u;
    REVEAL.r.value = u < S5B ? 0 : u >= U_SWAP ? 1e6 : revealRadius(u);
    if (root) root.visible = u >= S5B && u < U_SWAP;
  });
  return root ? <primitive object={root} /> : null;
}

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

/* ---------- sa bàn ---------- */

/** Taluy của bệ: nón cụt hở từ mặt bệ (bán kính r) xuống mặt bàn (r + LAI_SLOPE), cao LAI_H, màu theo lớp đất. */
function slopeGeometry(r: number): BufferGeometry {
  const g = new CylinderGeometry(r, r + LAI_SLOPE, LAI_H, 200, 8, true);
  const pos = g.getAttribute("position");
  const col: number[] = [];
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

/** Mặt bệ: hình tròn nằm trong mặt phẳng XY (trước khi xoay nằm xuống), chừa ô `hole` (khung cảnh) cho lòng rạch. */
function topGeometry(isle: { c: XZ; plinth: number }, hole?: GroundRect): ShapeGeometry {
  const s = new Shape().absarc(0, 0, isle.plinth, 0, Math.PI * 2, false);
  if (hole) {
    const [x0, z0, x1, z1] = hole;
    const [cx, cz] = isle.c;
    s.holes.push(
      new ShapePath()
        .moveTo(x0 - cx, cz - z0)
        .lineTo(x0 - cx, cz - z1)
        .lineTo(x1 - cx, cz - z1)
        .lineTo(x1 - cx, cz - z0)
        .closePath(),
    );
  }
  return new ShapeGeometry(s, 100);
}

/** Dải phẳng theo nét (miter giới hạn), y = độ nâng bệ (0–LAI_H) dưới nét, nửa rộng `half`. */
function stripGeometry(line: readonly XZ[], half: number): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const nz = (b[0] - a[0]) / l;
    const y = LAI_H * lift01(line[i][0], line[i][1]);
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

/** Độ lệch xe đạp điện sang phải nét tuyến (m): khung đã duyệt cho xe chạy ngay trên vạch (soát 14.15). */
const RIDER_SIDE = 0;

const TEAL = new Color("#0b7f88");
const BIKE_INK = new Color("#2b3440");
const BRAKE = new Color("#e08a1e");
const RING = new Color("#fdfdfc");

/** Một tuyến: lõi và quầng cùng màu; vẽ tới tỉ lệ `drawn` bằng drawRange (không dựng lại hình). */
type Line = { core: Mesh; halo: Mesh; segs: number };

function makeLine(path: Path, half: number, color: Color, shift: number): Line {
  const pts = shift ? offsetLine(path.pts, shift) : path.pts;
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

/** Nửa bề rộng tuyến theo tầm nhìn (m): giữ nét chừng 4–6 px ở mọi tầm (bản thử: 14 m ở 7 km, 0,8 m khi bám xe). */
function halfFor(dist: number): number {
  const h = Math.max(0.8, dist * 0.0019);
  return 0.8 * 1.25 ** Math.round(Math.log(h / 0.8) / Math.log(1.25));
}

/** Sa bàn bản C cùng tuyến, xe và dấu phanh; hiện từ lúc rời đỉnh cú cẩu. */
/** Cỡ xe đạp điện trên sa bàn; khổ dọc to hơn vì máy bám xa hơn (soát 14.15: xe chừng 60 px, khung duyệt 75 px). */
const RIDER_SCALE = { wide: 6, tall: 7.5 };

function SabanLai({
  ready,
  onFields,
  portrait,
  hole,
}: {
  ready: number;
  onFields: (on: boolean) => void;
  portrait: boolean;
  hole?: GroundRect;
}) {
  const camera = useThree((s) => s.camera);
  const [root, setRoot] = useState<Group | null>(null);
  const [rider, setRider] = useState<Group | null>(null);
  const due = ready >= chapterOf("saban-dao.glb");
  const isles = useRef<Object3D[]>([]);
  useEffect(() => {
    if (!due) return;
    let alive = true;
    Promise.all(
      ["saban-tuyen.glb", "saban-nen.glb", "saban-dao.glb", "ebike-mid.glb"].map((f) =>
        loadModel(modelUrl(f)),
      ),
    )
      .then(([tuyen, nen, dao, eb]) => {
        if (!alive) return;
        const holes = ISLE_NAMES.map(
          (n) => new Vector3(ISLES[n].c[0], ISLES[n].c[1], ISLES[n].plinth + LAI_SLOPE),
        );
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
        patchAll(t, { holes });
        patchAll(f, { holes });
        // Đảo của saban-dao: phần phố quanh tâm đảo (tọa độ lấy tâm làm gốc); chỗ qua kênh không dùng ở bản C.
        const found: Object3D[] = [];
        for (const name of ["dao_n", "dao_kenh", "dao_b", "dao_a"]) {
          const node = d.getObjectByName(name);
          if (!node) continue;
          const isle = ISLES[name as keyof typeof ISLES];
          if (!isle) {
            node.visible = false;
            continue;
          }
          node.position.set(isle.c[0], 0, isle.c[1]);
          patchAll(node, { c: new Vector2(...isle.c), r: { value: isle.r }, keep: "in" });
          found.push(node);
        }
        isles.current = found;
        const g = new Group();
        g.add(t, f, d);
        g.visible = false;
        setRoot(g);
        const r = new Group();
        const e = eb.scene.clone();
        e.scale.setScalar(RIDER_SCALE.wide);
        e.traverse((o) => {
          o.castShadow = true;
        });
        r.add(e);
        r.visible = false;
        setRider(r);
      })
      .catch((e: unknown) => console.error("Không tải được sa bàn", e));
    return () => {
      alive = false;
    };
  }, [due]);

  const table = useRef<Group>(null);
  const board = useRef<Mesh>(null);
  const slopes = useRef<(Mesh | null)[]>([]);
  const tops = useRef<(Mesh | null)[]>([]);
  const slopeGeos = useMemo(() => ISLE_NAMES.map((n) => slopeGeometry(ISLES[n].plinth)), []);
  const topGeos = useMemo(
    () => ISLE_NAMES.map((n) => topGeometry(ISLES[n], n === "dao_n" ? hole : undefined)),
    [hole],
  );
  useEffect(
    () => () => {
      for (const g of slopeGeos) g.dispose();
    },
    [slopeGeos],
  );
  useEffect(
    () => () => {
      for (const g of topGeos) g.dispose();
    },
    [topGeos],
  );

  // Tuyến dựng lại khi bề rộng đổi bậc (tầm nhìn đổi nhiều); vẽ tới tỉ lệ bằng drawRange.
  const lines = useRef<{ half: number; eb: Line | null; bk: Line | null }>({
    half: 0,
    eb: null,
    bk: null,
  });
  const routeGroup = useRef<Group>(null);
  useEffect(
    () => () => {
      disposeLine(lines.current.eb);
      disposeLine(lines.current.bk);
    },
    [],
  );
  const brake = useRef<Group>(null);
  const brakeAt = useMemo(() => along(EBIKE_PATH, BRAKE_T).p, []);
  const fieldsOn = useRef(true);
  const dir = useMemo(() => new Vector3(), []);

  useFrame(() => {
    const u = live.u;
    const on = u >= U_SWAP;
    if (fieldsOn.current === on) {
      fieldsOn.current = !on;
      onFields(!on);
    }
    const tb = table.current;
    if (!tb) return;
    tb.visible = on;
    if (root) root.visible = on;
    if (!on) {
      if (rider) rider.visible = false;
      return;
    }
    const h = plinthHeight(u);
    const k = h / LAI_H;
    tb.position.y = -h;
    // Lúc bệ chưa mọc, mặt bàn nằm ngay dưới mặt đất: hạ thêm một mét để không phủ mặt nước con rạch (−0,85 m).
    if (board.current) board.current.position.y = -0.3 - (1 - k);
    slopeGeos.forEach((_, i) => {
      const s = slopes.current[i];
      if (s) {
        s.visible = h > 0.5;
        s.scale.y = Math.max(1e-3, k);
        s.position.y = h / 2 - 0.05;
      }
      const top = tops.current[i];
      if (top) top.position.y = h - 0.3;
    });
    for (const n of isles.current) n.position.y = h;

    // Bề rộng tuyến theo khoảng từ máy tới mặt bàn dọc hướng nhìn.
    camera.getWorldDirection(dir);
    const dist = (camera.position.y + LAI_H) / Math.max(0.05, -dir.y);
    const half = halfFor(dist);
    const rg = routeGroup.current;
    if (rg && half !== lines.current.half) {
      disposeLine(lines.current.eb);
      disposeLine(lines.current.bk);
      rg.clear();
      const eb = makeLine(EBIKE_PATH, half, TEAL, 0);
      const bk = makeLine(BIKE_PATH, half, BIKE_INK, half * 3.2);
      rg.add(eb.halo, eb.core, bk.halo, bk.core);
      lines.current = { half, eb, bk };
    }
    if (rg) rg.scale.y = Math.max(1e-3, k);
    const draw = (l: Line | null, t: number) => {
      if (!l) return;
      const n = Math.round(l.segs * t) * 6;
      for (const m of [l.core, l.halo]) {
        m.geometry.setDrawRange(0, n);
        m.visible = n > 0;
      }
    };
    draw(lines.current.eb, routeDrawn(u));
    draw(lines.current.bk, bikeDrawn(u));

    const t = riderT(u);
    if (rider) {
      rider.visible = riderVisible(u);
      rider.scale.setScalar(portrait ? RIDER_SCALE.tall / RIDER_SCALE.wide : 1);
      if (rider.visible) {
        const w = 20 / EBIKE_PATH.total;
        const p = along(EBIKE_PATH, t).p;
        const a = along(EBIKE_PATH, t - w).p;
        const b = along(EBIKE_PATH, t + w).p;
        // Xe đạp chạy trên nét tuyến (lệch RIDER_SIDE m).
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const x = p[0] - ((b[1] - a[1]) / l) * RIDER_SIDE;
        const z = p[1] + ((b[0] - a[0]) / l) * RIDER_SIDE;
        rider.position.set(x, -h + h * lift01(x, z) + 0.62, z);
        rider.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      }
    }
    const bm = brake.current;
    if (bm) {
      bm.visible = t >= BRAKE_T;
      const r = Math.max(half * 1.6, 6.5);
      bm.scale.set(r, r, 1);
      bm.position.y = h * lift01(brakeAt[0], brakeAt[1]) + 1.6;
    }
  });

  return (
    <>
      <group ref={table} visible={false}>
        {ISLE_NAMES.map((n, i) => (
          <group key={n} position={[ISLES[n].c[0], 0, ISLES[n].c[1]]}>
            <mesh
              ref={(m) => {
                tops.current[i] = m;
              }}
              geometry={topGeos[i]}
              rotation-x={-Math.PI / 2}
              receiveShadow
            >
              <meshStandardMaterial color="#cfc6b2" roughness={1} />
            </mesh>
            <mesh
              ref={(m) => {
                slopes.current[i] = m;
              }}
              geometry={slopeGeos[i]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial vertexColors roughness={1} />
            </mesh>
          </group>
        ))}
        <mesh ref={board} rotation-x={-Math.PI / 2} position-y={-0.3} receiveShadow>
          <planeGeometry args={[40000, 40000]} />
          <meshStandardMaterial color="#e4ddcf" roughness={1} />
        </mesh>
        {root ? <primitive object={root} /> : null}
        <group ref={routeGroup} />
        <group
          ref={brake}
          position={[brakeAt[0], 0, brakeAt[1]]}
          rotation-x={-Math.PI / 2}
          renderOrder={9}
          visible={false}
        >
          <mesh renderOrder={9}>
            <circleGeometry args={[1, 40]} />
            <meshBasicMaterial color={RING} toneMapped={false} depthTest={false} />
          </mesh>
          <mesh position-z={0.05} scale={0.68} renderOrder={10}>
            <circleGeometry args={[1, 40]} />
            <meshBasicMaterial color={BRAKE} toneMapped={false} depthTest={false} />
          </mesh>
        </group>
      </group>
      {rider ? <primitive object={rider} /> : null}
    </>
  );
}

/** Chương 5c: đoạn đầu tuyến xe đạp điện, dẹt sát mặt nổi (cùng nét lõi, quầng như tuyến trên sa bàn). */
function ExitLine() {
  const line = useMemo(() => makeLine(EBIKE_PATH, 1.4, TEAL, 0), []);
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
    <group ref={group} position-y={0.3} scale-y={1e-3} visible={false}>
      <primitive object={line.halo} />
      <primitive object={line.core} />
    </group>
  );
}

/** Phố trong cú cẩu, vạch Vùng hoạt động và sa bàn chương 6. `onFields` báo khi ruộng xa cần ẩn (sa bàn thay chỗ). */
export function CityAndTable({
  ready,
  onFields,
  portrait,
  hole,
}: {
  ready: number;
  onFields: (on: boolean) => void;
  portrait: boolean;
  /** Ô lòng rạch của đoạn nối: mặt bệ Cơ sở N chừa ra, không thì con rạch bị phủ kín. */
  hole?: GroundRect;
}) {
  return (
    <>
      <CityReveal ready={ready} hole={hole} />
      {ready >= chapterOf("relief-abn.glb") ? (
        <>
          <ZoneLine />
          <ExitLine />
        </>
      ) : null}
      <SabanLai ready={ready} onFields={onFields} portrait={portrait} hole={hole} />
    </>
  );
}
