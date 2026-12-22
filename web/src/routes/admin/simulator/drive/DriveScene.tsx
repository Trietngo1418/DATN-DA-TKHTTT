// Cảnh 3D của màn lái thử (tải lười): Cơ sở N dùng chung CampusScene (campus-n, ký túc xá, đoạn nối,
// ánh sáng Daylight), scooter N-05 dựng từ CAD của user (scooter-n05.glb), máy quay bám sau lưng xe.
// Vật lý chạy bước cố định 1/120 giây trong useFrame; chữ HUD nằm trên DOM (DriveScreen), không vẽ chữ
// trong cảnh. Va chạm: tia dò mặt đất (nước, mép bản đồ, bậc cao thì chặn) và tia ngang tìm tường,
// tăng tốc bằng BVH (three-mesh-bvh) dựng một lần khi mô hình nền nạp xong. Mỗi bước chỉ dò các lưới
// quanh xe (lọc lại khi xe đi xa 8 m), dùng lại vector và mảng kết quả, không cấp phát.
import { useFrame, useThree } from "@react-three/fiber";
import { memo, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type Box3,
  type BufferGeometry,
  type Group,
  type Intersection,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  Raycaster,
  Vector3,
} from "three";
import { acceleratedRaycast, MeshBVH } from "three-mesh-bvh";
import { loadModel } from "@/three/models";
import { CampusScene, type CampusView } from "@/three/scene/CampusScene";
import {
  bodyTilt,
  type DriveEvent,
  type DriveState,
  type Input,
  type Limits,
  type Probe,
  standUp,
  step,
} from "./physics";

/** Điều khiển chung giữa màn và cảnh: phím đang giữ, yêu cầu dựng xe, đang chạy hay dừng. */
export type Controls = { input: Input; stand: boolean; running: boolean };

/** Trạng thái đọc ra cho HUD và đường gửi (ghi mỗi khung hình). */
export type Live = { state: DriveState; fps: number };

const VIEW: CampusView = {
  position: [0, 30, 60],
  target: [0, 0, 0],
  fov: 55,
  shadow: { focus: [10, 0, 60], extent: 230 },
  post: { bloom: 0, ao: { radius: 2.5, intensity: 2.2, falloff: 1 }, vignette: 0.18 },
};

/** Mặt chạy được (như cảnh giám sát 3D) và mặt nước. */
const GROUND =
  /^(ground_|plaza_(ramps|slope)|campus_ground|link_ground|link_l-asphalt|link_k-concrete|ktx_ground|ktx_k-(paver|lane|granite|stone)|bai_.*_pad)/;
const WATER = /^(ground_water|ground_pool|link_water)$/;
/** Bậc thang, tường bồn cây, tường sân thượng: có trong lớp mặt đất nhưng xe không leo lên. */
const NO_RIDE = /steps|stairs|terrace_wall|bed_wall|cheek_walls/;
/** Không chặn xe: tán lá, vạch sơn, mái, kính lan can, đèn, chữ. */
const SOFT =
  /leaves|fronds|blossom|fern|bamboo|cycad|young|life_|lines|stripe|roof|solar|canopy|light|lamp|led|glow|sign_text|parapet|letters/;
const STEP_UP = 0.3;
const STEP_DOWN = 0.8;
const WALL_H = 0.45;
const WALL_GAP = 0.6;
const FIXED = 1 / 120;
// Máy quay: lùi sau xe, cao, nhìn tới trước đầu xe; độ bám (1/s).
const CAM_BACK = 3.6;
const CAM_UP = 1.75;
const CAM_LOOK = 2.4;
const CAM_FOLLOW = 4.5;
// Lọc lưới quanh xe: bán kính giữ lại, quãng đi được thì lọc lại (m).
const NEAR_R = 30;
const NEAR_MOVE = 8;

type Item = { mesh: Mesh; box: Box3; ground: boolean };
type Hit = { name: string; y: number };
type World = {
  items: Item[];
  all: Mesh[];
  walls: Mesh[];
  ground: Mesh[];
  /** Tâm của lần lọc gần nhất. */
  cx: number;
  cz: number;
};

/** Gom lưới của mô hình nền, dựng BVH một lần (vài trăm mili giây, trước khi bắt đầu lái). */
function buildWorld(root: Object3D, skip: Object3D | null): World {
  const items: Item[] = [];
  const ground: Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    const m = o as Mesh & { isInstancedMesh?: boolean };
    if (!m.isMesh || m.isInstancedMesh || (skip && isInside(o, skip))) return;
    if (SOFT.test(o.name) && !GROUND.test(o.name)) return;
    const g = m.geometry as BufferGeometry & { boundsTree?: MeshBVH };
    if (!g.attributes.position) return;
    if (!g.boundsTree) g.boundsTree = new MeshBVH(g);
    m.raycast = acceleratedRaycast;
    if (!g.boundingBox) g.computeBoundingBox();
    const box = (g.boundingBox as Box3).clone().applyMatrix4(m.matrixWorld);
    const isGround = GROUND.test(o.name) || WATER.test(o.name);
    items.push({ mesh: m, box, ground: isGround });
    if (isGround) ground.push(m);
  });
  return { items, all: [], walls: [], ground, cx: Number.NaN, cz: Number.NaN };
}

/** Giữ lại các lưới có hộp bao chạm ô vuông quanh (x, z); gọi lại khi xe đi xa. */
function nearby(w: World, x: number, z: number): void {
  if (Math.hypot(x - w.cx, z - w.cz) < NEAR_MOVE) return;
  w.cx = x;
  w.cz = z;
  w.all.length = 0;
  w.walls.length = 0;
  for (const it of w.items) {
    const b = it.box;
    if (
      b.max.x < x - NEAR_R ||
      b.min.x > x + NEAR_R ||
      b.max.z < z - NEAR_R ||
      b.min.z > z + NEAR_R
    )
      continue;
    w.all.push(it.mesh);
    if (!it.ground) w.walls.push(it.mesh);
  }
}

function isInside(o: Object3D, parent: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (p === parent) return true;
  return false;
}

const down = new Vector3(0, -1, 0);
// Dùng lại cho mọi lần dò (một cảnh lái một lúc).
const origin = new Vector3();
const dir = new Vector3();
const hits: Intersection[] = [];
const hitTo: Hit = { name: "", y: 0 };
const hitFrom: Hit = { name: "", y: 0 };

function Rig({
  ready,
  start,
  limits,
  controls,
  live,
  onEvent,
  onStep,
}: {
  ready: boolean;
  start: DriveState;
  limits: Limits;
  controls: RefObject<Controls>;
  live: RefObject<Live>;
  onEvent: (kind: DriveEvent) => void;
  onStep: (s: DriveState) => void;
}) {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const body = useRef<Group>(null);
  const [model, setModel] = useState<Group | null>(null);
  const wheels = useRef<Object3D[]>([]);
  const world = useRef<World | null>(null);
  const ray = useMemo(() => {
    const r = new Raycaster();
    (r as Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
    return r;
  }, []);
  const y = useRef(0);
  const acc = useRef(0);
  const fps = useRef({ t: 0, n: 0 });
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  useEffect(() => {
    let alive = true;
    loadModel("/models/scooter-n05.glb")
      .then((gltf) => {
        if (!alive) return;
        const root = gltf.scene.clone(true);
        root.traverse((o) => {
          const m = o as Mesh;
          if (m.isMesh) {
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        wheels.current = ["wheel_front", "wheel_rear"]
          .map((n) => root.getObjectByName(n))
          .filter((o): o is Object3D => !!o);
        setModel(root);
      })
      .catch((e: unknown) => console.error("Không tải được scooter-n05.glb", e));
    return () => {
      alive = false;
    };
  }, []);

  // Mô hình nền nạp xong: dựng BVH, đặt xe xuống mặt đất ở chỗ xuất phát.
  useEffect(() => {
    if (!ready) return;
    world.current = buildWorld(scene, body.current);
    nearby(world.current, start.x, start.z);
    ray.set(origin.set(start.x, 60, start.z), down);
    ray.far = 120;
    hits.length = 0;
    const hit = ray.intersectObjects(world.current.ground, false, hits)[0];
    y.current = hit ? hit.point.y : 0;
    live.current.state = start;
  }, [ready, scene, ray, start, live]);

  /** Mặt trên cùng dưới (x, z), dò từ trên xe xuống: tên lưới và cao độ (null là không có mặt). */
  const surface = (w: World, x: number, z: number, out: Hit): Hit | null => {
    ray.set(origin.set(x, y.current + 1.2, z), down);
    ray.far = 1.2 + STEP_DOWN + 0.4;
    hits.length = 0;
    const h = ray.intersectObjects(w.all, false, hits)[0];
    if (!h) return null;
    out.name = h.object.name;
    out.y = h.point.y;
    return out;
  };
  const rideable = (hit: Hit | null) => {
    if (!hit || WATER.test(hit.name) || NO_RIDE.test(hit.name)) return false;
    const dy = hit.y - y.current;
    return dy <= STEP_UP && dy >= -STEP_DOWN;
  };
  const probe: Probe = (from, to) => {
    const w = world.current;
    if (!w) return true;
    const at = surface(w, to.x, to.z, hitTo);
    if (!rideable(at)) {
      // Đang đứng sẵn ở chỗ không chạy được (bậc thang, mép nước): cho đi để thoát ra.
      if (!at || rideable(surface(w, from.x, from.z, hitFrom))) return false;
      groundY.current = at.y;
      return true;
    }
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz);
    if (len > 1e-6) {
      ray.set(origin.set(from.x, y.current + WALL_H, from.z), dir.set(dx / len, 0, dz / len));
      ray.far = len + WALL_GAP;
      hits.length = 0;
      if (ray.intersectObjects(w.walls, false, hits).length > 0) return false;
    }
    if (at) groundY.current = at.y;
    return true;
  };
  const groundY = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const c = controls.current;
    let s = live.current.state;
    if (c.stand) {
      c.stand = false;
      s = standUp(s);
    }
    if (c.running && world.current) {
      nearby(world.current, s.x, s.z);
      acc.current += dt;
      groundY.current = y.current;
      while (acc.current >= FIXED) {
        acc.current -= FIXED;
        const r = step(s, c.input, FIXED, limits, probe);
        s = r.state;
        onStepRef.current(s);
        for (const e of r.events) onEventRef.current(e);
      }
      y.current += (groundY.current - y.current) * Math.min(1, dt * 12);
    }
    live.current.state = s;

    // Xe: quay theo hướng, nghiêng quanh trục dọc; nằm thì nhấc thân lên chút cho khỏi chìm đất.
    const g = body.current;
    if (g) {
      const tilt = (bodyTilt(s) * Math.PI) / 180;
      g.position.set(s.x, y.current + Math.abs(Math.sin(tilt)) * 0.22, s.z);
      g.rotation.set(-tilt, s.yaw, 0, "YXZ");
      for (const w of wheels.current) w.rotation.z -= (s.v * dt) / 0.1;
    }

    // Máy quay bám sau lưng, mượt theo thời gian thực.
    const fx = Math.cos(s.yaw);
    const fz = -Math.sin(s.yaw);
    const k = 1 - Math.exp(-dt * CAM_FOLLOW);
    camera.position.x += (s.x - fx * CAM_BACK - camera.position.x) * k;
    camera.position.z += (s.z - fz * CAM_BACK - camera.position.z) * k;
    camera.position.y += (y.current + CAM_UP - camera.position.y) * k;
    camera.lookAt(s.x + fx * CAM_LOOK, y.current + 0.8, s.z + fz * CAM_LOOK);

    const f = fps.current;
    f.t += delta;
    f.n += 1;
    if (f.t >= 1) {
      live.current.fps = Math.round(f.n / f.t);
      f.t = 0;
      f.n = 0;
    }
  });

  // Máy quay đặt ngay sau xe từ khung đầu (không bay từ góc mặc định của cảnh).
  useEffect(() => {
    camera.fov = 55;
    camera.near = 0.3;
    camera.updateProjectionMatrix();
    camera.position.set(
      start.x - Math.cos(start.yaw) * CAM_BACK,
      CAM_UP,
      start.z + Math.sin(start.yaw) * CAM_BACK,
    );
  }, [camera, start]);

  return <group ref={body}>{model ? <primitive object={model} /> : null}</group>;
}

type SceneProps = {
  start: DriveState;
  limits: Limits;
  controls: RefObject<Controls>;
  live: RefObject<Live>;
  onEvent: (kind: DriveEvent) => void;
  onStep: (s: DriveState) => void;
  onReady: () => void;
  onError: (e: unknown) => void;
};

/** Mọi prop ổn định (ref, hàm useCallback): HUD, Điểm lái đổi không vẽ lại cảnh. */
export default memo(function DriveScene({
  start,
  limits,
  controls,
  live,
  onEvent,
  onStep,
  onReady,
  onError,
}: SceneProps) {
  const [ready, setReady] = useState(false);
  const sceneReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    if (ready) onReady();
  }, [ready, onReady]);
  return (
    <CampusScene
      view={VIEW}
      dof={false}
      onReady={sceneReady}
      onError={onError}
      camera={
        <Rig
          ready={ready}
          start={start}
          limits={limits}
          controls={controls}
          live={live}
          onEvent={onEvent}
          onStep={onStep}
        />
      }
    />
  );
});
