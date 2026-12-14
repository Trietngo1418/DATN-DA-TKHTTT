// Bảng trượt (DESIGN.md `bottom-sheet`): thẻ trắng bo 24px hai góc trên, sát đáy màn. Dùng cho
// thẻ xe trên điện thoại và bảng của trang mở đầu ở khổ dọc. Esc và nút đóng đều đóng (Radix).
// `modal={false}` khi bản đồ phía sau vẫn phải chạm được (thẻ xe).
import { Dialog as DialogPrimitive } from "radix-ui";
import type * as React from "react";
import { OVERLAY_TEXT } from "@/copy/overlay";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

export type BottomSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Tên bảng cho trình đọc màn hình; hiện ra khi `showTitle`. */
  title: string;
  showTitle?: boolean;
  modal?: boolean;
  children: React.ReactNode;
  className?: string;
};

export function BottomSheet({
  open,
  onOpenChange,
  title,
  showTitle = false,
  modal = true,
  children,
  className,
}: BottomSheetProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} modal={modal}>
      <DialogPrimitive.Portal>
        {modal ? <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-ink/30" /> : null}
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // Không modal: bấm ra bản đồ phía sau không đóng bảng.
          onInteractOutside={modal ? undefined : (e) => e.preventDefault()}
          className={cn(
            "fixed inset-x-0 bottom-0 z-40 mx-auto flex max-h-[85dvh] w-full max-w-[560px] flex-col",
            "rounded-t-xl bg-card px-panel pt-2 pb-[max(16px,env(safe-area-inset-bottom))] text-ink outline-none",
            "motion-safe:animate-[rise-in_200ms_ease-out]",
            className,
          )}
        >
          <div className="flex items-center justify-between">
            <span aria-hidden className="mx-auto h-1 w-10 rounded-full bg-line" />
          </div>
          <div className="flex items-start justify-between gap-4">
            <DialogPrimitive.Title
              className={showTitle ? "pt-2 text-title-dialog font-semibold" : "sr-only"}
            >
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close
              className="-mr-2 ml-auto inline-flex size-touch shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:bg-mist hover:text-ink"
              aria-label={OVERLAY_TEXT.close}
            >
              <Icon name="x" />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 overflow-y-auto">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
