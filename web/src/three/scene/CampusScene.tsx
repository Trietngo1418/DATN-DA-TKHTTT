// Cảnh Cơ sở N bằng React Three Fiber (AD-28): mô hình campus-n.glb trong ánh sáng ban ngày, bóng đổ,
// bóng tiếp xúc (N8AO), sương xa, độ sâu trường ảnh. Dùng cho trang xem thử `/dev/co-so-n` và là nền của
// trang mở đầu (đợt E). Tọa độ theo geoToScene: x đông, z nam, gốc ở tâm Cơ sở N.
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
import { type Group, type Mesh, type Object3D, Vector3 } from "three";
import { loadModel } from "@/three/models";
import { Daylight } from "./Daylight";
import { FarFields } from "./FarFields";
import { Fleet } from "./Fleet";

export type CampusView = {
  /** Vị trí máy và điểm nhìn (m). */
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
};

export const CAMPUS_VIEWS = {
  "toan-canh": { position: [150, 120, -150], target: [-40, 0, 40], fov: 32 },
  "quang-truong": { position: [-136, 30, 6], target: [-64, 6, 84], fov: 38 },
  "giang-duong": { position: [44, 9, 46], target: [-4, 7, 16], fov: 42 },
  tuyen: { position: [30, 2.2, 22], target: [-30, 4, 30], fov: 50 },
} satisfies Record<string, CampusView>;
export type CampusViewName = keyof typeof CAMPUS_VIEWS;

function Campus({
  flat,
  onReady,
  onError,
}: {
  flat: boolean;
  onReady: () => void;
  onError: (e: unknown) => void;
}) {
  const [root, setRoot] = useState<Group | null>(null);
  // Tải một lần; đổi dạng phẳng/khối chỉ đổi `visible` của hai nút (bản clone dùng chung hình học, vật
  // liệu với GLTF trong bộ nhớ đệm của loadModel nên không cần giải phóng riêng).
  useEffect(() => {
    let alive = true;
    loadModel("/models/campus-n.glb")
      .then((gltf) => {
        if (!alive) return;
        const scene = gltf.scene.clone();
        scene.traverse((o: Object3D) => {
          const m = o as Mesh;
          if (!m.isMesh) return;
          // Mặt đất chỉ nhận bóng; mọi thứ khác vừa đổ vừa nhận.
          const ground = o.name.startsWith("ground_") && !/curb|bank|lawn/.test(o.name);
          m.castShadow = !ground;
          m.receiveShadow = true;
        });
        setRoot(scene);
      })
      .catch((e: unknown) => {
        console.error("Không tải được mô hình Cơ sở N", e);
        if (alive) onError(e);
      });
    return () => {
      alive = false;
    };
  }, [onError]);
  useEffect(() => {
    if (!root) return;
    const block = root.getObjectByName("campus_block");
    const plan = root.getObjectByName("campus_flat");
    if (block) block.visible = !flat;
    if (plan) plan.visible = flat;
  }, [root, flat]);
  useEffect(() => {
    if (root) onReady();
  }, [root, onReady]);
  return root ? <primitive object={root} /> : null;
}

function Camera({ view }: { view: CampusView }) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.position.set(...view.position);
    if ("fov" in camera && view.fov) {
      camera.fov = view.fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(...view.target);
  }, [camera, view]);
  return (
    <OrbitControls
      makeDefault
      target={view.target}
      enableDamping
      maxPolarAngle={Math.PI / 2 - 0.02}
      minDistance={3}
      maxDistance={900}
    />
  );
}

export function CampusScene({
  view,
  flat = false,
  effects = true,
  fleet = 0,
  onReady,
  onError,
  onFps,
}: {
  view: CampusView;
  flat?: boolean;
  effects?: boolean;
  /** Số xe của đàn dùng bản rút gọn (0 là không vẽ đàn). */
  fleet?: number;
  onReady?: () => void;
  onError?: (e: unknown) => void;
  onFps?: (fps: number) => void;
}) {
  const ready = useMemo(() => onReady ?? (() => {}), [onReady]);
  const failed = useMemo(() => onError ?? (() => {}), [onError]);
  const focus = useMemo(
    () => new Vector3(...view.target).distanceTo(new Vector3(...view.position)),
    [view],
  );
  return (
    // Bật hậu kỳ thì tone mapping nằm ở cuối chuỗi hậu kỳ (Canvas `flat`); tắt hậu kỳ thì để trình vẽ tự
    // tone map, để phép so bật/tắt cùng một tông.
    <Canvas
      flat={effects}
      shadows
      dpr={[1, 1.5]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ fov: view.fov ?? 35, near: 0.5, far: 4000, position: view.position }}
    >
      <Daylight />
      {/* Mặt đất kéo tới chân trời (ruộng, ao) để mép mô hình không bị cắt cụt; sương làm nó tan vào nền. */}
      <FarFields />
      <Campus flat={flat} onReady={ready} onError={failed} />
      {fleet > 0 ? <Fleet count={fleet} onFps={onFps} /> : null}
      <Camera view={view} />
      {effects ? (
        <EffectComposer multisampling={0}>
          <N8AO
            aoRadius={5}
            distanceFalloff={1.2}
            intensity={3.6}
            color="#1c2a44"
            quality="medium"
            halfRes
          />
          <DepthOfField
            worldFocusDistance={focus}
            worldFocusRange={Math.max(120, focus * 2.2)}
            bokehScale={1.1}
          />
          <Bloom mipmapBlur luminanceThreshold={1.1} intensity={0.35} />
          <Vignette offset={0.3} darkness={0.36} />
          <SMAA />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      ) : null}
    </Canvas>
  );
}
