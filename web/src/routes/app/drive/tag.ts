// Nhãn mã xe nổi trên đầu người lái: chữ to, nét, vẽ canvas gấp đôi; đứng xa vẫn đọc được.
import { CanvasTexture, LinearFilter, Sprite, SpriteMaterial, SRGBColorSpace } from "three";

const W = 320;
const H = 128;

/** `bright`: chiếc cần tìm, nền xanh bạc hà chữ đen. */
export function codeTag(code: string, bright = false): Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = W * 2;
  canvas.height = H * 2;
  const g = canvas.getContext("2d");
  if (g) {
    g.scale(2, 2);
    g.fillStyle = bright ? "#c3fbbb" : "#0d0d0c";
    g.beginPath();
    g.roundRect(6, 6, W - 12, H - 12, 40);
    g.fill();
    g.fillStyle = bright ? "#0d0d0c" : "#fdfdfb";
    g.font = '700 76px "Be Vietnam Pro", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(code, W / 2, H / 2 + 5);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  // Nhìn xuyên nhà và cây: để biết bạn đang ở đâu mà chạy tới.
  const s = new Sprite(
    new SpriteMaterial({ map, depthTest: false, transparent: true, fog: false }),
  );
  s.renderOrder = 20;
  return s;
}

/** Cỡ nhãn (m) theo khoảng cách tới máy quay: gần thì cỡ thật, xa thì không nhỏ hơn mức đọc được. */
export function sizeTag(s: Sprite, distance: number): void {
  const h = Math.max(0.3, distance * 0.034);
  s.scale.set((h * W) / H, h, 1);
}

export function dropTag(s: Sprite): void {
  s.material.map?.dispose();
  s.material.dispose();
}
