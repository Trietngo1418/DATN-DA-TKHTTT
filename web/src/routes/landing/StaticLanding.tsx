import { Link } from "react-router";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { Tag } from "@/components/Tag";
import { LANDING_TEXT as T } from "@/copy/areas";
import { vehiclesLeft } from "@/copy/landing";

// Trang mở đầu bản tĩnh: chữ nhịp 0 trên nền canvas. Dùng khi máy không có WebGL hoặc tải mô hình hỏng (đường
// lùi của bản điện ảnh; story 4.3 làm đầy đủ phần cuộn thường).
export function StaticLanding({ vehicles = null }: { vehicles?: number | null }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1440px] flex-col justify-center px-gutter-mobile py-section md:px-gutter-desktop">
      <title>{T.documentTitle}</title>
      {vehicles !== null ? (
        <Tag dot className="self-start">
          {vehiclesLeft(vehicles)}
        </Tag>
      ) : null}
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
