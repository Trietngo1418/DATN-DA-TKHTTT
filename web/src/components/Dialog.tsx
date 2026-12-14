// Hộp thoại (DESIGN.md `dialog`): thẻ trắng bo 22px, nổi ở đáy màn điện thoại, giữa màn ở laptop.
// Tiêu đề chữ thường `title-dialog`; mỗi lý do một dòng; một nút chính và một lối phụ ở `actions`.
// Luôn có nút đóng; Esc đóng (Radix). Mỗi lúc chỉ một hộp thoại mở (`lib/dialogStack`).
import { Dialog as DialogPrimitive } from "radix-ui";
import type * as React from "react";
import { useEffect, useRef } from "react";
import { OVERLAY_TEXT } from "@/copy/overlay";
import { claimDialog } from "@/lib/dialogStack";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

export type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Bọc mã xe trong `whitespace-nowrap` để "N-05" không gãy ở gạch nối. */
  title: React.ReactNode;
  /** Câu phụ ngay dưới tiêu đề; trình đọc màn hình đọc kèm tiêu đề. */
  description?: string;
  children?: React.ReactNode;
  /** Nút chính và lối phụ, xếp dọc trên điện thoại. */
  actions?: React.ReactNode;
  className?: string;
};

/** Giành chỗ khi mở, nhả khi đóng: hộp thoại mới mở thì hộp thoại cũ nhận `onOpenChange(false)`. */
export function useSingleDialog(open: boolean, onOpenChange: (open: boolean) => void) {
  const latest = useRef(onOpenChange);
  latest.current = onOpenChange;
  useEffect(() => {
    if (!open) return;
    return claimDialog(() => latest.current(false));
  }, [open]);
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  actions,
  className,
}: DialogProps) {
  useSingleDialog(open, onOpenChange);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/40 motion-safe:animate-[fade-in_150ms_ease-out]" />
        <DialogPrimitive.Content
          // Không có câu phụ thì bỏ hẳn aria-describedby (Radix cảnh báo khi trỏ vào chỗ trống).
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn(
            "fixed z-50 flex flex-col gap-4 rounded-dialog bg-card p-card text-ink outline-none",
            // Điện thoại: thẻ nổi ở đáy, cách mép 12px. Laptop: giữa màn, rộng tối đa 440px.
            "inset-x-3 bottom-3 max-h-[85dvh] overflow-y-auto",
            "md:inset-x-auto md:bottom-auto md:top-1/2 md:left-1/2 md:w-[440px] md:-translate-x-1/2 md:-translate-y-1/2",
            "motion-safe:animate-[rise-in_180ms_ease-out]",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <DialogPrimitive.Title className="text-title-dialog font-semibold">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="text-body-md text-ink-secondary">
                  {description}
                </DialogPrimitive.Description>
              ) : null}
            </div>
            <DialogPrimitive.Close
              className="-mt-2 -mr-2 inline-flex size-touch shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:bg-mist hover:text-ink"
              aria-label={OVERLAY_TEXT.close}
            >
              <Icon name="x" />
            </DialogPrimitive.Close>
          </div>
          {children}
          {actions ? (
            <div className="flex flex-col gap-2 md:flex-row-reverse md:items-center">{actions}</div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Một lý do trong hộp thoại: biểu tượng bên trái, chữ bên phải. */
export function DialogReason({
  icon = "alert",
  children,
}: {
  icon?: React.ComponentProps<typeof Icon>["name"];
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 border-line border-t py-3 text-body-md first:border-t-0 first:pt-0">
      <Icon name={icon} size={18} className="mt-0.5 shrink-0 text-danger-strong" />
      <span>{children}</span>
    </li>
  );
}
