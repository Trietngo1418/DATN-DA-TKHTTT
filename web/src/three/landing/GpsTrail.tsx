// Vệt GPS lệch ở nhịp 3 (audit 30/11, người làm đồ án duyệt): ở quãng giữa chuyến, các điểm GPS đỏ nhảy lệch khỏi
// dải tuyến 1,5–5 m, hiện dần khi xe đi qua, trong lúc màn chuyến vẫn ghi "Đúng tuyến" và số km tăng đều. Đây là
// hình của câu "GPS có nhảy cũng không cộng thêm km nào". Màu `danger` (DESIGN dành cho vệt GPS lệch).
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CircleGeometry, type InstancedMesh, MeshBasicMaterial, Object3D } from "three";
import { ramp, smooth } from "./beats";
import { N05_ROUTE } from "./path";
import { TRIP_LEN, tripS } from "./rig";
import { live } from "./store";

/** Quãng có GPS nhảy (phần chuyến) và khoảng cách giữa hai điểm (m). */
const SPAN: [number, number] = [0.3, 0.62];
const STEP = 2.6;

export function GpsTrail() {
  const mesh = useRef<InstancedMesh>(null);
  const dots = useMemo(() => {
    const out: { x: number; z: number; s: number }[] = [];
    const a = SPAN[0] * TRIP_LEN;
    const b = SPAN[1] * TRIP_LEN;
    let seed = 11;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let s = a; s <= b; s += STEP) {
      const [x, z] = N05_ROUTE.at(s);
      const [x2, z2] = N05_ROUTE.at(Math.min(TRIP_LEN, s + 1));
      const l = Math.hypot(x2 - x, z2 - z) || 1;
      // Lệch vuông góc tuyến, đổi bên ngẫu nhiên, mạnh nhất ở giữa quãng.
      const mid = Math.sin(((s - a) / (b - a)) * Math.PI);
      const off = (1.5 + 3.5 * rnd() * mid) * (rnd() > 0.45 ? 1 : -1);
      out.push({ x: x + (-(z2 - z) / l) * off, z: z + ((x2 - x) / l) * off, s });
    }
    return out;
  }, []);
  const geometry = useMemo(() => new CircleGeometry(0.6, 20).rotateX(-Math.PI / 2), []);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#e5484d",
        transparent: true,
        depthWrite: false,
        // Máy nhìn chếch từ trên: vẽ đè lên mặt sân (mặt sân và vỉa cao thấp khác nhau che mất chấm).
        depthTest: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  const dummy = useMemo(() => new Object3D(), []);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const u = live.u;
    const o = 1 - smooth(ramp(u, 0.63, 0.66));
    m.visible = u > 0.41 && o > 0.01;
    if (!m.visible) return;
    material.opacity = 0.9 * o;
    const done = tripS(u);
    dots.forEach((d, i) => {
      // Điểm hiện khi xe còn cách khoảng 10 m (GPS lệch quanh vị trí thật, cả trước lẫn sau xe), to lên trong 3 m.
      const k = smooth(ramp(done - d.s, -10, -7));
      dummy.position.set(d.x, 0.17, d.z);
      dummy.scale.setScalar(k);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, dots.length]}
      renderOrder={6}
      frustumCulled={false}
    />
  );
}
