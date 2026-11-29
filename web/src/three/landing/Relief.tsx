// Mặt nổi A–B–N (story 14.3): `relief-abn.glb` dựng từ chính PMTiles của bản đồ 2D. Ở cảnh gần (nhịp 0–5a)
// mặt nổi nằm thấp dưới nền ruộng của cảnh Cơ sở N; khi máy cẩu lên quá khoảng 120 m nó dâng lên ngang mặt
// đất trong lúc nền ruộng mờ đi. Mức gần (đường nhỏ, nhà, bờ nước quanh N) chỉ hiện khi máy dưới 1,6 km;
// trên đó chỉ còn mức xa. Mặt nổi không đổ bóng (ở tầm thành phố bóng vô nghĩa và tốn).
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, Mesh, Object3D } from "three";
import type { Anim } from "./anim";
import { useGlb } from "./useGlb";

/** Độ hạ của mặt nổi khi còn ẩn dưới nền ruộng (m). */
const SUNK = -6;

export function Relief({
  anim,
  onError,
}: {
  anim: React.RefObject<Anim>;
  onError?: (e: unknown) => void;
}) {
  const root = useGlb("/models/relief-abn.glb", onError, (r) =>
    r.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      m.castShadow = false;
      m.receiveShadow = false;
    }),
  );
  const group = useRef<Group>(null);
  const near = useRef<Object3D | null>(null);
  useFrame(() => {
    const a = anim.current;
    if (!a || !group.current || !root) return;
    near.current ??= root.getObjectByName("relief_near") ?? null;
    group.current.position.y = SUNK * (1 - a.reliefOn);
    group.current.visible = a.reliefOn > 0.001;
    if (near.current) near.current.visible = a.reliefNear;
  });
  if (!root) return null;
  return (
    <group ref={group}>
      <primitive object={root} />
    </group>
  );
}
