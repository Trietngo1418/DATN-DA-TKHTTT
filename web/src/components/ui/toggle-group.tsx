// Nhóm chọn một theo khuôn shadcn/ui, dựng trên Radix ToggleGroup (bàn phím, aria sẵn có).
// Kiểu dáng do linh kiện dự án truyền vào (`SegmentedToggle`, `FilterChips`).
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

type SingleRootProps = Omit<
  React.ComponentProps<typeof ToggleGroupPrimitive.Root>,
  "type" | "value" | "defaultValue" | "onValueChange"
> & {
  value: string;
  onValueChange: (value: string) => void;
};

/** Luôn có đúng một mục được chọn: bấm lại mục đang chọn không bỏ chọn. */
export function ToggleGroupSingle({ value, onValueChange, className, ...props }: SingleRootProps) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      value={value}
      onValueChange={(next: string) => {
        if (next) onValueChange(next);
      }}
      className={cn("inline-flex items-center", className)}
      {...props}
    />
  );
}

export function ToggleGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return <ToggleGroupPrimitive.Item className={cn(className)} {...props} />;
}
