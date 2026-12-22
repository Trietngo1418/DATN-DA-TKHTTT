// Bộ lọc Loại xe: "Tất cả" + ba Loại xe kèm số xe, chỉ chọn một. Nền mist bo 40.
// `selected="ring"` (app thuê, quản trị): mục chọn nền card viền mực chữ đậm, màu mực đặc chỉ cho nút
// chính (audit 21/12). Mặc định `ink` (mục chọn tô mực) chỉ còn cho trang mở đầu, để trang đó không đổi.
import type * as React from "react";
import { ToggleGroupItem, ToggleGroupSingle } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export type FilterOption = {
  value: string;
  label: string;
  count?: number;
  /** Hình nhỏ trước nhãn (ví dụ dấu hình Loại xe trên bản đồ đội xe). */
  icon?: React.ReactNode;
};

type FilterChipsProps = {
  options: readonly FilterOption[];
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  selected?: "ink" | "ring";
  className?: string;
};

export function FilterChips({
  options,
  value,
  onValueChange,
  label,
  selected = "ink",
  className,
}: FilterChipsProps) {
  return (
    <ToggleGroupSingle
      value={value}
      onValueChange={onValueChange}
      aria-label={label}
      className={cn("flex-wrap gap-2", className)}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className={cn(
            "group inline-flex min-h-touch cursor-pointer items-center gap-2 whitespace-nowrap rounded-pill bg-mist px-3 sm:px-4",
            "text-button-md font-medium text-ink transition-colors hover:bg-line/50",
            "md:min-h-9",
            selected === "ink"
              ? "data-[state=on]:bg-ink data-[state=on]:text-card"
              : "data-[state=on]:bg-card data-[state=on]:font-semibold data-[state=on]:ring-1 data-[state=on]:ring-ink data-[state=on]:ring-inset",
          )}
        >
          {o.icon}
          {o.label}
          {o.count !== undefined ? (
            <span
              className={cn(
                "sr-only text-ink-tertiary num sm:not-sr-only",
                selected === "ink"
                  ? "font-mono text-label-mono-sm group-data-[state=on]:text-card/75"
                  : "font-normal text-body-sm",
              )}
            >
              {o.count.toLocaleString("vi-VN")}
            </span>
          ) : null}
        </ToggleGroupItem>
      ))}
    </ToggleGroupSingle>
  );
}
