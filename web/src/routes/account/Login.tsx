// Màn Đăng nhập (MĐ-02): một màn chung cho cả ba vai trò. Đăng nhập đúng thì rẽ theo vai trò
// (`renter` vào /app, `operator` và `admin` vào /admin) hoặc về `next` nếu cùng khu. Sai mật khẩu
// thì một câu chung, không lộ email có tồn tại. Bị Khóa đăng nhập tạm thời thì nút đếm ngược
// thời gian còn lại. Chưa kích hoạt thì có nút gửi mã và sang màn Kích hoạt.
// Bố cục (audit 21/12): tiêu đề là tên dịch vụ, nút đen "Đăng nhập" và nút viền "Tạo tài khoản"
// liền nhau trong tầm ngón cái. Mở từ web quản trị thì thay nút viền bằng câu tài khoản do cấp.
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { setSessionUser, useLogin, useResendOtp } from "@/api/account";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { PasswordField, TextField } from "@/components/TextField";
import { FIELD_TEXT as F, PASSWORD_PROBLEM_TEXT, LOGIN_TEXT as T } from "@/copy/account";
import { errorText } from "@/copy/errors";
import { countdown, nextPathFor, normalizeEmail } from "@/lib/account";
import { AccountLayout, FormAlert, FormNote } from "./AccountLayout";

/** Thời điểm (ms) hết Khóa đăng nhập tạm thời, tính theo đồng hồ máy khách lúc nhận lỗi. */
function lockEndOf(err: unknown): number | null {
  if (!(err instanceof ApiError) || err.code !== "LOGIN_LOCKED") return null;
  const s = err.details.retry_after_s;
  return typeof s === "number" ? Date.now() + s * 1000 : null;
}

/** Giây còn lại tới `end`, cập nhật mỗi giây; hết thì 0. */
function useSecondsLeft(end: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (end === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= end) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [end]);
  return end === null ? 0 : Math.max(0, Math.ceil((end - now) / 1000));
}

export default function Login() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const login = useLogin();
  const resend = useResendOtp();
  const [email, setEmail] = useState(() => params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [issues, setIssues] = useState<{ email?: boolean; password?: boolean }>({});
  const [lockEnd, setLockEnd] = useState<number | null>(null);
  const secondsLeft = useSecondsLeft(lockEnd);
  const locked = secondsLeft > 0;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = { email: normalizeEmail(email) === "", password: password === "" };
    setIssues(found);
    if (found.email || found.password || locked) return;
    resend.reset();
    login.mutate(
      { email: normalizeEmail(email), password },
      {
        onSuccess: (session) => {
          setSessionUser(queryClient, session.user);
          navigate(nextPathFor(session.user.role, params.get("next")), { replace: true });
        },
        onError: (err) => {
          setLockEnd(lockEndOf(err));
          setPassword("");
        },
      },
    );
  }

  function toActivation() {
    const address = normalizeEmail(email);
    const target = `/app/kich-hoat?email=${encodeURIComponent(address)}`;
    resend.mutate(address, {
      onSuccess: (sent) => navigate(target, { state: { sent } }),
      // Mã vừa gửi chưa lâu thì vẫn dùng được: sang màn Kích hoạt luôn.
      onError: (err) => {
        if (err instanceof ApiError && err.code === "OTP_RESEND_TOO_SOON") navigate(target);
      },
    });
  }

  const code = login.error instanceof ApiError ? login.error.code : null;
  // Nhân viên không tự đăng ký được: trang mở từ web quản trị không mời tạo tài khoản.
  const staff = (params.get("next") ?? "").startsWith("/admin");
  const lockMinutes = Math.max(1, Math.ceil(secondsLeft / 60));

  let alert: string | null = null;
  if (code === "LOGIN_LOCKED") alert = locked ? T.lockedFor(lockMinutes) : null;
  else if (code === "ACCOUNT_NOT_ACTIVATED") alert = T.notActivated;
  else if (login.error) alert = errorText(code);

  return (
    <AccountLayout
      documentTitle={T.documentTitle}
      headline={T.headline}
      brandInPill={false}
      mapLink={!staff}
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        <TextField
          label={F.email}
          type="email"
          autoComplete="username"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={issues.email ? F.emailEmpty : null}
        />
        <div className="flex flex-col">
          <PasswordField
            label={F.password}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={issues.password ? PASSWORD_PROBLEM_TEXT.empty : null}
            showLabel={F.showPassword}
            hideLabel={F.hidePassword}
          />
          {/* Lối cấp ba: nhẹ hơn nút viền "Tạo tài khoản" (500, màu phụ); mt-1 để vòng focus
              không đè lên viền ô mật khẩu. */}
          <Button
            asChild
            variant="text"
            size="md"
            className="mt-1 self-end font-medium text-ink-secondary hover:text-ink"
          >
            <Link to={`/app/quen-mat-khau?email=${encodeURIComponent(normalizeEmail(email))}`}>
              {T.forgot}
            </Link>
          </Button>
        </div>
        {alert ? <FormAlert>{alert}</FormAlert> : null}
        {code === "LOGIN_LOCKED" && !locked ? <FormNote>{T.unlocked}</FormNote> : null}
        {resend.error ? (
          <FormAlert>
            {errorText(resend.error instanceof ApiError ? resend.error.code : null)}
          </FormAlert>
        ) : null}
        {code === "ACCOUNT_NOT_ACTIVATED" ? (
          <Button
            variant="ghost"
            onClick={toActivation}
            disabled={resend.isPending}
            className="w-full"
          >
            {resend.isPending ? T.sendingCode : T.sendCode}
          </Button>
        ) : null}
        <div className="flex flex-col gap-3">
          <Button type="submit" disabled={login.isPending || locked} className="w-full">
            {locked ? T.retryIn(countdown(secondsLeft)) : login.isPending ? T.submitting : T.submit}
          </Button>
          {staff ? (
            <p className="m-0 text-center text-body-md text-ink-secondary">{T.staffNote}</p>
          ) : (
            <Button asChild variant="ghost" className="w-full">
              <Link to="/app/dang-ky">{T.register}</Link>
            </Button>
          )}
        </div>
      </form>
    </AccountLayout>
  );
}
