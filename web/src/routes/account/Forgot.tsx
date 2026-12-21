// Màn Quên mật khẩu (MĐ-05): nhập email đã đăng ký, backend gửi link đặt lại (dựng từ
// PUBLIC_BASE_URL). Gửi xong thì màn đổi sang trạng thái đã gửi thư, có nút gửi lại. Email chưa
// đăng ký thì báo riêng dưới ô kèm lối sang đăng ký.
import { type FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { type ResetSentOut, useForgotPassword } from "@/api/account";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";
import { FIELD_TEXT as F, FORGOT_TEXT as T } from "@/copy/account";
import { errorText } from "@/copy/errors";
import { normalizeEmail } from "@/lib/account";
import { AccountLayout, FormAlert, FormNote } from "./AccountLayout";

function apiErrorText(err: unknown): string {
  if (!(err instanceof ApiError)) return errorText(null);
  if (err.code === "RESET_TOO_SOON" && typeof err.details.retry_after_s === "number") {
    return T.wait(err.details.retry_after_s);
  }
  return errorText(err.code);
}

export default function Forgot() {
  const [params] = useSearchParams();
  const forgot = useForgotPassword();
  const [email, setEmail] = useState(() => params.get("email") ?? "");
  const [empty, setEmpty] = useState(false);
  const [sent, setSent] = useState<ResetSentOut | null>(null);
  const [resent, setResent] = useState(false);

  function send(address: string, again: boolean) {
    forgot.mutate(address, {
      onSuccess: (out) => {
        setSent(out);
        setResent(again);
      },
    });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const address = normalizeEmail(email);
    setEmpty(address === "");
    if (address !== "") send(address, false);
  }

  // Lối phụ là nút viền trong thẻ, dưới nút chính (luật link 21/12/2026).
  const back = (
    <Button asChild variant="ghost" className="w-full">
      <Link to={`/app/dang-nhap?email=${encodeURIComponent(sent?.email ?? normalizeEmail(email))}`}>
        {T.back}
      </Link>
    </Button>
  );

  if (sent) {
    return (
      <AccountLayout
        documentTitle={T.documentTitle}
        headline={T.sentHeadline}
        lede={
          <>
            <p className="m-0">{T.sentTo(sent.email)}</p>
            <p className="m-0 mt-1">{T.ttl(sent.ttl_minutes)}</p>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {!sent.email_sent ? <FormNote>{T.notSent}</FormNote> : null}
          {sent.email_sent && resent && !forgot.error ? <FormNote>{T.resent}</FormNote> : null}
          {forgot.error ? <FormAlert>{apiErrorText(forgot.error)}</FormAlert> : null}
          <div className="flex flex-col gap-3">
            <Button
              variant="ghost"
              onClick={() => send(sent.email, true)}
              disabled={forgot.isPending}
              className="w-full"
            >
              {forgot.isPending ? T.resending : T.resend}
            </Button>
            {back}
          </div>
        </div>
      </AccountLayout>
    );
  }

  const code = forgot.error instanceof ApiError ? forgot.error.code : null;
  const unknown = code === "EMAIL_NOT_REGISTERED";

  return (
    <AccountLayout
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={<p className="m-0">{T.lede}</p>}
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        <TextField
          label={F.email}
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (forgot.error) forgot.reset();
          }}
          error={empty ? F.emailEmpty : unknown ? errorText(code) : null}
        />
        {forgot.error && !unknown ? <FormAlert>{apiErrorText(forgot.error)}</FormAlert> : null}
        <div className="flex flex-col gap-3">
          <Button type="submit" disabled={forgot.isPending} className="w-full">
            {forgot.isPending ? T.submitting : T.submit}
          </Button>
          {unknown ? (
            <Button asChild variant="ghost" className="w-full">
              <Link to="/app/dang-ky">{T.register}</Link>
            </Button>
          ) : null}
          {back}
        </div>
      </form>
    </AccountLayout>
  );
}
