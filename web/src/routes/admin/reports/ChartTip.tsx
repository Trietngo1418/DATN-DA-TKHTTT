// Thẻ hiện khi rê chuột lên cột, ô của biểu đồ trong Báo cáo thống kê (22/12), thay chú thích mặc định
// của trình duyệt. Thẻ neo vào đúng cột, không chạy theo chuột; hết chỗ phía trên thì lật xuống dưới.
// Trong thẻ dùng lại hình của biểu đồ: thanh là số đang xem, vạch mực là số để so.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

const GAP = 10;
const EDGE = 8;

type Shown = { key: string; x: number; top: number; bottom: number; body: ReactNode };

/** `on(key, body, lift)`: gắn vào cột hoặc ô; `lift` là khoảng từ đỉnh phần tử xuống đỉnh hình thật. */
export function useChartTip() {
  const [tip, setTip] = useState<Shown | null>(null);
  const open = tip !== null;
  useEffect(() => {
    if (!open) return;
    const close = () => setTip(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  const on = (key: string, body: () => ReactNode, lift = 0) => ({
    onPointerEnter: (e: React.PointerEvent<Element>) => {
      const r = e.currentTarget.getBoundingClientRect();
      setTip({ key, x: r.left + r.width / 2, top: r.top + lift, bottom: r.bottom, body: body() });
    },
    onPointerLeave: () => setTip((t) => (t?.key === key ? null : t)),
  });
  return { on, active: tip?.key ?? null, node: tip ? <TipCard tip={tip} /> : null };
}

function TipCard({ tip }: { tip: Shown }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    const above = tip.top - h - GAP;
    setAt({
      left: Math.max(EDGE, Math.min(window.innerWidth - w - EDGE, tip.x - w / 2)),
      top: above >= EDGE ? above : tip.bottom + GAP,
    });
  }, [tip]);
  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className={cn(
        "pointer-events-none fixed z-50 w-[248px] rounded-lg bg-card px-4 pt-3 pb-3.5 text-ink shadow-[0_8px_24px_rgba(13,13,12,0.12)] ring-1 ring-line",
        "motion-safe:transition-[left,top] motion-safe:duration-150 motion-safe:ease-out",
        !at && "invisible",
      )}
      style={at ?? { left: 0, top: 0 }}
    >
      {tip.body}
    </div>,
    document.body,
  );
}

/** Ruột của thẻ: tên cột, số to, thanh có vạch so, một dòng so sánh. */
export function TipBody({
  name,
  note,
  value,
  unit,
  share,
  tone = "bg-vehicle-teal",
  mark,
  compare,
}: {
  name: string;
  /** Chữ nhỏ ở góc phải: "Giờ cao điểm", "16h". */
  note?: string | null;
  value: string;
  unit?: string;
  /** Phần tô của thanh, 0 tới 1. */
  share: number;
  tone?: string;
  /** Vạch mực trên thanh, 0 tới 1. */
  mark?: number | null;
  compare?: { label: string; value: string } | null;
}) {
  const at = (v: number) => `${Math.max(0, Math.min(1, v)) * 100}%`;
  return (
    <>
      <p className="m-0 flex items-baseline justify-between gap-3 text-body-md">
        <span className="font-semibold">{name}</span>
        {note ? <span className="text-ink-secondary">{note}</span> : null}
      </p>
      <p className="m-0 mt-1.5 flex items-baseline gap-1.5">
        <span className="font-display-type text-[34px] leading-none num">{value}</span>
        {unit ? <span className="text-body-md text-ink-secondary">{unit}</span> : null}
      </p>
      <span aria-hidden className="relative mt-3 block h-2.5 rounded-xs bg-mist">
        <span className={cn("block h-full rounded-xs", tone)} style={{ width: at(share) }} />
        {mark != null ? (
          <span
            className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 bg-ink"
            style={{ left: at(mark) }}
          />
        ) : null}
      </span>
      {compare ? (
        <p className="m-0 mt-2.5 flex items-center justify-between gap-3 text-body-md">
          <span className="flex items-center gap-2 text-ink-secondary">
            {mark != null ? <span aria-hidden className="h-3.5 w-0.5 bg-ink" /> : null}
            {compare.label}
          </span>
          <span className="font-semibold num">{compare.value}</span>
        </p>
      ) : null}
    </>
  );
}
