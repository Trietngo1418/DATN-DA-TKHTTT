// N-05 cận cảnh của trang mở đầu: nạp `scooter-hero.glb` (mỗi chi tiết CAD một nút), tháo rời theo nhóm lắp ráp rồi
// bánh quay theo quãng đường, đèn trạng thái và màn LED pin đổi theo trạng thái khóa.
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import {
  CanvasTexture,
  Color,
  type Group,
  type Mesh,
  MeshStandardMaterial,
  type Object3D,
  SRGBColorSpace,
  Vector3,
} from "three";
import { loadModel } from "@/three/models";
import { modelUrl } from "./assets";
import { live } from "./live";
import { explodeAt, n05RideS, standUpAt, unlockAt } from "./ride";
import { groundY, headingAt, pointAt } from "./route";
import { clamp, smooth } from "./story";

const WHEEL_R = 0.1;

type V3 = [number, number, number];
/** Hướng bung của từng nhóm lắp ráp (m) và thứ tự rời đi (0 trước, 1 sau). */
const BLOW: Record<string, { d: V3; o: number }> = {
  keys: { d: [-0.3, 0.52, 0.22], o: 0 },
  grip: { d: [-0.06, 0.5, 0], o: 0.02 },
  brake: { d: [0.22, 0.6, 0.16], o: 0.04 },
  cable: { d: [0.5, 0.18, 0.12], o: 0.06 },
  stem: { d: [-0.02, 0.44, 0], o: 0.1 },
  fold_pin: { d: [0.12, 0.2, 0.2], o: 0.12 },
  fold: { d: [0.05, 0.24, 0], o: 0.14 },
  switch: { d: [-0.16, 0.5, -0.3], o: 0.06 },
  socket: { d: [-0.16, 0.62, -0.26], o: 0.08 },
  display: { d: [-0.16, 0.86, 0.02], o: 0.04 },
  box: { d: [-0.16, 0.54, 0], o: 0.12 },
  plate_rear: { d: [-0.06, 0.3, 0], o: 0.18 },
  plate_front: { d: [0.1, 0.3, 0], o: 0.2 },
  plate_mid: { d: [0, 0.2, 0], o: 0.24 },
  frame: { d: [0, 0, 0], o: 0.3 },
  kickstand: { d: [0, -0.06, -0.24], o: 0.2 },
  link: { d: [-0.1, -0.02, 0.18], o: 0.26 },
  shock: { d: [-0.2, 0.2, 0], o: 0.22 },
  spring: { d: [-0.2, 0.2, 0], o: 0.22 },
  arm: { d: [-0.24, 0, 0], o: 0.28 },
  lock: { d: [-0.42, 0.24, 0], o: 0.1 },
  fork: { d: [0.2, 0.04, 0], o: 0.28 },
  axle: { d: [0, 0, 0.4], o: 0.05 },
  wheel_front: { d: [0.44, 0.02, 0], o: 0.16 },
  wheel_rear: { d: [-0.5, 0.02, 0], o: 0.16 },
  drum: { d: [0, 0.02, -0.2], o: 0.2 },
  tire: { d: [0, 0, 0], o: 0.3 },
  rim: { d: [0, 0, 0.13], o: 0.26 },
  hub: { d: [0, 0, 0.27], o: 0.2 },
};
/** Nhấc cả xe khỏi mặt giấy lúc bung, để không chi tiết nào chui xuống sàn. */
const RAISE = 0.16;
/** Độ bung chung. */
const SPREAD = 0.62;

type Rig = {
  pieces: Piece[];
  strip: MeshStandardMaterial | null;
  wheels: (Object3D | undefined)[];
  pin?: Object3D;
  stand?: Object3D;
  pinHome: Vector3;
};
type Piece = { o: Object3D; home: Vector3; d: Vector3; start: number; spin: number };

/** Màn LED bảy thanh trên nắp hộp: số pin. */
function drawLed(c: HTMLCanvasElement, text: string, color: string): void {
  const g = c.getContext("2d");
  if (!g) return;
  g.fillStyle = "#0a0b0c";
  g.fillRect(0, 0, c.width, c.height);
  const SEG: Record<string, string> = {
    "0": "abcdef",
    "1": "bc",
    "2": "abged",
    "3": "abgcd",
    "4": "fgbc",
    "5": "afgcd",
    "6": "afgecd",
    "7": "abc",
    "8": "abcdefg",
    "9": "abcdfg",
  };
  const w = 86;
  const h = 150;
  const k = 17;
  const x0 = (c.width - text.length * (w + 34) + 34) / 2;
  const y0 = (c.height - h) / 2;
  const bar = (x: number, y: number, bw: number, bh: number, on: boolean) => {
    g.fillStyle = on ? color : "rgba(255,120,90,0.07)";
    g.beginPath();
    g.roundRect(x, y, bw, bh, 6);
    g.fill();
  };
  [...text].forEach((ch, i) => {
    const x = x0 + i * (w + 34);
    const on = (s: string) => SEG[ch]?.includes(s) ?? false;
    const hh = h / 2;
    bar(x + k, y0, w - 2 * k, k, on("a"));
    bar(x + w - k, y0 + k * 0.6, k, hh - k * 0.9, on("b"));
    bar(x + w - k, y0 + hh + k * 0.3, k, hh - k * 0.9, on("c"));
    bar(x + k, y0 + h - k, w - 2 * k, k, on("d"));
    bar(x, y0 + hh + k * 0.3, k, hh - k * 0.9, on("e"));
    bar(x, y0 + k * 0.6, k, hh - k * 0.9, on("f"));
    bar(x + k, y0 + hh - k / 2, w - 2 * k, k, on("g"));
  });
}

const RED = new Color("#e5484d");
const MINT = new Color("#7dffa0");

/** Mặt lát, mặt nhựa cao hơn `groundY` chừng này (m). */
const TREAD = 0.06;

/** N-05 cận cảnh, đứng và chạy theo tiến độ cuộn `live.u`. */
export function HeroN05({ battery = 82 }: { battery?: number }) {
  const [root, setRoot] = useState<Object3D | null>(null);
  const holder = useRef<Group>(null);
  useEffect(() => {
    let alive = true;
    loadModel(modelUrl("scooter-hero.glb")).then((g) => {
      if (!alive) return;
      setRoot(g.scene.clone(true));
    });
    return () => {
      alive = false;
    };
  }, []);

  const [rig, setRig] = useState<Rig | null>(null);
  useEffect(() => {
    if (!root) return;
    const pieces: Piece[] = [];
    let strip: MeshStandardMaterial | null = null;
    const led = document.createElement("canvas");
    led.width = 512;
    led.height = 215;
    drawLed(led, String(battery), "#ff5b3d");
    const ledTex = new CanvasTexture(led);
    ledTex.colorSpace = SRGBColorSpace;
    ledTex.flipY = false;
    ledTex.anisotropy = 8;
    root.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        const mat = m.material as MeshStandardMaterial;
        for (const t of [mat.map, mat.roughnessMap, mat.normalMap]) if (t) t.anisotropy = 8;
        if (mat.name === "hero-strip") {
          strip ??= mat.clone() as MeshStandardMaterial;
          m.material = strip;
        }
        if (mat.name === "hero-led")
          m.material = new MeshStandardMaterial({
            color: "#010101",
            emissive: "#fdfdfc",
            emissiveMap: ledTex,
            emissiveIntensity: 2.4,
            roughness: 0.25,
          });
      }
      const group = (o.userData as { group?: string }).group;
      const b = group ? BLOW[group] : undefined;
      if (!b) return;
      const d = new Vector3(...b.d);
      // Hai tay nắm, hai nửa vành, bạc đạn và ốc: bung về đúng phía của mình theo bề ngang.
      if (group === "grip") d.z = Math.sign(o.position.z) * 0.22;
      if (group === "rim" || group === "hub") d.z *= Math.sign(o.position.z || 1);
      if (group === "drum") d.z = Math.sign(o.position.z) * 0.26;
      if (group === "drum" || group === "axle") d.x = o.position.x > 0 ? 0.44 : -0.5;
      if (group === "drum" || group === "axle") d.y = 0.02;
      if (group === "axle") d.z = 0.42;
      pieces.push({ o, home: o.position.clone(), d, start: b.o, spin: 0 });
    });
    setRig({
      pieces,
      strip: strip as MeshStandardMaterial | null,
      wheels: [root.getObjectByName("wheel_front"), root.getObjectByName("wheel_rear")],
      pin: root.getObjectByName("lock_pin"),
      stand: root.getObjectByName("kickstand"),
      pinHome: root.getObjectByName("lock_pin")?.position.clone() ?? new Vector3(),
    });
  }, [root, battery]);

  useFrame(({ clock }) => {
    const h = holder.current;
    if (!h || !rig) return;
    const u = live.u;
    const e = explodeAt(u);
    const at = n05RideS(u);
    const [x, z] = pointAt(at);
    const [hx, hz] = headingAt(at);
    const y0 = groundY(x - hx * 0.44, z - hz * 0.44);
    const y1 = groundY(x + hx * 0.44, z + hz * 0.44);
    const up = standUpAt(u);
    const on = unlockAt(u);
    // Xe tháo rời lơ lửng, xoay chậm; ráp xong thì hạ bánh xuống mặt đất. Vào cua thì nghiêng theo độ gắt.
    const [ax, az] = headingAt(at + 2.5, 2);
    const turn = Math.max(-1, Math.min(1, (hx * az - hz * ax) * 2.2));
    h.position.set(x, (y0 + y1) / 2 + TREAD + e * RAISE, z);
    h.rotation.set(0, Math.atan2(-hz, hx) + e * 0.28, Math.atan2(y1 - y0, 0.88), "YZX");
    h.rotation.x = ((1 - up) * -0.052 + up * turn * 0.16) * (1 - e);
    const idle = Math.sin(clock.elapsedTime * 0.7) * 0.012 * e;
    for (const p of rig.pieces) {
      const k = smooth(clamp((e * 1.32 - p.start * 1.0) / 1.02));
      p.o.position.copy(p.home).addScaledVector(p.d, k * SPREAD * (1 + idle * 2));
    }
    const roll = -at / WHEEL_R;
    for (const w of rig.wheels) if (w) w.rotation.z = roll + e * 1.2;
    if (rig.pin) rig.pin.position.copy(rig.pinHome).setZ(rig.pinHome.z + on * 0.05);
    if (rig.stand) rig.stand.rotation.z = up * -1.35;
    if (rig.strip) {
      const c = RED.clone().lerp(MINT, on);
      rig.strip.emissive.copy(c);
      rig.strip.color.copy(c);
      rig.strip.emissiveIntensity = 2.6 + 0.8 * on;
    }
  });

  return <group ref={holder}>{root ? <primitive object={root} /> : null}</group>;
}
