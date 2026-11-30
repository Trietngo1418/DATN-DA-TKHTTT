// Trang đăng nhập tạm của đợt G: nút "Đăng nhập để thuê xe" dẫn tới đây. Màn đăng nhập bằng email trường thuộc
// epic xác thực, dựng sau buổi trình.
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { SIGN_IN_SOON_TEXT as T } from "@/copy/map";

export default function SignInSoon() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col justify-center px-gutter-mobile py-section md:px-gutter-desktop">
      <title>{T.documentTitle}</title>
      <div className="rounded-3xl bg-card p-card">
        <h1 className="font-display-type text-display-sm uppercase leading-[1.04] text-ink">
          {T.headline}
        </h1>
        <p className="mt-4 text-pretty text-body-lg text-ink-secondary">{T.note}</p>
        <Button asChild className="mt-8">
          <Link to="/app">{T.back}</Link>
        </Button>
      </div>
    </main>
  );
}
