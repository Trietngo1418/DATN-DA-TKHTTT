// Dòng danh sách điều hướng (luật link 21/12/2026): cả dòng bấm được, dấu › ở bên phải, tên dòng
// không gạch chân. Dòng cách nhau bằng đường kẻ; đặt nhiều dòng liền nhau trong một <ul>.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Icon } from "@/components/Icon";
import { cn } from "@/lib/utils";

export function NavRow({
  to,
  children,
  detail,
  onClick,
  className,
}: {
  to: string;
  children: ReactNode;
  /** Giá trị phụ đặt sát dấu ›, ví dụ số dư hay số việc. */
  detail?: ReactNode;
  /** Ví dụ đóng menu tài khoản khi chọn một dòng. */
  onClick?: () => void;
  className?: string;
}) {
  return (
    <li className={cn("list-none border-line border-t first:border-t-0", className)}>
      <Link
        to={to}
        onClick={onClick}
        className="flex min-h-touch items-center justify-between gap-3 py-3 text-body-lg font-medium text-ink no-underline hover:text-ink-secondary"
      >
        <span className="min-w-0">{children}</span>
        <span className="flex shrink-0 items-center gap-2 text-ink-tertiary">
          {detail ? <span className="text-body-md text-ink-secondary">{detail}</span> : null}
          <Icon name="chev" size={18} />
        </span>
      </Link>
    </li>
  );
}
