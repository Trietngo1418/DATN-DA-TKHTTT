// Lớp chữ của trang mở đầu mới (story 14.13): khối chữ từng chương, nút, điện thoại nổi và thẻ neo trên cảnh (nhãn
// bãi, thẻ pin, nhãn cú cẩu). Bố cục theo bản thử cổng b (`dev/thu/ThuChuong.tsx`) và landing.css; độ hiện của mỗi
// khối ghi thẳng vào DOM mỗi khung theo `live.u`, không render lại React. Chữ chỉ lấy từ `copy/modau.ts`.
import "../landing/landing.css";
import "./copy.css";
import { useFrame, useThree } from "@react-three/fiber";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Vector3 } from "three";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { Tag } from "@/components/Tag";
import { NAV_TEXT } from "@/copy/landing";
import { chapterText, closeCard, estimateCard, MODAU_TEXT, type ModauNumbers } from "@/copy/modau";
import { live } from "@/three/modau/live";
import { along, BIKE_PATH, BRAKE_T, EBIKE_PATH, RIDE6_T, riderT } from "@/three/modau/sabanGeo";
import {
  blockOpacity,
  CARD_AT,
  LOCK_AT,
  nearestStop,
  PHOTO_FROM,
  PHOTO_OK,
  photoShift,
  RIDE_COPY_FROM,
  rowAt,
  STOPS,
  type StopId,
  stopIndex,
  stopOpacity,
  UNLOCKED_AT,
  UNLOCKING_AT,
} from "@/three/modau/story";
import { GD_HERO_SLOT, gdSlot, KTX_ROW } from "@/three/modau/Vehicles";
import { LECH_3_7 } from "../../../../tools/models/src/campus/plan";
import { ktxToScene } from "../../../../tools/models/src/ktx/place";
import { Level, Phone, type PhoneData, type PhoneMode, Tick, vehicleImage } from "./Phone";

/* ---------- thẻ neo trên cảnh ---------- */

type V3 = [number, number, number];
type Anchor = {
  id: StopId;
  at: V3;
  /** Điểm neo đi theo tiến độ (nhãn bám xe đạp điện trên sa bàn). */
  track?: (u: number) => V3;
  kind: "place" | "batt" | "low" | "label" | "time" | "card";
  text: string;
  /** Chương 1: thứ tự của xe trong hàng (soi tới thì thẻ đổi), mức pin và xe pin yếu. */
  row?: number;
  pct?: number;
  low?: boolean;
  /** Dòng phụ của thẻ (thẻ ước tính, thẻ chốt). */
  lines?: string[];
  /** Độ dời thẻ khỏi chấm neo (px), cuống chéo nối chấm với góc thẻ. */
  lead?: [number, number];
  /** Chỉ khổ ngang (nhãn "Phanh gấp"). */
  wideOnly?: boolean;
};

/** Điểm trên sa bàn ở độ cao `y` (m) trên mặt đất. */
function onTable([x, z]: [number, number], y: number): V3 {
  return [x, y, z];
}

/** Thẻ neo chương 6 theo bản thử `6c`, `6c-bay`, `6c-b` (độ cao như bản thử, đo từ mặt sa bàn). */
function tableAnchors(n: ModauNumbers): Anchor[] {
  const est = estimateCard(n);
  const close = closeCard(n);
  const start = along(EBIKE_PATH, 0).p;
  const mid = along(EBIKE_PATH, 0.52).p;
  const end = along(EBIKE_PATH, 1).p;
  const brake = along(EBIKE_PATH, BRAKE_T).p;
  const bikeMid = along(BIKE_PATH, 0.5).p;
  return [
    { id: "6", at: onTable(start, 40), kind: "card", text: est.title, lines: est.lines },
    { id: "6", at: [-256, 40, 75], kind: "place", text: MODAU_TEXT.campus("N") },
    { id: "6", at: onTable([3014, -6079], 120), kind: "place", text: MODAU_TEXT.campus("B") },
    { id: "6", at: onTable(mid, 30), kind: "time", text: MODAU_TEXT.ebikeTime },
    {
      id: "6r",
      at: onTable(along(EBIKE_PATH, RIDE6_T[0]).p, 2.5),
      track: (u) => onTable(along(EBIKE_PATH, riderT(u)).p, 2.5),
      kind: "time",
      text: MODAU_TEXT.ebikeTime,
    },
    {
      id: "6b",
      at: onTable(end, 30),
      kind: "card",
      text: close.title,
      lines: close.lines,
      lead: [70, 40],
    },
    { id: "6b", at: onTable([3014, -6079], 82), kind: "place", text: MODAU_TEXT.campus("B") },
    { id: "6b", at: onTable([5946, -8521], 60), kind: "place", text: MODAU_TEXT.campus("A") },
    { id: "6b", at: onTable(bikeMid, 8), kind: "time", text: MODAU_TEXT.bikeTime },
    { id: "6b", at: onTable(brake, 12), kind: "time", text: MODAU_TEXT.brake, wideOnly: true },
  ];
}

/** Điểm trong ô đỗ thứ `slot`, cách tâm ô `ahead` m về phía đầu xe, cao `y` m. */
const inSlot = (slot: number, ahead: number, y: number): V3 =>
  ktxToScene(56 - ahead, 0.07 + y, 27.9 + 0.78 * (slot + 0.5));

function anchors(n: ModauNumbers): Anchor[] {
  const out: Anchor[] = [
    // Nhãn bãi neo trên biển P có thật ở mép bãi (chương 0).
    { id: "0", at: ktxToScene(56.4, 3.1, 40.8), kind: "place", text: MODAU_TEXT.ktxBay(n.ktxBay) },
    // Nhãn duy nhất của cú cẩu, trên vạch làn scooter ở đầu cầu (khung cũ của bản thử, dời theo story 3.7).
    {
      id: "5c",
      at: [-41 + LECH_3_7[0], 10, 236 + LECH_3_7[1]],
      kind: "label",
      text: MODAU_TEXT.craneLabel,
    },
  ];
  // Chương 1: thẻ pin cùng một độ cao ngay trên ghi đông; xe đạp không có pin, chỉ có dấu kiểm. Câu "Pin yếu" nằm
  // trên mặt sân trước đầu N-03, không chen giữa các thẻ pin.
  KTX_ROW.forEach((r, row) => {
    out.push({
      id: "1",
      at: r.pct === undefined ? inSlot(r.slot, 0.7, 1.08) : inSlot(r.slot, 0, 1.26),
      kind: "batt",
      text: r.pct === undefined ? "" : MODAU_TEXT.batteryPct(r.pct),
      row,
      pct: r.pct,
      low: r.low,
    });
    if (r.low) {
      out.push({
        id: "1",
        at: inSlot(r.slot, 0.82, 0),
        kind: "low",
        text: MODAU_TEXT.lowBattery,
        row,
      });
    }
  });
  return [...out, ...tableAnchors(n)];
}

/** Nút DOM của thẻ neo, chiếu lên màn trong khung vẽ (`AnchorProjector`). */
const anchorNodes: {
  el: HTMLElement;
  at: Vector3;
  id: StopId;
  track?: (u: number) => V3;
  /** Khoảng hở thêm với khối chữ (px): thẻ pin có dấu kiểm nhô lên trên góc. */
  gap: number;
}[] = [];

/** Chỗ N-05 trên màn (px) khi đã đỗ ở ô trả xe: điện thoại dời tới đó lúc chụp ảnh trả xe (`AnchorProjector` ghi). */
export const n05Screen = { x: 0, y: 0, ok: false };
const N05_PARK = (() => {
  const [x, , z] = gdSlot(GD_HERO_SLOT).at;
  return new Vector3(x, 0.95, z);
})();

/** Chiếu thẻ neo lên màn mỗi khung: kẹp vào khung, tránh nhau và tránh khối chữ (như bản thử). Đặt trong Canvas. */
export function AnchorProjector() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    if (photoShift(live.u) > 0.001) {
      v.copy(N05_PARK).project(camera);
      n05Screen.x = ((v.x + 1) / 2) * size.width;
      n05Screen.y = ((1 - v.y) / 2) * size.height;
      n05Screen.ok = v.z < 1;
    }
    // Đọc vị trí chữ (ép trình duyệt tính lại bố cục) chỉ khi có thẻ neo đang hiện.
    const any = anchorNodes.some((a) => stopOpacity(a.id, live.u) * live.fade > 0.01);
    if (!any) {
      for (const a of anchorNodes) {
        if (a.el.style.visibility !== "hidden") a.el.style.visibility = "hidden";
      }
      return;
    }
    const placed: DOMRect[] = [];
    const copy = [
      ...document.querySelectorAll<HTMLElement>(".md-copy .blk[data-on='1'] :is(.disp, p.sub)"),
    ].map((e) => e.getBoundingClientRect());
    for (const a of anchorNodes) {
      const el = a.el;
      const op = stopOpacity(a.id, live.u) * live.fade;
      if (a.track && op > 0.01) a.at.set(...a.track(live.u));
      v.copy(a.at).project(camera);
      const on = op > 0.01 && v.z < 1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02;
      el.style.visibility = on ? "visible" : "hidden";
      el.style.opacity = String(op);
      if (!on) continue;
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      el.style.transform = `translate(${x}px, ${y}px)`;
      const r = el.getBoundingClientRect();
      let dx = 0;
      if (r.right > size.width - 12) dx = size.width - 12 - r.right;
      if (r.left + dx < 12) dx = 12 - r.left;
      // Chỗ đặt: thử đứng yên, rồi sát trên hay sát dưới từng vật cản (thẻ đã đặt, khối chữ), chọn chỗ dời ít nhất
      // không chạm vật cản nào và không chui dưới thanh trên. Dời một lượt rồi thôi (soát 15/12) thì thẻ né thẻ này
      // lại đè thẻ kia.
      const obstacles = [
        ...placed,
        ...copy.map((c) => new DOMRect(c.x, c.y, c.width, c.height + a.gap)),
      ];
      const left = r.left + dx;
      const free = (d: number) =>
        r.top + d >= 96 &&
        r.bottom + d <= size.height - 12 &&
        !obstacles.some(
          (q) =>
            left < q.right &&
            left + r.width > q.left &&
            r.top + d < q.bottom &&
            r.bottom + d > q.top,
        );
      const tries = [0, 96 - r.top];
      for (const q of obstacles) tries.push(q.top - r.bottom - 6, q.bottom - r.top + 6);
      tries.sort((p, q) => Math.abs(p) - Math.abs(q));
      const dy = tries.find(free) ?? Math.max(0, 96 - r.top);
      if (dx || dy) el.style.transform = `translate(${x + dx}px, ${y + dy}px)`;
      placed.push(new DOMRect(r.left + dx, r.top + dy, r.width, r.height));
    }
  });
  return null;
}

function Anchors({ n }: { n: ModauNumbers }) {
  const list = useMemo(() => anchors(n), [n]);
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    anchorNodes.length = 0;
    list.forEach((a, i) => {
      const el = refs.current[i];
      if (el)
        anchorNodes.push({
          el,
          at: new Vector3(...a.at),
          id: a.id,
          track: a.track,
          gap: a.kind === "batt" ? 14 : 0,
        });
    });
    return () => {
      anchorNodes.length = 0;
    };
  }, [list]);
  return (
    <div aria-hidden className="chips">
      {list.map((a, i) => (
        <span
          key={`${a.id}-${a.row ?? ""}-${a.kind}-${a.text}`}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={`md-${a.kind}${a.wideOnly ? " md-wide-only" : ""}`}
          data-low={a.low ? "1" : undefined}
          data-row={a.row}
          style={
            a.lead
              ? ({
                  "--lx": `${a.lead[0]}px`,
                  "--ly": `${a.lead[1]}px`,
                  "--sw": `${Math.hypot(18 + a.lead[0], 14 + a.lead[1])}px`,
                  "--sa": `${(-Math.atan2(14 + a.lead[1], 18 + a.lead[0]) * 180) / Math.PI}deg`,
                } as CSSProperties)
              : a.row === undefined
                ? undefined
                : ({ "--row": a.row } as CSSProperties)
          }
        >
          {a.kind === "card" ? (
            <>
              <b>{a.text}</b>
              {(a.lines ?? []).map((l) => (
                <em key={l}>{l}</em>
              ))}
            </>
          ) : a.kind === "batt" ? (
            <>
              {a.pct === undefined ? null : (
                <>
                  <b>{a.text}</b>
                  <Level pct={a.pct} min={n.lowBatteryPct} />
                </>
              )}
              {a.low ? null : <Tick />}
            </>
          ) : (
            a.text
          )}
        </span>
      ))}
    </div>
  );
}

/* ---------- khối chữ ---------- */

/** Màn mờ màu nền từ mép (ảnh canvas nhỏ kéo giãn), như bản thử: ngang là một quầng sáng quanh
 * khối chữ góc trên trái (chữ đọc rõ trên cây, trên ảnh vệ tinh), phần còn lại của cảnh giữ nguyên màu. */
function scrimImage(vertical: boolean): string {
  const c = document.createElement("canvas");
  c.width = vertical ? 4 : 128;
  c.height = 128;
  const g = c.getContext("2d");
  if (!g) return "";
  let grad: CanvasGradient;
  if (vertical) grad = g.createLinearGradient(0, 0, 0, 128);
  else {
    g.setTransform(1, 0, 0, 1.15, 0, 0);
    grad = g.createRadialGradient(22, 30, 0, 22, 30, 88);
  }
  const stops: [number, number][] = vertical
    ? [
        [0, 0.94],
        [0.62, 0.86],
        [1, 0],
      ]
    : [
        [0, 0.86],
        [0.34, 0.74],
        [0.62, 0.34],
        [0.84, 0.08],
        [1, 0],
      ];
  for (const [t, a] of stops) grad.addColorStop(t, `rgba(236,235,230,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  return `url(${c.toDataURL()})`;
}

/** Mặt nạ mờ dần xuống dưới (đặc tới 84%, hết câu phụ, rồi trong dần): màn mờ chương 1 chỉ phủ vùng chữ, hàng xe ở nửa dưới
 * giữ nguyên màu. Ảnh canvas nhỏ kéo giãn như màn mờ, không dùng gradient CSS. */
function fadeDownMask(): string {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const g = c.getContext("2d");
  if (!g) return "";
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(0.84, "rgba(0,0,0,1)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  return `url(${c.toDataURL()})`;
}

/** Chương có khối chữ ở lớp này (14.13–14.14); chương 6–7 dựng ở 14.15. */
/** Khối chữ từng đoạn dừng. `head`: chỉ tiêu đề (đỉnh cú cẩu: khung đã duyệt không có câu phụ). `until`: tiêu đề
 * đứng yên qua các đoạn dừng sau của cùng chương (chương 6: bay theo xe, tới B), câu phụ chỉ ở đoạn dừng đầu.
 * Chương 7 có bảng riêng trên bản đồ (`ModauMap`). */
const BLOCKS: readonly {
  id: StopId;
  ch: number;
  scrimTop?: number;
  head?: boolean;
  until?: StopId;
}[] = [
  { id: "0", ch: 0 },
  { id: "1", ch: 1, scrimTop: 0.56 },
  { id: "2", ch: 2 },
  { id: "3", ch: 3 },
  { id: "4", ch: 4 },
  { id: "5", ch: 5 },
  { id: "5c", ch: 5, head: true },
  { id: "6", ch: 6, until: "6b" },
];

/** Khổ dọc: thẻ ước tính, thẻ chốt chương 6 ở thẻ đáy. */
const SHEETS: readonly {
  id: StopId;
  card: (n: ModauNumbers) => { title: string; lines: string[] };
}[] = [
  { id: "6", card: estimateCard },
  { id: "6b", card: closeCard },
];

const FLY_MS = 620;
/**
 * Chương 1: thẻ ảnh của xe vừa soi xong bay từ chỗ xe đỗ vào đúng dòng của nó trên điện thoại. Xe pin yếu không có thẻ
 * nào bay đi, nên nhìn là hiểu vì sao app thiếu nó.
 */
function flyToPhone(root: HTMLElement, row: number) {
  const r = KTX_ROW[row];
  if (!r || r.low) return;
  const from = root.querySelector(`.md-batt[data-row="${row}"]`)?.getBoundingClientRect();
  const to = root.querySelector(`.md-list li[data-row="${row}"]`)?.getBoundingClientRect();
  if (!from || !to || !to.width) return;
  const el = document.createElement("span");
  el.className = "md-fly";
  const img = document.createElement("img");
  img.src = vehicleImage(r.type);
  img.alt = "";
  const code = document.createElement("b");
  code.textContent = r.code;
  el.append(img, code);
  root.append(el);
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  const x1 = to.left + to.width * 0.24;
  const y1 = to.top + to.height / 2;
  const at = (x: number, y: number, k: number) =>
    `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${k})`;
  // Vồng lên giữa đường: thẻ rời khỏi đầu xe trước rồi mới lao vào màn.
  const lift = Math.min(y0, y1) - 70;
  el.animate(
    [
      { transform: at(x0, y0, 0.5), opacity: 0 },
      { transform: at(x0, y0 - 34, 1.08), opacity: 1, offset: 0.24, easing: "ease-in-out" },
      { transform: at((x0 + x1) / 2, (lift + (y0 + y1) / 2) / 2, 1), opacity: 1, offset: 0.62 },
      { transform: at(x1, y1, 0.72), opacity: 1, offset: 0.94 },
      { transform: at(x1, y1, 0.7), opacity: 0 },
    ],
    { duration: FLY_MS, easing: "ease-out" },
  ).onfinish = () => el.remove();
}

/** Độ hiện của khối chữ trải từ đoạn dừng `a` tới hết đoạn dừng `b`. */
function spanOpacity(a: StopId, b: StopId, u: number): number {
  const sa = STOPS[stopIndex(a)];
  const sb = STOPS[stopIndex(b)];
  if (u <= sa.b) return stopOpacity(a, u);
  if (u >= sb.a) return stopOpacity(b, u);
  return 1;
}

/** Điện thoại hiện suốt từ chương 1 tới hết chương 5, chỉ đổi màn (kịch bản 1 → 2): mờ vào ở chương 1, mờ ra
 * sau chương 5. */
const PHONE_IN = stopIndex("1");
const PHONE_OUT = stopIndex("5");
function phoneOpacity(u: number): number {
  if (u < STOPS[PHONE_IN].a) return blockOpacity("1", u);
  if (u > STOPS[PHONE_OUT].b) return blockOpacity("5", u);
  return 1;
}

/** Màn điện thoại theo tiến độ: chuyến đang chạy từ lúc N-05 lăn bánh tới khi vào bãi, chụp ảnh trả xe, rồi màn của
 * đoạn dừng gần nhất. */
function phoneModeAt(u: number): PhoneMode | undefined {
  if (u >= RIDE_COPY_FROM && u < PHOTO_FROM) return "trip";
  if (u >= UNLOCKED_AT && u < RIDE_COPY_FROM) return "unlocked";
  if (u >= UNLOCKING_AT && u < RIDE_COPY_FROM) return "unlocking";
  if (u >= PHOTO_FROM && u < LOCK_AT) return "photo";
  if (u < CARD_AT) return "list";
  return PHONE_AT[STOPS[nearestStop(u)].id];
}

/** Cách nhau giữa hai xe liên tiếp của lượt soi pin (ms). */
const ROW_STEP_MS = 240;

/**
 * Các màn điện thoại lật nhanh một lượt ở độ mờ gần bằng không trong lúc người xem còn ở cảnh mở trang: trình duyệt vẽ
 * lần đầu mỗi màn (bóng, viền, ảnh) mất chừng 0,1 giây, để tới giữa lúc cuộn thì phim khựng.
 */
const REHEARSE: readonly PhoneMode[] = [
  "list",
  "card",
  "code",
  "unlocking",
  "unlocked",
  "trip",
  "photo",
  "ended",
  "helmet",
];
const REHEARSE_AFTER_MS = 1800;
const REHEARSE_STEP_MS = 180;

const PHONE_AT: Partial<Record<StopId, PhoneMode>> = {
  "1": "card",
  "2": "code",
  "3": "trip",
  "4": "ended",
  "5": "helmet",
};

export function Chapters({
  numbers,
  phone,
  portrait,
  onViewMap,
  signInHref,
}: {
  numbers: ModauNumbers;
  phone: PhoneData;
  portrait: boolean;
  onViewMap: () => void;
  signInHref: string;
}) {
  const blocks = useRef<(HTMLElement | null)[]>([]);
  const phoneBox = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const sheets = useRef<(HTMLDivElement | null)[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<PhoneMode | null>(null);
  const bgH = useMemo(() => scrimImage(false), []);
  const bgV = useMemo(() => scrimImage(true), []);
  const fade = useMemo(() => fadeDownMask(), []);

  useEffect(() => {
    let raf = 0;
    let stepped = 0;
    const born = performance.now();
    const tick = (now: number) => {
      const u = live.u;
      // Soi pin từng xe một: cuộn nhanh thì các xe vẫn lần lượt, không đổi cùng lúc. Chương 1 chưa hiện hay đã qua
      // thì về thẳng kết quả.
      const goal = rowAt(u);
      const jump = live.reduced || stopOpacity("1", u) < 0.01;
      if (live.row !== goal && (jump || now - stepped > ROW_STEP_MS)) {
        if (!jump && goal > live.row && root.current) flyToPhone(root.current, live.row);
        live.row = jump ? goal : live.row + Math.sign(goal - live.row);
        stepped = now;
      }
      if (root.current && root.current.dataset.seen !== String(live.row)) {
        root.current.dataset.seen = String(live.row);
        root.current.style.setProperty("--seen", String(live.row));
      }
      BLOCKS.forEach((b, i) => {
        const el = blocks.current[i];
        if (!el) return;
        const op = (b.until ? spanOpacity(b.id, b.until, u) : blockOpacity(b.id, u)) * live.fade;
        if (b.until) {
          const sub = el.querySelector<HTMLElement>("p.sub");
          if (sub) sub.style.opacity = String(op > 0 ? (stopOpacity(b.id, u) * live.fade) / op : 0);
        }
        el.style.opacity = String(op);
        el.style.visibility = op > 0.01 ? "visible" : "hidden";
        el.dataset.on = op > 0.5 ? "1" : "0";
        // Chữ nhích lên khi hiện, như trang `/`.
        el.style.setProperty("--rise", `${(1 - op) * 14}px`);
      });
      SHEETS.forEach((sh, i) => {
        const el = sheets.current[i];
        if (!el) return;
        const op = stopOpacity(sh.id, u) * live.fade;
        el.style.opacity = String(op);
        el.style.visibility = op > 0.01 ? "visible" : "hidden";
        el.style.transform = `translateY(${(1 - op) * 40}px)`;
      });
      if (dock.current) {
        const op = stopOpacity("0", u) * live.fade;
        dock.current.style.opacity = String(op);
        dock.current.style.visibility = op > 0.01 ? "visible" : "hidden";
      }
      // Điện thoại: hiện ở chương 1–5, trượt vào từ mép phải lúc rời chương 0.
      const op = phoneOpacity(u) * live.fade;
      const next = phoneModeAt(u);
      if (next && op > 0.01) setMode((m) => (m === next ? m : next));
      const box = phoneBox.current;
      const act = Math.floor((now - born - REHEARSE_AFTER_MS) / REHEARSE_STEP_MS);
      const rehearse = op <= 0.01 && act >= 0 && act < REHEARSE.length;
      if (rehearse) setMode(REHEARSE[act]);
      if (box) {
        box.style.opacity = rehearse ? "0.004" : String(op);
        box.style.visibility = op > 0.01 || rehearse ? "visible" : "hidden";
        // Chụp ảnh trả xe (khổ ngang): điện thoại dời tới trên N-05 vừa đỗ, màn trong suốt làm khung ngắm.
        let dx = 0;
        let dy = 0;
        const shift = portrait ? 0 : photoShift(u);
        if (shift > 0.001 && n05Screen.ok) {
          const w = window.innerWidth;
          const h = window.innerHeight;
          const halfH = 0.32 * h;
          const halfW = (384 / 806) * halfH;
          const tx = Math.min(w - halfW - 16, Math.max(halfW + 16, n05Screen.x));
          const ty = Math.min(h - halfH - 16, Math.max(halfH + 16, n05Screen.y + 0.04 * h));
          dx = (tx - 0.82 * w) * shift;
          dy = (ty - 0.55 * h) * shift;
        }
        if (rehearse) box.style.transform = "none";
        else
          box.style.transform = `translate(${dx + (1 - op) * (portrait ? 0 : 48)}px, ${dy + (1 - op) * (portrait ? 40 : 0)}px)`;
        box.dataset.ok = u >= PHOTO_OK ? "1" : "0";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [portrait]);

  // Giờ trên thanh trạng thái theo màn đang hiện: buổi chiều chỉ ở màn chụp ảnh đội mũ (chương 5).
  const clock = mode === "helmet" ? "16:30" : "7:52";
  return (
    <div ref={root} className="landing md-copy" data-seen="0">
      <Anchors n={numbers} />
      {BLOCKS.map((b, i) => {
        const t = chapterText(b.ch, numbers);
        const first = b.id === "0";
        return (
          <section
            key={b.id}
            ref={(el) => {
              blocks.current[i] = el;
            }}
            className="blk"
            data-stop={b.id}
          >
            <div
              aria-hidden
              className="scrim l"
              style={
                b.scrimTop && !portrait
                  ? {
                      backgroundImage: bgH,
                      height: `${b.scrimTop * 100}vh`,
                      maskImage: fade,
                      maskSize: "100% 100%",
                    }
                  : {
                      backgroundImage: portrait ? bgV : bgH,
                      // Chương 2, 5: tiêu đề dài nằm trên tường đá sẫm, tán cây; quầng sáng kéo rộng hơn.
                      ...((b.id === "2" || b.id === "5") && !portrait
                        ? { width: "74%", height: "112%", right: "auto", bottom: "auto" }
                        : null),
                    }
              }
            />
            <div
              className="col"
              style={
                {
                  "--x": 60,
                  "--y": first ? 150 : 120,
                  "--px": 56,
                  "--py": first ? 168 : 120,
                } as CSSProperties
              }
            >
              {first ? (
                <Tag dot className="mb-6">
                  {MODAU_TEXT.vehiclesLeft(numbers.campusN)}
                </Tag>
              ) : null}
              <DisplayText
                as={first ? "h1" : "h2"}
                text={t.headline}
                className={first ? "disp t0" : "disp tn"}
              />
              {b.head ? null : <p className="sub">{t.lede}</p>}
              {first && !portrait ? (
                <div className="cta">
                  <Button className="md:min-h-12 md:px-6" onClick={onViewMap}>
                    {NAV_TEXT.viewMap}
                  </Button>
                  <Button asChild variant="ghost" className="md:min-h-12 md:px-6">
                    <Link to={signInHref}>{NAV_TEXT.signIn}</Link>
                  </Button>
                </div>
              ) : null}
            </div>
          </section>
        );
      })}
      {portrait
        ? SHEETS.map((sh, i) => {
            const c = sh.card(numbers);
            return (
              <div
                key={sh.id}
                ref={(el) => {
                  sheets.current[i] = el;
                }}
                aria-hidden
                className="md-card-sheet"
              >
                <p className="title">{c.title}</p>
                {c.lines.map((l) => (
                  <p key={l} className="line">
                    {l}
                  </p>
                ))}
              </div>
            );
          })
        : null}
      {portrait ? (
        // Khổ dọc: hai nút xếp dọc ở đáy, trên vùng an toàn (kịch bản chương 0).
        <div ref={dock} className="cta md-cta-dock">
          <Button onClick={onViewMap}>{NAV_TEXT.viewMap}</Button>
          <Button asChild variant="ghost">
            <Link to={signInHref}>{NAV_TEXT.signIn}</Link>
          </Button>
        </div>
      ) : null}
      <div ref={phoneBox} className="md-phone-box">
        {mode ? <Phone mode={mode} portrait={portrait} data={phone} clock={clock} /> : null}
      </div>
    </div>
  );
}
