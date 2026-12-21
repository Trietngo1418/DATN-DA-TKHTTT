// Chặn route cần đăng nhập ở tầng loader (trước khi tải gói màn). Dùng:
//
//   { path: "/app/vi", loader: requireRole("renter"), lazy: ... }
//   { path: "/admin/*", loader: requireRole("operator", "admin"), lazy: ... }
//
// Chưa đăng nhập (hoặc phiên hết hạn) thì về màn Đăng nhập kèm `next`; đăng nhập rồi nhưng
// sai vai trò thì về bề mặt của vai trò đó. Quyền chi tiết vẫn do API kiểm (403), loader chỉ lo
// điều hướng. Người dùng lấy từ cache phiên `sessionQuery` (gọi /me/profile khi cache cũ).
import { type LoaderFunctionArgs, redirect } from "react-router";
import { type ProfileOut, sessionQuery } from "@/api/account";
import { ApiError } from "@/api/client";
import { queryClient } from "@/api/queries";
import { homeFor, nextPathFor, signInPath, type UserRole } from "@/lib/account";
import { sectionOf } from "./app/menu";

function pathOf(request: Request): string {
  const url = new URL(request.url);
  return `${url.pathname}${url.search}`;
}

/** Người dùng của phiên. Mất mạng (mở lại PWA khi offline, audit C3) thì không ném lỗi ra màn
 *  sập: dùng phiên còn trong cache nếu có, không thì `undefined` (chưa biết là ai) để màn vẫn mở
 *  và tự báo mất mạng. Quyền thật vẫn do API kiểm. */
async function sessionUser(): Promise<ProfileOut | null | undefined> {
  try {
    return await queryClient.fetchQuery(sessionQuery);
  } catch (err) {
    if (err instanceof ApiError && err.status === 0)
      return queryClient.getQueryData(sessionQuery.queryKey);
    throw err;
  }
}

export function requireRole(...roles: UserRole[]) {
  return async function guard({ request }: LoaderFunctionArgs) {
    const user = await sessionUser();
    if (user === undefined) return null;
    if (!user) throw redirect(signInPath(pathOf(request)));
    if (!roles.includes(user.role)) throw redirect(homeFor(user.role));
    return null;
  };
}

/** Khu quản trị: Nhân viên vận hành và Quản trị viên. */
export const requireStaff = requireRole("operator", "admin");

/** Màn đăng nhập: đã đăng nhập thì đi thẳng tới bề mặt của mình (hoặc `next`). Lỗi mạng thì
 *  vẫn mở màn đăng nhập. */
export async function skipIfSignedIn({ request }: LoaderFunctionArgs) {
  const user = await queryClient.fetchQuery(sessionQuery).catch(() => null);
  if (!user) return null;
  throw redirect(nextPathFor(user.role, new URL(request.url).searchParams.get("next")));
}

/** Mục menu chưa có màn (`/app/:section`): đoạn lạ thì về bản đồ xe, mục có thật cần Người thuê. */
export async function requireSection(args: LoaderFunctionArgs) {
  if (!sectionOf(args.params.section)) throw redirect("/app");
  return requireRole("renter")(args);
}

/** Đổi mật khẩu dùng chung cho mọi vai trò. */
export const requireSignedIn = requireRole("renter", "operator", "admin");
