// Mặt đất ngoài khuôn viên, tới chân trời: ô ruộng nhiều sắc (lúa non, lúa chín, đất cày), ao phản chiếu
// trời, bờ ruộng, vẽ bằng canvas lúc chạy (không tải ảnh ngoài). Một ô texture phủ 480 m nên lặp không lộ
// ở cự ly xa; sương của cảnh làm nó tan dần vào chân trời. Nằm thấp hơn mặt đất của campus-n 5 cm.
import { useEffect, useMemo } from "react";
import {
  BufferAttribute,
  CanvasTexture,
  CircleGeometry,
  type Mesh,
  Path,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
} from "three";

const TILE = 480; // mét mỗi ô texture
const RADIUS = 5000;

function paint(): HTMLCanvasElement {
  const size = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (!g) return c;
  let seed = 17;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const fields = ["#8fae5f", "#9cb766", "#a8bd6e", "#7fa155", "#b5b974", "#93a964", "#c2b77c"];
  g.fillStyle = "#8a9f63";
  g.fillRect(0, 0, size, size);
  // Ô ruộng: lưới nghiêng nhẹ, mỗi ô một sắc, có vân luống.
  const cell = size / 8;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const x = i * cell;
      const y = j * cell;
      const split = rnd() < 0.5;
      const parts = split ? 2 : 1;
      for (let k = 0; k < parts; k++) {
        const w = split ? cell / 2 : cell;
        g.fillStyle = fields[Math.floor(rnd() * fields.length)];
        g.fillRect(x + k * w + 3, y + 3, w - 6, cell - 6);
        g.globalAlpha = 0.12;
        g.strokeStyle = "#5f7440";
        g.lineWidth = 1;
        for (let r = y + 8; r < y + cell - 6; r += 6) {
          g.beginPath();
          g.moveTo(x + k * w + 4, r);
          g.lineTo(x + (k + 1) * w - 4, r);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    }
  }
  // Ao: vài ô thành mặt nước xanh xám, mép cỏ đậm.
  for (let n = 0; n < 7; n++) {
    const x = Math.floor(rnd() * 8) * cell;
    const y = Math.floor(rnd() * 8) * cell;
    g.fillStyle = "#6d8f5a";
    g.fillRect(x + 2, y + 2, cell - 4, cell - 4);
    g.fillStyle = n % 2 ? "#6f8f9a" : "#7f9ca3";
    g.fillRect(x + 7, y + 7, cell - 14, cell - 14);
  }
  // Bờ ruộng và đường đất.
  g.strokeStyle = "#a89a72";
  g.lineWidth = 4;
  for (let i = 0; i <= 8; i++) {
    g.beginPath();
    g.moveTo(i * cell, 0);
    g.lineTo(i * cell, size);
    g.stroke();
  }
  // Vệt cây bụi rải rác.
  for (let n = 0; n < 220; n++) {
    g.fillStyle = rnd() < 0.5 ? "#5d7a44" : "#6b8a4d";
    const r = 3 + rnd() * 7;
    g.beginPath();
    g.arc(rnd() * size, rnd() * size, r, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

/** Hình chữ nhật trên mặt đất (hệ cảnh, m): x0, z0, x1, z1. */
export type GroundRect = readonly [number, number, number, number];

/**
 * Đĩa ruộng nằm trong mặt phẳng XY (trước khi xoay nằm xuống), UV giống `CircleGeometry` để texture phủ y như cũ.
 * `hole`: chừa một ô chữ nhật (vd. chỗ mặt đất có lòng rạch của lienket.glb, thấp hơn nền ruộng).
 */
function fieldGeometry(hole?: GroundRect): ShapeGeometry {
  const outer = new Shape().absarc(0, 0, RADIUS, 0, Math.PI * 2, false);
  if (hole) {
    // Xoay −90° quanh X: điểm (x, y) của hình nằm ở (x, 0, −y) trong cảnh, nên y = −z. ShapeGeometry tự đảo chiều
    // vòng lỗ cho ngược vòng ngoài, nên thứ tự đỉnh ở đây không quan trọng.
    const [x0, z0, x1, z1] = hole;
    outer.holes.push(
      new Path().moveTo(x0, -z0).lineTo(x0, -z1).lineTo(x1, -z1).lineTo(x1, -z0).closePath(),
    );
  }
  const g = new ShapeGeometry(outer, 48);
  const p = g.getAttribute("position");
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) / RADIUS + 1) / 2;
    uv[i * 2 + 1] = (p.getY(i) / RADIUS + 1) / 2;
  }
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  return g;
}

/**
 * `meshRef`: trang mở đầu dùng để hạ, nâng và làm mờ nền ruộng theo cú máy (cảnh /dev/co-so-n không truyền).
 * `hole`: ô chừa trống trên nền ruộng; không có thì là đĩa tròn như cũ.
 */
export function FarFields({
  meshRef,
  hole,
}: {
  meshRef?: React.Ref<Mesh>;
  hole?: GroundRect;
} = {}) {
  const texture = useMemo(() => {
    const t = new CanvasTexture(paint());
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set((RADIUS * 2) / TILE, (RADIUS * 2) / TILE);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const [hx0, hz0, hx1, hz1] = hole ?? [];
  const geometry = useMemo(
    () =>
      hx0 === undefined || hz0 === undefined || hx1 === undefined || hz1 === undefined
        ? new CircleGeometry(RADIUS, 96)
        : fieldGeometry([hx0, hz0, hx1, hz1]),
    [hx0, hz0, hx1, hz1],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -0.05, 0]}
      receiveShadow
      geometry={geometry}
    >
      <meshStandardMaterial map={texture} roughness={0.95} />
    </mesh>
  );
}
