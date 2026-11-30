// Lớp chữ HTML đè trên cảnh 3D (story 14.4, AD-28): thanh trên (viên thuốc ở nhịp 0 và 6, thanh gọn ở các
// nhịp giữa), tiêu đề và câu phụ đã duyệt của từng đoạn đứng yên, bộ đếm nhịp. Độ hiện của từng khối ghi thẳng
// vào DOM mỗi khung (onFrame), không vẽ lại React; React chỉ vẽ lại khi đổi nhịp (bộ đếm, chấm tiến độ).
// Khối chữ đang ẩn được gắn `inert` để không nhận Tab, không nhận chuột.
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Vector3 } from "three";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { Tag } from "@/components/Tag";
import type { VehicleType } from "@/components/VehicleDot";
import {
  BEAT_NAMES,
  BOARD_TEXT,
  BRAND,
  CAMPUS_LABELS,
  HOLD_TEXT,
  NAV_TEXT as N,
  RIDE_CARDS,
  vehiclesLeft,
} from "@/copy/landing";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney } from "@/lib/format";
import { CAMPUS_CENTERS } from "@/map/campuses";
import { geoToScene } from "@/three/geo";
import {
  BEAT_COUNT,
  counterLabel,
  HOLDS,
  type HoldId,
  holdOpacity,
  ramp,
  smooth,
} from "@/three/landing/beats";
import { PILLAR_H } from "@/three/landing/Landmarks";
import { live, onFrame, useLanding } from "@/three/landing/store";
import { batteryAmount, lowVehicleOpacity } from "@/three/landing/story";
import { LandingMap } from "./LandingMap";
import { PhoneHud } from "./PhoneHud";
import { Showcase } from "./Showcase";

/** Vị trí khối chữ theo khung 1600 × 900 (ngang) và 900 × 1600 (dọc), lấy từ bản thử v4 đã duyệt. */
const POS: Partial<
  Record<HoldId, { x: number; y: number; px: number; py: number; right?: boolean }>
> = {
  "0": { x: 60, y: 150, px: 56, py: 168 },
  "1": { x: 60, y: 120, px: 56, py: 120 },
  "2a": { x: 60, y: 120, px: 56, py: 120 },
  "3": { x: 60, y: 96, px: 56, py: 120 },
  "4": { x: 60, y: 120, px: 56, py: 120 },
  "5b": { x: 60, y: 96, px: 56, py: 120 },
  "6": { x: 32, y: 112, px: 0, py: 0 },
};

/**
 * Lúc hiện nhãn mỗi Cơ sở (cùng cột mốc): N khi xe đã rời trường, B khi cột mốc B vào khung, A khi xe đạp lên
 * đường. Nhãn hiện sớm hơn thì nằm ở chân trời, đè lên chữ nhịp 5 trên màn dọc.
 */
const CHIP_IN: Record<string, readonly [number, number]> = {
  N: [0.866, 0.886],
  B: [0.895, 0.91],
  A: [0.922, 0.937],
};

/** Khoảng hiện của thẻ thời gian: [hiện từ, hiện đủ, tắt từ, tắt hẳn]. */
const RIDE_WINDOW = {
  scooter: [0.815, 0.83, 0.85, 0.862],
  ebike: [0.884, 0.896, 0.926, 0.936],
  bike: [0.93, 0.942, 0.95, 0.958],
} as const;

/** Tâm ba Cơ sở trong cảnh (m), để chiếu nhãn lên màn. */
const CHIP_POS = Object.fromEntries(
  (["A", "B", "N"] as const).map((k) => {
    const p = geoToScene(...CAMPUS_CENTERS[k]);
    return [k, [p.x, p.z] as [number, number]];
  }),
) as Record<"A" | "B" | "N", [number, number]>;

/** Màn mờ từ mép: ảnh canvas nhỏ (128 × 4 hoặc 4 × 128) kéo giãn, màu nền giảm dần theo các mốc. */
function scrimImage(dir: "l" | "r" | "t"): string {
  if (typeof document === "undefined") return "";
  const c = document.createElement("canvas");
  const long = 128;
  c.width = dir === "t" ? 4 : long;
  c.height = dir === "t" ? long : 4;
  const g = c.getContext("2d");
  if (!g) return "";
  const stops: [number, number][] =
    dir === "l"
      ? [
          [0, 0.82],
          [0.5, 0.52],
          [1, 0],
        ]
      : dir === "r"
        ? [
            [0, 0],
            [0.45, 0.5],
            [1, 0.82],
          ]
        : [
            [0, 0.94],
            [0.62, 0.88],
            [1, 0],
          ];
  const grad =
    dir === "t" ? g.createLinearGradient(0, 0, 0, long) : g.createLinearGradient(0, 0, long, 0);
  for (const [t, a] of stops) grad.addColorStop(t, `rgba(236,235,230,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  return `url(${c.toDataURL()})`;
}

export type OverlayActions = {
  /** Bay liền một cú tới nhịp 6. */
  toMap: () => void;
  /** Cuộn tới nhịp b. */
  toBeat: (b: number) => void;
};

/** Dữ liệu bảng nhịp 6: bãi Cơ sở N kèm số xe sẵn sàng, giá sinh viên theo Loại xe (API công khai). */
export type Board = {
  bays: { name: string; available: number }[];
  prices: { type: VehicleType; unlock: number; perMinute: number; perKm: number }[];
};

export function Overlay({
  vehicles,
  board,
  actions,
}: {
  vehicles: number | null;
  board: Board | null;
  actions: OverlayActions;
}) {
  const beat = useLanding((s) => s.beat);
  const portrait = useLanding((s) => s.portrait);
  const reduced = useLanding((s) => s.reduced);
  const root = useRef<HTMLDivElement>(null);
  const scrims = useRef<{ l: string; r: string; t: string } | null>(null);
  scrims.current ??= { l: scrimImage("l"), r: scrimImage("r"), t: scrimImage("t") };

  useEffect(() => {
    document.documentElement.classList.toggle("is-portrait", portrait);
    return () => document.documentElement.classList.remove("is-portrait");
  }, [portrait]);

  // Mỗi khung: độ hiện của từng khối chữ, thanh trên hai dạng.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const blocks = [...el.querySelectorAll<HTMLElement>("[data-hold]")];
    const pill = el.querySelector<HTMLElement>("[data-bar='pill']");
    const chips = [...el.querySelectorAll<HTMLElement>("[data-campus]")];
    const rides = [...el.querySelectorAll<HTMLElement>("[data-ride]")];
    const batts = [...el.querySelectorAll<HTMLElement>("[data-batt]")];
    // Bề rộng thẻ thời gian (đo một lần mỗi cỡ màn, để không đo lại bố cục mỗi khung).
    const cardW = new Map<HTMLElement, number>();
    let lastW = 0;
    const v = new Vector3();
    const compact = el.querySelector<HTMLElement>("[data-bar='compact']");
    const state = new Map<HTMLElement, boolean>();
    const show = (node: HTMLElement, o: number) => {
      node.style.opacity = o.toFixed(3);
      const on = o > 0.6;
      node.style.visibility = o > 0.002 ? "visible" : "hidden";
      if (state.get(node) !== on) {
        state.set(node, on);
        node.toggleAttribute("inert", !on);
      }
      return o;
    };
    return onFrame(() => {
      const u = live.u;
      for (const b of blocks) {
        const o = show(b, holdOpacity(b.dataset.hold as HoldId, u));
        b.style.setProperty("--rise", `${((1 - o) * 14).toFixed(1)}px`);
      }
      // Hai dạng thanh trên không chồng nhau: dạng này tắt hẳn rồi dạng kia mới hiện.
      const p = Math.max(1 - smooth(ramp(u, 0.04, 0.09)), smooth(ramp(u, 0.94, 0.97)));
      // Khổ ngang: thanh điều hướng viên thuốc giữ suốt các cảnh (người làm đồ án yêu cầu 30/11, để thao tác
      // tiện). Khổ dọc không đủ chỗ cho năm liên kết nên vẫn đổi sang thanh gọn ở các nhịp giữa.
      // Bệ trưng bày nhịp 0 mờ cùng khối chữ nhịp 0 (khung chỉ gắn ở nhịp 0 nên tìm lại mỗi khung).
      const showcase = el.querySelector<HTMLElement>(".showcase");
      if (showcase) showcase.style.opacity = holdOpacity("0", u).toFixed(3);
      const wide = live.w >= live.h;
      if (pill) show(pill, wide ? 1 : smooth(ramp(p, 0.5, 1)));
      if (compact) show(compact, wide ? 0 : smooth(ramp(1 - p, 0.5, 1)));
      // Nhãn ba Cơ sở: chiếu tâm Cơ sở lên màn, chỉ hiện ở tầm thành phố.
      const cam = live.camera;
      for (const chip of chips) {
        const k = chip.dataset.campus as keyof typeof CHIP_POS;
        const c = CHIP_POS[k];
        const [c0, c1] = CHIP_IN[k] ?? [0.86, 0.9];
        const cop = smooth(ramp(u, c0, c1));
        if (!cam || cop < 0.002 || !c) {
          chip.style.visibility = "hidden";
          continue;
        }
        v.set(c[0], PILLAR_H + 26, c[1]).project(cam);
        const py = ((1 - v.y) / 2) * live.h;
        // Không chui dưới thanh trên (đáy khoảng 100 px; nhãn vẽ phía trên điểm neo khoảng 44 px), khổ dọc không đè khối chữ (khoảng 40% trên); lớp bản đồ
        // thật đã hiện (u ≥ 0,985) thì nhường cho ghim P và chấm xe.
        const blocked = py < 150 || (live.h > live.w && py < live.h * 0.4) || u >= 0.985;
        const onScreen = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && !blocked;
        chip.style.visibility = onScreen ? "visible" : "hidden";
        chip.style.opacity = cop.toFixed(3);
        chip.style.transform = `translate(${((v.x + 1) / 2) * live.w}px, ${((1 - v.y) / 2) * live.h}px)`;
      }
      // Thẻ pin nhịp 1: số thật trên từng scooter; thẻ đỏ của xe pin yếu mờ cùng xe khi app ẩn nó.
      const ba = batteryAmount(u);
      batts.forEach((chip, i) => {
        const t = live.battery[i];
        if (!cam || !t || ba < 0.002) {
          chip.style.visibility = "hidden";
          return;
        }
        if (chip.dataset.pct !== String(t.pct)) {
          chip.dataset.pct = String(t.pct);
          chip.textContent = `${t.pct}%`;
          chip.classList.toggle("low", t.low);
        }
        const o = ba * (t.low ? (lowVehicleOpacity(u) - 0.22) / 0.78 : 1);
        v.set(t.x, t.y, t.z).project(cam);
        // Màn dọc: chữ chiếm khoảng 36% trên của khung; thẻ rơi vào đó thì ẩn cho khỏi đè câu phụ.
        const underText = live.h > live.w && (1 - v.y) / 2 < 0.38;
        const onScreen = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && !underText;
        chip.style.visibility = onScreen && o > 0.01 ? "visible" : "hidden";
        chip.style.opacity = o.toFixed(3);
        chip.style.transform = `translate(${((v.x + 1) / 2) * live.w}px, ${((1 - v.y) / 2) * live.h}px)`;
      });
      // Thẻ thời gian cạnh xe: scooter ở Cơ sở N (5a), xe đạp điện trên tuyến N → B, xe đạp trên tuyến B → A.
      if (live.w !== lastW) {
        cardW.clear();
        lastW = live.w;
      }
      for (const card of rides) {
        const kind = card.dataset.ride as keyof typeof RIDE_WINDOW;
        const [a0, a1, b0, b1] = RIDE_WINDOW[kind];
        const o = smooth(ramp(u, a0, a1)) * (1 - smooth(ramp(u, b0, b1)));
        const at = kind === "scooter" ? CHIP_POS.N : live.riders[kind];
        if (!cam || o < 0.002 || !at) {
          card.style.visibility = "hidden";
          continue;
        }
        v.set(at[0], kind === "scooter" ? 30 : 60, at[1]).project(cam);
        const onScreen = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
        card.style.visibility = onScreen ? "visible" : "hidden";
        card.style.opacity = o.toFixed(3);
        // Thẻ nằm bên phải xe; màn hẹp thì đẩy vào trong để không tràn mép phải (lề 16 px).
        let cw = cardW.get(card) ?? 0;
        if (!cw) {
          cw = card.offsetWidth;
          if (cw) cardW.set(card, cw);
        }
        const x = Math.min(((v.x + 1) / 2) * live.w, live.w - cw - 18 - 16);
        card.style.transform = `translate(${x}px, ${((1 - v.y) / 2) * live.h}px)`;
      }
    });
  }, []);

  const s = scrims.current;
  const block = (id: HoldId, children: React.ReactNode, scrim: "l" | "r" | null = "l") => {
    const pos = POS[id];
    if (!pos) return null;
    const style = {
      "--x": pos.x,
      "--y": pos.y,
      "--px": pos.px,
      "--py": pos.py,
    } as React.CSSProperties;
    const img = portrait ? s.t : scrim === "r" ? s.r : s.l;
    return (
      <section
        key={id}
        data-hold={id}
        className={pos.right ? "blk right" : "blk"}
        aria-label={BEAT_NAMES[HOLDS.find((h) => h.id === id)?.beat ?? 0]}
      >
        {scrim ? (
          <div aria-hidden className={`scrim ${scrim}`} style={{ backgroundImage: img }} />
        ) : null}
        <div className="col" style={style}>
          {children}
        </div>
      </section>
    );
  };
  const text = (id: HoldId) => HOLD_TEXT[id];

  return (
    <div ref={root}>
      {/* Thanh trên dạng viên thuốc (nhịp 0 và 6). */}
      <header data-bar="pill" className="bar">
        <Link to="/" className="brand" aria-label={BRAND}>
          <BrandMark />
          <span className="label">{BRAND}</span>
        </Link>
        <nav className="pill" aria-label={N.navLabel}>
          <button
            type="button"
            className={beat >= 1 && beat <= 5 ? "on" : undefined}
            aria-current={beat >= 1 && beat <= 5 ? "true" : undefined}
            onClick={() => actions.toBeat(1)}
          >
            {N.howTo}
          </button>
          <button
            type="button"
            className={beat === 6 ? "on" : undefined}
            aria-current={beat === 6 ? "true" : undefined}
            onClick={actions.toMap}
          >
            {N.map}
          </button>
          <button type="button" onClick={actions.toMap}>
            {N.prices}
          </button>
          <button type="button" onClick={actions.toMap}>
            {N.help}
          </button>
          <Link to="/app">{N.signUp}</Link>
        </nav>
        <Button asChild className="md:min-h-12 md:px-6">
          <Link to="/app">{N.signIn}</Link>
        </Button>
      </header>
      {/* Thanh gọn (các nhịp giữa): tên dịch vụ, bảy chấm tiến độ, "Xem bản đồ xe". */}
      <header data-bar="compact" className="bar">
        <Link to="/" className="brand" aria-label={BRAND}>
          <BrandMark />
          <span className="label">{BRAND}</span>
        </Link>
        {/* Như thanh điều hướng của Design: viên thuốc trắng 48px (bảy chấm tiến độ) và nút đen đặc bo 8px. */}
        <div className="dots" role="img" aria-label={`${counterLabel(beat)} · ${BEAT_NAMES[beat]}`}>
          {Array.from({ length: BEAT_COUNT }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: bảy chấm cố định theo thứ tự nhịp
            <i key={i} className={i <= beat ? "on" : undefined} />
          ))}
        </div>
        <Button onClick={actions.toMap}>{N.viewMap}</Button>
      </header>

      {block(
        "0",
        <>
          {vehicles !== null ? (
            <Tag dot className="mb-6">
              {vehiclesLeft(vehicles)}
            </Tag>
          ) : null}
          <DisplayText as="h1" text={text("0").headline ?? ""} className="disp t0" />
          <p className="sub">{text("0").lede}</p>
          <div className="cta">
            <Button className="md:min-h-12 md:px-6" onClick={actions.toMap}>
              {N.viewMap}
            </Button>
            <Button asChild variant="ghost" className="md:min-h-12 md:px-6">
              <Link to="/app">{N.signIn}</Link>
            </Button>
          </div>
        </>,
        null,
      )}
      {beat === 0 && !portrait && board?.prices.length ? (
        <Showcase prices={board.prices} reduced={reduced} />
      ) : null}
      {(["1", "2a", "3", "4", "5b"] as const).map((id) =>
        block(
          id,
          <>
            <DisplayText as="h2" text={text(id).headline ?? ""} className="disp tn" />
            <p className="sub">{text(id).lede}</p>
          </>,
          "l",
        ),
      )}
      {block(
        "6",
        <div className="board">
          <DisplayText as="h2" text={text("6").headline ?? ""} className="disp t6" />
          <p className="lede6">{text("6").lede}</p>
          {board?.bays.length ? (
            <ul className="bays" aria-label={BOARD_TEXT.baysLabel}>
              {board.bays.map((b) => (
                <li key={b.name}>
                  <span className={b.available === 0 ? "pin zero" : "pin"}>
                    <b aria-hidden>P</b>
                    {b.available}
                    <span className="sr-only"> {BOARD_TEXT.vehicles}</span>
                  </span>
                  <span>{b.name}</span>
                  {b.available === 0 ? <span className="empty">{BOARD_TEXT.empty}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {board?.prices.length ? (
            <table className="prices">
              <caption>{BOARD_TEXT.pricesCaption}</caption>
              <thead>
                <tr>
                  <th scope="col">{BOARD_TEXT.type}</th>
                  <th scope="col">{BOARD_TEXT.unlock}</th>
                  <th scope="col">{BOARD_TEXT.perMinute}</th>
                  <th scope="col">{BOARD_TEXT.perKm}</th>
                </tr>
              </thead>
              <tbody>
                {board.prices.map((p) => (
                  <tr key={p.type}>
                    <th scope="row">
                      <span className="type">
                        <i data-type={p.type} aria-hidden />
                        {VEHICLE_TYPE_TEXT[p.type]}
                      </span>
                    </th>
                    <td>{formatMoney(p.unlock)}</td>
                    <td>{formatMoney(p.perMinute)}</td>
                    <td>{formatMoney(p.perKm)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <div className="cta">
            <Button asChild className="w-full md:min-h-12">
              <Link to="/app/dang-nhap">{N.rentSignIn}</Link>
            </Button>
          </div>
        </div>,
        null,
      )}

      <PhoneHud />
      {beat >= 5 ? <LandingMap /> : null}
      {/* Thẻ pin trên từng scooter ở nhịp 1 (số và vị trí đặt mỗi khung từ cảnh). */}
      <div aria-hidden className="chips">
        {Array.from({ length: 8 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: tám ô thẻ cố định, nội dung ghi mỗi khung
          <span key={i} data-batt={i} className="batt" />
        ))}
      </div>
      {/* Thẻ thời gian cạnh xe ở nhịp 5 (vị trí đặt mỗi khung theo xe và máy quay). */}
      <div aria-hidden className="chips">
        {(Object.keys(RIDE_CARDS) as (keyof typeof RIDE_CARDS)[]).map((k) => (
          <span key={k} data-ride={k} className="ride">
            <i data-type={k} />
            {RIDE_CARDS[k]}
          </span>
        ))}
      </div>
      {/* Nhãn ba Cơ sở trên đỉnh cột mốc (vị trí đặt mỗi khung theo máy quay). */}
      <div aria-hidden className="chips">
        {(Object.keys(CAMPUS_LABELS) as (keyof typeof CAMPUS_LABELS)[]).map((k) => (
          <span key={k} data-campus={k} className="chip">
            <i />
            {CAMPUS_LABELS[k]}
          </span>
        ))}
      </div>

      {/* Bộ đếm nhịp chỉ cho trình đọc màn hình (người làm đồ án bỏ thanh tiến trình 29/11; chấm tiến độ ở thanh
          trên). */}
      <span data-count className="sr-only" aria-live="polite">
        {counterLabel(beat)} · {BEAT_NAMES[beat]}
      </span>
    </div>
  );
}
