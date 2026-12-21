// Hàng việc (DESIGN.md `task-row`): chấm trạng thái, mã xe đậm và việc, dòng phụ "vị trí · tuổi /
// hạn · người nhận", chip trạng thái bên phải khi trạng thái khác mặc định. Hàng cách nhau bằng đường
// kẻ `line`. Có `onSelect` thì cả hàng là nút (mở xe hoặc phiếu), cao tối thiểu 44px. Việc tối đa hai
// dòng, dòng phụ một dòng cắt bằng "…" (luật bố cục R7). `action` (nút "Nhận việc" của dòng đầu, audit
// 21/12) nằm ngoài nút của hàng để không lồng nút.
import type * as React from "react";
import { cn } from "@/lib/utils";
import { Badge, STATUS_DOT } from "./Badge";
import type { VehicleStatus } from "./VehicleDot";

export type TaskRowProps = {
  /** Trạng thái xe cho màu chấm; bỏ trống là việc không gắn xe (cờ, phiếu). */
  status?: VehicleStatus;
  title: React.ReactNode;
  meta?: React.ReactNode;
  /** Bỏ trống khi trạng thái là mặc định (luật danh sách: không gắn chip cho điều bình thường). */
  chip?: string | null;
  chipTone?: "default" | "overdue" | "warning";
  /** Nút riêng của hàng, đặt dưới dòng phụ. */
  action?: React.ReactNode;
  /** Hàng đang chọn: nền mist. */
  active?: boolean;
  onSelect?: () => void;
  className?: string;
};

const TONE = { default: "neutral", overdue: "danger", warning: "warning" } as const;

export function TaskRow({
  status,
  title,
  meta,
  chip,
  chipTone = "default",
  action,
  active = false,
  onSelect,
  className,
}: TaskRowProps) {
  const body = (
    <>
      <span
        aria-hidden
        className={cn("mt-1 size-2.5 rounded-full", status ? STATUS_DOT[status] : "bg-line")}
      />
      <span className="flex min-w-0 flex-col">
        <b className="line-clamp-2 text-body-md font-semibold text-ink">{title}</b>
        {meta ? <small className="truncate text-body-md text-ink-secondary">{meta}</small> : null}
      </span>
      {chip ? <Badge tone={TONE[chipTone]}>{chip}</Badge> : <span />}
    </>
  );
  const base = cn(
    "grid min-h-touch w-full grid-cols-[10px_1fr_auto] items-start gap-2.5 rounded-md px-1 py-2.5 text-left",
    active && "bg-mist",
    className,
  );
  return (
    <li
      className={cn(
        "list-none border-line border-t first:border-t-0",
        active && "border-t-transparent",
      )}
    >
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          aria-current={active || undefined}
          className={cn(base, "cursor-pointer hover:bg-mist")}
        >
          {body}
        </button>
      ) : (
        <div className={base}>{body}</div>
      )}
      {action ? <div className="flex flex-col gap-1 pb-2.5 pl-[22px]">{action}</div> : null}
    </li>
  );
}
