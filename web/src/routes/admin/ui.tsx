// Mảnh giao diện dùng chung của các màn danh mục, nhật ký, cấu hình: thẻ, ô nhập có lỗi tại ô, bảng.
// Theo DESIGN.md: thẻ trắng bo 24 không viền, ô nhập bo 8 viền kẻ mảnh, lỗi chữ đỏ đậm ngay dưới ô.
import type * as React from "react";
import { useId } from "react";
import { NavLink } from "react-router";
import { Icon } from "@/components/Icon";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("rounded-xl bg-card p-card", className)} {...props} />;
}

export function CardTitle({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <header className="mb-3 flex min-h-6 items-center justify-between gap-3">
      <h2 className="font-mono text-label-mono-sm text-ink uppercase">{children}</h2>
      {aside ? (
        <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{aside}</span>
      ) : null}
    </header>
  );
}

export const inputClass = cn(
  "min-h-11 w-full rounded-sm border border-line bg-card px-3 text-body-md text-ink num",
  "hover:border-ink-tertiary focus-visible:border-ink",
  "aria-[invalid=true]:border-danger-strong disabled:bg-mist disabled:text-ink-tertiary",
);

type FieldProps = {
  label: string;
  /** Chữ gợi ý dưới ô (miền hợp lệ, đơn vị). */
  hint?: string;
  error?: string | null;
  className?: string;
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => React.ReactNode;
};

/** Ô có nhãn, gợi ý và lỗi tại ô; trình đọc màn hình đọc lỗi kèm ô. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const describedBy = [error ? `${id}-e` : null, hint ? `${id}-h` : null].filter(Boolean).join(" ");
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={id} className="text-body-sm font-medium text-ink">
        {label}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": describedBy || undefined })}
      {error ? (
        <p id={`${id}-e`} className="text-help text-danger-strong">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-h`} className="text-help text-ink-tertiary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Bảng dữ liệu: đầu bảng mono 11px, hàng cách nhau bằng đường kẻ. */
export const tableClass = "w-full border-collapse text-left text-body-md";
export const thClass =
  "whitespace-nowrap border-line border-b px-3 py-2 font-mono text-label-mono-sm font-normal text-ink-tertiary uppercase";
export const tdClass = "border-line border-b px-3 py-2.5 align-middle";

/** Tab dạng viên thuốc là liên kết (mỗi tab một đường dẫn), mục đang ở tô mực. */
export function PillTabs({
  label,
  items,
}: {
  label: string;
  items: readonly { to: string; label: string }[];
}) {
  return (
    <nav aria-label={label} className="inline-flex gap-1 rounded-pill bg-card p-1">
      {items.map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          end
          className={({ isActive }) =>
            cn(
              "inline-flex min-h-10 items-center rounded-pill px-4 text-button-md font-medium",
              isActive ? "bg-ink text-card" : "text-ink-secondary hover:text-ink",
            )
          }
        >
          {i.label}
        </NavLink>
      ))}
    </nav>
  );
}

/** Ô chọn dạng viên thuốc trên thanh công cụ (lọc loại, chọn Cơ sở): nền card, mũi tên bên phải. */
export function PillSelect<V extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: V;
  onChange: (v: V) => void;
  options: readonly { value: V; label: string }[];
}) {
  return (
    <label className="relative inline-flex min-h-11 items-center rounded-pill bg-card pr-9 pl-4 text-button-md font-medium text-ink hover:bg-mist">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as V)}
        className="cursor-pointer appearance-none bg-transparent py-2 outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="down" size={16} className="pointer-events-none absolute right-3.5" />
    </label>
  );
}

/** Ô lọc của màn danh sách: `PillSelect` có mục "Mọi …" đầu tiên, viền mực khi đang lọc. */
export function FilterSelect({
  label,
  value,
  all,
  options,
  onChange,
}: {
  label: string;
  value: string;
  all: string;
  options: readonly { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <span className={cn("rounded-pill", value ? "ring-1 ring-ink" : "ring-1 ring-line")}>
      <PillSelect
        label={label}
        value={value}
        onChange={onChange}
        options={[{ value: "", label: all }, ...options]}
      />
    </span>
  );
}
