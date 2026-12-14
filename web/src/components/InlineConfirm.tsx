// Bước hỏi lại tại chỗ (DESIGN.md `inline-confirm`): khối `danger-surface` bo 16px mở ngay trong
// panel xe. Câu hỏi gọi tên xe, dòng phụ nói hậu quả, hai nút có nhãn cụ thể: nút nguy hiểm
// ("Khóa N-08") và "Hủy" (viền). Tiêu điểm đặt sẵn vào "Hủy"; Esc là hủy.
import type * as React from "react";
import { useEffect, useId, useRef } from "react";
import { OVERLAY_TEXT } from "@/copy/overlay";
import { useEscapeWithin } from "@/lib/useEscapeWithin";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
import { Icon } from "./Icon";

export type InlineConfirmProps = {
  question: string;
  consequence?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Đang gửi lệnh: khóa cả hai nút. */
  busy?: boolean;
  className?: string;
};

export function InlineConfirm({
  question,
  consequence,
  confirmLabel,
  cancelLabel = OVERLAY_TEXT.cancel,
  onConfirm,
  onCancel,
  busy = false,
  className,
}: InlineConfirmProps) {
  const id = useId();
  const rootRef = useRef<HTMLFieldSetElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);
  useEscapeWithin(rootRef, busy ? undefined : onCancel);
  return (
    <fieldset
      ref={rootRef}
      aria-labelledby={`${id}-q`}
      aria-describedby={consequence ? `${id}-c` : undefined}
      className={cn("m-0 min-w-0 rounded-lg border-0 bg-danger-surface p-3", className)}
    >
      <div className="flex items-start gap-2">
        <Icon name="alert" size={18} className="mt-0.5 text-danger-strong" />
        <div className="flex flex-col gap-0.5">
          <b id={`${id}-q`} className="text-body-md font-semibold">
            {question}
          </b>
          {consequence ? (
            <p id={`${id}-c`} className="text-help text-ink-secondary">
              {consequence}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button variant="danger" size="md" className="flex-1" onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </Button>
        <Button ref={cancelRef} variant="ghost" size="md" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
      </div>
    </fieldset>
  );
}
