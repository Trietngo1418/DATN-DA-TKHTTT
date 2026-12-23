// Mục Chuyến (NT-16, story 4.16 phần 4.17): chuyến mới nhất trước, mỗi dòng là nơi đã đến, ngày giờ,
// Loại xe, quãng đường và Cước; chạm một dòng mở Chi tiết chuyến. Chuyến còn chạy dẫn về
// màn Chuyến đang đi. Trống thì một câu và nút quét để mở khóa. Theo trang (`?trang=`). Đầu danh sách
// có Điểm lái trung bình 10 chuyến gần nhất; điểm từng chuyến nằm ở Chi tiết chuyến (story 10.4).
import { Link, useSearchParams } from "react-router";
import { TRIP_PAGE_SIZE, type TripOut, useMyDrivingScore, useTrips } from "@/api/trips";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { type Riding, RidingCompare, usualText } from "@/components/RidingCompare";
import { TABS_TEXT } from "@/copy/ride";
import { DRIVING_TEXT, RIDING_TEXT as R, TRIPS_TEXT as T } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatAverage } from "@/lib/driving";
import { formatDistance, formatMoney } from "@/lib/format";
import { capFirst, shortLot } from "@/lib/ride";
import { cn } from "@/lib/utils";
import { pageCount, pageFromParam } from "@/lib/wallet";
import { formatWhen } from "@/lib/when";
import { AppPage } from "./AppPage";
import { APP_PATHS } from "./paths";

function TripRow({ t }: { t: TripOut }) {
  const running = !t.ended_at;
  const vehicle = VEHICLE_TYPE_TEXT[t.vehicle_type];
  return (
    <li className="border-line border-t first:border-t-0">
      <Link
        to={running ? APP_PATHS.trip : APP_PATHS.tripDetail(t.id)}
        className="-mx-3 flex min-h-[72px] items-center justify-between gap-4 rounded-lg px-3 py-3 text-ink no-underline hover:bg-mist focus-visible:bg-mist"
      >
        <div className="min-w-0">
          <p className="m-0 text-pretty font-semibold text-body-lg text-ink">
            {t.end_station_name ? capFirst(shortLot(t.end_station_name)) : vehicle}
          </p>
          <p className="num m-0 mt-0.5 text-pretty text-body-md text-ink-secondary">
            {[
              formatWhen(t.started_at),
              t.end_station_name ? vehicle : null,
              formatDistance(t.actual_m),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {running ? (
            <Badge tone="info" className="-mr-2">
              {T.running}
            </Badge>
          ) : (
            <span className="num font-semibold text-body-lg text-ink">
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
  return (
    <div className="mb-2 border-line border-b pb-5">
      <p className="m-0 flex items-center justify-between gap-4 text-body-lg text-ink">
        {DRIVING_TEXT.average}
        <span className="num shrink-0 font-display-type text-[44px] leading-none">
          {formatAverage(score.average)}
        </span>
      </p>
      {score.compare ? <MyRiding riding={score.compare} /> : null}
    </div>
  );
}

/** Lỗi nhiều hơn mức thường nhất và cách sửa; không lỗi nào vượt thì nói vậy. */
function MyRiding({ riding }: { riding: Riding }) {
  const worst = riding.kinds.find((k) => k.high);
  return (
    <section className="mt-5">
      <h2 className="m-0 text-balance font-semibold text-body-lg text-ink num">
        {worst
          ? R.lead(DRIVING_TEXT.kind[worst.kind], worst.count, usualText(worst.usual))
          : R.calm}
      </h2>
      {worst ? (
        <p className="m-0 mt-1 text-pretty text-body-lg text-ink-secondary">{R.tip[worst.kind]}</p>
      ) : null}
      <RidingCompare riding={riding} className="mt-4" />
    </section>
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
    <AppPage documentTitle={T.documentTitle} headline={T.headline}>
      {trips.isPending ? (
        <ListSkeleton label={T.loading} />
      ) : trips.isError ? (
        <LoadError text={T.error} retry={T.retry} onRetry={() => trips.refetch()} />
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
              <span className="text-body-sm text-ink-secondary num">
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
            <Link to={APP_PATHS.map}>{TABS_TEXT.ride}</Link>
          </Button>
        </div>
      )}
    </AppPage>
  );
}
