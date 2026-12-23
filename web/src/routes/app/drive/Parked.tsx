// Xe đang đỗ sẵn trong các bãi, vẽ hàng loạt: bãi đang ở gần dùng scooter chi tiết, bãi xa dùng bản rút gọn.
import { useEffect, useMemo, useState } from "react";
import {
  type BufferGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  Quaternion,
  Vector3,
} from "three";
import { VEHICLE_TYPES, type VehicleType } from "@/lib/vehicleDot";
import { loadModel } from "@/three/models";
import type { Placed } from "./layout";

type Models = Record<VehicleType, string>;
const NEAR: Models = { e_scooter: "scooter-n05", e_bike: "ebike-mid", bike: "bike-mid" };
const FAR: Models = { e_scooter: "scooter-lod", e_bike: "ebike-lod", bike: "bike-lod" };
type Batch = { geometry: BufferGeometry; material: Material | Material[]; local: Matrix4 };

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
/** Xe đỗ nghiêng về phía chân chống. */
const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (5 * Math.PI) / 180);

export function Parked({
  cars,
  near,
  heightAt,
}: {
  cars: readonly Placed[];
  /** Mã bãi đang ở gần. */
  near: string | null;
  heightAt: (x: number, z: number) => number | null;
}) {
  const close = useMemo(() => cars.filter((c) => c.lot === near), [cars, near]);
  const rest = useMemo(() => cars.filter((c) => c.lot !== near), [cars, near]);
  return (
    <>
      <Herd cars={close} models={NEAR} heightAt={heightAt} />
      <Herd cars={rest} models={FAR} heightAt={heightAt} />
    </>
  );
}

function Herd({
  cars,
  models,
  heightAt,
}: {
  cars: readonly Placed[];
  models: Models;
  heightAt: (x: number, z: number) => number | null;
}) {
  const [batches, setBatches] = useState<Record<VehicleType, Batch[]> | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all(VEHICLE_TYPES.map((t) => loadModel(`/models/${models[t]}.glb`)))
      .then((all) => {
        if (!alive) return;
        const out = {} as Record<VehicleType, Batch[]>;
        VEHICLE_TYPES.forEach((t, k) => {
          out[t] = [];
          all[k].scene.updateMatrixWorld(true);
          all[k].scene.traverse((o) => {
            const m = o as Mesh;
            // Nhãn in sẵn mang mã của xe mẫu.
            if (m.isMesh && !/^qr_label/.test(m.name))
              out[t].push({
                geometry: m.geometry,
                material: m.material,
                local: m.matrixWorld.clone(),
              });
          });
        });
        setBatches(out);
      })
      .catch((e: unknown) => console.error("Không tải được xe trong bãi", e));
    return () => {
      alive = false;
    };
  }, [models]);

  const meshes = useMemo(() => {
    if (!batches) return [];
    return VEHICLE_TYPES.flatMap((t) => {
      const at = cars
        .filter((c) => c.type === t)
        .map((c) =>
          new Matrix4().compose(
            new Vector3(c.slot.x, heightAt(c.slot.x, c.slot.z) ?? 0, c.slot.z),
            new Quaternion().setFromAxisAngle(UP, c.slot.yaw).multiply(lean),
            ONE,
          ),
        );
      if (!at.length) return [];
      return batches[t].map((b) => {
        const m = new InstancedMesh(b.geometry, b.material, at.length);
        at.forEach((a, i) => {
          m.setMatrixAt(i, a.clone().multiply(b.local));
        });
        m.name = "life_parked";
        m.castShadow = true;
        m.receiveShadow = true;
        m.computeBoundingSphere();
        return m;
      });
    });
  }, [batches, cars, heightAt]);
  useEffect(
    () => () => {
      for (const m of meshes) m.dispose();
    },
    [meshes],
  );
  return (
    <>
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}
