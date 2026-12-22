// Dòng nhãn và số trong thẻ người thuê: dòng đứng yên (Điểm lái, Đăng ký) và dòng mở ra được (Chuyến, Ví).
import { type ReactNode, useState } from "react";
import { Icon } from "@/components/Icon";
import { cn } from "@/lib/utils";

const LINE = "flex items-baseline justify-between gap-3 py-2.5 text-body-lg";

export function Line({
  label,
  bad = false,
  children,
}: {
  label: string;
  bad?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn(LINE, "border-line border-t")}>
      <span className="font-medium text-ink">{label}</span>
      <span className={cn("text-right font-semibold num", bad ? "text-danger-strong" : "text-ink")}>
        {children}
      </span>
    </div>
  );
}

/** Mục mở ra được: bấm cả dòng. */
export function Fold({
  label,
  value,
  start = false,
  locked = false,
  onClose,
  children,
}: {
  label: string;
  value: string;
  start?: boolean;
  /** Đang gửi tiền: chưa cho gập, để form và khóa chống trùng còn nguyên. */
  locked?: boolean;
  onClose?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(start);
  return (
    <div className="border-line border-t">
      <button
        type="button"
        aria-expanded={open}
        disabled={locked}
        onClick={() => {
          setOpen(!open);
          if (open) onClose?.();
        }}
        className={cn(
          LINE,
          "-mx-2 w-[calc(100%+16px)] cursor-pointer rounded-xs px-2 text-left hover:bg-mist",
        )}
      >
        <span className="font-medium text-ink">{label}</span>
        <span className="flex items-center gap-2 font-semibold text-ink num">
          {value}
          <Icon
            name="chev"
            size={14}
            className={cn("shrink-0 text-ink-secondary transition-transform", open && "rotate-90")}
          />
        </span>
      </button>
      {open ? children : null}
    </div>
  );
}
