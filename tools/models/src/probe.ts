// Mô hình mẫu chứng minh đường ống (story 13.1): trụ chắn ở Bãi tòa N1, dùng đủ bốn kỹ thuật
// của AD-28: LatheGeometry (thân tiện tròn), ExtrudeGeometry có vát (đế), TubeGeometry (tay
// vịn cong), manifold-3d (khoét rãnh phản quang). Vị trí đặt bằng geoToScene của web.
import {
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geoToScene, sceneToGeo } from "../../../web/src/three/geo.ts";
import { fromManifold, toManifold } from "./csg.ts";
import type { ModelSpec } from "./gltf.ts";
import { token } from "./tokens.ts";

/** Vị trí mẫu: Bãi tòa N1 trong Cơ sở N, trùng ghim mẫu ở web/src/map/sample.ts (x −26,62, z 44,81). */
export const PROBE_SCENE = { x: -26.62, z: 44.81 } as const;
export const PROBE_GEO = sceneToGeo(PROBE_SCENE.x, PROBE_SCENE.z);

export function probeModel(): ModelSpec {
  // Thân trụ: tiện theo biên dạng có bo đầu (cao 0,9 m, bán kính 6 cm).
  const profile: Vector2[] = [new Vector2(0, 0), new Vector2(0.06, 0), new Vector2(0.06, 0.82)];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    profile.push(new Vector2(0.06 * Math.cos(a), 0.82 + 0.06 * Math.sin(a)));
  }
  const body = new LatheGeometry(profile, 48);

  // Khoét rãnh vòng phản quang bằng phép trừ khối, rồi lắp vòng mint vào rãnh.
  const groove = new CylinderGeometry(0.07, 0.07, 0.04, 48).translate(0, 0.7, 0);
  const inner = new CylinderGeometry(0.052, 0.052, 0.06, 48).translate(0, 0.7, 0);
  const mGroove = toManifold(groove);
  const mInner = toManifold(inner);
  const mBody = toManifold(body);
  const ring = mGroove.subtract(mInner);
  const cut = mBody.subtract(ring);
  const bodyCut = fromManifold(cut);
  // Manifold là đối tượng WASM: giải phóng thủ công, không để heap phình theo số mô hình.
  for (const m of [mGroove, mInner, mBody, ring, cut]) m.delete();
  const band = new CylinderGeometry(0.0565, 0.0565, 0.038, 48, 1, true).translate(0, 0.7, 0);

  // Đế vuông có vát (ExtrudeGeometry bevel), đặt nằm ngang.
  const s = 0.11;
  const plate = new Shape();
  plate.moveTo(-s, -s);
  plate.lineTo(s, -s);
  plate.lineTo(s, s);
  plate.lineTo(-s, s);
  plate.closePath();
  const base = new ExtrudeGeometry(plate, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 4,
  })
    .rotateX(-Math.PI / 2)
    // Vát làm đế lấn xuống dưới 6 mm; nâng lên để đáy nằm đúng mặt đất (y = 0).
    .translate(0, 0.006, 0);

  // Tay vịn cong (TubeGeometry theo đường cong Catmull–Rom).
  const curve = new CatmullRomCurve3([
    new Vector3(0.06, 0.55, 0),
    new Vector3(0.16, 0.6, 0),
    new Vector3(0.16, 0.78, 0),
    new Vector3(0.06, 0.82, 0),
  ]);
  // TubeGeometry không có nắp: bịt hai đầu bằng nửa cầu để không lộ lỗ khi nhìn gần.
  const capA = new SphereGeometry(0.012, 12, 8).translate(0.06, 0.55, 0);
  const capB = new SphereGeometry(0.012, 12, 8).translate(0.06, 0.82, 0);
  const tube = new TubeGeometry(curve, 32, 0.012, 12);
  const handle = mergeGeometries([tube.toNonIndexed(), capA.toNonIndexed(), capB.toNonIndexed()]);
  handle.deleteAttribute("uv");

  const p = geoToScene(PROBE_GEO.lon, PROBE_GEO.lat);
  const place = new Matrix4().makeTranslation(p.x, 0, p.z);
  const ink = { name: "ink-satin", color: token("ink"), roughness: 0.45, metalness: 0.2 };
  return {
    name: "probe",
    maxTriangles: 4000,
    roots: [
      {
        name: "probe",
        extras: { geo: PROBE_GEO, scene: p },
        parts: [
          { name: "body", geometry: bodyCut, material: ink, matrix: place },
          {
            name: "band",
            geometry: band,
            material: {
              name: "mint-reflector",
              color: token("mint"),
              roughness: 0.3,
              metalness: 0,
            },
            matrix: place,
          },
          {
            name: "base",
            geometry: base,
            material: { name: "card-paint", color: token("card"), roughness: 0.6, metalness: 0 },
            matrix: place,
          },
          {
            name: "handle",
            geometry: handle,
            material: {
              name: "steel",
              color: token("ink-secondary"),
              roughness: 0.3,
              metalness: 0.9,
            },
            matrix: place,
          },
        ],
      },
    ],
  };
}
