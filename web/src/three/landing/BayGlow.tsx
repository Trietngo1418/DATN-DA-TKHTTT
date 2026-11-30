// Ô sáng bạc hà trên đúng ô trả xe của N-05 ở nhịp 4, từ lúc khung chụp khớp ("Đúng vị trí") tới khi máy cẩu lên.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { type Mesh, MeshBasicMaterial } from "three";
import { ramp, smooth } from "./beats";
import { N1_SLOT_W, N05_PARK, N05_PARK_BEARING } from "./path";
import { live } from "./store";
import { VERIFY_AT } from "./story";

export function BayGlow() {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#d1ffca",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
      }),
    [],
  );
  const yaw = ((90 - N05_PARK_BEARING) * Math.PI) / 180;
  useFrame(() => {
    const u = live.u;
    const o = smooth(ramp(u, VERIFY_AT, VERIFY_AT + 0.015)) * (1 - smooth(ramp(u, 0.768, 0.79)));
    material.opacity = 0.55 * o;
    if (mesh.current) mesh.current.visible = o > 0.002;
  });
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh
      ref={mesh}
      position={[N05_PARK[0], 0.162, N05_PARK[1]]}
      rotation={[-Math.PI / 2, 0, yaw]}
      material={material}
      renderOrder={3}
    >
      <planeGeometry args={[2.3, N1_SLOT_W * 0.86]} />
    </mesh>
  );
}
