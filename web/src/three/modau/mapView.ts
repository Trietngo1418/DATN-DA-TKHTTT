// Khung MapLibre trùng khung cuối của phim mới (chương 7, u = 1), như `three/landing/landingView.ts` của trang cũ:
// dựng lại máy quay của cảnh ở u = 1 với kích thước khung hiện tại, bắn tia từ tâm màn và hai điểm lệch xuống mặt đất
// khuôn viên (y = 0), đổi ra tâm, mức phóng, hướng của MapLibre. Tính lúc chạy, không gõ số tay: đổi khung máy chương 7
// thì bản đồ tự khớp theo.
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { sceneToGeo } from "@/three/geo";
import { zoomForMetresPerPx } from "@/three/landing/phoneMapView";
import { frameAt } from "./rig";

const GROUND = new Plane(new Vector3(0, 1, 0), 0);

export type ModauMapView = { center: [number, number]; zoom: number; bearing: number };

function groundAt(cam: PerspectiveCamera, ndc: Vector2): Vector3 | null {
  const ray = new Raycaster();
  ray.setFromCamera(ndc, cam);
  return ray.ray.intersectPlane(GROUND, new Vector3());
}

/** Máy của cảnh ở u = 1 cho khung `w × h` px CSS (cùng phép đặt máy với `CameraRig`). */
export function modauCamera(w: number, h: number, portrait: boolean): PerspectiveCamera {
  const f = frameAt(1, portrait);
  const cam = new PerspectiveCamera(f.fov, w / h, 1, 20000);
  cam.position.set(...f.pos);
  cam.lookAt(...f.target);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

/** Tâm, mức phóng, hướng MapLibre cho khung cuối ở khổ `w × h` px CSS. */
export function modauMapView(w: number, h: number, portrait: boolean): ModauMapView | null {
  if (!(w > 0 && h > 0)) return null;
  const cam = modauCamera(w, h, portrait);
  const c = groundAt(cam, new Vector2(0, 0));
  const r = groundAt(cam, new Vector2(200 / w, 0));
  const up = groundAt(cam, new Vector2(0, 200 / h));
  if (!c || !r || !up) return null;
  const mPerPx = c.distanceTo(r) / 100;
  const geo = sceneToGeo(c.x, c.z);
  const zoom = zoomForMetresPerPx(mPerPx, geo.lat);
  if (!Number.isFinite(zoom)) return null;
  // Hướng la bàn của trục "lên" trên màn (cảnh: x đông, z nam).
  const bearing = ((Math.atan2(up.x - c.x, -(up.z - c.z)) * 180) / Math.PI + 360) % 360;
  return { center: [geo.lon, geo.lat], zoom, bearing };
}
