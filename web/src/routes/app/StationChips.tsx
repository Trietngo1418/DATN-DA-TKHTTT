// Chọn một Bãi xe bằng các nút tròn dạng radio (màn Chọn điểm đến NT-05, hộp chọn điểm đến giữa
// chuyến; màn Báo hỏng dùng lại cho loại lỗi). Mỗi nút cao tối thiểu 44px; bàn phím đi bằng phím
// mũi tên như radio thường.
import { useId } from "react";
import { cn } from "@/lib/utils";

export function StationChips({
  legend,
  options,
  value,
  onChange,
  disabled,
  hideLegend = false,
}: {
  legend: string;
  /** Tên nhóm chỉ cho trình đọc màn hình (tiêu đề màn đã nói cùng ý). */
  hideLegend?: boolean;
  options: readonly { id: string; name: string }[];
  value: string | null;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="m-0 border-0 p-0" disabled={disabled}>
      <legend
        className={cn("mb-3 p-0 text-body-md font-semibold text-ink", hideLegend && "sr-only")}
      >
        {legend}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value === o.id;
          return (
            <label
              key={o.id}
              className={cn(
                "inline-flex min-h-touch cursor-pointer items-center rounded-pill border-[1.5px] px-4 text-body-md has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink",
                on
                  ? "border-ink bg-mist font-semibold text-ink"
                  : "border-line bg-card text-ink hover:border-ink-tertiary",
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.id}
                checked={on}
                onChange={() => onChange(o.id)}
                className="sr-only"
              />
              {o.name}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
