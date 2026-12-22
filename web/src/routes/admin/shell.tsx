// Vỏ web quản trị (story 5.1, màn QT-01 trở đi): thanh bên theo vai trò bên trái, vùng màn bên phải.
// Quyền lấy từ `GET /me/permissions`; chưa đăng nhập (401 ở bất kỳ truy vấn nào) thì sang màn đăng nhập
// kèm đường dẫn quay lại; Người thuê mở /admin thì về /app. Thanh công cụ trên cùng do từng màn dựng
// bằng `AdminToolbar`, để màn bản đồ có công tắc 2D/3D, chọn Cơ sở, lọc Loại xe còn màn danh sách có tiêu đề.
import { useQueryClient } from "@tanstack/react-query";
import { DropdownMenu } from "radix-ui";
import { createContext, type ReactNode, useContext, useEffect } from "react";
import { Link, Navigate, Outlet, useNavigate } from "react-router";
import { useLogout, useSession } from "@/api/account";
import { ApiError } from "@/api/client";
import { AdminRail } from "@/components/AdminRail";
import { BadgeCount } from "@/components/BadgeCount";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ADMIN_BRAND, COMPLAINT_TEXT, ROLE_TEXT, SHELL_TEXT as T } from "@/copy/admin";
import { errorText } from "@/copy/errors";
import { JOBS_TEXT } from "@/copy/jobs";
import { cn } from "@/lib/utils";
import { useAlertStream } from "./alerts/queries";
import { useDamageStream } from "./damage/queries";
import { useTodoCount } from "./jobs/queries";
import { SnackBar } from "./jobs/SnackBar";
import { usePendingComplaints } from "./money/queries";
import {
  ADMIN_PATHS,
  CHANGE_PASSWORD_PATH,
  hasAll,
  initialsOf,
  LOGIN_PATH,
  loginRedirect,
  navFor,
  type Perm,
} from "./nav";
import { usePermissions } from "./queries";

const PermsContext = createContext<ReadonlySet<string>>(new Set());

/** Tập quyền của người đang đăng nhập, cho màn ẩn nút sửa với Nhân viên vận hành. */
export function usePerms(): ReadonlySet<string> {
  return useContext(PermsContext);
}

function here(): string {
  return window.location.pathname + window.location.search;
}

/** Truy vấn hay thao tác nào gặp 401 (phiên hết hạn, bị thu hồi) thì sang màn đăng nhập. */
function useSignInOn401() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    const check = (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        navigate(loginRedirect(here()), { replace: true });
      }
    };
    const offQueries = qc.getQueryCache().subscribe((e) => {
      if (e.type === "updated" && e.action.type === "error") check(e.action.error);
    });
    const offMutations = qc.getMutationCache().subscribe((e) => {
      if (e.type === "updated" && e.action.type === "error") check(e.action.error);
    });
    return () => {
      offQueries();
      offMutations();
    };
  }, [qc, navigate]);
}

export function AdminShell() {
  useSignInOn401();
  const session = usePermissions();
  const profile = useSession();
  const qc = useQueryClient();
  const logout = useLogout(qc);
  const navigate = useNavigate();
  // Luồng Cảnh báo, Báo hỏng và số việc: chạy ở vỏ để chuông, thanh bên đúng trên mọi màn. Cả hai
  // cùng đếm việc chưa ai làm của trang Việc cần làm.
  const have = session.data?.permissions ?? [];
  const watchAlerts = have.includes("alert.handle");
  useAlertStream(watchAlerts);
  useDamageStream(have.includes("damage.handle"));
  const todo = useTodoCount(watchAlerts && have.includes("fleet.view"));
  const complaints = usePendingComplaints(have.includes("complaint.decide"));

  if (session.isPending) {
    return (
      <div className="grid h-dvh place-items-center bg-canvas" role="status">
        <span className="text-body-md text-ink-secondary">{T.loading}</span>
      </div>
    );
  }
  if (session.error) {
    if (session.error instanceof ApiError && session.error.status === 401) {
      return <Navigate to={loginRedirect(here())} replace />;
    }
    return (
      <div className="grid h-dvh place-items-center bg-canvas p-6">
        <div className="flex max-w-[420px] flex-col items-start gap-4 rounded-xl bg-card p-card">
          <p className="text-body-md text-ink-secondary">
            {session.error instanceof ApiError ? errorText(session.error.code) : T.sessionError}
          </p>
          <Button variant="ghost" size="md" onClick={() => session.refetch()}>
            {T.retry}
          </Button>
        </div>
      </div>
    );
  }
  const { role, permissions } = session.data;
  if (role === "renter") return <Navigate to="/app" replace />;

  const perms = new Set<string>(permissions);
  const roleLabel = ROLE_TEXT[role];
  const email = profile.data?.email ?? "";
  const name = profile.data?.full_name || email.split("@")[0] || roleLabel;

  // Đăng xuất xóa cookie phiên và bỏ hết cache; lỗi mạng vẫn rời phiên về màn đăng nhập.
  const leave = () =>
    logout.mutate(undefined, { onSettled: () => navigate(LOGIN_PATH, { replace: true }) });

  return (
    <PermsContext.Provider value={perms}>
      <div className="flex h-dvh min-w-0 gap-3 overflow-hidden bg-canvas p-3">
        <AdminRail
          className="h-full"
          brand={
            <Link
              to={ADMIN_PATHS.fleetMap}
              aria-label={T.home}
              className="flex items-center gap-2.5 no-underline"
            >
              <BrandMark className="size-9" />
              <span className="font-display-type text-[22px] uppercase leading-none text-ink">
                {ADMIN_BRAND}
              </span>
            </Link>
          }
          groups={navFor(perms).map((g) => ({
            ...g,
            items: g.items.map((i) =>
              i.to === ADMIN_PATHS.jobs
                ? { ...i, badge: todo, badgeLabel: JOBS_TEXT.count }
                : i.to === ADMIN_PATHS.money
                  ? { ...i, badge: complaints, badgeLabel: COMPLAINT_TEXT.badge }
                  : i,
            ),
          }))}
          user={{
            initials: initialsOf(profile.data?.full_name, email || roleLabel),
            name,
            role: roleLabel,
          }}
          userActions={
            <UserMenu
              onChangePassword={() => navigate(CHANGE_PASSWORD_PATH)}
              onSignOut={leave}
              busy={logout.isPending}
            />
          }
        />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <Outlet />
        </div>
        <SnackBar />
      </div>
    </PermsContext.Provider>
  );
}

export const MENU_ITEM =
  "flex min-h-10 cursor-pointer select-none items-center rounded-md px-3 text-body-md font-medium text-ink outline-none data-[highlighted]:bg-mist data-[disabled]:text-ink-tertiary";

export const MENU_BOX =
  "z-50 min-w-[180px] rounded-lg bg-card p-1 shadow-[0_8px_24px_rgba(13,13,12,0.12)]";

/** Menu ba chấm của ô người dùng: đổi mật khẩu, đăng xuất (luật link: lối phụ vào menu). */
function UserMenu({
  onChangePassword,
  onSignOut,
  busy,
}: {
  onChangePassword: () => void;
  onSignOut: () => void;
  busy: boolean;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`${T.changePassword}, ${T.signOut}`}
        className="grid size-9 cursor-pointer place-items-center rounded-full text-ink hover:bg-card focus-visible:bg-card data-[state=open]:bg-card"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="top" align="end" sideOffset={6} className={MENU_BOX}>
          <DropdownMenu.Item className={MENU_ITEM} onSelect={onChangePassword}>
            {T.changePassword}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={MENU_ITEM} disabled={busy} onSelect={onSignOut}>
            {T.signOut}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Màn cần quyền: thiếu quyền thì về bản đồ đội xe (không có màn "bị chặn"). */
export function RequirePerms({ perms, children }: { perms: readonly Perm[]; children: ReactNode }) {
  const have = usePerms();
  return hasAll(have, perms) ? children : <Navigate to={ADMIN_PATHS.fleetMap} replace />;
}

type ToolbarProps = {
  /** Tiêu đề màn: chữ thân 22/600 chữ thường (chữ display chỉ cho số kết luận, danh tính đối tượng).
   * Màn bản đồ không có tiêu đề. */
  title?: string;
  /** Công cụ bên trái: công tắc 2D/3D, chọn Cơ sở, lọc Loại xe, tab. */
  children?: ReactNode;
  /** Giờ làm mới ("Làm mới 5 giây · 07:42:10"). */
  status?: ReactNode;
  className?: string;
};

/** Thanh công cụ trên cùng của mọi màn quản trị: công cụ bên trái, giờ làm mới và chuông bên phải. */
export function AdminToolbar({ title, children, status, className }: ToolbarProps) {
  const perms = usePerms();
  // Chuông đếm cùng nguồn với thanh bên.
  const todo = useTodoCount(perms.has("alert.handle") && perms.has("fleet.view"));
  return (
    <header className={cn("flex min-h-11 shrink-0 flex-wrap items-center gap-3 pb-3", className)}>
      {title ? <h1 className="m-0 mr-2 font-semibold text-ink text-title-page">{title}</h1> : null}
      {children}
      <div className="ml-auto flex items-center gap-3">
        {status ? (
          <span className="whitespace-nowrap text-body-md text-ink-secondary num">{status}</span>
        ) : null}
        {perms.has("alert.handle") ? (
          <Link
            to={ADMIN_PATHS.jobs}
            aria-label={T.bell}
            className="relative grid size-11 shrink-0 place-items-center rounded-full bg-card text-ink hover:bg-mist"
          >
            <Icon name="bell" size={20} />
            <BadgeCount
              count={todo}
              label={JOBS_TEXT.count}
              className="absolute -top-0.5 -right-0.5"
            />
          </Link>
        ) : null}
      </div>
    </header>
  );
}
