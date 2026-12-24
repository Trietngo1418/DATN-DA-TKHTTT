// Cảnh 3D của màn lái xe trong app (tải lười): Cơ sở N dùng chung CampusScene (campus-n, ký túc xá, đoạn nối,
// ánh sáng Daylight), scooter N-05 dựng từ CAD của user (scooter-n05.glb). Hai chặng dùng chung một cảnh:
// - lái: máy quay bám sau lưng xe, vật lý bước cố định 1/120 giây trong useFrame, vạch chỉ đường trên mặt đất;
// - chụp ảnh: xe đứng yên, người chơi đi bộ quanh xe ở tầm mắt (`walk.ts`, `xr.ts`), bấm chụp thì lấy
//   đúng khung đang thấy thành ảnh JPEG.
// Va chạm nằm ở `world.ts` (thân xe, người đi bộ, máy quay, phần tìm đường dùng chung một thế giới). Chữ HUD nằm trên DOM, không vẽ trong cảnh.
import { useFrame, useThree } from "@react-three/fiber";
import { memo, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  type PerspectiveCamera,
  Quaternion,
  Vector3,
} from "three";
import type { VehicleType } from "@/lib/vehicleDot";
import { lookOf, Rider } from "@/three/nhanvat/rider";
import { CampusScene, type CampusView } from "@/three/scene/CampusScene";
import { type Body, bump, HALF, overlap, PERSON, WIDE } from "./bodies";
import { between, boom } from "./boom";
import type { Controls, Live } from "./controls";
import type { Crowd } from "./crowd";
import type { Placed } from "./layout";
import { loadMachine, type Machine, SPEC } from "./machine";
import { Others } from "./Others";
import { Parked } from "./Parked";
import { along, type Cell, remember, type Spot, searchPath, spreads } from "./path";
import {
  bodyTilt,
  type DriveEvent,
  type DriveState,
  type Limits,
  type Probe,
  type Push,
  standUp,
  step,
  yawToward,
} from "./physics";
import { finish, slice, type Work } from "./slices";
import {
  arrowOf,
  cornersOf,
  findSlots,
  inSlot,
  mouthOf,
  type Slot,
  slotNear,
  slotsAt,
  slotsNear,
} from "./slot";
import { Walker } from "./walker";
import { type Hit, NO_RIDE, WATER, World } from "./world";
import { ZoneEdge } from "./ZoneEdge";
import { inZone, type Zone } from "./zone";

const VIEW: CampusView = {
  position: [0, 30, 60],
  target: [0, 0, 0],
  fov: 55,
  shadow: { focus: [10, 0, 60], extent: 230 },
  post: { bloom: 0, ao: { radius: 2.5, intensity: 2.2, falloff: 1 }, vignette: 0.18 },
};

// Máy quay: lùi sau xe, cao, nhìn tới trước đầu xe; độ bám (1/s).
const FIXED = 1 / 120;
const CAM_BACK = 3.9;
const CAM_UP = 2.15;
const CAM_LOOK = 3.4;
const CAM_FOLLOW = 4.5;
/** Tường ở sau lưng thì máy quay tiến lên trước tường chừng này (m), gần nhất cách xe chừng kia. */
const CAM_SKIN = 0.3;
const CAM_MIN = 0.9;
/** Mở góc nhìn theo tốc độ: từ 3 m/s, hết cỡ sau thêm 5 m/s. */
const RUSH_FROM = 3;
const RUSH_SPAN = 5;
const RUSH_FOV = 13;
const CALM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Cần thu hết cỡ thì nhấc máy lên thêm chừng này (m); người ngồi xe đạp cao hơn. */
const CAM_OVER: Record<VehicleType, number> = { e_scooter: 1.1, e_bike: 1.9, bike: 1.9 };
// Người đi bộ: tầm mắt, tốc độ (m/s), chỗ đứng lúc xuống xe và xa xe nhất (m), khoảng không đi xuyên qua xe.
/** Xuống xe thì đứng cách xe chừng này (m); giữa thân xe cao bao nhiêu: máy nhìn thẳng vào đó. */
const STAND_OFF: Record<VehicleType, number> = { e_scooter: 2.8, e_bike: 3.2, bike: 3.3 };
const BODY_MID = 0.5;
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
const GREEN = /green|grass|lawn|soil|k-(green|leaf)|^ktx_ground$/;
const SHY = 25;
/** Tìm lại đường khi xe lệch khỏi vạch quá xa (m), nhiều nhất mỗi bấy nhiêu giây một lần. */
const LOST_M = 7;
const LOST_S = 1.5;
const RETRY_S = 4;
/** Mỗi khung hình dành bấy nhiêu ms cho việc tìm đường. */
const PLAN_MS = 2.5;
/** Ngoài vùng hoạt động: đường chỉ dẫn chỉ đi khi không còn lối nào khác. */
const OUTSIDE = 60;
/** Tìm đường: chỗ đứng phải thoáng chừng này (m); thoáng dưới mức sau thì tốn hơn để vạch khỏi sát tường. */
const ROOM = 0.42;
const ROOMY = 1.3;

const hitTo: Hit = { name: "", y: 0 };
const worldPos = new Vector3();
const worldQuat = new Quaternion();
/** Nền ô đỗ của một bãi. */

export type Ground = { x: number; z: number };

/** Dải phẳng nằm sát mặt đất theo một đường gấp khúc. Chỗ không có mặt đất (hụt tia dò) thì ngắt dải. */
function* ribbon(
  line: readonly Ground[],
  half: number,
  heightAt: (x: number, z: number) => number | null,
): Work<BufferGeometry> {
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
    yield;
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

/** Đường tới bãi: các điểm, ô dẫn tới, và vạch đã dựng thành hình. */
type Route = { line: readonly Spot[] | null; slot: Slot | null; mesh: BufferGeometry | null };

/** Chỗ (x, z) có vướng xe đang đỗ không. */
function carAt(cars: readonly Body[], x: number, z: number): boolean {
  return cars.some(
    (b) =>
      Math.hypot(b.x - x, b.z - z) < 1.2 && overlap(b, { x, z, yaw: 0, half: 0, r: WIDE }).deep > 0,
  );
}

/** Đi thẳng từ a tới b có quệt xe đang đỗ nào không: coi cả đoạn là một thân dài. */
function carOn(cars: readonly Body[], a: Spot, b: Spot, half: number): boolean {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const me = {
    x: (a.x + b.x) / 2,
    z: (a.z + b.z) / 2,
    yaw: yawToward(a.x, a.z, b.x, b.z),
    half: len / 2 + half,
    r: WIDE,
  };
  return cars.some(
    (c) => Math.hypot(c.x - me.x, c.z - me.z) < me.half + 1.2 && overlap(me, c).deep > 0,
  );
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

/** Bao nhiêu người đang chạy tới cùng bãi mà gần hơn mình. */
function aheadOf(crowd: Crowd, goal: Ground, me: Ground): number {
  const mine = Math.hypot(goal.x - me.x, goal.z - me.z);
  return crowd.codes().filter((code) => {
    const p = crowd.pose(code);
    if (!p || p.away || p.walker || Math.abs(p.v) < 0.3) return false;
    const d = Math.hypot(goal.x - p.x, goal.z - p.z);
    return d < 40 && d < mine;
  }).length;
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
  zone,
  crowd,
  parked,
  code,
  type,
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
  /** Vùng xe được đi (tọa độ cảnh). */
  zone: Zone | null;
  /** Những người đang lái cùng lúc; xe đang đỗ sẵn trong các bãi; mã xe của mình. */
  crowd: Crowd;
  parked: readonly Placed[];
  code: string;
  type: VehicleType;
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
  const [model, setModel] = useState<Machine | null>(null);
  const world = useRef<World | null>(null);
  const [built, setBuilt] = useState(false);
  const zoneRef = useRef(zone);
  zoneRef.current = zone;
  const y = useRef(0);
  const acc = useRef(0);
  const fps = useRef({ t: 0, n: 0 });
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  const onWalkEndRef = useRef(onWalkEnd);
  onWalkEndRef.current = onWalkEnd;
  const walker = useMemo(() => new Walker(gl, camera, controls.current), [gl, camera, controls]);
  walker.onXrEnd = () => onWalkEndRef.current();
  const onFailedRef = useRef(onFailed);
  onFailedRef.current = onFailed;
  const onModelRef = useRef(onModel);
  onModelRef.current = onModel;

  useEffect(() => {
    let alive = true;
    loadMachine(type)
      .then((m) => {
        if (!alive) return;
        setModel(m);
        onModelRef.current();
      })
      .catch((e: unknown) => {
        console.error("Không tải được mô hình xe", e);
        // Không có xe trong cảnh thì ảnh trả xe nào cũng rớt: báo lỗi, không cho bắt đầu.
        if (alive) onFailedRef.current(e);
      });
    return () => {
      alive = false;
    };
  }, [type]);

  // Nhân vật của mình đứng trên xe. Tải hỏng thì vẫn lái được, chỉ thiếu người.
  const [rider, setRider] = useState<Rider | null>(null);
  useEffect(() => {
    let alive = true;
    let made: Rider | null = null;
    Rider.create(lookOf(code), type)
      .then((r) => {
        made = r;
        if (alive) setRider(r);
        else r.dispose();
      })
      .catch((e: unknown) => console.error("Không tải được nhân vật", e));
    return () => {
      alive = false;
      made?.dispose();
    };
  }, [code, type]);
  const waved = useRef(0);
  const others = useRef<Group>(null);
  const herd = useRef<Group>(null);

  /** Các ô vào được của bãi đang chỉ, dò một lần cho mỗi bãi. */
  const doors = useRef<{ of: readonly Slot[]; list: Slot[] } | null>(null);
  /** Những chỗ đã dò, dùng lại cho mọi lần tìm đường tới khi xe trong bãi đổi. */
  const ground = useRef<ReturnType<typeof remember> | null>(null);

  const heightAt = useCallback(
    (x: number, z: number): number | null => world.current?.heightAt(x, z) ?? null,
    [],
  );

  // Mô hình nền nạp xong: dựng BVH, đặt xe xuống mặt đất ở chỗ xuất phát.
  useEffect(() => {
    if (!ready) return;
    world.current = new World(scene, body.current, SPEC[type]);
    walker.world = world.current;
    ground.current = null;
    world.current.around(start.x, start.z);
    y.current = heightAt(start.x, start.z) ?? 0;
    live.current.state = start;
    setBuilt(true);
  }, [ready, scene, start, live, heightAt, walker, type]);

  // Thân của xe đang đỗ (đứng yên) và của mọi thứ trong tầm (dựng lại mỗi khung).
  const idle = useRef<Body[]>([]);
  const bodies = useRef<Body[]>([]);
  useEffect(() => {
    idle.current = parked.map((c) => ({
      x: c.slot.x,
      z: c.slot.z,
      yaw: c.slot.yaw,
      half: HALF[c.type],
      r: WIDE,
    }));
    doors.current = null;
  }, [parked]);
  /** Ô đang có xe khác: xe đỗ sẵn, và xe người chơi khác đang dừng trong ô. */
  const look = useRef(0);
  /** Bãi đang ở gần: xe trong bãi này vẽ chi tiết. */
  const [nearLot, setNearLot] = useState<string | null>(null);
  const findBusyRef = useRef(() => {});
  const findBusy = () => {
    const taken = new Set(parked.map((c) => c.slot));
    for (const code of crowd.codes()) {
      const p = crowd.pose(code);
      if (!p || Math.abs(p.v) > 0.3) continue;
      for (const s of slotsNear(p.x, p.z)) if (inSlot(s, p)) taken.add(s);
    }
    const old = live.current.busy;
    if (taken.size !== old.size || [...taken].some((s) => !old.has(s))) live.current.busy = taken;
  };
  findBusyRef.current = findBusy;

  /** Mặt đất cho phần tìm đường: đi được không, cao bao nhiêu, có phải cỏ hay sát vật cản không. */
  const cellAt = useCallback((x: number, z: number): Cell => {
    const w = world.current;
    const y = w?.heightAt(x, z) ?? null;
    if (!w || y === null) return null;
    w.around(x, z);
    const top = w.surface(x, z, y, hitTo);
    if (!top || NO_RIDE.test(top.name) || WATER.test(top.name)) return null;
    const room = w.gap(x, z, top.y, ROOMY);
    if (room < ROOM) return null;
    let cost = GREEN.test(top.name) ? SHY : 1;
    if (room < ROOMY) cost = Math.max(cost, 3);
    if (zoneRef.current && !inZone(zoneRef.current, x, z)) cost = Math.max(cost, OUTSIDE);
    return { y: top.y, cost };
  }, []);

  /** Đoạn a → b trống trong bề ngang xe: đặt thử thân xe dọc theo đoạn, đủ dày để không lọt cọc hay thân cây. */
  const openWay = useCallback((a: Spot, b: Spot): boolean => {
    const w = world.current;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (!w || len < 1e-3) return true;
    const yaw = yawToward(a.x, a.z, b.x, b.z);
    const n = Math.ceil(len / 0.35);
    let from = a;
    let h = w.heightAt(a.x, a.z);
    if (h === null) return false;
    for (let i = 1; i <= n; i++) {
      const to = { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n };
      w.around(to.x, to.z);
      const next: number | null = w.roll(from, to, h, 0);
      if (next === null || w.shove(to.x, to.z, yaw, next)) return false;
      h = next;
      from = to;
    }
    return true;
  }, []);

  /** Ô đang chỉ: ô vạch dẫn tới; xe vào hàng ô rồi thì là ô gần xe nhất. */
  const slots = useMemo(() => (goal ? slotsAt(goal.x, goal.z) : []), [goal]);
  const [aim, setAim] = useState<Slot | null>(null);
  const [near, setNear] = useState<Slot | null>(null);
  const marked = goal ? (near ?? aim) : null;

  // Đường tới bãi đang chỉ: tìm khi cảnh dựng xong, khi đổi bãi, và khi xe lệch xa khỏi vạch. Tìm và vẽ vạch
  // đều chia lát; vạch cũ đứng yên cho tới khi vạch mới xong.
  const [route, setRoute] = useState<Route | null>(null);
  const plan = useCallback(
    function* (): Work<Route> {
      const s = live.current.state;
      // Vạch dẫn tới miệng một ô ở giữa bãi rồi vào thẳng, để xe tới nơi là thuận đầu.
      ground.current ??= remember(cellAt, openWay);
      const { cellAt: land, open: way } = ground.current;
      const cars = idle.current;
      const cell = (x: number, z: number) => (carAt(cars, x, z) ? null : land(x, z));
      const open = (a: Spot, b: Spot) => !carOn(cars, a, b, HALF[type]) && way(a, b);
      if (doors.current?.of !== slots)
        doors.current = { of: slots, list: yield* findSlots(slots, cell, open, 8) };
      const { busy } = live.current;
      const free = doors.current.list.filter((o) => !busy.has(o));
      // Nhiều người cùng tới một bãi: ai gần hơn lấy ô đầu, người sau được chỉ ô kế tiếp.
      const ahead = goal ? aheadOf(crowd, goal, s) : 0;
      const tries = [...free.slice(ahead), ...free.slice(0, ahead)].slice(0, 4);
      let slot: Slot | null = null;
      const toward = function* (from: Spot): Work<Spot[] | null> {
        for (const o of tries) {
          const p = yield* searchPath(from, mouthOf(o), cell, open, 1.2);
          if (p) {
            slot = o;
            return [...p, { x: o.x, z: o.z }];
          }
        }
        return goal ? yield* searchPath(from, goal, cell, open) : null;
      };
      let line = goal ? yield* toward(s) : null;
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
            !line &&
            (cell(from.x, from.z)?.cost ?? 99) <= most &&
            (yield* spreads(from, cell, open))
          )
            line = yield* toward(from);
      const mesh = line && line.length > 1 ? yield* ribbon(line, LINE_HALF, heightAt) : null;
      return { line, slot, mesh };
    },
    [goal, slots, cellAt, openWay, live, crowd, heightAt, type],
  );
  const show = useCallback(
    (r: Route) => {
      live.current.path = r.line;
      setAim(r.slot);
      setRoute(r);
    },
    [live],
  );
  /** Lượt tìm đang làm dở, và việc làm khi có đường. */
  const job = useRef<{ work: Work<Route>; after?: (line: Route["line"]) => void } | null>(null);
  /** Vạch dẫn không bắt đầu ở chân xe (xe nằm trong bồn cây, hốc kín) thì đặt xe ra đầu vạch. */
  const putOut = useCallback(
    (found: readonly Spot[] | null) => {
      const s = live.current.state;
      const w = world.current;
      if (!w || !found || Math.hypot(found[0].x - s.x, found[0].z - s.z) < OUT_M) return;
      const { x, z } = found[0];
      const to = along(found, x, z, 4).next;
      w.around(x, z);
      y.current = heightAt(x, z) ?? y.current;
      live.current.state = {
        ...s,
        ...{ x, z, yaw: yawToward(x, z, to.x, to.z) },
        ...{ v: 0, ax: 0, realAx: 0, ay: 0, steer: 0, lean: 0 },
      };
    },
    [live, heightAt],
  );
  // Bản dev: kịch bản kiểm thử đo độ rung của máy quay.
  if (import.meta.env.DEV) Object.assign(window, { __cam: camera, __car: body });
  const stuck = useRef(0);
  useEffect(() => {
    if (!built) return;
    findBusyRef.current();
    // Đang chạy mà đổi nơi đến thì tìm dần; còn màn chờ thì tìm một mạch cho xong.
    if (controls.current.running) {
      job.current = { work: plan() };
      return;
    }
    job.current = null;
    const r = finish(plan());
    show(r);
    if (keep) return;
    putOut(r.line);
    // Chưa chạy thì quay đầu xe theo hướng đường ra khỏi bãi.
    if (r.line && live.current.state === start) {
      const to = along(r.line, start.x, start.z, 4).next;
      live.current.state = { ...start, yaw: yawToward(start.x, start.z, to.x, to.z) };
    }
  }, [built, plan, show, putOut, controls, live, start, keep]);
  const lost = useRef(0);
  const marks = useRef<Group>(null);

  const guide = route?.mesh ?? null;
  // Khoanh đúng một ô và mũi tên chỉ chiều đầu xe.
  const ring = useMemo(() => {
    if (!built || !marked) return null;
    const box = cornersOf(marked);
    return finish(ribbon([...box, box[0]], LINE_HALF / 3, heightAt));
  }, [built, marked, heightAt]);
  const head = useMemo(
    () => (built && marked ? arrow(marked, heightAt) : null),
    [built, marked, heightAt],
  );
  useEffect(() => () => guide?.dispose(), [guide]);
  useEffect(() => () => ring?.dispose(), [ring]);
  useEffect(() => () => head?.dispose(), [head]);

  const groundY = useRef(0);
  const probe: Probe = (from, to) => {
    const w = world.current;
    if (!w) return true;
    const y = w.roll(from, to, groundY.current);
    if (y === null) return false;
    groundY.current = y;
    return true;
  };
  /** Gom thân quanh xe: xe đỗ, xe người khác, người đi bộ. */
  const surround = (s: { x: number; z: number }) => {
    const list = idle.current.filter((b) => Math.hypot(b.x - s.x, b.z - s.z) < 5);
    for (const code of crowd.codes()) {
      const p = crowd.pose(code);
      if (!p) continue;
      list.push({ x: p.x, z: p.z, yaw: p.yaw, half: HALF[crowd.typeOf(code)], r: WIDE });
      if (p.walker) list.push({ ...p.walker, half: 0, r: PERSON });
    }
    bodies.current = list;
  };
  const push: Push = (x, z, yaw) => {
    const w = world.current;
    const wall = w?.shove(x, z, yaw, groundY.current) ?? null;
    if (wall?.stuck) return wall;
    const hit = bump(at.current, wall ?? { x, z, yaw }, HALF[type], bodies.current);
    if (!hit) return wall;
    // Bị xe khác đẩy lại chạm tường: không còn chỗ.
    return w?.shove(hit.x, hit.z, hit.yaw, groundY.current) ? { ...hit, stuck: true } : hit;
  };
  /** Tư thế trước bước vật lý đang tính, và kết quả của bước gần nhất. */
  const at = useRef(start);
  const stepped = useRef<DriveState | null>(null);
  /** Chỗ máy quay muốn đứng (chưa tính tường) và độ dài cần đang có. */
  const eye = useRef({ x: 0, y: 0, z: 0, reach: 1, up: 0, set: false });

  /** Xuống xe: đứng chếch bên hông, cả chiếc xe trong tầm nhìn; bên nào vướng tường thì thử bên khác. */
  const getOff = (s: DriveState) =>
    walker.approach(s, y.current, STAND_OFF[type], BODY_MID, [115, -115, 70, -70, 160, -160, 25]);

  // Máy quay về lại thế giới khi phiên WebXR đóng hay rời màn.
  useEffect(() => {
    const over = () => {
      dolly.current?.remove(camera);
      walker.foot.fresh = true;
      onWalkEndRef.current();
    };
    gl.xr.addEventListener("sessionend", over);
    return () => {
      gl.xr.removeEventListener("sessionend", over);
      void gl.xr.getSession()?.end();
    };
  }, [gl, camera, walker]);

  useEffect(() => {
    if (leaveXr > 0) void gl.xr.getSession()?.end();
  }, [leaveXr, gl]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const c = controls.current;
    let s = live.current.state;
    if (c.stand) {
      c.stand = false;
      s = standUp(s);
    }
    const riding = c.stage === "drive";
    crowd.tick(dt, s, performance.now());
    if (riding && c.running && world.current) {
      world.current.around(s.x, s.z);
      acc.current += dt;
      groundY.current = y.current;
      surround(s);
      while (acc.current >= FIXED) {
        acc.current -= FIXED;
        at.current = s;
        const r = step(s, c.input, FIXED, limits, probe, push);
        s = r.state;
        stepped.current = s;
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
      job.current = { work: plan(), after: putOut };
    }
    if (marks.current) marks.current.visible = riding;
    if (riding) {
      look.current -= dt;
      if (look.current <= 0) {
        look.current = 0.15;
        findBusy();
        let least = 40;
        let id: string | null = null;
        for (const c of parked) {
          const d = Math.hypot(c.slot.x - s.x, c.slot.z - s.z);
          if (d >= least) continue;
          least = d;
          id = c.lot;
        }
        if (id !== nearLot) setNearLot(id);
      }
      const { busy } = live.current;
      const o = slotNear(
        slots.filter((x) => !busy.has(x)),
        s,
      );
      if (o !== near) setNear(o);
      // Ô đang chỉ vừa có người vào trước: chỉ ô khác ngay.
      if (c.running && goal && !o && aim && busy.has(aim) && lost.current > 0.6) {
        lost.current = 0;
        job.current ??= { work: plan() };
      }
    }
    if (riding && c.running && goal) {
      lost.current += dt;
      // Lúc nãy không tìm ra đường (xe kẹt trong bồn cây) thì thử lại, thưa hơn vì tìm hụt tốn công.
      const p = live.current.path;
      if (lost.current > (p ? LOST_S : RETRY_S)) {
        lost.current = 0;
        if (!near && (!p || along(p, s.x, s.z, 1).off > LOST_M)) job.current ??= { work: plan() };
      }
    }
    if (job.current) {
      const { work, after } = job.current;
      const got = slice(work, PLAN_MS);
      if (got) {
        job.current = null;
        show(got.value);
        after?.(got.value.line);
        s = live.current.state;
      }
    }

    // Vẽ xe ở giữa hai bước vật lý; vừa bị đặt sang chỗ khác thì vẽ ngay chỗ mới.
    const see =
      stepped.current === s && c.running
        ? between(at.current, s, Math.min(1, acc.current / FIXED))
        : { x: s.x, z: s.z, yaw: s.yaw };

    // Xe: quay theo hướng, nghiêng quanh trục dọc; nằm thì nhấc thân lên chút cho khỏi chìm đất.
    const g = body.current;
    if (g) {
      const tilt = (bodyTilt(s) * Math.PI) / 180;
      g.position.set(see.x, y.current + Math.abs(Math.sin(tilt)) * 0.22, see.z);
      g.rotation.set(-tilt, see.yaw, 0, "YXZ");
      model?.roll(s.v * dt);
    }
    if (rider) {
      // Xuống xe thì mình là người cầm máy: không thấy chính mình.
      rider.root.visible = riding;
      if (c.waves > waved.current) rider.wave();
      waved.current = c.waves;
      if (riding)
        rider.update(dt, {
          kind: "ride",
          steer: s.steer,
          speed: Math.abs(s.v),
          ax: s.realAx,
          fallen: s.down !== 0 || s.fall > 0,
        });
      model?.crank(rider.crank);
    }
    // Ảnh trả xe chỉ có xe của mình, không lẫn xe người khác chạy ngang.
    if (others.current) others.current.visible = !c.shoot;
    if (herd.current) herd.current.visible = !c.shoot;
    sun.current.x = s.x;
    sun.current.y = y.current;
    live.current.y = y.current;
    sun.current.z = s.z;
    sun.current.half = riding ? 48 : 16;

    if (riding) {
      // Máy quay bám sau lưng, mượt theo thời gian thực. Vừa lên xe lại thì về chỗ sau xe ngay.
      const fx = Math.cos(see.yaw);
      const fz = -Math.sin(see.yaw);
      const e = eye.current;
      const fresh = walker.foot.on || !e.set;
      walker.foot.on = false;
      const to = {
        x: see.x - fx * CAM_BACK,
        y: y.current + CAM_UP,
        z: see.z - fz * CAM_BACK,
      };
      const k = fresh ? 1 : 1 - Math.exp(-dt * CAM_FOLLOW);
      e.x += (to.x - e.x) * k;
      e.y += (to.y - e.y) * k;
      e.z += (to.z - e.z) * k;
      // Lùi sát tường hay chạy dưới sảnh: thu cần máy quay lên trước tường, không nhìn xuyên nhà.
      const hy = y.current + 1.25;
      const far = Math.hypot(e.x - see.x, e.z - see.z) || 1;
      const open = world.current?.sight(see.x, hy, see.z, e.x, e.y, e.z) ?? 1;
      const room = open < 1 ? Math.max(CAM_MIN / far, open - CAM_SKIN / far) : 1;
      e.reach = fresh ? room : boom(e.reach, room, dt);
      e.set = world.current !== null;
      const cx = see.x + (e.x - see.x) * e.reach;
      const cy = hy + (e.y - hy) * e.reach;
      const cz = see.z + (e.z - see.z) * e.reach;
      // Cần ngắn thì lưng người lái che hết đường: nhấc máy lên nhìn qua đầu, dưới mái thấp thì thôi.
      const lift = (1 - e.reach) * CAM_OVER[type];
      const free =
        lift > 0.02 ? (world.current?.sight(cx, cy, cz, cx, cy + lift + CAM_SKIN, cz) ?? 1) : 1;
      const up = free < 1 ? Math.max(0, free * (lift + CAM_SKIN) - CAM_SKIN) : lift;
      e.up = fresh || up < e.up ? up : e.up + (up - e.up) * (1 - Math.exp(-dt * CAM_FOLLOW));
      camera.position.set(cx, cy + e.up, cz);
      camera.lookAt(see.x + fx * CAM_LOOK, y.current + 0.8, see.z + fz * CAM_LOOK);
    } else {
      // Đi bộ không xuyên qua xe nào, kể cả xe người khác vừa dừng cạnh mình.
      surround(s);
      walker.solid = [s, ...bodies.current.filter((b) => b.half > 0)];
      if (!walker.foot.on) getOff(s);
      walker.dolly = dolly.current;
      walker.frame(s, dt);
    }
    live.current.walker = riding ? null : walker.where();
    // Màn dọc hẹp ngang: mở góc nhìn để vẫn thấy đường hai bên.
    if (!gl.xr.isPresenting) {
      const base = camera.aspect < 0.8 ? 72 : 55;
      // Càng nhanh góc nhìn càng mở: thấy ngay là mình đang phóng, không cần nhìn đồng hồ.
      const rush = riding && !CALM ? Math.min(1, Math.max(0, s.v - RUSH_FROM) / RUSH_SPAN) : 0;
      const want = base + rush * RUSH_FOV;
      const gap = want - camera.fov;
      const fov = Math.abs(gap) > 20 ? want : camera.fov + gap * (1 - Math.exp(-dt * 3));
      if (Math.abs(camera.fov - fov) > 0.01) {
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
      <group ref={body}>
        {model ? <primitive object={model.root} /> : null}
        {rider ? <primitive object={rider.root} /> : null}
      </group>
      <group ref={herd}>
        {built ? <Parked cars={parked} near={nearLot} heightAt={heightAt} /> : null}
      </group>
      <group ref={others}>{built ? <Others crowd={crowd} heightAt={heightAt} /> : null}</group>
      {/* Lúc xuống xe chụp ảnh thì ẩn: ảnh chỉ còn vạch sơn thật của bãi. */}
      <group ref={marks}>
        {zone ? <ZoneEdge zone={zone} live={live} /> : null}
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
  /** Vùng xe được đi (tọa độ cảnh). */
  zone: Zone | null;
  /** Những người đang lái cùng lúc; mã xe của mình. */
  crowd: Crowd;
  /** Xe đang đỗ sẵn trong các bãi. */
  parked: readonly Placed[];
  code: string;
  type: VehicleType;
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
  zone,
  crowd,
  parked,
  code,
  type,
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
            zone={zone}
            crowd={crowd}
            parked={parked}
            code={code}
            type={type}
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
