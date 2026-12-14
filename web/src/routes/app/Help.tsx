// Màn Trợ giúp (NT-24, phần không cần AI): đang có chuyến thì lối "Về chuyến đang đi" lên đầu; số
// đội vận hành gọi được bằng một chạm; dưới cùng là các lối tự xử lý (khiếu nại, phiếu đã gửi,
// bảng giá). Khung trò chuyện với trợ lý gắn vào màn này khi API chatbot đã có.
import { Link } from "react-router";
import { useCurrentTrip } from "@/api/trips";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { HELP_TEXT as T } from "@/copy/support";
import { HELP_HOTLINE } from "@/lib/hotline";
import { AppPage } from "./AppPage";
import { RENTER_PATHS } from "./menu";
import { APP_PATHS } from "./paths";
import { withCode } from "./UnlockDialogs";

const SELF = [
  { to: RENTER_PATHS.trips, title: T.complaint, note: T.complaintNote },
  { to: RENTER_PATHS.support, title: T.cases, note: T.casesNote },
  { to: RENTER_PATHS.tariffs, title: T.tariffs, note: T.tariffsNote },
] as const;

export default function Help() {
  const trip = useCurrentTrip().data;

  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={T.lede}
      back={{ to: APP_PATHS.map, label: T.back }}
    >
      <div className="flex flex-col gap-8">
        {trip ? (
          <section className="-mx-4 flex flex-col gap-3 rounded-xl bg-mint p-4">
            <p className="m-0 text-body-lg font-semibold text-ink">
              {withCode(T.tripOpen(trip.vehicle_code), trip.vehicle_code)}
            </p>
            <p className="-mt-2 m-0 text-body-md text-ink-secondary">{T.tripNote}</p>
            <Button asChild className="w-full">
              <Link to={APP_PATHS.trip}>{T.toTrip}</Link>
            </Button>
          </section>
        ) : null}

        <section aria-labelledby="tro-giup-goi" className="flex flex-col gap-3">
          <h2
            id="tro-giup-goi"
            className="m-0 font-mono text-label-mono uppercase text-ink-tertiary"
          >
            {T.hotline}
          </h2>
          <p className="m-0 font-display-type text-display-xs uppercase leading-none text-ink num lg:text-display-sm">
            {HELP_HOTLINE.label}
          </p>
          <Button asChild variant={trip ? "ghost" : "primary"} className="w-full">
            <a href={`tel:${HELP_HOTLINE.tel}`} aria-label={T.callLabel(HELP_HOTLINE.label)}>
              {T.call}
            </a>
          </Button>
        </section>

        <section aria-labelledby="tro-giup-tu-xu-ly" className="flex flex-col gap-1">
          <h2
            id="tro-giup-tu-xu-ly"
            className="m-0 font-mono text-label-mono uppercase text-ink-tertiary"
          >
            {T.self}
          </h2>
          <ul className="m-0 flex list-none flex-col p-0">
            {SELF.map((s) => (
              <li key={s.to} className="border-line border-t first:border-t-0">
                <Link
                  to={s.to}
                  className="-mx-3 flex min-h-touch items-center justify-between gap-4 rounded-lg px-3 py-3 text-ink no-underline hover:bg-mist focus-visible:bg-mist"
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-body-lg font-medium">{s.title}</span>
                    <span className="text-body-md text-ink-secondary">{s.note}</span>
                  </span>
                  <Icon name="chev" size={18} className="shrink-0 text-ink-tertiary" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AppPage>
  );
}
