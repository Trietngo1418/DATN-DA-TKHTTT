// Cảnh quét mã (23/12): các xe đang có trong bãi đỗ đúng ô, mỗi xe treo thẻ mã QR thật. Người thuê đứng đầu bãi,
// đi tới xe, đưa mã vào khung; khung hình vừa vẽ được giải mã như ảnh từ máy ảnh. Dùng chung cảnh Cơ sở N,
// lớp va chạm và người đi bộ với màn lái.
import { useFrame, useThree } from "@react-three/fiber";
import QrScanner from "qr-scanner";
import { memo, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  type Mesh,
  type PerspectiveCamera,
  type Sprite,
  Vector3,
} from "three";
import type { VehicleType } from "@/lib/vehicleDot";
import { loadModel } from "@/three/models";
import { CampusScene, type CampusView } from "@/three/scene/CampusScene";
import type { Controls } from "../drive/controls";
import { type IdleCar, parkCars } from "../drive/layout";
import { cornersOf, mouthOf, type Slot } from "../drive/slot";
import { codeTag, dropTag, sizeTag } from "../drive/tag";
import { turnTo } from "../drive/target";
import { Walker } from "../drive/walker";
import { World } from "../drive/world";
import { aimedAt, type Target, zoomFor } from "./aim";
import { dropPlate, makePlate, PLATE } from "./plate";

export type ParkedCar = IdleCar;
/** Cảnh ghi mỗi khung cho HUD: xe cần tới ở hướng nào (rad, dương là bên trái), cách bao xa (m). */
export type ScanLive = { turn: number; far: number; aimed: string | null };

const MODEL: Record<VehicleType, string> = {
  e_scooter: "/models/scooter-n05.glb",
  e_bike: "/models/ebike.glb",
  bike: "/models/bike.glb",
};
const VIEW: CampusView = { position: [0, 3, 8], target: [0, 1, 0], fov: 55 };
/** Lúc vào cảnh đứng cách xe đã chọn chừng này (m). */
const START_OFF = 4.4;
/** Đọc mã mỗi bấy nhiêu giây, và chỉ khi có thẻ trong khung. */
const READ_S = 0.22;
/** Vùng đọc: ô vuông giữa màn, theo cạnh ngắn của màn. */
const READ_PART = 0.86;
const READ_PX = 480;
const LEAN = (4 * Math.PI) / 180;

type Put = ParkedCar & { slot: Slot; y: number };

function outline(slot: Slot, y: number): BufferGeometry {
  const c = cornersOf(slot);
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i];
    const b = c[(i + 1) % 4];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = (-(b.z - a.z) / l) * 0.05;
    const nz = ((b.x - a.x) / l) * 0.05;
    const k = pos.length / 3;
    for (const [p, s] of [
      [a, 1],
      [a, -1],
      [b, 1],
      [b, -1],
    ] as const)
      pos.push(p.x + nx * s, y, p.z + nz * s);
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

function Rig({
  ready,
  lot,
  cars,
  chosen,
  controls,
  live,
  reading,
  effects,
  onRead,
  onPlaced,
  onFailed,
}: {
  ready: boolean;
  lot: { id: string; x: number; z: number };
  cars: readonly ParkedCar[];
  chosen: string | null;
  controls: RefObject<Controls>;
  live: RefObject<ScanLive>;
  reading: boolean;
  effects: boolean;
  onRead: (text: string) => void;
  onPlaced: () => void;
  onFailed: (e: unknown) => void;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const walker = useMemo(() => new Walker(gl, camera, controls.current), [gl, camera, controls]);
  const [put, setPut] = useState<readonly Put[]>([]);
  const targets = useRef<Target[]>([]);
  const anchor = useRef({ x: lot.x, z: lot.z });
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  const done = useRef({ onPlaced, onFailed });
  done.current = { onPlaced, onFailed };
  const placed = useRef(0);

  // Cảnh nền nạp xong: đặt xe vào ô theo sơ đồ chung với màn lái.
  useEffect(() => {
    if (!ready) return;
    const world = new World(scene, null);
    walker.world = world;
    const list = parkCars([lot], cars).map((c) => ({
      ...c,
      y: world.heightAt(c.slot.x, c.slot.z) ?? 0,
    }));
    walker.solid = list.map((c) => c.slot);
    walker.leash = 16;
    const first = list.find((c) => c.code === chosen) ?? list[0];
    if (first) {
      const from = mouthOf(first.slot, 0);
      const y = world.heightAt(from.x, from.z) ?? first.y;
      anchor.current = { x: first.slot.x, z: first.slot.z };
      world.around(from.x, from.z);
      walker.approach(
        { x: first.slot.x, z: first.slot.z, yaw: first.slot.yaw },
        y,
        START_OFF,
        0.75,
        [180, 165, -165, 150, -150, 130, -130, 0],
      );
    }
    placed.current = 0;
    setPut(list);
    if (!list.length) done.current.onPlaced();
  }, [ready, scene, walker, lot, cars, chosen]);

  const add = useCallback(
    (code: string, faces: Target[]) => {
      targets.current = [...targets.current.filter((x) => x.code !== code), ...faces];
      placed.current += 1;
      if (placed.current >= put.length) done.current.onPlaced();
    },
    [put.length],
  );

  const goal = put.find((c) => c.code === chosen) ?? null;
  const ring = useMemo(() => (goal ? outline(goal.slot, goal.y + 0.05) : null), [goal]);
  useEffect(() => () => ring?.dispose(), [ring]);

  const zoom = useRef(1);
  const eye = useRef(new Vector3());
  const look = useRef(new Vector3());
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!walker.foot.on) return;
    const base = camera.aspect < 0.8 ? 68 : 55;
    // Ống kính đang thu thì kéo tay cũng nhẹ lại theo, không trượt khỏi mã.
    const c = controls.current;
    c.drag.yaw *= zoom.current;
    c.drag.pitch *= zoom.current;
    walker.frame(anchor.current, dt);
    camera.getWorldPosition(eye.current);
    camera.getWorldDirection(look.current);
    const e = eye.current;
    const d = look.current;
    const hit = aimedAt({ x: e.x, y: e.y, z: e.z, dx: d.x, dy: d.y, dz: d.z }, targets.current);
    live.current.aimed = hit?.target.code ?? null;
    const want = hit ? zoomFor(hit.far, PLATE.h, base) : base;
    const fov = camera.fov + (want - camera.fov) * (1 - Math.exp(-dt * 5));
    if (Math.abs(fov - camera.fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    zoom.current = camera.fov / base;
    const to = goal ? goal.slot : anchor.current;
    live.current.far = Math.hypot(to.x - e.x, to.z - e.z);
    live.current.turn = turnTo(walker.where(), to);
  });

  // Đọc mã ngay sau khi khung được vẽ: canvas WebGL xóa sau mỗi khung.
  const busy = useRef(false);
  const due = useRef(0);
  const shot = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = READ_PX;
    c.height = READ_PX;
    return c;
  }, []);
  useFrame(
    (_, delta) => {
      if (!effects) gl.render(scene, camera);
      due.current -= delta;
      if (!reading || busy.current || due.current > 0 || !live.current.aimed) return;
      due.current = READ_S;
      const src = gl.domElement;
      const side = Math.min(src.width, src.height) * READ_PART;
      const g = shot.getContext("2d", { willReadFrequently: true });
      if (!g || !side) return;
      g.drawImage(
        src,
        (src.width - side) / 2,
        (src.height - side) / 2,
        side,
        side,
        0,
        0,
        READ_PX,
        READ_PX,
      );
      busy.current = true;
      QrScanner.scanImage(shot, { returnDetailedScanResult: true })
        .then((r) => onReadRef.current(r.data))
        .catch(() => {})
        .finally(() => {
          busy.current = false;
        });
    },
    effects ? 2 : 1,
  );

  return (
    <>
      {put.map((c) => (
        <Parked
          key={c.code}
          car={c}
          chosen={c.code === chosen}
          live={live}
          onPut={add}
          onFailed={done.current.onFailed}
        />
      ))}
      {ring ? (
        <mesh geometry={ring} renderOrder={2}>
          <meshBasicMaterial color="#2fd07f" side={DoubleSide} />
        </mesh>
      ) : null}
    </>
  );
}

function Parked({
  car,
  chosen,
  live,
  onPut,
  onFailed,
}: {
  car: Put;
  chosen: boolean;
  live: RefObject<ScanLive>;
  onPut: (code: string, faces: Target[]) => void;
  onFailed: (e: unknown) => void;
}) {
  const [model, setModel] = useState<Group | null>(null);
  const [tag, setTag] = useState<Sprite | null>(null);
  const { code, type, slot, y } = car;
  useEffect(() => {
    let alive = true;
    let plate: Group | null = null;
    const label = codeTag(code, chosen);
    label.position.set(slot.x, y + (type === "e_scooter" ? 1.42 : 1.5), slot.z);
    setTag(label);
    loadModel(MODEL[type])
      .then((g) => {
        if (!alive) return;
        const root = g.scene.clone(true);
        root.traverse((o) => {
          const m = o as Mesh;
          if (!m.isMesh) return;
          m.castShadow = true;
          m.receiveShadow = true;
          // Nhãn in sẵn trong mô hình mang mã của xe mẫu: ẩn, thay bằng thẻ đúng mã xe.
          if (/^qr_label/.test(m.name)) m.visible = false;
        });
        plate = makePlate(code, type);
        root.add(plate);
        root.position.set(slot.x, y, slot.z);
        root.rotation.set(LEAN, slot.yaw, 0, "YXZ");
        root.updateMatrixWorld(true);
        setModel(root);
        const at = new Vector3();
        onPut(
          code,
          plate.children.map((f) => {
            f.getWorldPosition(at);
            return { code, x: at.x, y: at.y, z: at.z };
          }),
        );
      })
      .catch((e: unknown) => {
        console.error("Không tải được mô hình xe", e);
        if (alive) onFailed(e);
      });
    return () => {
      alive = false;
      dropTag(label);
      if (plate) dropPlate(plate);
    };
  }, [code, type, slot, y, chosen, onPut, onFailed]);
  useFrame(({ camera }, dt) => {
    if (!tag) return;
    const far = camera.position.distanceTo(tag.position);
    sizeTag(tag, far);
    // Đang ngắm mã thì nhãn nổi nhường chỗ.
    const want = live.current.aimed ? 0 : 1;
    tag.material.opacity += (want - tag.material.opacity) * (1 - Math.exp(-dt * 12));
  });
  return (
    <>
      {model ? <primitive object={model} /> : null}
      {tag ? <primitive object={tag} /> : null}
    </>
  );
}

export default memo(function ScanScene({
  lot,
  cars,
  chosen,
  controls,
  live,
  reading,
  effects,
  onRead,
  onReady,
  onError,
}: {
  lot: { id: string; x: number; z: number };
  cars: readonly ParkedCar[];
  chosen: string | null;
  controls: RefObject<Controls>;
  live: RefObject<ScanLive>;
  /** Đang đi quét: đọc mã trong khung. */
  reading: boolean;
  /** Hậu kỳ; điện thoại tắt cho mượt. */
  effects: boolean;
  onRead: (text: string) => void;
  onReady: () => void;
  onError: (e: unknown) => void;
}) {
  const [ready, setReady] = useState(false);
  const sun = useRef({ x: lot.x, y: 0, z: lot.z, half: 16 });
  return (
    <CampusScene
      view={VIEW}
      dof={false}
      effects={effects}
      shadowFocus={sun}
      onReady={useCallback(() => setReady(true), [])}
      onError={onError}
      camera={
        <Rig
          ready={ready}
          lot={lot}
          cars={cars}
          chosen={chosen}
          controls={controls}
          live={live}
          reading={reading}
          effects={effects}
          onRead={onRead}
          onPlaced={onReady}
          onFailed={onError}
        />
      }
    />
  );
});
