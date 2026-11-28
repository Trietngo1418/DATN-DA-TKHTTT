// Chấm xe dạng linh kiện React. Hình học nằm ở `@/lib/vehicleDot` (dùng chung với bản đồ);
// tệp này chỉ dựng SVG từ đó, màu lấy qua biến CSS của token.
import type * as React from "react";
import { type DotOptions, type DotPart, dotParts } from "@/lib/vehicleDot";

export type { VehicleStatus, VehicleType } from "@/lib/vehicleDot";
export { VEHICLE_STATUSES, VEHICLE_TYPES } from "@/lib/vehicleDot";

type VehicleDotProps = DotOptions & {
  size?: number;
  /** Nhãn cho trình đọc màn hình, ví dụ "N-05, scooter điện, pin yếu". */
  label?: string;
};

const cssColor = (t: string) => `var(--color-${t})`;

function Part({ p }: { p: DotPart }) {
  const paint = {
    fill: p.fill === "none" ? "none" : cssColor(p.fill),
    stroke: p.stroke ? cssColor(p.stroke) : undefined,
    strokeWidth: p.strokeWidth,
    strokeDasharray: p.dash,
    pathLength: p.pathLength,
    strokeLinecap: p.linecap,
    strokeLinejoin: "round" as const,
  };
  if (p.tag === "circle") return <circle cx={p.cx} cy={p.cy} r={p.r} {...paint} />;
  if (p.tag === "path") return <path d={p.d} {...paint} />;
  return <rect x={p.x} y={p.y} width={p.width} height={p.height} rx={p.rx} {...paint} />;
}

export function VehicleDot({ size = 20, label, ...options }: VehicleDotProps) {
  const parts = dotParts(options);
  const body: React.ReactNode = parts.map((p, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: danh sách tĩnh theo dotParts, thứ tự không đổi
    <Part key={i} p={p} />
  ));
  const data = {
    "data-type": options.vehicleType,
    "data-status": options.mode === "renter" ? undefined : (options.status ?? "available"),
  };
  // Có nhãn: đọc được bằng trình đọc màn hình (title). Không nhãn: chỉ trang trí, ẩn hẳn.
  return label ? (
    <svg viewBox="0 0 24 24" width={size} height={size} role="img" {...data}>
      <title>{label}</title>
      {body}
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...data}>
      {body}
    </svg>
  );
}
