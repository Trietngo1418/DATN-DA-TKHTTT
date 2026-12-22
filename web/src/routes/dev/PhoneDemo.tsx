// Trang xem thử điện thoại và nền studio (chỉ bản dev, story 14.2): điện thoại cỡ thật đứng nghiêng trên nền
// studio cong, cùng ánh sáng và tone mapping ACES của trang mở đầu; đổi màn (?man=map|scan|unlocked|trip|photo)
// và góc máy (?goc=truoc|sat|sau|xe). Góc "sat" là tiêu cự 24 mm đẩy sát màn để kiểm chữ còn đọc được.
// Góc "xe" đặt chiếc N-05 trong cùng studio (cảnh của spike WebGPU 14.1).
import { Canvas, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO, SMAA, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PerspectiveCamera } from "three";
import { Button } from "@/components/Button";
import { DEV_TEXT as T } from "@/copy/dev";
import { RealPhone } from "@/three/landing/Phone";
import type { ScreenMode } from "@/three/landing/screens";
import { shadows, useGlb } from "@/three/landing/useGlb";
import { Daylight } from "@/three/scene/Daylight";
import { DevShell, Section } from "./DevShell";

const SCREENS = ["map", "scan", "unlocked", "trip", "photo"] as const;
type View = "truoc" | "sat" | "sau" | "xe";
const VIEWS: Record<
  View,
  { eye: [number, number, number]; target: [number, number, number]; focal: number }
> = {
  truoc: { eye: [0.08, 0.2, 0.52], target: [0, 0.085, 0], focal: 50 },
  sat: { eye: [0.012, 0.11, 0.1], target: [0, 0.095, 0], focal: 24 },
  sau: { eye: [-0.22, 0.22, -0.4], target: [0, 0.1, 0], focal: 50 },
  xe: { eye: [1.9, 1.1, 2.4], target: [0.35, 0.45, 0], focal: 40 },
};

function Camera({ view }: { view: View }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useEffect(() => {
    const v = VIEWS[view];
    camera.position.set(...v.eye);
    camera.fov = (2 * Math.atan(12 / v.focal) * 180) / Math.PI;
    camera.near = 0.01;
    camera.far = 200;
    camera.lookAt(...v.target);
    camera.updateProjectionMatrix();
  }, [camera, view]);
  return null;
}

function Cyc() {
  const root = useGlb("/models/studio.glb", undefined, (r) => shadows(r, false, true));
  return root ? <primitive object={root} scale={4} position={[0, 0, -1.4]} /> : null;
}

function Scooter() {
  const root = useGlb("/models/scooter-n05.glb", undefined, (r) => shadows(r));
  return root ? <primitive object={root} position={[0.6, 0, -0.2]} rotation={[0, 0.5, 0]} /> : null;
}

export default function PhoneDemo() {
  const q = useMemo(() => new URLSearchParams(window.location.search), []);
  const [mode, setMode] = useState<ScreenMode>(() => {
    const m = q.get("man");
    return (SCREENS as readonly string[]).includes(m ?? "") ? (m as ScreenMode) : "map";
  });
  const [view, setView] = useState<View>(() => {
    const g = q.get("goc");
    return g && Object.hasOwn(VIEWS, g) ? (g as View) : "truoc";
  });
  const focus = useRef({ x: 0, y: 0.1, z: 0, half: 1.6 });
  const timer = useRef<number | undefined>(undefined);
  const onCreated = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => document.documentElement.setAttribute("data-model-ready", "1"),
      2500,
    );
  }, []);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      document.documentElement.removeAttribute("data-model-ready");
    },
    [],
  );
  return (
    <DevShell title={T.phone.title}>
      <Section title={T.phone.section}>
        <p className="mb-4 text-body-md text-ink-secondary">{T.phone.note}</p>
        <div className="h-[640px] w-full overflow-hidden rounded-lg bg-mist">
          <Canvas
            flat
            shadows="percentage"
            dpr={[1, 1.5]}
            gl={{ antialias: false }}
            onCreated={onCreated}
          >
            <Daylight shadowFocus={focus} studio fogNear={60} fogFar={180} />
            <Cyc />
            {/* Điện thoại đứng trên cạnh đáy, ngả sau 12°. */}
            <RealPhone mode={mode} position={[0, 0.0778, 0]} rotation={[-0.21, 0.18, 0]} />
            {view === "xe" ? <Scooter /> : null}
            <Camera view={view} />
            <EffectComposer multisampling={0}>
              <N8AO aoRadius={0.2} intensity={2} quality="medium" halfRes />
              <SMAA />
              <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            </EffectComposer>
          </Canvas>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {SCREENS.map((m) => (
            <Button
              key={m}
              size="md"
              variant={m === mode ? "primary" : "ghost"}
              onClick={() => setMode(m)}
            >
              {T.phone.screens[m]}
            </Button>
          ))}
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <Button
              key={v}
              size="md"
              variant={v === view ? "primary" : "ghost"}
              onClick={() => setView(v)}
            >
              {T.phone.views[v]}
            </Button>
          ))}
        </div>
      </Section>
    </DevShell>
  );
}
