// Ba loại xe lái được trong cảnh 3D: mô hình, cỡ thân để va chạm, cách tăng tốc, bánh quay và bàn đạp (23/12).
// Dùng chung cho xe của mình và xe người khác.
import type { Group, Mesh, Object3D } from "three";
import type { VehicleType } from "@/lib/vehicleDot";
import { loadModel } from "@/three/models";
import type { Feel } from "./physics";

export type Spec = {
  model: string;
  /** Bán kính bánh kể cả lốp (m). */
  wheel: number;
  /** Từ giữa xe tới tâm hình tròn va chạm ở đầu và đuôi (m). */
  reach: number;
  /** Từ giữa xe tới trục bánh (m). */
  axle: number;
  /** Ga thường, đạp thường lên tới đây (km/h) nếu giới hạn của hệ thống không thấp hơn. */
  cruiseKmh: number;
  /** Vặn hết ga, đạp hết sức (km/h): vượt giới hạn được, như xe thật. */
  topKmh: number;
  feel?: Feel;
};

export const SPEC: Record<VehicleType, Spec> = {
  // Bẻ hết lái ở tốc độ được phép vẫn vững, chạy quá tốc độ mà bẻ gắt thì đổ.
  e_scooter: {
    model: "/models/scooter-n05.glb",
    wheel: 0.1,
    reach: 0.35,
    axle: 0.42,
    cruiseKmh: 24,
    topKmh: 28,
    feel: { throttle: 2.6, boost: 5.6, grip: 3.3 },
  },
  e_bike: {
    model: "/models/ebike.glb",
    wheel: 0.19,
    reach: 0.6,
    axle: 0.57,
    cruiseKmh: 23,
    topKmh: 33,
    feel: { throttle: 2.3, boost: 5.4, grip: 2.8 },
  },
  // Sức người: lên ga chậm, đạp mạnh cũng không tới ngưỡng tăng tốc gấp.
  bike: {
    model: "/models/bike.glb",
    wheel: 0.305,
    reach: 0.63,
    axle: 0.55,
    cruiseKmh: 19,
    topKmh: 31,
    feel: { throttle: 1.7, boost: 2.8, grip: 3 },
  },
};

/** Xe chạy nhanh hơn mốc này thì khung lái bị máy chủ coi là nhảy vị trí. */
const TOP_CAP = 38;
/** Còn cách giới hạn chừng này (km/h): ga thường không làm người lái bị ghi quá tốc độ. */
const UNDER = 0.5;

/** Tốc độ ga thường và tốc độ hết ga của loại xe, theo giới hạn đang cấu hình. */
export function speeds(type: VehicleType, limitKmh: number) {
  const { cruiseKmh, topKmh } = SPEC[type];
  return {
    cruiseKmh: Math.min(cruiseKmh, limitKmh - UNDER),
    maxKmh: Math.min(TOP_CAP, Math.max(topKmh, limitKmh + 6)),
  };
}

export type Machine = {
  root: Group;
  /** Xe đi thêm `m` mét: quay bánh. */
  roll: (m: number) => void;
  /** Đặt góc đùi đĩa (rad); hai bàn đạp luôn nằm ngang. */
  crank: (angle: number) => void;
};

export async function loadMachine(type: VehicleType): Promise<Machine> {
  const spec = SPEC[type];
  const root = (await loadModel(spec.model)).scene.clone(true);
  root.traverse((o) => {
    // Nhãn in sẵn mang mã của xe mẫu.
    if (type !== "e_scooter" && /^(qr_label|code_decal)/.test(o.name)) o.visible = false;
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
  });
  const get = (names: string[]) =>
    names.map((n) => root.getObjectByName(n)).filter((o): o is Object3D => !!o);
  const wheels = get(["wheel_front", "wheel_rear"]);
  const arms = get(["crank"]);
  const pedals = get(["pedal_r", "pedal_l"]);
  return {
    root,
    roll: (m) => {
      for (const w of wheels) w.rotation.z -= m / spec.wheel;
    },
    crank: (angle) => {
      for (const a of arms) a.rotation.z = angle;
      for (const p of pedals) p.rotation.z = -angle;
    },
  };
}
