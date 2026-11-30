// Bóng lá cau rọi chéo trên sàn studio ở nhịp 0 (audit 30/11, phương án B, người làm đồ án duyệt): như nắng sân
// trường xuyên qua tán cau, lấp khoảng sàn trống quanh điện thoại khổng lồ mà trang vẫn sáng và phẳng. Là một tấm
// "gobo" vẽ sẵn (canvas: tàu lá cau mờ), nằm trên sàn và đi theo sàn; tắt khi sàn dâng lên ở cú chuyển 0 → 1.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, type Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import { PLAN_YAW } from "../../../../tools/models/src/campus/plan";
import type { Anim } from "./anim";
import { floorY } from "./giant";
import { PLAN_U, sceneOf } from "./path";
import { GIANT_SCREEN } from "./screens";

/** Vẽ bóng vài tàu lá cau (sống lá cong, lá chét hai bên), làm nhòe cho giống bóng nắng xa. */
function leafTexture(): CanvasTexture {
  const W = 1024;
  const H = 640;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (g) {
    g.filter = "blur(4px)";
    g.strokeStyle = "rgba(40,36,30,1)";
    g.lineCap = "round";
    const frond = (x: number, y: number, ang: number, len: number, bend: number) => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const a = ang + bend * t * t;
        const px = x + Math.cos(a) * len * t;
        const py = y + Math.sin(a) * len * t;
        pts.push([px, py]);
      }
      g.lineWidth = 10;
      g.beginPath();
      pts.forEach(([px, py], i) => {
        if (i) g.lineTo(px, py);
        else g.moveTo(px, py);
      });
      g.stroke();
      // Lá chét: nét mảnh xiên ra hai bên, ngắn dần về ngọn.
      for (let i = 2; i < pts.length; i++) {
        const t = i / pts.length;
        const [px, py] = pts[i];
        const [qx, qy] = pts[i - 1];
        const dir = Math.atan2(py - qy, px - qx);
        const l = len * 0.22 * (1 - t * 0.7);
        g.lineWidth = 13 * (1 - t * 0.6);
        for (const s of [-1, 1]) {
          const a = dir + s * 1.05;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
          g.stroke();
        }
      }
    };
    // Một cụm tán ở góc phải trên (tỏa xuống), một cụm ở dưới (tỏa lên), để trống giữa cho điện thoại.
    frond(1020, 20, 2.5, 520, 0.5);
    frond(1010, 90, 2.9, 470, 0.35);
    frond(940, 0, 2.15, 430, 0.45);
    frond(560, 640, -1.2, 420, -0.4);
    frond(640, 640, -1.75, 380, 0.5);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function LeafLight({ anim }: { anim: React.RefObject<Anim> }) {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        map: leafTexture(),
        transparent: true,
        opacity: 0.3,
        fog: false,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      material.map?.dispose();
      material.dispose();
    },
    [material],
  );
  const [cx, cz] = sceneOf(GIANT_SCREEN.centre);
  useFrame(() => {
    const a = anim.current;
    const m = mesh.current;
    if (!a || !m) return;
    m.position.y = floorY(a) + 0.3;
    material.opacity = 0.3 * (1 - a.floorRise);
    m.visible = a.floorRise < 0.999;
  });
  return (
    <mesh
      ref={mesh}
      position={[cx + PLAN_U[0] * 120, 0, cz + PLAN_U[1] * 120]}
      rotation={[-Math.PI / 2, 0, PLAN_YAW]}
      material={material}
      renderOrder={1}
    >
      <planeGeometry args={[1100, 690]} />
    </mesh>
  );
}
