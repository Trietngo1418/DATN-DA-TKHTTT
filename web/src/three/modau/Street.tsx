// Phim trường của chặng N → B (chương 6): gắn vật liệu cho nền đường, cầu, sông (`phimTruong.ts`), dãy nhà phố (`pho.ts`),
// đặt mô hình Cơ sở B, trồng cây, đỗ xe, chạy xe đạp điện và xe buýt, bật đèn khi trời chập tối (`dusk`). Mọi thứ đổi theo
// `live.u` trong useFrame, không render lại React.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  type DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  type Fog,
  Group,
  type HemisphereLight,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from "three";
import { loadModel } from "@/three/models";
import { chapterOf, modelUrl } from "./assets";
import {
  at,
  campusHidden,
  dusk,
  KERB,
  MEDIAN,
  PARK,
  ROAD_R,
  riderAt,
  riderQ,
  roadY,
  S_B,
  setVisible,
  YAW,
} from "./chang";
import { cutRiver } from "./Earth";
import { AVENUE, RoadGrass } from "./grass";
import { rippleNormalMap, seeded } from "./Life";
import { live } from "./live";
import { dressAll } from "./look";
import { groundGeometry, type NenMat, WATER_LEVEL } from "./phimTruong";
import { type PhoMat, SIGNS, streetGeometry, WALK_Y } from "./pho";
import { addStand, Stand, type StandPart, smallScreen } from "./stand";
import { plantHedges, plantTrees } from "./trees";

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (g) draw(g);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Chữ trên bảng hiệu quán xá (vật trong cảnh, không phải chữ giao diện): tên nghề chung, không tên thương hiệu. */
const SHOPS: readonly [string, string, string][] = [
  ["CƠM TẤM", "#b3322a", "#fff6df"],
  ["TẠP HÓA", "#1f5d8c", "#fdfdfc"],
  ["CÀ PHÊ", "#3a2a20", "#f0dcae"],
  ["NHÀ THUỐC", "#1f7a4d", "#fdfdfc"],
  ["PHỞ BÒ", "#8f1f1f", "#ffe08a"],
  ["SỬA XE", "#e0a52a", "#1b1b1b"],
  ["TRÀ SỮA", "#efe3d0", "#7a4a2b"],
  ["VĂN PHÒNG PHẨM", "#24476b", "#ffe9a8"],
  ["BÁNH MÌ", "#f1c94b", "#8b2a1c"],
  ["GIẶT ỦI", "#5fa5b8", "#fdfdfc"],
  ["TIỆM TÓC", "#2c2c30", "#f2f2f2"],
  ["TRÁI CÂY", "#3f7d3a", "#fff3c4"],
];

function materials(): { nha: Record<PhoMat, MeshStandardMaterial>; pave: CanvasTexture } {
  const rnd = seeded(12);
  const wall = canvas(256, 256, (g) => {
    g.fillStyle = "#f4f4f4";
    g.fillRect(0, 0, 256, 256);
    // Vệt nước mưa chảy dọc, đốm bụi.
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(70,66,58,${0.015 + rnd() * 0.04})`;
      g.fillRect(rnd() * 256, rnd() * 60, 1 + rnd() * 5, 60 + rnd() * 190);
    }
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.1)" : "rgba(60,56,50,0.05)";
      g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
    }
  });
  const rail = canvas(128, 128, (g) => {
    g.fillStyle = "#fdfdfc";
    for (let i = 0; i < 8; i++) g.fillRect(i * 16 + 6, 0, 4, 128);
    g.fillRect(0, 0, 128, 7);
    g.fillRect(0, 118, 128, 10);
    g.lineWidth = 3;
    g.strokeStyle = "#fdfdfc";
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(i * 32 + 16, 62, 13, 0, 7);
      g.stroke();
    }
  });
  const roll = canvas(32, 64, (g) => {
    for (let i = 0; i < 8; i++) {
      const k = g.createLinearGradient(0, i * 8, 0, i * 8 + 8);
      k.addColorStop(0, "#fdfdfc");
      k.addColorStop(0.7, "#c9c9c9");
      k.addColorStop(0.92, "#6a6a6a");
      k.addColorStop(1, "#f0f0f0");
      g.fillStyle = k;
      g.fillRect(0, i * 8, 32, 8);
    }
  });
  const rows = SIGNS / 2;
  const sign = canvas(1024, rows * 128, (g) => {
    SHOPS.forEach(([t, bg, fg], i) => {
      const x = (i % 2) * 512;
      const y = Math.floor(i / 2) * 128;
      g.fillStyle = bg;
      g.fillRect(x, y, 512, 128);
      g.strokeStyle = fg;
      g.globalAlpha = 0.5;
      g.lineWidth = 4;
      g.strokeRect(x + 10, y + 10, 492, 108);
      g.globalAlpha = 1;
      g.fillStyle = fg;
      let size = 78;
      do g.font = `700 ${size--}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      while (g.measureText(t).width > 440);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(t, x + 256, y + 70);
    });
  });
  const leaf = canvas(128, 128, (g) => {
    for (let i = 0; i < 70; i++) {
      const a = -Math.PI / 2 + (rnd() - 0.5) * 2;
      const d = 20 + rnd() * 92;
      g.save();
      g.translate(64 + Math.cos(a) * d * 0.62, 126 + Math.sin(a) * d);
      g.rotate(a + (rnd() - 0.5));
      const v = 170 + rnd() * 85;
      g.fillStyle = `rgb(${v},${v},${v * 0.9})`;
      g.beginPath();
      g.ellipse(0, 0, 11, 4.5, 0, 0, 7);
      g.fill();
      g.restore();
    }
  });
  // Gạch vỉa hè 40 cm, xen hai sắc.
  const pave = canvas(256, 256, (g) => {
    const n = 5;
    const k = 256 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = 176 + rnd() * 26;
        g.fillStyle =
          (i + j) % 5 === 0
            ? `rgb(${v},${v * 0.78},${v * 0.66})`
            : `rgb(${v},${v * 0.98},${v * 0.93})`;
        g.fillRect(i * k, j * k, k, k);
        g.strokeStyle = "rgba(70,66,60,0.55)";
        g.lineWidth = 2;
        g.strokeRect(i * k, j * k, k, k);
      }
  });
  const mk = (name: string, p: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...p });
    m.name = name;
    return m;
  };
  // Tên "…glass" khớp bảng của look.tsx: kính phản chiếu cùng kiểu với khuôn viên.
  const nha = {
    tuong: mk("pho-tuong", { map: wall }),
    kinh: mk("pho-glass", { color: "#54636b", vertexColors: false }),
    lancan: mk("pho-lancan", {
      map: rail,
      alphaTest: 0.4,
      side: DoubleSide,
      roughness: 0.5,
      metalness: 0.3,
    }),
    cuon: mk("pho-cuon", { map: roll, roughness: 0.55, metalness: 0.35 }),
    bang: mk("pho-bang", {
      map: sign,
      roughness: 0.45,
      emissive: "#fdfdfc",
      emissiveMap: sign,
      emissiveIntensity: 0,
    }),
    la: mk("pho-la", { map: leaf, alphaTest: 0.4, side: DoubleSide }),
    day: mk("pho-day", { color: "#191a1b", vertexColors: false }),
    sang: mk("pho-sang", { roughness: 0.25, emissive: "#fdfdfc" }),
  };
  return { nha, pave };
}

/** Ô cửa của nhà cao tầng: 16 × 16 ô, mỗi ô một tầng 3,4 m × bước 3,2 m. Trả về ảnh màu ban ngày và ảnh đèn trong phòng. */
function towerTextures(kind: number): [CanvasTexture, CanvasTexture] {
  const N = 16;
  const C = 32;
  const day = canvas(N * C, N * C, (g) => {
    const rnd = seeded(40 + kind);
    g.fillStyle = "#f2f2f0";
    g.fillRect(0, 0, N * C, N * C);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const [x, y] = [i * C, j * C];
        const v = 46 + rnd() * 46;
        g.fillStyle = `rgb(${v * 0.82},${v},${v * 1.16})`;
        if (kind === 0) {
          g.fillRect(x + 6, y + 8, 20, 17);
          g.fillStyle = "#d4d4d0";
          g.fillRect(x + 15, y + 8, 2, 17);
          g.fillStyle = "rgba(20,24,28,0.35)";
          g.fillRect(x + 5, y + 6, 22, 3);
        } else if (kind === 1) {
          g.fillRect(x + 1, y + 4, C - 2, C - 6);
          g.fillStyle = "#8e979c";
          g.fillRect(x, y, 2, C);
          g.fillRect(x, y + C - 3, C, 3);
        } else {
          g.fillRect(x + 3, y + 7, 26, 20);
          g.fillStyle = "#dcdcd8";
          g.fillRect(x, y + 25, C, 5);
          g.fillStyle = "rgba(30,34,38,0.5)";
          g.fillRect(x + 3, y + 7, 26, 5);
        }
      }
  });
  const night = canvas(N * C, N * C, (g) => {
    const rnd = seeded(90 + kind);
    g.fillStyle = "#050505";
    g.fillRect(0, 0, N * C, N * C);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        if (rnd() > (kind === 1 ? 0.42 : 0.36)) continue;
        const k = 0.35 + rnd() * 0.65;
        const warm = rnd() < 0.72;
        g.fillStyle = warm
          ? `rgb(${255 * k},${206 * k},${140 * k})`
          : `rgb(${214 * k},${230 * k},${255 * k})`;
        const [x, y] = [i * C, j * C];
        if (kind === 0) g.fillRect(x + 6, y + 9, 20, 16);
        else if (kind === 1) g.fillRect(x + 2, y + 5, C - 3, C - 8);
        else g.fillRect(x + 3, y + 12, 26, 13);
      }
  });
  return [day, night];
}

function nenMaterials(pave: CanvasTexture): Record<NenMat, MeshStandardMaterial> {
  const mk = (name: string, p: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
    const m = new MeshStandardMaterial({ roughness: 0.9, ...p });
    m.name = name;
    return m;
  };
  const thap = (k: number) => {
    const [day, night] = towerTextures(k);
    return mk(`pho-thap${k}`, {
      map: day,
      emissive: "#fdfdfc",
      emissiveMap: night,
      emissiveIntensity: 0,
      vertexColors: true,
      roughness: k === 1 ? 0.35 : 0.8,
    });
  };
  // Tên "c-…" khớp bảng DRESS của look.tsx: nhựa đường, đá, cỏ cùng lớp vân với khuôn viên.
  return {
    duong: mk("c-road", {}),
    // Nhấc vạch về phía máy trong bộ đệm độ sâu: nhìn xa ở góc thấp vạch không bị mặt đường ăn thành nét đứt.
    vach: mk("pho-vach", {
      roughness: 0.75,
      color: "#efeeea",
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    }),
    bovia: mk("c-curb", { color: "#b9b5ab" }),
    viahe: mk("c-pave", { map: pave }),
    co: mk("c-lawn", { color: "#7d8f4e" }),
    betong: mk("c-stone", { color: "#b4b1a9" }),
    thep: mk("pho-thep", { vertexColors: true, roughness: 0.4, metalness: 0.55 }),
    ke: mk("c-granite", { color: "#8d8a82" }),
    bong: mk("pho-bong", { color: "#f4efe2", emissive: "#ffe2b4", emissiveIntensity: 0 }),
    thap0: thap(0),
    thap1: thap(1),
    thap2: thap(2),
    mai: mk("pho-mai", { vertexColors: true, color: "#b9b6ae" }),
  };
}

/** Vệt sáng tròn của đèn dán xuống mặt đường, mặt hè: cộng sáng, không ghi chiều sâu. */
function pools(
  spots: readonly [s: number, d: number, y: number, rs: number, rd: number][],
  tex: CanvasTexture,
  color: string,
  drape = false,
) {
  const m = new MeshBasicMaterial({
    map: tex,
    color,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  // Tấm sáng phủ theo mặt đường: chia lưới dọc đường để ôm độ vồng của cầu, và nhấc lên ở dải phân cách. Tấm phẳng thì
  // bị dốc cầu cắt thành mép nhọn.
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const [s, d, y, rs, rd] of spots) {
    const flat = Math.abs(roadY(s - rs / 2) - roadY(s + rs / 2)) < 0.002;
    const cols = flat ? [0, 1] : Array.from({ length: 9 }, (_, i) => i / 8);
    const [d0, d1] = [d - rd / 2, d + rd / 2];
    const lift = (e: number) =>
      drape && e > MEDIAN[0] - 0.01 && e < MEDIAN[1] + 0.01 ? KERB + 0.07 : 0;
    const rows = drape
      ? [
          d0,
          ...[MEDIAN[0] - 0.02, MEDIAN[0], MEDIAN[1], MEDIAN[1] + 0.02].filter(
            (e) => e > d0 && e < d1,
          ),
          d1,
        ]
      : [d0, d1];
    const base = pos.length / 3;
    for (const a of cols)
      for (const e of rows) {
        const t = s + (a - 0.5) * rs;
        const [x, z] = at(t, e);
        pos.push(x, y + roadY(t) - roadY(s) + lift(e), z);
        uv.push(a, (e - d0) / rd);
      }
    const n = rows.length;
    for (let i = 0; i + 1 < cols.length; i++)
      for (let j = 0; j + 1 < n; j++) {
        const q = base + i * n + j;
        idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
      }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  m.side = DoubleSide;
  const mesh = new Mesh(geo, m);
  mesh.renderOrder = 3;
  return mesh;
}

/** Quầng đèn xe: tấm nhỏ cộng sáng. */
function lampSprite(tex: CanvasTexture, color: string, size: number): Mesh {
  const m = new Mesh(
    new PlaneGeometry(size, size),
    new MeshBasicMaterial({
      map: tex,
      color,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  m.renderOrder = 4;
  return m;
}

type Dimmer = (k: number) => void;
type Built = {
  root: Group;
  rider: Group;
  bus: Group[];
  dim: Dimmer[];
  lens: Mesh[];
  ripple: ReturnType<typeof rippleNormalMap>;
};

/** Cây trước Cơ sở B (hệ của mô hình: x dọc phố, z vào trong, cao), theo ảnh mặt tiền. */
const COSOB_TREES: readonly [number, number, number][] = [
  [-20.5, 1.3, 9.5],
  [-14.5, 1.3, 11],
  [27.6, 12, 8],
  [27.6, 21, 9],
  [27.6, 31, 9],
];

/** Vật liệu của Cơ sở B lên đèn: phòng, đèn sảnh, chữ nổi. */
const NIGHT_B: readonly [RegExp, string, number][] = [
  [/^cb-glass-lit$/, "#ffdca6", 0.85],
  [/^cb-lamp/, "#ffe6bd", 2.6],
  [/^cb-letters/, "#2f7fd6", 1.1],
  [/^cb-ueh/, "#ff8a4a", 1.2],
];

async function buildSet(wind: { value: number } | null): Promise<Built> {
  const [moped, far, bus, coso] = await Promise.all(
    ["ebike-mid.glb", "ebike-lod.glb", "xebuyt.glb", "coso-b.glb"].map((f) =>
      loadModel(modelUrl(f)),
    ),
  );
  const root = new Group();
  const dim: Dimmer[] = [];
  const { nha, pave } = materials();
  const nen = nenMaterials(pave);
  const ground = groundGeometry();
  const street = streetGeometry();
  const add = (name: string, geo: BufferGeometry, mat: MeshStandardMaterial, cast: boolean) => {
    const m = new Mesh(geo, mat);
    m.name = `pho_${name}`;
    m.castShadow = cast;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };
  for (const [k, geo] of Object.entries(ground.geos))
    add(k, geo, nen[k as NenMat], /^(betong|thep|bovia)$/.test(k));
  for (const [k, geo] of Object.entries(street.geos))
    add(k, geo, nha[k as PhoMat], !/^(kinh|sang)$/.test(k));
  dressAll(root);
  // `dressAll` chép vài vật liệu: lấy bản đang gắn trên lưới để bật đèn.
  const live0 = (name: string) =>
    (root.getObjectByName(`pho_${name}`) as Mesh).material as MeshStandardMaterial;
  // Kính sáng đèn: màu theo từng ô nằm ở màu đỉnh, nhân vào phần tự sáng.
  const sang = live0("sang");
  sang.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;",
    );
  };
  sang.customProgramCacheKey = () => "pho-sang";
  dim.push((k) => {
    sang.emissiveIntensity = 0.12 + 1.55 * k;
    live0("bang").emissiveIntensity = 0.95 * k;
    live0("bong").emissiveIntensity = 7 * k;
    for (const n of ["thap0", "thap1", "thap2"]) live0(n).emissiveIntensity = 1.15 * k;
  });

  // Sông.
  const ripple = rippleNormalMap();
  ripple.repeat.set(60, 6);
  const water = new Mesh(
    new PlaneGeometry(1800, 90).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({
      color: "#2f4a4a",
      roughness: 0.12,
      metalness: 0.35,
      normalMap: ripple,
    }),
  );
  (water.material as MeshStandardMaterial).normalScale.set(0.35, 0.35);
  {
    const [x, z] = at(488, 0);
    water.position.set(x, WATER_LEVEL, z);
    water.rotation.y = YAW + Math.PI / 2;
    water.receiveShadow = true;
    root.add(water);
  }

  // Cơ sở B.
  const b = coso.scene.clone();
  const lit = new Map<string, MeshStandardMaterial>();
  b.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
  });
  dressAll(b);
  b.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const src = m.material as MeshStandardMaterial;
    const n = NIGHT_B.find(([re]) => re.test(src.name));
    if (!n) return;
    let y = lit.get(src.uuid);
    if (!y) {
      const made = src.clone();
      made.onBeforeCompile = src.onBeforeCompile;
      made.customProgramCacheKey = src.customProgramCacheKey;
      made.emissive = new Color(n[1]);
      made.emissiveIntensity = 0;
      dim.push((k) => {
        made.emissiveIntensity = n[2] * k;
      });
      lit.set(src.uuid, made);
      y = made;
    }
    m.material = y;
  });
  {
    const [x, z] = at(S_B, ROAD_R[1]);
    b.position.set(x, roadY(S_B) + KERB, z);
    b.rotation.y = YAW;
    root.add(b);
  }

  // Xe máy điện đỗ trên hè và ở bãi của Cơ sở B.
  const up = new Vector3(0, 1, 0);
  const rnd = seeded(44);
  const one = new Vector3(1, 1, 1);
  const pose = (s: number, d: number, y: number, yaw: number) => {
    const [x, z] = at(s, d);
    return new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromAxisAngle(up, yaw),
      one,
    );
  };
  const poses = street.bikes.map(([s, d, t]) =>
    pose(s, d, WALK_Y, YAW + t * (Math.PI / 2) + (rnd() - 0.5) * 0.22),
  );
  for (const k of [6.5, 7.5, 8.5, 12.5, 14.5])
    poses.push(pose(S_B + k, ROAD_R[1] + PARK[1], WALK_Y, YAW - Math.PI / 2));
  const levels = [moped, far].map(({ scene }) => {
    const parts: StandPart[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const s = o as Mesh;
      if (s.isMesh)
        parts.push({
          geometry: s.geometry,
          material: s.material as Material,
          at: s.matrixWorld,
          name: "xe_do",
        });
    });
    return parts;
  });
  addStand(
    root,
    new Stand(
      levels,
      poses.map((m) => ({ m })),
      { shade: 1, cuts: [70] },
    ),
  );

  // Cây: dải phân cách, ven sông, hè phố, trước Cơ sở B.
  const spots = [
    ...ground.trees.map(([s, d, h]) => ({
      s,
      d,
      h,
      y: d > -13 && d < -9 ? roadY(s) + 0.2 : -0.1,
      w: 0.62,
    })),
    ...street.trees.map(([s, d]) => ({
      s,
      d,
      h: 11 + rnd() * 3,
      y: WALK_Y,
      w: 0.42 + rnd() * 0.08,
    })),
    ...COSOB_TREES.map(([x, z, h]) => ({ s: S_B + x, d: ROAD_R[1] + z, h, y: WALK_Y, w: 0.46 })),
  ];
  await plantTrees(
    root,
    spots.map(({ s, d, h, y, w }) => {
      const [x, z] = at(s, d);
      return { x, y, z, h, w: h * w };
    }),
    wind,
  );

  await plantHedges(
    root,
    ground.hedges.map(([s, d]) => {
      const [x, z] = at(s, d);
      return { x, y: roadY(s) + KERB + 0.05, z, yaw: YAW };
    }),
    wind,
  );

  // Vệt sáng dưới đèn đường, trước cửa hàng.
  const glowTex = canvas(128, 128, (g) => {
    const k = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    k.addColorStop(0, "rgba(253,253,252,1)");
    k.addColorStop(0.35, "rgba(253,253,252,0.5)");
    k.addColorStop(0.7, "rgba(253,253,252,0.13)");
    k.addColorStop(1, "rgba(253,253,252,0)");
    g.fillStyle = k;
    g.fillRect(0, 0, 128, 128);
  });
  const road = pools(
    ground.lamps.map(([s, d]) => [s, d, roadY(s) + 0.03, 23, 15]),
    glowTex,
    "#ffc98a",
    true,
  );
  const shops = pools(
    street.glow.map(([s, F, w]) => [s, F > 0 ? F - 1.6 : F + 1.6, WALK_Y + 0.02, w * 1.5, 5.6]),
    glowTex,
    "#ffd49a",
  );
  root.add(road, shops);
  dim.push((k) => {
    (road.material as MeshBasicMaterial).opacity = 0.34 * k;
    (shops.material as MeshBasicMaterial).opacity = 0.42 * k;
  });

  // Xe đạp điện của chuyến: đèn trước, đèn sau, vệt sáng trên mặt đường.
  const rider = new Group();
  const eb = moped.scene.clone();
  eb.traverse((o) => {
    o.castShadow = true;
  });
  const front = lampSprite(glowTex, "#fff0d0", 0.5);
  front.position.set(0.62, 0.86, 0);
  front.rotation.y = Math.PI / 2;
  const tail = lampSprite(glowTex, "#ff3b20", 0.34);
  tail.position.set(-0.8, 0.62, 0);
  tail.rotation.y = -Math.PI / 2;
  // Vệt đèn trên mặt đường: hẹp ở bánh trước, xòe dần và nhạt dần về phía trước.
  const beamTex = canvas(256, 128, (g) => {
    const px = g.createImageData(256, 128);
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 256; x++) {
        const t = x / 255;
        const half = 0.1 + 0.8 * t;
        const o = Math.abs(y / 63.5 - 1) / half;
        const side = Math.max(0, 1 - o * o) ** 1.5;
        const along = Math.min(1, t / 0.12) * (1 - t) ** 1.4;
        px.data.set([253, 253, 252, 255 * side * along], (y * 256 + x) * 4);
      }
    g.putImageData(px, 0, 0);
  });
  const beam = lampSprite(beamTex, "#ffedc4", 1);
  beam.rotation.x = -Math.PI / 2;
  beam.scale.set(9, 3.4, 1);
  beam.position.set(5.1, 0.035, 0);
  rider.add(eb, front, tail, beam);
  dim.push((k) => {
    (front.material as MeshBasicMaterial).opacity = 0.25 + 0.75 * k;
    (tail.material as MeshBasicMaterial).opacity = 0.2 + 0.8 * k;
    (beam.material as MeshBasicMaterial).opacity = 0.32 * k;
  });

  // Hai xe buýt chạy ngược chiều ở lòng đường bên kia.
  const buses = [0, 1].map(() => {
    const g = new Group();
    const c = bus.scene.clone();
    c.traverse((o) => {
      o.castShadow = true;
    });
    g.add(c);
    root.add(g);
    return g;
  });
  root.add(rider);
  root.visible = false;
  return { root, rider, bus: buses, dim, lens: [front, tail], ripple };
}

/** Chỗ hai xe buýt ngược chiều gặp máy (s) và làn (d). */
const BUS_MEET: readonly [number, number][] = [
  [330, -17],
  [735, -23],
];

export function FilmSet({ ready, wind }: { ready: number; wind: { value: number } | null }) {
  const [set, setSet] = useState<Built | null>(null);
  const due = ready >= chapterOf("coso-b.glb");
  const small = useMemo(smallScreen, []);
  const last = useRef(-1);
  useEffect(() => {
    if (!due) return;
    let alive = true;
    buildSet(wind)
      .then((b) => {
        if (alive) setSet(b);
      })
      .catch((e: unknown) => console.error("Không dựng được chặng tới Cơ sở B", e));
    return () => {
      alive = false;
    };
  }, [due, wind]);
  useFrame((_, dt) => {
    if (!set) return;
    const u = live.u;
    const on = setVisible(u);
    if (set.root.visible !== on) {
      set.root.visible = on;
      cutRiver(on);
    }
    if (!on) return;
    const k = dusk(u);
    if (Math.abs(k - last.current) > 1e-3) {
      last.current = k;
      for (const f of set.dim) f(k);
    }
    const q = riderQ(u);
    const p = riderAt(q);
    const [x, z] = at(p.s, p.d);
    set.rider.position.set(x, p.y, z);
    // Nghiêng nhẹ vào phía rẽ.
    set.rider.rotation.set(p.lean * 0.13, YAW - p.turn, 0, "YXZ");
    BUS_MEET.forEach(([s0, d], i) => {
      const s = s0 + (s0 - p.s) * 0.75;
      const [bx, bz] = at(s, d);
      set.bus[i].position.set(bx, roadY(s), bz);
      set.bus[i].rotation.y = YAW + Math.PI;
      set.bus[i].visible = Math.abs(s - p.s) < 420 && s > 170;
    });
    if (wind) {
      set.ripple.offset.x += dt * 0.012;
      set.ripple.offset.y += dt * 0.02;
    }
  });
  return set ? (
    <>
      <primitive object={set.root} />
      <RoadGrass ready={2} density={small ? 0.25 : 0.7} path={AVENUE} />
    </>
  ) : null;
}

/* ---------- trời chập tối ---------- */

const NIGHT = {
  zenith: new Color("#3a5e9a"),
  horizon: new Color("#c3a39d"),
  horizonSun: new Color("#ffa65c"),
  sun: new Color("#ff9d5e"),
  sky: new Color("#93a4c6"),
  ground: new Color("#8a6f60"),
  fog: new Color("#a8968f"),
};
type Uni = Record<string, { value: Color }>;

/**
 * Kéo nắng, vòm trời, sương từ chiều sang chập tối theo `dusk(u)`, mỗi khung một phép trộn nhỏ (không render lại React,
 * không đổi hướng nắng nên bóng đứng yên). Về 0 thì trả đúng giá trị ban đầu.
 */
export function Dusk() {
  const scene = useThree((s) => s.scene);
  const base = useRef<{
    sun: DirectionalLight;
    hemi: HemisphereLight;
    sky: Uni[];
    keep: {
      sun: Color;
      si: number;
      hemi: Color;
      ground: Color;
      hi: number;
      fog: Color;
      sky: Color[][];
      env: number;
    };
  } | null>(null);
  useFrame(() => {
    const k = dusk(live.u);
    if (k <= 0.0005) {
      const b = base.current;
      if (!b) return;
      b.sun.color.copy(b.keep.sun);
      b.sun.intensity = b.keep.si;
      b.hemi.color.copy(b.keep.hemi);
      b.hemi.groundColor.copy(b.keep.ground);
      b.hemi.intensity = b.keep.hi;
      (scene.fog as Fog).color.copy(b.keep.fog);
      scene.environmentIntensity = b.keep.env;
      b.sky.forEach((q, i) => {
        ["uZenith", "uHorizon", "uHorizonSun"].forEach((n, j) => {
          q[n].value.copy(b.keep.sky[i][j]);
        });
      });
      base.current = null;
      return;
    }
    if (!base.current) {
      let sun: DirectionalLight | null = null;
      let hemi: HemisphereLight | null = null;
      const sky: Uni[] = [];
      scene.traverse((o: Object3D) => {
        if ((o as DirectionalLight).isDirectionalLight) sun = o as DirectionalLight;
        if ((o as HemisphereLight).isHemisphereLight) hemi = o as HemisphereLight;
        const q = ((o as Mesh).material as { uniforms?: Uni } | undefined)?.uniforms;
        if (q?.uZenith) sky.push(q);
      });
      if (!sun || !hemi || !scene.fog) return;
      const s = sun as DirectionalLight;
      const h = hemi as HemisphereLight;
      base.current = {
        sun: s,
        hemi: h,
        sky,
        keep: {
          sun: s.color.clone(),
          si: s.intensity,
          hemi: h.color.clone(),
          ground: h.groundColor.clone(),
          hi: h.intensity,
          fog: (scene.fog as Fog).color.clone(),
          sky: sky.map((q) => [
            q.uZenith.value.clone(),
            q.uHorizon.value.clone(),
            q.uHorizonSun.value.clone(),
          ]),
          env: scene.environmentIntensity,
        },
      };
    }
    const b = base.current;
    b.sun.color.copy(b.keep.sun).lerp(NIGHT.sun, k);
    b.sun.intensity = b.keep.si * (1 - 0.78 * k);
    b.hemi.color.copy(b.keep.hemi).lerp(NIGHT.sky, k);
    b.hemi.groundColor.copy(b.keep.ground).lerp(NIGHT.ground, k);
    b.hemi.intensity = b.keep.hi * (1 + 0.45 * k);
    (scene.fog as Fog).color.copy(b.keep.fog).lerp(NIGHT.fog, k);
    scene.environmentIntensity = b.keep.env * (1 - 0.4 * k);
    const goal = [NIGHT.zenith, NIGHT.horizon, NIGHT.horizonSun];
    b.sky.forEach((q, i) => {
      ["uZenith", "uHorizon", "uHorizonSun"].forEach((n, j) => {
        q[n].value.copy(b.keep.sky[i][j]).lerp(goal[j], k);
      });
    });
  });
  return null;
}

/** Ẩn khuôn viên khi máy đã khuất sau dãy phố: không còn gì để thấy, đỡ một triệu tam giác mỗi khung. */
export function CampusGate({ children }: { children: React.ReactNode }) {
  const g = useRef<Group>(null);
  useFrame(() => {
    if (g.current) g.current.visible = !campusHidden(live.u);
  });
  return <group ref={g}>{children}</group>;
}
