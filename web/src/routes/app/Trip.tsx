// Màn Chuyến đang chạy (NT-10, story 4.10 phần 4.11): thiết kế để liếc khi đang lái. Điện thoại:
// bản đồ bám theo Xe ở trên (tối đa 56% màn, co lại tới 200px khi thẻ đáy nhiều dòng), thẻ đáy có
// Cước tạm tính là số to nhất, dòng "0:20 · 0,8 km", dòng trạng thái bãi đổi theo vị trí (đã vào
// bãi nào, còn bao xa) và một nút tô đầy "Kết thúc chuyến" dính đáy (audit 21/12). Báo hỏng, Trợ
// giúp nằm trong menu ba chấm ở đầu thẻ để thẻ vừa khung đầu ở khổ 360x740.
// Mọi con số là số server gửi (`GET /me/trips/current`): SSE `trips.trip_updated` tới thì hỏi lại,
// mất SSE thì hỏi theo nhịp bản tin 10 giây; app không tự đếm giờ hay cộng km. Số cước không đặt
// trong vùng aria-live để trình đọc màn hình không đọc lại mỗi 10 giây.
// Laptop: thanh bên trái, bản đồ trong khung bo lớn, các khối chữ trong thẻ trắng nổi bên trái
// (mockup app-desktop B). Kết thúc chuyến cần chụp ảnh xe trong bãi nên laptop chỉ chỉ đường sang
// điện thoại (story 4.18), nút kết thúc chỉ có dưới 1024px.
// Bấm kết thúc: Xe chưa trong bãi (số server) thì hộp thoại NT-11, trong bãi thì sang màn chụp
// Ảnh trả xe (story 9.5), màn đó gửi lệnh khóa. Nhãn điểm đến trên bản đồ là nút mở hộp chọn hoặc
// đổi Bãi điểm đến (`PUT /me/trips/current/destination`, story 10.1 phần 10.2). "Chỉ đường tới
// <bãi>" (hộp chưa trả xe, yêu cầu trả xe) chỉ vẽ thêm đường tới bãi đó (`POST /me/trips/current/guide`), không
// đổi điểm đến nên km vẫn tính như cũ. Đường chỉ dẫn là nét đứt màu mực, tuyến tới điểm đến mờ đi;
// nhãn trên bản đồ ghi bãi đang chỉ đường. Bỏ chỉ đường: mở "Đổi", giữ bãi điểm đến, bấm đi.
import { useQueryClient } from "@tanstack/react-query";
import type { GeoJSONSource, Map as MapLibre } from "maplibre-gl";
import { DropdownMenu } from "radix-ui";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useSession } from "@/api/account";
import { ApiError } from "@/api/client";
import { usePublicMap } from "@/api/queries";
import { useStreamEvents, useStreamStatus } from "@/api/stream";
import {
  tripKeys,
  useChangeDestination,
  useCurrentTrip,
  useDriveInfo,
  useGuideRoute,
} from "@/api/trips";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { MoneyFigure } from "@/components/MoneyFigure";
import { DRIVE_TEXT } from "@/copy/drive";
import { errorText } from "@/copy/errors";
import { CARD_TEXT } from "@/copy/map";
import { TRIP_TEXT as T } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDistance, formatMoney, formatWalkDistance } from "@/lib/format";
import { useOnline } from "@/lib/online";
import {
  type CurrentTrip,
  destinationOptions,
  distanceBasis,
  fareBreakdown,
  formatTripDuration,
  notHereBefore,
  rangeShort,
  remainingAlong,
  routeTag,
  stationStatus,
  tripPollMs,
} from "@/lib/trip";
import { cn } from "@/lib/utils";
import { hasWebGL } from "@/lib/webgl";
import type { LngLat } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { toMapStations } from "@/map/publicData";
import { cssTokenColor } from "@/map/style";
import type { MapVehicle } from "@/map/types";
import { OfflineBanner } from "./AccountBar";
import { RODE_M } from "./drive/target";
import { RENTER_PATHS } from "./menu";
import { NotHereDialog, type Stop } from "./NotHereDialog";
import { APP_PATHS, damagePath, lockingPath, tripDonePath } from "./paths";
import { RenterRail } from "./RenterRail";
import { StationChips } from "./StationChips";
import { StatusScreen } from "./StatusScreen";
import { withCode } from "./UnlockDialogs";

const DISMISSED_KEY = (tripId: string) => `ueh:yeu-cau-tra-xe:${tripId}`;

/** Bãi đang được chỉ đường (không phải điểm đến). Màn Ảnh trả xe gửi sang qua `location.state`. */
export type GuideTo = { id: string; name: string };

/** Khoảng cách không ngắt dòng giữa số và "m" ("120 m" không gãy thành "120 / m"). */
const walk = (m: number) => formatWalkDistance(m).replace(" ", "\u00a0");

const GUIDE_SRC = "guide";

/** Vẽ đường chỉ dẫn khác kiểu tuyến điểm đến: nét đứt màu mực trên viền trắng, nằm dưới chấm xe;
 *  đang chỉ đường thì tuyến tới điểm đến mờ đi để người lái biết đi theo đường nào. */
function drawGuide(map: MapLibre, line: LngLat[] | null) {
  const data = {
    type: "FeatureCollection" as const,
    features: line
      ? [
          {
            type: "Feature" as const,
            properties: {},
            geometry: { type: "LineString" as const, coordinates: line.map((p) => [p[0], p[1]]) },
          },
        ]
      : [],
  };
  const src = map.getSource(GUIDE_SRC) as GeoJSONSource | undefined;
  if (src) src.setData(data);
  else {
    map.addSource(GUIDE_SRC, { type: "geojson", data });
    const before = map.getLayer("vehicle-hit") ? "vehicle-hit" : undefined;
    map.addLayer(
      {
        id: "guide-casing",
        type: "line",
        source: GUIDE_SRC,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": cssTokenColor("card"), "line-width": 8 },
      },
      before,
    );
    map.addLayer(
      {
        id: "guide-line",
        type: "line",
        source: GUIDE_SRC,
        layout: { "line-cap": "butt", "line-join": "round" },
        paint: { "line-color": cssTokenColor("ink"), "line-width": 4, "line-dasharray": [1.4, 1] },
      },
      before,
    );
  }
  for (const id of ["route-casing", "route-line"]) {
    if (map.getLayer(id)) map.setPaintProperty(id, "line-opacity", line ? 0.35 : 1);
  }
}

const MENU_ITEM =
  "flex min-h-touch cursor-pointer select-none items-center rounded-md px-3 text-body-md font-medium text-ink no-underline outline-none data-[highlighted]:bg-mist";

export default function Trip() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const streamOpen = useStreamStatus() === "open";
  const current = useCurrentTrip(true, tripPollMs(streamOpen));
  const trip = current.data;
  // Mất mạng thì truy vấn chỉ tạm dừng (không báo lỗi) nên phải tự coi số đang hiện là số cũ.
  const online = useOnline();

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
  return <Riding trip={trip} stale={current.isError || !online} />;
}

function Riding({ trip, stale }: { trip: CurrentTrip; stale: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const change = useChangeDestination(qc);
  const drive = useDriveInfo(trip.vehicle_type === "e_scooter").data;
  const drivable = !!drive?.in_area && !drive.blocked && hasWebGL();
  /** Đã chạy và đang đứng trong bãi: việc kế tiếp là đỗ xe, chụp ảnh. */
  const toPark = !!trip.station?.inside && trip.actual_m > RODE_M;
  const [stop, setStop] = useState<Stop | null>(null);
  const [guideTo, setGuideTo] = useState<GuideTo | null>(
    () => (location.state as { guide?: GuideTo } | null)?.guide ?? null,
  );
  // Đọc xong bãi chỉ đường do màn Ảnh trả xe gửi thì xóa khỏi lịch sử: Back hay tải lại không vẽ
  // lại đường cũ.
  const handedGuide = (location.state as { guide?: GuideTo } | null)?.guide;
  useEffect(() => {
    if (handedGuide) navigate(location.pathname, { replace: true, state: null });
  }, [handedGuide, location.pathname, navigate]);
  const guide = useGuideRoute(guideTo?.id ?? null);
  // Chỉ đường lỗi: báo một lần rồi thôi chỉ đường (không để câu lỗi đứng mãi ở đáy thẻ).
  const [guideError, setGuideError] = useState<unknown>(null);
  useEffect(() => {
    if (guide.error) {
      setGuideError(guide.error);
      setGuideTo(null);
    }
  }, [guide.error]);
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
  const route = trip.route && trip.route.length > 1 ? (trip.route as LngLat[]) : null;
  const guideLine =
    guideTo && guide.data?.route && guide.data.route.line.length > 1
      ? (guide.data.route.line as LngLat[])
      : null;
  // Bản đồ dựng lại khi tuyến điểm đến đổi; đường chỉ dẫn vẽ thêm lên bản đồ đang có (onReady).
  const mapKey = `${trip.destination_station_id ?? "-"}:${route?.length ?? 0}`;
  const [ready, setReady] = useState<{ key: string; map: MapLibre } | null>(null);
  const map = ready?.key === mapKey ? ready.map : null;
  useEffect(() => {
    if (map) drawGuide(map, guideLine);
  }, [map, guideLine]);
  const tag = routeTag(trip);
  // Story 11.3: còn đường tới điểm đến mà pin (theo mô hình) không đủ thì nhắc trả ở bãi gần hơn.
  const left = trip.destination_name ? remainingAlong(route, position) : null;
  const short = rangeShort(trip.range_m, left);
  const over = trip.fare.total - trip.balance;
  const basis = distanceBasis(trip);
  const here = stationStatus(
    trip.station,
    guideTo
      ? { id: guideTo.id, name: guideTo.name, leftM: remainingAlong(guideLine, position) }
      : null,
    { name: trip.destination_name, leftM: left },
  );

  // Xe đã vào bãi đang chỉ đường: thôi vẽ đường phụ.
  const arrived = trip.station?.inside ? trip.station.station_id : null;
  useEffect(() => {
    if (arrived && arrived === guideTo?.id) setGuideTo(null);
  }, [arrived, guideTo?.id]);

  // Lái được thì ảnh trả xe chụp trong cảnh 3D, cùng một luồng với lái (22/12).
  const toReturn = () =>
    drivable
      ? navigate(APP_PATHS.tripDrive, { state: { park: true } })
      : navigate(APP_PATHS.tripReturn);
  const startEnd = () => {
    const gate = notHereBefore(trip.station);
    if (gate) {
      setStop({ ...gate, stationId: trip.station?.station_id ?? null });
      return;
    }
    toReturn();
  };

  /** Chỉ đường tới một bãi: không đổi điểm đến (km giữ nguyên), chỉ vẽ thêm đường trên bản đồ. */
  const guideTowards = (stationId: string, name: string | null) => {
    setStop(null);
    setGuideError(null);
    if (stationId === trip.destination_station_id) {
      setGuideTo(null);
      return;
    }
    setGuideTo({ id: stationId, name: name ?? "" });
  };

  /** Đổi điểm đến từ hộp chọn: người thuê tự chọn nên km tính theo thực tế (FR-14). Giữ đúng bãi
   *  điểm đến mà bấm đi thì chỉ bỏ đường chỉ dẫn, điểm đến và km không đổi. */
  const goTo = (stationId: string) => {
    setGuideTo(null);
    setGuideError(null);
    if (stationId === trip.destination_station_id) return;
    change.mutate(stationId);
  };

  const askReturn = trip.return_requested && !dismissed;
  const closeReturn = () => {
    sessionStorage.setItem(DISMISSED_KEY(trip.id), "1");
    setDismissed(true);
  };
  const nearest = trip.station && !trip.station.inside ? trip.station : null;

  const email = useSession().data?.email ?? "";
  const failed = change.error ?? guideError;
  const actionError = failed ? errorText(failed instanceof ApiError ? failed.code : null) : null;

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-card lg:relative lg:block lg:bg-canvas">
      <title>{T.documentTitle}</title>
      <RenterRail />
      {/* Bản đồ: điện thoại lấy phần màn thẻ đáy chừa lại, tối đa 56%, ít nhất 200px; laptop phủ cả màn. */}
      <section
        aria-label={T.map}
        className="relative max-h-[56dvh] min-h-[200px] shrink-0 grow-[1000] basis-0 overflow-hidden lg:absolute lg:top-4 lg:right-4 lg:bottom-4 lg:left-[280px] lg:max-h-none lg:rounded-2xl"
      >
        <MapView
          key={mapKey}
          onReady={(m) => setReady({ key: mapKey, map: m })}
          className="absolute inset-0 h-full w-full rounded-none"
          label={T.map}
          zoomInLabel={T.zoomIn}
          zoomOutLabel={T.zoomOut}
          mode="renter"
          vehicles={vehicles}
          stations={stations}
          routes={route ? [route] : undefined}
          follow={position}
          {...(position ? { initialView: { center: position, zoom: 17 } } : {})}
          controlsClassName="top-[calc(0.75rem+var(--offline-gap,0px))] right-3 lg:top-6 lg:right-6"
        />
        <div className="absolute top-[calc(0.75rem+var(--offline-gap,0px))] left-3 flex max-w-[calc(100%-5rem)] items-center gap-2 lg:top-6 lg:left-[500px]">
          <Link
            to={APP_PATHS.map}
            aria-label={T.toMap}
            className="inline-flex size-touch shrink-0 items-center justify-center rounded-full bg-card text-ink lg:hidden"
          >
            <Icon name="back" size={18} />
          </Link>
          <button
            type="button"
            onClick={openChooser}
            className="group inline-flex min-h-touch min-w-0 cursor-pointer items-center gap-1.5 rounded-pill bg-card px-4 text-body-sm font-semibold text-ink focus-visible:[&>span:last-child]:underline"
          >
            {guideTo || trip.destination_name ? (
              <>
                {/* Đang chỉ đường thì nhãn ghi bãi đang chỉ đường, khớp dòng trạng thái bãi. */}
                <span className="truncate font-medium">
                  {T.to(guideTo?.name || trip.destination_name || "")}
                </span>
                <span className="shrink-0 font-semibold text-ink group-hover:underline">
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
        </div>
      </section>

      {/* Thẻ đáy trên điện thoại (đè mép bản đồ), thẻ trắng nổi bên trái trên laptop. */}
      {/* Thẻ cao theo nội dung; quá cao thì bản đồ co lại, tới 200px thì thẻ tự cuộn (nút vẫn ở đáy). */}
      <div className="relative z-10 -mt-6 flex min-h-0 flex-[1_1_auto] flex-col gap-4 overflow-y-auto rounded-t-3xl bg-card px-gutter-mobile pt-5 lg:absolute lg:top-8 lg:bottom-8 lg:left-[296px] lg:mt-0 lg:w-[460px] lg:flex-none lg:gap-5 lg:rounded-3xl lg:p-card">
        <header className="flex items-center gap-3">
          <p className="m-0 min-w-0 flex-1 truncate text-body-md text-ink-secondary">
            {withCode(T.riding(trip.vehicle_code), trip.vehicle_code)}
            <span className="hidden sm:inline">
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
          {/* Lối phụ trong menu ba chấm (luật link 21/12): thẻ đáy chỉ còn một nút. */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger
              aria-label={`${T.report}, ${T.help}`}
              className="-mr-2 grid size-touch shrink-0 cursor-pointer place-items-center rounded-full text-ink hover:bg-mist focus-visible:bg-mist data-[state=open]:bg-mist"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor">
                <circle cx="5" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="19" cy="12" r="1.8" />
              </svg>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={4}
                className="z-50 min-w-[180px] rounded-lg bg-card p-1 shadow-[0_8px_24px_rgba(13,13,12,0.12)]"
              >
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link to={damagePath(trip.vehicle_code)}>{T.report}</Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link to={RENTER_PATHS.help}>{T.help}</Link>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </header>

        {trip.return_requested ? (
          <p className="m-0 rounded-xl bg-danger-surface px-4 py-3 text-body-md font-semibold text-danger-strong">
            {T.returnTitle(trip.vehicle_code)}
          </p>
        ) : null}
        <MoneyFigure
          amount={trip.fare.total}
          breakdown={fareBreakdown(trip.fare)}
          srLabel={T.fare}
          size="lg"
          className={cn(stale && "opacity-60")}
        />
        {/* Một dòng "20 phút · 120 m": số đã có đơn vị nên nhãn chỉ còn cho trình đọc màn hình. */}
        <dl
          className={cn(
            "m-0 flex items-baseline gap-2 font-semibold text-body-lg text-ink num",
            stale && "opacity-60",
          )}
        >
          <div className="flex">
            <dt className="sr-only">{T.time}</dt>
            <dd className="m-0">{formatTripDuration(trip.seconds)}</dd>
          </div>
          <span aria-hidden className="text-ink-tertiary">
            ·
          </span>
          <div className="flex">
            <dt className="sr-only">{T.distance}</dt>
            <dd className="m-0">{formatDistance(trip.actual_m)}</dd>
          </div>
        </dl>
        {/* Dòng trạng thái bãi: trả lời "đã vào bãi chưa, còn bao xa" mà không cần bấm thử. */}
        {here ? (
          <p
            className={cn(
              "m-0 flex items-center gap-2 text-body-lg",
              here.inside ? "font-semibold text-ink" : "text-ink-secondary",
              stale && "opacity-60",
            )}
          >
            {/* Số liệu cũ (mất mạng) thì không chấm xanh: chưa chắc xe còn trong bãi. */}
            <span
              aria-hidden
              className={cn(
                "size-2.5 shrink-0 rounded-full",
                here.inside && !stale ? "bg-status-available" : "bg-ink-tertiary",
              )}
            />
            <span className="min-w-0 text-pretty">
              {here.inside
                ? T.stationInside(here.name)
                : T.stationLeft(walk(here.distanceM ?? 0), here.name)}
            </span>
          </p>
        ) : null}
        {basis ? (
          <p className="m-0 text-pretty text-body-sm text-ink-secondary">
            {basis === "off_route" ? T.offRouteNote : T.changedNote}
          </p>
        ) : null}
        {short && trip.range_m != null && left != null && trip.destination_name ? (
          <div
            role="status"
            className="flex flex-col gap-1 rounded-xl bg-yellow px-4 py-3 text-ink"
          >
            <p className="m-0 text-body-md font-semibold">{T.shortTitle(trip.destination_name)}</p>
            <p className="m-0 text-pretty text-body-md">
              {T.shortBody(formatWalkDistance(trip.range_m), formatDistance(left))}
            </p>
          </div>
        ) : null}
        {trip.fare_warned ? (
          <div className="flex flex-col gap-2 rounded-xl bg-yellow px-4 py-3 text-ink">
            {/* Cước đã quá số dư thì nói số đang thiếu, không nhắc "tới 80%" nữa (audit 23/12). */}
            <p className="m-0 text-body-md font-semibold">
              {over > 0 ? T.overTitle(formatMoney(over)) : T.warnTitle}
            </p>
            <p className="m-0 text-pretty text-body-sm">
              {over > 0 ? T.overBody : `${T.balance} ${formatMoney(trip.balance)}. ${T.warnBody}`}
            </p>
            <Button asChild variant="ghost" size="md" className="self-start">
              <Link to={APP_PATHS.topup}>{T.topup}</Link>
            </Button>
          </div>
        ) : null}
        <dl className="m-0 flex flex-col border-line border-t text-body-md text-ink-secondary">
          {trip.battery_pct != null ? (
            <div className="flex items-baseline justify-between gap-4 pt-3">
              <dt>{T.batteryLabel}</dt>
              <dd className="m-0 font-semibold text-ink num">
                {CARD_TEXT.batteryValue(
                  trip.battery_pct,
                  trip.range_m == null ? null : formatWalkDistance(trip.range_m),
                )}
              </dd>
            </div>
          ) : null}
          {trip.fare_warned ? null : (
            <div className="flex items-baseline justify-between gap-4 pt-3">
              <dt>{T.balance}</dt>
              <dd className="m-0 font-semibold text-ink num">{formatMoney(trip.balance)}</dd>
            </div>
          )}
        </dl>

        <div
          className={cn("hidden flex-col gap-1 border-line border-t pt-4", !drivable && "lg:flex")}
        >
          <p className="m-0 text-body-lg font-semibold text-ink">{T.endOnPhone}</p>
          <p className="m-0 text-pretty text-body-md text-ink-secondary">
            {T.endOnPhoneNote(email)}
          </p>
        </div>

        {/* Nút tô đầy duy nhất "Kết thúc chuyến" dính đáy (điện thoại). */}
        <div
          className={cn(
            "sticky bottom-0 -mx-gutter-mobile mt-auto flex flex-col gap-3 bg-card px-gutter-mobile pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] lg:static lg:mx-0 lg:p-0",
            !actionError && !drivable && "lg:hidden",
          )}
        >
          {actionError ? (
            <p role="alert" className="m-0 text-pretty text-body-md text-danger-strong">
              {actionError}
            </p>
          ) : null}
          {/* Scooter giả lập ở Cơ sở N: lái, đỗ và chụp ảnh trả xe ngay trong cảnh 3D (22/12). */}
          {drivable ? (
            <Button asChild size="lg" className="w-full">
              <Link to={APP_PATHS.tripDrive}>{toPark ? DRIVE_TEXT.park : DRIVE_TEXT.open}</Link>
            </Button>
          ) : null}
          {drivable && toPark ? null : (
            <Button
              variant={drivable ? "ghost" : undefined}
              size={drivable ? "md" : "lg"}
              className={cn("w-full", !drivable && "lg:hidden")}
              onClick={startEnd}
            >
              {T.end}
            </Button>
          )}
        </div>
      </div>

      <NotHereDialog
        stop={stop}
        onClose={() => setStop(null)}
        onGuide={guideTowards}
        onRetry={() => {
          setStop(null);
          toReturn();
        }}
      />
      <Dialog
        open={askReturn && !stop}
        onOpenChange={(o) => (o ? null : closeReturn())}
        title={T.returnTitle(trip.vehicle_code)}
        actions={
          nearest ? (
            <Button
              className="w-full md:w-auto"
              onClick={() => {
                closeReturn();
                guideTowards(nearest.station_id, nearest.station_name);
              }}
            >
              {T.guide(nearest.station_name)}
            </Button>
          ) : (
            <Button className="w-full md:w-auto" onClick={closeReturn}>
              {T.returnOk}
            </Button>
          )
        }
      >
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
            disabled={!choice || change.isPending}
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
      <OfflineBanner text={T.offline} />
    </main>
  );
}
