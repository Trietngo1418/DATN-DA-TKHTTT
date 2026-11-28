// Chấm xe (DESIGN.md "Sáu trạng thái xe", hình lấy từ mockups/admin-desktop.html và app-flow.html).
// Hình của chấm mã hóa Loại xe: tròn (scooter điện), tam giác (xe đạp điện), vuông (xe đạp).
// Chế độ quản trị: màu và dấu bên trong mã hóa Trạng thái xe; màu không là tín hiệu duy nhất.
// Chế độ người thuê: chỉ có xe sẵn sàng, màu theo Loại xe (teal, mực, xám).
// Quầng màu card tách chấm khỏi nền bản đồ. Trên nền thẻ, chấm pin yếu và bảo trì có viền mực mảnh
// để đạt tương phản 3:1 cho đồ họa.

import type * as React from "react";

export type VehicleType = "e_scooter" | "e_bike" | "bike";
export type VehicleStatus =
  | "available"
  | "reserved"
  | "in_trip"
  | "low_battery"
  | "maintenance"
  | "offline";

export const VEHICLE_TYPES: readonly VehicleType[] = ["e_scooter", "e_bike", "bike"];
export const VEHICLE_STATUSES: readonly VehicleStatus[] = [
  "available",
  "reserved",
  "in_trip",
  "low_battery",
  "maintenance",
  "offline",
];

const STATUS_COLOR: Record<VehicleStatus, string> = {
  available: "var(--color-status-available)",
  reserved: "var(--color-status-reserved)",
  in_trip: "var(--color-status-in-use)",
  low_battery: "var(--color-status-low-battery)",
  maintenance: "var(--color-status-maintenance)",
  offline: "var(--color-card)",
};

const TYPE_COLOR: Record<VehicleType, string> = {
  e_scooter: "var(--color-vehicle-teal)",
  e_bike: "var(--color-ink)",
  bike: "var(--color-ink-tertiary)",
};

const CARD = "var(--color-card)";
const INK = "var(--color-ink)";

type VehicleDotProps = {
  vehicleType: VehicleType;
  status?: VehicleStatus;
  mode?: "admin" | "renter";
  /** Chấm nằm trên thẻ trắng ngà thay vì nền bản đồ. */
  onCard?: boolean;
  size?: number;
  /** Nhãn cho trình đọc màn hình, ví dụ "N-05, scooter điện, pin yếu". */
  label?: string;
};

function Shape({
  type,
  fill,
  stroke,
  strokeWidth,
  dash,
}: {
  type: VehicleType;
  fill: string;
  stroke: string;
  strokeWidth: number;
  dash?: string;
}) {
  const common = {
    fill,
    stroke,
    strokeWidth,
    strokeDasharray: dash,
    // pathLength cố định để nét đứt chia đều trên cả ba hình, kể cả góc tam giác.
    pathLength: dash ? 24 : undefined,
    strokeLinejoin: "round" as const,
  };
  if (type === "e_scooter") return <circle cx="12" cy="12" r="8.5" {...common} />;
  if (type === "e_bike") return <path d="M12 3 L21 19.5 H3 Z" {...common} />;
  return <rect x="4" y="4" width="16" height="16" rx="3" {...common} />;
}

function Mark({ status, type }: { status: VehicleStatus; type: VehicleType }) {
  // Tam giác có trọng tâm thấp hơn tâm khung, nên dấu dời xuống một chút cho cân.
  const cy = type === "e_bike" ? 14 : 12;
  if (status === "reserved") return <circle cx="12" cy={cy} r="2.8" fill={CARD} />;
  // Tam giác hẹp ở trên: dấu nhỏ hơn để không chạm quầng viền.
  if (status === "low_battery")
    return type === "e_bike" ? (
      <rect x="9" y={cy} width="6" height="2.5" rx="1" fill={CARD} />
    ) : (
      <rect x="8" y={cy - 1.5} width="8" height="3" rx="1" fill={CARD} />
    );
  if (status === "maintenance")
    return (
      <path
        d={type === "e_bike" ? `M10 ${cy + 3} L13.6 ${cy - 2}` : `M9.2 ${cy + 3} L14.8 ${cy - 3}`}
        stroke={CARD}
        strokeWidth={type === "e_bike" ? 2 : 2.4}
        strokeLinecap="round"
      />
    );
  return null;
}

export function VehicleDot({
  vehicleType,
  status = "available",
  mode = "admin",
  onCard = false,
  size = 20,
  label,
}: VehicleDotProps) {
  const offline = status === "offline";
  const needsInkEdge = onCard && (status === "low_battery" || status === "maintenance");

  let body: React.ReactNode;
  if (mode === "renter") {
    body = (
      <Shape type={vehicleType} fill={TYPE_COLOR[vehicleType]} stroke={CARD} strokeWidth={2.6} />
    );
  } else if (offline) {
    body = (
      <Shape
        type={vehicleType}
        fill={CARD}
        stroke="var(--color-status-offline)"
        strokeWidth={2.6}
        dash="2.4 1.6"
      />
    );
  } else {
    body = (
      <>
        <Shape
          type={vehicleType}
          fill={STATUS_COLOR[status]}
          stroke={needsInkEdge ? INK : CARD}
          strokeWidth={needsInkEdge ? 1.4 : 2.6}
        />
        <Mark status={status} type={vehicleType} />
      </>
    );
  }

  // Có nhãn: đọc được bằng trình đọc màn hình (title). Không nhãn: chỉ trang trí, ẩn hẳn.
  return label ? (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      role="img"
      data-type={vehicleType}
      data-status={mode === "admin" ? status : undefined}
    >
      <title>{label}</title>
      {body}
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      data-type={vehicleType}
      data-status={mode === "admin" ? status : undefined}
    >
      {body}
    </svg>
  );
}
