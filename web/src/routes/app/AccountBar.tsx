// Góc trên của app người thuê (UX-DR28): Khách thấy nút "Đăng nhập"; Người thuê thấy chuông (số
// chưa đọc), các mục khác nằm ở thanh đáy (`RenterTabs`) hay thanh bên (`RenterRail`); nhân viên thấy
// lối sang web quản trị. Kèm dải báo mất mạng và đăng ký service worker của vỏ app.
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { Link } from "react-router";
import { type ProfileOut, useSession } from "@/api/account";
import { ApiError } from "@/api/client";
import { renterKeys, setUnread, useNotifications } from "@/api/renter";
import { useStreamEvents } from "@/api/stream";
import { BadgeCount } from "@/components/BadgeCount";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { SHELL_TEXT as T } from "@/copy/account";
import { initials } from "@/lib/account";
import { useOnline } from "@/lib/online";
import { cn } from "@/lib/utils";
import { registerAppShell } from "@/pwa";
import { RENTER_PATHS } from "./menu";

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
    body = <RenterBell />;
  }

  return (
    <div className={className}>
      {body}
      <OfflineBanner text={offlineText} id={offlineText ? OFFLINE_ID : undefined} />
    </div>
  );
}
