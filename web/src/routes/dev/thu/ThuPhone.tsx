// Điện thoại tĩnh của bản thử cổng b: cùng khung máy và CSS với điện thoại nổi của trang `/` (hud.css), nhưng số
// theo kịch bản 8 chương (21 km, 3.300đ, 13.833đ) và bản đồ là MapLibre thật của app, đặt tâm ở Bãi ký túc xá.
// Không gắn với tiến độ cuộn: mỗi bản thử chọn một màn.
import "maplibre-gl/dist/maplibre-gl.css";
import "../../landing/hud.css";
import { Map as MapLibre, Marker } from "maplibre-gl";
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import { loadModel } from "@/three/models";
import { ensureMapRuntime } from "@/map/protocol";
import { buildStyle, cssTokenColor } from "@/map/style";
import { sceneToGeo } from "@/three/geo";
import { KTX_PIN, ktx, type PhoneMode } from "./presets";

const FRAME_W = 384;
const FRAME_H = 806;

/** Ghim bãi kiểu app người thuê: ô "P" mực và số xe sẵn sàng. */
function pinEl(name: string, n: number, big = false): HTMLElement {
  const root = document.createElement("div");
  root.className = "thu-pin";
  root.dataset.big = big ? "1" : "0";
  root.innerHTML = `<span class="p">P</span><span class="n">${n}</span>${big ? `<span class="name">${name}</span>` : ""}`;
  return root;
}

type Pin = { at: [number, number, number]; name: string; n: number; big?: boolean };
function PhoneMap({ center, zoom, bearing = 0, pins, route, padBottom = 0 }: { center: [number, number, number]; zoom: number; bearing?: number; pins: Pin[]; route?: [number, number][]; padBottom?: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    ensureMapRuntime();
    const g = sceneToGeo(center[0], center[2]);
    const map = new MapLibre({
      container: box.current,
      style: buildStyle(window.location.origin, cssTokenColor),
      center: [g.lon, g.lat],
      zoom,
      bearing,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
    });
    if (padBottom) map.jumpTo({ center: [g.lon, g.lat], padding: { top: 0, left: 0, right: 0, bottom: padBottom } });
    for (const p of pins) {
      const pg = sceneToGeo(p.at[0], p.at[2]);
      new Marker({ element: pinEl(p.name, p.n, p.big) }).setLngLat([pg.lon, pg.lat]).addTo(map);
    }
    // KTX mới xây chưa có trong bản đồ nền: vẽ mặt bằng chữ U (thân chính và hai cánh) cùng màu lớp nhà của nền.
    map.once("load", () => {
      const fill = map.getStyle().layers.find((l) => l.type === "fill" && l.id.includes("building"));
      const color = (fill && map.getPaintProperty(fill.id, "fill-color")) ?? "#d9d6cf";
      const ring = KTX_FOOT.map(([u, v]) => {
        const sc = ktx(u, 0, v);
        const g2 = sceneToGeo(sc[0], sc[2]);
        return [g2.lon, g2.lat];
      });
      map.addSource("thu-ktx", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } } });
      map.addLayer({ id: "thu-ktx", type: "fill", source: "thu-ktx", paint: { "fill-color": color as string } }, fill?.id);
      if (route) {
        const line = route.map(([x, z]) => {
          const q = sceneToGeo(x, z);
          return [q.lon, q.lat];
        });
        map.addSource("thu-route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } } });
        map.addLayer({ id: "thu-route-casing", type: "line", source: "thu-route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 9 } });
        map.addLayer({ id: "thu-route", type: "line", source: "thu-route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": cssTokenColor("ink"), "line-width": 5 } });
      }
    });
    map.once("idle", () => document.documentElement.setAttribute("data-phone-map", "1"));
    return () => map.remove();
  }, [center, zoom, bearing, pins, route, padBottom]);
  return <div ref={box} className="thu-phone-map" />;
}

function ScuffedQr() {
  const cells = useMemo(() => {
    const n = 21;
    let s = 7;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    const out: { x: number; y: number; o: number }[] = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const fi = i < 7 ? i : i >= n - 7 ? i - (n - 7) : -1;
        const fj = j < 7 ? j : j >= n - 7 ? j - (n - 7) : -1;
        const finder = fi >= 0 && fj >= 0 && !(i >= n - 7 && j >= n - 7);
        const on = finder ? fi === 0 || fi === 6 || fj === 0 || fj === 6 || (fi > 1 && fi < 5 && fj > 1 && fj < 5) : rnd() > 0.52;
        if (on) out.push({ x: j, y: i, o: finder ? 0.5 : 0.22 + rnd() * 0.3 });
      }
    return out;
  }, []);
  return (
    <svg viewBox="0 0 21 21" className="qr" aria-hidden>
      {cells.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width="1.02" height="1.02" fillOpacity={c.o} />
      ))}
      <path d="M1 6 L19 16 M3 17 L18 5 M9 0.5 L12 12" className="scuff" />
    </svg>
  );
}

/** Mặt bằng KTX theo hệ trục nhà (u, v), khớp U_SW, U_NE, V_BODY, V_TIP, U_END của ktx.ts. */
const KTX_FOOT: [number, number][] = [
  [0, 0],
  [74.5, 0],
  [74.5, 37],
  [57.4, 37],
  [57.4, 21.5],
  [15.7, 21.5],
  [15.7, 37],
  [0, 37],
];

const BAYS_N: { at: [number, number, number]; name: string; n: number }[] = [
  { at: ktx(56, 0, 34.1), name: "Bãi ký túc xá", n: KTX_PIN },
];

/** Tuyến sáng nay (số tạm theo mặt bằng): Bãi ký túc xá → đường bao → cầu → phía tây nam N1 → Bãi giảng đường. */
const ROUTE_AM: [number, number][] = [
  [29, 268],
  [8, 252],
  [-22, 246],
  [-34, 236],
  [-44, 223],
  [-44, 181],
  [-46, 152],
  [-58, 131],
  [-80, 110],
  [-46, 76],
  [-12, 45],
  [4.4, 29.2],
];
const GD: Pin = { at: [4.4, 0, 29.2], name: "Bãi giảng đường", n: 10 };
/** Vị trí N-05 trên cầu trong khung chương 3. */
const ON_BRIDGE: [number, number] = [-42.8, 190];

/** Mũ bảo hiểm của đội xe (thu/mu.glb, dựng bằng script) trong khung ngắm của màn chụp ảnh đội mũ: chỉ có mũ,
 * không có mặt người. Vẽ ở độ phân giải nhân theo tỉ lệ phóng của điện thoại cho nét. */
function HelmetView({ scale }: { scale: number }) {
  const [root, setRoot] = useState<Group | null>(null);
  useEffect(() => {
    let alive = true;
    loadModel("/models/thu/mu.glb").then((g) => {
      if (alive) setRoot(g.scene.clone());
    });
    return () => {
      alive = false;
    };
  }, []);
  return (
    <Canvas
      className="thu-helmet"
      // Điện thoại phóng bằng CSS transform: đo khung bằng kích thước gốc, không theo khung đã phóng.
      resize={{ offsetSize: true }}
      dpr={Math.min(4, (window.devicePixelRatio || 1) * scale * 1.15)}
      gl={{ alpha: true, antialias: true }}
      camera={{ fov: 30, near: 0.01, far: 10, position: [0, 0.09, 0.8] }}
      onCreated={({ camera }) => camera.lookAt(0, -0.05, 0)}
    >
      <ambientLight intensity={0.35} />
      <directionalLight position={[0.6, 1.2, 0.9]} intensity={2.6} color="#fff4e6" />
      <directionalLight position={[-0.8, 0.3, -0.6]} intensity={1.2} color="#d1ffca" />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.4} position={[0.5, 1.2, 1]} scale={[2, 1, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[-1.2, 0.2, 0.4]} scale={[1, 2, 1]} />
        <Lightformer form="ring" intensity={1.2} color="#d1ffca" position={[0, -0.4, -1.2]} scale={1.5} />
      </Environment>
      {root ? <primitive object={root} rotation={[0.12, -0.9, 0.05]} position={[-0.02, 0.0, 0]} /> : null}
    </Canvas>
  );
}

/** Khổ dọc: điện thoại thu còn 0,38 lần thì chữ chỉ 5–8 px (soát lượt hai). Trên điện thoại thật của người xem,
 * màn app hiện thành thẻ đáy như bảng trượt của app: một số lớn, tối đa hai dòng, chữ từ 13 px. */
function ThuSheet({ mode }: { mode: PhoneMode }) {
  const dark = mode === "code" || mode === "helmet";
  return (
    <div className="thu-sheet" aria-hidden data-mode={mode} data-dark={dark ? "1" : "0"}>
      {mode === "card" ? (
        <>
          <p className="sub">N-05 · Scooter điện</p>
          <div className="row">
            <p className="big">Pin 82%</p>
            <span className="go">Quét để mở khóa</span>
          </div>
          <div className="bar">
            <i style={{ width: "82%" }} />
          </div>
          <p className="line">Còn khoảng 21 km</p>
          <p className="note">2.000đ mở khóa · 500đ/phút · 1.000đ/km</p>
        </>
      ) : null}
      {mode === "code" ? (
        <>
          <p className="sub">Nhập mã xe</p>
          <div className="boxes">
            {"N-05".split("").map((ch, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: bốn ô mã cố định theo vị trí
              <span key={i}>{ch}</span>
            ))}
          </div>
          <p className="line">Mã in ngay dưới QR trên xe</p>
        </>
      ) : null}
      {mode === "trip" ? (
        <>
          <p className="sub">Đang đi · N-05</p>
          <p className="big">2.700đ</p>
          <p className="line">1 phút · 0,2 km</p>
        </>
      ) : null}
      {mode === "ended" ? (
        <>
          <p className="sub ok">
            <i>
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M5 12.5l4.2 4.2L19 7" />
              </svg>
            </i>
            Đã khóa xe · cước chốt
          </p>
          <p className="big">3.300đ</p>
          <p className="line">Bãi ký túc xá → Bãi giảng đường</p>
        </>
      ) : null}
      {mode === "helmet" ? (
        <div className="helmet">
          <div className="ring">
            <HelmetView scale={1.6} />
          </div>
          <div>
            <p className="sub">Đi tới: Bãi cổng chính B</p>
            <p className="title">Chụp ảnh đội mũ</p>
            <span className="tag">Đã thấy mũ</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ThuPhone({ mode, portrait, clock = "7:52" }: { mode: PhoneMode; portrait: boolean; clock?: string }) {
  if (portrait) return <ThuSheet mode={mode} />;
  return <ThuPhoneFrame mode={mode} clock={clock} />;
}

function ThuPhoneFrame({ mode, clock }: { mode: PhoneMode; clock: string }) {
  const portrait = false;
  const place = portrait ? { x: 0.5, y: 0.79, frac: 0.36 } : { x: 0.82, y: 0.55, frac: 0.64 };
  const w = window.innerWidth;
  const h = window.innerHeight;
  const s = (place.frac * h) / FRAME_H;
  const dark = mode === "code" || mode === "helmet" || mode === "photo";
  const pins = useMemo(() => BAYS_N.map((b) => ({ ...b, big: true })), []);
  const centre = useMemo(() => ktx(48, 0, 30), []);
  return (
    <div
      className="hud"
      aria-hidden
      data-mode={mode}
      data-dark={dark ? "1" : "0"}
      data-ready="1"
      style={{
        visibility: "visible",
        transform: `translate(${place.x * w}px, ${place.y * h}px) translate(-50%, -50%) scale(${s})`,
        width: FRAME_W,
        transformOrigin: "50% 50%",
      }}
    >
      <div className="hud-phone">
        <div className="hud-screen">
          {mode === "card" ? (
            <section data-s="card">
              <PhoneMap center={centre} zoom={17.2} bearing={-37} pins={pins} />
              <div className="sheet">
                <p className="t-sub">N-05 · Scooter điện</p>
                <p className="t-big">Pin 82%</p>
                <div className="hud-bar">
                  <i style={{ width: "82%" }} />
                </div>
                <p className="t-strong">Còn khoảng 21 km</p>
                <p className="t-note">2.000đ mở khóa · 500đ/phút · 1.000đ/km</p>
                <span className="btn">Quét để mở khóa</span>
              </div>
            </section>
          ) : null}
          {mode === "code" ? (
            <section data-s="code" className="cam">
              <div className="behind" aria-hidden>
                <p className="cam-title">Quét QR trên xe</p>
                <div className="label">
                  <ScuffedQr />
                  <b>N-05</b>
                </div>
              </div>
              <div className="sheet tall">
                <p className="t-title">Nhập mã xe</p>
                <p className="t-note">Mã in ngay dưới QR trên xe</p>
                <div className="boxes">
                  {"N-05".split("").map((ch, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: bốn ô mã cố định theo vị trí
                    <span key={i} data-box data-on="1">
                      <b>{ch}</b>
                    </span>
                  ))}
                </div>
                <span className="btn when-ready">Mở khóa N-05</span>
              </div>
            </section>
          ) : null}
          {mode === "trip" ? (
            <section data-s="trip">
              <PhoneMap center={[ON_BRIDGE[0], 0, ON_BRIDGE[1]]} zoom={16.0} bearing={0} pins={[GD]} route={ROUTE_AM} padBottom={330} />
              <span className="thu-dot" />
              <div className="sheet">
                <p className="t-sub">N-05 · Scooter điện</p>
                <p className="t-money">2.700đ</p>
                <p className="t-note pre">{"2.000đ mở khóa\n+ 500đ (1 phút) + 200đ (0,2 km)"}</p>
                <p className="t-sub">Gần nhất: Bãi giảng đường</p>
              </div>
            </section>
          ) : null}
          {mode === "ended" ? (
            <section data-s="ended" className="done">
              <span className="okmark">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M5 12.5l4.2 4.2L19 7" />
                </svg>
              </span>
              <p className="t-title centre">Đã khóa xe</p>
              <div className="sheet flow">
                <p className="t-label">Cước chốt</p>
                <p className="t-money">3.300đ</p>
                <p className="t-note pre">{"2.000đ mở khóa\n+ 1.000đ (2 phút) + 300đ (0,3 km)"}</p>
                <p className="t-strong line">Bãi ký túc xá → Bãi giảng đường</p>
              </div>
            </section>
          ) : null}
          {mode === "helmet" ? (
            <section data-s="helmet" className="cam">
              <p className="thu-goto">Đi tới: Bãi cổng chính B</p>
              <p className="cam-title">Chụp ảnh đội mũ</p>
              <p className="cam-hint">Đưa cả mũ vào vòng tròn</p>
              <div className="ring thu-ring">
                <HelmetView scale={s} />
              </div>
              <span className="tag">Đã thấy mũ</span>
              <i className="shutter abs" />
            </section>
          ) : null}
          <div className="status">
            <span>{clock}</span>
            <span className="hud-batt">
              <i />
            </span>
          </div>
          <i className="island" />
          <i className="home" />
        </div>
      </div>
    </div>
  );
}
