// Mặt đất ngoài khuôn viên, tới chân trời: ô ruộng nhiều sắc (lúa non, lúa chín, đất cày), ao phản chiếu
// trời, bờ ruộng, vẽ bằng canvas lúc chạy (không tải ảnh ngoài). Một ô texture phủ 480 m nên lặp không lộ
// ở cự ly xa; sương của cảnh làm nó tan dần vào chân trời. Nằm thấp hơn mặt đất của campus-n 5 cm.
import { useEffect, useMemo } from "react";
import { CanvasTexture, type Mesh, RepeatWrapping, SRGBColorSpace } from "three";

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

/** `meshRef`: trang mở đầu dùng để hạ, nâng và làm mờ nền ruộng theo cú máy (cảnh /dev/co-so-n không truyền). */
export function FarFields({ meshRef }: { meshRef?: React.Ref<Mesh> } = {}) {
  const texture = useMemo(() => {
    const t = new CanvasTexture(paint());
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set((RADIUS * 2) / TILE, (RADIUS * 2) / TILE);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
      <circleGeometry args={[RADIUS, 96]} />
      <meshStandardMaterial map={texture} roughness={0.95} />
    </mesh>
  );
}
