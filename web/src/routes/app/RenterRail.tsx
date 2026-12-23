// Thanh bên trái của app người thuê trên laptop (story 4.18, UX-DR28, mockup app-desktop): thay menu
// ảnh đại diện từ 1024px. Thẻ trắng bo lớn nổi bên trái: tên dịch vụ, các mục menu (mục đang ở tô
// mực, Ví kèm số dư, đang có Chuyến thì "Đi xe" là chuyến đó, kèm mã xe), ô người dùng ở đáy mở Hồ sơ và Đăng
// xuất. Dưới 1024px thanh ẩn, menu ảnh đại diện vẫn như cũ. Chỉ Người thuê thấy thanh.
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router";
import { type ProfileOut, useLogout, useSession } from "@/api/account";
import { useWallet } from "@/api/renter";
import { useCurrentTrip } from "@/api/trips";
import { BrandMark } from "@/components/BrandMark";
import {
  RENTER_MENU_TEXT as M,
  RENTER_KIND_TEXT,
  SIGN_OUT_TEXT,
  RAIL_TEXT as T,
} from "@/copy/account";
import { BRAND } from "@/copy/landing";
import { TABS_TEXT } from "@/copy/ride";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Avatar } from "./AccountBar";
import { RENTER_MENU, RENTER_PATHS } from "./menu";
import { APP_PATHS } from "./paths";

/** Lề trái của nội dung khi có thanh bên (16 + 248 + 32). */
export const RAIL_GUTTER = "lg:pl-[296px]";

/** Người thuê đã đăng nhập: màn có thanh bên trái trên laptop. */
export function useHasRail(): boolean {
  return useSession().data?.role === "renter";
}

/** Mục đang ở: "Đi xe" là `/app`, link QR `/app/x/...` và bước chọn xe `/app/di/...`; mục khác là đường
 *  dẫn đó và màn con. */
export function railActive(pathname: string, to: string): boolean {
  if (to === APP_PATHS.map)
    return pathname === to || pathname.startsWith("/app/x/") || pathname.startsWith("/app/di/");
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function RenterRail() {
  const user = useSession().data;
  return user?.role === "renter" ? <Rail user={user} /> : null;
}

function Rail({ user }: { user: ProfileOut }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const logout = useLogout(useQueryClient());
  const trip = useCurrentTrip().data ?? null;
  const w = useWallet().data;
  const name = user.full_name || user.email;

  const items: { to: string; label: string; extra?: string; danger?: boolean }[] = [
    trip
      ? { to: APP_PATHS.trip, label: TABS_TEXT.ride, extra: trip.vehicle_code }
      : { to: APP_PATHS.map, label: TABS_TEXT.ride },
    ...RENTER_MENU.filter((k) => k !== "profile").map((k) => ({
      to: RENTER_PATHS[k],
      label: M[k],
      ...(k === "wallet" && w
        ? w.debt > 0
          ? { extra: T.debt(formatMoney(w.debt)), danger: true }
          : { extra: formatMoney(w.balance) }
        : {}),
    })),
  ];

  return (
    <aside className="fixed top-4 bottom-4 left-4 z-20 hidden w-[248px] flex-col gap-6 overflow-y-auto rounded-3xl bg-card px-4 py-5 lg:flex">
      <Link
        to="/"
        aria-label={T.home}
        className="flex items-center gap-3 px-2 font-display-type text-[22px] uppercase leading-none text-ink no-underline"
      >
        <BrandMark />
        {BRAND}
      </Link>
      <nav aria-label={T.nav}>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {items.map((it) => {
            const on = railActive(pathname, it.to);
            return (
              <li key={it.to}>
                <Link
                  to={it.to}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex min-h-touch items-center justify-between gap-3 rounded-md px-3.5 py-2.5 text-body-md font-medium no-underline",
                    on
                      ? "bg-mist font-semibold text-ink"
                      : "text-ink-secondary hover:bg-mist/60 hover:text-ink",
                  )}
                >
                  <span>{it.label}</span>
                  {it.extra ? (
                    <span
                      className={cn(
                        "num shrink-0 text-body-sm",
                        it.danger ? "font-semibold text-danger-strong" : null,
                      )}
                    >
                      {it.extra}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="mt-auto flex flex-col gap-1 rounded-xl bg-mist p-2">
        <Link
          to={RENTER_PATHS.profile}
          aria-label={T.profile}
          aria-current={railActive(pathname, RENTER_PATHS.profile) ? "page" : undefined}
          className="flex min-h-touch items-center gap-3 rounded-md p-2 text-ink no-underline hover:bg-card"
        >
          <Avatar user={user} />
          <span className="min-w-0">
            <span className="block truncate text-body-md font-semibold">{name}</span>
            {user.renter_kind ? (
              <span className="block truncate text-body-sm text-ink-secondary">
                {RENTER_KIND_TEXT[user.renter_kind]}
              </span>
            ) : null}
          </span>
        </Link>
        <button
          type="button"
          disabled={logout.isPending}
          onClick={() =>
            logout.mutate(undefined, {
              onSettled: () => navigate("/app/dang-nhap", { replace: true }),
            })
          }
          className="flex min-h-touch cursor-pointer items-center rounded-md px-3 text-left text-body-md text-ink-secondary hover:bg-card hover:text-ink"
        >
          {logout.isPending ? SIGN_OUT_TEXT.signingOut : M.signOut}
        </button>
      </div>
    </aside>
  );
}
