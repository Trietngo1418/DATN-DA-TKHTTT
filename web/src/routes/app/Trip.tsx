// Bước 4 của luồng thuê xe: đang đi (NT-10, làm lại 23/12 theo bản thử user duyệt). Cùng khung với hai
// bước trước: bản đồ ở trên, thẻ ở dưới với nơi đến, cước tạm tính là số to nhất, thời gian và quãng
// đường còn lại, ba dòng số (giá báo trước, ví, pin) và một nút chính. Nút đổi theo chỗ xe đang đứng:
// "Lái xe" với scooter giả lập ở Cơ sở N, mờ khi chưa vào bãi, "Trả xe" khi đã tới nơi. Chỉ tới đúng
// nơi đến mới ghi "Đã tới"; đi ngang bãi khác thì không báo, muốn trả ở đó thì "Kết thúc chuyến".
// Mọi con số là số server gửi (`GET /me/trips/current`): SSE `trips.trip_updated` tới thì hỏi lại,
// mất SSE thì hỏi theo nhịp bản tin 10 giây; app không tự đếm giờ hay cộng km. Số cước không đặt
// trong vùng aria-live để trình đọc màn hình không đọc lại mỗi 10 giây.
// Laptop: kết thúc chuyến cần chụp ảnh xe trong bãi nên chỉ chỉ đường sang điện thoại (story 4.18),
// trừ scooter lái được trong cảnh 3D.
// Bấm kết thúc: Xe chưa trong bãi (số server) thì hộp thoại NT-11, trong bãi thì sang màn chụp Ảnh trả
// xe (story 9.5), màn đó gửi lệnh khóa. "Đổi" mở danh sách nơi đến (`PUT /me/trips/current/destination`).
// "Chỉ đường tới <bãi>" (hộp chưa trả xe, yêu cầu trả xe) chỉ vẽ thêm đường nét đứt tới bãi đó
// (`POST /me/trips/current/guide`), không đổi nơi đến nên km vẫn tính như cũ.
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
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { MoneyFigure } from "@/components/MoneyFigure";
import { DRIVE_TEXT } from "@/copy/drive";
import { errorText } from "@/copy/errors";
import { TRIP_TEXT as T } from "@/copy/trip";
import { formatDistance, formatMoney, formatWalkDistance } from "@/lib/format";
import { useOnline } from "@/lib/online";
import { capFirst, lotName, shortLot } from "@/lib/ride";
import {
  type CurrentTrip,
  destinationOptions,
  distanceBasis,
  formatTripDuration,
  notHereBefore,
  rangeShort,
  remainingAlong,
  tripPollMs,
} from "@/lib/trip";
import { cn } from "@/lib/utils";
import { hasWebGL } from "@/lib/webgl";
import type { LngLat } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { cssTokenColor } from "@/map/style";
import type { MapStation, MapVehicle } from "@/map/types";
import { OfflineBanner } from "./AccountBar";
import { RODE_M } from "./drive/target";
import { RENTER_PATHS } from "./menu";
import { NotHereDialog, type Stop } from "./NotHereDialog";
import { APP_PATHS, damagePath, lockingPath, tripDonePath } from "./paths";
import { PlaceRow, RideShell } from "./RideShell";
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
  const lots = publicMap.data?.stations;
  const target = guideTo?.id ?? trip.destination_station_id;
  const stations = useMemo<MapStation[]>(
    () =>
      (lots ?? []).map((l) => ({
        id: l.id,
        name: l.name,
        position: [l.lon, l.lat],
        available: l.available,
        parked: l.available,
        capacity: l.capacity,
        radiusM: l.radius_m,
        label: { text: capFirst(lotName(l, lots ?? [])), tone: l.id === target ? "to" : "plain" },
      })),
    [lots, target],
  );
  const [choosing, setChoosing] = useState(false);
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
    setChoosing(true);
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
  // Story 11.3: còn đường tới điểm đến mà pin (theo mô hình) không đủ thì nhắc trả ở bãi gần hơn.
  const left = trip.destination_name ? remainingAlong(route, position) : null;
  const short = rangeShort(trip.range_m, left);
  const over = trip.fare.total - trip.balance;
  const basis = distanceBasis(trip);
  // Nơi đến: bãi đang chỉ đường, rồi bãi đã chọn. Chuyến cũ chưa có nơi đến thì tính theo bãi gần nhất.
  const nameOf = (id: string | null | undefined, name: string | null | undefined) => {
    const lot = lots?.find((l) => l.id === id);
    return lot ? lotName(lot, lots ?? []) : name ? shortLot(name) : null;
  };
  const place = guideTo
    ? nameOf(guideTo.id, guideTo.name)
    : nameOf(trip.destination_station_id, trip.destination_name);
  const inside = !!trip.station?.inside;
  const rode = trip.actual_m > RODE_M;
  const arrivedAt =
    inside && rode && (!target || trip.station?.station_id === target)
      ? nameOf(trip.station?.station_id, trip.station?.station_name)
      : null;
  const leftM = guideTo
    ? (remainingAlong(guideLine, position) ??
      (trip.station?.station_id === guideTo.id ? trip.station.distance_m : null))
    : left;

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

  const primary = arrivedAt ? (
    <Button size="lg" className={cn("w-full", !drivable && "lg:hidden")} onClick={startEnd}>
      {T.returnVehicle}
    </Button>
  ) : drivable ? (
    // Scooter giả lập ở Cơ sở N: lái, đỗ và chụp ảnh trả xe ngay trong cảnh 3D (22/12).
    <Button asChild size="lg" className="w-full">
      <Link to={APP_PATHS.tripDrive}>{DRIVE_TEXT.open}</Link>
    </Button>
  ) : inside || !trip.station ? (
    <Button variant="ghost" size="lg" className="w-full lg:hidden" onClick={startEnd}>
      {T.end}
    </Button>
  ) : (
    <Button size="lg" className="w-full lg:hidden" disabled>
      {T.notYet}
    </Button>
  );

  return (
    <RideShell
      title={T.documentTitle}
      tabs
      map={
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
          controlsClassName="hidden lg:flex lg:right-4 lg:bottom-10"
        />
      }
      footer={
        <div className={cn("flex flex-col gap-3", !actionError && !drivable && "lg:hidden")}>
          {actionError ? (
            <p role="alert" className="m-0 text-pretty text-body-md text-danger-strong">
              {actionError}
            </p>
          ) : null}
          {primary}
        </div>
      }
      overlays={
        <>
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
            open={choosing && !stop}
            onOpenChange={setChoosing}
            title={T.choose}
            description={T.chooseNote}
          >
            <ul className="m-0 p-0">
              {options.map((o) => (
                <PlaceRow
                  key={o.id}
                  name={capFirst(nameOf(o.id, o.name) ?? o.name)}
                  current={o.id === trip.destination_station_id}
                  onClick={() => {
                    goTo(o.id);
                    setChoosing(false);
                  }}
                />
              ))}
            </ul>
          </Dialog>
          <OfflineBanner text={T.offline} />
        </>
      }
    >
      <header className="flex items-center gap-1">
        <h1 className="m-0 min-w-0 flex-1 text-pretty font-semibold text-ink text-title-dialog">
          {arrivedAt
            ? T.arrived(arrivedAt)
            : place
              ? T.to(place)
              : withCode(T.riding(trip.vehicle_code), trip.vehicle_code)}
        </h1>
        {arrivedAt ? null : (
          <button
            type="button"
            aria-label={T.choose}
            onClick={openChooser}
            className="min-h-touch shrink-0 cursor-pointer rounded-md px-2 font-semibold text-body-lg text-ink hover:bg-mist"
          >
            {T.change}
          </button>
        )}
        {/* Lối phụ trong menu ba chấm (luật link 21/12): thẻ chỉ còn một nút. */}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            aria-label={`${T.end}, ${T.report}, ${T.help}`}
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
              <DropdownMenu.Item
                className={cn(MENU_ITEM, !drivable && "lg:hidden")}
                onSelect={startEnd}
              >
                {T.end}
              </DropdownMenu.Item>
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
        <p className="m-0 mt-2 rounded-xl bg-danger-surface px-4 py-3 text-body-md font-semibold text-danger-strong">
          {T.returnTitle(trip.vehicle_code)}
        </p>
      ) : null}
      <MoneyFigure
        amount={trip.fare.total}
        srLabel={T.fare}
        size="lg"
        className={cn("mt-3", stale && "opacity-60")}
      />
      <p className={cn("num m-0 mt-2 text-body-lg text-ink-secondary", stale && "opacity-60")}>
        {[
          // Cước tính tròn lên phút nên phút đầu ghi "1 phút", không ghi "0 phút".
          formatTripDuration(Math.max(60, trip.seconds)),
          arrivedAt || leftM === null
            ? T.ridden(formatDistance(trip.actual_m))
            : T.left(walk(leftM)),
        ].join(" · ")}
      </p>
      {trip.out_of_zone ? (
        <div role="alert" className="mt-4 rounded-xl bg-yellow px-4 py-3 text-ink">
          <p className="m-0 font-semibold text-body-lg">{DRIVE_TEXT.outZone}</p>
          <p className="m-0 text-body-md">{DRIVE_TEXT.outZoneDo}</p>
        </div>
      ) : null}
      {basis ? (
        <p className="m-0 mt-2 text-pretty text-body-md text-ink-secondary">
          {basis === "off_route" ? T.offRouteNote : T.changedNote}
        </p>
      ) : null}
      {short && trip.range_m != null && left != null && place ? (
        <div
          role="status"
          className="mt-4 flex flex-col gap-1 rounded-xl bg-yellow px-4 py-3 text-ink"
        >
          <p className="m-0 font-semibold text-body-md">{T.shortTitle(place)}</p>
          <p className="m-0 text-pretty text-body-md">
            {T.shortBody(formatWalkDistance(trip.range_m), formatDistance(left))}
          </p>
        </div>
      ) : null}
      {trip.fare_warned ? (
        <div className="mt-4 flex flex-col gap-2 rounded-xl bg-yellow px-4 py-3 text-ink">
          {/* Cước đã quá số dư thì nói số đang thiếu, không nhắc "tới 80%" nữa (audit 23/12). */}
          <p className="m-0 font-semibold text-body-md">
            {over > 0 ? T.overTitle(formatMoney(over)) : T.warnTitle}
          </p>
          <p className="m-0 text-pretty text-body-md">{over > 0 ? T.overBody : T.warnBody}</p>
          <Button asChild variant="ghost" size="md" className="self-start">
            <Link to={APP_PATHS.topup}>{T.topup}</Link>
          </Button>
        </div>
      ) : null}
      <dl className="num m-0 mt-4 flex flex-col text-body-lg">
        {trip.estimated_fare != null ? (
          <Row label={T.quoted} value={formatMoney(trip.estimated_fare)} />
        ) : null}
        <Row label={T.wallet} value={formatMoney(trip.balance)} />
        {trip.battery_pct != null && trip.vehicle_type !== "bike" ? (
          <Row label={trip.vehicle_code} value={T.battery(trip.battery_pct)} />
        ) : null}
      </dl>
      {drivable ? null : (
        <div className="mt-4 hidden flex-col gap-1 border-line border-t pt-4 lg:flex">
          <p className="m-0 font-semibold text-body-lg text-ink">{T.endOnPhone}</p>
          <p className="m-0 text-pretty text-body-md text-ink-secondary">
            {T.endOnPhoneNote(email)}
          </p>
        </div>
      )}
    </RideShell>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-line border-t py-2.5">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className="m-0 font-semibold text-ink">{value}</dd>
    </div>
  );
}
