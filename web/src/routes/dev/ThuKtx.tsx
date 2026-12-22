// Bản thử cổng b (chỉ bản dev, không phải trang `/`): khung hình thật của từng chương trang mở đầu lần năm.
// Cảnh đầy đủ ánh sáng, bóng, hậu kỳ, toàn màn hình để chụp 1440 × 900 và 390 × 844.
// Tham số:
//   ?cam=u_y_v_tu_ty_tv  máy và điểm nhìn theo hệ trục nhà KTX (u dọc thân chính, v ra sân, y lên), m
//   ?fov=50              góc nhìn dọc (độ)
//   ?nang=sang | anh     sang: nắng 7:52 giữa tháng 12 (phương vị 121°, cao 23°, sân trong ngược sáng);
//                        anh: nắng chiều giống ảnh Tuổi Trẻ, để so hình khối
//   ?hau-ky=0            tắt hậu kỳ
// Ánh sáng ở bản thử là thời gian thực (Daylight); bản build nướng bằng script theo DESIGN.md.
import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import {
  Bloom,
  DepthOfField,
  EffectComposer,
  N8AO,
  SMAA,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useState } from "react";
import { type DirectionalLight, type Group, type Mesh, type Object3D, Vector3 } from "three";
import { loadModel } from "@/three/models";
import { Daylight } from "@/three/scene/Daylight";
import { FarFields } from "@/three/scene/FarFields";

// Khớp KTX_ORIGIN_CU (khung cũ, bản thử đóng băng), KTX_YAW trong tools/models/src/ktx/place.ts.
const ORIGIN = [5.33, 328.8] as const;
const YAW = (37.4 * Math.PI) / 180;
/** Hệ trục nhà (u, y, v) → hệ cảnh (x đông, y lên, z nam). */
export function ktxToScene(u: number, y: number, v: number): [number, number, number] {
  const c = Math.cos(YAW);
  const s = Math.sin(YAW);
  // Ry(yaw) · (u, y, −v)
  return [ORIGIN[0] + u * c - v * s, y, ORIGIN[1] - u * s - v * c];
}

const LIGHT = {
  sang: { azimuth: 121, elevation: 23, color: "#ffd9b0", intensity: 5.6 },
  anh: { azimuth: 292, elevation: 34, color: "#fff1e0", intensity: 5.2 },
} as const;

/** Đổi màu, cường độ nắng của Daylight dùng chung mà không sửa tệp đó (trang `/` giữ nguyên). */
function SunTint({ color, intensity }: { color: string; intensity: number }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.traverse((o) => {
      const l = o as DirectionalLight;
      if (l.isDirectionalLight) {
        l.color.set(color);
        l.intensity = intensity;
      }
    });
  }, [scene, color, intensity]);
  return null;
}
type LightName = keyof typeof LIGHT;

type Params = {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  light: LightName;
  effects: boolean;
};

function read(): Params {
  const q = new URLSearchParams(window.location.search);
  const raw = q.get("cam")?.split(/[,_]/).map(Number);
  const cam =
    raw?.length === 6 && raw.every(Number.isFinite) ? raw : [22, 2.6, 55, 52, 14, 22];
  const nang = q.get("nang");
  return {
    pos: ktxToScene(cam[0], cam[1], cam[2]),
    target: ktxToScene(cam[3], cam[4], cam[5]),
    fov: Number(q.get("fov")) || 50,
    light: nang && nang in LIGHT ? (nang as LightName) : "sang",
    effects: q.get("hau-ky") !== "0",
  };
}

function Model({ url, onLoad }: { url: string; onLoad: () => void }) {
  const [root, setRoot] = useState<Group | null>(null);
  useEffect(() => {
    let alive = true;
    loadModel(url)
      .then((gltf) => {
        if (!alive) return;
        const scene = gltf.scene.clone();
        scene.traverse((o: Object3D) => {
          const m = o as Mesh;
          if (!m.isMesh) return;
          const ground = /^(ground_|ktx_ground|ktx_court)/.test(o.name) && !/curb|bank|lawn/.test(o.name);
          m.castShadow = !ground;
          m.receiveShadow = true;
        });
        setRoot(scene);
      })
      .catch((e: unknown) => console.error(`Không tải được ${url}`, e));
    return () => {
      alive = false;
    };
  }, [url]);
  useEffect(() => {
    if (root) onLoad();
  }, [root, onLoad]);
  return root ? <primitive object={root} /> : null;
}

function Camera({ p }: { p: Params }) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.position.set(...p.pos);
    if ("fov" in camera) {
      camera.fov = p.fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(...p.target);
  }, [camera, p]);
  return <OrbitControls makeDefault target={p.target} enableDamping={false} />;
}

// Khung cũ đóng băng (trước story 3.7), cùng bản thử cổng b.
const MODELS = ["/models/thu/campus-n-cu.glb", "/models/thu/ktx.glb"];
const FOCUS = ktxToScene(40, 0, 20);

export default function ThuKtx() {
  const p = useMemo(read, []);
  const [loaded, setLoaded] = useState(0);
  const onLoad = useMemo(() => () => setLoaded((n) => n + 1), []);
  useEffect(() => {
    if (loaded < MODELS.length) return;
    const t = window.setTimeout(
      () => document.documentElement.setAttribute("data-model-ready", "1"),
      2500,
    );
    return () => {
      window.clearTimeout(t);
      document.documentElement.removeAttribute("data-model-ready");
    };
  }, [loaded]);
  const focus = useMemo(() => new Vector3(...p.target).distanceTo(new Vector3(...p.pos)), [p]);
  const sun = LIGHT[p.light];
  return (
    <div style={{ position: "fixed", inset: 0, background: "#dfe6ea" }}>
      <Canvas
        flat={p.effects}
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ antialias: false, powerPreference: "high-performance" }}
        camera={{ fov: p.fov, near: 0.3, far: 4000, position: p.pos }}
      >
        <Daylight
          azimuth={sun.azimuth}
          elevation={sun.elevation}
          focus={FOCUS}
          extent={95}
          fogNear={420}
          fogFar={2600}
        />
        <SunTint color={sun.color} intensity={sun.intensity} />
        <FarFields />
        {MODELS.map((u) => (
          <Model key={u} url={u} onLoad={onLoad} />
        ))}
        <Camera p={p} />
        {p.effects ? (
          <EffectComposer multisampling={0}>
            <N8AO
              aoRadius={2.2}
              distanceFalloff={1}
              intensity={2.6}
              color="#1c2a44"
              quality="high"
              halfRes
            />
            <DepthOfField
              worldFocusDistance={focus}
              worldFocusRange={Math.max(80, focus * 2.5)}
              bokehScale={0.8}
            />
            <Bloom mipmapBlur luminanceThreshold={1.1} intensity={0.3} />
            <Vignette offset={0.3} darkness={0.32} />
            <SMAA />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          </EffectComposer>
        ) : null}
      </Canvas>
    </div>
  );
}
