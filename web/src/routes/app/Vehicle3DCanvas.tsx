// Khung 3D của điểm nhấn trong app người thuê (story 13.7), nạp lười để bản đồ không kéo theo three.js.
// Xe của đúng Loại xe đứng giữa khung, xoay chậm; `unlocked` nhấc chốt khóa bánh 3 cm và đổi dải đèn từ
// đỏ sang bạc hà (cùng quy ước với trang mở đầu). Giảm chuyển động: xe đứng yên, chỉ vẽ lại khi đổi
// trạng thái. Vẽ xong khung đầu thì báo `onReady` để lớp ngoài thay ảnh tĩnh bằng khung 3D.
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Box3,
  Color,
  type Group,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  Vector3,
} from "three";
import type { VehicleType } from "@/components/VehicleDot";
import { useGlb } from "@/three/landing/useGlb";
import {
  CAMERA_PITCH_DEG,
  frameSilhouette,
  PIN_LIFT,
  SPIN_SPEED,
  START_ANGLE,
  spinAngles,
  VEHICLE_MODEL,
} from "./vehicleModel";

// Ống kính dài (góc nhìn hẹp): xe xoay ít đổi cỡ theo phối cảnh, nên khung ôm sát xe ở mọi góc.
const FOV = 16;
/** Số đỉnh lấy mẫu để đặt khung theo bóng xe: đủ nét bóng mà tính chỉ vài mili giây. */
const SAMPLE_POINTS = 2400;
const ANGLES = spinAngles();

/** Lấy mẫu đỉnh của mô hình theo tọa độ đã chuẩn hóa (cao 1, tâm ở gốc, bánh chạm sàn). */
function samplePoints(root: Group, fit: { k: number; x: number; y: number; z: number }): number[] {
  root.updateWorldMatrix(true, true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const meshes: Mesh[] = [];
  let total = 0;
  root.traverse((o) => {
    const mesh = o as Mesh;
    const pos = mesh.isMesh ? mesh.geometry.getAttribute("position") : undefined;
    if (!pos) return;
    meshes.push(mesh);
    total += pos.count;
  });
  const stride = Math.max(1, Math.ceil(total / SAMPLE_POINTS));
  const out: number[] = [];
  const v = new Vector3();
  const m = new Matrix4();
  for (const mesh of meshes) {
    const pos = mesh.geometry.getAttribute("position");
    m.multiplyMatrices(toRoot, mesh.matrixWorld);
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      out.push(v.x * fit.k + fit.x, v.y * fit.k + fit.y, v.z * fit.k + fit.z);
    }
  }
  return out;
}

function cssColor(name: string, fallback: string): Color {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return new Color(v || fallback);
}

export type Vehicle3DProps = {
  type: VehicleType;
  unlocked: boolean;
  reduced: boolean;
  onReady: () => void;
  onError: () => void;
};

function Model({ type, unlocked, reduced, onReady, onError }: Vehicle3DProps) {
  const root = useGlb(VEHICLE_MODEL[type], onError);
  const spin = useRef<Group>(null);
  const ready = useRef(false);
  const t = useRef(unlocked ? 1 : 0);
  const { camera, size, invalidate } = useThree();

  // Chuẩn hóa: cao 1 đơn vị, tâm ở gốc, bánh chạm sàn (mô hình hướng +X).
  const fit = useMemo(() => {
    if (!root) return null;
    const box = new Box3().setFromObject(root);
    const s = box.getSize(new Vector3());
    const c = box.getCenter(new Vector3());
    const k = 1 / s.y;
    return {
      k,
      x: -c.x * k,
      y: -box.min.y * k,
      z: -c.z * k,
    };
  }, [root]);
  const points = useMemo(() => (root && fit ? samplePoints(root, fit) : null), [root, fit]);

  // Chốt khóa và dải đèn: sao riêng vật liệu dải đèn (GLTF gốc dùng chung bộ nhớ đệm với nơi khác).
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
    return {
      pin,
      pinY: pin?.position.y ?? 0,
      strips,
      off: cssColor("--color-danger", "#e5484d"),
      on: cssColor("--color-mint", "#d1ffca"),
      redIntensity: strips[0]?.emissiveIntensity ?? 1,
      mix: new Color(),
    };
  }, [root]);
  useEffect(
    () => () => {
      for (const m of lock?.strips ?? []) m.dispose();
    },
    [lock],
  );

  // Máy quay cố định, ngẩng nhẹ; xe xoay. Khung đặt theo bóng thật của xe qua mọi góc xoay, theo tỉ lệ
  // khung, để xe nào cũng lấp chừng 80% chiều cao khung mà xoay tới đâu cũng không chạm mép.
  useEffect(() => {
    if (!points) return;
    const cam = camera as PerspectiveCamera;
    const { distance: d, targetY } = frameSilhouette(points, {
      vfovDeg: FOV,
      aspect: size.width / Math.max(1, size.height),
      pitchDeg: CAMERA_PITCH_DEG,
      angles: ANGLES,
    });
    const pitch = (CAMERA_PITCH_DEG * Math.PI) / 180;
    cam.position.set(0, targetY + d * Math.sin(pitch), d * Math.cos(pitch));
    cam.lookAt(0, targetY, 0);
    cam.updateProjectionMatrix();
    invalidate();
  }, [points, camera, size.width, size.height, invalidate]);

  useEffect(() => {
    if (reduced) t.current = unlocked ? 1 : 0;
    invalidate();
  }, [unlocked, reduced, invalidate]);

  useFrame((_, dt) => {
    if (!fit || !lock) return;
    if (spin.current && !reduced) spin.current.rotation.y += dt * SPIN_SPEED;
    const goal = unlocked ? 1 : 0;
    // Khoảng 0,4 giây từ khóa sang mở.
    t.current = reduced
      ? goal
      : t.current + Math.sign(goal - t.current) * Math.min(dt * 2.5, Math.abs(goal - t.current));
    if (lock.pin) lock.pin.position.y = lock.pinY + PIN_LIFT * t.current;
    if (lock.strips.length) {
      lock.mix.copy(lock.off).lerp(lock.on, t.current);
      for (const m of lock.strips) {
        m.color.copy(lock.mix);
        m.emissive.copy(lock.mix);
        // Bạc hà ở cường độ gốc cháy thành trắng: hạ dần khi mở (như trang mở đầu).
        m.emissiveIntensity = lock.redIntensity + (1.1 - lock.redIntensity) * t.current;
      }
    }
    if (!ready.current) {
      ready.current = true;
      // Báo sau khi khung đầu đã vẽ.
      requestAnimationFrame(onReady);
    }
  });

  if (!root || !fit || !points) return null;
  return (
    <group ref={spin} rotation={[0, START_ANGLE, 0]}>
      <group position={[fit.x, fit.y, fit.z]} scale={fit.k}>
        <primitive object={root} />
      </group>
    </group>
  );
}

export default function Vehicle3DCanvas(props: Vehicle3DProps) {
  return (
    <Canvas
      frameloop={props.reduced ? "demand" : "always"}
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true }}
      camera={{ fov: FOV, near: 0.05, far: 50, position: [0, 1, 6] }}
      style={{ position: "absolute", inset: 0 }}
    >
      <ambientLight intensity={0.4} />
      <directionalLight position={[3, 6, 4]} intensity={2} />
      <Environment resolution={128} frames={1} environmentIntensity={0.85}>
        <Lightformer form="rect" intensity={3} position={[0, 4, 3]} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-4, 1.5, -1]} scale={[3, 3, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[4, 1, -3]} scale={[3, 2, 1]} />
      </Environment>
      <Model {...props} />
    </Canvas>
  );
}
