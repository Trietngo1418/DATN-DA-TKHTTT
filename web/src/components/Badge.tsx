// Nhãn trạng thái dùng chung cho app thuê và quản trị (audit 21/12, luật "Kiểu trạng thái"): chấm màu
// và tính từ 13px chữ thường, bốn tông. Trung tính và thông tin không có nền; cảnh báo, nguy hiểm có
// nền nhạt để điều bất thường nổi lên. Mọi tông cùng đệm ngang để chấm thẳng một cột trong bảng.
// Màu trạng thái xe (`bg-status-*`) chỉ dành cho Badge có `status`: tông thông tin dùng chấm xám đậm
// để khỏi đọc nhầm thành "Đã đặt giữ". Bạc hà (`ok`) chỉ cho "đạt", tối đa một chỗ mỗi màn. Trạng
// thái bình thường (xe Sẵn sàng trong danh sách) không gắn nhãn: để trống.
import type * as React from "react";
import { cn } from "@/lib/utils";
import type { VehicleStatus } from "./VehicleDot";

export type BadgeTone = "neutral" | "info" | "warning" | "danger" | "ok";

export const STATUS_DOT: Record<VehicleStatus, string> = {
  available: "bg-status-available",
  reserved: "bg-status-reserved",
  in_trip: "bg-status-in-use",
  low_battery: "bg-status-low-battery",
  maintenance: "bg-status-maintenance",
  offline: "border border-dashed border-status-offline bg-transparent",
};

/** Tông của từng trạng thái xe: mất kết nối là nguy hiểm, pin yếu và bảo trì là cảnh báo. */
export const STATUS_TONE: Record<VehicleStatus, BadgeTone> = {
  available: "neutral",
  reserved: "info",
  in_trip: "neutral",
  low_battery: "warning",
  maintenance: "warning",
  offline: "danger",
};

const TONE_DOT: Record<BadgeTone, string> = {
  neutral: "bg-ink-tertiary",
  info: "bg-ink-secondary",
  warning: "bg-warning",
  danger: "bg-danger-strong",
  ok: "bg-status-available",
};

const TONE_BOX: Record<BadgeTone, string> = {
  neutral: "px-2 text-ink",
  info: "px-2 text-ink",
  warning: "bg-warning/15 px-2 text-ink",
  danger: "bg-danger-surface px-2 text-danger-strong",
  ok: "bg-mint px-2 text-ink",
};

export type BadgeProps = React.ComponentProps<"span"> & {
  tone?: BadgeTone;
  /** Trạng thái xe: chấm theo màu trạng thái, tông lấy theo `STATUS_TONE` nếu không chỉ định. */
  status?: VehicleStatus;
  /** Dấu hình thay chấm, ví dụ biểu tượng cảnh báo khi vượt ngưỡng. */
  icon?: React.ReactNode;
};

export function Badge({ tone, status, icon, className, children, ...props }: BadgeProps) {
  const t = tone ?? (status ? STATUS_TONE[status] : "neutral");
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center gap-1.5 whitespace-nowrap rounded-tag py-0.5 font-medium text-body-sm",
        TONE_BOX[t],
        className,
      )}
      {...props}
    >
      {icon ?? (
        <span
          aria-hidden
          className={cn("size-2 shrink-0 rounded-full", status ? STATUS_DOT[status] : TONE_DOT[t])}
        />
      )}
      {children}
    </span>
  );
}
