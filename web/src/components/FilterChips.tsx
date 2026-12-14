// Bộ lọc Loại xe: "Tất cả" + ba Loại xe kèm số xe, chỉ chọn một. Nền mist bo 40, mục chọn tô mực.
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
  className?: string;
};

export function FilterChips({ options, value, onValueChange, label, className }: FilterChipsProps) {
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
            "data-[state=on]:bg-ink data-[state=on]:text-card md:min-h-9",
          )}
        >
          {o.icon}
          {o.label}
          {o.count !== undefined ? (
            <span className="sr-only font-mono text-label-mono-sm text-ink-tertiary num group-data-[state=on]:text-card/75 sm:not-sr-only">
              {o.count}
            </span>
          ) : null}
        </ToggleGroupItem>
      ))}
    </ToggleGroupSingle>
  );
}
