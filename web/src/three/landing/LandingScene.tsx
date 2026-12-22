// Cảnh 3D của trang mở đầu (Epic 14, đợt E): một Canvas R3F toàn màn hình nằm dưới lớp chữ HTML. Máy quay đọc
// tiến độ cuộn thật (rig.ts), đi qua studio và điện thoại khổng lồ, Cơ sở N của Epic 13, mặt nổi A–B–N và dải
// tuyến. Một tone mapping ACES ở cuối chuỗi hậu kỳ cho cả cú máy (studio và ngoài trời nằm chung một cú).
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  CanvasTexture,
  Color,
  type Group,
  type Material,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector3,
} from "three";
import { loadModel } from "@/three/models";
import { Daylight } from "@/three/scene/Daylight";
import { FarFields } from "@/three/scene/FarFields";
import { Fleet, fleetSlots, type KeepClear } from "@/three/scene/Fleet";
import { sceneToPlan } from "../../../../tools/models/src/campus/plan";
import { type Anim, animAt, k01 } from "./anim";
import { BayGlow } from "./BayGlow";
import { beatAt, clamp, ramp, smooth } from "./beats";
import { Landmarks, Riders } from "./Landmarks";
import { LeafLight } from "./LeafLight";
import { GiantPhone } from "./Phone";
import { BIKE_ROUTE, EBIKE_ROUTE, fwd, N05_HOME, N05_HOME_BEARING, N05_ROUTE } from "./path";
import { loadPhoneMap } from "./phoneMapView";
import { flightAt, scrollProgress, stepProgress } from "./progress";
import { Relief } from "./Relief";
import { RouteStrip } from "./RouteStrip";
import { applyCam, bikeK, ebikeK, type Frame, frameAt, n05Pose, trackFor } from "./rig";
import { floorY, Studio } from "./Studio";
import type { MapDot } from "./screens";
import { live, useLanding } from "./store";
import { LOW_PCT, lockLift, lowVehicleOpacity, unlockedAt } from "./story";
import { shadows, useGlb } from "./useGlb";
import { ZoneOutline } from "./ZoneOutline";

/** Mốc tiến độ vẽ thử lúc tải để biên dịch hết shader và tải texture lên GPU trước khi người xem cuộn. */
const WARM = [0, 0.09, 0.11, 0.16, 0.27, 0.33, 0.38, 0.5, 0.66, 0.72, 0.8, 0.84, 0.9, 0.95, 1, 0];
/** Các mô hình phải tải xong trước khi bỏ màn chờ (tổng khoảng 3,8 MB, xem verify của tools/models). */
export const LANDING_MODELS = [
  "/models/campus-n.glb",
  "/models/scooter-n05.glb",
  "/models/phone.glb",
  "/models/studio.glb",
  "/models/relief-abn.glb",
  "/models/scooter-lod.glb",
  "/models/ebike-mid.glb",
  "/models/bike-mid.glb",
] as const;
/** Đàn xe trang mở đầu: máy đứng cách 2–8 m nên xe đạp điện, xe đạp dùng bản chi tiết vừa. */
const FLEET_MODELS = ["scooter-lod", "ebike-mid", "bike-mid"] as const;

/** Mặt đất campus theo cú chuyển 0 → 1: dưới sàn studio lúc đầu, lên ngang 0 khi sàn dâng xong. */
function groundY(a: Anim, u: number): number {
  return floorY(a) + (-0.6 + 0.85 * smooth(ramp(k01(u), 0.36, 0.6)));
}

type Focus = { x: number; y: number; z: number; half: number };

function Rig({
  anim,
  focus,
  ready,
}: {
  anim: React.RefObject<Anim>;
  focus: React.RefObject<Focus>;
  ready: () => void;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const fr = useRef<Frame | null>(null);
  const warm = useRef<number[] | null>(null);
  const warmed = useRef(false);
  const assets = useLanding((s) => s.assetsReady);

  // Tải xong mô hình: chờ hai khung cho các lớp gắn bản clone vào cảnh, biên dịch shader (compileAsync) rồi
  // vẽ thử các mốc WARM mỗi khung một mốc.
  useEffect(() => {
    if (!assets || warmed.current) return;
    warmed.current = true;
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        gl.compileAsync(scene, camera)
          .catch(() => undefined)
          .then(() => {
            warm.current = [...WARM];
          });
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [assets, gl, scene, camera]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.1, dtRaw);
    live.w = size.width;
    live.h = size.height;
    const portrait = size.width / Math.max(1, size.height) < 0.8;
    const st = useLanding.getState();
    if (st.portrait !== portrait) useLanding.setState({ portrait });
    const doc = document.documentElement;
    live.uScroll = scrollProgress(window.scrollY, doc.scrollHeight, window.innerHeight);
    if (warm.current?.length) {
      live.u = warm.current.shift() as number;
      if (!warm.current.length) {
        warm.current = null;
        live.u = live.uScroll;
        ready();
      }
    } else if (live.flight) {
      const f = live.flight;
      const t = performance.now() / 1000 - f.t;
      live.u = flightAt(f.from, f.to, t, f.dur);
      if (t >= f.dur) live.flight = null;
    } else {
      live.u = stepProgress(live.u, live.uScroll, dt, st.reduced);
    }
    const frame = frameAt(trackFor(portrait), live.u, fr.current ?? undefined);
    fr.current = frame;
    const { d, frameH, alt } = applyCam(camera, frame, size.width, size.height, portrait);
    live.dist = d;
    live.frameH = frameH;
    live.alt = alt;
    live.camera = camera;
    animAt(live.u, alt, anim.current);
    const fog = scene.fog as { near: number; far: number } | null;
    if (fog) {
      fog.near = d + 1.6 * frameH + 150;
      fog.far = d + 6 * frameH + 2500;
    }
    const f = focus.current;
    f.x = frame.target.x;
    f.y = frame.target.y;
    f.z = frame.target.z;
    // Nửa bề rộng vùng bóng theo khung hình, làm tròn theo bậc 1,25 lần để không co giãn liên tục.
    const raw = clamp(frameH * 0.9 + Math.min(d, 4000) * 0.45, 9, 1500);
    f.half = 1.25 ** Math.ceil(Math.log(raw) / Math.log(1.25));
    const beat = beatAt(live.uScroll);
    if (st.beat !== beat) useLanding.setState({ beat });
    // Đang vẽ thử các mốc tiến độ (làm nóng shader): không cập nhật lớp chữ, kẻo chữ mọi nhịp chớp lên.
    if (!warm.current) for (const l of live.listeners) l(dt);
  }, -2);
  return null;
}

function CampusLayer({
  anim,
  onError,
}: {
  anim: React.RefObject<Anim>;
  onError: (e: unknown) => void;
}) {
  const root = useGlb("/models/campus-n.glb", onError, (scene) =>
    scene.traverse((o: Object3D) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const ground = o.name.startsWith("ground_") && !/curb|bank|lawn/.test(o.name);
      m.castShadow = !ground;
      m.receiveShadow = true;
    }),
  );
  const group = useRef<Group>(null);
  const block = useRef<Object3D | null>(null);
  useEffect(() => {
    if (!root) return;
    block.current = root.getObjectByName("campus_block") ?? null;
    // Lưới mặt đất (sân, đường, vỉa hè, mặt bãi) để xe dò độ cao bánh: không gồm cây, đèn, mái che.
    const ground: Mesh[] = [];
    root.traverse((o) => {
      const m = o as Mesh;
      if (
        m.isMesh &&
        !(m as { isInstancedMesh?: boolean }).isInstancedMesh &&
        /^ground_|_pad$|_edge$/.test(o.name)
      )
        ground.push(m);
    });
    groundMeshes.current = ground;
    const flat = root.getObjectByName("campus_flat");
    if (flat) flat.visible = false;
  }, [root]);
  useFrame(() => {
    const a = anim.current;
    if (!a || !group.current) return;
    group.current.position.y = groundY(a, live.u);
    // Nhịp 0: màn điện thoại khổng lồ còn che kín thì ẩn campus (hồ và kênh trải ra ngoài mép màn, lộ thành vệt
    // xanh trên sàn studio); màn bắt đầu mờ thì hiện lại cho cú chuyển 0 → 1.
    group.current.visible = a.screenOp < 0.999 || a.rise > 0.002;
    if (block.current) {
      block.current.scale.y = Math.max(0.001, a.rise);
      block.current.visible = a.rise > 0.002;
    }
  });
  return root ? (
    <group ref={group}>
      <primitive object={root} />
    </group>
  ) : null;
}

/** Lưới mặt đất của campus-n (CampusLayer ghi khi tải xong), để xe dò độ cao mặt đất dưới bánh. */
const groundMeshes: { current: Mesh[] } = { current: [] };
const ray = new Raycaster();
const DOWN = new Vector3(0, -1, 0);
const probe = new Vector3();
/**
 * Độ cao mặt đất campus tại (x, z) so với gốc nhóm campus: tia bắn xuống từ 1 m (dưới mái che bãi, trên mặt bãi
 * nâng 0,15 m và bó vỉa). Không trúng thì null. Cập nhật ma trận các lưới trước khi dò: nhóm campus vừa dời theo
 * cú chuyển 0 → 1 trong chính khung này mà ma trận thế giới chưa kịp tính lại.
 */
function groundAt(x: number, z: number, base: number): number | null {
  for (const m of groundMeshes.current) m.updateWorldMatrix(true, false);
  probe.set(x, base + 1, z);
  ray.set(probe, DOWN);
  ray.far = 2;
  const hit = ray.intersectObjects(groundMeshes.current, false)[0];
  return hit ? hit.point.y - base : null;
}

/** Chiếc N-05 chi tiết: đỗ ở Bãi giảng đường, chạy theo tuyến trong nhịp 3, rẽ vào một ô ở Bãi tòa N1. */
function Hero({ anim, onError }: { anim: React.RefObject<Anim>; onError: (e: unknown) => void }) {
  const root = useGlb("/models/scooter-n05.glb", onError, (r) => shadows(r));
  const group = useRef<Group>(null);
  const last = useRef({ x: Number.NaN, z: Number.NaN, h: 0 });
  // Đèn sàn và chốt khóa bánh diễn mở khóa (nhịp 2a) và khóa (nhịp 4). Vật liệu dải đèn sao riêng: GLTF dùng
  // chung bộ nhớ đệm với trang dev.
  const lock = useMemo(() => {
    if (!root) return null;
    const pin = root.getObjectByName("wheel_lock_pin") ?? null;
    const strips: MeshStandardMaterial[] = [];
    root.getObjectByName("light_strip")?.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as MeshStandardMaterial).clone();
      mesh.material = m;
      strips.push(m);
    });
    const qr = scuffQr(root);
    return {
      pin,
      strips,
      qr,
      lit: null as boolean | null,
      redIntensity: strips[0]?.emissiveIntensity ?? 1,
    };
  }, [root]);
  // Vật liệu và texture sao riêng cho xe này: dọn khi rời trang (GLTF gốc nằm trong bộ nhớ đệm, không đụng tới).
  useEffect(
    () => () => {
      for (const m of lock?.strips ?? []) m.dispose();
      lock?.qr?.dispose();
    },
    [lock],
  );
  useFrame(() => {
    const a = anim.current;
    const g = group.current;
    if (!a || !g) return;
    if (lock) {
      if (lock.pin) lock.pin.position.y = 0.03 * lockLift(live.u);
      const lit = unlockedAt(live.u);
      if (lock.lit !== lit) {
        lock.lit = lit;
        for (const m of lock.strips) {
          m.color.copy(lit ? LIGHT_ON : LIGHT_OFF);
          m.emissive.copy(lit ? LIGHT_ON : LIGHT_OFF);
          // Bạc hà ở cường độ gốc (3) cháy thành trắng: hạ xuống để thấy rõ đỏ đổi sang bạc hà.
          m.emissiveIntensity = lit ? 1.1 : lock.redIntensity;
        }
      }
    }
    const p = n05Pose(live.u);
    const base = groundY(a, live.u);
    // Mặt bãi nâng 0,15 m, mặt đường 0,08 m: dò lại khi xe đã nhích quá 5 cm.
    const L = last.current;
    // Chưa tải xong campus thì chưa nhớ kết quả (lần dò đầu trúng 0 sẽ bị giữ mãi khi xe đứng yên).
    if (!(Math.abs(p.x - L.x) < 0.05 && Math.abs(p.z - L.z) < 0.05)) {
      const h = groundMeshes.current.length ? groundAt(p.x, p.z, base) : null;
      // Không trúng (campus chưa tải xong) thì chưa nhớ, lần sau dò lại.
      L.h = h ?? 0;
      L.x = h === null ? Number.NaN : p.x;
      L.z = h === null ? Number.NaN : p.z;
    }
    g.position.set(p.x, base + L.h, p.z);
    // Mô hình hướng +X (hướng 90°): quay quanh trục đứng để đầu xe theo hướng b.
    g.rotation.y = ((90 - p.b) * Math.PI) / 180;
    g.visible = a.rise > 0.55;
  });
  return root ? (
    <group ref={group}>
      <primitive object={root} />
    </group>
  ) : null;
}

/**
 * Nhãn QR của N-05 trầy và bạc màu ở phần mã (nhịp 2a "Không quét được thì nhập mã"); dòng chữ mã xe phía dưới
 * vẫn nét. Ảnh nhãn 1024 × 1408 (`textures.ts`): mã QR chiếm khoảng 1000 px trên, chữ mã ở dưới.
 */
function scuffQr(root: Object3D): { dispose: () => void } | null {
  let mesh: Mesh | null = null;
  root.getObjectByName("qr_label")?.traverse((o) => {
    if (!mesh && (o as Mesh).isMesh) mesh = o as Mesh;
  });
  const m = mesh as Mesh | null;
  const mat = m?.material as MeshStandardMaterial | undefined;
  const src = mat?.map?.image as
    | (CanvasImageSource & { width: number; height: number })
    | undefined;
  if (!m || !mat?.map || !src?.width) return null;
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext("2d");
  if (!g) return null;
  g.drawImage(src, 0, 0);
  const sx = c.width / 1024;
  const sy = c.height / 1408;
  // Bạc màu: phủ trắng mờ không đều trên vùng mã.
  const fade = g.createRadialGradient(560 * sx, 470 * sy, 60 * sx, 520 * sx, 500 * sy, 620 * sx);
  fade.addColorStop(0, "rgba(253,253,252,0.62)");
  fade.addColorStop(1, "rgba(253,253,252,0.18)");
  g.fillStyle = fade;
  g.fillRect(40 * sx, 40 * sy, 944 * sx, 940 * sy);
  // Vệt trầy và vệt nước khô.
  g.strokeStyle = "rgba(253,253,252,0.92)";
  g.lineCap = "round";
  for (const [ax, ay, bx, by, w] of [
    [120, 260, 900, 760, 46],
    [200, 820, 860, 330, 28],
    [430, 90, 610, 600, 34],
    [90, 540, 520, 980, 22],
  ]) {
    g.lineWidth = w * sx;
    g.beginPath();
    g.moveTo(ax * sx, ay * sy);
    g.quadraticCurveTo(((ax + bx) / 2 + 40) * sx, ((ay + by) / 2 - 30) * sy, bx * sx, by * sy);
    g.stroke();
  }
  const tex = new CanvasTexture(c);
  tex.flipY = mat.map.flipY;
  tex.colorSpace = mat.map.colorSpace;
  tex.anisotropy = 8;
  const next = mat.clone();
  next.map = tex;
  m.material = next;
  return {
    dispose: () => {
      tex.dispose();
      next.dispose();
    },
  };
}

/** Scooter pin yếu ở Bãi giảng đường: mờ đi ở nhịp 1 (app ẩn xe dưới 20% khỏi bản đồ), hiện lại sau đó. */
function LowBatteryScooter({ matrix }: { matrix: Matrix4 }) {
  const mats = useRef<Material[]>([]);
  const root = useGlb("/models/scooter-lod.glb", undefined, (r) => {
    shadows(r);
    r.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as Material).clone();
      m.transparent = true;
      mesh.material = m;
      mats.current.push(m);
    });
  });
  useEffect(
    () => () => {
      for (const m of mats.current) m.dispose();
      mats.current = [];
    },
    [],
  );
  const group = useRef<Group>(null);
  useFrame(() => {
    const o = lowVehicleOpacity(live.u);
    // Xe này chỉ có vai ở nhịp 1; máy sang nhịp 2a (cận nhãn QR) thì nó rời cảnh để các khung sau gọn.
    if (group.current) group.current.visible = live.u < 0.232;
    for (const m of mats.current) {
      m.opacity = o;
      m.depthWrite = o > 0.99;
    }
  });
  // Gán khi mô hình đã tải (trước đó nhóm chưa gắn vào cảnh).
  useEffect(() => {
    if (root) group.current?.matrix.copy(matrix);
  }, [matrix, root]);
  return root ? (
    <group ref={group} matrixAutoUpdate={false}>
      <primitive object={root} />
    </group>
  ) : null;
}

/** Màu dải đèn sàn: đỏ khi khóa, bạc hà khi mở (DESIGN: danger, mint). */
const LIGHT_OFF = new Color("#e5484d");
const LIGHT_ON = new Color("#d1ffca");

/** Đàn xe đi theo mặt đất campus, chỉ hiện khi khối nhà đã mọc (không lơ lửng trong cú chuyển 0 → 1). */
function FleetLayer({
  anim,
  children,
}: {
  anim: React.RefObject<Anim>;
  children: React.ReactNode;
}) {
  const group = useRef<Group>(null);
  useFrame(() => {
    const a = anim.current;
    const g = group.current;
    if (!a || !g) return;
    g.position.y = groundY(a, live.u);
    g.visible = a.rise > 0.55;
  });
  return <group ref={group}>{children}</group>;
}

/** Nền ruộng của cảnh gần: đi theo mặt đất campus, mờ dần khi mặt nổi thành phố hiện. */
function Fields({ anim }: { anim: React.RefObject<Anim> }) {
  const mesh = useRef<Mesh>(null);
  useFrame(() => {
    const a = anim.current;
    const m = mesh.current;
    if (!a || !m) return;
    m.position.y = groundY(a, live.u) - 0.05;
    const mat = m.material as MeshStandardMaterial;
    const o = 1 - a.reliefOn;
    // Đổi transparent phải biên dịch lại shader (three gắn define OPAQUE theo cờ này), nên chỉ đổi khi cần.
    const t = o < 0.999;
    if (mat.transparent !== t) {
      mat.transparent = t;
      mat.needsUpdate = true;
    }
    mat.opacity = o;
    mat.depthWrite = o > 0.5;
    m.visible = o > 0.002;
  });
  return <FarFields meshRef={mesh} />;
}

const ROUTE_EBIKE = EBIKE_ROUTE;
const ROUTE_BIKE = BIKE_ROUTE;

// Tiến độ vẽ các dải tuyến (theo bản thử v4).
const n05Draw = () => smooth(ramp(live.u, 0.313, 0.345));
const n05Op = () => (live.u < 0.3 ? 0 : 1 - smooth(ramp(live.u, 0.63, 0.68)));
const ebikeDraw = () => ebikeK(live.u);
const bikeDraw = () => bikeK(live.u);
const cityOp = () => smooth(ramp(live.u, 0.83, 0.85));
const bikeOp = () => smooth(ramp(live.u, 0.915, 0.93));
const zoneOp = () => smooth(ramp(live.u, 0.858, 0.884));

/** Bản dev: ?fx=nofleet,nohero,nocampus,norelief,nofields,nostrip tắt từng lớp để dò lỗi hình. */
const FX = new Set(
  import.meta.env.DEV
    ? (new URLSearchParams(window.location.search).get("fx") ?? "").split(",")
    : [],
);

export function LandingScene({
  fleet,
  quota,
  batteries,
  onReady,
  onError,
}: {
  /** Số xe sẵn sàng ở Cơ sở N (API công khai). */
  fleet: number;
  /** Số xe đàn (không kể N-05) của từng bãi Cơ sở N theo tên, từ API công khai; null khi API chưa trả. */
  quota: Readonly<Record<string, number>> | null;
  /** % pin các scooter sẵn sàng ở Bãi giảng đường (API công khai), cho thẻ pin nhịp 1. */
  batteries: number[];
  onReady: () => void;
  onError: (e: unknown) => void;
}) {
  const anim = useRef<Anim>(animAt(0, 1000));
  const focus = useRef<Focus>({ x: 0, y: 0, z: 0, half: 300 });
  // Tải trước mọi GLB của trang (loadModel có bộ nhớ đệm, các lớp dùng chung lời hứa đó).
  useEffect(() => {
    let alive = true;
    Promise.all([...LANDING_MODELS.map((u) => loadModel(u)), loadPhoneMap()])
      .then(() => {
        if (alive) useLanding.setState({ assetsReady: true });
      })
      .catch((e: unknown) => {
        if (alive) onError(e);
      });
    return () => {
      alive = false;
    };
  }, [onError]);
  // Chừa chỗ N-05: quanh chỗ đỗ đầu ở Bãi giảng đường (cho khung nhịp 1 thoáng) và đúng ô trả xe ở Bãi tòa N1.
  // Nhịp 1: một ô scooter gần N-05 để riêng cho chiếc pin yếu (mờ đi khi app ẩn nó), các scooter gần nhất mang
  // thẻ pin với số thật từ API.
  const { keepClear, lowSlot, tagSpots } = useMemo(() => {
    const park = N05_ROUTE.at(N05_ROUTE.len);
    const base: KeepClear[] = [
      [N05_HOME[0], N05_HOME[1], 2.6],
      [park[0], park[1], 0.6],
    ];
    const v = new Vector3();
    const nearScooters = (keep: KeepClear[]) =>
      fleetSlots(fleet, keep, undefined, quota ?? undefined)
        .filter((s) => s.type === 0)
        .map((s) => ({ s, p: v.setFromMatrixPosition(s.matrix).clone() }))
        .sort(
          (a, b) =>
            Math.hypot(a.p.x - N05_HOME[0], a.p.z - N05_HOME[1]) -
            Math.hypot(b.p.x - N05_HOME[0], b.p.z - N05_HOME[1]),
        )
        .filter((o) => Math.hypot(o.p.x - N05_HOME[0], o.p.z - N05_HOME[1]) < 16);
    // Xe pin yếu đỗ ngay ô bên phải N-05 (cùng hướng, phía máy nhịp 1 nhìn thấy), để cảnh nó mờ đi nằm ở tiền cảnh nhịp 1.
    const [lx, lz] = fwd(N05_HOME_BEARING + 90);
    const lowPos = new Vector3(N05_HOME[0] + lx * 1.1, 0.15, N05_HOME[1] + lz * 1.1);
    const lowSlot = new Matrix4().compose(
      lowPos,
      new Quaternion().setFromAxisAngle(
        new Vector3(0, 1, 0),
        ((90 - N05_HOME_BEARING) * Math.PI) / 180,
      ),
      new Vector3(1, 1, 1),
    );
    return {
      keepClear: base,
      lowSlot,
      tagSpots: nearScooters(base)
        .slice(0, 2)
        .map((o) => o.p),
    };
  }, [fleet, quota]);
  useEffect(() => {
    const tags = tagSpots.map((p, i) => ({
      x: p.x,
      y: 1.45,
      z: p.z,
      pct: batteries[i % Math.max(1, batteries.length)] ?? 0,
      low: false,
    }));
    if (batteries.length === 0) tags.length = 0;
    tags.push({ x: N05_HOME[0], y: 1.15, z: N05_HOME[1], pct: 82, low: false });
    if (lowSlot) {
      const p = new Vector3().setFromMatrixPosition(lowSlot);
      tags.push({ x: p.x, y: 1.12, z: p.z, pct: LOW_PCT, low: true });
    }
    live.battery = tags;
    return () => {
      live.battery = [];
    };
  }, [tagSpots, lowSlot, batteries]);
  // Đàn xe Cơ sở N: cùng một danh sách chỗ đỗ cho xe 3D và chấm trên màn điện thoại (nhịp 0), để chấm trên
  // màn đúng là xe trong cảnh.
  const mapDots = useMemo(() => {
    const TYPES = ["e_scooter", "e_bike", "bike"] as const;
    const v = new Vector3();
    return fleetSlots(fleet, keepClear, undefined, quota ?? undefined).map((slot): MapDot => {
      v.setFromMatrixPosition(slot.matrix);
      return { plan: sceneToPlan([v.x, v.z]), type: TYPES[slot.type] };
    });
  }, [fleet, keepClear, quota]);
  const failed = useCallback(
    (e: unknown) => {
      onError(e);
    },
    [onError],
  );
  const ready = useCallback(() => {
    useLanding.setState({ ready: true });
    onReady();
  }, [onReady]);

  return (
    <Canvas
      flat
      shadows="percentage"
      dpr={[1, 1.5]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ fov: 30, near: 0.1, far: 20_000, position: [0, 500, 500] }}
      // Mất ngữ cảnh WebGL (điện thoại thiếu bộ nhớ, chuyển tab lâu): lùi về trang tĩnh thay vì để màn trống.
      onCreated={({ gl }) =>
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          onError(new Error("Mất ngữ cảnh WebGL"));
        })
      }
      aria-hidden
    >
      <Rig anim={anim} focus={focus} ready={ready} />
      <Daylight shadowFocus={focus} studio />
      <Studio anim={anim} onError={failed} />
      <LeafLight anim={anim} />
      <GiantPhone anim={anim} dots={mapDots} onError={failed} />
      {FX.has("nofields") ? null : <Fields anim={anim} />}
      {FX.has("nocampus") ? null : <CampusLayer anim={anim} onError={failed} />}
      {FX.has("norelief") ? null : <Relief anim={anim} onError={failed} />}
      {FX.has("nohero") ? null : <Hero anim={anim} onError={failed} />}
      <BayGlow />
      {FX.has("nofleet") ? null : (
        <FleetLayer anim={anim}>
          <Fleet
            count={fleet}
            keepClear={keepClear}
            quota={quota ?? undefined}
            models={FLEET_MODELS}
          />
          {lowSlot ? <LowBatteryScooter matrix={lowSlot} /> : null}
        </FleetLayer>
      )}
      {FX.has("nostrip") ? null : (
        <RouteStrip
          points={N05_ROUTE.points}
          y={0.14}
          px={2.5}
          minM={0.32}
          progress={n05Draw}
          opacity={n05Op}
        />
      )}
      <RouteStrip
        points={ROUTE_EBIKE}
        y={1.2}
        px={5}
        minM={6}
        core="#005f69"
        edge="#fdfdfc"
        overAlt={700}
        progress={ebikeDraw}
        opacity={cityOp}
      />
      <RouteStrip
        points={ROUTE_BIKE}
        y={1.2}
        px={5}
        minM={6}
        core="#005f69"
        edge="#fdfdfc"
        overAlt={700}
        progress={bikeDraw}
        opacity={bikeOp}
      />
      <ZoneOutline opacity={zoneOp} />
      <Landmarks />
      <Riders />
      <EffectComposer multisampling={0}>
        {/* Bóng tiếp xúc màu nâu ấm (màu lam làm bóng studio ngả tím). */}
        <N8AO
          aoRadius={4}
          distanceFalloff={1.2}
          intensity={2.4}
          color="#2a241e"
          quality="medium"
          halfRes
        />
        {/* Không dùng Bloom: một điểm ảnh NaN hoặc vô cực ở vài góc máy (khổ dọc u 0,655) làm Bloom loang đen cả
            khung. Quầng sáng của điểm phát sáng không đáng rủi ro đó. */}
        <Vignette offset={0.3} darkness={0.3} />
        {/* Tone mapping trước khử răng cưa: SMAA làm việc trên màu cuối (màn điện thoại nhịp 0 đưa vào giá trị HDR
            lớn để giữ đúng màu giao diện, khử răng cưa trước tone mapping sẽ ăn mòn nét chữ). */}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <SMAA />
      </EffectComposer>
    </Canvas>
  );
}
