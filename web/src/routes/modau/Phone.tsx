// Điện thoại nổi của trang mở đầu mới (story 14.13), chuyển từ bản thử cổng b (`dev/thu/ThuPhone.tsx`): cùng khung
// máy và CSS với điện thoại nổi của trang `/` (hud.css), màn theo chương. Giá lấy từ bảng giá sinh viên, số xe ở
// ghim bãi là số thật; pin, quãng còn đi của N-05 và chuyến mẫu là số minh họa của kịch bản (khớp thẻ pin trên xe).
// Khổ ngang: điện thoại nổi bên phải. Khổ dọc: thẻ đáy như bảng trượt của app (chữ từ 13 px).
import "../landing/hud.css";
import "./phone.css";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { GUEST_MAP_TEXT } from "@/copy/map";
import { MODAU_TEXT } from "@/copy/modau";
import { RETURN_PHOTO_TEXT as RP, TRIP_TEXT } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDistance, formatFareBreakdown, formatMoney } from "@/lib/format";
import type { Price } from "@/map/publicData";
import { live } from "@/three/modau/live";
import { n05RideS, RIDE_TOTAL } from "@/three/modau/ride";
import { clamp } from "@/three/modau/story";
import { GD_BAY_NAME as GD_BAY, KTX_ROW } from "@/three/modau/Vehicles";
import { KTX_BAY_NAME } from "../../../../tools/models/src/ktx/place";
import { fareOf, KTX_TO_CLASS } from "./numbers";

export type PhoneMode =
  | "list"
  | "card"
  | "code"
  | "unlocking"
  | "unlocked"
  | "trip"
  | "photo"
  | "ended"
  | "helmet";

/** Màn nền tối (camera, chờ xe). */
const DARK = new Set<PhoneMode>(["code", "unlocking", "unlocked", "photo", "helmet"]);

const FRAME_W = 384;
const FRAME_H = 806;

/** N-05 của kịch bản: pin, quãng còn đi (số minh họa, khớp thẻ pin trên xe ở chương 1). */
export const N05 = { code: "N-05", pct: 82, rangeKm: 21 } as const;

/** Dấu kiểm bạc hà. */
export function Tick() {
  return (
    <i className="md-tick">
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M5 12.5l4.2 4.2L19 7" />
      </svg>
    </i>
  );
}

/** Vạch mức pin có nấc ở ngưỡng cho thuê, trên thẻ của từng xe. */
export function Level({ pct, min }: { pct: number; min: number }) {
  return (
    <span className="md-level">
      <i style={{ width: `${pct}%` }} />
      <u style={{ left: `${min}%` }} />
    </span>
  );
}

/** Ảnh xe trong danh sách và trên thẻ bay từ bãi vào điện thoại. */
export const vehicleImage = (type: string) => `/images/xe/${type}.webp`;

/** Danh sách xe của Bãi ký túc xá trên app: cùng thứ tự với hàng xe ngoài sân, xe pin yếu không có dòng nào. Mỗi
 * dòng giữ sẵn chỗ, hiện khi thẻ của xe bay tới nơi (`--seen` của lớp chữ). */
function BayList() {
  return (
    <ul className="md-list">
      {KTX_ROW.map((r, row) =>
        r.low ? null : (
          <li key={r.code} data-row={row} style={{ "--row": row } as CSSProperties}>
            <img src={vehicleImage(r.type)} alt="" />
            <b>{r.code}</b>
            {r.pct === undefined ? (
              <span className="type">{VEHICLE_TYPE_TEXT[r.type]}</span>
            ) : (
              <span className="pct">{MODAU_TEXT.batteryPct(r.pct)}</span>
            )}
          </li>
        ),
      )}
    </ul>
  );
}

/** Chuyến mẫu tới lúc N-05 đã đi quãng `s` m trên tuyến dựng (tỉ lệ theo chuyến mẫu Bãi ký túc xá → Bãi giảng
 * đường): giây và mét tăng cùng xe, khóa xe là đủ 1 phút 15 giây, 0,3 km. */
function tripAt(s: number): { seconds: number; meters: number } {
  const f = clamp(s / RIDE_TOTAL);
  return {
    seconds: Math.round(KTX_TO_CLASS.seconds * f),
    meters: Math.round((KTX_TO_CLASS.meters * f) / 10) * 10,
  };
}

/** Dòng thời gian, quãng của màn chuyến khổ dọc ("1 phút · 0,2 km"). */
const tripLine = (t: { seconds: number; meters: number }) =>
  `${Math.ceil(t.seconds / 60)} phút · ${formatDistance(t.meters)}`;

/**
 * Tiền đang đếm của màn chuyến: đọc quãng N-05 đã đi mỗi khung, ghi thẳng vào chữ (không qua React). `money` nhận
 * số tiền, `note` nhận dòng phụ (`noteOf`). Xe khóa thì màn đổi sang "Đã khóa xe" với cước chốt, tiền dừng.
 */
function useTripTicker(
  p: Price | null,
  noteOf: (p: Price, t: { seconds: number; meters: number }) => string,
) {
  const money = useRef<HTMLParagraphElement>(null);
  const note = useRef<HTMLParagraphElement>(null);
  const first = tripAt(n05RideS(live.u));
  useEffect(() => {
    if (!p) return;
    let raf = 0;
    let last = "";
    const tick = () => {
      const t = tripAt(n05RideS(live.u));
      const key = `${t.seconds}|${t.meters}`;
      if (key !== last) {
        last = key;
        if (money.current) money.current.textContent = formatMoney(fareOf(p, t.seconds, t.meters));
        if (note.current) note.current.textContent = noteOf(p, t);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [p, noteOf]);
  return { money, note, first };
}
const sheetNote = (_p: Price, t: { seconds: number; meters: number }) => tripLine(t);
const frameNote = (p: Price, t: { seconds: number; meters: number }) =>
  breakdown(p, t.seconds, t.meters);

function SheetTrip({ p }: { p: Price }) {
  const { money, note, first } = useTripTicker(p, sheetNote);
  return (
    <>
      <p className="sub">Đang đi · {N05.code}</p>
      <p ref={money} className="big">
        {formatMoney(fareOf(p, first.seconds, first.meters))}
      </p>
      <p ref={note} className="line">
        {tripLine(first)}
      </p>
    </>
  );
}

function FrameTripSheet({ p }: { p: Price }) {
  const { money, note, first } = useTripTicker(p, frameNote);
  return (
    <div className="sheet">
      <p className="t-sub">{N05.code} · Scooter điện</p>
      <p ref={money} className="t-money">
        {formatMoney(fareOf(p, first.seconds, first.meters))}
      </p>
      <p ref={note} className="t-note pre">
        {breakdown(p, first.seconds, first.meters)}
      </p>
      <p className="t-sub">Gần nhất: Bãi giảng đường</p>
      <span className="btn">{TRIP_TEXT.end}</span>
    </div>
  );
}

/** Ghim bãi kiểu app người thuê: ô "P" mực, số xe sẵn sàng (nếu có) hay tên bãi. `at` là chỗ trên màn (px). */
function Pin({ at, n, name }: { at: readonly [number, number]; n?: number; name?: string }) {
  return (
    <span className="md-pin" data-big={name ? "1" : "0"} style={{ left: at[0], top: at[1] }}>
      <span className="p">P</span>
      {n === undefined ? null : <span className="n">{n}</span>}
      {name ? <span className="name">{name}</span> : null}
    </span>
  );
}

/** Nền bản đồ của hai màn, chụp sẵn từ bản đồ app (`scripts/phone-map.mjs`): mở một MapLibre giữa lúc cuộn làm phim
 * khựng chừng 0,3 giây. Chỗ ghim do script in ra cùng lúc chụp. */
const MAP_BAY = { src: "/modau/dien-thoai-bai.webp", pin: [199, 193] } as const;
const MAP_TRIP = { src: "/modau/dien-thoai-chuyen.webp", pin: [222, 83] } as const;

/** Nhãn QR trầy trên xe (màn quét không đọc được, nên nhập mã). */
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
        const on = finder
          ? fi === 0 || fi === 6 || fj === 0 || fj === 6 || (fi > 1 && fi < 5 && fj > 1 && fj < 5)
          : rnd() > 0.52;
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

/** Mũ bảo hiểm của đội xe trong khung ngắm màn chụp ảnh đội mũ: ảnh nền trong suốt chụp từ mu.glb. Dựng khung vẽ 3D
 * thứ hai giữa lúc cuộn làm phim khựng. */
function HelmetView() {
  return <img className="md-helmet" src="/modau/mu.webp" alt="" />;
}

export type PhoneData = {
  /** Giá sinh viên của scooter điện; null khi bảng giá chưa về (màn bỏ dòng giá, không hiện số đoán). */
  price: Price | null;
  /** Xe sẵn sàng ở Bãi giảng đường (số thật). */
  classCount: number;
  /** Ngưỡng pin cho thuê (%), theo luật thuê của hệ thống. */
  lowBatteryPct: number;
};

/** Dòng cách tính cước, xuống dòng sau phí mở khóa như màn app. */
function breakdown(p: Price, seconds: number, meters: number): string {
  const minutes = Math.ceil(seconds / 60);
  return formatFareBreakdown({
    unlockFee: p.unlock,
    minuteFee: p.perMinute * minutes,
    minutes,
    distanceFee: Math.floor((p.perKm * meters + 500) / 1000),
    meters,
  }).replace(" + ", "\n+ ");
}

/** Dòng giá trên thẻ xe: phí mở khóa · mỗi phút · mỗi km. */
const priceNote = (p: Price) =>
  `${formatMoney(p.unlock)} mở khóa · ${formatMoney(p.perMinute)}/phút · ${formatMoney(p.perKm)}/km`;

/** Khổ dọc: thẻ đáy thay điện thoại thu nhỏ (một số lớn, tối đa hai dòng, chữ từ 13 px). */
function Sheet({ mode, data }: { mode: PhoneMode; data: PhoneData }) {
  const dark = DARK.has(mode);
  const p = data.price;
  return (
    <div className="md-sheet" aria-hidden data-mode={mode} data-dark={dark ? "1" : "0"}>
      {mode === "list" ? (
        <>
          <p className="title">{KTX_BAY_NAME}</p>
          <BayList />
        </>
      ) : null}
      {mode === "card" ? (
        <>
          <p className="sub">{N05.code} · Scooter điện</p>
          <div className="row">
            <p className="big">Pin {N05.pct}%</p>
            <span className="go">Quét để mở khóa</span>
          </div>
          <div className="bar">
            <i style={{ width: `${N05.pct}%` }} />
          </div>
          <p className="line">Còn khoảng {N05.rangeKm} km</p>
          {p ? <p className="note">{priceNote(p)}</p> : null}
        </>
      ) : null}
      {mode === "code" ? (
        <>
          <p className="sub">Nhập mã xe</p>
          <div className="boxes">
            {N05.code.split("").map((ch, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: bốn ô mã cố định theo vị trí
              <span key={i}>{ch}</span>
            ))}
          </div>
          <p className="line">Mã in ngay dưới QR trên xe</p>
        </>
      ) : null}
      {mode === "unlocking" ? (
        <div className="md-wait">
          <i className="md-spin" />
          <p className="title">{MODAU_TEXT.unlocking(N05.code)}</p>
        </div>
      ) : null}
      {mode === "unlocked" ? (
        <div className="md-wait">
          <i className="md-ok">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M5 12.5l4.2 4.2L19 7" />
            </svg>
          </i>
          <p className="title">{MODAU_TEXT.unlocked}</p>
        </div>
      ) : null}
      {mode === "trip" && p ? <SheetTrip p={p} /> : null}
      {mode === "ended" && p ? (
        <>
          <p className="sub ok">
            <i>
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M5 12.5l4.2 4.2L19 7" />
              </svg>
            </i>
            Đã khóa xe · cước chốt
          </p>
          <p className="big">{formatMoney(fareOf(p, KTX_TO_CLASS.seconds, KTX_TO_CLASS.meters))}</p>
          <p className="line">Bãi ký túc xá → Bãi giảng đường</p>
        </>
      ) : null}
      {mode === "photo" ? (
        <>
          <p className="sub">{RP.inStation(GD_BAY)}</p>
          <p className="title">{RP.title}</p>
          <p className="line">{RP.hint}</p>
        </>
      ) : null}
      {mode === "helmet" ? (
        <div className="helmet">
          <div className="ring">
            <HelmetView />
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

/** Cột sóng, wifi, pin của thanh trạng thái. */
function StatusIcons() {
  return (
    <span className="icons">
      <svg viewBox="0 0 19 12" width="19" height="12" aria-hidden>
        <rect x="0" y="8" width="3.2" height="4" rx="0.9" />
        <rect x="5.1" y="5.6" width="3.2" height="6.4" rx="0.9" />
        <rect x="10.2" y="3" width="3.2" height="9" rx="0.9" />
        <rect x="15.3" y="0" width="3.2" height="12" rx="0.9" />
      </svg>
      <svg viewBox="0 0 17 12" width="17" height="12" aria-hidden>
        <path d="M8.5 2.3c2.4 0 4.6.95 6.2 2.5l1.1-1.15A10.5 10.5 0 0 0 8.5.7 10.5 10.5 0 0 0 1.2 3.65L2.3 4.8a8.9 8.9 0 0 1 6.2-2.5Z" />
        <path d="M8.5 6c1.4 0 2.7.53 3.65 1.45l1.1-1.15A6.9 6.9 0 0 0 8.5 4.4c-1.85 0-3.5.72-4.75 1.9l1.1 1.15A5.3 5.3 0 0 1 8.5 6Z" />
        <path d="M10.75 8.85A3.3 3.3 0 0 0 8.5 8c-.87 0-1.66.33-2.25.85L8.5 11.2l2.25-2.35Z" />
      </svg>
      <svg viewBox="0 0 27 13" width="27" height="13" aria-hidden>
        <rect x="0.5" y="0.5" width="23" height="12" rx="3.8" className="cell" />
        <rect x="2" y="2" width="16.5" height="9" rx="2.5" />
        <path d="M25 4.3v4.4c.9-.37 1.5-1.24 1.5-2.2 0-.96-.6-1.83-1.5-2.2Z" className="tip" />
      </svg>
    </span>
  );
}

/** Khung kim loại: các lớp viền lùi dần về sau tạo bề dày khi máy nghiêng, ba nút cạnh, vành đen quanh màn. */
const DEPTH = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
function Shell() {
  return (
    <>
      {DEPTH.map((i) => (
        <i
          key={i}
          className="edge"
          data-back={i === DEPTH.length ? "1" : undefined}
          style={{ transform: `translateZ(${-i * 1.5}px)` }}
        />
      ))}
      <i className="key action" />
      <i className="key up" />
      <i className="key down" />
      <i className="key power" />
      <i className="metal" />
      <i className="bezel" />
    </>
  );
}

/** Khổ ngang: điện thoại nổi bên phải, cao 74% khung, hơi nghiêng vào giữa trang. */
function Frame({ mode, data, clock }: { mode: PhoneMode; data: PhoneData; clock: string }) {
  // Màn đã mở thì giữ lại (chỉ ẩn bằng CSS): đổi chương qua lại không dựng lại bản đồ, khung vẽ mũ (mỗi lần là một
  // ngữ cảnh WebGL mới, khựng 200–400 ms giữa cú chuyển máy).
  const seen = useRef(new Set<PhoneMode>());
  seen.current.add(mode);
  const has = (m: PhoneMode) => seen.current.has(m);
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const s = (0.74 * size.h) / FRAME_H;
  const dark = DARK.has(mode);
  const p = data.price;
  return (
    <div
      className="hud md-phone"
      aria-hidden
      data-mode={mode}
      data-dark={dark ? "1" : "0"}
      data-ready="1"
      style={{
        visibility: "visible",
        transform: `translate(${0.82 * size.w}px, ${0.54 * size.h}px) translate(-50%, -50%) scale(${s})`,
        width: FRAME_W,
        transformOrigin: "50% 50%",
      }}
    >
      <div className="hud-phone">
        <Shell />
        <div className="hud-screen">
          {has("list") || has("card") ? (
            <section data-s="card">
              <img className="md-phone-map" src={MAP_BAY.src} alt="" />
              <Pin at={MAP_BAY.pin} name={KTX_BAY_NAME} />
              <div className="md-chips">
                <span data-on="1">{GUEST_MAP_TEXT.all}</span>
                <span>{VEHICLE_TYPE_TEXT.e_scooter}</span>
                <span>{VEHICLE_TYPE_TEXT.e_bike}</span>
              </div>
              <div className="sheet md-bay">
                <BayList />
              </div>
              <div className="sheet md-vehicle">
                <div className="md-who">
                  <span className="thumb">
                    <img src="/images/xe/e_scooter.webp" alt="" />
                  </span>
                  <div>
                    <p className="code">{N05.code}</p>
                    <p className="t-sub">Scooter điện</p>
                  </div>
                </div>
                <p className="t-big">Pin {N05.pct}%</p>
                <div className="hud-bar">
                  <i style={{ width: `${N05.pct}%` }} />
                </div>
                <p className="t-strong">Còn khoảng {N05.rangeKm} km</p>
                {p ? <p className="t-note">{priceNote(p)}</p> : null}
                <span className="btn">Quét để mở khóa</span>
              </div>
            </section>
          ) : null}
          {has("code") ? (
            <section data-s="code" className="cam">
              <div className="behind" aria-hidden>
                <p className="cam-title">Quét QR trên xe</p>
                <div className="label">
                  <ScuffedQr />
                  <b>{N05.code}</b>
                </div>
              </div>
              <div className="sheet tall">
                <p className="t-title">Nhập mã xe</p>
                <p className="t-note">Mã in ngay dưới QR trên xe</p>
                <div className="boxes">
                  {N05.code.split("").map((ch, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: bốn ô mã cố định theo vị trí
                    <span key={i} data-box data-on="1">
                      <b>{ch}</b>
                    </span>
                  ))}
                </div>
                <span className="btn when-ready">Mở khóa {N05.code}</span>
              </div>
            </section>
          ) : null}
          {has("unlocking") ? (
            <section data-s="unlocking" className="cam centre">
              <i className="md-spin big" />
              <p className="cam-title">{MODAU_TEXT.unlocking(N05.code)}</p>
            </section>
          ) : null}
          {has("unlocked") ? (
            <section data-s="unlocked" className="cam centre">
              <span className="okmark">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M5 12.5l4.2 4.2L19 7" />
                </svg>
              </span>
              <p className="cam-title">{MODAU_TEXT.unlocked}</p>
              <p className="cam-hint">{N05.code} · Scooter điện</p>
            </section>
          ) : null}
          {has("trip") ? (
            <section data-s="trip">
              <img className="md-phone-map" src={MAP_TRIP.src} alt="" />
              <Pin at={MAP_TRIP.pin} n={data.classCount} />
              <span className="md-dot" />
              {p ? <FrameTripSheet p={p} /> : null}
            </section>
          ) : null}
          {has("photo") ? (
            <section data-s="photo" className="finder">
              <div className="band top">
                <p className="cam-title">{RP.title}</p>
                <p className="cam-hint">{RP.hint}</p>
              </div>
              <span className="tag dark station">{RP.inStation(GD_BAY)}</span>
              <div className="corners" aria-hidden>
                <i />
                <i />
                <i />
                <i />
              </div>
              <div className="band bottom">
                <i className="shutter" />
              </div>
            </section>
          ) : null}
          {has("ended") ? (
            <section data-s="ended" className="done">
              <span className="okmark">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M5 12.5l4.2 4.2L19 7" />
                </svg>
              </span>
              <p className="t-title centre">Đã khóa xe</p>
              {p ? (
                <div className="sheet flow">
                  <p className="t-label">Cước chốt</p>
                  <p className="t-money">
                    {formatMoney(fareOf(p, KTX_TO_CLASS.seconds, KTX_TO_CLASS.meters))}
                  </p>
                  <p className="t-note pre">
                    {breakdown(p, KTX_TO_CLASS.seconds, KTX_TO_CLASS.meters)}
                  </p>
                  <p className="t-strong line">Bãi ký túc xá → Bãi giảng đường</p>
                </div>
              ) : null}
            </section>
          ) : null}
          {has("helmet") ? (
            <section data-s="helmet" className="cam">
              <p className="md-goto">Đi tới: Bãi cổng chính B</p>
              <p className="cam-title">Chụp ảnh đội mũ</p>
              <p className="cam-hint">Đưa cả mũ vào vòng tròn</p>
              <div className="ring md-ring">
                <HelmetView />
              </div>
              <span className="tag">Đã thấy mũ</span>
              <i className="shutter abs" />
            </section>
          ) : null}
          <div className="status">
            <span>{clock}</span>
            <StatusIcons />
          </div>
          <i className="island">
            <i />
          </i>
          <i className="home" />
          <i className="glare" />
        </div>
      </div>
    </div>
  );
}

export function Phone({
  mode,
  portrait,
  data,
  clock,
}: {
  mode: PhoneMode;
  portrait: boolean;
  data: PhoneData;
  clock: string;
}) {
  return portrait ? (
    <Sheet mode={mode} data={data} />
  ) : (
    <Frame mode={mode} data={data} clock={clock} />
  );
}
