// Thanh bên quản trị (DESIGN.md `admin-rail`): thẻ trắng bo 28px rộng 232px, nhãn nhóm chữ thường
// 13px, mục bo 12px, mục đang ở nền mist chữ đậm (màu mực chỉ cho nút chính), huy hiệu số đỏ, ô
// người dùng nền mist ở đáy. Mục là NavLink nên
// mục đang ở tự đổi theo đường dẫn và có `aria-current="page"`. Mục không có quyền thì không
// truyền vào (EXPERIENCE.md: không có màn "bị chặn"). Màn thấp thì chỉ danh sách mục cuộn, ô người
// dùng (đổi mật khẩu, đăng xuất) luôn thấy ở đáy.
import type * as React from "react";
import { NavLink } from "react-router";
import { OVERLAY_TEXT } from "@/copy/overlay";
import { cn } from "@/lib/utils";
import { BadgeCount } from "./BadgeCount";

export type RailItem = {
  to: string;
  label: string;
  /** Số chưa xử lý; 0 hoặc bỏ trống thì không hiện. */
  badge?: number;
  badgeLabel?: (n: number) => string;
  /** Chỉ sáng khi đúng đường dẫn, không sáng ở trang con. */
  end?: boolean;
};

export type RailGroup = { label: string; items: RailItem[] };

export type AdminRailProps = {
  brand: React.ReactNode;
  groups: RailGroup[];
  user: { initials: string; name: string; role: string };
  /** Lối của ô người dùng (đổi mật khẩu, đăng xuất), xếp dưới tên trong cùng ô. */
  userActions?: React.ReactNode;
  className?: string;
};

export function AdminRail({ brand, groups, user, userActions, className }: AdminRailProps) {
  return (
    <aside
      className={cn(
        "flex w-[232px] shrink-0 flex-col gap-px rounded-2xl bg-card px-3 pt-[18px] pb-3",
        className,
      )}
    >
      <div className="flex shrink-0 items-center gap-2.5 px-2 pb-2">{brand}</div>
      <nav
        aria-label={OVERLAY_TEXT.railNav}
        className="-mx-1 flex min-h-0 flex-1 flex-col gap-px overflow-y-auto px-1"
      >
        {groups.map((g) => (
          <div key={g.label} className="flex flex-col gap-px">
            <span className="px-3 pt-2 pb-0.5 text-body-sm text-ink-tertiary">{g.label}</span>
            {g.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-9 shrink-0 items-center justify-between gap-2 rounded-md px-3 py-1.5 text-body-md font-medium",
                    isActive
                      ? "bg-mist font-semibold text-ink"
                      : "text-ink-secondary hover:bg-mist/60 hover:text-ink",
                  )
                }
              >
                <span className="truncate">{item.label}</span>
                {item.badge && item.badgeLabel ? (
                  <BadgeCount count={item.badge} label={item.badgeLabel} />
                ) : null}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-2 flex shrink-0 flex-col gap-2 rounded-toast bg-mist p-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-ink font-semibold text-body-sm text-card"
          >
            {user.initials}
          </span>
          <span className="flex min-w-0 flex-col">
            <b className="truncate text-body-sm font-semibold">{user.name}</b>
            <span className="text-body-sm text-ink-secondary">{user.role}</span>
          </span>
        </div>
        {userActions}
      </div>
    </aside>
  );
}
