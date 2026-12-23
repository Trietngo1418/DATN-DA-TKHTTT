// Số tiền lớn: số display Barlow, tabular-nums, chữ "đ" luôn thường (kể cả khi tiêu đề in hoa),
// và luôn có dòng cách tính bằng tiền bên dưới (DESIGN.md money-figure). Không đặt nhãn trên số
// (audit 21/12); số cần ngữ cảnh thì nhãn là chữ thường 13px ngay sau số.
import { Fragment } from "react";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type MoneyFigureProps = {
  amount: number;
  /** Dòng cách tính, ví dụ từ `formatFareBreakdown`. Bỏ trống khi cách tính là các dòng riêng ngay
   *  bên dưới (màn Kết thúc chuyến) hoặc chuyến chưa xong. */
  breakdown?: string;
  label?: string;
  /** Tên của số cho trình đọc màn hình khi không có nhãn hiện ra. */
  srLabel?: string;
  /** `lg`: cỡ md trên điện thoại, lớn hơn trên laptop (màn Chuyến đang chạy). */
  size?: "lg" | "md" | "sm" | "xs";
  className?: string;
};

const SIZE = {
  lg: "text-display-md lg:text-display-lg",
  md: "text-display-md",
  sm: "text-display-sm",
  xs: "text-display-xs",
} as const;

export function MoneyFigure({
  amount,
  breakdown,
  label,
  srLabel,
  size = "md",
  className,
}: MoneyFigureProps) {
  return (
    <figure className={cn("m-0", className)}>
      <p className={cn("m-0 font-display-type uppercase leading-none text-ink num", SIZE[size])}>
        {formatNumber(amount)}
        <span className="normal-case">đ</span>
      </p>
      {label ? (
        <figcaption className="mt-2 font-medium text-body-sm text-ink">{label}</figcaption>
      ) : srLabel ? (
        <figcaption className="sr-only">{srLabel}</figcaption>
      ) : null}
      {breakdown ? (
        <p
          className={cn("text-pretty text-body-sm text-ink-secondary num", label ? "mt-1" : "mt-3")}
        >
          {breakdown.split(" + ").map((part, i) => (
            // Chỗ ngắt dòng chỉ nằm giữa các vế, không giữa số và đơn vị.
            <Fragment key={part}>
              {i > 0 ? " + " : null}
              <span className="whitespace-nowrap">{part}</span>
            </Fragment>
          ))}
        </p>
      ) : null}
    </figure>
  );
}
