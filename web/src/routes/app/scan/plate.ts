// Thẻ mã QR treo trên cổ xe trong cảnh quét: mã QR thật (giải mã được) và mã xe in to bên dưới. Nội dung là mã
// xe, cùng thứ người thuê gõ ở "Nhập mã xe", nên quét trong cảnh hay gõ tay đi chung một đường.
import QRCode from "qrcode";
import {
  CanvasTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import type { VehicleType } from "@/lib/vehicleDot";

/** Cỡ thẻ (m). */
export const PLATE = { w: 0.17, h: 0.22 };
/** Chỗ treo hai thẻ trong hệ của mô hình xe (đầu xe về +X): mặt sau cho người đứng sau xe, mặt trước cho phía kia. */
export const PLATE_AT: Record<VehicleType, readonly [back: At, front: At]> = {
  e_scooter: [
    [0.2, 0.78],
    [0.31, 0.78],
  ],
  e_bike: [
    [0.11, 0.86],
    [0.41, 0.84],
  ],
  bike: [
    [0.26, 0.94],
    [0.8, 0.9],
  ],
};
type At = readonly [x: number, y: number];

const W = 512;
const H = Math.round((W * PLATE.h) / PLATE.w);

function draw(code: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (!g) return c;
  g.fillStyle = "#fdfdfb";
  g.beginPath();
  g.roundRect(0, 0, W, H, 44);
  g.fill();
  g.fillStyle = "#0d0d0c";
  const qr = QRCode.create(code, { errorCorrectionLevel: "M" }).modules;
  const cell = Math.floor((W - 72) / qr.size);
  const x0 = Math.round((W - cell * qr.size) / 2);
  for (let y = 0; y < qr.size; y++)
    for (let x = 0; x < qr.size; x++)
      if (qr.get(y, x)) g.fillRect(x0 + x * cell, 40 + y * cell, cell, cell);
  g.font = '700 116px "Be Vietnam Pro", sans-serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(code, W / 2, (40 + qr.size * cell + H) / 2 + 2);
  return c;
}

/** Hai mặt cùng in mã: đứng trước hay sau xe đều quét được. */
export function makePlate(code: string, type: VehicleType): Group {
  const map = new CanvasTexture(draw(code));
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  const material = new MeshBasicMaterial({ map, transparent: true, color: "#e9e9e6" });
  const geometry = new PlaneGeometry(PLATE.w, PLATE.h);
  const root = new Group();
  PLATE_AT[type].forEach(([x, y], i) => {
    const m = new Mesh(geometry, material);
    m.position.set(x, y, 0);
    m.rotation.y = i ? Math.PI / 2 : -Math.PI / 2;
    root.add(m);
  });
  return root;
}

export function dropPlate(root: Group): void {
  const m = root.children[0] as Mesh<PlaneGeometry, MeshBasicMaterial>;
  m.geometry.dispose();
  m.material.map?.dispose();
  m.material.dispose();
}
