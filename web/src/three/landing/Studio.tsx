// Nền studio của nhịp 0 (story 14.2): sàn xám ấm rộng tới chân trời cộng mặt cong `studio.glb` dựng phía sau
// điện thoại khổng lồ (theo trục "lên" của ảnh mặt bằng), để mép trên khung thấy sàn uốn lên thành phông.
// Khi cuộn 0 → 1: sàn dâng từ dưới đáy điện thoại lên ngang mặt đất (thành nền dưới campus), mặt cong xẹp
// xuống rồi tắt. Màu sàn trùng màu sương để sàn tan vào nền, không lộ mép.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type Group, type Mesh, MeshStandardMaterial } from "three";
import { PLAN_YAW } from "../../../../tools/models/src/campus/plan";
import type { Anim } from "./anim";
import { floorY } from "./giant";
import { PLAN_V, sceneOf } from "./path";
import { GIANT_SCREEN } from "./screens";
import { useGlb } from "./useGlb";

/** Màu sàn studio: xám ấm, trùng màu sương của cảnh (Daylight) để sàn xa tan vào nền. */
export const STUDIO_COLOR = "#e6e2da";
export { FLOOR_END, FLOOR_START, floorY } from "./giant";

/** Mặt cong: phóng 640 lần (rộng 1,28 km, góc cong bán kính 224 m), chân góc cong cách tâm màn 255 m. */
const CYC_SCALE = 640;
const CYC_GAP = 255;

export function Studio({
  anim,
  onError,
}: {
  anim: React.RefObject<Anim>;
  onError?: (e: unknown) => void;
}) {
  const cyc = useGlb("/models/studio.glb", onError, (r) =>
    r.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) m.receiveShadow = true;
    }),
  );
  const floor = useRef<Mesh>(null);
  const cycGroup = useRef<Group>(null);
  const material = useMemo(
    () => new MeshStandardMaterial({ color: STUDIO_COLOR, roughness: 0.96, metalness: 0 }),
    [],
  );
  // Chân góc cong: từ tâm màn đi ngược trục y của ảnh (lên ảnh) CYC_GAP mét.
  const [cx, cz] = sceneOf(GIANT_SCREEN.centre);
  const base: [number, number] = [cx - PLAN_V[0] * CYC_GAP, cz - PLAN_V[1] * CYC_GAP];

  useFrame(() => {
    const a = anim.current;
    if (!a) return;
    const y = floorY(a);
    if (floor.current) {
      floor.current.position.y = y;
      // Hết cú chuyển thì sàn nằm dưới mặt đất campus và nền ruộng: tắt cho đỡ tốn bóng.
      floor.current.visible = a.floorRise < 0.999 || a.rise < 0.999;
    }
    if (cycGroup.current) {
      const k = Math.max(0.002, 1 - a.floorRise * 1.6);
      cycGroup.current.position.y = y + 0.05;
      cycGroup.current.scale.set(CYC_SCALE, CYC_SCALE * k, CYC_SCALE);
      cycGroup.current.visible = k > 0.003;
    }
  });

  return (
    <>
      <mesh ref={floor} rotation={[-Math.PI / 2, 0, 0]} material={material} receiveShadow>
        <circleGeometry args={[24_000, 64]} />
      </mesh>
      {cyc ? (
        <group position={[base[0], 0, base[1]]} rotation={[0, PLAN_YAW, 0]}>
          <group ref={cycGroup}>
            <primitive object={cyc} />
          </group>
        </group>
      ) : null}
    </>
  );
}
