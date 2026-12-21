// Màn Kích hoạt (MĐ-04): nhắc xem hộp thư, nhập mã OTP 6 số, gửi lại mã. Mã sai, hết hạn,
// sai quá số lần báo riêng. Đúng thì backend kích hoạt và đăng nhập luôn; màn hiện loại tài
// khoản và lối vào bản đồ xe.
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import {
  type OtpSentOut,
  type SessionOut,
  setSessionUser,
  useResendOtp,
  useVerifyOtp,
} from "@/api/account";
import { ApiError } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";
import { RENTER_KIND_TEXT, ACTIVATE_TEXT as T } from "@/copy/account";
import { errorText } from "@/copy/errors";
import { normalizeEmail, otpDigits } from "@/lib/account";
import { AccountLayout, FormAlert, FormNote } from "./AccountLayout";

function apiErrorText(err: unknown): string {
  if (!(err instanceof ApiError)) return errorText(null);
  if (err.code === "OTP_INVALID" && typeof err.details.attempts_left === "number") {
    return T.attemptsLeft(err.details.attempts_left);
  }
  if (err.code === "OTP_RESEND_TOO_SOON" && typeof err.details.retry_after_s === "number") {
    return T.wait(err.details.retry_after_s);
  }
  return errorText(err.code);
}

export default function Activate() {
  const [params] = useSearchParams();
  const routeState = useLocation().state as { sent?: OtpSentOut } | null;
  const queryClient = useQueryClient();
  const verify = useVerifyOtp();
  const resend = useResendOtp();
  const knownEmail = normalizeEmail(params.get("email") ?? "");
  const [email, setEmail] = useState(knownEmail);
  const [code, setCode] = useState("");
  const [codeIssue, setCodeIssue] = useState(false);
  const [sent, setSent] = useState<OtpSentOut | null>(routeState?.sent ?? null);
  const [done, setDone] = useState<SessionOut | null>(null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (code.length !== 6) {
      setCodeIssue(true);
      return;
    }
    setCodeIssue(false);
    resend.reset();
    verify.mutate(
      { email: normalizeEmail(email), code },
      {
        onSuccess: (session) => {
          setSessionUser(queryClient, session.user);
          setDone(session);
        },
      },
    );
  }

  function onResend() {
    verify.reset();
    resend.mutate(normalizeEmail(email), { onSuccess: (out) => setSent(out) });
  }

  if (done) {
    const kind = done.user.renter_kind;
    return (
      <AccountLayout documentTitle={T.documentTitle} headline={T.doneHeadline}>
        {kind ? <Badge>{RENTER_KIND_TEXT[kind]}</Badge> : null}
        <p className="mt-4 text-pretty text-body-lg text-ink-secondary">{T.doneNote}</p>
        <Button asChild className="mt-8 w-full">
          <Link to="/app">{T.toMap}</Link>
        </Button>
      </AccountLayout>
    );
  }

  const lede = knownEmail ? (
    <>
      <p className="m-0">{T.sentTo(knownEmail)}</p>
      <p className="m-0 mt-1">{T.ttl(sent?.otp_ttl_minutes ?? 10)}</p>
    </>
  ) : (
    <p className="m-0">{T.askEmail}</p>
  );
  const error = verify.error ?? resend.error;

  return (
    <AccountLayout documentTitle={T.documentTitle} headline={T.headline} lede={lede}>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        {knownEmail ? null : (
          <TextField
            label={T.emailLabel}
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
        <TextField
          label={T.code}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(otpDigits(e.target.value))}
          error={codeIssue ? T.codeFormat : null}
          className="[&_input]:font-mono [&_input]:text-[22px] [&_input]:tracking-[0.3em]"
        />
        {error ? <FormAlert>{apiErrorText(error)}</FormAlert> : null}
        {resend.isSuccess && sent ? (
          <FormNote>{sent.email_sent ? T.resent : T.notSent}</FormNote>
        ) : null}
        {!resend.isSuccess && sent && !sent.email_sent ? <FormNote>{T.notSent}</FormNote> : null}
        <div className="flex flex-col gap-3">
          <Button type="submit" disabled={verify.isPending} className="w-full">
            {verify.isPending ? T.submitting : T.submit}
          </Button>
          <Button
            variant="ghost"
            onClick={onResend}
            disabled={resend.isPending || normalizeEmail(email) === ""}
            className="w-full"
          >
            {resend.isPending ? T.resending : T.resend}
          </Button>
          {/* Lối phụ là nút viền trong thẻ (luật link 21/12/2026). */}
          <Button asChild variant="ghost" className="w-full">
            <Link to="/app/dang-nhap">{T.signIn}</Link>
          </Button>
        </div>
      </form>
    </AccountLayout>
  );
}
