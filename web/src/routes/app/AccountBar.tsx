// Góc trên của app người thuê (UX-DR28): Khách thấy nút "Đăng nhập"; Người thuê thấy chuông (số
// chưa đọc) và ảnh đại diện mở menu toàn màn 7 mục; nhân viên thấy lối sang web quản trị. Kèm dải
// báo mất mạng và đăng ký service worker của vỏ app.
import { useQueryClient } from "@tanstack/react-query";
import { Dialog } from "radix-ui";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { type ProfileOut, useLogout, useSession } from "@/api/account";
import { ApiError } from "@/api/client";
import { renterKeys, setUnread, useNotifications } from "@/api/renter";
import { useStreamEvents } from "@/api/stream";
import { BadgeCount } from "@/components/BadgeCount";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { NavRow } from "@/components/NavRow";
import { RENTER_MENU_TEXT as M, RENTER_KIND_TEXT, SHELL_TEXT as T } from "@/copy/account";
import { initials } from "@/lib/account";
import { useOnline } from "@/lib/online";
import { cn } from "@/lib/utils";
import { registerAppShell } from "@/pwa";
import { RENTER_MENU, RENTER_PATHS } from "./menu";

const ROUND =
  "grid size-11 shrink-0 place-items-center rounded-full border border-line bg-card text-ink";

/** Dải báo mất mạng ở đỉnh màn. Vùng aria-live luôn có mặt để trình đọc màn hình báo khi đổi.
 *  Khi hiện, biến CSS `--offline-gap` bằng chiều cao dải để thanh trên của màn lùi xuống.
 *  `text`: câu riêng của màn (chuyến, kết thúc chuyến); không truyền thì dùng câu chung. */
/** id của dải mất mạng, để nút bị tắt trỏ `aria-describedby` vào. */
export const OFFLINE_ID = "mat-mang";

export function OfflineBanner({ text, id }: { text?: string; id?: string } = {}) {
  const online = useOnline();
  const strip = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const root = document.documentElement.style;
    if (online || !strip.current) {
      root.removeProperty("--offline-gap");
      return;
    }
    root.setProperty("--offline-gap", `${strip.current.offsetHeight}px`);
    return () => {
      root.removeProperty("--offline-gap");
    };
  }, [online]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-30">
      {online ? null : (
        <p
          ref={strip}
          id={id}
          className="m-0 bg-ink px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-center text-body-md text-card"
        >
          {text ?? T.offline}
        </p>
      )}
    </div>
  );
}

export function Avatar({ user, className }: { user: ProfileOut; className?: string }) {
  return (
    <span aria-hidden className={cn(ROUND, "font-semibold text-[13px]", className)}>
      {initials(user.full_name, user.email)}
    </span>
  );
}

function RenterMenu({ user }: { user: ProfileOut }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const logout = useLogout(useQueryClient());
  const name = user.full_name || user.email;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" aria-label={T.openMenu(name)} className="cursor-pointer rounded-full">
          <Avatar user={user} />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 hidden bg-ink/40 md:block" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-card px-gutter-mobile pt-4 pb-10 md:right-auto md:w-[400px] md:px-8 md:pt-6"
        >
          <Dialog.Title className="sr-only">{T.menuTitle}</Dialog.Title>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar user={user} className="size-12 text-[15px]" />
              <div className="min-w-0">
                <p className="m-0 truncate text-body-lg font-semibold text-ink">{name}</p>
                {user.renter_kind ? (
                  <p className="m-0 text-body-md text-ink-secondary">
                    {RENTER_KIND_TEXT[user.renter_kind]}
                  </p>
                ) : null}
              </div>
            </div>
            <Dialog.Close asChild>
              <button type="button" aria-label={T.close} className={cn(ROUND, "cursor-pointer")}>
                <Icon name="x" />
              </button>
            </Dialog.Close>
          </div>
          <nav aria-label={T.menuTitle} className="mt-8">
            <ul className="m-0 list-none p-0">
              {RENTER_MENU.map((key) => (
                <NavRow key={key} to={RENTER_PATHS[key]} onClick={() => setOpen(false)}>
                  {M[key]}
                </NavRow>
              ))}
              <li className="border-line border-t">
                <button
                  type="button"
                  disabled={logout.isPending}
                  onClick={() =>
                    logout.mutate(undefined, {
                      onSettled: () => navigate("/app/dang-nhap", { replace: true }),
                    })
                  }
                  className="flex min-h-touch w-full cursor-pointer items-center py-3 text-left text-body-lg text-ink-secondary hover:text-ink"
                >
                  {M.signOut}
                </button>
              </li>
            </ul>
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Chuông của Người thuê: số chưa đọc từ server, tăng ngay khi SSE báo thông báo mới. */
function RenterBell() {
  const qc = useQueryClient();
  const list = useNotifications();
  useStreamEvents((type, data) => {
    if (type === "support.notification_created") {
      const unread = (data as { unread?: unknown } | null)?.unread;
      if (typeof unread === "number") setUnread(qc, unread);
      qc.invalidateQueries({ queryKey: renterKeys.notifications });
    } else if (type === "stream.connected") {
      // Nối lại sau khi rớt: có thể đã lỡ thông báo, hỏi lại danh sách.
      qc.invalidateQueries({ queryKey: renterKeys.notifications });
    }
  });
  const unread = list.data?.unread ?? 0;
  return (
    <Link
      to={RENTER_PATHS.notifications}
      aria-label={unread > 0 ? `${T.bell}, ${T.unread(unread)}` : T.bell}
      className={cn(ROUND, "relative")}
    >
      <Icon name="bell" />
      <BadgeCount count={unread} label={T.unread} className="absolute -top-1 -right-1" />
    </Link>
  );
}

/** `offlineText`: màn tự nói hệ quả của mất mạng ở dải trên, không lặp lại một dòng nữa trong màn. */
export function AccountBar({
  className,
  offlineText,
}: {
  className?: string;
  offlineText?: string;
}) {
  const session = useSession();
  useEffect(() => registerAppShell(), []);
  const user = session.data;

  let body: ReactNode;
  // Mất mạng thì chưa biết là ai: giữ chỗ, không mời đăng nhập lại. Lỗi máy chủ thì coi như Khách.
  const offline = session.error instanceof ApiError && session.error.status === 0;
  if (session.isPending || offline) {
    // Giữ chỗ cùng cỡ để thanh trên không nhảy khi biết đã đăng nhập hay chưa.
    body = <span aria-hidden className="block h-touch w-24" />;
  } else if (!user) {
    body = (
      <Button asChild>
        <Link to="/app/dang-nhap">{T.signIn}</Link>
      </Button>
    );
  } else if (user.role !== "renter") {
    body = (
      <Button asChild>
        <Link to="/admin">{T.toAdmin}</Link>
      </Button>
    );
  } else {
    body = (
      <div className="flex items-center gap-2">
        <RenterBell />
        {/* Từ 1024px menu nằm ở thanh bên trái (RenterRail), góc trên chỉ còn chuông. */}
        <span className="contents lg:hidden">
          <RenterMenu user={user} />
        </span>
      </div>
    );
  }

  return (
    <div className={className}>
      {body}
      <OfflineBanner text={offlineText} id={offlineText ? OFFLINE_ID : undefined} />
    </div>
  );
}
