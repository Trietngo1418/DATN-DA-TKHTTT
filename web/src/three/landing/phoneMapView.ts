// Khung bản đồ thật trên màn điện thoại khổng lồ (nhịp 0): cùng tâm, tỉ lệ và hướng với ô mặt bằng mà màn phủ,
// để bản đồ trên màn trùng đúng Cơ sở N 3D bên dưới khi máy hạ xuống. Trang dev `/dev/ban-do-man-dien-thoai`
// dựng MapLibre theo khung này, script `scripts/phone-map.mjs` chụp lại thành `public/landing/phone-map.webp`.
import { sceneToGeo } from "@/three/geo";
import { PX, planToScene } from "../../../../tools/models/src/campus/plan";
import { DESIGN_H, DESIGN_W, GIANT_SCREEN } from "./screens";

/** Ảnh nền màn bản đồ (chụp sẵn từ bản đồ app). */
export const PHONE_MAP_URL = "/landing/phone-map.webp";

/** Chu vi xích đạo WGS84 (m): độ dài thế giới 512 × 2^zoom px của MapLibre. */
const EARTH = 40_075_016.686;

/** Độ phóng MapLibre cho `mPerPx` mét mỗi px CSS ở vĩ độ `lat` (Web Mercator, ô 512 px). */
export function zoomForMetresPerPx(mPerPx: number, lat: number): number {
  return Math.log2((EARTH * Math.cos((lat * Math.PI) / 180)) / (512 * mPerPx));
}

function view() {
  const [x, z] = planToScene(GIANT_SCREEN.centre);
  const { lon, lat } = sceneToGeo(x, z);
  // Mét trên một px thiết kế của màn: ô mặt bằng rộng `planWidth` điểm ảnh trải trên DESIGN_W px.
  const mPerPx = (GIANT_SCREEN.planWidth * PX) / DESIGN_W;
  const zoom = zoomForMetresPerPx(mPerPx, lat);
  // Hướng la bàn của trục "lên" trên màn (−y của mặt bằng), đo trong hệ cảnh x đông, z nam.
  const [ux, uz] = planToScene([GIANT_SCREEN.centre[0], GIANT_SCREEN.centre[1] - 1]);
  const bearing = ((Math.atan2(ux - x, -(uz - z)) * 180) / Math.PI + 360) % 360;
  return {
    center: [lon, lat] as [number, number],
    zoom,
    bearing,
    width: DESIGN_W,
    height: DESIGN_H,
  };
}

export const PHONE_MAP_VIEW = view();

let pending: Promise<HTMLImageElement | null> | null = null;
/**
 * Tải và giải mã ảnh nền màn bản đồ một lần cho cả trang. Không bao giờ báo lỗi: tải hỏng thì trả `null` và màn
 * vẽ mặt bằng tay như cũ, để trang mở đầu không lùi về trang tĩnh chỉ vì thiếu một ảnh nền.
 */
export function loadPhoneMap(): Promise<HTMLImageElement | null> {
  pending ??= (async () => {
    try {
      const img = new Image();
      img.src = PHONE_MAP_URL;
      await img.decode();
      return img;
    } catch {
      return null;
    }
  })();
  return pending;
}
