// Cảnh 3D của màn lái xe trong app (tải lười): Cơ sở N dùng chung CampusScene (campus-n, ký túc xá, đoạn nối,
// ánh sáng Daylight), scooter N-05 dựng từ CAD của user (scooter-n05.glb). Hai chặng dùng chung một cảnh:
// - lái: máy quay bám sau lưng xe, vật lý bước cố định 1/120 giây trong useFrame, vạch chỉ đường trên mặt đất;
// - chụp ảnh: xe đứng yên, người chơi đi bộ quanh xe ở tầm mắt (`walk.ts`, `xr.ts`), bấm chụp thì lấy
//   đúng khung đang thấy thành ảnh JPEG.
// Va chạm: tia dò mặt đất (nước, mép bản đồ, bậc cao thì chặn) và tia ngang tìm tường, tăng tốc bằng BVH
// (three-mesh-bvh) dựng một lần khi mô hình nền nạp xong. Mỗi bước chỉ dò các lưới quanh xe (lọc lại khi
// đi xa 8 m), dùng lại vector và mảng kết quả, không cấp phát. Chữ HUD nằm trên DOM, không vẽ trong cảnh.
import { useFrame, useThree } from "@react-three/fiber";
import { memo, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type Box3,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  type InstancedMesh,
  type Intersection,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector3,
} from "three";
import { acceleratedRaycast, MeshBVH } from "three-mesh-bvh";
import { loadModel } from "@/three/models";
import { CampusScene, type CampusView } from "@/three/scene/CampusScene";
import type { Controls, Live } from "./controls";
import { along, type Cell, findPath, opensOut, remember, type Spot } from "./path";
import {
  bodyTilt,
  type DriveEvent,
  type DriveState,
  type Limits,
  type Probe,
  standUp,
  step,
  yawToward,
} from "./physics";
import { addInstances, Posts } from "./posts";
import { arrowOf, cornersOf, mouthOf, openSlots, type Slot, slotNear, slotsAt } from "./slot";
import { carry, EYE, lookYaw, orbit, STEP_M, walkBy, wrap, yawOf } from "./walk";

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
/** Vật vẽ hàng loạt mà xe đâm phải (lưới còn lại vẽ hàng loạt là lá, cỏ, hoa). */
const SOLID =
  /trunk|palm_shaft|lamp.*_body|bollards|planters|car_body|bench_stone|hedge|balls|guard_frames|cycad/;
/** Đầu xe cách vật cản ít nhất bấy nhiêu (m), đo ở điểm trước bánh. */
const NOSE = 0.55;
const NOSE_R = 0.2;
/** Gờ và thành thấp mà tia ngang ở `WALL_H` không thấy (m). */
const LOW_H = 0.24;
const STEP_UP = 0.3;
const STEP_DOWN = 0.8;
/** Khe hở giữa hai mảng mặt đất mà bánh xe lướt qua được (m). */
const CRACK = 0.2;
const WALL_H = 0.45;
const WALL_GAP = 0.6;
const FIXED = 1 / 120;
// Máy quay: lùi sau xe, cao, nhìn tới trước đầu xe; độ bám (1/s).
const CAM_BACK = 3.6;
const CAM_UP = 1.75;
const CAM_LOOK = 2.4;
const CAM_FOLLOW = 4.5;
// Người đi bộ: tầm mắt, tốc độ (m/s), chỗ đứng lúc xuống xe và xa xe nhất (m), khoảng không đi xuyên qua xe.
/** Một lần đo mà máy dời quá ngần này (m) là bộ theo dõi định vị lại, không phải người đi. */
const JUMP_M = 0.5;
/** Độ bám khi trượt theo vị trí thật (1/s): trễ khoảng 1/18 giây, đủ che nhịp camera mà tay không thấy lì. */
const GLIDE = 18;
/** Đi vòng quanh xe khi chỉ có cảm biến: xe lệch giữa khung tối đa (rad), bước gần nhất cách tối đa (ms),
 * xoay nhanh hơn mức này (rad/s) thì bước đó là bước vòng, không phải bước tới. */
const AIM = 0.6;
const WALKING_MS = 1100;
const TURNING = 0.25;
const WALK_MS = 1.5;
const STAND_OFF = 2.8;
/** Giữa thân xe cao bao nhiêu (m): lúc xuống xe máy nhìn thẳng vào đó. */
const BODY_MID = 0.5;
const LEASH = 9;
const BODY_GAP = 0.75;
/** Vạch chỉ đường: nửa bề rộng, cao hơn mặt đất bao nhiêu, cách bao xa thì lấy một điểm (m). */
const LINE_HALF = 0.22;
const LINE_UP = 0.07;
const LINE_STEP = 1.5;
/** Đầu vạch cách xe quá chừng này (m) nghĩa là chỗ xe đang đứng không có đường ra. */
const OUT_M = 1;
/** Giữ ga chừng này giây mà xe đứng im thì coi là kẹt. */
const STUCK_S = 2.5;
/** Ảnh gửi đi: cạnh dài nhất (px). */
const PHOTO_MAX = 1280;
/** Cỏ và bồn cây: chạy được nhưng đường chỉ dẫn tránh; sát tường cũng vậy. */
const GREEN = /green|grass|lawn|soil|k-(green|leaf)/;
const SHY = 25;
/** Tìm lại đường khi xe lệch khỏi vạch quá xa (m), nhiều nhất mỗi bấy nhiêu giây một lần. */
const LOST_M = 7;
const LOST_S = 1.5;
const RETRY_S = 4;
/** Ô lưới gom vật cản quanh một chỗ khi tìm đường (m). */
const TILE = 12;
const TILE_PAD = 4;
const tileKey = (x: number, z: number) => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
/** Nửa bề ngang xe kể cả tay lái, thêm chút hở (m). */
const HALF_W = 0.45;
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
  /** Lưới gom theo ô, cho phần tìm đường. */
  tiles: Map<string, { ground: Mesh[]; walls: Mesh[] }>;
  /** Thân cây, trụ đèn, cọc, hàng rào cây, ô tô. */
  posts: Posts;
  /** Tâm của lần lọc gần nhất. */
  cx: number;
  cz: number;
};

/** Gom lưới của mô hình nền, dựng BVH một lần (vài trăm mili giây, trước khi bắt đầu lái). */
function buildWorld(root: Object3D, skip: Object3D | null): World {
  const items: Item[] = [];
  const ground: Mesh[] = [];
  const posts = new Posts();
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    const m = o as Mesh & { isInstancedMesh?: boolean };
    if (m.isInstancedMesh && SOLID.test(o.name)) addInstances(posts, o as InstancedMesh);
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
  return {
    items,
    all: [],
    walls: [],
    ground,
    tiles: new Map(),
    posts,
    cx: Number.NaN,
    cz: Number.NaN,
  };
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
const worldPos = new Vector3();
const worldQuat = new Quaternion();
const deviceQuat = new Quaternion();
const lookTo = new Quaternion();
const UP = new Vector3(0, 1, 0);
const AROUND = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [-Math.SQRT1_2, -Math.SQRT1_2],
] as const;
/** Nền ô đỗ của một bãi. */

export type Ground = { x: number; z: number };

/** Dải phẳng nằm sát mặt đất theo một đường gấp khúc. Chỗ không có mặt đất (hụt tia dò) thì ngắt dải. */
function ribbon(
  line: readonly Ground[],
  half: number,
  heightAt: (x: number, z: number) => number | null,
): BufferGeometry {
  // Cao vọt lên so với điểm trước là mái nhà: ngắt dải ở đó.
  let last: number | null = null;
  const pts: Ground[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i];
    const b = line[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / LINE_STEP));
    for (let k = 0; k < n; k++)
      pts.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
  }
  if (line.length) pts.push(line[line.length - 1]);
  const pos: number[] = [];
  const index: number[] = [];
  let prev = false;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / len;
    const nz = (b.x - a.x) / len;
    const y = heightAt(pts[i].x, pts[i].z);
    if (y === null || (last !== null && Math.abs(y - last) > 1)) {
      prev = false;
      continue;
    }
    last = y;
    const at = pos.length / 3;
    pos.push(pts[i].x + nx * half, y + LINE_UP, pts[i].z + nz * half);
    pos.push(pts[i].x - nx * half, y + LINE_UP, pts[i].z - nz * half);
    if (prev) index.push(at - 2, at - 1, at, at - 1, at + 1, at);
    prev = true;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** Mũi tên chỉ chiều đầu xe trên mặt ô, cao theo mặt bãi ở tâm ô. */
function arrow(slot: Slot, heightAt: (x: number, z: number) => number | null): BufferGeometry {
  const y = (heightAt(slot.x, slot.z) ?? 0) + LINE_UP;
  const g = new BufferGeometry();
  g.setAttribute(
    "position",
    new Float32BufferAttribute(
      arrowOf(slot).flatMap((p) => [p.x, y, p.z]),
      3,
    ),
  );
  g.setIndex([0, 1, 2, 3, 4, 5, 3, 5, 6]);
  return g;
}

function Rig({
  ready,
  start,
  keep,
  limits,
  controls,
  live,
  sun,
  goal,
  effects,
  leaveXr,
  onEvent,
  onStep,
  onWalkEnd,
  onFailed,
  onModel,
}: {
  ready: boolean;
  start: DriveState;
  /** Mở lại màn lái: giữ đúng tư thế xe lúc rời màn, không quay ra đường. */
  keep: boolean;
  limits: Limits;
  controls: RefObject<Controls>;
  live: RefObject<Live>;
  /** Tâm vùng bóng đổ, bám theo xe. */
  sun: RefObject<{ x: number; y: number; z: number; half: number }>;
  goal: { x: number; z: number; r: number } | null;
  effects: boolean;
  /** Tăng lên là đóng phiên WebXR (lái lại). */
  leaveXr: number;
  onEvent: (kind: DriveEvent) => void;
  onStep: (s: DriveState) => void;
  /** Phiên WebXR đóng (người chơi bấm nút lùi của máy). */
  onWalkEnd: () => void;
  onFailed: (e: unknown) => void;
  /** Mô hình xe đã vào cảnh. */
  onModel: () => void;
}) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const body = useRef<Group>(null);
  const dolly = useRef<Group>(null);
  const [model, setModel] = useState<Group | null>(null);
  const wheels = useRef<Object3D[]>([]);
  const world = useRef<World | null>(null);
  const [built, setBuilt] = useState(false);
  const ray = useMemo(() => {
    const r = new Raycaster();
    (r as Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
    return r;
  }, []);
  const y = useRef(0);
  const acc = useRef(0);
  const fps = useRef({ t: 0, n: 0 });
  const foot = useRef({ on: false, x: 0, z: 0, y: 0, yaw: 0, pitch: 0, turn: 0, fresh: false });
  /** Lần đo vị trí máy trước đó, và tầm mắt đang cao hơn mức đứng thẳng bao nhiêu (ngồi xuống thì âm). */
  const was = useRef<{ x: number; y: number; z: number } | null>(null);
  const rise = useRef(0);
  const source = useRef<"drag" | "turn" | "place">("drag");
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  const onWalkEndRef = useRef(onWalkEnd);
  onWalkEndRef.current = onWalkEnd;
  const onFailedRef = useRef(onFailed);
  onFailedRef.current = onFailed;
  const onModelRef = useRef(onModel);
  onModelRef.current = onModel;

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
        onModelRef.current();
      })
      .catch((e: unknown) => {
        console.error("Không tải được scooter-n05.glb", e);
        // Không có xe trong cảnh thì ảnh trả xe nào cũng rớt: báo lỗi, không cho bắt đầu.
        if (alive) onFailedRef.current(e);
      });
    return () => {
      alive = false;
    };
  }, []);

  /** Cao độ mặt đất dưới (x, z), dò từ trên cao xuống lớp mặt đất. */
  const heightAt = useCallback(
    (x: number, z: number): number | null => {
      if (!world.current) return null;
      ray.set(origin.set(x, 60, z), down);
      ray.far = 120;
      hits.length = 0;
      const h = ray.intersectObjects(world.current.ground, false, hits)[0];
      return h && !WATER.test(h.object.name) ? h.point.y : null;
    },
    [ray],
  );

  // Mô hình nền nạp xong: dựng BVH, đặt xe xuống mặt đất ở chỗ xuất phát.
  useEffect(() => {
    if (!ready) return;
    world.current = buildWorld(scene, body.current);
    grid.current = null;
    nearby(world.current, start.x, start.z);
    y.current = heightAt(start.x, start.z) ?? 0;
    live.current.state = start;
    setBuilt(true);
  }, [ready, scene, start, live, heightAt]);

  /** Mặt đất cho phần tìm đường: đi được không, cao bao nhiêu, có phải cỏ hay sát vật cản không. */
  const cellAt = useCallback(
    (x: number, z: number): Cell => {
      const w = world.current;
      if (!w) return null;
      const key = tileKey(x, z);
      let near = w.tiles.get(key);
      if (!near) {
        const x0 = Math.floor(x / TILE) * TILE - TILE_PAD;
        const z0 = Math.floor(z / TILE) * TILE - TILE_PAD;
        const hit = w.items.filter(
          ({ box: b }) =>
            b.max.x >= x0 &&
            b.min.x <= x0 + TILE + 2 * TILE_PAD &&
            b.max.z >= z0 &&
            b.min.z <= z0 + TILE + 2 * TILE_PAD,
        );
        near = {
          ground: hit.filter((i) => i.ground).map((i) => i.mesh),
          walls: hit.filter((i) => !i.ground).map((i) => i.mesh),
        };
        w.tiles.set(key, near);
      }
      ray.set(origin.set(x, 60, z), down);
      ray.far = 120;
      hits.length = 0;
      const h = ray.intersectObjects(near.ground, false, hits)[0];
      if (!h || WATER.test(h.object.name) || NO_RIDE.test(h.object.name)) return null;
      let y = h.point.y;
      let cost = GREEN.test(h.object.name) ? SHY : 1;
      // Bậc đá, gờ thấp nằm trên mặt đất: thấp hơn tầm tia ngang nên phải đo cả mặt trên của nó.
      ray.set(origin.set(x, y + 1.2, z), down);
      ray.far = 1.2;
      hits.length = 0;
      const top = ray.intersectObjects(near.walls, false, hits)[0];
      if (top && top.point.y > y + 0.02) {
        if (NO_RIDE.test(top.object.name)) return null;
        y = top.point.y;
        // Đất trong bồn hoa là một lưới riêng nằm trên mặt lát.
        if (GREEN.test(top.object.name)) cost = SHY;
      }
      const post = w.posts.near(x, z);
      if (post < 0.6) return null;
      if (post < 1.3) cost = Math.max(cost, 3);
      for (const [dx, dz] of AROUND) {
        ray.set(origin.set(x, y + WALL_H, z), dir.set(dx, 0, dz));
        ray.far = 1.4;
        hits.length = 0;
        const d = ray.intersectObjects(near.walls, false, hits)[0]?.distance;
        if (d === undefined) continue;
        if (d < 0.7) return null;
        cost = Math.max(cost, 3);
      }
      return { y, cost };
    },
    [ray],
  );

  /** Đoạn a → b trống trong bề ngang xe: ba tia song song, đủ dày để không lọt thân cây hay cọc. */
  const openWay = useCallback(
    (a: Spot, b: Spot): boolean => {
      const w = world.current;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (!w || len < 1e-3) return true;
      const dx = (b.x - a.x) / len;
      const dz = (b.z - a.z) / len;
      const n = Math.ceil(len / 3);
      // Chia đoạn dài thành khúc ngắn để tia bám theo cao độ mặt đất.
      for (let i = 0; i < n; i++) {
        const x = a.x + (dx * len * i) / n;
        const z = a.z + (dz * len * i) / n;
        const c = cellAt(x, z);
        if (!c) return false;
        const walls = w.tiles.get(tileKey(x, z))?.walls ?? [];
        for (const side of [-HALF_W, 0, HALF_W])
          for (const h of [LOW_H, WALL_H]) {
            ray.set(origin.set(x - dz * side, c.y + h, z + dx * side), dir.set(dx, 0, dz));
            ray.far = len / n;
            hits.length = 0;
            if (ray.intersectObjects(walls, false, hits).length) return false;
          }
        for (let d = 0; d < len / n; d += 0.4)
          if (w.posts.near(x + dx * d, z + dz * d) < HALF_W) return false;
      }
      return true;
    },
    [cellAt, ray],
  );

  /** Ô đang chỉ: ô vạch dẫn tới; xe vào hàng ô rồi thì là ô gần xe nhất. */
  const slots = useMemo(() => (goal ? slotsAt(goal.x, goal.z) : []), [goal]);
  const [aim, setAim] = useState<Slot | null>(null);
  const [near, setNear] = useState<Slot | null>(null);
  const marked = goal ? (near ?? aim) : null;

  // Đường tới bãi đang chỉ: tìm khi cảnh dựng xong, khi đổi bãi, và khi xe lệch xa khỏi vạch.
  const [path, setPath] = useState<readonly Spot[] | null>(null);
  /** Các ô vào được của bãi đang chỉ, dò một lần cho mỗi bãi. */
  const doors = useRef<{ of: readonly Slot[]; list: Slot[] } | null>(null);
  /** Những chỗ đã dò, dùng lại cho mọi lần tìm đường trong cảnh này. */
  const grid = useRef<ReturnType<typeof remember> | null>(null);
  const seek = useCallback(() => {
    const s = live.current.state;
    // Vạch dẫn tới miệng một ô ở giữa bãi rồi vào thẳng, để xe tới nơi là thuận đầu.
    grid.current ??= remember(cellAt, openWay);
    const { cellAt: cell, open } = grid.current;
    if (doors.current?.of !== slots)
      doors.current = { of: slots, list: openSlots(slots, cell, open) };
    const tries = doors.current.list;
    const way = (from: Spot): Spot[] | null => {
      for (const o of tries) {
        const p = findPath(from, mouthOf(o), cell, open, 1.2);
        if (p) {
          setAim(o);
          return [...p, { x: o.x, z: o.z }];
        }
      }
      return goal ? findPath(from, goal, cell, open) : null;
    };
    let found = goal ? way(s) : null;
    // Xe đang kẹt trên bồn cây hay sát tường: tìm từ một chỗ trống gần đó.
    const spots = Array.from({ length: 24 }, (_, i) => {
      const a = (i % 8) * (Math.PI / 4);
      const r = i < 8 ? 2 : i < 16 ? 4 : 7;
      return { x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r };
    });
    // Ưu tiên mặt đường; giữa bãi cỏ rộng thì đành đi từ cỏ. Hốc kín thì bỏ ngay, khỏi tìm.
    for (const most of [1, SHY])
      for (const from of spots)
        if (
          goal &&
          !found &&
          (cell(from.x, from.z)?.cost ?? 99) <= most &&
          opensOut(from, cell, open)
        )
          found = way(from);
    live.current.path = found;
    setPath(found);
    return found;
  }, [goal, slots, cellAt, openWay, live]);
  /** Vạch dẫn không bắt đầu ở chân xe (xe nằm trong bồn cây, hốc kín) thì đặt xe ra đầu vạch. */
  const putOut = useCallback(
    (found: readonly Spot[] | null) => {
      const s = live.current.state;
      const w = world.current;
      if (!w || !found || Math.hypot(found[0].x - s.x, found[0].z - s.z) < OUT_M) return;
      const { x, z } = found[0];
      const to = along(found, x, z, 4).next;
      nearby(w, x, z);
      y.current = heightAt(x, z) ?? y.current;
      live.current.state = {
        ...s,
        ...{ x, z, yaw: yawToward(x, z, to.x, to.z) },
        ...{ v: 0, ax: 0, realAx: 0, ay: 0, steer: 0, lean: 0 },
      };
    },
    [live, heightAt],
  );
  const stuck = useRef(0);
  useEffect(() => {
    if (!built) return;
    const found = seek();
    if (!controls.current.running && !keep) putOut(found);
    // Chưa chạy thì quay đầu xe theo hướng đường ra khỏi bãi.
    if (found && !keep && !controls.current.running && live.current.state === start) {
      const to = along(found, start.x, start.z, 4).next;
      live.current.state = { ...start, yaw: yawToward(start.x, start.z, to.x, to.z) };
    }
  }, [built, seek, putOut, controls, live, start, keep]);
  const lost = useRef(0);
  const marks = useRef<Group>(null);

  const guide = useMemo(
    () => (built && path && path.length > 1 ? ribbon(path, LINE_HALF, heightAt) : null),
    [built, path, heightAt],
  );
  // Khoanh đúng một ô và mũi tên chỉ chiều đầu xe.
  const ring = useMemo(() => {
    if (!built || !marked) return null;
    const box = cornersOf(marked);
    return ribbon([...box, box[0]], LINE_HALF / 3, heightAt);
  }, [built, marked, heightAt]);
  const head = useMemo(
    () => (built && marked ? arrow(marked, heightAt) : null),
    [built, marked, heightAt],
  );
  useEffect(() => () => guide?.dispose(), [guide]);
  useEffect(() => () => ring?.dispose(), [ring]);
  useEffect(() => () => head?.dispose(), [head]);

  /** Mặt trên cùng dưới (x, z), dò từ độ cao `from` xuống: tên lưới và cao độ (null là không có mặt). */
  const surface = (w: World, x: number, z: number, from: number, out: Hit): Hit | null => {
    ray.set(origin.set(x, from + 1.2, z), down);
    ray.far = 1.2 + STEP_DOWN + 0.4;
    hits.length = 0;
    const h = ray.intersectObjects(w.all, false, hits)[0];
    if (!h) return null;
    out.name = h.object.name;
    out.y = h.point.y;
    return out;
  };
  const wallAhead = (w: World, from: Ground, to: Ground, height: number, gap: number) => {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz);
    if (len <= 1e-6) return false;
    ray.set(origin.set(from.x, height, from.z), dir.set(dx / len, 0, dz / len));
    ray.far = len + gap;
    hits.length = 0;
    return ray.intersectObjects(w.walls, false, hits).length > 0;
  };
  const rideable = (hit: Hit | null) => {
    if (!hit || WATER.test(hit.name) || NO_RIDE.test(hit.name)) return false;
    const dy = hit.y - y.current;
    return dy <= STEP_UP && dy >= -STEP_DOWN;
  };
  const probe: Probe = (from, to) => {
    const w = world.current;
    if (!w) return true;
    const at = surface(w, to.x, to.z, y.current, hitTo);
    if (!at || at.y < y.current - STEP_DOWN) {
      // Khe hở mảnh giữa hai mảng mặt đất (dốc và mặt sân): bánh xe lướt qua được thì không chặn.
      const len = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      const over = CRACK / len;
      const x = to.x + (to.x - from.x) * over;
      const z = to.z + (to.z - from.z) * over;
      if (rideable(surface(w, x, z, y.current, hitFrom))) return true;
    }
    if (!rideable(at)) {
      // Đang đứng sẵn ở chỗ không chạy được (bậc thang, mép nước): cho đi để thoát ra.
      if (!at || rideable(surface(w, from.x, from.z, y.current, hitFrom))) return false;
      groundY.current = at.y;
      return true;
    }
    if (wallAhead(w, from, to, y.current + WALL_H, WALL_GAP)) return false;
    // Cây, cọc, ô tô: chặn khi tiến lại gần, đang ở sát thì vẫn lùi ra được.
    const len = Math.hypot(to.x - from.x, to.z - from.z) || 1;
    const nx = ((to.x - from.x) / len) * NOSE;
    const nz = ((to.z - from.z) / len) * NOSE;
    const gap = w.posts.near(to.x + nx, to.z + nz);
    if (gap < NOSE_R && gap <= w.posts.near(from.x + nx, from.z + nz)) return false;
    if (at) groundY.current = at.y;
    return true;
  };
  const groundY = useRef(0);

  /** Người đi bộ bước tới (x, z): không xuống nước, không xuyên tường, xuyên xe, không đi quá xa xe. */
  const stepTo = (s: DriveState, x: number, z: number): boolean => {
    const w = world.current;
    const f = foot.current;
    if (!w) return false;
    const far = Math.hypot(x - s.x, z - s.z);
    const was = Math.hypot(f.x - s.x, f.z - s.z);
    if (far > LEASH && far > was) return false;
    if (far < BODY_GAP && far < was) return false;
    const at = surface(w, x, z, f.y, hitTo);
    if (!at || WATER.test(at.name) || at.y - f.y > 0.45) return false;
    if (w.posts.near(x, z) < 0.25) return false;
    if (wallAhead(w, f, { x, z }, f.y + 0.9, 0.3)) return false;
    f.x = x;
    f.z = z;
    f.y = at.y;
    return true;
  };

  /** Đi tới (x, z), vướng thì trượt theo từng trục. */
  const goTo = (s: DriveState, x: number, z: number) => {
    const f = foot.current;
    if (!stepTo(s, x, z) && !stepTo(s, x, f.z)) stepTo(s, f.x, z);
  };

  /** Xuống xe: đứng chếch bên hông, cả chiếc xe trong tầm nhìn; bên nào vướng tường thì thử bên khác. */
  const getOff = (s: DriveState) => {
    const w = world.current;
    const f = foot.current;
    f.on = true;
    f.fresh = true;
    was.current = null;
    rise.current = 0;
    f.pitch = -Math.atan2(EYE - BODY_MID, STAND_OFF);
    for (const deg of [115, -115, 70, -70, 160, -160, 25]) {
      const a = s.yaw + (deg * Math.PI) / 180;
      const x = s.x + Math.cos(a) * STAND_OFF;
      const z = s.z - Math.sin(a) * STAND_OFF;
      f.x = x;
      f.z = z;
      f.y = y.current;
      if (!w) break;
      const at = surface(w, x, z, y.current, hitTo);
      if (!at || WATER.test(at.name) || Math.abs(at.y - y.current) > 0.5) continue;
      f.y = at.y;
      if (!wallAhead(w, s, { x, z }, y.current + 0.9, 0.3)) break;
    }
    f.yaw = lookYaw(f.x, f.z, s.x, s.z);
  };

  // Máy quay về lại thế giới khi phiên WebXR đóng hay rời màn.
  useEffect(() => {
    const over = () => {
      dolly.current?.remove(camera);
      foot.current.fresh = true;
      onWalkEndRef.current();
    };
    gl.xr.addEventListener("sessionend", over);
    return () => {
      gl.xr.removeEventListener("sessionend", over);
      void gl.xr.getSession()?.end();
    };
  }, [gl, camera]);

  useEffect(() => {
    if (leaveXr > 0) void gl.xr.getSession()?.end();
  }, [leaveXr, gl]);

  const walkFrame = (s: DriveState, dt: number) => {
    const c = controls.current;
    const f = foot.current;
    if (!f.on) getOff(s);
    const inXr = gl.xr.isPresenting;
    if (c.session && !inXr) {
      const session = c.session;
      c.session = null;
      const d = dolly.current;
      if (d) {
        // Gốc của phiên là chỗ máy đang ở lúc mở: đặt nó đúng tầm mắt, mặt hướng về xe.
        d.position.set(f.x, f.y + EYE, f.z);
        d.rotation.set(0, f.yaw, 0);
        camera.position.set(0, 0, 0);
        camera.quaternion.identity();
        d.add(camera);
        gl.xr.setReferenceSpaceType("local");
        gl.xr.setSession(session).catch(() => {
          d.remove(camera);
          void session.end().catch(() => {});
          onWalkEndRef.current();
        });
      }
    }
    if (inXr) {
      // Bước thật do máy lo; cần ảo vẫn đẩy được cả gốc khi phòng chật.
      const d = dolly.current;
      if (d && (c.walk.forward || c.walk.side)) {
        camera.getWorldQuaternion(worldQuat);
        const p = walkBy(
          d.position,
          yawOf(worldQuat),
          c.walk.forward * WALK_MS * dt,
          c.walk.side * WALK_MS * dt,
        );
        d.position.x = p.x;
        d.position.z = p.z;
      }
      return;
    }
    // Đổi nguồn đo (kéo tay, cảm biến xoay, vị trí thật): giữ hướng đang nhìn, lấy mốc mới. Cảm biến lên
    // tiếng sau lúc xuống xe vài nhịp, không lấy mốc lại thì màn nhảy sang hướng la bàn, xe văng khỏi khung.
    const now = c.place ? "place" : c.device ? "turn" : "drag";
    if (now !== source.current) f.fresh = true;
    source.current = now;
    const from = f.yaw;
    // Hướng nhìn: cảm biến xoay (lấy hướng lúc xuống xe làm mốc), cộng phần kéo tay.
    if (c.device) {
      const q = yawOf(c.device);
      if (f.fresh) f.turn = f.yaw - q;
      f.turn += c.drag.yaw;
      f.yaw = q + f.turn;
      lookTo.setFromAxisAngle(UP, f.turn).multiply(deviceQuat.copy(c.device));
      // Vị trí thật đo theo nhịp camera (khoảng 30 lần/giây), thưa hơn nhịp vẽ: trượt dần cho khỏi giật nấc.
      if (c.place && !f.fresh) camera.quaternion.slerp(lookTo, 1 - Math.exp(-dt * GLIDE));
      else camera.quaternion.copy(lookTo);
    } else {
      f.yaw += c.drag.yaw;
      f.pitch = Math.min(1.2, Math.max(-1.3, f.pitch + c.drag.pitch));
      camera.rotation.set(f.pitch, f.yaw, 0, "YXZ");
    }
    const turned = f.fresh ? 0 : wrap(f.yaw - from - c.drag.yaw);
    f.fresh = false;
    c.drag.yaw = 0;
    c.drag.pitch = 0;
    if (c.place) {
      // Máy dời bao nhiêu ngoài đời thì người trong cảnh dời bấy nhiêu, kể cả đi ngang, lùi, ngồi xuống.
      const p = was.current;
      if (p) {
        const d = carry(c.place.x - p.x, c.place.z - p.z, f.turn);
        // Bộ theo dõi định vị lại thì nhảy một đoạn: bỏ qua, không kéo người đi theo.
        if (Math.hypot(d.x, d.z) < JUMP_M && (d.x || d.z)) goTo(s, f.x + d.x, f.z + d.z);
        if (Math.abs(c.place.y - p.y) < JUMP_M)
          rise.current = Math.min(0.4, Math.max(-1.1, rise.current + c.place.y - p.y));
        p.x = c.place.x;
        p.y = c.place.y;
        p.z = c.place.z;
      } else was.current = { ...c.place };
    } else {
      was.current = null;
      // Không có vị trí thật: đang bước mà máy vẫn chĩa về xe rồi xoay dần là đang đi vòng quanh xe.
      const facing = Math.abs(wrap(lookYaw(f.x, f.z, s.x, s.z) - from)) < AIM;
      if (turned && facing && performance.now() - c.stepAt < WALKING_MS) {
        const p = orbit(f, s, turned);
        goTo(s, p.x, p.z);
        if (Math.abs(turned) > TURNING * dt) c.steps = 0;
      }
    }
    let ahead = c.walk.forward * WALK_MS * dt;
    if (c.steps > 0) {
      // Một bước ngoài đời trải ra khoảng 0,3 giây cho êm.
      const part = Math.min(c.steps, dt / 0.3);
      c.steps -= part;
      ahead += part * STEP_M;
    }
    const side = c.walk.side * WALK_MS * dt;
    if (ahead || side) {
      const p = walkBy(f, f.yaw, ahead, side);
      goTo(s, p.x, p.z);
    }
    const eye = f.y + EYE + rise.current;
    const k = Math.min(1, dt * 12);
    const far = Math.hypot(f.x - camera.position.x, f.z - camera.position.z) > 1;
    const g = c.place && !far ? 1 - Math.exp(-dt * GLIDE) : 1;
    camera.position.set(
      camera.position.x + (f.x - camera.position.x) * g,
      camera.position.y + (eye - camera.position.y) * k,
      camera.position.z + (f.z - camera.position.z) * g,
    );
    if (Math.abs(camera.position.y - eye) > 1) camera.position.y = eye;
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const c = controls.current;
    let s = live.current.state;
    if (c.stand) {
      c.stand = false;
      s = standUp(s);
    }
    const riding = c.stage === "drive";
    if (riding && c.running && world.current) {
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
    // Giữ ga mà xe không nhúc nhích: nếu đang ở chỗ không có đường ra thì đưa xe về mặt đường gần nhất.
    stuck.current =
      riding && c.running && c.input.throttle && Math.abs(s.v) < 0.05 ? stuck.current + dt : 0;
    if (stuck.current > STUCK_S) {
      stuck.current = 0;
      putOut(seek());
      s = live.current.state;
    }
    if (marks.current) marks.current.visible = riding;
    if (riding) {
      const o = slotNear(slots, s);
      if (o !== near) setNear(o);
    }
    if (riding && c.running && goal) {
      lost.current += dt;
      // Lúc nãy không tìm ra đường (xe kẹt trong bồn cây) thì thử lại, thưa hơn vì tìm hụt tốn công.
      const p = live.current.path;
      if (lost.current > (p ? LOST_S : RETRY_S)) {
        lost.current = 0;
        if (!near && (!p || along(p, s.x, s.z, 1).off > LOST_M)) seek();
      }
    }

    // Xe: quay theo hướng, nghiêng quanh trục dọc; nằm thì nhấc thân lên chút cho khỏi chìm đất.
    const g = body.current;
    if (g) {
      const tilt = (bodyTilt(s) * Math.PI) / 180;
      g.position.set(s.x, y.current + Math.abs(Math.sin(tilt)) * 0.22, s.z);
      g.rotation.set(-tilt, s.yaw, 0, "YXZ");
      for (const w of wheels.current) w.rotation.z -= (s.v * dt) / 0.1;
    }
    sun.current.x = s.x;
    sun.current.y = y.current;
    sun.current.z = s.z;
    sun.current.half = riding ? 48 : 16;

    if (riding) {
      // Máy quay bám sau lưng, mượt theo thời gian thực. Vừa lên xe lại thì về chỗ sau xe ngay.
      const fx = Math.cos(s.yaw);
      const fz = -Math.sin(s.yaw);
      const back = foot.current.on;
      foot.current.on = false;
      const k = back ? 1 : 1 - Math.exp(-dt * CAM_FOLLOW);
      camera.position.x += (s.x - fx * CAM_BACK - camera.position.x) * k;
      camera.position.z += (s.z - fz * CAM_BACK - camera.position.z) * k;
      camera.position.y += (y.current + CAM_UP - camera.position.y) * k;
      camera.lookAt(s.x + fx * CAM_LOOK, y.current + 0.8, s.z + fz * CAM_LOOK);
    } else {
      walkFrame(s, dt);
    }
    // Màn dọc hẹp ngang: mở góc nhìn để vẫn thấy đường hai bên.
    if (!gl.xr.isPresenting) {
      const fov = camera.aspect < 0.8 ? 72 : 55;
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      // Không có hậu kỳ thì cảnh tự vẽ ở đây được ngay; có thì chờ `ShotAfterEffects`.
      if (c.shoot && !effects) shootPlain();
    } else if (c.shoot) shootPlain();

    const f = fps.current;
    f.t += delta;
    f.n += 1;
    if (f.t >= 1) {
      live.current.fps = Math.round(f.n / f.t);
      f.t = 0;
      f.n = 0;
    }
  });

  /** Vẽ một khung bằng máy ảnh thường rồi lấy ảnh; đang ở WebXR thì vẽ ra canvas của trang. */
  const shootPlain = () => {
    const done = controls.current.shoot;
    controls.current.shoot = null;
    if (!done) return;
    if (!gl.xr.isPresenting) {
      gl.render(scene, camera);
      snapshot(gl.domElement, done);
      return;
    }
    const lens = camera.clone();
    camera.getWorldPosition(worldPos);
    camera.getWorldQuaternion(worldQuat);
    lens.position.copy(worldPos);
    lens.quaternion.copy(worldQuat);
    lens.fov = 60;
    lens.aspect = gl.domElement.width / Math.max(1, gl.domElement.height);
    lens.updateProjectionMatrix();
    const target = gl.getRenderTarget();
    gl.xr.enabled = false;
    gl.setRenderTarget(null);
    gl.render(scene, lens);
    snapshot(gl.domElement, done);
    gl.xr.enabled = true;
    gl.setRenderTarget(target);
  };

  // Máy quay đặt ngay sau xe từ khung đầu (không bay từ góc mặc định của cảnh).
  useEffect(() => {
    camera.near = 0.3;
    camera.updateProjectionMatrix();
    camera.position.set(
      start.x - Math.cos(start.yaw) * CAM_BACK,
      CAM_UP,
      start.z + Math.sin(start.yaw) * CAM_BACK,
    );
  }, [camera, start]);

  return (
    <>
      <group ref={dolly} />
      <group ref={body}>{model ? <primitive object={model} /> : null}</group>
      {/* Lúc xuống xe chụp ảnh thì ẩn: ảnh chỉ còn vạch sơn thật của bãi. */}
      <group ref={marks}>
        {[near ? null : guide, ring, head].map((g, i) =>
          g ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: ba chỗ cố định: vạch đường, viền ô, mũi tên
            <mesh key={i} geometry={g} name={i ? "life_goal" : "life_guide"} renderOrder={2}>
              <meshBasicMaterial
                color={LINE_COLOR}
                side={DoubleSide}
                transparent
                opacity={0.85}
                depthWrite={false}
              />
            </mesh>
          ) : null,
        )}
      </group>
    </>
  );
}

/** Xanh lá của trạng thái "dùng được" (token `status-available`), sáng hơn để nổi trên nhựa đường. */
const LINE_COLOR = "#2fd07f";

/** Lấy khung vừa vẽ trên canvas thành JPEG, cạnh dài tối đa 1280 px. */
function snapshot(canvas: HTMLCanvasElement, done: (file: File | null) => void): void {
  const k = Math.min(1, PHOTO_MAX / Math.max(canvas.width, canvas.height));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(canvas.width * k));
  out.height = Math.max(1, Math.round(canvas.height * k));
  const ctx = out.getContext("2d");
  if (!ctx) {
    done(null);
    return;
  }
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  out.toBlob(
    (b) => done(b ? new File([b], "tra-xe.jpg", { type: "image/jpeg" }) : null),
    "image/jpeg",
    0.88,
  );
}

/** Có hậu kỳ thì chụp sau khi EffectComposer (ưu tiên 1) đã vẽ xong khung. */
function ShotAfterEffects({ controls }: { controls: RefObject<Controls> }) {
  useFrame(({ gl }) => {
    const done = controls.current.shoot;
    if (!done || gl.xr.isPresenting) return;
    controls.current.shoot = null;
    snapshot(gl.domElement, done);
  }, 2);
  return null;
}

type SceneProps = {
  start: DriveState;
  /** Mở lại màn lái: giữ đúng tư thế xe lúc rời màn, không quay ra đường. */
  keep: boolean;
  limits: Limits;
  controls: RefObject<Controls>;
  live: RefObject<Live>;
  /** Vạch chỉ đường trên mặt đất và vòng của bãi cần tới. */
  goal: { x: number; z: number; r: number } | null;
  /** Hậu kỳ (bóng tiếp xúc, khử răng cưa); điện thoại tắt cho mượt. */
  effects: boolean;
  /** Tăng lên là đóng phiên WebXR (lái lại). */
  leaveXr: number;
  onEvent: (kind: DriveEvent) => void;
  onStep: (s: DriveState) => void;
  onWalkEnd: () => void;
  onReady: () => void;
  onError: (e: unknown) => void;
};

/** Mọi prop ổn định (ref, hàm useCallback): HUD, cước, Điểm lái đổi không vẽ lại cảnh. */
export default memo(function DriveScene({
  start,
  keep,
  limits,
  controls,
  live,
  goal,
  effects,
  leaveXr,
  onEvent,
  onStep,
  onWalkEnd,
  onReady,
  onError,
}: SceneProps) {
  const [ready, setReady] = useState(false);
  const [model, setModel] = useState(false);
  const sceneReady = useCallback(() => setReady(true), []);
  const modelReady = useCallback(() => setModel(true), []);
  const sun = useRef({ x: start.x, y: 0, z: start.z, half: 48 });
  useEffect(() => {
    if (ready && model) onReady();
  }, [ready, model, onReady]);
  return (
    <CampusScene
      view={VIEW}
      dof={false}
      effects={effects}
      shadowFocus={sun}
      onReady={sceneReady}
      onError={onError}
      camera={
        <>
          <Rig
            ready={ready}
            onFailed={onError}
            onModel={modelReady}
            start={start}
            keep={keep}
            limits={limits}
            controls={controls}
            live={live}
            sun={sun}
            goal={goal}
            effects={effects}
            leaveXr={leaveXr}
            onEvent={onEvent}
            onStep={onStep}
            onWalkEnd={onWalkEnd}
          />
          {effects ? <ShotAfterEffects controls={controls} /> : null}
        </>
      }
    />
  );
});
