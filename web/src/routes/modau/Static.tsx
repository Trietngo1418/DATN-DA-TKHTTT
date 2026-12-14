// Trang mở đầu bản tĩnh của trang mới (story 14.16, gộp story 4.3; UX-DR33): máy không có WebGL hay cảnh 3D lỗi thì
// hiện đủ tiêu đề, câu phụ của tám chương trên nền tĩnh, bảng bốn bãi Cơ sở N và giá sinh viên như chương cuối, rồi
// phần cuộn thường. Chữ, số giống hệt bản điện ảnh (cùng `chapterText`, cùng số từ API).
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { Tag } from "@/components/Tag";
import { NAV_TEXT } from "@/copy/landing";
import { chapterText, MODAU_TEXT, type ModauNumbers } from "@/copy/modau";
import type { VehicleType } from "@/lib/vehicleDot";
import type { Price } from "@/map/publicData";
import { After } from "./After";
import { BayList } from "./PriceTable";

type Prices = Partial<Record<VehicleType, Price>>;

export function ModauStatic({
  numbers,
  student,
  staff,
  bays,
}: {
  numbers: ModauNumbers;
  student: Prices;
  staff: Prices;
  bays: readonly { name: string; available: number }[];
}) {
  const last = chapterText(7, numbers);
  return (
    <main className="md-static">
      <section className="md-static-hero">
        <Tag dot className="self-start">
          {MODAU_TEXT.vehiclesLeft(numbers.campusN)}
        </Tag>
        <DisplayText
          as="h1"
          text={chapterText(0, numbers).headline}
          size="xl"
          className="mt-6 max-md:text-display-sm"
        />
        <p className="md-static-lede">{chapterText(0, numbers).lede}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild className="md:min-h-12 md:px-6">
            <Link to="/app">{NAV_TEXT.viewMap}</Link>
          </Button>
          <Button asChild variant="ghost" className="md:min-h-12 md:px-6">
            <Link to="/app/dang-nhap">{NAV_TEXT.signIn}</Link>
          </Button>
        </div>
      </section>
      <ol id="cach-thue" className="md-static-steps">
        {[1, 2, 3, 4, 5, 6].map((ch) => {
          const t = chapterText(ch, numbers);
          return (
            <li key={ch}>
              <DisplayText as="h2" text={t.headline} size="sm" className="max-md:text-display-xs" />
              <p>{t.lede}</p>
            </li>
          );
        })}
      </ol>
      <section id="ban-do-xe" className="md-static-board landing">
        <div className="board">
          <DisplayText as="h2" text={last.headline} className="disp t6" />
          <p className="lede6">{last.lede}</p>
          <BayList bays={bays} />
          <div className="cta">
            <Button asChild className="w-full md:min-h-12">
              <Link to="/app/dang-nhap">{NAV_TEXT.rentSignIn}</Link>
            </Button>
          </div>
        </div>
      </section>
      <After numbers={numbers} student={student} staff={staff} />
    </main>
  );
}
