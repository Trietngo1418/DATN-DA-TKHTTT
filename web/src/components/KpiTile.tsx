// Ô KPI (DESIGN.md `kpi-tile`): nhãn mono ở trên, số `display-xs` ở giữa (phần mẫu số như "/37"
// nhỏ hơn), chip ngưỡng ở dưới. Gần ngưỡng thì chip vàng có chấm, vượt ngưỡng thì chip đỏ có dấu
// cảnh báo; trình đọc màn hình đọc thêm "gần ngưỡng", "vượt ngưỡng" (màu không là tín hiệu duy nhất).
// Có `onSelect` thì cả ô là nút, dẫn tới danh sách cần xử lý.
import type * as React from "react";
import { OVERLAY_TEXT } from "@/copy/overlay";
import { type KpiLevel, type KpiThreshold, kpiLevel } from "@/lib/kpi";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";
import { StatusChip } from "./StatusChip";

export type KpiTileProps = {
  label: string;
  value: number;
  /** Chữ số hiện thay cho `value` ("3,4", "91%"); mức ngưỡng vẫn xét theo `value`. */
  display?: string;
  /** Phần nhỏ sau số: "/37", " phút". */
  suffix?: string;
  threshold: KpiThreshold;
  /** Chữ trong chip ngưỡng: "Cần ít nhất 34", "Tòa N1 · hạn 60 phút". */
  note: string;
  onSelect?: () => void;
  className?: string;
};

const TONE: Record<KpiLevel, "default" | "warning" | "overdue"> = {
  ok: "default",
  near: "warning",
  over: "overdue",
};

export function KpiTile({
  label,
  value,
  display,
  suffix,
  threshold,
  note,
  onSelect,
  className,
}: KpiTileProps) {
  const level = kpiLevel(value, threshold);
  const body: React.ReactNode = (
    <>
      <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{label}</span>
      <span
        className={cn(
          "whitespace-nowrap font-display-type text-display-xs num",
          level === "over" ? "text-danger-strong" : "text-ink",
        )}
      >
        {display ?? value}
        {suffix ? <span className="text-title-dialog text-ink-tertiary">{suffix}</span> : null}
      </span>
      <StatusChip
        tone={TONE[level]}
        className="max-w-full self-start whitespace-normal"
        icon={
          level === "over" ? (
            <Icon name="alert" size={12} className="shrink-0" />
          ) : level === "near" ? (
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-warning" />
          ) : null
        }
      >
        {note}
        {level !== "ok" ? <span className="sr-only">, {OVERLAY_TEXT.kpiLevel[level]}</span> : null}
      </StatusChip>
    </>
  );
  const base = cn("flex min-w-0 flex-col items-start gap-1 text-left", className);
  return onSelect ? (
    <button
      type="button"
      onClick={onSelect}
      data-level={level}
      className={cn(base, "-m-2 cursor-pointer rounded-md p-2 hover:bg-mist")}
    >
      {body}
    </button>
  ) : (
    <div data-level={level} className={base}>
      {body}
    </div>
  );
}
