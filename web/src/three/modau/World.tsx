// Thế giới của trang mở đầu (story 14.11): Cơ sở N, ký túc xá, đoạn nối qua cầu, xe buýt nội bộ, xe đỗ, xe chạy và
// lá rơi, dựng dần theo chương đã tải (`useChapterLoading`). Vật lặp (cây, ghế, đèn, bụi hoa) đã là InstancedMesh
// trong GLB (EXT_mesh_gpu_instancing); xe đỗ, xe chạy, lá rơi là InstancedMesh dựng lúc chạy.
import { MeshReflectorMaterial } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Box3,
  BufferGeometry,
  type DataTexture,
  Float32BufferAttribute,
  type Group,
  InstancedMesh,
  Matrix4,
  type Mesh,
  type Object3D,
  Vector2,
} from "three";
import { loadModel } from "@/three/models";
import { FarFields, type GroundRect } from "@/three/scene/FarFields";
import { LECH_3_7 } from "../../../../tools/models/src/campus/plan";
import { chapterOf, modelUrl } from "./assets";
import { addWind, FallingLeaves, type LeafZone, rippleNormalMap, useTraffic, Wind } from "./Life";
import { CityAndTable, clipFields } from "./Saban";
import { HeroN05, HeroSlotGlow, LodVehicles, parkedPoses } from "./Vehicles";

/** Mặt đất, mặt lát, mặt nước chỉ nhận bóng; mọi thứ khác vừa đổ vừa nhận. */
function castShadows(root: Object3D, ground: RegExp) {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const flat = ground.test(o.name) && !/curb|bank|lawn/.test(o.name);
    m.castShadow = !flat;
    m.receiveShadow = true;
  });
}

const GROUND: Record<string, RegExp> = {
  "campus-n.glb": /^ground_/,
  "ktx.glb": /^ktx_(ground|k-lane|k-pitch|k-net)/,
  "lienket.glb": /^link_(ground|water)$/,
};

/**
 * Bụi hoa tròn trơn của campus-n (flower_bush_*) trông như cục nhựa ở cự ly gần: thay bằng bụi hoa giấy dựng bằng thẻ
 * lá, thẻ hoa (bui.glb) ở đúng chỗ cũ, như bản thử cổng b. Chỉ ở trang mở đầu: campus-n.glb của app giữ bụi cũ, vì
 * thẻ lá cắt alpha mất dần ở cự ly trung bình của cảnh giám sát.
 */
async function swapBushes(root: Object3D, wind: { value: number } | null): Promise<void> {
  const old: InstancedMesh[] = [];
  root.traverse((o) => {
    const im = o as InstancedMesh;
    if (im.isInstancedMesh && /flower_bush/.test(`${o.name} ${o.parent?.name ?? ""}`)) old.push(im);
  });
  if (!old.length) return;
  const src = old[0];
  const bui = await loadModel(modelUrl("bui.glb"));
  const meshes: Mesh[] = [];
  bui.scene.traverse((o) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  const m4 = new Matrix4();
  meshes.forEach((mesh, k) => {
    const im = new InstancedMesh(mesh.geometry, mesh.material, src.count);
    for (let i = 0; i < src.count; i++) {
      src.getMatrixAt(i, m4);
      im.setMatrixAt(i, m4);
    }
    // Tên khớp FOLIAGE của Life.tsx để tán bụi lay theo gió như tán cây.
    im.name = `flower_bush_bui_${k}`;
    im.castShadow = true;
    im.receiveShadow = true;
    im.matrix.copy(src.matrix);
    im.matrixAutoUpdate = false;
    if (wind) addWind(im, wind);
    src.parent?.add(im);
  });
  for (const o of old) o.visible = false;
}

/** Xe buýt nội bộ đỗ sát lề trước sảnh N1, đầu xe về ngã tư (bản thử cổng b, dời LECH_3_7). */
const BUS_AT: [number, number, number] = [-62 + LECH_3_7[0], 0.05, 92.5 + LECH_3_7[1]];
const BUS_YAW = Math.atan2(0.55, 0.83);

/** Một GLB tĩnh của thế giới: tải khi chương của nó đã tải (`ready`), gắn gió cho tán lá nếu `wind`. */
function Piece({
  file,
  ready,
  wind,
  at,
  yaw = 0,
  onRoot,
}: {
  file: string;
  ready: number;
  wind: { value: number } | null;
  at?: [number, number, number];
  yaw?: number;
  onRoot?: (root: Group) => void;
}) {
  const [root, setRoot] = useState<Group | null>(null);
  const due = ready >= chapterOf(file);
  useEffect(() => {
    if (!due) return;
    let alive = true;
    loadModel(modelUrl(file))
      .then((g) => {
        if (!alive) return;
        const s = g.scene.clone();
        castShadows(s, GROUND[file] ?? /^$/);
        if (wind) addWind(s, wind);
        if (at) s.position.set(...at);
        s.rotation.y = yaw;
        onRoot?.(s);
        setRoot(s);
      })
      .catch((e: unknown) => console.error(`Không tải được ${file}`, e));
    return () => {
      alive = false;
    };
  }, [due, file, wind, at, yaw, onRoot]);
  return root ? <primitive object={root} /> : null;
}

// ---------------------------------------------------------------- Mặt rạch

/** Cao độ mặt nước rạch (m), như bản thử cổng b. */
const WATER_Y = -0.85;

/**
 * Mặt rạch của lienket.glb chỉ phản chiếu bầu trời nên trông như nền đất xám: thay bằng mặt phản chiếu thật (cây, lan
 * can, cầu soi xuống nước đục) như bản thử, thêm bản đồ pháp tuyến lăn tăn trôi chậm. Gương phẳng của drei cần mặt
 * nằm ở z = 0 cục bộ.
 */
function takeWater(root: Object3D): BufferGeometry | null {
  let g: BufferGeometry | null = null;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || g) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!mats.some((x) => x.name === "l-water")) return;
    // Tọa độ trong GLB là số nguyên 16 bit đã chuẩn hóa: đổi sang số thực trước khi nhân ma trận.
    const pa = m.geometry.getAttribute("position");
    const arr = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) arr.set([pa.getX(i), pa.getY(i), pa.getZ(i)], i * 3);
    const w = new BufferGeometry();
    w.setAttribute("position", new Float32BufferAttribute(arr, 3));
    if (m.geometry.index) w.setIndex(m.geometry.index.clone());
    w.applyMatrix4(m.matrixWorld);
    // Tọa độ vân nước theo mặt bằng, mỗi ô vân 6 m.
    const p = w.getAttribute("position");
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) uv.set([p.getX(i) / 6, p.getZ(i) / 6], i * 2);
    w.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g = w.translate(0, -WATER_Y, 0).rotateX(Math.PI / 2);
    g.computeVertexNormals();
    m.visible = false;
  });
  return g;
}

/** Mặt rạch. `reflect`: mặt gương soi cây, lan can (vẽ lại cả cảnh mỗi khung, chỉ bật ở các chương thấy rạch gần);
 * ngoài các chương đó là mặt nước đục thường. */
function Water({
  geometry,
  ripple,
  motion,
  reflect,
  high,
}: {
  geometry: BufferGeometry;
  ripple: DataTexture;
  motion: boolean;
  reflect: boolean;
  /** Máy ở trên cao (chương 5 trở đi): nước đục nhìn thẳng xuống ra một vệt đen, nên lấy sắc nước của ao hồ. */
  high: boolean;
}) {
  useFrame((_, dt) => {
    if (!motion) return;
    ripple.offset.x += Math.min(dt, 0.1) * 0.018;
    ripple.offset.y += Math.min(dt, 0.1) * 0.011;
  });
  const scale = useMemo(() => new Vector2(0.35, 0.35), []);
  return (
    <mesh
      geometry={geometry}
      position={[0, WATER_Y, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
    >
      {reflect ? (
        <MeshReflectorMaterial
          resolution={1024}
          blur={[260, 80]}
          mixBlur={0.9}
          mixStrength={2.2}
          mixContrast={1}
          mirror={0.6}
          roughness={0.55}
          metalness={0.2}
          depthScale={0}
          color="#3d4a3a"
          normalMap={ripple}
          normalScale={scale}
        />
      ) : (
        <meshStandardMaterial
          color={high ? "#4f8f8e" : "#3d4a3a"}
          roughness={high ? 0.12 : 0.3}
          metalness={0.2}
          normalMap={ripple}
          normalScale={scale}
        />
      )}
    </mesh>
  );
}

// ---------------------------------------------------------------- Lá rơi

/** Lá rơi trên mặt rạch hai bên cầu (kịch bản chương 3: "lá rơi trên mặt nước"), dưới tán hàng cây bờ rạch. Không
 * phủ mặt cầu (lá rơi xuyên mặt cầu) và không cao quá tán cây (soát 14.12: lá lơ lửng trước tháp N1 như rác bay).
 * Tâm rạch ở hai phía cầu theo `CANAL` (khung cũ, dời theo story 3.7). */
const LEAF_ZONES: LeafZone[] = [
  { x: -10, z: 157.8, hx: 5.5, hz: 6.5, top: 7, floor: WATER_Y },
  { x: 10, z: 153.7, hx: 5.5, hz: 6.5, top: 7, floor: WATER_Y },
];

/**
 * Toàn bộ thế giới. `ready`: chương cao nhất đã tải; `motion`: có chuyển động nền (tắt khi giảm chuyển động).
 */
export function World({
  ready,
  motion,
  chapter,
  portrait,
}: {
  ready: number;
  motion: boolean;
  /** Chương máy đang ở: mặt rạch chỉ soi gương ở chương 2–4. */
  chapter: number;
  /** Khổ dọc (điện thoại): không soi gương. Gương vẽ lại cả cảnh mỗi khung, máy tầm trung tụt còn 10–13 FPS. */
  portrait: boolean;
}) {
  const wind = useMemo(() => ({ value: 0 }), []);
  const windOrNull = motion ? wind : null;
  const ripple = useMemo(() => rippleNormalMap(), []);
  useEffect(() => () => ripple.dispose(), [ripple]);
  const [hole, setHole] = useState<GroundRect | undefined>(undefined);
  const [water, setWater] = useState<BufferGeometry | null>(null);
  useEffect(() => () => water?.dispose(), [water]);
  const onLink = useMemo(
    () => (root: Group) => {
      const ground = root.getObjectByName("link_ground");
      if (ground) {
        root.updateMatrixWorld(true);
        const box = new Box3().setFromObject(ground);
        setHole([box.min.x + 1, box.min.z + 1, box.max.x - 1, box.max.z - 1]);
      }
      setWater(takeWater(root));
    },
    [],
  );
  const onCampus = useMemo(
    () => (root: Group) => {
      swapBushes(root, windOrNull).catch((e: unknown) =>
        console.error("Không thay được bụi hoa", e),
      );
    },
    [windOrNull],
  );
  // Ruộng xa lui dần trong cú cẩu (phố mọc từ mép khuôn viên) và ẩn hẳn khi sa bàn thay chỗ.
  const fields = useRef<Mesh | null>(null);
  const fieldsRef = useCallback((m: Mesh | null) => {
    fields.current = m;
    if (m) clipFields(m);
  }, []);
  const onFields = useCallback((on: boolean) => {
    if (fields.current) fields.current.visible = on;
  }, []);
  const parked = useMemo(() => parkedPoses(), []);
  const traffic = useTraffic();
  const detail = ready >= chapterOf("scooter-n05.glb");
  const linked = ready >= chapterOf("lienket.glb");
  return (
    <>
      {/* Mặt đất kéo tới chân trời, chừa ô của đoạn nối để thấy lòng rạch. */}
      <FarFields hole={hole} meshRef={fieldsRef} />
      <CityAndTable ready={ready} onFields={onFields} portrait={portrait} hole={hole} />
      {ready >= 0 ? (
        <>
          <Piece file="campus-n.glb" ready={ready} wind={windOrNull} onRoot={onCampus} />
          <Piece file="ktx.glb" ready={ready} wind={windOrNull} />
          <LodVehicles poses={parked} detail={detail} />
          <HeroN05 detail={detail} />
        </>
      ) : null}
      <Piece file="baigd.glb" ready={ready} wind={null} />
      {ready >= chapterOf("baigd.glb") ? <HeroSlotGlow /> : null}
      <Piece file="lienket.glb" ready={ready} wind={windOrNull} onRoot={onLink} />
      <Piece file="xebuyt.glb" ready={ready} wind={null} at={BUS_AT} yaw={BUS_YAW} />
      {water ? (
        <Water
          geometry={water}
          ripple={ripple}
          motion={motion}
          reflect={!portrait && chapter >= 2 && chapter <= 4}
          high={chapter >= 5}
        />
      ) : null}
      {/* Xe đạp ngược chiều đi theo tiến độ cuộn, nên vẫn hiện khi giảm chuyển động. */}
      {linked ? <LodVehicles poses={traffic.poses} detail={detail} step={traffic.step} /> : null}
      {motion ? (
        <>
          <Wind time={wind} />
          {linked ? <FallingLeaves zones={LEAF_ZONES} /> : null}
        </>
      ) : null}
    </>
  );
}
