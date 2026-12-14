// Chip trạng thái: mono 11px nền mist; có chấm màu bên trái khi là Trạng thái xe.
// "Quá hạn" dùng nền đỏ nhạt, chữ danger-strong. Màu không là tín hiệu duy nhất: luôn có chữ.
// Tông `warning` (nền vàng nhạt) cho chip ngưỡng của ô KPI khi gần ngưỡng.
import type * as React from "react";
import { cn } from "@/lib/utils";
import type { VehicleStatus } from "./VehicleDot";

export const STATUS_DOT: Record<VehicleStatus, string> = {
  available: "bg-status-available",
  reserved: "bg-status-reserved",
  in_trip: "bg-status-in-use",
  low_battery: "bg-status-low-battery",
  maintenance: "bg-status-maintenance",
  offline: "border border-dashed border-status-offline bg-transparent",
};

type StatusChipProps = React.ComponentProps<"span"> & {
  tone?: "default" | "overdue" | "warning";
  status?: VehicleStatus;
  /** Dấu hình thay chấm mặc định, ví dụ biểu tượng cảnh báo khi vượt ngưỡng. */
  icon?: React.ReactNode;
};

export function StatusChip({
  tone = "default",
  status,
  icon,
  className,
  children,
  ...props
}: StatusChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-tag px-2.5 py-1 font-mono text-label-mono-sm uppercase",
        tone === "overdue"
          ? "bg-danger-surface text-danger-strong"
          : tone === "warning"
            ? "bg-warning/20 text-ink"
            : "bg-mist text-ink",
        className,
      )}
      {...props}
    >
      {status ? (
        <span aria-hidden className={cn("size-2 rounded-full", STATUS_DOT[status])} />
      ) : null}
      {icon}
      {!status && !icon && tone === "overdue" ? (
        <span aria-hidden className="size-2 rounded-full bg-danger-strong" />
      ) : null}
      {children}
    </span>
  );
}
