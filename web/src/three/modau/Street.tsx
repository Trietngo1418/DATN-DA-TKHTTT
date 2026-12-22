// Đoạn phố nhiều chi tiết của chương 6 (`pho.ts` dựng hình): gắn vật liệu, vẽ bảng hiệu, trồng cây cận cảnh, đỗ xe trên vỉa
// hè. Chỉ hiện quanh lúc máy bám xe đạp điện.
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import {
  CanvasTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from "three";
import { loadModel } from "@/three/models";
import { chapterOf, modelUrl } from "./assets";
import { seeded } from "./Life";
import { live } from "./live";
import { dressAll } from "./look";
import {
  type PhoMat,
  ROAD_Y,
  SIGNS,
  STREET_BOX,
  STREET_LEN,
  STREET_YAW,
  streetGeometry,
  streetPoint,
} from "./pho";
import { plantTrees } from "./trees";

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

function materials(): Record<PhoMat, MeshStandardMaterial> {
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
  // Tên "c-…" và "…glass" khớp bảng DRESS của look.tsx: nhựa đường, đá, kính nhận cùng lớp vân, phản chiếu với khuôn viên.
  return {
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
    bang: mk("pho-bang", { map: sign, roughness: 0.45 }),
    la: mk("pho-la", { map: leaf, alphaTest: 0.4, side: DoubleSide }),
    day: mk("pho-day", { color: "#191a1b", vertexColors: false }),
    duong: mk("c-road", { vertexColors: false }),
    bovia: mk("c-curb", { color: "#b9b5ab", vertexColors: false }),
    viahe: mk("c-pave", { map: pave, vertexColors: false }),
    vach: mk("pho-vach", { roughness: 0.75 }),
  };
}

/** Quãng nào của phố có đường ngang (mặt đường nhỏ của mô hình phố chạm mép nhà): chừa trống. */
function crossings(city: Object3D): (s: number, side: 1 | -1) => boolean {
  const hit = [
    new Uint8Array(Math.ceil(STREET_LEN) + 1),
    new Uint8Array(Math.ceil(STREET_LEN) + 1),
  ];
  const { at, dir } = STREET_BOX;
  const v = new Vector3();
  city.updateMatrixWorld(true);
  city.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || (m.material as Material).name !== "sb-road-minor") return;
    const p = m.geometry.getAttribute("position");
    const ix = m.geometry.index;
    if (!ix) return;
    for (let i = 0; i < ix.count; i += 3) {
      const q: [number, number][] = [];
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(p, ix.getX(i + k)).applyMatrix4(m.matrixWorld);
        const dx = v.x - at[0];
        const dz = v.z - at[1];
        q.push([dx * dir[0] + dz * dir[1], -dx * dir[1] + dz * dir[0]]);
      }
      const s0 = Math.min(q[0][0], q[1][0], q[2][0]);
      const s1 = Math.max(q[0][0], q[1][0], q[2][0]);
      const d0 = Math.min(q[0][1], q[1][1], q[2][1]);
      const d1 = Math.max(q[0][1], q[1][1], q[2][1]);
      // Chỉ đường cắt ngang (tam giác dài theo d, hẹp theo s); đường song song thì bỏ qua.
      if (s1 < 0 || s0 > STREET_LEN || s1 - s0 > 16) continue;
      for (const [k, a, b] of [
        [0, 13, 24],
        [1, -24, -13],
      ] as const)
        if (d1 > a && d0 < b)
          for (let s = Math.max(0, Math.floor(s0)); s <= Math.min(STREET_LEN, s1); s++)
            hit[k][s] = 1;
    }
  });
  return (s, side) => {
    const h = hit[side > 0 ? 0 : 1];
    for (let k = -3; k <= 3; k++) if (h[Math.round(s) + k]) return true;
    return false;
  };
}

export function Street({ ready, wind }: { ready: number; wind: { value: number } | null }) {
  const [root, setRoot] = useState<Group | null>(null);
  const due = ready >= chapterOf("saban-tuyen.glb");
  const group = useRef<Group | null>(null);
  useEffect(() => {
    if (!due) return;
    let alive = true;
    Promise.all([loadModel(modelUrl("saban-tuyen.glb")), loadModel(modelUrl("ebike-mid.glb"))])
      .then(async ([city, moped]) => {
        const { geos, trees, bikes } = streetGeometry(crossings(city.scene));
        const mats = materials();
        const g = new Group();
        for (const [k, geo] of Object.entries(geos)) {
          const m = new Mesh(geo, mats[k as PhoMat]);
          m.name = `pho_${k}`;
          m.castShadow = !/^(duong|vach|viahe|bovia|kinh)$/.test(k);
          m.receiveShadow = k !== "day";
          g.add(m);
        }
        dressAll(g);
        // Xe máy điện dựng trên vỉa hè trước cửa.
        const up = new Vector3(0, 1, 0);
        const rnd = seeded(44);
        const poses = bikes.map(([s, d, t]) => {
          const [x, z] = streetPoint(s, d);
          const q = new Quaternion().setFromAxisAngle(
            up,
            STREET_YAW + t * (Math.PI / 2) + (rnd() - 0.5) * 0.22,
          );
          return new Matrix4().compose(new Vector3(x, ROAD_Y + 0.18, z), q, new Vector3(1, 1, 1));
        });
        moped.scene.updateMatrixWorld(true);
        const m4 = new Matrix4();
        moped.scene.traverse((o) => {
          const s = o as Mesh;
          if (!s.isMesh) return;
          const im = new InstancedMesh(s.geometry, s.material, poses.length);
          poses.forEach((p, i) => {
            im.setMatrixAt(i, m4.multiplyMatrices(p, s.matrixWorld));
          });
          im.castShadow = true;
          im.receiveShadow = true;
          g.add(im);
        });
        await plantTrees(
          g,
          trees.map(([s, d]) => {
            const [x, z] = streetPoint(s, d);
            // Cây phố thân cao, tán gọn: mặt tiền và bảng hiệu lộ ra dưới tán.
            const h = 12 + rnd() * 3;
            return { x, y: ROAD_Y + 0.16, z, h, w: h * (0.42 + rnd() * 0.08) };
          }),
          wind,
        );
        if (!alive) return;
        g.visible = false;
        group.current = g;
        setRoot(g);
      })
      .catch((e: unknown) => console.error("Không dựng được đoạn phố", e));
    return () => {
      alive = false;
    };
  }, [due, wind]);
  useFrame(() => {
    if (group.current) group.current.visible = live.u > 0.8 && live.u < 0.965;
  });
  return root ? <primitive object={root} /> : null;
}
