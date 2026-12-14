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
import { chapterText, MODAU_TEXT, type ModauNumbers } from "@/copy/modau";
import { live } from "@/three/modau/live";
import {
  blockOpacity,
  nearestStop,
  RIDE_COPY_FROM,
  STOPS,
  type StopId,
  stopIndex,
  stopOpacity,
} from "@/three/modau/story";
import { KTX_ROW, ktxSlot } from "@/three/modau/Vehicles";
import { LECH_3_7 } from "../../../../tools/models/src/campus/plan";
import { ktxToScene } from "../../../../tools/models/src/ktx/place";
import { Phone, type PhoneData, type PhoneMode } from "./Phone";

/* ---------- thẻ neo trên cảnh ---------- */

type Anchor = {
  id: StopId;
  at: [number, number, number];
  kind: "place" | "batt" | "low" | "label";
  text: string;
};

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
  // Thẻ pin cùng một độ cao ngay trên ghi đông mọi xe điện (chương 1).
  for (const r of KTX_ROW) {
    if (r.pct === undefined) continue;
    const [x, y, z] = ktxSlot(r.slot);
    out.push({
      id: "1",
      at: [x, y + 1.3, z],
      kind: r.low ? "low" : "batt",
      text: r.low ? MODAU_TEXT.lowBattery : MODAU_TEXT.batteryPct(r.pct),
    });
  }
  return out;
}

/** Nút DOM của thẻ neo, chiếu lên màn trong khung vẽ (`AnchorProjector`). */
const anchorNodes: { el: HTMLElement; at: Vector3; id: StopId }[] = [];

/** Chiếu thẻ neo lên màn mỗi khung: kẹp vào khung, tránh nhau và tránh khối chữ (như bản thử). Đặt trong Canvas. */
export function AnchorProjector() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const placed: DOMRect[] = [];
    const copy = [
      ...document.querySelectorAll<HTMLElement>(".md-copy .blk[data-on='1'] :is(h1.disp, p.sub)"),
    ].map((e) => e.getBoundingClientRect());
    for (const a of anchorNodes) {
      const el = a.el;
      const op = stopOpacity(a.id, live.u) * live.fade;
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
      let dy = 0;
      for (const q of placed) {
        const hit =
          r.left + dx < q.right &&
          r.right + dx > q.left &&
          r.top + dy < q.bottom &&
          r.bottom + dy > q.top;
        if (hit) dy = q.top - r.bottom - 6;
      }
      for (const q of copy) {
        const hit =
          r.left + dx < q.right &&
          r.right + dx > q.left &&
          r.top + dy < q.bottom &&
          r.bottom + dy > q.top;
        if (hit) dy = q.bottom - r.top + 8;
      }
      // Không chui dưới thanh trên.
      if (r.top + dy < 96) dy = 96 - r.top;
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
      if (el) anchorNodes.push({ el, at: new Vector3(...a.at), id: a.id });
    });
    return () => {
      anchorNodes.length = 0;
    };
  }, [list]);
  return (
    <div aria-hidden className="chips">
      {list.map((a, i) => (
        <span
          key={`${a.id}-${a.text}`}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={a.kind === "batt" ? "batt" : a.kind === "low" ? "batt low" : `md-${a.kind}`}
        >
          {a.text}
        </span>
      ))}
    </div>
  );
}

/* ---------- khối chữ ---------- */

/** Màn mờ màu nền từ mép (ảnh canvas nhỏ kéo giãn), như bản thử: ngang nhẹ hơn trang `/` vì cảnh thật. */
function scrimImage(vertical: boolean): string {
  const c = document.createElement("canvas");
  c.width = vertical ? 4 : 128;
  c.height = vertical ? 128 : 4;
  const g = c.getContext("2d");
  if (!g) return "";
  const grad = vertical
    ? g.createLinearGradient(0, 0, 0, 128)
    : g.createLinearGradient(0, 0, 128, 0);
  const stops: [number, number][] = vertical
    ? [
        [0, 0.94],
        [0.62, 0.86],
        [1, 0],
      ]
    : [
        [0, 0.86],
        [0.48, 0.7],
        [0.74, 0.22],
        [1, 0],
      ];
  for (const [t, a] of stops) grad.addColorStop(t, `rgba(236,235,230,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  return `url(${c.toDataURL()})`;
}

/** Mặt nạ mờ dần xuống dưới (đặc tới 70% rồi trong dần): màn mờ chương 1 chỉ phủ vùng chữ, hàng xe ở nửa dưới
 * giữ nguyên màu. Ảnh canvas nhỏ kéo giãn như màn mờ, không dùng gradient CSS. */
function fadeDownMask(): string {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const g = c.getContext("2d");
  if (!g) return "";
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(0.7, "rgba(0,0,0,1)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  return `url(${c.toDataURL()})`;
}

/** Chương có khối chữ ở lớp này (14.13–14.14); chương 6–7 dựng ở 14.15. */
const BLOCKS: readonly { id: StopId; ch: number; scrimTop?: number }[] = [
  { id: "0", ch: 0 },
  { id: "1", ch: 1, scrimTop: 0.56 },
  { id: "2", ch: 2 },
  { id: "3", ch: 3 },
  { id: "4", ch: 4 },
  { id: "5", ch: 5 },
];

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
  const [mode, setMode] = useState<PhoneMode>("card");
  const bgH = useMemo(() => scrimImage(false), []);
  const bgV = useMemo(() => scrimImage(true), []);
  const fade = useMemo(() => fadeDownMask(), []);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const u = live.u;
      BLOCKS.forEach((b, i) => {
        const el = blocks.current[i];
        if (!el) return;
        const op = blockOpacity(b.id, u) * live.fade;
        el.style.opacity = String(op);
        el.style.visibility = op > 0.01 ? "visible" : "hidden";
        el.dataset.on = op > 0.5 ? "1" : "0";
        // Chữ nhích lên khi hiện, như trang `/`.
        el.style.setProperty("--rise", `${(1 - op) * 14}px`);
      });
      if (dock.current) {
        const op = stopOpacity("0", u) * live.fade;
        dock.current.style.opacity = String(op);
        dock.current.style.visibility = op > 0.01 ? "visible" : "hidden";
      }
      // Điện thoại: hiện ở chương 1–5, trượt vào từ mép phải lúc rời chương 0.
      let op = 0;
      for (const id of Object.keys(PHONE_AT) as StopId[]) op = Math.max(op, blockOpacity(id, u));
      op *= live.fade;
      // Từ lúc N-05 lăn bánh tới hết cầu: màn chuyến đang chạy.
      const riding = u >= RIDE_COPY_FROM && u <= STOPS[stopIndex("3")].b;
      const next = riding ? "trip" : PHONE_AT[STOPS[nearestStop(u)].id];
      if (next) setMode((m) => (m === next ? m : next));
      if (phoneBox.current) {
        phoneBox.current.style.opacity = String(op);
        phoneBox.current.style.visibility = op > 0.01 ? "visible" : "hidden";
        phoneBox.current.style.transform = `translateX(${(1 - op) * (portrait ? 0 : 48)}px) translateY(${(1 - op) * (portrait ? 40 : 0)}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [portrait]);

  const clock = STOPS[nearestStop(live.u)].ch >= 5 ? "16:30" : "7:52";
  return (
    <div className="landing md-copy">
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
                  : { backgroundImage: portrait ? bgV : bgH }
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
              <DisplayText as="h1" text={t.headline} className={first ? "disp t0" : "disp tn"} />
              <p className="sub">{t.lede}</p>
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
        <Phone mode={mode} portrait={portrait} data={phone} clock={clock} />
      </div>
    </div>
  );
}
