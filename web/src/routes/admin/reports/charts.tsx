// Đồ nghề chung cho biểu đồ SVG viết tay của màn Báo cáo thống kê (`decisionCharts.tsx`): đo bề rộng
// thật của khung để chữ trục đúng cỡ, và mốc trục tròn.
import { useLayoutEffect, useRef, useState } from "react";

/** Bề rộng thật của khung biểu đồ (px): viewBox theo đúng bề rộng nên chữ trục luôn đúng cỡ. */
export function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(Math.max(320, Math.round(el.clientWidth)));
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Mốc trục tròn: 0, bước đẹp, tới trên giá trị lớn nhất. */
export function ticks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = 0; v <= max + step * 0.999; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}
