// Hình chiếc xe chỉ thẳng vào chỗ hay bị báo hỏng: chấm trên bộ phận, dây nối ra nhãn "Tay lái 4". Nhãn
// đậm khi chỗ đó lặp lại từ 2 lần. Tọa độ theo tỉ lệ khung nên co theo bề rộng của khung bên phải.

import { DAMAGE_CATEGORY_TEXT } from "@/copy/damage";
import { RISK_TEXT as T } from "@/copy/risk";
import { cn } from "@/lib/utils";
import { VEHICLE_STILL } from "@/routes/app/vehicleModel";
import type { DamageKind, RiskItem } from "./riskData";

type VehicleType = RiskItem["vehicle_type"];
type Spot = readonly [x: number, y: number, labelX: number, labelY: number];

/** Khung vẽ 308×206; ảnh gốc 960×480 phóng để xe đầy khung. */
const W = 308;
const H = 206;
const VIEW: Record<VehicleType, { w: number; x: number; y: number }> = {
  e_scooter: { w: 470, x: -90, y: -14 },
  e_bike: { w: 440, x: -68, y: -12 },
  bike: { w: 440, x: -82, y: -12 },
};

/** Chỗ của bộ phận trên ảnh, rồi chỗ đặt nhãn trong khung. */
const AT: Record<VehicleType, Record<Exclude<DamageKind, "other">, Spot>> = {
  e_scooter: {
    handlebar: [0.567, 0.13, 0.22, 0.1],
    broken: [0.52, 0.78, 0.44, 0.56],
    brake: [0.37, 0.74, 0.13, 0.93],
    tire: [0.643, 0.82, 0.86, 0.62],
    chain_pedal: [0.5, 0.8, 0.5, 0.95],
  },
  e_bike: {
    handlebar: [0.49, 0.13, 0.2, 0.1],
    broken: [0.45, 0.42, 0.14, 0.36],
    brake: [0.37, 0.7, 0.12, 0.94],
    tire: [0.68, 0.79, 0.86, 0.96],
    chain_pedal: [0.437, 0.76, 0.48, 0.97],
  },
  bike: {
    handlebar: [0.52, 0.13, 0.24, 0.08],
    broken: [0.6, 0.4, 0.86, 0.42],
    brake: [0.683, 0.667, 0.86, 0.68],
    tire: [0.35, 0.75, 0.12, 0.95],
    chain_pedal: [0.467, 0.65, 0.5, 0.97],
  },
};

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;

export function CarSpots({
  type,
  spots,
}: {
  type: VehicleType;
  /** Đã bỏ loại "khác", xem `damageSpots`. */
  spots: RiskItem["damage_kinds"];
}) {
  const v = VIEW[type];
  const placed = spots.flatMap((k) => {
    if (k.category === "other") return [];
    const [x, y, lx, ly] = AT[type][k.category];
    return [
      {
        ...k,
        x: v.x + x * v.w,
        y: v.y + (y * v.w) / 2,
        lx,
        ly,
      },
    ];
  });
  return (
    <div className="relative -mx-3 mt-3.5" style={{ aspectRatio: `${W} / ${H}` }}>
      <img
        alt=""
        src={VEHICLE_STILL[type]}
        width={960}
        height={480}
        className="absolute h-auto max-w-none"
        style={{ width: pct(v.w / W), left: pct(v.x / W), top: pct(v.y / H) }}
      />
      <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full">
        {placed.map((s) => (
          <g key={s.category} className="stroke-chart-1">
            <line x1={s.x} y1={s.y} x2={s.lx * W} y2={s.ly * H} strokeWidth="1.5" />
            <circle cx={s.x} cy={s.y} r="5" className="fill-chart-1 stroke-card" strokeWidth="2" />
          </g>
        ))}
      </svg>
      {placed.length ? (
        <ul className="m-0 list-none p-0">
          {placed.map((s) => (
            <li
              key={s.category}
              className={cn(
                "absolute flex h-7 -translate-x-1/2 -translate-y-1/2 items-center whitespace-nowrap rounded-full px-[11px] font-semibold text-body-sm num",
                s.count >= 2
                  ? "bg-[color-mix(in_srgb,var(--color-chart-1)_84%,var(--color-ink))] text-card"
                  : "bg-[color-mix(in_srgb,var(--color-chart-1)_16%,var(--color-card))] text-[color-mix(in_srgb,var(--color-chart-1)_66%,var(--color-ink))]",
              )}
              style={{ left: pct(s.lx), top: pct(s.ly) }}
            >
              {T.spot(DAMAGE_CATEGORY_TEXT[s.category], s.count)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
