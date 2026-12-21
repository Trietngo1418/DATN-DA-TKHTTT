// Màn Chuyến đang chạy (NT-10, story 4.10 phần 4.11): thiết kế để liếc khi đang lái. Cước tạm
// tính cỡ lớn, thời gian, quãng đường, bản đồ thu gọn bám theo Xe, nút "Kết thúc chuyến" to ở đáy.
// Mọi con số là số server gửi (`GET /me/trips/current`): SSE `trips.trip_updated` tới thì hỏi lại,
// mất SSE thì hỏi theo nhịp bản tin 10 giây; app không tự đếm giờ hay cộng km. Số cước không đặt
// trong vùng aria-live để trình đọc màn hình không đọc lại mỗi 10 giây.
// Laptop: thanh bên trái, bản đồ trong khung bo lớn, các khối chữ trong thẻ trắng nổi bên trái
// (mockup app-desktop B). Kết thúc chuyến cần chụp ảnh xe trong bãi nên laptop chỉ chỉ đường sang
// điện thoại (story 4.18), nút kết thúc chỉ có dưới 1024px.
// Bấm kết thúc: Xe chưa trong bãi (số server) thì hộp thoại NT-11, trong bãi thì sang màn chụp
// Ảnh trả xe (story 9.5), màn đó gửi lệnh khóa. Nhãn điểm đến trên bản đồ là nút mở hộp chọn hoặc
// đổi Bãi điểm đến (`PUT /me/trips/current/destination`, story 10.1 phần 10.2).
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useSession } from "@/api/account";
import { ApiError } from "@/api/client";
import { usePublicMap } from "@/api/queries";
import { useStreamEvents, useStreamStatus } from "@/api/stream";
import { tripKeys, useChangeDestination, useCurrentTrip } from "@/api/trips";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { MoneyFigure } from "@/components/MoneyFigure";
import { errorText } from "@/copy/errors";
import { CARD_TEXT } from "@/copy/map";
import { TRIP_TEXT as T } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDistance, formatMoney, formatWalkDistance } from "@/lib/format";
import {
  type CurrentTrip,
  destinationOptions,
  distanceBasis,
  fareBreakdown,
  formatTripClock,
  notHereBefore,
  rangeShort,
  remainingAlong,
  routeTag,
  tripPollMs,
} from "@/lib/trip";
import { cn } from "@/lib/utils";
import type { LngLat } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { toMapStations } from "@/map/publicData";
import type { MapVehicle } from "@/map/types";
import { OfflineBanner } from "./AccountBar";
import { RENTER_PATHS } from "./menu";
import { NotHereDialog, type Stop } from "./NotHereDialog";
import { APP_PATHS, damagePath, lockingPath, tripDonePath } from "./paths";
import { RenterRail } from "./RenterRail";
import { StationChips } from "./StationChips";
import { StatusScreen } from "./StatusScreen";
import { withCode } from "./UnlockDialogs";

const DISMISSED_KEY = (tripId: string) => `ueh:yeu-cau-tra-xe:${tripId}`;

export default function Trip() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const streamOpen = useStreamStatus() === "open";
  const current = useCurrentTrip(true, tripPollMs(streamOpen));
  const trip = current.data;

  useStreamEvents((type, data) => {
    const d = (data ?? {}) as { id?: string };
    if (type === "trips.trip_ended" && d.id) {
      qc.invalidateQueries({ queryKey: tripKeys.current });
      navigate(tripDonePath(d.id), { replace: true });
    } else if (
      type === "trips.trip_updated" ||
      type === "trips.lock_failed" ||
      type === "stream.connected"
    ) {
      qc.invalidateQueries({ queryKey: tripKeys.current });
    }
  });

  // Đang có lệnh khóa chờ (bấm kết thúc từ máy khác, hoặc tải lại trang): sang màn Đang khóa xe.
  const endCommand = trip?.end_command_id;
  useEffect(() => {
    if (endCommand) navigate(lockingPath(endCommand), { replace: true });
  }, [endCommand, navigate]);

  if (trip === null) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="idle"
        title={T.none}
        note={T.noneNote}
        actions={
          <Button asChild className="w-full">
            <Link to={APP_PATHS.map}>{T.toMap}</Link>
          </Button>
        }
      />
    );
  }
  if (!trip) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone={current.isError ? "failed" : "waiting"}
        title={current.isError ? T.error : T.loading}
        actions={
          current.isError ? (
            <Button className="w-full" onClick={() => current.refetch()}>
              {T.retry}
            </Button>
          ) : null
        }
      />
    );
  }
  return <Riding trip={trip} stale={current.isError} />;
}

function Riding({ trip, stale }: { trip: CurrentTrip; stale: boolean }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const guide = useChangeDestination(qc);
  const [stop, setStop] = useState<Stop | null>(null);
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem(DISMISSED_KEY(trip.id)) === "1",
  );
  const publicMap = usePublicMap({ refetchMs: 60_000 });
  const stations = useMemo(
    () => (publicMap.data ? toMapStations(publicMap.data) : []),
    [publicMap.data],
  );
  // Hộp chọn điểm đến: null là đóng, chuỗi rỗng là mở mà chưa chọn Bãi nào.
  const [choice, setChoice] = useState<string | null>(null);
  // Vị trí lúc mở hộp: xe vẫn chạy nhưng các Bãi không tự xếp lại dưới ngón tay.
  const [sortAt, setSortAt] = useState<[number, number] | null>(null);
  const options = useMemo(
    () =>
      destinationOptions(publicMap.data?.stations ?? [], null, {
        vehicleType: trip.vehicle_type,
        at: sortAt,
      }),
    [publicMap.data, trip.vehicle_type, sortAt],
  );
  const openChooser = () => {
    setSortAt(trip.lon !== null && trip.lat !== null ? [trip.lon, trip.lat] : null);
    setChoice(trip.destination_station_id ?? "");
  };

  const position: LngLat | null =
    trip.lon !== null && trip.lat !== null ? [trip.lon, trip.lat] : null;
  const vehicles: MapVehicle[] = position
    ? [
        {
          id: trip.id,
          code: trip.vehicle_code,
          vehicleType: trip.vehicle_type,
          status: "available",
          position,
        },
      ]
    : [];
  const route = trip.route && trip.route.length > 1 ? [trip.route as LngLat[]] : undefined;
  const tag = routeTag(trip);
  // Story 11.3: còn đường tới điểm đến mà pin (theo mô hình) không đủ thì nhắc trả ở bãi gần hơn.
  const left = trip.destination_name ? remainingAlong(route?.[0], position) : null;
  const short = rangeShort(trip.range_m, left);
  const basis = distanceBasis(trip);

  const startEnd = () => {
    const gate = notHereBefore(trip.station);
    if (gate) {
      setStop({ ...gate, stationId: trip.station?.station_id ?? null });
      return;
    }
    navigate(APP_PATHS.tripReturn);
  };

  const goTo = (stationId: string) => {
    if (stationId === trip.destination_station_id) {
      setStop(null);
      return;
    }
    guide.mutate(stationId, { onSettled: () => setStop(null) });
  };

  const askReturn = trip.return_requested && !dismissed;
  const closeReturn = () => {
    sessionStorage.setItem(DISMISSED_KEY(trip.id), "1");
    setDismissed(true);
  };
  const nearest = trip.station && !trip.station.inside ? trip.station : null;

  const email = useSession().data?.email ?? "";
  const guideError = guide.error
    ? errorText(guide.error instanceof ApiError ? guide.error.code : null)
    : null;

  return (
    <main className="flex min-h-dvh flex-col gap-5 bg-card px-gutter-mobile pt-[calc(1rem+var(--offline-gap,0px))] pb-4 lg:relative lg:block lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:bg-canvas lg:p-0">
      <title>{T.documentTitle}</title>
      <RenterRail />
      {/* Bản đồ: giữa các khối chữ trên điện thoại, phủ cả màn trên laptop. */}
      <section
        aria-label={T.map}
        className="relative order-4 min-h-[220px] flex-1 overflow-hidden rounded-2xl lg:absolute lg:top-4 lg:right-4 lg:bottom-4 lg:left-[280px]"
      >
        <MapView
          key={`${trip.destination_station_id ?? "-"}:${route?.[0]?.length ?? 0}`}
          className="absolute inset-0 h-full w-full rounded-none"
          label={T.map}
          zoomInLabel={T.zoomIn}
          zoomOutLabel={T.zoomOut}
          mode="renter"
          vehicles={vehicles}
          stations={stations}
          routes={route}
          follow={position}
          {...(position ? { initialView: { center: position, zoom: 17 } } : {})}
          controlsClassName="top-3 right-3 lg:top-6 lg:right-6"
        />
        <button
          type="button"
          onClick={openChooser}
          className="absolute top-3 left-3 inline-flex min-h-touch max-w-[calc(100%-5rem)] items-center gap-1.5 rounded-pill bg-card px-4 text-body-sm font-semibold text-ink lg:top-6 lg:left-[500px]"
        >
          {trip.destination_name ? (
            <>
              <span className="truncate">{T.to(trip.destination_name)}</span>
              <span className="shrink-0 font-normal text-ink-secondary underline underline-offset-2">
                {T.change}
              </span>
            </>
          ) : (
            <>
              <Icon name="plus" size={16} />
              <span className="truncate">{T.choose}</span>
            </>
          )}
        </button>
      </section>

      {/* Thẻ chữ: trên điện thoại các khối xếp thẳng vào cột của màn (contents). */}
      <div className="contents lg:absolute lg:top-8 lg:bottom-8 lg:left-[296px] lg:z-10 lg:flex lg:w-[460px] lg:flex-col lg:gap-5 lg:overflow-y-auto lg:rounded-3xl lg:bg-card lg:p-card">
        <header className="order-1 flex items-center gap-3">
          <Link
            to={APP_PATHS.map}
            aria-label={T.toMap}
            className="inline-flex size-touch shrink-0 items-center justify-center rounded-full bg-mist text-ink lg:hidden"
          >
            <Icon name="back" size={18} />
          </Link>
          <p className="m-0 min-w-0 flex-1 truncate text-body-md font-semibold text-ink">
            {withCode(T.riding(trip.vehicle_code), trip.vehicle_code)}
            <span className="hidden font-normal text-ink-secondary sm:inline">
              {" · "}
              {VEHICLE_TYPE_TEXT[trip.vehicle_type]}
            </span>
          </p>
          {/* Đúng tuyến là bình thường nên không gắn nhãn; chỉ lệch tuyến mới hiện (audit 21/12). */}
          {tag === "off" ? (
            <Badge tone="warning" className="shrink-0">
              {T.offRoute}
            </Badge>
          ) : null}
        </header>

        <div className="order-2 flex flex-col gap-4">
          {trip.return_requested ? (
            <p className="m-0 rounded-xl bg-danger-surface px-4 py-3 text-body-md font-semibold text-danger-strong">
              {T.returnTag}. {T.returnTitle}.
            </p>
          ) : null}
          <MoneyFigure
            amount={trip.fare.total}
            breakdown={fareBreakdown(trip.fare)}
            srLabel={T.fare}
            size="lg"
            className={cn(stale && "opacity-60")}
          />
          {/* Một dòng "0:20 · 120 m": số đã có đơn vị nên nhãn chỉ còn cho trình đọc màn hình. */}
          <dl className="m-0 flex items-baseline gap-3 font-semibold text-ink text-title-page num">
            <div className="flex">
              <dt className="sr-only">{T.time}</dt>
              <dd className="m-0">{formatTripClock(trip.seconds)}</dd>
            </div>
            <span aria-hidden className="text-ink-tertiary">
              ·
            </span>
            <div className="flex">
              <dt className="sr-only">{T.distance}</dt>
              <dd className="m-0">{formatDistance(trip.actual_m)}</dd>
            </div>
          </dl>
          {basis ? (
            <p className="m-0 text-pretty text-body-sm text-ink-secondary">
              {basis === "off_route" ? T.offRouteNote : T.changedNote}
            </p>
          ) : null}
          {trip.battery_pct != null ? (
            <p className="m-0 flex items-baseline justify-between gap-4 border-line border-t pt-3 text-body-md text-ink-secondary">
              <span>{T.batteryLabel}</span>
              <span className="font-semibold text-ink num">
                {CARD_TEXT.batteryValue(
                  trip.battery_pct,
                  trip.range_m == null ? null : formatWalkDistance(trip.range_m),
                )}
              </span>
            </p>
          ) : null}
          {short && trip.range_m != null && left != null && trip.destination_name ? (
            <div
              role="status"
              className="flex flex-col gap-1 rounded-xl bg-yellow px-4 py-3 text-ink"
            >
              <p className="m-0 text-body-md font-semibold">
                {T.shortTitle(trip.destination_name)}
              </p>
              <p className="m-0 text-pretty text-body-md">
                {T.shortBody(formatWalkDistance(trip.range_m), formatDistance(left))}
              </p>
            </div>
          ) : null}
          {trip.fare_warned ? (
            <div className="flex flex-col gap-1 rounded-xl bg-yellow px-4 py-3 text-ink">
              <p className="m-0 text-body-md font-semibold">{T.warnTitle}</p>
              <p className="m-0 text-pretty text-body-sm">
                {T.balance} {formatMoney(trip.balance)}. {T.warnBody}
              </p>
              <Link
                to={APP_PATHS.topup}
                className="self-start text-body-sm font-semibold text-ink underline"
              >
                {T.topup}
              </Link>
            </div>
          ) : (
            <p className="m-0 flex items-baseline justify-between gap-4 border-line border-t pt-3 text-body-md text-ink-secondary">
              <span>{T.balance}</span>
              <span className="font-semibold text-ink num">{formatMoney(trip.balance)}</span>
            </p>
          )}
        </div>

        <div className="sticky bottom-0 order-5 -mx-gutter-mobile flex flex-col gap-3 bg-card px-gutter-mobile pt-2 pb-[max(0px,env(safe-area-inset-bottom))] lg:static lg:mx-0 lg:mt-auto lg:p-0">
          <div className="flex gap-2">
            <Button asChild variant="ghost" className="flex-1">
              <Link to={damagePath(trip.vehicle_code)}>{T.report}</Link>
            </Button>
            <Button asChild variant="ghost" className="flex-1">
              <Link to={RENTER_PATHS.help}>{T.help}</Link>
            </Button>
          </div>
          <Button size="lg" className="w-full lg:hidden" onClick={startEnd}>
            {T.end}
          </Button>
          <div className="hidden flex-col gap-1 border-line border-t pt-4 lg:flex">
            <p className="m-0 text-body-lg font-semibold text-ink">{T.endOnPhone}</p>
            <p className="m-0 text-pretty text-body-md text-ink-secondary">
              {T.endOnPhoneNote(`${window.location.host}${APP_PATHS.trip}`, email)}
            </p>
          </div>
          {guideError ? (
            <p role="alert" className="m-0 text-pretty text-body-md text-danger-strong">
              {guideError}
            </p>
          ) : null}
        </div>
      </div>

      <NotHereDialog
        stop={stop}
        busy={guide.isPending}
        onClose={() => setStop(null)}
        onGuide={goTo}
        onRetry={() => {
          setStop(null);
          navigate(APP_PATHS.tripReturn);
        }}
      />
      <Dialog
        open={askReturn && !stop}
        onOpenChange={(o) => (o ? null : closeReturn())}
        title={T.returnTitle}
        actions={
          nearest ? (
            <Button
              className="w-full md:w-auto"
              disabled={guide.isPending}
              onClick={() => {
                closeReturn();
                goTo(nearest.station_id);
              }}
            >
              {T.guide}
            </Button>
          ) : (
            <Button className="w-full md:w-auto" onClick={closeReturn}>
              {T.returnOk}
            </Button>
          )
        }
      >
        <Badge tone="danger" className="self-start">
          {T.returnTag}
        </Badge>
        <p className="m-0 text-pretty text-body-md text-ink-secondary">{T.returnBody}</p>
      </Dialog>
      <Dialog
        open={choice !== null && !stop}
        onOpenChange={(o) => (o ? null : setChoice(null))}
        title={T.choose}
        description={T.chooseNote}
        actions={
          <Button
            className="w-full md:w-auto"
            disabled={!choice || guide.isPending}
            onClick={() => {
              if (choice) goTo(choice);
              setChoice(null);
            }}
          >
            {T.chooseGo}
          </Button>
        }
      >
        <StationChips
          legend={T.chooseAsk}
          options={options}
          value={choice || null}
          onChange={setChoice}
        />
      </Dialog>
      <OfflineBanner />
    </main>
  );
}
