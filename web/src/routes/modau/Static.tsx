// Trang mở đầu bản tĩnh của trang mới (story 14.16, gộp story 4.3; UX-DR33): máy không có WebGL hay cảnh 3D lỗi thì
// hiện đủ tiêu đề, câu phụ của tám chương trên nền tĩnh, bảng bốn bãi Cơ sở N và giá sinh viên như chương cuối, rồi
// phần cuộn thường. Chữ, số giống hệt bản điện ảnh (cùng `chapterText`, cùng số từ API).
import "../landing/landing.css";
import "./copy.css";
import "./modau.css";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { Tag } from "@/components/Tag";
import { NAV_TEXT } from "@/copy/landing";
import { chapterText, MODAU_TEXT, type ModauNumbers } from "@/copy/modau";
import type { VehicleType } from "@/lib/vehicleDot";
import type { Price } from "@/map/publicData";
import { CHAPTER_IDS } from "@/three/modau/chapterIds";
import { After } from "./After";
import { ModauNav, type NavTarget } from "./Nav";
import { BayList, campusNBays } from "./PriceTable";
import { scrollToSection, usePublicNumbers } from "./shared";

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
      {/* Khung đầu chương 0 chụp từ cảnh thật (cùng ảnh chờ của bản điện ảnh). */}
      <picture className="md-static-shot">
        <source media="(max-aspect-ratio: 1/1)" srcSet="/modau/poster-tall.webp" />
        <img src="/modau/poster-wide.webp" alt="" width={1440} height={900} />
      </picture>
      <ol id="cach-thue" className="md-static-steps">
        {[1, 2, 3, 4, 5, 6].map((ch) => {
          const t = chapterText(ch, numbers);
          return (
            <li key={ch} id={CHAPTER_IDS[ch]}>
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

export function ModauStaticPage() {
  const { map, numbers, student, staff } = usePublicNumbers();
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  useEffect(() => {
    const on = () => setPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("is-portrait", portrait);
    return () => document.documentElement.classList.remove("is-portrait");
  }, [portrait]);
  const go = (to: NavTarget) =>
    scrollToSection(
      to === "howTo"
        ? "cach-thue"
        : to === "map"
          ? "ban-do-xe"
          : to === "prices"
            ? "bang-gia"
            : "hoi-dap",
    );
  // Mở link có mốc (`#mo-khoa`, `#ban-do-xe`, `#bang-gia`…): cuộn tới đúng mục như bản điện ảnh vào thẳng chương.
  useEffect(() => {
    const id = window.location.hash.replace(/^#/, "");
    if (!id || id === CHAPTER_IDS[0]) return;
    const t = window.setTimeout(() => scrollToSection(id), 0);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="modau">
      <ModauNav portrait={portrait} active={null} onGo={go} solid />
      <ModauStatic
        numbers={numbers}
        student={student}
        staff={staff}
        bays={campusNBays(map.data?.stations ?? [])}
      />
    </div>
  );
}
