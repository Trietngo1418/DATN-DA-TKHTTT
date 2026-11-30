// Điện thoại nổi của trang mở đầu, dựng bằng HTML/CSS đè trên cảnh 3D (30/11: bản vẽ lên texture 3D bị hậu kỳ của
// cảnh làm bạc màu, chữ rỗ, và vẽ lại texture làm giật). Khung máy theo màn mẫu đã duyệt (`landing-desktop.html`),
// các màn dùng phông và token của DESIGN nên chữ nét ở mọi cỡ. Một chỗ cố định trên màn (bên phải ở khổ ngang, giữa
// đáy ở khổ dọc); riêng lúc chụp ảnh trả xe thì máy dời tới trên chiếc xe vừa đỗ và màn trong suốt như khung ngắm.
// Màn đổi theo tiến độ cuộn (`story.ts`); mọi thứ đổi mỗi khung ghi thẳng vào DOM, không vẽ lại React.
import { useEffect, useMemo, useRef } from "react";
import { Vector3 } from "three";
import { PHONE_TEXT as T } from "@/copy/landing";
import { N05_PARK } from "@/three/landing/path";
import { PHONE_MAP_URL } from "@/three/landing/phoneMapView";
import { TRIP_LEN, tripS } from "@/three/landing/rig";
import { DESIGN_H, DESIGN_W, planToScreen } from "@/three/landing/screens";
import { live, onFrame } from "@/three/landing/store";
import { phoneAmount, phoneState, photoShift, tripNumbers } from "@/three/landing/story";
import { N05_POLY } from "../../../../tools/models/src/campus/plan";

/** Khung máy (px thiết kế): màn 360 × 782, viền 12. */
const FRAME_W = DESIGN_W + 24;
const FRAME_H = DESIGN_H + 24;
/** Chỗ thường của máy (tâm, theo phần khung nhìn) và chiều cao máy theo phần chiều cao khung nhìn. */
const PLACE = {
  landscape: { x: 0.8, y: 0.54, frac: 0.7 },
  portrait: { x: 0.5, y: 0.76, frac: 0.44 },
} as const;

/** Tuyến N-05 trên bản đồ màn (px thiết kế), độ dài cộng dồn và khung nhìn ôm tuyến theo tỉ lệ ô bản đồ. */
const ROUTE = (() => {
  const pts = N05_POLY.map((p) => planToScreen(p));
  const acc = [0];
  for (let i = 1; i < pts.length; i++) {
    acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = 34;
  let [x0, x1, y0, y1] = [
    Math.min(...xs) - pad,
    Math.max(...xs) + pad,
    Math.min(...ys) - pad,
    Math.max(...ys) + pad,
  ];
  // Ô bản đồ trên màn: 360 × 470, phần dưới bị thẻ che nên tuyến dồn lên trên.
  const aspect = 360 / 470;
  if ((x1 - x0) / (y1 - y0) < aspect) {
    const w = (y1 - y0) * aspect;
    const c = (x0 + x1) / 2;
    [x0, x1] = [c - w / 2, c + w / 2];
  } else {
    const h = (x1 - x0) / aspect;
    const c = (y0 + y1) / 2;
    [y0, y1] = [c - h / 2, c + h / 2];
  }
  const at = (k: number): [number, number] => {
    const want = Math.max(0, Math.min(1, k)) * acc[acc.length - 1];
    for (let i = 1; i < pts.length; i++) {
      if (acc[i] >= want) {
        const t = (want - acc[i - 1]) / (acc[i] - acc[i - 1] || 1);
        return [
          pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t,
          pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t,
        ];
      }
    }
    return pts[pts.length - 1];
  };
  return {
    d: pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" "),
    viewBox: `${x0.toFixed(1)} ${y0.toFixed(1)} ${(x1 - x0).toFixed(1)} ${(y1 - y0).toFixed(1)}`,
    scale: (x1 - x0) / 360,
    start: pts[0],
    end: pts[pts.length - 1],
    at,
  };
})();

/** Bản đồ nhỏ của chuyến: nền là bản đồ thật của app, tuyến vẽ tới phần đã đi, chấm xe ở đầu nét. */
function RouteMap() {
  const r = ROUTE.scale;
  return (
    <svg
      className="hud-map"
      viewBox={ROUTE.viewBox}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <image href={PHONE_MAP_URL} x="0" y="0" width={DESIGN_W} height={DESIGN_H} />
      <path d={ROUTE.d} className="route-rest" strokeWidth={5 * r} />
      <path d={ROUTE.d} className="route-edge" pathLength={1} strokeWidth={10 * r} />
      <path d={ROUTE.d} className="route-core" pathLength={1} strokeWidth={5 * r} />
      <circle
        cx={ROUTE.end[0]}
        cy={ROUTE.end[1]}
        r={8 * r}
        className="route-end"
        strokeWidth={2.5 * r}
      />
      <circle
        data-dot
        cx={ROUTE.start[0]}
        cy={ROUTE.start[1]}
        r={9 * r}
        className="route-dot"
        strokeWidth={3 * r}
      />
    </svg>
  );
}

/** Mã QR trầy trên nhãn xe (hình vẽ, không phải mã thật): ô nhạt màu, ba ô định vị, vệt trầy trắng. */
function ScuffedQr() {
  const cells = useMemo(() => {
    const n = 21;
    let s = 7;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    const out: { x: number; y: number; o: number }[] = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const fi = i < 7 ? i : i >= n - 7 ? i - (n - 7) : -1;
        const fj = j < 7 ? j : j >= n - 7 ? j - (n - 7) : -1;
        const finder = fi >= 0 && fj >= 0 && !(i >= n - 7 && j >= n - 7);
        const on = finder
          ? fi === 0 || fi === 6 || fj === 0 || fj === 6 || (fi > 1 && fi < 5 && fj > 1 && fj < 5)
          : rnd() > 0.52;
        if (on) out.push({ x: j, y: i, o: finder ? 0.5 : 0.22 + rnd() * 0.3 });
      }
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

function Check() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Corners() {
  return (
    <div className="corners" aria-hidden>
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}

const DARK = new Set(["scan", "code", "unlocked", "photo", "helmet"]);

export function PhoneHud() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const q = <E extends Element = HTMLElement>(sel: string) => [...el.querySelectorAll<E>(sel)];
    const maps = q<SVGSVGElement>(".hud-map");
    const dots = q<SVGCircleElement>("[data-dot]");
    const boxes = q("[data-box]");
    const [fare] = q("[data-fare]");
    const [formula] = q("[data-formula]");
    const [meter] = q("[data-meter]");
    const park = new Vector3();
    let mode = "";
    let key = "";
    return onFrame(() => {
      const u = live.u;
      const k = phoneAmount(u);
      if (k < 0.002) {
        el.style.visibility = "hidden";
        return;
      }
      const st = phoneState(u, tripS(u) / TRIP_LEN);
      if (st.mode !== mode) {
        mode = st.mode;
        el.dataset.mode = mode;
        el.dataset.dark = DARK.has(mode) ? "1" : "0";
      }
      const nextKey = `${st.scanFailed}|${st.typed}|${st.verified}`;
      if (nextKey !== key) {
        key = nextKey;
        el.dataset.fail = st.scanFailed ? "1" : "0";
        el.dataset.ok = st.verified ? "1" : "0";
        el.dataset.ready = st.typed >= 4 ? "1" : "0";
        boxes.forEach((b, i) => {
          b.dataset.on = i < st.typed ? "1" : "0";
          b.dataset.cur = i === Math.min(st.typed, 3) && st.typed < 4 ? "1" : "0";
        });
      }
      if (mode === "estimate" || mode === "trip") {
        const kk = st.k;
        for (const m of maps) m.style.setProperty("--k", kk.toFixed(4));
        const [x, y] = ROUTE.at(kk);
        for (const d of dots) {
          d.setAttribute("cx", x.toFixed(1));
          d.setAttribute("cy", y.toFixed(1));
        }
      }
      if (mode === "trip" && fare && formula && meter) {
        const n = tripNumbers(st.k);
        if (fare.textContent !== n.fare) fare.textContent = n.fare;
        if (formula.textContent !== n.formula) formula.textContent = n.formula ?? "";
        const m = `${n.clock} · ${n.km}`;
        if (meter.textContent !== m) meter.textContent = m;
      }
      // Vị trí: chỗ thường, hoặc trên chiếc xe vừa đỗ lúc chụp ảnh trả xe.
      const portrait = live.h > live.w;
      const p = portrait ? PLACE.portrait : PLACE.landscape;
      const s = (p.frac * live.h) / FRAME_H;
      let x = p.x * live.w;
      let y = p.y * live.h;
      const shift = photoShift(u);
      if (shift > 0.001 && live.camera) {
        park.set(N05_PARK[0], 0.95, N05_PARK[1]).project(live.camera);
        const half = (FRAME_W * s) / 2 + 12;
        const tx = Math.min(live.w - half, Math.max(half, ((park.x + 1) / 2) * live.w));
        // Khổ dọc: chữ chiếm khoảng 38% trên của khung; đỉnh máy luôn nằm dưới đó.
        const topMin = (portrait ? live.h * 0.4 : 12) + (FRAME_H * s) / 2;
        const ty = Math.min(
          live.h - (FRAME_H * s) / 2 - 12,
          Math.max(topMin, ((1 - park.y) / 2) * live.h + 20 * s),
        );
        x += (tx - x) * shift;
        y += (ty - y) * shift;
      }
      y += (1 - k) * live.h * 0.5;
      el.style.visibility = "visible";
      el.style.opacity = Math.min(1, k * 1.6).toFixed(3);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${s.toFixed(4)}) rotate(${(2.5 * (1 - k)).toFixed(2)}deg)`;
    });
  }, []);

  return (
    <div ref={root} className="hud" aria-hidden data-mode="card" data-dark="0">
      <div className="hud-phone">
        <div className="hud-screen">
          {/* Thẻ xe (NT-02). */}
          <section data-s="card">
            <img className="hud-mapimg" src={PHONE_MAP_URL} alt="" />
            <span
              className="pin"
              style={{ left: planToScreen(N05_POLY[0])[0], top: planToScreen(N05_POLY[0])[1] }}
            >
              <b>{T.code}</b>
            </span>
            <div className="sheet">
              <p className="t-sub">{T.cardTitle}</p>
              <p className="t-big">{T.cardBattery}</p>
              <div className="hud-bar">
                <i style={{ width: "82%" }} />
              </div>
              <p className="t-strong">{T.cardRange}</p>
              <p className="t-note">{T.cardPrice}</p>
              <span className="btn">{T.scanCta}</span>
            </div>
          </section>

          {/* Quét QR hoặc nhập mã xe (NT-06). */}
          <section data-s="scan" className="cam">
            <p className="cam-title">{T.scanTitle}</p>
            <p className="cam-hint when-try">{T.scanHint}</p>
            <p className="cam-hint when-fail">{T.scanFail}</p>
            <div className="label">
              <ScuffedQr />
              <b>{T.code}</b>
              <Corners />
              <i className="sweep" />
            </div>
            <span className="btn ghost-dark">{T.enterCode}</span>
          </section>

          <section data-s="code" className="cam">
            <div className="behind" aria-hidden>
              <p className="cam-title">{T.scanTitle}</p>
              <div className="label">
                <ScuffedQr />
                <b>{T.code}</b>
                <Corners />
              </div>
            </div>
            <div className="sheet tall">
              <p className="t-title">{T.enterCode}</p>
              <p className="t-note">{T.codeHint}</p>
              <div className="boxes">
                {T.code.split("").map((ch, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: bốn ô mã cố định theo vị trí
                  <span key={i} data-box>
                    <b>{ch}</b>
                  </span>
                ))}
              </div>
              <span className="btn when-ready">{T.unlockCta}</span>
            </div>
          </section>

          {/* Đã mở khóa (NT-09). */}
          <section data-s="unlocked" className="cam centre">
            <span className="okmark">
              <Check />
            </span>
            <p className="cam-title">{T.unlocked}</p>
            <p className="cam-hint">{T.unlockedSub}</p>
          </section>

          {/* Ước tính (NT-05). */}
          <section data-s="estimate">
            <RouteMap />
            <div className="sheet">
              <p className="t-label">{T.estimateLabel}</p>
              <p className="t-money">{T.estimateFare}</p>
              <p className="t-strong">{T.estimateTrip}</p>
              <p className="t-note pre">{T.endFormula}</p>
              <span className="link">{T.estimateSkip}</span>
            </div>
          </section>

          {/* Chuyến đang chạy (NT-10). */}
          <section data-s="trip">
            <RouteMap />
            <span className="tag top">{T.onRoute}</span>
            <div className="sheet">
              <p className="t-sub">{T.tripTitle}</p>
              <p className="t-money" data-fare>
                {T.estimateFare}
              </p>
              <p className="t-note pre" data-formula>
                {T.endFormula}
              </p>
              <p className="t-meter" data-meter>
                {T.tripStart}
              </p>
              <p className="t-sub">{T.toStation}</p>
            </div>
          </section>

          {/* Chụp ảnh trả xe (NT-13): màn trong suốt, thấy chiếc xe thật phía sau như khung ngắm. */}
          <section data-s="photo" className="finder">
            <div className="band top">
              <p className="cam-title">{T.photoTitle}</p>
              <p className="cam-hint when-try">{T.photoAim}</p>
              <p className="cam-hint when-ok">{T.photoHint}</p>
            </div>
            <span className="tag dark station">{T.photoStation}</span>
            <Corners />
            <span className="tag verified">
              <Check />
              {T.photoOk}
            </span>
            <div className="band bottom">
              <i className="shutter" />
            </div>
          </section>

          {/* Kết thúc chuyến (NT-15). */}
          <section data-s="ended" className="done">
            <span className="okmark">
              <Check />
            </span>
            <p className="t-title centre">{T.ended}</p>
            <div className="sheet flow">
              <p className="t-label">{T.endLabel}</p>
              <p className="t-money">{T.estimateFare}</p>
              <p className="t-note pre">{T.endFormula}</p>
              <span className="tag">{T.endMatch}</span>
              <p className="t-strong line">{T.endRoute}</p>
              <p className="t-note pre">{T.endDetail}</p>
            </div>
          </section>

          {/* Chụp ảnh đội mũ (NT-08). */}
          <section data-s="helmet" className="cam">
            <p className="cam-title">{T.helmetTitle}</p>
            <p className="cam-hint">{T.helmetHint}</p>
            <div className="ring">
              <svg viewBox="0 0 200 200" aria-hidden>
                <path d="M22 130 C20 30 180 30 178 130 Z M40 110 H164 M80 48 L88 80 M114 46 L118 80 M50 132 Q60 174 100 180" />
              </svg>
            </div>
            <span className="tag">{T.helmetOk}</span>
            <i className="shutter abs" />
          </section>

          <div className="status">
            <span>{T.clock}</span>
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
