import { Link } from "react-router";
import { Button } from "@/components/Button";
import { ADMIN_TEXT as T } from "@/copy/areas";
import { SignOutButton } from "@/routes/account/SignOutButton";

// Khung tạm của khu, chỉ để route và gói riêng có thật. Màn nghiệp vụ đến ở các epic sau.
export default function Area() {
  return (
    <main className="mx-auto max-w-[1440px] px-gutter-mobile py-section md:px-gutter-desktop">
      <title>{T.documentTitle}</title>
      <h1 className="font-display-type text-display-sm uppercase text-ink">{T.headline}</h1>
      <p className="mt-4 max-w-[34rem] text-pretty text-body-lg text-ink-secondary">{T.note}</p>
      <div className="mt-10 flex flex-wrap gap-3">
        <Button asChild variant="ghost">
          <Link to="/">{T.back}</Link>
        </Button>
        <SignOutButton variant="ghost" />
      </div>
    </main>
  );
}
