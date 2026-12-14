// Ô nhập có nhãn, dòng gợi ý và dòng lỗi (DESIGN.md: ô nhập bo 12, cao tối thiểu 44px).
// Chữ 16px để Safari trên iPhone không tự phóng to khi chạm vào ô. Lỗi đọc qua aria-describedby.
import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { cn } from "@/lib/utils";

type TextFieldProps = Omit<ComponentProps<"input">, "children"> & {
  label: string;
  hint?: string;
  error?: string | null;
  /** Nút nhỏ đặt trong ô, bên phải (ví dụ hiện mật khẩu). */
  trailing?: ReactNode;
};

export function TextField({
  label,
  hint,
  error,
  trailing,
  id,
  className,
  ...input
}: TextFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  // Có lỗi thì lỗi thay chỗ dòng gợi ý, không hiện cả hai.
  const hintId = hint && !error ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={fieldId} className="text-body-md font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={[errorId, hintId].filter(Boolean).join(" ") || undefined}
          className={cn(
            "min-h-touch w-full rounded-md border-[1.5px] bg-card px-4 text-body-lg text-ink",
            "placeholder:text-ink-tertiary disabled:bg-mist disabled:text-ink-tertiary",
            error
              ? "border-danger-strong"
              : "border-line hover:border-ink-tertiary focus-visible:border-ink",
            trailing ? "pr-20" : null,
          )}
          {...input}
        />
        {trailing ? (
          <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="m-0 text-help text-danger-strong">
          {error}
        </p>
      ) : null}
      {hintId ? (
        <p id={hintId} className="m-0 text-help text-ink-tertiary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type PasswordFieldProps = Omit<TextFieldProps, "type" | "trailing"> & {
  showLabel: string;
  hideLabel: string;
};

/** Ô mật khẩu có nút hiện, ẩn (chữ, vì bộ 15 biểu tượng không có con mắt). */
export function PasswordField({ showLabel, hideLabel, ...props }: PasswordFieldProps) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      {...props}
      type={shown ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-pressed={shown}
          className="min-h-touch cursor-pointer rounded-sm px-3 text-body-sm font-medium text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink"
        >
          {shown ? hideLabel : showLabel}
        </button>
      }
    />
  );
}

type CheckboxFieldProps = Omit<ComponentProps<"input">, "type" | "children"> & {
  label: ReactNode;
  hint?: string;
  error?: string | null;
};

/** Ô tích có nhãn; cả hàng là vùng chạm 44px. */
export function CheckboxField({ label, hint, error, id, className, ...input }: CheckboxFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const noteId = error || hint ? `${fieldId}-note` : undefined;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex min-h-touch items-start gap-3 py-2.5">
        <input
          id={fieldId}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={noteId}
          className="mt-px size-5 shrink-0 cursor-pointer accent-ink"
          {...input}
        />
        <label htmlFor={fieldId} className="cursor-pointer text-body-md text-ink">
          {label}
        </label>
      </div>
      {error || hint ? (
        <p
          id={noteId}
          className={cn("m-0 pl-8 text-help", error ? "text-danger-strong" : "text-ink-tertiary")}
        >
          {error ?? hint}
        </p>
      ) : null}
    </div>
  );
}
