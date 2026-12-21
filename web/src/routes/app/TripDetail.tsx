// Chi tiết chuyến (NT-17, story 4.16 phần 4.17): lộ trình dựng từ bản tin của Xe vẽ trên bản đồ (chấm
// xe ở điểm cuối), Cước tách khoản, km tính theo đường app vẽ hay theo thực tế, thời gian, quãng
// đường, Bãi trả xe, đánh giá, Điểm lái (story 10.4: các lần bị trừ điểm đánh số trên lộ trình).
// Chỉ xem được Chuyến của mình: server trả 404 với Chuyến người khác. Laptop hai cột: bản đồ lớn và
// Điểm lái bên trái, Cước và các dòng bên phải; điện thoại thì Điểm lái nằm sau Cước.
import type { Map as MapLibre } from "maplibre-gl";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { ApiError } from "@/api/client";
import { usePublicMap } from "@/api/queries";
import { useCases } from "@/api/support";
import { type TripOut, useTrip, useTripDriving, useTripTrack } from "@/api/trips";
import { Button } from "@/components/Button";
import { MoneyFigure } from "@/components/MoneyFigure";
import { TRIP_COMPLAINT_TEXT } from "@/copy/support";
import { TRIP_DETAIL_TEXT as T, TRIP_DONE_TEXT } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { caseSlug } from "@/lib/cases";
import { formatDistance, formatDuration } from "@/lib/format";
import { fareBreakdown, trackBounds } from "@/lib/trip";
import { formatWhen } from "@/lib/when";
import type { LngLat } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { toMapStations } from "@/map/publicData";
import type { MapVehicle } from "@/map/types";
import { AppPage } from "./AppPage";
import { DrivingScore, useDrivingMarkers } from "./DrivingScore";
import { APP_PATHS, casePath, complaintPath } from "./paths";
import { StatusScreen } from "./StatusScreen";

export default function TripDetail() {
  const { tripId = "" } = useParams();
  const trip = useTrip(tripId);

  if (trip.error instanceof ApiError && (trip.error.status === 404 || trip.error.status === 422)) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="failed"
        title={T.missing}
        actions={
          <Button asChild className="w-full">
            <Link to={APP_PATHS.trips}>{T.back}</Link>
          </Button>
        }
      />
    );
  }
  const t = trip.data;
  if (!t) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone={trip.isError ? "failed" : "waiting"}
        title={trip.isError ? T.error : T.loading}
        actions={
          trip.isError ? (
            <Button className="w-full" onClick={() => trip.refetch()}>
              {T.retry}
            </Button>
          ) : null
        }
      />
    );
  }
  if (!t.ended_at || !t.fare) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="idle"
        title={T.running}
        actions={
          <Button asChild className="w-full">
            <Link to={APP_PATHS.trip}>{T.toTrip}</Link>
          </Button>
        }
      />
    );
  }
  return <Detail trip={t} fare={t.fare} />;
}

function Detail({ trip, fare }: { trip: TripOut; fare: NonNullable<TripOut["fare"]> }) {
  const km = formatDistance(fare.billed_m);
  return (
    <AppPage
      wide
      documentTitle={T.documentTitle}
      headline={T.headline(trip.vehicle_code)}
      lede={`${formatWhen(trip.started_at)} · ${VEHICLE_TYPE_TEXT[trip.vehicle_type]}`}
      back={{ to: APP_PATHS.trips, label: T.back }}
    >
      {/* Hàng 2 co giãn: cột phải dài hơn thì phần dư dồn xuống dưới Điểm lái, không đẩy hàng đầu. */}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,340px)] xl:grid-rows-[auto_1fr] xl:gap-x-10">
        <Track trip={trip} />
        <div className="flex flex-col gap-6 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <MoneyFigure
            amount={fare.total}
            breakdown={fareBreakdown(fare)}
            srLabel={TRIP_DONE_TEXT.fare}
          />
          <p className="-mt-3 m-0 text-pretty text-body-sm text-ink-secondary">
            {trip.billed_by_route ? TRIP_DONE_TEXT.byRoute(km) : TRIP_DONE_TEXT.byActual(km)}
          </p>
          <dl className="m-0 flex flex-col">
            <Row label={T.time} value={formatDuration(fare.minutes)} />
            <Row label={T.distance} value={formatDistance(trip.actual_m)} />
            {trip.end_station_name ? <Row label={T.station} value={trip.end_station_name} /> : null}
            <Row
              label={T.rating}
              value={trip.rating ? T.stars(trip.rating) : T.notRated}
              muted={!trip.rating}
            />
          </dl>
          <ComplaintBlock tripId={trip.id} />
        </div>
        <DrivingScore tripId={trip.id} className="xl:col-start-1 xl:row-start-2" />
      </div>
    </AppPage>
  );
}

function Track({ trip }: { trip: TripOut }) {
  const track = useTripTrack(trip.id);
  const driving = useTripDriving(trip.id);
  const [map, setMap] = useState<MapLibre | null>(null);
  useDrivingMarkers(map, driving.data?.events);
  const publicMap = usePublicMap({ refetchMs: 60_000 });
  const stations = useMemo(
    () => (publicMap.data ? toMapStations(publicMap.data) : []),
    [publicMap.data],
  );
  const line = (track.data?.line ?? []) as LngLat[];
  const bounds = useMemo(() => trackBounds(line), [line]);
  const last = line.at(-1);
  const vehicles: MapVehicle[] = last
    ? [
        {
          id: trip.id,
          code: trip.vehicle_code,
          vehicleType: trip.vehicle_type,
          status: "available",
          position: last,
        },
      ]
    : [];
  const note = track.isPending
    ? T.trackLoading
    : track.isError
      ? T.trackError
      : bounds
        ? null
        : T.noTrack;

  // Không có vết (hay không tải được): một dòng chữ thay cho khung bản đồ trống, phần cước lên trên.
  if (!track.isPending && !bounds) {
    return (
      <p
        role={track.isError ? "alert" : "status"}
        className="m-0 text-pretty text-body-lg text-ink-secondary xl:col-start-1 xl:row-start-1"
      >
        {note}
      </p>
    );
  }

  return (
    <section
      aria-label={T.map}
      className="relative h-[300px] overflow-hidden rounded-2xl bg-mist xl:col-start-1 xl:row-start-1 lg:h-[520px]"
    >
      {bounds ? (
        <MapView
          className="absolute inset-0 h-full w-full rounded-none"
          label={T.map}
          zoomInLabel={T.zoomIn}
          zoomOutLabel={T.zoomOut}
          mode="renter"
          vehicles={vehicles}
          stations={stations}
          routes={line.length > 1 ? [line] : undefined}
          initialBounds={bounds}
          onReady={setMap}
        />
      ) : null}
      {note ? (
        <p
          role={track.isError ? "alert" : "status"}
          className="absolute inset-0 m-0 flex items-center justify-center p-6 text-center text-pretty text-body-md text-ink-secondary"
        >
          {note}
        </p>
      ) : null}
    </section>
  );
}

/** "Cước có gì sai?": lối gửi khiếu nại; Chuyến đã có khiếu nại chờ xử lý thì lối xem khiếu nại đó. */
function ComplaintBlock({ tripId }: { tripId: string }) {
  const cases = useCases();
  const pending = cases.data?.find(
    (c) => c.kind === "complaint" && c.trip_id === tripId && c.status === "pending",
  );
  const C = TRIP_COMPLAINT_TEXT;
  return (
    <section className="flex flex-col gap-3 border-line border-t pt-5">
      <h2 className="m-0 text-body-md font-semibold text-ink">{C.title}</h2>
      {pending ? (
        <>
          <p className="m-0 text-pretty text-body-sm text-ink-secondary">{C.pending}</p>
          <Button asChild variant="ghost" className="self-start">
            <Link to={casePath(caseSlug("complaint"), pending.id)}>{C.view}</Link>
          </Button>
        </>
      ) : (
        <>
          <p className="m-0 text-pretty text-body-sm text-ink-secondary">{C.body}</p>
          <Button asChild variant="ghost" className="self-start">
            <Link to={complaintPath(tripId)}>{C.button}</Link>
          </Button>
        </>
      )}
    </section>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-line border-t py-3">
      <dt className="text-body-md text-ink-secondary">{label}</dt>
      <dd className={`m-0 text-right text-body-md num ${muted ? "text-ink-tertiary" : "text-ink"}`}>
        {value}
      </dd>
    </div>
  );
}
