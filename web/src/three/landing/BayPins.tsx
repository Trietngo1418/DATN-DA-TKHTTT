// Ghim bãi nổi 3D ở nhịp 0 (audit 30/11, phương án A, người làm đồ án duyệt): ba ghim P của màn bản đồ trên điện
// thoại khổng lồ nhấc lên khỏi mặt kính thành khối trắng ngà dày, mặt trên in ô P và số xe sẵn sàng thật (cùng số
// với ghim phẳng và bảng nhịp 6), bóng mềm đổ xuống màn. Lấp nền trống quanh điện thoại bằng chính dữ liệu sống,
// không thêm vật trang trí. Mờ đi khi máy rời nhịp 0.
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  CanvasTexture,
  type Group,
  LinearFilter,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
} from "three";
import { PLAN_YAW } from "../../../../tools/models/src/campus/plan";
import { ramp, smooth } from "./beats";
import { GIANT_SCREEN_Y } from "./giant";
import { sceneOf } from "./path";
import { bayPinPlan, bayPinWidth, drawBayPinFace, GIANT_M_PER_PX } from "./screens";
import { live } from "./store";

/** Độ cao ghim trên mặt màn (m) và bề dày khối (m). */
const LIFT = 16;
const THICK = 4.5;
/** Ghim nổi to hơn ghim phẳng để có chiều sâu khi nhìn từ trên cao. */
const GROW = 1.7;

function softShadowTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(64, 32, 4, 64, 32, 62);
    grad.addColorStop(0, "rgba(40,36,30,0.9)");
    grad.addColorStop(0.55, "rgba(40,36,30,0.35)");
    grad.addColorStop(1, "rgba(40,36,30,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 64);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function BayPins({ counts }: { counts: ReadonlyMap<string, number> }) {
  const pins = useMemo(
    () =>
      (["Bãi giảng đường", "Bãi tòa N1", "Bãi quảng trường"] as const)
        .filter((name) => counts.has(name))
        .map((name) => {
          const n = counts.get(name) ?? 0;
          const [x, z] = sceneOf(bayPinPlan(name, n));
          const face = new CanvasTexture(drawBayPinFace(n));
          face.colorSpace = SRGBColorSpace;
          face.minFilter = LinearFilter;
          face.anisotropy = 8;
          return {
            name,
            x,
            z,
            w: bayPinWidth(n) * GIANT_M_PER_PX * GROW,
            d: 22 * GIANT_M_PER_PX * GROW,
            face: new MeshBasicMaterial({ map: face, transparent: true, toneMapped: false }),
          };
        }),
    [counts],
  );
  const mats = useMemo(
    () => ({
      body: new MeshStandardMaterial({ color: "#fdfdfc", roughness: 0.55, transparent: true }),
      shadow: new MeshBasicMaterial({
        map: softShadowTexture(),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const p of pins) {
        p.face.map?.dispose();
        p.face.dispose();
      }
    },
    [pins],
  );
  useEffect(
    () => () => {
      mats.body.dispose();
      mats.shadow.map?.dispose();
      mats.shadow.dispose();
    },
    [mats],
  );
  const groups = useRef<(Group | null)[]>([]);
  const root = useRef<Group>(null);
  useFrame(({ clock }) => {
    const o = 1 - smooth(ramp(live.u, 0.035, 0.075));
    if (root.current) root.current.visible = o > 0.002;
    if (o <= 0.002) return;
    mats.body.opacity = o;
    mats.shadow.opacity = 0.42 * o;
    for (const p of pins) p.face.opacity = o;
    const t = clock.getElapsedTime();
    groups.current.forEach((g, i) => {
      if (g) g.position.y = GIANT_SCREEN_Y + LIFT + Math.sin(t * 1.1 + i * 1.7) * 0.5;
    });
  });
  return (
    <group ref={root}>
      {pins.map((p, i) => (
        <group key={p.name} position={[p.x, 0, p.z]} rotation={[0, PLAN_YAW, 0]}>
          {/* Bóng mềm trên mặt màn, lệch nhẹ về phía ngược nắng. */}
          <mesh
            position={[4, GIANT_SCREEN_Y + 0.32, 3.5]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={mats.shadow}
            renderOrder={4}
          >
            <planeGeometry args={[p.w * 1.25, p.d * 1.5]} />
          </mesh>
          <group
            ref={(g) => {
              groups.current[i] = g;
            }}
            position={[0, GIANT_SCREEN_Y + LIFT, 0]}
          >
            <RoundedBox
              args={[p.w, THICK, p.d]}
              radius={Math.min(p.d / 2 - 0.01, 9)}
              smoothness={6}
              material={mats.body}
              castShadow
            />
            <mesh
              position={[0, THICK / 2 + 0.02, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              material={p.face}
              renderOrder={5}
            >
              <planeGeometry args={[p.w * 0.98, p.d * 0.98]} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
