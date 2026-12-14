// Phần cuộn thường sau chương 7 của trang mở đầu mới (story 14.16, UX-DR30): bảng giá chi tiết (sinh viên; giảng
// viên, nhân viên), câu hỏi hay gặp, chân trang ghi số liệu và hình chỉ để minh họa kèm nguồn ảnh tham khảo. Nằm
// sau rãnh cuộn của phim, đè lên lớp bản đồ; trang tĩnh (không WebGL) dùng lại nguyên khối này.
import { useState } from "react";
import { Link } from "react-router";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { TARIFF_TEXT } from "@/copy/admin";
import { HELP_TEXT } from "@/copy/help";
import { BRAND, NAV_TEXT } from "@/copy/landing";
import { type ModauNumbers, MODAU_AFTER_TEXT as T } from "@/copy/modau";
import { TARIFFS_TEXT } from "@/copy/renter";
import type { VehicleType } from "@/lib/vehicleDot";
import type { Price } from "@/map/publicData";
import { PriceTable } from "./PriceTable";

type Prices = Partial<Record<VehicleType, Price>>;

/** Giấy phép đáng ghi kèm tên tác giả (giấy phép mở); các nguồn khác chỉ ghi chủ ảnh. */
const OPEN = /^CC/;

/** Nguồn ảnh tham khảo khi dựng mô hình (`public/modau/credits.json`, dữ liệu ghi nguồn, không phải chữ giao diện):
 * chỉ tải khi người xem mở mục, không nằm trong lượt tải đầu. */
type Credit = { author: string; license: string; url: string };
const CREDITS_URL = "/modau/credits.json";

export function After({
  numbers,
  student,
  staff,
  onViewMap,
}: {
  numbers: ModauNumbers;
  student: Prices;
  staff: Prices;
  onViewMap?: () => void;
}) {
  const [credits, setCredits] = useState<Credit[] | null>(null);
  return (
    <div className="landing md-after">
      <section id="bang-gia" className="md-sec">
        <DisplayText
          as="h2"
          text={TARIFFS_TEXT.headline}
          size="md"
          className="max-md:text-display-xs"
        />
        <p className="md-sec-lede">{TARIFFS_TEXT.lede}</p>
        <div className="md-price-grid">
          <div>
            <div className="md-price-head">
              <h3 className="md-price-who">{TARIFF_TEXT.renterKind.student}</h3>
              <span>{T.pricesNote}</span>
            </div>
            <PriceTable prices={student} label={TARIFF_TEXT.renterKind.student} />
          </div>
          <div>
            <div className="md-price-head">
              <h3 className="md-price-who">{TARIFF_TEXT.renterKind.staff}</h3>
              <span>{T.pricesNote}</span>
            </div>
            <PriceTable prices={staff} label={TARIFF_TEXT.renterKind.staff} />
          </div>
        </div>
      </section>
      <section id="hoi-dap" className="md-sec">
        <DisplayText
          as="h2"
          text={HELP_TEXT.suggestionsLabel}
          size="md"
          className="max-md:text-display-xs"
        />
        <dl className="md-faq">
          {T.faq(numbers).map((f) => (
            <div key={f.q}>
              <dt>{f.q}</dt>
              <dd>{f.a}</dd>
            </div>
          ))}
        </dl>
        <div className="md-after-cta">
          {onViewMap ? (
            <Button className="md:min-h-12 md:px-6" onClick={onViewMap}>
              {NAV_TEXT.viewMap}
            </Button>
          ) : null}
          <Button asChild variant="ghost" className="md:min-h-12 md:px-6">
            <Link to="/app/dang-nhap">{NAV_TEXT.rentSignIn}</Link>
          </Button>
        </div>
      </section>
      <footer className="md-foot">
        <p className="md-foot-brand">
          <BrandMark />
          <span>{BRAND}</span>
        </p>
        <p className="md-foot-note">{T.footNote}</p>
        <details
          className="md-credits"
          onToggle={(e) => {
            if (!e.currentTarget.open || credits) return;
            fetch(CREDITS_URL)
              .then((r) => (r.ok ? (r.json() as Promise<Credit[]>) : []))
              .then(setCredits)
              .catch(() => setCredits([]));
          }}
        >
          <summary>{T.creditsLabel}</summary>
          <ul>
            {(credits ?? []).map((c) => (
              <li key={c.url}>
                <a href={c.url} target="_blank" rel="noreferrer">
                  {c.author}
                </a>
                {OPEN.test(c.license) ? <span> · {c.license}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      </footer>
    </div>
  );
}
