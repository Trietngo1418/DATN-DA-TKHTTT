// Máy quay của giám sát 3D (story 13.5, UX-DR35): góc dựng sẵn, xoay, phóng to, thu nhỏ và bay tới
// một Xe. Máy bay mượt 0,9 giây giữa hai chỗ; bật giảm chuyển động thì chuyển tức thì. Người dùng vẫn
// kéo xoay, cuộn phóng bằng OrbitControls như mọi cảnh.
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Vector3 } from "three";
import type { CampusView } from "./CampusScene";

export type CameraCommand =
  | { kind: "view"; view: CampusView; seq: number }
  | { kind: "rotate"; deg: number; seq: number }
  | { kind: "zoom"; factor: number; seq: number }
  | {
      kind: "fly";
      to: [number, number, number];
      /** Phương vị đặt máy (độ, từ bắc theo chiều kim đồng hồ); bỏ trống thì giữ hướng đang nhìn. */
      azimuthDeg?: number;
      seq: number;
    };

/** Lệnh chưa đánh số (phân phối trên từng loại lệnh). */
export type CameraIntent = CameraCommand extends infer C
  ? C extends CameraCommand
    ? Omit<C, "seq">
    : never
  : never;

/** Phần của OrbitControls mà máy quay dùng (điểm nhìn, cập nhật). */
type Controls = { target: Vector3; update: () => void };

const FLIGHT_S = 0.9;
const MIN_DIST = 8;
const MAX_DIST = 700;
/** Bay tới một Xe thì đứng cách Xe tối đa chừng này (m), giữ hướng nhìn đang có. */
// Bay tới Xe: nhìn gần như từ trên xuống và lùi đủ xa để khối nhà bên cạnh không che Xe.
const FLY_DIST = 90;
const FLY_ELEVATION = (68 * Math.PI) / 180;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Đặt máy theo góc nhìn từ điểm nhìn: phương vị tính từ bắc (−z) theo chiều kim đồng hồ. */
export function orbitView(
  target: [number, number, number],
  azimuthDeg: number,
  elevationDeg: number,
  distance: number,
  fov = 35,
): CampusView {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  return {
    target,
    position: [
      target[0] + Math.sin(az) * Math.cos(el) * distance,
      target[1] + Math.sin(el) * distance,
      target[2] - Math.cos(az) * Math.cos(el) * distance,
    ],
    fov,
  };
}

export function MonitorCamera({
  initial,
  command,
  reduced,
}: {
  initial: CampusView;
  command: CameraCommand | null;
  reduced: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const flight = useRef<{
    p0: Vector3;
    p1: Vector3;
    t0: Vector3;
    t1: Vector3;
    start: number;
  } | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy khi có lệnh mới (seq)
  useEffect(() => {
    if (!command || !controls) return;
    const target = controls.target.clone();
    const offset = camera.position.clone().sub(target);
    let p1: Vector3;
    let t1: Vector3;
    if (command.kind === "view") {
      p1 = new Vector3(...command.view.position);
      t1 = new Vector3(...command.view.target);
    } else if (command.kind === "rotate") {
      t1 = target;
      p1 = target
        .clone()
        .add(offset.applyAxisAngle(new Vector3(0, 1, 0), (command.deg * Math.PI) / 180));
    } else if (command.kind === "zoom") {
      t1 = target;
      const d = Math.min(MAX_DIST, Math.max(MIN_DIST, offset.length() * command.factor));
      p1 = target.clone().add(offset.setLength(d));
    } else {
      t1 = new Vector3(...command.to);
      const az =
        command.azimuthDeg === undefined
          ? Math.atan2(offset.x, -offset.z)
          : (command.azimuthDeg * Math.PI) / 180;
      const flat = Math.cos(FLY_ELEVATION) * FLY_DIST;
      p1 = t1
        .clone()
        .add(
          new Vector3(
            Math.sin(az) * flat,
            Math.sin(FLY_ELEVATION) * FLY_DIST,
            -Math.cos(az) * flat,
          ),
        );
    }
    if (reduced) {
      flight.current = null;
      camera.position.copy(p1);
      controls.target.copy(t1);
      controls.update();
      return;
    }
    flight.current = {
      p0: camera.position.clone(),
      p1,
      t0: target,
      t1,
      start: performance.now(),
    };
  }, [command?.seq, controls]);

  useFrame(() => {
    const f = flight.current;
    if (!f || !controls) return;
    const k = Math.min(1, (performance.now() - f.start) / (FLIGHT_S * 1000));
    const e = ease(k);
    camera.position.lerpVectors(f.p0, f.p1, e);
    controls.target.lerpVectors(f.t0, f.t1, e);
    controls.update();
    if (k >= 1) flight.current = null;
  });

  return (
    <OrbitControls
      makeDefault
      target={initial.target}
      enableDamping
      maxPolarAngle={Math.PI / 2 - 0.08}
      minDistance={MIN_DIST}
      maxDistance={MAX_DIST}
      onStart={() => {
        flight.current = null;
      }}
    />
  );
}
