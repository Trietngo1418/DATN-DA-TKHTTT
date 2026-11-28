// Chip trạng thái: mono 11px nền mist; có chấm màu bên trái khi là Trạng thái xe.
// "Quá hạn" dùng nền đỏ nhạt, chữ danger-strong. Màu không là tín hiệu duy nhất: luôn có chữ.
import type * as React from "react";
import { cn } from "@/lib/utils";
import type { VehicleStatus } from "./VehicleDot";

const DOT: Record<VehicleStatus, string> = {
  available: "bg-status-available",
  reserved: "bg-status-reserved",
  in_trip: "bg-status-in-use",
  low_battery: "bg-status-low-battery",
  maintenance: "bg-status-maintenance",
  offline: "border border-dashed border-status-offline bg-transparent",
};

type StatusChipProps = React.ComponentProps<"span"> & {
  tone?: "default" | "overdue";
  status?: VehicleStatus;
};

export function StatusChip({
  tone = "default",
  status,
  className,
  children,
  ...props
}: StatusChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-tag px-2.5 py-1 font-mono text-label-mono-sm uppercase",
        tone === "overdue" ? "bg-danger-surface text-danger-strong" : "bg-mist text-ink",
        className,
      )}
      {...props}
    >
      {status ? <span aria-hidden className={cn("size-2 rounded-full", DOT[status])} /> : null}
      {!status && tone === "overdue" ? (
        <span aria-hidden className="size-2 rounded-full bg-danger-strong" />
      ) : null}
      {children}
    </span>
  );
}
