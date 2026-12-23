// Màn Đổi mật khẩu (NT-27), dùng chung cho mọi vai trò qua POST /api/v1/me/password. Đổi xong máy
// này vẫn đăng nhập (backend cấp lại cookie), các máy khác bị đăng xuất.
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useChangePassword, useSession } from "@/api/account";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { PasswordField, TextField } from "@/components/TextField";
import { FIELD_TEXT as F, PASSWORD_PROBLEM_TEXT, CHANGE_PASSWORD_TEXT as T } from "@/copy/account";
import { errorText } from "@/copy/errors";
import { TABS_TEXT } from "@/copy/ride";
import { type PasswordProblem, passwordProblem } from "@/lib/account";
import { FormAlert, FormNote } from "@/routes/account/AccountLayout";
import { AppPage } from "./AppPage";
import { APP_PATHS } from "./paths";

type Issues = { current?: boolean; next?: PasswordProblem; confirm?: boolean };

export default function ChangePassword() {
  const session = useSession();
  const change = useChangePassword(useQueryClient());
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [issues, setIssues] = useState<Issues>({});
  const user = session.data;
  const renter = user?.role === "renter";

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(next);
    const found: Issues = {
      current: current === "",
      next: problem ?? undefined,
      confirm: !problem && confirm !== next,
    };
    setIssues(found);
    if (found.current || found.next || found.confirm) return;
    change.mutate(
      { current_password: current, new_password: next },
      {
        onSuccess: () => {
          setCurrent("");
          setNext("");
          setConfirm("");
        },
      },
    );
  }

  const code = change.error instanceof ApiError ? change.error.code : null;
  const currentError = issues.current
    ? T.currentEmpty
    : code === "WRONG_PASSWORD"
      ? errorText(code)
      : null;
  const nextError = issues.next
    ? PASSWORD_PROBLEM_TEXT[issues.next]
    : code === "PASSWORD_UNCHANGED"
      ? errorText(code)
      : null;
  const formError =
    change.error && code !== "WRONG_PASSWORD" && code !== "PASSWORD_UNCHANGED"
      ? errorText(code)
      : null;

  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={<p className="m-0">{T.lede}</p>}
      back={
        renter
          ? { to: APP_PATHS.account, label: TABS_TEXT.account }
          : { to: "/admin", label: T.backAdmin }
      }
      bar={renter}
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        <input type="hidden" autoComplete="username" value={user?.email ?? ""} readOnly />
        <PasswordField
          label={T.current}
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          error={currentError}
          showLabel={F.showPassword}
          hideLabel={F.hidePassword}
        />
        <PasswordField
          label={T.next}
          hint={F.passwordHint}
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          error={nextError}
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
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        {change.isSuccess ? <FormNote>{T.done}</FormNote> : null}
        <Button type="submit" disabled={change.isPending} className="w-full">
          {change.isPending ? T.submitting : T.submit}
        </Button>
      </form>
    </AppPage>
  );
}
