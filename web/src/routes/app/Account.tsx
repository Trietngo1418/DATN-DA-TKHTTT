// Màn Tài khoản (23/12): gom các mục ít dùng vào một danh sách, thay menu ảnh đại diện.
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { useLogout, useSession } from "@/api/account";
import { NavRow } from "@/components/NavRow";
import { RENTER_MENU_TEXT as M, SIGN_OUT_TEXT } from "@/copy/account";
import { RENTER_KIND_SHORT_TEXT } from "@/copy/renter";
import { ACCOUNT_PAGE_TEXT as T } from "@/copy/ride";
import { AppPage } from "./AppPage";
import { RENTER_PATHS } from "./menu";

export default function Account() {
  const user = useSession().data;
  const navigate = useNavigate();
  const logout = useLogout(useQueryClient());
  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={user ? user.full_name || user.email : T.headline}
      lede={
        user ? (
          <span className="break-words text-body-md">
            {[
              user.renter_kind ? RENTER_KIND_SHORT_TEXT[user.renter_kind] : null,
              user.full_name ? user.email : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        ) : null
      }
    >
      <ul className="m-0 list-none p-0">
        <NavRow to={RENTER_PATHS.help}>{M.help}</NavRow>
        <NavRow to={RENTER_PATHS.tariffs}>{M.tariffs}</NavRow>
        <NavRow to={RENTER_PATHS.support}>{M.support}</NavRow>
        <NavRow to={RENTER_PATHS.profile}>{M.profile}</NavRow>
        <NavRow to="/app/doi-mat-khau">{T.changePassword}</NavRow>
        <li className="border-line border-t">
          <button
            type="button"
            disabled={logout.isPending}
            onClick={() =>
              logout.mutate(undefined, {
                onSettled: () => navigate("/app/dang-nhap", { replace: true }),
              })
            }
            className="flex min-h-touch w-full cursor-pointer items-center py-3 text-left text-body-lg font-medium text-ink hover:text-ink-secondary"
          >
            {logout.isPending ? SIGN_OUT_TEXT.signingOut : M.signOut}
          </button>
        </li>
      </ul>
    </AppPage>
  );
}
