// Tên cũ của nhãn trạng thái, giữ cho các trang /dev. Màn thật dùng thẳng `Badge` (audit 21/12: một
// linh kiện trạng thái, chấm màu và tính từ 13px chữ thường, không còn chip mono in hoa).
import type * as React from "react";
import { Badge, type BadgeTone } from "./Badge";
import type { VehicleStatus } from "./VehicleDot";

export { STATUS_DOT } from "./Badge";

type StatusChipProps = React.ComponentProps<"span"> & {
  tone?: "default" | "overdue" | "warning";
  status?: VehicleStatus;
  icon?: React.ReactNode;
};

const TONE: Record<NonNullable<StatusChipProps["tone"]>, BadgeTone | undefined> = {
  default: undefined,
  overdue: "danger",
  warning: "warning",
};

export function StatusChip({ tone = "default", ...props }: StatusChipProps) {
  return <Badge tone={TONE[tone]} {...props} />;
}
