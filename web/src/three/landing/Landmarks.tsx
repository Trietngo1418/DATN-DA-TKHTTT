// Nhịp 5 theo hướng "máy bay theo xe" (người làm đồ án chọn 29/11): thay chấm và nhãn nhỏ bằng vật 3D dễ hiểu.
//   - Hai xe 3D thật (bản chi tiết vừa) chạy trên tuyến: xe đạp điện N → B, rồi xe đạp B → A. Phóng to để thấy rõ
//     từ máy bay theo sau (vài trăm mét); dải tuyến vẽ tới đúng chỗ xe.
//   - Cột mốc: ba Cơ sở có dịch vụ là ba cột teal cao có vòng sáng ở chân (biển tên là nhãn HTML ở đỉnh cột);
//     các cơ sở UEH khác và KTX là cột xám thấp, không tên.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { type Group, MeshBasicMaterial, MeshStandardMaterial } from "three";
import { CAMPUS_CENTERS } from "@/map/campuses";
import { UEH_NETWORK } from "@/map/uehNetwork";
import { geoToScene } from "@/three/geo";
import { ramp, smooth } from "./beats";
import { BIKE_PATH, EBIKE_PATH } from "./path";
import { bikeK, ebikeK, riderPose } from "./rig";
import { live } from "./store";
import { shadows, useGlb } from "./useGlb";

/** Hệ số phóng xe trên tuyến (xe 2 m thành khoảng 90 m): đọc ra hình xe từ máy bay theo sau. */
export const RIDER_SCALE = 45;
/** Chiều cao cột mốc ba Cơ sở (m) và cột xám; nhãn tên đặt ở đỉnh cột. */
export const PILLAR_H = 130;
const MINOR_H = 70;

const landmarkOp = () => smooth(ramp(live.u, 0.8, 0.84));
/** Cột mốc Cơ sở N chỉ hiện khi xe đã rời trường (cảnh trên không 5a giữ nguyên Cơ sở N). */
const nPillarOp = () => smooth(ramp(live.u, 0.866, 0.886));

function Rider({
  url,
  pose,
  visible,
}: {
  url: string;
  pose: () => { x: number; z: number; b: number };
  visible: () => boolean;
}) {
  const root = useGlb(url, undefined, (r) => shadows(r, true, false));
  const group = useRef<Group>(null);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.visible = visible();
    if (!g.visible) return;
    const p = pose();
    g.position.set(p.x, 0.5, p.z);
    // Mô hình hướng +X (hướng 90°): quay để đầu xe theo hướng tuyến.
    g.rotation.y = ((90 - p.b) * Math.PI) / 180;
  });
  return root ? (
    <group ref={group} scale={RIDER_SCALE}>
      <primitive object={root} />
    </group>
  ) : null;
}

/** Hai xe trên tuyến giữa các Cơ sở. Vị trí xe cũng ghi vào `live` để lớp chữ đặt thẻ thời gian cạnh xe. */
export function Riders() {
  return (
    <>
      <Rider
        url="/models/ebike-mid.glb"
        pose={() => {
          const p = riderPose(EBIKE_PATH, ebikeK(live.u));
          live.riders.ebike = [p.x, p.z];
          return p;
        }}
        visible={() => live.u > 0.835 && live.u < 0.975}
      />
      <Rider
        url="/models/bike-mid.glb"
        pose={() => {
          const p = riderPose(BIKE_PATH, bikeK(live.u));
          live.riders.bike = [p.x, p.z];
          return p;
        }}
        visible={() => live.u > 0.915}
      />
    </>
  );
}

export function Landmarks() {
  const group = useRef<Group>(null);
  const mats = useMemo(
    () => ({
      mainN: new MeshStandardMaterial({
        color: "#005f69",
        roughness: 0.4,
        metalness: 0.1,
        emissive: "#005f69",
        emissiveIntensity: 0.35,
        transparent: true,
      }),
      main: new MeshStandardMaterial({
        color: "#005f69",
        roughness: 0.4,
        metalness: 0.1,
        emissive: "#005f69",
        emissiveIntensity: 0.35,
        transparent: true,
      }),
      ring: new MeshBasicMaterial({
        color: "#d1ffca",
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
      minor: new MeshStandardMaterial({ color: "#8a8a88", roughness: 0.6, transparent: true }),
    }),
    [],
  );
  const main = useMemo(
    () =>
      (["A", "B", "N"] as const).map((k) => {
        const p = geoToScene(...CAMPUS_CENTERS[k]);
        return [p.x, p.z] as [number, number];
      }),
    [],
  );
  const minor = useMemo(
    () =>
      UEH_NETWORK.map((n) => {
        const p = geoToScene(n.lon, n.lat);
        return [p.x, p.z] as [number, number];
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const m of Object.values(mats)) m.dispose();
    },
    [mats],
  );
  useFrame(() => {
    const o = landmarkOp();
    if (group.current) group.current.visible = o > 0.002;
    mats.main.opacity = o;
    mats.mainN.opacity = nPillarOp();
    mats.mainN.visible = mats.mainN.opacity > 0.002;
    mats.ring.opacity = 0.55 * Math.min(o, nPillarOp());
    mats.minor.opacity = 0.9 * o;
  });
  return (
    <group ref={group} visible={false}>
      {main.map(([x, z], i) => (
        <group key={`m${x}`} position={[x, 0, z]}>
          <mesh material={i === 2 ? mats.mainN : mats.main} position={[0, PILLAR_H / 2, 0]}>
            <cylinderGeometry args={[3.5, 5.5, PILLAR_H, 24]} />
          </mesh>
          <mesh material={i === 2 ? mats.mainN : mats.main} position={[0, PILLAR_H, 0]}>
            <sphereGeometry args={[9, 24, 12]} />
          </mesh>
          <mesh
            material={mats.ring}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.8, 0]}
            renderOrder={4}
          >
            <ringGeometry args={[60, 90, 64]} />
          </mesh>
        </group>
      ))}
      {minor.map(([x, z]) => (
        <mesh key={`n${x}`} material={mats.minor} position={[x, MINOR_H / 2, z]}>
          <cylinderGeometry args={[4, 6, MINOR_H, 16]} />
        </mesh>
      ))}
    </group>
  );
}
