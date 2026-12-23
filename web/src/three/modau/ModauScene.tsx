// Khung 3D của trang mở đầu mới. Story 14.11: ánh sáng thời gian thực có AO như bản thử cổng b, thế giới dựng dần
// theo chương đã tải, chuyển động nền tắt khi giảm chuyển động. Story 14.12: máy quay đi theo đường bay `rig.ts`
// đọc tiến độ cuộn đã làm mượt (`live.u`); sương, vùng bóng, mặt cắt gần xa, độ sâu trường ảnh đổi theo khung.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Bloom,
  BrightnessContrast,
  DepthOfField,
  EffectComposer,
  HueSaturation,
  N8AO,
  SMAA,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import type { BloomEffect, DepthOfFieldEffect } from "postprocessing";
import { ToneMappingMode } from "postprocessing";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type Fog,
  HalfFloatType,
  type InstancedMesh,
  type Light,
  type Mesh,
  type Object3D,
  PerspectiveCamera,
  Raycaster,
  type Scene,
  type Texture,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { Daylight } from "@/three/scene/Daylight";
import { dusk } from "./chang";
import { RoadGrass } from "./grass";
import { SunTint, sunAt } from "./light";
import { live } from "./live";
import { Look } from "./look";
import {
  clipPlanes,
  type Frame,
  flightFrame,
  frameAt,
  frameDistance,
  lensAt,
  rideRate,
} from "./rig";
import { clearStands, smallScreen, updateStands } from "./stand";
import { clamp, craneMix, lerp, stepProgress } from "./story";
import { World } from "./World";

type ShadowFocus = { x: number; y: number; z: number; half: number };

declare global {
  interface Window {
    /** Dò (bản dev): khoảng cách gần nhất từ máy tới vật ở từng tiến độ, để tìm chỗ máy xuyên nhà, cây. */
    __modauProbe?: (us: number[], portrait?: boolean) => { u: number; d: number; hit: string }[];
  }
}

const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0.7, 0.7, 0],
  [-0.7, 0.7, 0],
  [0, 0.7, 0.7],
  [0, 0.7, -0.7],
].map(([x, y, z]) => new Vector3(x, y, z).normalize());

/** Gắn hàm dò va chạm của đường bay (chỉ bản dev): tia ngắn ra mười hướng quanh vị trí máy. */
function Probe() {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __modauGl: unknown }).__modauGl = { scene, gl, camera };
    const ray = new Raycaster();
    ray.far = 3;
    window.__modauProbe = (us, portrait = false) =>
      us.map((u) => {
        const f = frameAt(u, portrait);
        const o = new Vector3(...f.pos);
        let d = Number.POSITIVE_INFINITY;
        let hit = "";
        for (const dir of DIRS) {
          ray.set(o, dir);
          const h = ray.intersectObjects(scene.children, true)[0];
          if (h && h.distance < d) {
            d = h.distance;
            hit = h.object.name || h.object.parent?.name || h.object.type;
          }
        }
        return { u, d, hit };
      });
    return () => {
      window.__modauProbe = undefined;
    };
  }, [scene, gl, camera]);
  return null;
}

/** Bậc nửa bề rộng vùng bóng (m): mỗi bậc rộng hơn bậc trước 1,25 lần. */
const SHADOW_STEP = 1.25;

/**
 * Nửa bề rộng vùng bóng đi theo bậc, không trượt liên tục: cỡ texel của bản đồ bóng đổi từng khung thì mọi viền bóng
 * bò theo. `now` là bậc đang dùng, giữ nguyên khi `want` còn nằm trong bậc (trừ hao 4% để không nhảy qua lại).
 */
function shadowHalf(want: number, now: number): number {
  const w = Math.min(2500, Math.max(40, want));
  if (w <= now && w > (now / SHADOW_STEP) * 0.96) return now;
  return Math.min(
    2500,
    40 * SHADOW_STEP ** Math.ceil(Math.log(w / 40) / Math.log(SHADOW_STEP) - 1e-6),
  );
}

/**
 * Máy quay theo tiến độ: làm mượt `live.u` về `live.goal` (hoặc theo cú bay), đặt máy, rồi chỉnh sương, vùng bóng,
 * mặt cắt và độ sâu trường ảnh theo khoảng nhìn. `onTick` báo tiến độ của hình cho trang (đổi nắng, chương tải).
 */
function CameraRig({
  portrait,
  shadow,
  dof,
  bloom,
  onTick,
}: {
  portrait: boolean;
  shadow: ShadowFocus;
  dof: React.RefObject<DepthOfFieldEffect | null>;
  bloom: React.RefObject<BloomEffect | null>;
  onTick: (u: number) => void;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  useFrame(({ clock }, delta) => {
    const dt = Math.min(0.1, delta);
    const f = live.flight;
    let fr: Frame;
    if (f) {
      if (f.t < 0) f.t = clock.getElapsedTime();
      const k = clamp((clock.getElapsedTime() - f.t) / f.dur);
      fr = flightFrame(f.from, f.to, k, portrait);
      // Chữ chương đang xem tắt ở nửa đầu, chương cuối hiện ở nửa sau.
      live.u = k < 0.5 ? f.from : f.to;
      live.fade = Math.abs(1 - 2 * k);
      if (k >= 1) {
        live.flight = null;
        live.fade = 1;
      }
    } else {
      live.u = stepProgress(live.u, live.goal, dt, live.reduced, rideRate);
      fr = frameAt(live.u, portrait);
    }
    const d = frameDistance(fr);
    const planes = clipPlanes(fr, f ? undefined : live.u);
    camera.position.set(...fr.pos);
    camera.fov = fr.fov;
    camera.near = planes.near;
    camera.far = planes.far;
    camera.updateProjectionMatrix();
    camera.lookAt(...fr.target);
    // Sương xa dày dần khi máy lên cao (cú cẩu), nhưng không nuốt mất chỗ máy đang nhìn.
    const fog = scene.fog as Fog | null;
    if (fog) {
      const c = craneMix(live.u);
      fog.near = Math.max(420 * (1 - c) + d * 0.9 * c, d * 1.2);
      fog.far = Math.max(2600, d * 4);
      // Trong phố lúc chập tối, sương sà gần hơn: nhà xa nhòa dần thành lớp, cuối phố không lộ mép dựng.
      const n = dusk(live.u);
      fog.near = lerp(fog.near, 90, n);
      fog.far = lerp(fog.far, 1500, n);
    }
    shadow.x = fr.target[0];
    shadow.y = 0;
    shadow.z = fr.target[2];
    shadow.half = shadowHalf(d * 1.1, shadow.half);
    const e = dof.current;
    if (e) {
      // Vòng nhòe tính khoảng cách từ near/far của máy; bộ CoC chỉ chép lúc dựng, nên chép lại mỗi khung (soát
      // 14.12: near đổi từ 0,08 tới 40 làm khoảng cách sai hàng chục lần, nhòe cả điểm nét).
      e.cocMaterial.adoptCameraSettings(camera);
      const lens = lensAt(live.u, portrait);
      e.cocMaterial.worldFocusDistance = d;
      e.cocMaterial.worldFocusRange = lens.range;
      e.bokehScale = lens.scale;
    }
    // Quầng sáng quanh đèn chỉ có lúc trời chập tối.
    if (bloom.current) bloom.current.intensity = 0.85 * dusk(live.u);
    updateStands(camera, gl.domElement.height, shadow, !portrait);
    onTick(live.u);
  });
  useEffect(() => clearStands, []);
  return null;
}

/** Khung đích giống khung của bộ hiệu ứng: shader dịch sẵn phải cùng không gian màu, không thì trình duyệt dịch lại. */
const WARM_TARGET = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: true });

const WARM_LAYER = 31;
const warmCam = new PerspectiveCamera(50, 1, 0.1, 4000);
warmCam.layers.set(WARM_LAYER);
/**
 * Vẽ riêng một vật bằng đúng vật liệu và đèn của cảnh vào ô 1 điểm. Biên dịch xong chưa đủ: Direct3D chỉ dựng bản
 * shader cuối và đưa ma trận bản sao lên card ở lần vẽ đầu tiên, nên vật nào vào khung lần đầu là phim khựng.
 */
function warmDraw(gl: WebGLRenderer, scene: Scene, target: WebGLRenderTarget, m: Mesh) {
  const hidden: Object3D[] = [];
  let top: Object3D = m;
  for (let p: Object3D | null = m; p; p = p.parent) {
    if (!p.visible) {
      p.visible = true;
      hidden.push(p);
    }
    top = p;
  }
  // Vật đã gỡ khỏi cảnh trong lúc chờ.
  if (top === scene) {
    const im = m as InstancedMesh;
    const count = im.isInstancedMesh ? im.count : 0;
    if (im.isInstancedMesh && count === 0) im.count = 1;
    const culled = m.frustumCulled;
    m.frustumCulled = false;
    m.layers.enable(WARM_LAYER);
    const was = gl.getRenderTarget();
    const [auto, matrix] = [gl.shadowMap.autoUpdate, scene.matrixWorldAutoUpdate];
    gl.shadowMap.autoUpdate = false;
    scene.matrixWorldAutoUpdate = false;
    gl.setRenderTarget(target);
    gl.render(scene, warmCam);
    gl.setRenderTarget(was);
    gl.shadowMap.autoUpdate = auto;
    scene.matrixWorldAutoUpdate = matrix;
    m.layers.disable(WARM_LAYER);
    m.frustumCulled = culled;
    if (im.isInstancedMesh) im.count = count;
  }
  for (const p of hidden) p.visible = false;
}

/**
 * Làm nóng mô hình vừa tải để máy bay tới chương mới không khựng: dịch shader chạy nền (`compileAsync`), rồi mỗi khung
 * đưa vài texture và lưới lên card, kể cả nhóm đang ẩn (phố, sa bàn) và vật ngoài khung nhìn.
 */
function Warmup({ ready }: { ready: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const done = useRef(new WeakSet<object>());
  const queue = useRef<(() => void)[]>([]);
  const rig = useMemo(() => ({ target: WARM_TARGET() }), []);
  useEffect(() => () => rig.target.dispose(), [rig]);
  useEffect(() => {
    if (ready < 0) return;
    // Chờ mô hình chương mới gắn vào cảnh (thay cây, bụi mất thêm chừng nửa giây).
    const run = () => {
      const old = gl.getRenderTarget();
      gl.setRenderTarget(rig.target);
      gl.compileAsync(scene, camera).catch(() => {});
      gl.setRenderTarget(old);
      scene.traverse((o) => {
        // Đèn cùng lớp với vật đang vẽ thử, không thì shader ra bản không đèn.
        if ((o as Light).isLight) o.layers.enable(WARM_LAYER);
        const m = o as Mesh;
        if (!m.isMesh) return;
        for (const mat of Array.isArray(m.material) ? m.material : [m.material])
          for (const v of Object.values(mat)) {
            const t = v as Texture | null;
            if (!t?.isTexture || !t.image || done.current.has(t)) continue;
            done.current.add(t);
            queue.current.push(() => gl.initTexture(t));
          }
        if (done.current.has(m)) return;
        done.current.add(m);
        queue.current.push(() => warmDraw(gl, scene, rig.target, m));
      });
    };
    // Phim trường của chương 6 dựng xong muộn nhất, nên quét thêm hai lượt.
    const ids = [120, 900, 2600, 6000].map((ms) => setTimeout(run, ms));
    return () => ids.forEach(clearTimeout);
  }, [ready, gl, scene, camera, rig]);
  useFrame(() => {
    const t0 = performance.now();
    while (queue.current.length && performance.now() - t0 < 3) queue.current.shift()?.();
  });
  return null;
}

export type FrameStats = { fps: number; frames: number };

/**
 * Đếm FPS trượt 1 giây, ghi vào `stats` (không đổi trạng thái React mỗi khung). `onSlow`: báo một lần khi ba giây
 * liền dưới 40 FPS (một giây lẻ tụt vì đang tải mô hình thì bỏ qua).
 */
function FpsMeter({ stats, onSlow }: { stats: FrameStats; onSlow: () => void }) {
  const win = useRef({ t0: -1, n: 0 });
  const low = useRef(0);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    stats.frames++;
    if (win.current.t0 < 0) win.current.t0 = t;
    win.current.n++;
    if (t - win.current.t0 >= 1) {
      stats.fps = Math.round(win.current.n / (t - win.current.t0));
      win.current = { t0: t, n: 0 };
      // Thẻ trình duyệt ẩn thì không có khung nào: khoảng nghỉ dài không tính là máy yếu.
      low.current = stats.fps < 40 && stats.fps > 2 ? low.current + 1 : 0;
      if (low.current === 3) onSlow();
    }
  });
  return null;
}

/** Nắng đổi 64 bậc trong cú lướt 4 → 5: chỉ đèn và màu trời dựng lại, cả thế giới thì không. */
const StillWorld = memo(World);
const StillGrass = memo(RoadGrass);

const RESIZE = { scroll: false } as const;

/** AO trên điện thoại: khỏi vẽ riêng các vật trong suốt thêm một lượt mỗi khung (kính, quầng đèn). */
const plainAo = (pass: { configuration: Record<string, unknown> } | null) => {
  if (!pass) return;
  pass.configuration.autoDetectTransparency = false;
  pass.configuration.transparencyAware = false;
};

export function ModauScene({
  portrait,
  sun,
  ready,
  motion,
  stats,
  onTick,
  chapter,
  paused = false,
  off = [],
  children,
}: {
  portrait: boolean;
  /** Độ trộn nắng (0 sáng, 1 chiều), đã làm tròn theo bậc để không vẽ lại React mỗi khung. */
  sun: number;
  ready: number;
  motion: boolean;
  stats: FrameStats;
  onTick: (u: number) => void;
  /** Chương máy đang ở. */
  chapter: number;
  /** Dừng vẽ (bản đồ chương 7 đã phủ kín khung). */
  paused?: boolean;
  /** Hiệu ứng tắt riêng để dò lỗi (`?tat=ao,dof`). */
  off?: readonly string[];
  /** Phần đặt trong khung vẽ (chiếu thẻ neo của lớp chữ). */
  children?: React.ReactNode;
}) {
  const s = useMemo(() => sunAt(sun), [sun]);
  // Màn nhỏ (điện thoại): tỉ lệ điểm ảnh tối đa 1,5, AO mức nhẹ, bỏ độ sâu trường ảnh, bản đồ bóng nhỏ hơn, vì GPU
  // điện thoại yếu hơn laptop nhiều. Vẫn dưới 40 FPS thì giảm tiếp tỉ lệ điểm ảnh và bỏ AO.
  const small = useMemo(smallScreen, []);
  // Khử răng cưa 4 mẫu cho nét mảnh hơn một điểm ảnh (gờ mái, lam chắn nắng, lan can, đường trong phố nhìn từ cao):
  // riêng SMAA không cứu được, nét đứt đoạn và lấp lánh khi máy chạy. Màn mật độ 2 và điện thoại đã đủ mịn thì thôi;
  // máy yếu (dưới 40 FPS) thì tắt hẳn.
  const [slow, setSlow] = useState(false);
  const msaa = slow || small || window.devicePixelRatio >= 1.9 ? 0 : 4;
  const onSlow = useCallback(() => setSlow(true), []);
  const shadowRef = useRef<ShadowFocus>({ x: 0, y: 0, z: 0, half: 90 });
  const dof = useRef<DepthOfFieldEffect>(null);
  const bloom = useRef<BloomEffect>(null);
  const first = useMemo(() => frameAt(live.u, portrait), [portrait]);
  return (
    <Canvas
      // Khung vẽ nằm cố định: cuộn trang không đổi chỗ nó, khỏi đo lại ở mỗi sự kiện cuộn.
      resize={RESIZE}
      frameloop={paused ? "never" : "always"}
      flat
      shadows="percentage"
      dpr={[1, small ? (slow ? 1.2 : 1.5) : 2]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ fov: first.fov, near: 0.1, far: 4000, position: first.pos }}
      // Hỏi lỗi biên dịch bắt trình duyệt chờ card xong từng shader: bản chạy thật không cần.
      onCreated={({ gl }) => {
        gl.debug.checkShaderErrors = import.meta.env.DEV;
      }}
    >
      <Daylight
        azimuth={s.azimuth}
        elevation={s.elevation}
        shadowFocus={shadowRef}
        fogNear={420}
        fogFar={2600}
        shadowSize={small ? 2048 : 4096}
      />
      <SunTint mix={sun} />
      <Look ready={ready} sun={sun} />
      <StillGrass ready={ready} density={slow ? 0 : small ? 0.4 : 1} />
      <StillWorld ready={ready} motion={motion} chapter={chapter} portrait={portrait} />
      <CameraRig
        portrait={portrait}
        shadow={shadowRef.current}
        dof={dof}
        bloom={bloom}
        onTick={onTick}
      />
      <FpsMeter stats={stats} onSlow={onSlow} />
      <Warmup ready={ready} />
      {children}
      <Probe />
      <EffectComposer multisampling={off.includes("msaa") ? 0 : msaa}>
        {off.includes("ao") || (small && slow) ? (
          <></>
        ) : (
          <N8AO
            ref={small ? plainAo : undefined}
            aoRadius={1.6}
            distanceFalloff={1}
            intensity={2.4}
            color="#23262e"
            quality={small ? "low" : "high"}
            halfRes
          />
        )}
        {off.includes("dof") || small ? (
          <></>
        ) : (
          <DepthOfField ref={dof} worldFocusDistance={10} worldFocusRange={14} bokehScale={0} />
        )}
        {off.includes("bloom") ? (
          <></>
        ) : (
          <Bloom
            ref={bloom}
            intensity={0}
            luminanceThreshold={1.1}
            luminanceSmoothing={0.4}
            mipmapBlur
            radius={0.62}
          />
        )}
        <Vignette offset={0.3} darkness={0.3} />
        <SMAA />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <HueSaturation saturation={0.28} />
        <BrightnessContrast brightness={0.02} contrast={0.26} />
      </EffectComposer>
    </Canvas>
  );
}
