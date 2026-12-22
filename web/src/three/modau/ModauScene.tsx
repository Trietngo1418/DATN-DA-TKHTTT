// Khung 3D của trang mở đầu mới. Story 14.11: ánh sáng thời gian thực có AO như bản thử cổng b, thế giới dựng dần
// theo chương đã tải, chuyển động nền tắt khi giảm chuyển động. Story 14.12: máy quay đi theo đường bay `rig.ts`
// đọc tiến độ cuộn đã làm mượt (`live.u`); sương, vùng bóng, mặt cắt gần xa, độ sâu trường ảnh đổi theo khung.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  BrightnessContrast,
  DepthOfField,
  EffectComposer,
  HueSaturation,
  N8AO,
  SMAA,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import type { DepthOfFieldEffect } from "postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Fog, type PerspectiveCamera, Raycaster, Vector3 } from "three";
import { Daylight } from "@/three/scene/Daylight";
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
import { clamp, craneMix, stepProgress } from "./story";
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
  onTick,
}: {
  portrait: boolean;
  shadow: ShadowFocus;
  dof: React.RefObject<DepthOfFieldEffect | null>;
  onTick: (u: number) => void;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const scene = useThree((s) => s.scene);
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
    onTick(live.u);
  });
  return null;
}

/**
 * Biên dịch sẵn shader của mô hình vừa tải (cả vật đang ngoài khung nhìn), chạy nền qua `compileAsync`: máy bay tới
 * chương mới không khựng vì trình duyệt dịch shader đúng lúc vật lần đầu vào khung.
 */
function Warmup({ ready }: { ready: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (ready < 0) return;
    let alive = true;
    // Chờ một khung cho mô hình chương mới gắn vào cảnh.
    const id = requestAnimationFrame(() => {
      if (alive) gl.compileAsync(scene, camera).catch(() => {});
    });
    return () => {
      alive = false;
      cancelAnimationFrame(id);
    };
  }, [ready, gl, scene, camera]);
  return null;
}

export type FrameStats = { fps: number; frames: number };

/**
 * Đếm FPS trượt 1 giây, ghi vào `stats` (không đổi trạng thái React mỗi khung). `onSlow`: báo một lần khi bốn giây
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
      if (low.current === 4) onSlow();
    }
  });
  return null;
}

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
  // Màn nhỏ (điện thoại): tỉ lệ điểm ảnh tối đa 1,5 và AO mức vừa, vì GPU điện thoại tầm trung yếu hơn laptop nhiều
  // (đo 14.11: khổ 390 với CPU chậm 4 lần còn 31–49 FPS ở tỉ lệ 2 và AO cao).
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  // Khử răng cưa 4 mẫu cho nét mảnh hơn một điểm ảnh (gờ mái, lam chắn nắng, lan can, đường trong phố nhìn từ cao):
  // riêng SMAA không cứu được, nét đứt đoạn và lấp lánh khi máy chạy. Màn mật độ 2 và điện thoại đã đủ mịn thì thôi;
  // máy yếu (dưới 40 FPS) thì tắt hẳn.
  const [slow, setSlow] = useState(false);
  const msaa = slow || small || window.devicePixelRatio >= 1.9 ? 0 : 4;
  const onSlow = useCallback(() => setSlow(true), []);
  const shadowRef = useRef<ShadowFocus>({ x: 0, y: 0, z: 0, half: 90 });
  const dof = useRef<DepthOfFieldEffect>(null);
  const first = useMemo(() => frameAt(live.u, portrait), [portrait]);
  return (
    <Canvas
      frameloop={paused ? "never" : "always"}
      flat
      shadows="percentage"
      dpr={[1, small ? 1.5 : 2]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ fov: first.fov, near: 0.1, far: 4000, position: first.pos }}
    >
      <Daylight
        azimuth={s.azimuth}
        elevation={s.elevation}
        shadowFocus={shadowRef}
        fogNear={420}
        fogFar={2600}
      />
      <SunTint mix={sun} />
      <Look ready={ready} sun={sun} />
      <RoadGrass ready={ready} density={slow ? 0 : small ? 0.4 : 1} />
      <World ready={ready} motion={motion} chapter={chapter} portrait={portrait} />
      <CameraRig portrait={portrait} shadow={shadowRef.current} dof={dof} onTick={onTick} />
      <FpsMeter stats={stats} onSlow={onSlow} />
      <Warmup ready={ready} />
      {children}
      <Probe />
      <EffectComposer multisampling={off.includes("msaa") ? 0 : msaa}>
        {off.includes("ao") ? (
          <></>
        ) : (
          <N8AO
            aoRadius={1.6}
            distanceFalloff={1}
            intensity={2.4}
            color="#23262e"
            quality={small ? "medium" : "high"}
            halfRes
          />
        )}
        {off.includes("dof") ? (
          <></>
        ) : (
          <DepthOfField ref={dof} worldFocusDistance={10} worldFocusRange={14} bokehScale={0} />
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
