// Bệ trưng bày ở nhịp 0 (người làm đồ án chọn 30/11): một chiếc xe 3D thật đứng trên bệ tròn, xoay chậm như ảnh
// sản phẩm 3D của style gốc; công tắc dưới bệ đổi giữa ba Loại xe kèm giá mở khóa sinh viên (từ API công khai).
// Là một khung 3D riêng, góc nhìn ba phần tư (máy quay của cảnh chính ở nhịp 0 nhìn gần thẳng xuống, đặt xe trong
// cảnh chính chỉ thấy nóc xe). Chỉ dựng ở nhịp 0, khổ ngang; rời nhịp 0 thì gỡ khung để không tốn GPU.
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import { Box3, type Group, Vector3 } from "three";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import type { VehicleType } from "@/components/VehicleDot";
import { SHOWCASE_TEXT as S } from "@/copy/landing";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney } from "@/lib/format";
import { shadows, useGlb } from "@/three/landing/useGlb";
import type { Board } from "./Overlay";

const MODEL: Record<VehicleType, string> = {
  e_scooter: "/models/scooter-n05.glb",
  e_bike: "/models/ebike-mid.glb",
  bike: "/models/bike-mid.glb",
};
/** Chiều dài xe trên bệ (đơn vị cảnh): ba xe cùng chiếm một khung, xe đạp không lấn ra ngoài bệ. */
const FIT = 1.9;

function Vehicle({ type, reduced }: { type: VehicleType; reduced: boolean }) {
  const root = useGlb(MODEL[type], undefined, (r) => shadows(r, true, false));
  const spin = useRef<Group>(null);
  // Đưa xe về giữa bệ, chân chạm mặt bệ, dài đúng FIT (mô hình hướng +X).
  const fit = useMemo(() => {
    if (!root) return null;
    const box = new Box3().setFromObject(root);
    const size = box.getSize(new Vector3());
    const centre = box.getCenter(new Vector3());
    const k = FIT / Math.max(size.x, size.z);
    return { k, x: -centre.x * k, y: -box.min.y * k, z: -centre.z * k };
  }, [root]);
  useFrame((_, dt) => {
    if (spin.current && !reduced) spin.current.rotation.y += dt * 0.32;
  });
  if (!root || !fit) return null;
  return (
    <group ref={spin} rotation={[0, -0.6, 0]}>
      <group position={[fit.x, fit.y + 0.12, fit.z]} scale={fit.k}>
        <primitive object={root} />
      </group>
    </group>
  );
}

export function Showcase({ prices, reduced }: { prices: Board["prices"]; reduced: boolean }) {
  const [type, setType] = useState<VehicleType>("e_scooter");
  const price = prices.find((p) => p.type === type);
  return (
    <div className="showcase">
      <div className="stage3d" aria-hidden>
        <Canvas
          shadows="percentage"
          dpr={[1, 1.5]}
          gl={{ alpha: true, antialias: true }}
          camera={{ fov: 30, position: [4.2, 2.2, 5.3], near: 0.1, far: 50 }}
          onCreated={({ camera }) => camera.lookAt(0, 0.62, 0)}
        >
          <ambientLight intensity={0.35} />
          <directionalLight
            position={[3, 6, 2.5]}
            intensity={2.2}
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <Environment resolution={128} frames={1} environmentIntensity={0.8}>
            <Lightformer form="rect" intensity={3} position={[0, 4, 3]} scale={[6, 3, 1]} />
            <Lightformer form="rect" intensity={1.2} position={[-4, 1.5, -1]} scale={[3, 3, 1]} />
            <Lightformer form="rect" intensity={0.8} position={[4, 1, -3]} scale={[3, 2, 1]} />
          </Environment>
          {/* Bệ tròn trắng ngà, mặt trên phẳng; bóng tiếp xúc mềm dưới bánh xe. */}
          <mesh position={[0, 0.06, 0]} receiveShadow castShadow>
            <cylinderGeometry args={[1.25, 1.3, 0.12, 96]} />
            <meshStandardMaterial color="#fdfdfc" roughness={0.6} />
          </mesh>
          <ContactShadows
            position={[0, 0.125, 0]}
            scale={2.6}
            blur={2.2}
            far={1.2}
            opacity={0.45}
          />
          <Vehicle key={type} type={type} reduced={reduced} />
        </Canvas>
      </div>
      <div className="pick">
        <SegmentedToggle
          label={S.pickLabel}
          value={type}
          onValueChange={(v) => setType(v as VehicleType)}
          options={(["e_scooter", "e_bike", "bike"] as const).map((t) => ({
            value: t,
            label: VEHICLE_TYPE_TEXT[t],
          }))}
        />
        {price ? (
          <p className="price" aria-live="polite">
            <span className="unlock">
              {S.unlock} {formatMoney(price.unlock)}
            </span>
            <span className="rate">
              {formatMoney(price.perMinute)}
              {S.perMinute} · {formatMoney(price.perKm)}
              {S.perKm}
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
