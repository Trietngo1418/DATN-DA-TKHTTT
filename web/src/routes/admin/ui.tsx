// Mảnh giao diện dùng chung của các màn danh mục, nhật ký, cấu hình: thẻ, ô nhập có lỗi tại ô, bảng.
// Theo DESIGN.md: thẻ trắng bo 24 không viền, ô nhập bo 8 viền kẻ mảnh, lỗi chữ đỏ đậm ngay dưới ô.
// Bộ khung màn danh sách theo luật bố cục R11.2 (research/dashboard-layout-2026-12-14.md): thanh lọc
// cao 40 có số đếm ở cuối, hàng cao đều, phân trang góc dưới phải trong thẻ, trang rỗng giữ đầu cột.
import type * as React from "react";
import { useEffect, useId, useRef, useState } from "react";
import { NavLink } from "react-router";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { SkeletonBar } from "@/components/LoadState";
import { ADMIN_LIST_TEXT as LT } from "@/copy/admin";
import { cn } from "@/lib/utils";
import { isoFromVn, typedVnDate, vnFromIso } from "./dateInput";

export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("rounded-xl bg-card p-card", className)} {...props} />;
}

/** Tiêu đề thẻ 16/600: thấp hơn tên màn 22/600 một bậc rõ (audit 21/12, phân tầng tiêu đề). */
export function CardTitle({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <header className="mb-4 flex min-h-7 items-center justify-between gap-3">
      <h2 className="m-0 font-semibold text-body-lg text-ink">{children}</h2>
      {aside ? <span className="text-body-md text-ink-secondary num">{aside}</span> : null}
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
      <label htmlFor={id} className="font-medium text-body-md text-ink">
        {label}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": describedBy || undefined })}
      {error ? (
        <p id={`${id}-e`} className="text-body-md text-danger-strong">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-h`} className="text-body-md text-ink-tertiary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Lối chữ của web quản trị (luật link 21/12, Design/DESIGN (2).md): chữ đậm màu mực, không gạch chân
 *  thường trực; gạch chân chỉ khi rê chuột hay tiêu điểm bàn phím. */
export const linkClass =
  "rounded-xs font-semibold text-ink no-underline decoration-1 underline-offset-4 hover:underline focus-visible:underline";

/** Bảng dữ liệu: đầu bảng chữ thường 13px màu phụ, hàng cách nhau bằng đường kẻ. */
export const tableClass = "w-full border-collapse text-left text-body-md";
export const thClass =
  "whitespace-nowrap border-line border-b px-3 py-2 font-normal text-body-sm text-ink-secondary";
export const tdClass = "border-line border-b px-3 py-2 align-middle";

/** Hàng của màn danh sách (R11.2): cao 44; cột đầu là người (họ tên trên, email dưới) thì 56. Mọi
 * ô một dòng, cùng trang cùng cao. */
export const rowClass = "h-11 cursor-pointer hover:bg-mist";
export const personRowClass = "h-14 cursor-pointer hover:bg-mist";

/** Ô tìm và ô nhập trên thanh lọc: cao 40. */
export const filterInputClass = cn(inputClass, "h-10 min-h-10");

/** Thẻ danh sách: cao vừa nội dung, dài hơn màn thì co lại và bảng cuộn bên trong (audit 21/12: thẻ
 * không kéo trống tới đáy màn). */
export function ListCard({ className, ...props }: React.ComponentProps<"section">) {
  return <Card className={cn("flex min-h-0 shrink flex-col", className)} {...props} />;
}

/** Thanh lọc cao 40; số đếm chữ thường 14 ở cuối thanh. */
export function ListFilters({
  count,
  children,
}: {
  count?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-2">
      {children}
      {count != null ? (
        <p className="m-0 ml-auto whitespace-nowrap text-body-md text-ink-secondary num">{count}</p>
      ) : null}
    </div>
  );
}

/** Vùng bảng cuộn được giữa thanh lọc và phân trang. Rỗng thì vẫn giữ đầu cột, câu 20px ở giữa. */
export function ListBody({
  head,
  empty,
  dim,
  skeleton,
  children,
}: {
  /** Các ô `th` của đầu bảng. */
  head: React.ReactNode;
  /** Có nội dung thì danh sách rỗng: hiện câu này giữa thẻ thay cho các hàng. */
  empty?: React.ReactNode;
  /** Đang tải trang khác: làm mờ các hàng cũ. */
  dim?: boolean;
  /** Đang tải lần đầu: số cột của khung xương, giữ đầu bảng và cao hàng để bố cục không nhảy. */
  skeleton?: number;
  children?: React.ReactNode;
}) {
  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-y-auto">
      <table className={cn(tableClass, dim && "opacity-60")}>
        <thead className="sticky top-0 z-[1] bg-card">
          <tr>{head}</tr>
        </thead>
        {empty ? null : skeleton ? (
          <tbody aria-hidden>
            {Array.from({ length: 8 }, (_, r) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: hàng giả không có định danh
              <tr key={r} className="h-11">
                {Array.from({ length: skeleton }, (_, c) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: ô giả không có định danh
                  <td key={c} className={tdClass}>
                    <SkeletonBar className={c === 0 ? "w-12" : "w-20"} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ) : (
          <tbody>{children}</tbody>
        )}
      </table>
      {empty ? (
        <div className="flex min-h-[160px] flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
          {empty}
        </div>
      ) : null}
    </div>
  );
}

/** Câu của trang rỗng: 20px, kèm một lối đi tiếp (nút chữ hoặc liên kết) ngay dưới. */
export function ListEmpty({ text, action }: { text: string; action?: React.ReactNode }) {
  return (
    <>
      <p className="m-0 max-w-[520px] text-pretty font-semibold text-ink text-title-dialog">
        {text}
      </p>
      {action}
    </>
  );
}

/** Phân trang ở góc dưới phải, nằm trong thẻ. */
export function ListPager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav
      aria-label={LT.page(page, pages)}
      className="mt-3 flex items-center justify-end gap-3 border-line border-t pt-3"
    >
      <span className="text-body-md text-ink-secondary num">{LT.page(page, pages)}</span>
      <Button variant="ghost" size="md" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {LT.prev}
      </Button>
      <Button variant="ghost" size="md" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {LT.next}
      </Button>
    </nav>
  );
}

/** Ô ngày gõ theo dd/mm/yyyy (ô date của trình duyệt theo ngôn ngữ máy, có máy ra mm/dd/yyyy).
 * Giá trị ra vào là ISO `yyyy-mm-dd`; gõ dở thì chưa đổi giá trị, rời ô khi còn dở thì báo sai. */
export function DateField({
  label,
  value,
  onChange,
  error,
  className,
  id,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  error?: boolean;
  className?: string;
  /** Khi đặt trong `Field`: nối nhãn, lỗi và gợi ý của ô. */
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const [text, setText] = useState(() => vnFromIso(value));
  const [seen, setSeen] = useState(value);
  const [bad, setBad] = useState(false);
  // Giá trị đổi từ ngoài (xóa lọc, quay lại trang) thì chữ trong ô theo.
  if (value !== seen) {
    setSeen(value);
    if (isoFromVn(text) !== value) setText(vnFromIso(value));
  }
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      id={id}
      aria-label={id ? undefined : label}
      aria-describedby={describedBy}
      aria-invalid={bad || !!error || !!invalid}
      placeholder={LT.datePlaceholder}
      value={text}
      onChange={(e) => {
        const next = typedVnDate(e.target.value);
        setText(next);
        setBad(false);
        const iso = isoFromVn(next);
        if (next === "") onChange("");
        else if (iso) onChange(iso);
      }}
      onBlur={() => setBad(text !== "" && !isoFromVn(text))}
      className={cn(filterInputClass, "w-[124px] px-3", className)}
    />
  );
}

/** Tab dạng viên thuốc là liên kết (mỗi tab một đường dẫn), mục đang ở nền mist viền mực chữ đậm. */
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
              isActive
                ? "bg-mist font-semibold text-ink ring-1 ring-ink ring-inset"
                : "text-ink-secondary hover:text-ink",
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
  className,
}: {
  label: string;
  value: V;
  onChange: (v: V) => void;
  options: readonly { value: V; label: string }[];
  className?: string;
}) {
  return (
    <label
      className={cn(
        "relative inline-flex min-h-11 items-center rounded-pill bg-card pr-9 pl-4 text-button-md font-medium text-ink hover:bg-mist",
        className,
      )}
    >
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

/** Ô lọc của màn danh sách: `PillSelect` cao 40 có mục "Mọi …" đầu tiên, viền mực khi đang lọc. */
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
        className="h-10 min-h-10"
      />
    </span>
  );
}

/** Dòng chữ to đầu danh sách của trang gộp (Chuyến, Người thuê). */
export const leadClass =
  "m-0 mb-3.5 font-display-type text-display-xs text-ink uppercase leading-[1.04]";

/** Dòng bấm để mở bên phải: dòng đang mở viền mực, dòng vừa đổi nháy xanh một lần. */
export function pickRowClass(selected: boolean, flash: boolean): string {
  return cn(
    "-mx-3 grid w-[calc(100%+24px)] cursor-pointer items-center gap-2 border-line min-[1300px]:gap-3 border-t px-3 py-1.5 text-left hover:bg-mist",
    selected && "rounded-sm bg-mist ring-2 ring-ink ring-inset",
    flash && "motion-safe:animate-[job-flash_1.6s_ease-out]",
  );
}

/** Ô tìm: gõ xong 0,3 giây mới lọc. */
export function SearchPill({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: string;
  onChange: (q: string) => void;
  className?: string;
}) {
  const [typed, setTyped] = useState(value);
  const box = useRef<HTMLInputElement>(null);
  const send = useRef(onChange);
  useEffect(() => {
    send.current = onChange;
  });
  useEffect(() => {
    if (document.activeElement !== box.current) setTyped(value);
  }, [value]);
  useEffect(() => {
    if (typed.trim() === value) return;
    const t = window.setTimeout(() => send.current(typed), 300);
    return () => window.clearTimeout(t);
  }, [typed, value]);
  return (
    <input
      ref={box}
      type="search"
      value={typed}
      placeholder={label}
      aria-label={label}
      onChange={(e) => setTyped(e.target.value)}
      className={cn(
        "h-11 w-[210px] rounded-nav border-0 bg-card px-[18px] text-body-md text-ink placeholder:text-ink-tertiary",
        className,
      )}
    />
  );
}
