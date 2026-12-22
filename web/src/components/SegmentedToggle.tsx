// Công tắc phân đoạn: nền card bo 40, mục đang chọn nền mist viền mực chữ đậm (màu mực đặc chỉ cho
// nút chính, audit 21/12). Luôn có đúng một mục được chọn.
import { ToggleGroupItem, ToggleGroupSingle } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export type SegmentOption = { value: string; label: string; disabled?: boolean };

type SegmentedToggleProps = {
  options: readonly SegmentOption[];
  value: string;
  onValueChange: (value: string) => void;
  /** Bấm lại đúng mục đang chọn (bản đồ 3D: bay về Cơ sở đang xem). */
  onReselect?: (value: string) => void;
  label: string;
  className?: string;
};

export function SegmentedToggle({
  options,
  value,
  onValueChange,
  onReselect,
  label,
  className,
}: SegmentedToggleProps) {
  return (
    <ToggleGroupSingle
      value={value}
      onValueChange={onValueChange}
      aria-label={label}
      className={cn("max-w-full gap-1 rounded-pill bg-card p-1", className)}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          onClick={onReselect && o.value === value ? () => onReselect(o.value) : undefined}
          className={cn(
            "min-h-touch cursor-pointer whitespace-nowrap rounded-pill px-3 md:min-h-10 md:px-4 text-button-md font-medium transition-colors",
            "text-ink-secondary hover:text-ink",
            "data-[state=on]:bg-mist data-[state=on]:font-semibold data-[state=on]:text-ink data-[state=on]:ring-1 data-[state=on]:ring-ink data-[state=on]:ring-inset",
            "disabled:cursor-not-allowed disabled:text-ink-tertiary disabled:opacity-60",
          )}
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroupSingle>
  );
}
