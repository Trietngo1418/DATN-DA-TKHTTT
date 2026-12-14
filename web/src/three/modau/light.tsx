// Ánh sáng trang mở đầu (story 14.11). Chọn ánh sáng thời gian thực có AO như bản thử cổng b đã duyệt: Daylight
// dùng chung của cảnh, đổi màu nắng, cường độ, vòm trời lúc chạy (không sửa Daylight.tsx), bóng thời gian thực
// và N8AO ở hậu kỳ. Không nướng lightmap: tiêu chí của 14.11 cho phép một trong hai, và phép đo FPS ghi ở spec.
import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import {
  type Color,
  type DirectionalLight,
  type HemisphereLight,
  type Mesh,
  Color as ThreeColor,
} from "three";

export type Light = "sang" | "chieu";
type SkyTone = { zenith: string; horizon: string; horizonSun: string };

export const LIGHT: Record<
  Light,
  { azimuth: number; elevation: number; color: string; intensity: number; sky?: SkyTone }
> = {
  // 7:52 giữa tháng 12 ở TP.HCM: phương vị 121°, cao 23° (sân trong KTX quay tây bắc nên ngược sáng). Trời lam
  // nhạt trong, chân trời trắng ấm (bản thử cổng b, soát lượt hai).
  sang: {
    azimuth: 121,
    elevation: 23,
    color: "#ffd9b0",
    intensity: 5.6,
    sky: { zenith: "#7fb2e8", horizon: "#e9eff3", horizonSun: "#f6eedf" },
  },
  // 16:30 cuối năm: nắng chiều của các chương 5–6.
  chieu: { azimuth: 240, elevation: 18, color: "#ffcf9a", intensity: 6.2 },
};

/** Trộn nắng sáng và nắng chiều theo `mix` (0 sáng, 1 chiều): phương vị, độ cao, màu, cường độ. */
export function sunAt(mix: number) {
  const a = LIGHT.sang;
  const b = LIGHT.chieu;
  const m = Math.min(1, Math.max(0, mix));
  return {
    azimuth: a.azimuth + (b.azimuth - a.azimuth) * m,
    elevation: a.elevation + (b.elevation - a.elevation) * m,
    color: new ThreeColor(a.color).lerp(new ThreeColor(b.color), m),
    intensity: a.intensity + (b.intensity - a.intensity) * m,
  };
}

/**
 * Đổi màu, cường độ nắng và tông vòm trời của Daylight lúc chạy. Nhận tên bộ nắng, hoặc độ trộn 0–1 giữa nắng sáng
 * và nắng chiều (cú lướt 4 → 5 của trang mở đầu).
 */
export function SunTint({ light, mix }: { light?: Light; mix?: number }) {
  const scene = useThree((s) => s.scene);
  const m = mix ?? (light === "chieu" ? 1 : 0);
  useEffect(() => {
    const { color, intensity } = sunAt(m);
    const sky = LIGHT.sang.sky;
    scene.traverse((o) => {
      const sm = (o as Mesh).material as
        | { uniforms?: Record<string, { value: Color }>; userData?: Record<string, unknown> }
        | undefined;
      // Tông trời lam nhạt của buổi sáng trộn dần sang tông mặc định của Daylight (trời chiều) theo độ trộn, không
      // đổi bảng màu đột ngột ở giữa cú lướt.
      if (sky && sm?.uniforms?.uZenith && sm.userData) {
        const keys = ["uZenith", "uHorizon", "uHorizonSun"] as const;
        if (!sm.userData.skyBase)
          sm.userData.skyBase = keys.map((k) => sm.uniforms?.[k].value.clone());
        const base = sm.userData.skyBase as Color[];
        const morning = [sky.zenith, sky.horizon, sky.horizonSun];
        keys.forEach((k, i) => {
          sm.uniforms?.[k].value.set(morning[i]).lerp(base[i], m);
        });
      }
      const l = o as DirectionalLight;
      if (l.isDirectionalLight) {
        l.color.copy(color);
        l.intensity = intensity;
      }
      // Ánh dội từ dưới: xám ấm trung tính (sân lát, tường trắng), thay màu đất nâu vàng của Daylight.
      const h = o as HemisphereLight;
      if (h.isHemisphereLight) h.groundColor.set("#b3afa5");
    });
  }, [scene, m]);
  return null;
}
