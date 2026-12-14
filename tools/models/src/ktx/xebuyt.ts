// Xe buýt nội bộ UEH cho bản thử trang mở đầu lần năm (mức đời sống 1, cổng b 13/12/2026). Dựng theo ảnh
// `ueh-n-toa-n1-xe-buyt-01.jpg` (xe khách 29 chỗ đỗ trước N1) và `ueh-sinh-vien-len-xe-buyt-01.jpg`: thân trắng,
// băng kính đen có rèm xanh nhạt kéo hai bên, dải xanh ngọc dọc thân có chữ UEH, cửa lên xuống bên phải phía
// trước, cục lạnh trên nóc. Theo kiểu xe, không chép biểu tượng hay biển số.
//
// Kích thước theo xe khách 29 chỗ cỡ nhỏ: dài 8,2 m, rộng 2,2 m, cao 2,9 m kể cả cục lạnh, trục cách nhau
// 4,3 m, bánh đường kính 0,86 m. Hệ trục: mét, Y lên, đầu xe hướng +X, Z sang phải tài xế (phía cửa), gốc ở mặt
// đất giữa hai trục.
import { type BufferGeometry, ExtrudeGeometry, Shape } from "three";
import type { ModelSpec, PbrMaterial } from "../gltf.ts";
import { M } from "../lib/materials.ts";
import { cylinderZ, decal, merge, roundedBox, tire, tr } from "../lib/shapes.ts";
import { hexRgb, makePng, wordDecal } from "../lib/textures.ts";
import { mat } from "./ktx.ts";

const L = 8.2; // dài toàn xe (ghi vào extras)
const W = 2.2;
const X0 = -4.1; // đuôi
const X1 = 4.1; // đầu
const FLOOR = 0.42; // mép dưới thân
const ROOF = 2.74;
const WHEEL_R = 0.43;
const AXLES = [-1.85, 2.45];
const ARCH_R = 0.52;
const HW = W / 2;
/** Hộp bo góc: bán kính bo r cho cả cạnh và mép. */
const rb = (x: number, y: number, z: number, r: number) => roundedBox(x, y, z, r, r, 3);

// ---------- texture ----------
/** Băng kính hông: 6 ô kính, cột đen, rèm xanh nhạt kéo gọn hai mép mỗi ô, diềm rèm trên cùng. */
function windowBand(name: string, panes: number): ReturnType<typeof makePng> {
  const Wp = 1024;
  const Hp = 160;
  const curtain = hexRgb("#c4dcc2");
  return makePng(name, Wp, Hp, (x, y) => {
    const u = (x + 0.5) / Wp;
    const v = (y + 0.5) / Hp;
    const pu = u * panes;
    const s = pu % 1;
    const pane = Math.floor(pu);
    // Mỗi ô kéo rèm một kiểu: rèm hai bên rộng hẹp khác nhau, có ô kéo kín một nửa.
    const left = [0.16, 0.3, 0.12, 0.42, 0.2, 0.26][pane % 6];
    const right = [0.18, 0.12, 0.34, 0.14, 0.4, 0.2][pane % 6];
    const edge = Math.min(s, 1 - s) * (Wp / panes);
    if (edge < 7 || v < 0.03 || v > 0.97) return [18, 19, 21, 255];
    if (v < 0.08) {
      const k = 0.7 + 0.1 * Math.sin(u * 900);
      return [curtain[0] * k, curtain[1] * k, curtain[2] * k, 255];
    }
    if (s < left || s > 1 - right) {
      // Nếp rèm; sau kính sẫm nên tối hơn màu vải.
      const k = 0.6 + 0.22 * Math.abs(Math.sin(s * 80 + pane)) - 0.1 * v;
      return [curtain[0] * k, curtain[1] * k, curtain[2] * k, 255];
    }
    // Kính sẫm, phản chiếu trời nhạt dần xuống dưới.
    const r = 0.18 * (1 - v);
    return [26 + 70 * r, 32 + 76 * r, 37 + 80 * r, 255];
  });
}

/** Dải xanh ngọc có hoa văn lá nhạt (vòng tròn nhỏ rải đều). */
function stripe(name: string): ReturnType<typeof makePng> {
  const Wp = 1024;
  const Hp = 64;
  const base = hexRgb("#0e6a70");
  return makePng(name, Wp, Hp, (x, y) => {
    const cx = ((x * 7) % 61) - 30;
    const cy = ((y * 3 + Math.floor(x / 61) * 17) % 41) - 20;
    const ring = Math.abs(Math.hypot(cx, cy) - 11) < 1.6;
    const k = ring ? 1.35 : 1;
    return [base[0] * k, base[1] * k, base[2] * k, 255];
  });
}

/** Họa tiết lá xanh lá ở đuôi xe (như ảnh): vòng, lá, chấm trên nền trong suốt. */
function leaves(name: string): ReturnType<typeof makePng> {
  const S = 256;
  const g = hexRgb("#3f9a3c");
  const spots = Array.from({ length: 26 }, (_, i) => {
    const a = (i * 137.5 * Math.PI) / 180;
    const r = 18 + ((i * 53) % 90);
    return {
      x: 128 + Math.cos(a) * r,
      y: 128 + Math.sin(a) * r * 0.8,
      r: 6 + ((i * 7) % 12),
      ring: i % 3 === 0,
    };
  });
  return makePng(name, S, S, (x, y) => {
    for (const p of spots) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (p.ring ? Math.abs(d - p.r) < 2 : d < p.r * 0.55) return [g[0], g[1], g[2], 255];
    }
    return [0, 0, 0, 0];
  });
}

// ---------- vật liệu ----------
const MB = {
  paint: mat("bus-white", "#f1f1ec", 0.32, 0, { clearcoat: 0.8, clearcoatRoughness: 0.12 }),
  band: mat("bus-windows", "#ffffff", 0.12, 0, { map: windowBand("bus-tex-windows", 6) }),
  glass: mat("bus-glass", "#1b2125", 0.06, 0.1),
  stripe: mat("bus-stripe", "#ffffff", 0.4, 0, { map: stripe("bus-tex-stripe") }),
  word: mat("bus-word", "#ffffff", 0.4, 0, {
    map: wordDecal("bus-tex-ueh", "UEH", "#ffffff", 128),
    transparent: true,
  }),
  leaves: mat("bus-leaves", "#ffffff", 0.5, 0, {
    map: leaves("bus-tex-leaves"),
    transparent: true,
  }),
  black: mat("bus-black", "#131416", 0.55),
  grey: mat("bus-grey", "#bcbcb8", 0.5, 0.2),
  hub: mat("bus-hub", "#c8cacc", 0.3, 0.8),
} satisfies Record<string, PbrMaterial>;

// ---------- thân ----------
/** Biên dạng hông xe (mặt XY): đáy có hai vòm bánh, đầu xe dốc kính, nóc bo hai đầu. */
function shell(): BufferGeometry {
  // Phần vát của ExtrudeGeometry nở biên dạng ra thêm `bevel` mỗi phía: vẽ biên dạng lùi vào đúng bằng chừng ấy.
  const bevel = 0.07;
  const a = X0 + bevel;
  const b = X1 - bevel;
  const f = FLOOR + bevel;
  const r = ROOF - bevel;
  const s = new Shape();
  s.moveTo(a, f + 0.1);
  s.quadraticCurveTo(a, f, a + 0.1, f);
  for (const ax of AXLES) {
    s.lineTo(ax - ARCH_R - bevel, f);
    s.absarc(ax, f, ARCH_R + bevel, Math.PI, 0, true);
  }
  s.lineTo(b - 0.12, f);
  s.quadraticCurveTo(b, f, b, f + 0.15);
  s.lineTo(b, 1.26);
  s.lineTo(b - 0.12, 1.36);
  s.lineTo(b - 0.3, 2.5);
  s.quadraticCurveTo(b - 0.36, r, b - 0.62, r);
  s.lineTo(a + 0.26, r);
  s.quadraticCurveTo(a, r, a, r - 0.26);
  s.lineTo(a, f + 0.1);
  const g = new ExtrudeGeometry(s, {
    depth: W - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
    curveSegments: 18,
  });
  return g.translate(0, 0, -HW + bevel);
}

/** Tấm phẳng (decal) trên hông: x0–x1, y0–y1, mặt quay ra phía `side` (+1 phải, −1 trái). */
function sidePanel(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  side: 1 | -1,
  off = 0.006,
): BufferGeometry {
  const g = decal(x1 - x0, y1 - y0);
  // Mặt trái nhìn từ −Z: lật để chữ, họa tiết vẫn chạy từ đuôi tới đầu.
  return g.applyMatrix4(
    tr((x0 + x1) / 2, (y0 + y1) / 2, side * (HW + off), 0, side === 1 ? 0 : Math.PI, 0),
  );
}

export function xebuytModel(): ModelSpec {
  const body = shell();
  const band = [
    sidePanel(X0 + 0.25, 2.75, 1.44, 2.32, 1),
    sidePanel(X0 + 0.25, X1 - 0.42, 1.44, 2.32, -1),
  ];
  // Cửa lên xuống bên phải (kính cao), cửa sổ tài xế bên trái đã nằm trong băng kính.
  const door = sidePanel(2.85, 3.62, 0.62, 2.32, 1, 0.008);
  const doorGap = [
    sidePanel(2.8, 2.85, 0.5, 2.36, 1, 0.009),
    sidePanel(3.62, 3.67, 0.5, 2.36, 1, 0.009),
  ];
  const stripeG = [sidePanel(-3.2, 2.6, 0.98, 1.3, 1), sidePanel(-3.2, 2.6, 0.98, 1.3, -1)];
  const word = [
    sidePanel(-0.55, 0.55, 0.96, 1.32, 1, 0.009),
    sidePanel(-0.55, 0.55, 0.96, 1.32, -1, 0.009),
  ];
  const leaf = [
    sidePanel(-4.0, -3.25, 0.55, 1.35, 1),
    sidePanel(-4.0, -3.25, 0.55, 1.35, -1),
    sidePanel(2.0, 2.75, 0.5, 1.0, -1),
  ];
  // Kính lái: tấm nghiêng theo mặt dốc đầu xe.
  const ws = decal(W - 0.22, Math.hypot(0.18, 1.14))
    .rotateY(Math.PI / 2)
    .rotateZ(Math.atan2(0.18, 1.14))
    .translate(X1 - 0.21 + 0.012, 1.93, 0);
  const rear = decal(W - 0.4, 0.6).applyMatrix4(tr(X0 - 0.006, 2.0, 0, 0, -Math.PI / 2, 0));
  // Đầu xe: ga-lăng đen, đèn pha, cản xám; đuôi: đèn hậu đỏ dựng đứng.
  const grille = rb(0.04, 0.2, 1.3, 0.02).translate(X1 + 0.01, 0.9, 0);
  const bumper = rb(0.12, 0.2, W - 0.04, 0.04).translate(X1 + 0.02, FLOOR + 0.1, 0);
  const rearBumper = rb(0.1, 0.18, W - 0.04, 0.04).translate(X0 - 0.01, FLOOR + 0.09, 0);
  const heads = [-1, 1].map((s) => rb(0.05, 0.16, 0.34, 0.05).translate(X1 + 0.005, 0.9, s * 0.83));
  const tails = [-1, 1].map((s) => rb(0.05, 0.5, 0.14, 0.03).translate(X0 - 0.005, 1.05, s * 0.94));
  const ac = rb(2.3, 0.2, 1.5, 0.08).translate(0.4, ROOF + 0.1, 0);
  const mirrors = [-1, 1].flatMap((s) => [
    rb(0.44, 0.04, 0.04, 0.015).translate(X1 + 0.02, 2.32, s * (HW + 0.03)),
    rb(0.08, 0.34, 0.16, 0.03).translate(X1 + 0.24, 2.1, s * (HW + 0.06)),
  ]);
  const tires: BufferGeometry[] = [];
  const hubs: BufferGeometry[] = [];
  for (const ax of AXLES)
    for (const s of [-1, 1]) {
      tires.push(tire(WHEEL_R, 0.24, 48).translate(ax, WHEEL_R, s * (HW - 0.16)));
      hubs.push(cylinderZ(0.22, 0.02, 24).translate(ax, WHEEL_R, s * (HW - 0.03)));
    }
  const roots = [
    {
      name: "xe_buyt",
      extras: { source: "ueh-n-toa-n1-xe-buyt-01.jpg", length: L },
      parts: [
        { name: "bus_body", geometry: merge([body, ac]), material: MB.paint },
        { name: "bus_windows", geometry: merge(band), material: MB.band },
        { name: "bus_glass", geometry: merge([door, ws, rear]), material: MB.glass },
        { name: "bus_stripe", geometry: merge(stripeG), material: MB.stripe },
        { name: "bus_word", geometry: merge(word), material: MB.word },
        { name: "bus_leaves", geometry: merge(leaf), material: MB.leaves },
        {
          name: "bus_black",
          geometry: merge([grille, ...doorGap, ...mirrors]),
          material: MB.black,
        },
        { name: "bus_bumpers", geometry: merge([bumper, rearBumper]), material: MB.grey },
        { name: "bus_heads", geometry: merge(heads), material: M.lens },
        { name: "bus_tails", geometry: merge(tails), material: M.tailLight },
        { name: "bus_tires", geometry: merge(tires), material: M.rubber },
        { name: "bus_hubs", geometry: merge(hubs), material: MB.hub },
      ],
    },
  ];
  return { name: "xebuyt", roots, maxTriangles: 60_000 };
}
