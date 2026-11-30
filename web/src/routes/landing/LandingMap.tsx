// Hạ cánh vào bản đồ thật (story 14.7): ở cuối nhịp 6, lớp MapLibre (bộ bọc `MapView` của app) hiện mờ dần trên
// khung 3D, đặt đúng tâm, độ phóng, hướng của khung cuối (`landingMapView`), mang chấm xe và ghim P thật từ API
// công khai cùng hai tuyến giữa các Cơ sở. Bấm chấm xe mở thẻ xe (dùng chung với `/app`). Cuộn chuột không phóng
// bản đồ (cuộn trang điều khiển phim); cuộn lên thì lớp bản đồ mờ đi, phim chạy ngược như cũ.
import { useEffect, useMemo, useRef, useState } from "react";
import { usePublicMap, usePublicTariffs } from "@/api/queries";
import { MAP_REGION_TEXT as T } from "@/copy/landing";
import { MapView } from "@/map/MapView";
import { studentPrices, toMapStations, toMapVehicles, vehicleInfo } from "@/map/publicData";
import { VehicleCard } from "@/map/VehicleCard";
import { sceneToGeo } from "@/three/geo";
import { ramp, smooth } from "@/three/landing/beats";
import { landingMapView } from "@/three/landing/landingView";
import { BIKE_ROUTE, EBIKE_ROUTE } from "@/three/landing/path";
import { live, onFrame, useLanding } from "@/three/landing/store";

/** Lớp bản đồ hiện từ u 0,985 tới 0,998 (khung 3D đã dừng hẳn ở chiếu gần song song). */
const IN: [number, number] = [0.985, 0.998];

const toGeo = (pts: readonly (readonly [number, number])[]) =>
  pts.map(([x, z]) => {
    const g = sceneToGeo(x, z);
    return [g.lon, g.lat] as [number, number];
  });

export function LandingMap() {
  const map = usePublicMap();
  const tariffs = usePublicTariffs();
  const portrait = useLanding((s) => s.portrait);
  const reduced = useLanding((s) => s.reduced);
  const root = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // Khung khớp khung cuối của phim ở cỡ màn hiện tại; đổi cỡ màn thì dựng lại bản đồ (khóa theo cỡ).
  // Cùng nguồn với khung vẽ của cảnh (`live.w/h` do cảnh ghi mỗi khung). Đổi cỡ thì chờ 300 ms cho dứt; chỉ chiều
  // cao đổi ít (thanh địa chỉ điện thoại co giãn khi cuộn) thì bỏ qua, để bản đồ không bị dựng lại liên tục.
  const [size, setSize] = useState(() => ({ w: live.w, h: live.h }));
  useEffect(() => {
    let t = 0;
    const on = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        setSize((cur) =>
          cur.w === live.w && Math.abs(cur.h - live.h) < 120 ? cur : { w: live.w, h: live.h },
        );
      }, 300);
    };
    window.addEventListener("resize", on);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", on);
    };
  }, []);
  const view = useMemo(() => landingMapView(size.w, size.h), [size]);
  // Khổ ngang: dữ liệu nền bản đồ hết ở mép tây (sau bảng nhịp 6). Mờ dần lớp bản đồ từ 470 tới 620 px để không lộ
  // đường cắt cứng; dưới bảng lộ cảnh 3D đã khớp. Mặt nạ là ảnh canvas nhỏ (dự án không dùng gradient CSS cỡ lớn).
  const mask = useMemo(() => {
    if (portrait || typeof document === "undefined") return undefined;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 1;
    const g = c.getContext("2d");
    if (!g) return undefined;
    const grad = g.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(Math.min(1, 470 / size.w), "rgba(0,0,0,0)");
    grad.addColorStop(Math.min(1, 620 / size.w), "rgba(0,0,0,1)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 1);
    return `url(${c.toDataURL()})`;
  }, [portrait, size.w]);
  const routes = useMemo(() => [toGeo(EBIKE_ROUTE), toGeo(BIKE_ROUTE)], []);
  const vehicles = useMemo(() => (map.data ? toMapVehicles(map.data) : []), [map.data]);
  const stations = useMemo(() => (map.data ? toMapStations(map.data) : []), [map.data]);
  const prices = useMemo(() => studentPrices(tariffs.data?.items ?? []), [tariffs.data]);
  const info = selected && map.data ? vehicleInfo(map.data, selected) : null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `view` null thì lớp chưa gắn (root rỗng); khi khung tính được, effect phải chạy lại để nối độ hiện vào lớp vừa gắn.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let last = -1;
    return onFrame(() => {
      const o = reduced ? (live.u >= IN[0] ? 1 : 0) : smooth(ramp(live.u, IN[0], IN[1]));
      if (Math.abs(o - last) < 0.002) return;
      last = o;
      el.style.opacity = o.toFixed(3);
      el.style.visibility = o > 0.002 ? "visible" : "hidden";
      // Chỉ bấm được khi bản đồ đã hiện gần đủ (trước đó cuộn và chạm vẫn thuộc phim).
      el.style.pointerEvents = o > 0.95 ? "auto" : "none";
      // Thẻ xe chỉ sống khi bản đồ bấm được.
      if (o < 0.95) setSelected(null);
    });
  }, [reduced, view]);

  // Bản dev: ?nomap tắt lớp bản đồ (chụp khung 3D để so độ khớp).
  if (!view || (import.meta.env.DEV && new URLSearchParams(window.location.search).has("nomap")))
    return null;
  return (
    <>
      <div
        ref={root}
        className="landing-map"
        data-landing-map
        style={mask ? { maskImage: mask, maskSize: "100% 100%" } : undefined}
      >
        <MapView
          key={`${size.w}x${size.h}x${portrait ? "p" : "l"}`}
          className="h-full w-full rounded-none"
          label={T.region}
          zoomInLabel={T.zoomIn}
          zoomOutLabel={T.zoomOut}
          mode="renter"
          vehicles={vehicles}
          stations={stations}
          selectedVehicleId={selected}
          onSelectVehicle={setSelected}
          initialView={{ center: view.center, zoom: view.zoom }}
          initialBearing={view.bearing}
          scrollZoom={false}
          dragPan={!portrait}
          minZoom={9}
          bounded={false}
          showCampuses={false}
          routes={routes}
          controlsClassName={portrait ? "top-20 right-4" : "top-28 right-8"}
          onReady={(m) => {
            // Móc cho kiểm thử: chiếu tọa độ xe ra điểm màn để bấm đúng chấm (không đặt biến toàn cục).
            if (root.current) Object.assign(root.current, { mapForTest: m });
          }}
        />
      </div>
      {info ? (
        <div className="landing-card">
          <VehicleCard
            vehicle={info}
            price={prices[info.vehicleType]}
            onClose={() => setSelected(null)}
          />
        </div>
      ) : null}
    </>
  );
}
