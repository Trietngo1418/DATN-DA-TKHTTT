// Khung MapLibre trùng khung cuối của phim (nhịp 6, u = 1): dựng lại đúng máy quay của cảnh ở u = 1 với kích
// thước khung hiện tại, bắn tia từ tâm màn và từ hai điểm lệch xuống mặt đất (y = 0), rồi đổi ra tâm, độ phóng và
// hướng của MapLibre. Tính lúc chạy, không gõ số tay; đổi khung máy nhịp 6 thì bản đồ tự khớp theo.
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { sceneToGeo } from "@/three/geo";
import { zoomForMetresPerPx } from "./phoneMapView";
import { applyCam, frameAt, trackFor } from "./rig";

const GROUND = new Plane(new Vector3(0, 1, 0), 0);

export type LandingMapView = {
  center: [number, number];
  zoom: number;
  bearing: number;
};

/** Điểm mặt đất dưới một điểm màn (NDC −1..1); trượt tia thì null. */
function groundAt(cam: PerspectiveCamera, ndc: Vector2): Vector3 | null {
  const ray = new Raycaster();
  ray.setFromCamera(ndc, cam);
  return ray.ray.intersectPlane(GROUND, new Vector3());
}

/** Khổ dọc theo đúng ngưỡng của cảnh 3D (`LandingScene`: rộng / cao < 0,8). */
export const isPortraitFrame = (w: number, h: number) => w / Math.max(1, h) < 0.8;

/** Máy quay của cảnh ở u = 1 cho khung `w × h` px CSS (cùng phép dựng với cảnh). */
export function landingCamera(w: number, h: number): PerspectiveCamera {
  const portrait = isPortraitFrame(w, h);
  const cam = new PerspectiveCamera();
  applyCam(cam, frameAt(trackFor(portrait), 1), w, h, portrait);
  // Không gọi updateProjectionMatrix: applyCam ghi độ dịch ống kính thẳng vào ma trận chiếu, gọi lại sẽ xóa mất.
  cam.updateMatrixWorld(true);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  return cam;
}

/** Tâm, độ phóng, hướng MapLibre cho khung cuối ở khổ `w × h` px CSS. */
export function landingMapView(w: number, h: number): LandingMapView | null {
  if (!(w > 0 && h > 0)) return null;
  const cam = landingCamera(w, h);
  // Ba điểm: tâm màn, lệch phải 100 px, lệch lên 100 px.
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
