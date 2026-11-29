// Điện thoại của trang mở đầu (story 14.2, DESIGN `phone-device`): một mô hình mức cao nhất dùng cho nhịp 0
// (phóng to, màn hình phủ mặt bằng Cơ sở N) và nhịp 2–4 (cỡ thật). Kích thước theo máy phổ biến
// 74,5 × 155,5 × 8,2 mm; bo thân 12,2 mm và bo màn 9,7 mm giữ tỉ lệ 54/43 của DESIGN (mockup rộng 330 px,
// viền 12 px → 2,7 mm). Gốc ở tâm thân, màn hình hướng +Z, cạnh dài theo +Y (đỉnh máy ở +Y).
//
// Nút `phone_screen` là tấm có UV 0–1 (u trái → phải, v trên → dưới), trình duyệt thay vật liệu bằng
// CanvasTexture vẽ lúc chạy (bản đồ của Khách, quét QR, chuyến, khung chụp).
import { BufferAttribute, BufferGeometry, ShapeGeometry, Vector3 } from "three";
import type { ModelSpec, Part, PbrMaterial } from "../gltf.ts";
import { cylinderZ, merge, place, roundedBox, roundedRect, tr } from "../lib/shapes.ts";
import { grainRoughness, makePng } from "../lib/textures.ts";

import { PHONE, SCREEN_H, SCREEN_W } from "./size.ts";

export { PHONE, SCREEN_H, SCREEN_W };

const frameGrain = grainRoughness("phone-frame-grain", {
  base: 0.26,
  amp: 0.06,
  metal: 1,
  seed: 71,
  streak: 6,
  size: 128,
});
const studioGrain = grainRoughness("studio-grain", {
  base: 0.93,
  amp: 0.04,
  metal: 0,
  seed: 79,
  size: 128,
});
const backFrost = grainRoughness("phone-back-frost", {
  base: 0.42,
  amp: 0.05,
  metal: 0,
  seed: 73,
  size: 128,
});

const MAT = {
  /** Khung nhôm than chì đánh xước nhẹ (mockup: #3a3a39 → #121211). */
  frame: {
    name: "phone-frame",
    color: "#8a8780",
    roughness: 1,
    metalness: 1,
    roughnessMap: frameGrain,
  },
  /** Kính trước đen (vùng viền quanh màn), phản chiếu như gương. */
  glass: {
    name: "phone-glass",
    color: "#070707",
    roughness: 0.04,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
  },
  /** Lưng kính mờ than chì. */
  back: {
    name: "phone-back",
    color: "#1d1d1f",
    roughness: 1,
    metalness: 0.1,
    roughnessMap: backFrost,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
  },
  /**
   * Mặt màn hình: đen, bóng; trình duyệt thay bằng vật liệu có texture màn. Gắn một texture đen 4 × 4 để bước
   * prune của gltf-transform giữ UV (bỏ UV khi vật liệu không dùng texture nào).
   */
  screen: {
    name: "phone-screen",
    color: "#ffffff",
    map: makePng("phone-screen-black", 4, 4, () => [11, 12, 13, 255]),
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  },
  lensGlass: {
    name: "phone-lens-glass",
    color: "#050608",
    roughness: 0.03,
    metalness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.01,
  },
  lensRing: {
    name: "phone-lens-ring",
    color: "#8f8c86",
    roughness: 0.18,
    metalness: 1,
  },
  flash: {
    name: "phone-flash",
    color: "#e8dcc0",
    roughness: 0.3,
    metalness: 0,
  },
  port: {
    name: "phone-port",
    color: "#050505",
    roughness: 0.6,
    metalness: 0,
  },
} satisfies Record<string, PbrMaterial>;

/** Tấm phẳng bo góc trong XY, pháp tuyến +Z, UV 0–1 theo bao (v = 0 ở trên như glTF). */
function roundedPlate(w: number, h: number, r: number, segments = 16): BufferGeometry {
  const g = new ShapeGeometry(roundedRect(w, h, r), segments);
  const pos = g.getAttribute("position");
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + w / 2) / w;
    uv[i * 2 + 1] = 1 - (pos.getY(i) + h / 2) / h;
  }
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  return g;
}

/** Ống kính: vòng nhôm, gờ đen, mặt kính lõm nhẹ; trục theo −Z (mặt lưng). */
function lens(x: number, y: number, z: number, radius: number): Part[] {
  const ring = place(cylinderZ(radius, 0.0016, 48), tr(x, y, z - 0.0008));
  const lip = place(cylinderZ(radius * 0.82, 0.0019, 40), tr(x, y, z - 0.00095));
  const glass = place(cylinderZ(radius * 0.62, 0.0021, 40), tr(x, y, z - 0.00105));
  return [
    { name: "lens_ring", geometry: ring, material: MAT.lensRing },
    { name: "lens_lip", geometry: lip, material: MAT.port },
    { name: "lens_glass", geometry: glass, material: MAT.lensGlass },
  ];
}

export function phoneModel(): ModelSpec {
  const { w, h, d, bodyRadius, screenRadius } = PHONE;
  // Khung: hộp bo góc 12,2 mm, mép vát tròn 1,1 mm (cầm vào thấy cạnh bo, không sắc).
  const frame = roundedBox(w, h, d * 0.86, bodyRadius, 0.0011, 7);
  // Kính trước và kính lưng: tấm mỏng phủ hai mặt, lùi vào trong khung 0,35 mm.
  const glassFront = place(
    roundedBox(w - 0.0007, h - 0.0007, 0.0006, bodyRadius - 0.00035, 0.00025, 3),
    tr(0, 0, d / 2 - 0.0003),
  );
  const glassBack = place(
    roundedBox(w - 0.0007, h - 0.0007, 0.0006, bodyRadius - 0.00035, 0.00025, 3),
    tr(0, 0, -d / 2 + 0.0003),
  );
  // Màn: nổi 0,05 mm trên mặt kính trước để không z-fighting.
  const screen = place(roundedPlate(SCREEN_W, SCREEN_H, screenRadius, 16), tr(0, 0, d / 2 + 5e-5));
  // Viên đảo camera trên lưng (nhìn từ lưng: góc trên bên trái, tức +X vì lưng lật), nổi 1,2 mm.
  const islandX = w / 2 - 0.0062 - 0.0155;
  const islandY = h / 2 - 0.0062 - 0.0155;
  const island = place(
    roundedBox(0.031, 0.031, 0.0014, 0.0078, 0.0005, 6),
    tr(islandX, islandY, -d / 2 - 0.0005),
  );
  const zLens = -d / 2 - 0.0012;
  const lenses = [
    ...lens(islandX + 0.0074, islandY + 0.0074, zLens, 0.0056),
    ...lens(islandX + 0.0074, islandY - 0.0074, zLens, 0.0056),
    ...lens(islandX - 0.0076, islandY, zLens, 0.0056),
  ];
  const flash = place(
    cylinderZ(0.0017, 0.0006, 24),
    tr(islandX - 0.0074, islandY + 0.0092, zLens - 0.0001),
  );
  // Nút bên: nguồn bên phải, hai nút âm lượng và nút tác vụ bên trái; nhô 0,5 mm.
  const side = (x: number, y: number, len: number) =>
    place(roundedBox(0.0016, len, 0.0034, 0.0008, 0.0003, 3), tr(x, y, 0));
  const buttons = merge([
    side(w / 2 + 0.0003, 0.028, 0.017),
    side(-w / 2 - 0.0003, 0.041, 0.0068),
    side(-w / 2 - 0.0003, 0.026, 0.0105),
    side(-w / 2 - 0.0003, 0.012, 0.0105),
  ]);
  // Cạnh đáy: cổng sạc USB-C và hai hàng lỗ loa (đặt chìm 0,1 mm vào khung).
  const port = place(
    roundedBox(0.0089, 0.0008, 0.0031, 0.0013, 0.0002, 3),
    tr(0, -h / 2 + 0.0003, 0),
  );
  const holes: BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const g = cylinderZ(0.0005, 0.0009, 12).rotateX(Math.PI / 2);
      holes.push(place(g, tr(sx * (0.0115 + i * 0.0021), -h / 2 + 0.00035, 0)));
    }
  }
  return {
    name: "phone",
    maxTriangles: 20_000,
    extras: { phone: { ...PHONE, screenW: SCREEN_W, screenH: SCREEN_H } },
    roots: [
      {
        name: "phone",
        children: [
          {
            name: "phone_body",
            parts: [
              { name: "frame", geometry: frame, material: MAT.frame },
              { name: "buttons", geometry: buttons, material: MAT.frame },
              { name: "back_glass", geometry: glassBack, material: MAT.back },
              { name: "island", geometry: island, material: MAT.back },
              ...lenses,
              { name: "flash", geometry: flash, material: MAT.flash },
              { name: "port", geometry: merge([port, ...holes]), material: MAT.port },
            ],
          },
          {
            name: "phone_glass",
            parts: [{ name: "front_glass", geometry: glassFront, material: MAT.glass }],
          },
          {
            name: "phone_screen",
            parts: [{ name: "screen", geometry: screen, material: MAT.screen }],
          },
        ],
      },
    ],
  };
}

/**
 * Nền studio cong (story 14.2): sàn, góc cong và vách liền một mảnh, kích thước đơn vị — rộng 2 (x −1..1),
 * sàn sâu 1 (z 0..1), góc cong bán kính 0,35, vách cao 0,8 ở z = −0,35. Gốc ở chân góc cong, giữa bề rộng.
 * Nơi dùng tự phóng (nhịp 0 phóng vài trăm lần quanh điện thoại khổng lồ; studio xem xe phóng vài chục lần).
 */
export function studioModel(): ModelSpec {
  const R = 0.35;
  const floor = 1;
  const wall = 0.8;
  // Biên dạng theo chiều sâu: sàn (z 1 → 0), cung tròn lên vách (z 0 → −R), vách thẳng lên.
  const prof: [number, number][] = [];
  const nf = 24;
  for (let i = 0; i <= nf; i++) prof.push([0, floor * (1 - i / nf)]);
  const nc = 40;
  for (let i = 1; i <= nc; i++) {
    const a = (i / nc) * (Math.PI / 2);
    prof.push([R - R * Math.cos(a), -R * Math.sin(a)]);
  }
  const nw = 16;
  for (let i = 1; i <= nw; i++) prof.push([R + (wall - R) * (i / nw), -R]);
  const cols = 16; // theo bề rộng mặt phẳng, ít cột là đủ
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let len = 0;
  const along: number[] = [0];
  for (let i = 1; i < prof.length; i++) {
    len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]);
    along.push(len);
  }
  for (let i = 0; i < prof.length; i++) {
    for (let j = 0; j <= cols; j++) {
      const x = -1 + (2 * j) / cols;
      pos.push(x, prof[i][0], prof[i][1]);
      uv.push(j / cols, along[i] / len);
    }
  }
  for (let i = 0; i < prof.length - 1; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j;
      const b = a + cols + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new BufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  // Xám ấm, rất lì; vân nhám mịn để nắng xiên không thành mảng phẳng lì (không dùng texture màu: nặng).
  const material: PbrMaterial = {
    name: "studio-cyc",
    color: "#e4e1da",
    roughness: 1,
    metalness: 0,
    roughnessMap: studioGrain,
  };
  return {
    name: "studio",
    maxTriangles: 3_000,
    extras: { studio: { radius: R, floor, wall } },
    roots: [{ name: "studio_cyc", parts: [{ name: "cyc", geometry: g, material }] }],
  };
}

/** Điểm đặt phụ kiện (dùng ở test): tâm màn hình trên mặt trước. */
export const SCREEN_CENTER = new Vector3(0, 0, PHONE.d / 2 + 5e-5);
