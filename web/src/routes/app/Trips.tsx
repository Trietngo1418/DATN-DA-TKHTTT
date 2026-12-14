// Lịch sử chuyến (NT-16, story 4.16 phần 4.17): chuyến mới nhất trước, mỗi dòng có ngày giờ, mã và
// Loại xe, quãng đường, Bãi trả xe, Cước; chạm một dòng mở Chi tiết chuyến. Chuyến còn chạy dẫn về
// màn Chuyến đang đi. Trống thì một câu và lối về bản đồ xe. Theo trang (`?trang=`). Đầu danh sách
// có Điểm lái trung bình 10 chuyến gần nhất, mỗi dòng có Điểm lái của chuyến đó (story 10.4).
import { Link, useSearchParams } from "react-router";
import { TRIP_PAGE_SIZE, type TripOut, useMyDrivingScore, useTrips } from "@/api/trips";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { DRIVING_TEXT, TRIPS_TEXT as T } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatAverage } from "@/lib/driving";
import { formatDistance, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { pageCount, pageFromParam } from "@/lib/wallet";
import { formatWhen } from "@/lib/when";
import { AppPage } from "./AppPage";
import { APP_PATHS } from "./paths";

function TripRow({ t }: { t: TripOut }) {
  const running = !t.ended_at;
  const notes = [
    formatDistance(t.actual_m),
    t.end_station_name ? T.returnedAt(t.end_station_name) : null,
  ].filter(Boolean);
  return (
    <li className="border-line border-t first:border-t-0">
      <Link
        to={running ? APP_PATHS.trip : APP_PATHS.tripDetail(t.id)}
        className="-mx-3 flex min-h-touch items-center justify-between gap-4 rounded-lg px-3 py-3 text-ink no-underline hover:bg-mist focus-visible:bg-mist"
      >
        <div className="min-w-0">
          <p className="m-0 text-body-sm text-ink-tertiary num">{formatWhen(t.started_at)}</p>
          <p className="m-0 mt-0.5 text-body-lg font-medium text-ink">
            <span className="whitespace-nowrap">{t.vehicle_code}</span>
            {" · "}
            {VEHICLE_TYPE_TEXT[t.vehicle_type]}
          </p>
          <p className="m-0 mt-0.5 text-pretty text-body-md text-ink-secondary num">
            {notes.join(" · ")}
            {t.driving_score != null ? (
              <>
                {" · "}
                <span className="whitespace-nowrap">{DRIVING_TEXT.inRow(t.driving_score)}</span>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {running ? (
            <span className="rounded-pill bg-mint px-2.5 py-1 font-mono text-label-mono-sm uppercase text-ink">
              {T.running}
            </span>
          ) : (
            <span className="text-body-lg font-semibold text-ink num">
              {t.fare ? formatMoney(t.fare.total) : null}
            </span>
          )}
          <Icon name="chev" size={18} className="text-ink-tertiary" />
        </div>
      </Link>
    </li>
  );
}

/** Điểm lái trung bình 10 chuyến gần nhất; chưa có chuyến nào có điểm thì không hiện. */
function AverageScore() {
  const score = useMyDrivingScore().data;
  if (!score || score.average == null) return null;
  const D = DRIVING_TEXT;
  return (
    <div className="mb-6 flex items-center justify-between gap-4 rounded-xl bg-mist p-panel">
      <div className="min-w-0">
        <p className="m-0 text-body-md font-semibold text-ink">{D.average}</p>
        <p className="m-0 text-body-sm text-ink-secondary">{D.averageOf(score.trips.length)}</p>
      </div>
      <p className="m-0 flex shrink-0 items-baseline gap-1">
        <span className="font-display-type text-display-xs leading-none text-ink num">
          {formatAverage(score.average)}
        </span>
        <span className="font-mono text-label-mono text-ink-tertiary">{D.outOf}</span>
      </p>
    </div>
  );
}

export default function Trips() {
  const [params, setParams] = useSearchParams();
  const page = pageFromParam(params.get("trang"));
  const trips = useTrips(page);
  const data = trips.data;
  const pages = data ? pageCount(data.total, TRIP_PAGE_SIZE) : 1;
  const go = (p: number) => {
    setParams(p > 1 ? { trang: String(p) } : {});
    window.scrollTo({ top: 0 });
  };

  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      back={{ to: APP_PATHS.map, label: T.back }}
    >
      {trips.isPending ? (
        <p role="status" className="m-0 text-body-lg text-ink-secondary">
          {T.loading}
        </p>
      ) : trips.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="m-0 text-body-lg text-ink">{T.error}</p>
          <Button variant="ghost" size="md" onClick={() => trips.refetch()}>
            {T.retry}
          </Button>
        </div>
      ) : data && data.items.length > 0 ? (
        <>
          <AverageScore />
          <ul
            aria-label={T.list}
            className={cn("m-0 list-none p-0", trips.isPlaceholderData && "opacity-60")}
          >
            {data.items.map((t) => (
              <TripRow key={t.id} t={t} />
            ))}
          </ul>
          {pages > 1 ? (
            <nav
              aria-label={T.list}
              className="mt-4 flex items-center justify-between gap-3 border-line border-t pt-4"
            >
              <Button variant="ghost" size="md" disabled={page <= 1} onClick={() => go(page - 1)}>
                {T.prev}
              </Button>
              <span className="font-mono text-label-mono text-ink-tertiary num">
                {T.page(Math.min(page, pages), pages)}
              </span>
              <Button
                variant="ghost"
                size="md"
                disabled={page >= pages}
                onClick={() => go(page + 1)}
              >
                {T.next}
              </Button>
            </nav>
          ) : null}
        </>
      ) : (
        <div className="flex flex-col items-start gap-4">
          <p className="m-0 text-pretty text-body-lg text-ink-secondary">{T.empty}</p>
          <Button asChild>
            <Link to={APP_PATHS.map}>{T.toMap}</Link>
          </Button>
        </div>
      )}
    </AppPage>
  );
}
