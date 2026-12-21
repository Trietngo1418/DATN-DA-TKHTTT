// Màn Đăng ký (MĐ-03): email trường, mật khẩu, đồng ý điều khoản, cho phép vị trí. Thiếu một
// trong hai sự đồng ý thì không gửi và nói lý do ngay tại ô. Email ngoài trường do backend từ
// chối (EMAIL_NOT_UEH), chữ nhắc hiện dưới ô email. Xong thì sang màn Kích hoạt.
import { type FormEvent, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useRegister } from "@/api/account";
import { ApiError } from "@/api/client";
import { Button, LINK_CLASS } from "@/components/Button";
import { CheckboxField, PasswordField, TextField } from "@/components/TextField";
import { FIELD_TEXT as F, PASSWORD_PROBLEM_TEXT, REGISTER_TEXT as T } from "@/copy/account";
import { errorText } from "@/copy/errors";
import {
  type LocationState,
  normalizeEmail,
  type RegisterIssues,
  registerIssues,
} from "@/lib/account";
import { AccountLayout, FormAlert } from "./AccountLayout";

const EMAIL_CODES = new Set(["EMAIL_NOT_UEH", "EMAIL_INVALID", "EMAIL_TAKEN"]);
// Mở màn Điều khoản rồi quay lại thì giữ email đã gõ (mật khẩu thì không lưu).
const DRAFT_KEY = "ueh-register-email";

export default function Register() {
  const navigate = useNavigate();
  const register = useRegister();
  const [email, setEmail] = useState(() => sessionStorage.getItem(DRAFT_KEY) ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [location, setLocation] = useState<LocationState>("idle");
  const [issues, setIssues] = useState<RegisterIssues>({});
  const formRef = useRef<HTMLFormElement>(null);

  function askLocation() {
    if (!("geolocation" in navigator) || !window.isSecureContext) {
      setLocation("unsupported");
      return;
    }
    setLocation("asking");
    navigator.geolocation.getCurrentPosition(
      () => setLocation("granted"),
      // Hết giờ hay chưa định vị được vẫn là đã cho phép; chỉ từ chối mới chặn.
      (err) => setLocation(err.code === err.PERMISSION_DENIED ? "denied" : "granted"),
      { timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Chỉ báo ô sai đầu tiên và đưa con trỏ tới đó, không chồng nhiều câu đỏ (audit 21/12).
    const all = registerIssues({ email, password, confirm, terms, location });
    const first = (Object.keys(all) as (keyof RegisterIssues)[])[0];
    setIssues(first ? ({ [first]: all[first] } as RegisterIssues) : {});
    if (first) {
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    register.mutate(
      {
        email: normalizeEmail(email),
        password,
        accept_terms: terms,
        allow_location: location === "granted",
      },
      {
        onSuccess: (sent) => {
          sessionStorage.removeItem(DRAFT_KEY);
          navigate(`/app/kich-hoat?email=${encodeURIComponent(sent.email)}`, { state: { sent } });
        },
      },
    );
  }

  const apiError = register.error instanceof ApiError ? register.error : null;
  const pending = apiError?.code === "EMAIL_TAKEN" && apiError.details.activated === false;
  const emailError = issues.email
    ? F.emailEmpty
    : apiError && EMAIL_CODES.has(apiError.code)
      ? pending
        ? T.pending
        : errorText(apiError.code)
      : null;
  const formError = register.error && !(apiError && EMAIL_CODES.has(apiError.code));

  const locationNote =
    location === "asking"
      ? T.locationAsking
      : location === "denied"
        ? T.locationDenied
        : location === "unsupported"
          ? T.locationUnsupported
          : null;

  return (
    <AccountLayout
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={<p className="m-0">{T.lede}</p>}
    >
      <form ref={formRef} noValidate onSubmit={onSubmit} className="flex flex-col gap-4 md:gap-5">
        <TextField
          label={F.email}
          hint={F.emailHint}
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            sessionStorage.setItem(DRAFT_KEY, e.target.value);
            if (register.error) register.reset();
          }}
          error={emailError}
        />
        {pending ? (
          <Button asChild variant="text" className="-mt-3 -ml-1 self-start">
            <Link to={`/app/kich-hoat?email=${encodeURIComponent(normalizeEmail(email))}`}>
              {T.activate}
            </Link>
          </Button>
        ) : null}
        <PasswordField
          label={F.password}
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
        <div className="flex flex-col">
          <CheckboxField
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
            error={issues.terms && !terms ? T.needTerms : null}
            label={
              <>
                {T.termsBefore}
                <Link to="/app/dieu-khoan" className={LINK_CLASS}>
                  {T.termsLink}
                </Link>
              </>
            }
          />
          <CheckboxField
            checked={location === "granted"}
            onChange={(e) => (e.target.checked ? askLocation() : setLocation("idle"))}
            disabled={location === "asking"}
            label={T.location}
            hint={locationNote ?? T.locationHint}
            error={
              issues.location && location !== "granted" ? (locationNote ?? T.needLocation) : null
            }
          />
        </div>
        {formError ? <FormAlert>{errorText(apiError?.code)}</FormAlert> : null}
        <div className="flex flex-col gap-3">
          <Button type="submit" disabled={register.isPending} className="w-full">
            {register.isPending ? T.submitting : T.submit}
          </Button>
          <Button asChild variant="ghost" className="w-full">
            <Link to="/app/dang-nhap">{T.signIn}</Link>
          </Button>
        </div>
      </form>
    </AccountLayout>
  );
}
