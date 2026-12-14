// Nút Đăng xuất dùng chung (khu quản trị, menu người thuê): backend xóa cookie phiên, cache của
// người cũ bị bỏ, rồi về màn Đăng nhập.
import { useQueryClient } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { useNavigate } from "react-router";
import { useLogout } from "@/api/account";
import { Button } from "@/components/Button";
import { SIGN_OUT_TEXT as T } from "@/copy/account";

export function SignOutButton(props: Omit<ComponentProps<typeof Button>, "onClick" | "children">) {
  const navigate = useNavigate();
  const logout = useLogout(useQueryClient());
  return (
    <Button
      {...props}
      disabled={logout.isPending}
      onClick={() =>
        logout.mutate(undefined, {
          onSettled: () => navigate("/app/dang-nhap", { replace: true }),
        })
      }
    >
      {logout.isPending ? T.signingOut : T.signOut}
    </Button>
  );
}
