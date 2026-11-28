import { Link } from "react-router";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { Tag } from "@/components/Tag";
import { LANDING_TEXT as T } from "@/copy/areas";

// Trang mở đầu tạm: chữ nhịp 0 trên nền canvas. Cảnh điện ảnh 3D thay phần này ở đợt E–G.
export default function Landing() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1440px] flex-col justify-center px-gutter-mobile py-section md:px-gutter-desktop">
      <title>{T.documentTitle}</title>
      <Tag dot className="self-start">
        {T.tag}
      </Tag>
      <DisplayText as="h1" text={T.headline} size="md" className="mt-6 md:text-display-xl" />
      <p className="mt-6 max-w-[34rem] text-pretty text-body-lg text-ink-secondary">{T.lede}</p>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <Button asChild className="md:min-h-12 md:px-6">
          <Link to="/app">{T.primary}</Link>
        </Button>
        <Button asChild variant="ghost" className="md:min-h-12 md:px-6">
          <Link to="/app">{T.signIn}</Link>
        </Button>
      </div>
    </main>
  );
}
