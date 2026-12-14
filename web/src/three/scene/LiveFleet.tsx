// Xe thời gian thực trong cảnh giám sát 3D (story 13.5, 13.6; AD-28): mô hình theo Loại xe vẽ bằng
// InstancedMesh (mỗi lưới của một Loại xe là một lần vẽ cho cả đàn), dấu trạng thái là ảnh chấm của bản
// đồ 2D (cùng hình học `dotSvg`) nổi trên đầu Xe, giữ cỡ trên màn hình. Vị trí nội suy giữa hai bản tin;
// cao độ lấy theo mặt đường, mặt cầu, mặt bãi bên dưới. Xe có Cảnh báo đang mở: cột sáng đỏ, vòng quầng
// và nhãn khối mực mã xe kèm việc. Bấm Xe (mô hình hay dấu) thì `onSelect`.
import { Html } from "@react-three/drei";
import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  type BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  type Group,
  InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  MeshBasicMaterial,
  type Object3D,
  type PerspectiveCamera,
  Quaternion,
  Raycaster,
  RingGeometry,
  type Sprite,
  SRGBColorSpace,
  Texture,
  Vector3,
} from "three";
import { dotSvg, VEHICLE_TYPES, type VehicleStatus, type VehicleType } from "@/lib/vehicleDot";
import { cssTokenColor } from "@/map/style";
import { loadModel } from "@/three/models";
import { bays } from "./Fleet";
import { type LiveVehicle, lerpPose, type Pose, parkedPoses, targetPose } from "./livePose";

/** Scooter bản rút gọn; xe đạp điện, xe đạp bản vừa (như đàn xe của trang mở đầu). */
const MODELS: Record<VehicleType, string> = {
  e_scooter: "scooter-lod",
  e_bike: "ebike-mid",
  bike: "bike-mid",
};
/** Mặt có thể đỗ, chạy: đất, đường, mặt cầu, mặt lát, mặt bãi. */
const GROUND =
  /^(ground_|campus_ground|link_ground|link_l-asphalt|link_k-concrete|ktx_ground|ktx_k-(paver|lane|granite|stone)|bai_.*_pad)/;
const DOT_PX = 22;
const DOT_LIFT = 2.1;
/** Cột sáng ngắn trên Xe có Cảnh báo; nhãn nằm theo điểm ảnh, không theo mét. */
const COLUMN_H = 6;
/** Nhãn Cảnh báo cách dấu Xe chừng này điểm ảnh, cao hơn ghim bãi (cuống 36 px cộng viên thuốc). */
const LABEL_LIFT_PX = 76;
const LABEL_GAP_PX = 4;

type Batch = { geometry: BufferGeometry; material: Material | Material[]; local: Matrix4 };
type Anim = { from: Pose; to: Pose; y0: number; y1: number; t0: number };

/** Con trỏ bàn tay khi rê lên Xe. */
function hover(on: boolean) {
  document.body.style.cursor = on ? "pointer" : "";
}

const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (7 * Math.PI) / 180);
const up = new Vector3(0, 1, 0);

function svgTexture(svg: string): Promise<Texture> {
  const img = new Image(64, 64);
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return img.decode().then(() => {
    const t = new Texture(img);
    t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  });
}

/** 18 ảnh chấm (3 Loại xe × 6 Trạng thái) vẽ từ cùng hình học với bản đồ 2D. */
function useDotTextures() {
  const [tex, setTex] = useState<Map<string, Texture> | null>(null);
  useEffect(() => {
    let alive = true;
    const statuses: VehicleStatus[] = [
      "available",
      "reserved",
      "in_trip",
      "low_battery",
      "maintenance",
      "offline",
    ];
    const jobs = VEHICLE_TYPES.flatMap((vehicleType) =>
      statuses.map((status) =>
        svgTexture(
          dotSvg(
            { vehicleType, status, onCard: status === "low_battery" || status === "maintenance" },
            cssTokenColor,
            64,
          ),
        ).then((t) => [`${vehicleType}:${status}`, t] as const),
      ),
    );
    Promise.all(jobs).then((list) => {
      if (alive) setTex(new Map(list));
    });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(
    () => () => {
      for (const t of tex?.values() ?? []) t.dispose();
    },
    [tex],
  );
  return tex;
}

/** Cao độ mặt đất tại (x, z): tia dò từ trên xuống các lưới mặt đường đang hiện. */
function useGroundHeight(ready: boolean) {
  const scene = useThree((s) => s.scene);
  return useMemo(() => {
    const meshes: Object3D[] = [];
    if (ready) {
      scene.updateMatrixWorld(true);
      scene.traverseVisible((o) => {
        if ((o as Mesh).isMesh && GROUND.test(o.name)) meshes.push(o);
      });
    }
    const ray = new Raycaster();
    ray.far = 80;
    const cache = new Map<string, number>();
    return (x: number, z: number): number => {
      if (!meshes.length) return 0.05;
      const key = `${Math.round(x * 2)},${Math.round(z * 2)}`;
      const hit = cache.get(key);
      if (hit !== undefined) return hit;
      ray.set(new Vector3(x, 40, z), new Vector3(0, -1, 0));
      const y = ray.intersectObjects(meshes, false)[0]?.point.y ?? 0.05;
      cache.set(key, y + 0.02);
      return y + 0.02;
    };
  }, [scene, ready]);
}

function useBatches() {
  const [batches, setBatches] = useState<Record<VehicleType, Batch[]> | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all(VEHICLE_TYPES.map((t) => loadModel(`/models/${MODELS[t]}.glb`)))
      .then((gltfs) => {
        if (!alive) return;
        const out = {} as Record<VehicleType, Batch[]>;
        VEHICLE_TYPES.forEach((t, k) => {
          const list: Batch[] = [];
          gltfs[k].scene.updateMatrixWorld(true);
          gltfs[k].scene.traverse((o) => {
            const m = o as Mesh;
            if (m.isMesh)
              list.push({
                geometry: m.geometry,
                material: m.material,
                local: m.matrixWorld.clone(),
              });
          });
          out[t] = list;
        });
        setBatches(out);
      })
      .catch((e: unknown) => console.error("Không tải được mô hình xe", e));
    return () => {
      alive = false;
    };
  }, []);
  return batches;
}

export function LiveFleet({
  vehicles,
  selectedId,
  onSelect,
  alerts,
  reduced,
  ready,
  glideMs = 5000,
  onFps,
}: {
  vehicles: readonly LiveVehicle[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Nhãn Cảnh báo đang mở theo id Xe ("N-08 · chạy khi không có chuyến"). */
  alerts: ReadonlyMap<string, string>;
  /** Giảm chuyển động: Xe nhảy thẳng tới vị trí mới, quầng không nhấp nháy. */
  reduced: boolean;
  /** Mô hình nền đã tải (để dò cao độ mặt đường). */
  ready: boolean;
  /** Thời gian trượt giữa hai bản tin (ms), bằng nhịp làm mới dữ liệu. */
  glideMs?: number;
  onFps?: (fps: number) => void;
}) {
  const batches = useBatches();
  const dots = useDotTextures();
  const heightAt = useGroundHeight(ready);
  const bayList = useMemo(() => bays(), []);
  const anim = useRef(new Map<string, Anim>());

  // Mỗi Loại xe: danh sách id theo thứ tự instance; đổi khi tập Xe đổi.
  const byType = useMemo(() => {
    const out: Record<VehicleType, LiveVehicle[]> = { e_scooter: [], e_bike: [], bike: [] };
    for (const v of vehicles) if (v.lon != null || v.station) out[v.type].push(v);
    return out;
  }, [vehicles]);
  const typeKey = VEHICLE_TYPES.map((t) => byType[t].map((v) => v.id).join(",")).join("|");

  // Bản tin mới: tư thế đích mới, xuất phát từ chỗ Xe đang đứng trên màn.
  useEffect(() => {
    const now = performance.now();
    const parked = parkedPoses(vehicles, bayList);
    const seen = new Set<string>();
    for (const v of vehicles) {
      const a = anim.current.get(v.id);
      const to = targetPose(v, parked, a?.to);
      if (!to) continue;
      seen.add(v.id);
      const y1 = heightAt(to.x, to.z);
      if (!a || reduced) {
        anim.current.set(v.id, { from: to, to, y0: y1, y1, t0: now });
        continue;
      }
      const k = Math.min(1, (now - a.t0) / glideMs);
      const from = lerpPose(a.from, a.to, k);
      anim.current.set(v.id, { from, to, y0: a.y0 + (a.y1 - a.y0) * k, y1, t0: now });
    }
    for (const id of anim.current.keys()) if (!seen.has(id)) anim.current.delete(id);
  }, [vehicles, bayList, heightAt, reduced, glideMs]);

  // typeKey thay cho byType: chỉ dựng lại khi tập Xe đổi, không phải mỗi bản tin.
  // biome-ignore lint/correctness/useExhaustiveDependencies: typeKey mã hóa byType
  const meshes = useMemo(() => {
    if (!batches) return [];
    const out: { mesh: InstancedMesh; type: VehicleType; local: Matrix4 }[] = [];
    for (const t of VEHICLE_TYPES) {
      const n = byType[t].length;
      if (!n) continue;
      for (const b of batches[t]) {
        const im = new InstancedMesh(b.geometry, b.material, n);
        im.castShadow = true;
        im.receiveShadow = true;
        im.frustumCulled = false;
        out.push({ mesh: im, type: t, local: b.local });
      }
    }
    return out;
  }, [batches, typeKey]);
  useEffect(
    () => () => {
      for (const m of meshes) m.mesh.dispose();
    },
    [meshes],
  );

  const sprites = useRef(new Map<string, Sprite>());
  const labels = useRef(new Map<string, Group>());
  const tags = useRef(new Map<string, HTMLElement>());
  const stems = useRef(new Map<string, HTMLElement>());
  const size = useThree((s) => s.size);
  const ndc = useMemo(() => new Vector3(), []);
  const ring = useRef<Mesh>(null);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const height = useThree((s) => s.size.height);

  const pose = (id: string, now: number) => {
    const a = anim.current.get(id);
    if (!a) return null;
    const k = reduced ? 1 : Math.min(1, (now - a.t0) / glideMs);
    const p = lerpPose(a.from, a.to, k);
    return { ...p, y: a.y0 + (a.y1 - a.y0) * k };
  };

  const m4 = useMemo(() => new Matrix4(), []);
  const q = useMemo(() => new Quaternion(), []);
  const pos = useMemo(() => new Vector3(), []);
  const one = useMemo(() => new Vector3(1, 1, 1), []);
  const fps = useRef({ start: -1, frames: 0, done: false });

  useFrame(({ clock }) => {
    const now = performance.now();
    const at = new Map<string, ReturnType<typeof pose>>();
    for (const v of vehicles) at.set(v.id, pose(v.id, now));
    for (const { mesh, type, local } of meshes) {
      byType[type].forEach((v, i) => {
        const p = at.get(v.id);
        if (!p) {
          m4.makeScale(0, 0, 0);
        } else {
          q.setFromAxisAngle(up, p.yaw);
          if (p.parked) q.multiply(lean);
          m4.compose(pos.set(p.x, p.y, p.z), q, one);
        }
        mesh.setMatrixAt(i, m4.multiply(local));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    // Dấu trạng thái giữ khoảng DOT_PX điểm ảnh trên màn dù gần hay xa.
    const s = (DOT_PX * 2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, height);
    for (const [id, sp] of sprites.current) {
      const p = at.get(id);
      sp.visible = !!p;
      if (p) sp.position.set(p.x, p.y + DOT_LIFT, p.z);
      sp.scale.setScalar(id === selectedId ? s * 1.35 : s);
    }
    for (const [id, g] of labels.current) {
      const p = at.get(id);
      g.visible = !!p;
      if (p) g.position.set(p.x, p.y, p.z);
      const halo = g.children[1];
      if (halo && !reduced) halo.scale.setScalar(1 + 0.25 * Math.sin(clock.elapsedTime * 3));
    }
    // Nhãn Cảnh báo không chồng nhau: xếp từ nhãn thấp nhất trên màn lên, nhãn trùng chỗ thì đẩy lên.
    const placed: { l: number; r: number; t: number; b: number }[] = [];
    const items = [...tags.current.entries()]
      .map(([id, el]) => {
        const p = at.get(id);
        if (!p) return null;
        ndc.set(p.x, p.y + DOT_LIFT, p.z).project(camera);
        return { id, el, x: ((ndc.x + 1) / 2) * size.width, y: ((1 - ndc.y) / 2) * size.height };
      })
      .filter((i) => i !== null)
      .sort((a, b) => b.y - a.y);
    for (const it of items) {
      const w = it.el.offsetWidth;
      const h = it.el.offsetHeight;
      let bottom = it.y - LABEL_LIFT_PX;
      for (let moved = true, guard = 0; moved && guard < 20; guard++) {
        moved = false;
        for (const r of placed) {
          if (it.x + w / 2 > r.l && it.x - w / 2 < r.r && bottom > r.t && bottom - h < r.b) {
            bottom = r.t - LABEL_GAP_PX;
            moved = true;
          }
        }
      }
      placed.push({ l: it.x - w / 2, r: it.x + w / 2, t: bottom - h, b: bottom });
      const lift = it.y - bottom;
      it.el.style.transform = `translate(-50%, ${-h - lift}px)`;
      const stem = stems.current.get(it.id);
      if (stem) stem.style.height = `${lift}px`;
    }
    if (ring.current) {
      const p = selectedId ? at.get(selectedId) : null;
      ring.current.visible = !!p;
      if (p) ring.current.position.set(p.x, p.y + 0.04, p.z);
    }
    // FPS trung bình 3 giây sau khi có Xe (bỏ 1 giây đầu biên dịch shader).
    const f = fps.current;
    if (onFps && meshes.length && !f.done) {
      const t = clock.getElapsedTime();
      if (f.start < 0) f.start = t + 1;
      else if (t >= f.start) {
        f.frames++;
        if (t - f.start >= 3) {
          f.done = true;
          onFps(Math.round(f.frames / (t - f.start)));
        }
      }
    }
  });

  const pick = (e: ThreeEvent<MouseEvent>, id: string | undefined) => {
    if (!id) return;
    e.stopPropagation();
    onSelect(id);
  };
  useEffect(() => () => hover(false), []);

  const ringGeo = useMemo(() => new RingGeometry(1.15, 1.45, 40).rotateX(-Math.PI / 2), []);
  const ringMat = useMemo(
    () => new MeshBasicMaterial({ color: "#0d0d0c", side: DoubleSide, depthTest: false }),
    [],
  );
  const columnGeo = useMemo(
    () => new CylinderGeometry(0.22, 0.22, COLUMN_H, 12, 1, true).translate(0, COLUMN_H / 2, 0),
    [],
  );
  const columnMat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#e5484d",
        transparent: true,
        opacity: 0.55,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  const haloGeo = useMemo(() => new RingGeometry(1.5, 2.1, 48).rotateX(-Math.PI / 2), []);
  const haloMat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#e5484d",
        transparent: true,
        opacity: 0.7,
        side: DoubleSide,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const d of [ringGeo, ringMat, columnGeo, columnMat, haloGeo, haloMat]) d.dispose();
    },
    [ringGeo, ringMat, columnGeo, columnMat, haloGeo, haloMat],
  );

  return (
    <>
      {meshes.map(({ mesh, type }) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: vật thể three.js, lối bàn phím là danh sách Xe và bảng nổi
        <primitive
          key={mesh.uuid}
          object={mesh}
          onClick={(e: ThreeEvent<MouseEvent>) =>
            pick(e, e.instanceId === undefined ? undefined : byType[type][e.instanceId]?.id)
          }
          onPointerOver={() => hover(true)}
          onPointerOut={() => hover(false)}
        />
      ))}
      {dots
        ? vehicles.map((v) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: vật thể three.js, lối bàn phím là danh sách Xe và bảng nổi
            <sprite
              key={v.id}
              ref={(s) => {
                if (s) sprites.current.set(v.id, s);
                else sprites.current.delete(v.id);
              }}
              renderOrder={10}
              onClick={(e) => pick(e, v.id)}
              onPointerOver={() => hover(true)}
              onPointerOut={() => hover(false)}
            >
              <spriteMaterial
                map={dots.get(`${v.type}:${v.status}`)}
                sizeAttenuation={false}
                depthTest={false}
                transparent
              />
            </sprite>
          ))
        : null}
      <mesh ref={ring} geometry={ringGeo} material={ringMat} renderOrder={9} visible={false} />
      {vehicles
        .filter((v) => alerts.has(v.id))
        .map((v) => (
          <group
            key={v.id}
            ref={(g) => {
              if (g) labels.current.set(v.id, g);
              else labels.current.delete(v.id);
            }}
          >
            <mesh geometry={columnGeo} material={columnMat} renderOrder={8} />
            <mesh geometry={haloGeo} material={haloMat} position={[0, 0.06, 0]} renderOrder={8} />
            {/* Nhãn HTML chỉ dựng khi cảnh sẵn sàng: dựng ở lượt render đầu (trước khi sự kiện R3F nối)
                thì drei tạo lại root trên cùng phần tử và lượt gỡ trễ xóa trắng nhãn. */}
            {ready ? (
              <Html position={[0, DOT_LIFT, 0]} zIndexRange={[20, 10]}>
                <span
                  aria-hidden
                  ref={(el) => {
                    if (el) stems.current.set(v.id, el);
                    else stems.current.delete(v.id);
                  }}
                  className="absolute bottom-0 left-0 w-0.5 -translate-x-1/2 bg-danger"
                  style={{ height: LABEL_LIFT_PX }}
                />
                <button
                  type="button"
                  ref={(el) => {
                    if (el) tags.current.set(v.id, el);
                    else tags.current.delete(v.id);
                  }}
                  onClick={(e) => {
                    // Không để cú bấm nổi bọt tới canvas: R3F coi là bấm hụt và bỏ chọn ngay.
                    e.stopPropagation();
                    onSelect(v.id);
                  }}
                  style={{ transform: `translate(-50%, calc(-100% - ${LABEL_LIFT_PX}px))` }}
                  className="absolute top-0 left-0 flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-tag bg-ink px-3 py-1.5 font-mono text-[13px] leading-none text-card uppercase"
                >
                  <span aria-hidden className="size-2 rounded-full bg-danger" />
                  {alerts.get(v.id)}
                </button>
              </Html>
            ) : null}
          </group>
        ))}
    </>
  );
}
