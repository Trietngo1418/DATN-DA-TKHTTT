// Chọn điểm đến (NT-05, story 10.1 phần 10.2): bước tùy chọn mở từ thẻ xe. Chọn một Bãi thì app
// hỏi `POST /me/route-estimates`, vẽ đường app vẽ trên bản đồ và hiện Cước ước tính cỡ lớn kèm
// "0,5 km · khoảng 2 phút". Dịch vụ tìm đường lỗi thì nói chưa vẽ được, vẫn cho mở khóa. "Mở khóa"
// gửi lệnh kèm Bãi điểm đến; "Bỏ qua, chọn sau" mở khóa không kèm (chọn lúc đang đi cũng được).
// Điện thoại: bản đồ trên, thẻ dưới; laptop: bản đồ phủ màn, thẻ nổi bên trái như màn Chuyến.
import { useEffect, useMemo } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { usePublicMap } from "@/api/queries";
import { usePublicVehicle } from "@/api/renter";
import { useRouteEstimate } from "@/api/trips";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { MoneyFigure } from "@/components/MoneyFigure";
import { errorText } from "@/copy/errors";
import { UNLOCK_TEXT } from "@/copy/renter";
import { DESTINATION_TEXT as T } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDistance, formatDuration, formatWalkDistance } from "@/lib/format";
import {
  destinationOptions,
  fareBreakdown,
  rangeShort,
  routeMinutes,
  trackBounds,
} from "@/lib/trip";
import { normalizeVehicleCode } from "@/lib/unlock";
import type { LngLat } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { toMapStations } from "@/map/publicData";
import type { MapVehicle } from "@/map/types";
import { OfflineBanner } from "./AccountBar";
import { APP_PATHS } from "./paths";
import { StationChips } from "./StationChips";
import { StatusScreen } from "./StatusScreen";
import { useUnlockFlow, withCode } from "./UnlockDialogs";

export default function Destination() {
  const code = normalizeVehicleCode(useParams().code ?? "") ?? "";
  const vehicle = usePublicVehicle(code);

  if (!code || (vehicle.error instanceof ApiError && vehicle.error.status === 404)) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="failed"
        title={T.missing}
        actions={
          <Button asChild className="w-full">
            <Link to={APP_PATHS.map}>{T.back}</Link>
          </Button>
        }
      />
    );
  }
  const v = vehicle.data;
  if (!v) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone={vehicle.isError ? "failed" : "waiting"}
        title={vehicle.isError ? T.error : T.loading}
        actions={
          vehicle.isError ? (
            <Button className="w-full" onClick={() => vehicle.refetch()}>
              {T.retry}
            </Button>
          ) : null
        }
      />
    );
  }
  return <Chooser vehicle={v} />;
}

type PublicVehicle = NonNullable<ReturnType<typeof usePublicVehicle>["data"]>;

function Chooser({ vehicle }: { vehicle: PublicVehicle }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const stationId = params.get("bai");
  const publicMap = usePublicMap({ refetchMs: 60_000 });
  const unlock = useUnlockFlow({ enabled: true, onPickOther: () => navigate(APP_PATHS.map) });

  const stations = useMemo(
    () => (publicMap.data ? toMapStations(publicMap.data) : []),
    [publicMap.data],
  );
  const here: LngLat | null =
    vehicle.lon !== null && vehicle.lat !== null ? [vehicle.lon, vehicle.lat] : null;
  const options = useMemo(
    () =>
      destinationOptions(publicMap.data?.stations ?? [], vehicle.station_id, {
        vehicleType: vehicle.vehicle_type,
        at: vehicle.lon !== null && vehicle.lat !== null ? [vehicle.lon, vehicle.lat] : null,
      }),
    [publicMap.data, vehicle.station_id, vehicle.vehicle_type, vehicle.lon, vehicle.lat],
  );
  // Chỉ nhận Bãi có trong danh sách: link ?bai= cũ trỏ tới Bãi ngoài luật thì bỏ.
  const allowed = stationId !== null && options.some((o) => o.id === stationId);
  const estimate = useRouteEstimate(vehicle.code, allowed ? stationId : null);
  const chosen = allowed ? (stations.find((s) => s.id === stationId) ?? null) : null;
  useEffect(() => {
    if (publicMap.data && stationId !== null && !allowed) setParams({}, { replace: true });
  }, [publicMap.data, stationId, allowed, setParams]);
  const e = estimate.data && estimate.data.station_id === stationId ? estimate.data : null;
  const line = (e?.route?.line ?? null) as LngLat[] | null;

  // Khung đầu: cả đường app vẽ, hoặc xe và các Bãi cùng Cơ sở khi chưa chọn. Đổi đường thì dựng lại
  // bản đồ.
  const home = publicMap.data?.stations.find((s) => s.id === vehicle.station_id)?.campus;
  const bounds = useMemo(() => {
    const nearby = line
      ? []
      : options
          .filter((o) => o.campus === home)
          .map((o) => stations.find((s) => s.id === o.id)?.position)
          .filter((p): p is LngLat => !!p);
    return trackBounds([...(line ?? []), ...(here ? [here] : []), ...nearby]);
  }, [line, here, options, stations, home]);
  const vehicles: MapVehicle[] = here
    ? [
        {
          id: vehicle.code,
          code: vehicle.code,
          vehicleType: vehicle.vehicle_type,
          status: "available",
          position: here,
        },
      ]
    : [];

  const pick = (id: string) => setParams({ bai: id }, { replace: true });
  const estimateError =
    estimate.error instanceof ApiError
      ? errorText(estimate.error.code)
      : estimate.error
        ? errorText(null)
        : null;

  return (
    <main className="flex min-h-dvh flex-col bg-card lg:relative lg:block lg:h-dvh lg:min-h-0 lg:overflow-hidden">
      <title>{T.documentTitle}</title>
      <section
        aria-label={T.map}
        className="relative h-[40dvh] min-h-[240px] shrink-0 bg-mist lg:absolute lg:inset-0 lg:h-auto"
      >
        {bounds && stations.length > 0 ? (
          <MapView
            key={`${stationId ?? "-"}:${line?.length ?? 0}`}
            className="absolute inset-0 h-full w-full rounded-none"
            label={T.map}
            zoomInLabel={T.zoomIn}
            zoomOutLabel={T.zoomOut}
            mode="renter"
            vehicles={vehicles}
            stations={stations}
            routes={line && line.length > 1 ? [line] : undefined}
            initialBounds={bounds}
            controlsClassName="top-3 right-3 lg:top-6 lg:right-6"
          />
        ) : null}
        <Link
          to={APP_PATHS.map}
          aria-label={T.back}
          className="absolute top-[calc(0.75rem+var(--offline-gap,0px))] left-3 inline-flex size-touch items-center justify-center rounded-full bg-card text-ink lg:hidden"
        >
          <Icon name="back" size={18} />
        </Link>
      </section>

      <div className="relative z-10 -mt-6 flex flex-1 flex-col gap-6 rounded-t-3xl bg-card px-gutter-mobile pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:absolute lg:top-4 lg:bottom-4 lg:left-4 lg:mt-0 lg:w-[440px] lg:overflow-y-auto lg:rounded-3xl lg:p-card">
        <header className="flex flex-col gap-2">
          <Link
            to={APP_PATHS.map}
            className="hidden min-h-touch items-center gap-2 self-start text-button-md text-ink no-underline lg:inline-flex"
          >
            <Icon name="back" size={18} />
            {T.back}
          </Link>
          <p className="m-0 text-body-md text-ink-secondary">
            {withCode(T.forCode(vehicle.code), vehicle.code)} ·{" "}
            {VEHICLE_TYPE_TEXT[vehicle.vehicle_type]}
          </p>
          <h1 className="m-0 font-semibold text-ink text-title-page">{T.title}</h1>
        </header>

        <StationChips legend={T.ask} options={options} value={stationId} onChange={pick} />

        {chosen ? (
          <div aria-live="polite" className="flex flex-col gap-3">
            {estimate.isPending ? (
              <p role="status" className="m-0 text-body-md text-ink-secondary">
                {T.estimating}
              </p>
            ) : estimateError ? (
              <p role="alert" className="m-0 text-pretty text-body-md text-danger-strong">
                {estimateError}
              </p>
            ) : e?.route && e.fare ? (
              <>
                {/* Nhắc pin lên đầu: đây là điều cần biết trước khi nhìn cước. */}
                {rangeShort(vehicle.range_m, e.route.length_m) && vehicle.range_m != null ? (
                  <div role="status" className="flex flex-col gap-1 rounded-xl bg-yellow px-4 py-3">
                    <p className="m-0 text-body-md font-semibold text-ink">
                      {T.short(e.station_name)}
                    </p>
                    <p className="m-0 text-pretty text-body-md text-ink">
                      {withCode(
                        T.shortNote(
                          vehicle.code,
                          formatWalkDistance(vehicle.range_m),
                          formatDistance(e.route.length_m),
                        ),
                        vehicle.code,
                      )}
                    </p>
                  </div>
                ) : null}
                <MoneyFigure
                  label={T.estimateTo(e.station_name)}
                  amount={e.fare.total}
                  breakdown={fareBreakdown(e.fare)}
                />
                <p className="m-0 text-body-lg font-semibold text-ink num">
                  {T.summary(
                    formatDistance(e.route.length_m),
                    formatDuration(routeMinutes(e.route.duration_s)),
                  )}
                </p>
                <p className="m-0 text-pretty text-body-sm text-ink-secondary">
                  {T.byRoute(e.station_name)}
                </p>
              </>
            ) : e ? (
              <p className="m-0 rounded-xl bg-mist px-4 py-3 text-pretty text-body-md text-ink">
                {T.noRoute(e.station_name)}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-auto flex flex-col gap-2">
          {chosen && !estimate.isPending && !estimateError ? (
            <Button
              size="lg"
              className="w-full"
              disabled={unlock.pending}
              onClick={() => unlock.check(vehicle.code, vehicle.battery_pct, chosen.id)}
            >
              {unlock.pending ? UNLOCK_TEXT.checking : UNLOCK_TEXT.unlock(vehicle.code)}
            </Button>
          ) : null}
          <Button
            variant={chosen ? "text" : "ghost"}
            className="w-full"
            disabled={unlock.pending}
            onClick={() => unlock.check(vehicle.code, vehicle.battery_pct, null)}
          >
            {T.skip}
          </Button>
        </div>
      </div>
      {unlock.dialogs}
      <OfflineBanner />
    </main>
  );
}
