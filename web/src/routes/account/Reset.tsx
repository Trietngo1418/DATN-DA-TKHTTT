// Màn Đặt mật khẩu mới (MĐ-06), mở từ link trong thư `/app/dat-mat-khau?token=…`. Kiểm link
// trước: hết hạn thì báo hết hạn và có lối gửi lại, link lạ hay đã dùng thì báo không dùng được.
// Đặt xong thì mọi phiên cũ bị đăng xuất (token_version tăng), màn mời đăng nhập lại.
// Nhân viên mới đặt mật khẩu lần đầu (story 6.4) cũng đi qua màn này.
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { setSessionUser, useResetLink, useResetPassword } from "@/api/account";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { PasswordField, TextField } from "@/components/TextField";
import {
  FIELD_TEXT as F,
  FORGOT_TEXT,
  PASSWORD_PROBLEM_TEXT,
  RESET_TEXT as T,
} from "@/copy/account";
import { errorText } from "@/copy/errors";
import { type PasswordProblem, passwordProblem } from "@/lib/account";
import { AccountLayout, FormAlert } from "./AccountLayout";

function forgotPath(email: unknown): string {
  return typeof email === "string" && email !== ""
    ? `/app/quen-mat-khau?email=${encodeURIComponent(email)}`
    : "/app/quen-mat-khau";
}

function loginPath(email: unknown): string {
  return typeof email === "string" && email !== ""
    ? `/app/dang-nhap?email=${encodeURIComponent(email)}`
    : "/app/dang-nhap";
}

export default function Reset() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const queryClient = useQueryClient();
  const link = useResetLink(token);
  const reset = useResetPassword();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [issues, setIssues] = useState<{ password?: PasswordProblem; confirm?: boolean }>({});

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password);
    const found = { password: problem ?? undefined, confirm: !problem && confirm !== password };
    setIssues(found);
    if (found.password || found.confirm) return;
    reset.mutate(
      { token, password },
      // Phiên cũ (nếu có trên máy này) đã bị thu hồi.
      { onSuccess: () => setSessionUser(queryClient, null) },
    );
  }

  if (reset.isSuccess) {
    return (
      <AccountLayout
        documentTitle={T.documentTitle}
        headline={T.doneHeadline}
        lede={<p className="m-0">{T.doneNote}</p>}
      >
        <Button asChild className="w-full">
          <Link to={`/app/dang-nhap?email=${encodeURIComponent(reset.data.email)}`}>
            {T.signIn}
          </Link>
        </Button>
      </AccountLayout>
    );
  }

  // Lỗi lúc kiểm link, hoặc link hết hạn đúng lúc bấm lưu.
  const linkError = link.error ?? (reset.error instanceof ApiError ? reset.error : null);
  const linkCode = linkError instanceof ApiError ? linkError.code : null;
  const dead =
    token === "" || linkCode === "RESET_LINK_INVALID" || linkCode === "RESET_LINK_EXPIRED";
  if (dead || link.isError) {
    const expired = linkCode === "RESET_LINK_EXPIRED";
    const email = linkError instanceof ApiError ? linkError.details.email : undefined;
    return (
      <AccountLayout
        documentTitle={T.documentTitle}
        headline={expired ? T.expiredHeadline : T.invalidHeadline}
        lede={
          <p className="m-0">
            {expired
              ? T.expiredNote
              : errorText(token === "" ? "RESET_LINK_INVALID" : (linkCode ?? null))}
          </p>
        }
      >
        <div className="flex flex-col gap-3">
          <Button asChild className="w-full">
            <Link to={forgotPath(email)}>{T.resend}</Link>
          </Button>
          {/* Lối về đăng nhập cho người đã nhớ ra mật khẩu (audit 21/12). */}
          <Button asChild variant="ghost" className="w-full">
            <Link to={loginPath(email)}>{FORGOT_TEXT.back}</Link>
          </Button>
        </div>
      </AccountLayout>
    );
  }

  if (link.isPending) {
    return (
      <AccountLayout documentTitle={T.documentTitle} headline={T.headline}>
        <p role="status" className="m-0 text-body-lg text-ink-secondary">
          {T.checking}
        </p>
      </AccountLayout>
    );
  }

  return (
    <AccountLayout
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={<p className="m-0">{T.forEmail(link.data.email)}</p>}
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        {/* Ô tên đăng nhập ẩn để trình quản lý mật khẩu lưu đúng tài khoản. */}
        <input type="hidden" autoComplete="username" value={link.data.email} readOnly />
        <PasswordField
          label={T.password}
          hint={F.passwordHint}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={issues.password ? PASSWORD_PROBLEM_TEXT[issues.password] : null}
          showLabel={F.showPassword}
          hideLabel={F.hidePassword}
        />
        <TextField
          label={F.confirm}
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={issues.confirm ? F.mismatch : null}
        />
        {reset.error ? <FormAlert>{errorText(linkCode)}</FormAlert> : null}
        <Button type="submit" disabled={reset.isPending} className="w-full">
          {reset.isPending ? T.submitting : T.submit}
        </Button>
      </form>
    </AccountLayout>
  );
}
