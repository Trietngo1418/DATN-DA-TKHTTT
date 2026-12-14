// Bảng nổi (DESIGN.md `floating-panel`): thẻ trắng bo 24px đặt trên bản đồ hoặc cảnh 3D, đệm
// 16px, không bóng. Có `onClose` thì có nút đóng, và Esc đóng khi tiêu điểm nằm trong bảng.
import type * as React from "react";
import { useRef } from "react";
import { OVERLAY_TEXT } from "@/copy/overlay";
import { useEscapeWithin } from "@/lib/useEscapeWithin";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

export type FloatingPanelProps = Omit<React.ComponentProps<"section">, "title"> & {
  /** Nhãn mono ở góc trái trên, ví dụ "Hàng việc · 5 đang mở". */
  title?: React.ReactNode;
  /** Nhãn mono ở góc phải trên, ví dụ "tuổi / hạn". */
  aside?: React.ReactNode;
  onClose?: () => void;
};

export function FloatingPanel({
  title,
  aside,
  onClose,
  className,
  children,
  ...props
}: FloatingPanelProps) {
  const ref = useRef<HTMLElement>(null);
  useEscapeWithin(ref, onClose);
  return (
    <section ref={ref} className={cn("rounded-xl bg-card p-panel text-ink", className)} {...props}>
      {title || aside || onClose ? (
        <header className="mb-2 flex min-h-6 items-center justify-between gap-3">
          {title ? (
            <h2 className="font-mono text-label-mono-sm text-ink uppercase">{title}</h2>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {aside ? (
              <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">
                {aside}
              </span>
            ) : null}
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label={OVERLAY_TEXT.close}
                className="-my-2 -mr-2 inline-flex size-touch cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:bg-mist hover:text-ink md:size-9"
              >
                <Icon name="x" size={18} />
              </button>
            ) : null}
          </div>
        </header>
      ) : null}
      {children}
    </section>
  );
}
