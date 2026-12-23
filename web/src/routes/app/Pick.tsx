// Bước 2 của luồng thuê xe (23/12): đã biết đi đâu, giờ chọn xe. Trên là đường tới bãi, dưới là ba loại
// xe kèm hình và cước của đúng chuyến này; app chọn sẵn chiếc pin nhiều nhất. Loại nào hết xe hay không
// đi được tới đó thì mờ và ghi lý do. Ví thiếu thì nút chính thành "Nạp ...đ"; đủ thì "Quét để mở khóa".
// Đã quét xe trước hoặc đang giữ xe thì chỉ còn chiếc đó. Khách xem được giá, nút chính là đăng nhập.
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { useSession } from "@/api/account";
import { ApiError } from "@/api/client";
import { usePublicMap, usePublicTariffs } from "@/api/queries";
import {
  refreshReservation,
  useCancelReservation,
  useCurrentReservation,
  usePublicVehicle,
  useReserve,
  useWallet,
} from "@/api/renter";
import { useCurrentTrip, useRouteEstimate, useStationWays } from "@/api/trips";
import { Button } from "@/components/Button";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { errorText } from "@/copy/errors";
import { CARD_TEXT, GUEST_MAP_TEXT } from "@/copy/map";
import { DAMAGE_CARD_TEXT, QR_UNAVAILABLE_TEXT, RESERVE_TEXT, UNLOCK_TEXT } from "@/copy/renter";
import { PICK_TEXT as T } from "@/copy/ride";
import { DESTINATION_TEXT, MAP_TRIP_TEXT } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { signInPath } from "@/lib/account";
import { damageList } from "@/lib/damage";
import { formatDistance, formatMoney, formatWalkDistance } from "@/lib/format";
import { useOnline } from "@/lib/online";
import { formatCountdown } from "@/lib/reservation";
import {
  bestVehicle,
  capFirst,
  type FreeVehicle,
  guestFare,
  lotName,
  pickOrigin,
  topupForTrip,
  VEHICLE_TYPES,
} from "@/lib/ride";
import { rangeShort, routeMinutes, trackBounds } from "@/lib/trip";
import { normalizeVehicleCode, rememberUnlock } from "@/lib/unlock";
import { cn } from "@/lib/utils";
import type { VehicleType } from "@/lib/vehicleDot";
import { topupToRent } from "@/lib/wallet";
import { hasWebGL } from "@/lib/webgl";
import type { LngLat } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { pricesFor } from "@/map/publicData";
import type { MapStation } from "@/map/types";
import { OFFLINE_ID, OfflineBanner } from "./AccountBar";
import { APP_PATHS, homePath, scanPath } from "./paths";
import { RideShell } from "./RideShell";
import { topupAmountPath, useUnlockFlow, withCode } from "./UnlockDialogs";
import { useArrive } from "./useArrive";
import { useHoldCountdown } from "./useHoldCountdown";
import { VEHICLE_PICTURE } from "./vehicleModel";

const NO_VEHICLES: never[] = [];

/** "22 km" cho pin: quãng còn đi được là ước tính, không cần số lẻ. */
const roughRange = (m: number) => (m < 1000 ? formatWalkDistance(m) : `${Math.round(m / 1000)} km`);

export default function PickRoute() {
  const renter = useSession().data?.role === "renter";
  const trip = useCurrentTrip(renter).data ?? null;
  if (trip) return <Navigate to={APP_PATHS.trip} replace />;
  return <Pick renter={renter} />;
}

function Pick({ renter }: { renter: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const online = useOnline();
  const { stationId = "" } = useParams();
  const [params] = useSearchParams();
  const map = usePublicMap({ refetchMs: 10_000 });
  const lots = map.data?.stations;
  const dest = lots?.find((l) => l.id === stationId) ?? null;

  const held = useCurrentReservation(renter);
  const hold = held.data ?? null;
  const left = useHoldCountdown(hold, held.dataUpdatedAt, () => refreshReservation(qc));
  const reserve = useReserve(qc);
  const cancel = useCancelReservation(qc);
  const scanned = normalizeVehicleCode(params.get("xe") ?? "");
  const only = hold?.vehicle_code ?? scanned;
  const onlyVehicle = usePublicVehicle(only ?? "").data ?? null;
  const heldThis = !!hold;
  // Bấm chọn ở danh sách xe của bãi: chiếc đó thay cho chiếc pin nhiều nhất cùng loại.
  const picked = normalizeVehicleCode(params.get("chon") ?? "");

  const origin = useMemo(
    () =>
      lots
        ? (pickOrigin(lots, {
            // Xe đang giữ thì trang công khai ẩn bãi, chỉ lượt giữ của mình mới có.
            chosen: hold?.station_id ?? onlyVehicle?.station_id ?? params.get("tu"),
            at:
              onlyVehicle?.lon != null && onlyVehicle.lat != null
                ? [onlyVehicle.lon, onlyVehicle.lat]
                : null,
          })?.lot ?? null)
        : null,
    [lots, hold?.station_id, onlyVehicle, params],
  );
  const loop = !!dest && dest.id === origin?.id;
  // Xe ở Cơ sở N: đi tới xe trong cảnh 3D rồi quét, laptop cũng vậy.
  const walk = origin?.campus === "N" && hasWebGL();
  const crossCampus = !!dest && !!origin && dest.campus !== origin.campus;
  const way = useStationWays(origin?.id ?? null).data?.get(stationId) ?? null;

  const cars = useMemo(() => {
    const free = map.data?.vehicles ?? [];
    return Object.fromEntries(
      VEHICLE_TYPES.map((t) => [
        t,
        only
          ? onlyVehicle?.vehicle_type === t
            ? onlyVehicle
            : null
          : origin
            ? (free.find(
                (v) => v.code === picked && v.vehicle_type === t && v.station_id === origin.id,
              ) ?? bestVehicle(free, origin.id, t))
            : null,
      ]),
    ) as Record<VehicleType, FreeVehicle | null>;
  }, [map.data, only, onlyVehicle, origin, picked]);
  const shown = only ? VEHICLE_TYPES.filter((t) => cars[t]) : VEHICLE_TYPES;
  const blocked = (t: VehicleType): string | null => {
    const v = cars[t];
    if (!v) return T.none;
    if (t === "e_scooter" && crossCampus && origin) return T.campusOnly(origin.campus);
    if (only && !heldThis && v.status !== "available")
      return v.damage_major ? DAMAGE_CARD_TEXT.major : QR_UNAVAILABLE_TEXT[v.status];
    return null;
  };
  const [wanted, setWanted] = useState<VehicleType | null>(null);
  const first = wanted ?? shown.find((t) => picked && cars[t]?.code === picked) ?? null;
  const type = first && !blocked(first) ? first : (shown.find((t) => !blocked(t)) ?? null);
  const car = type ? cars[type] : null;

  // Cước: Người thuê lấy số server tính cho từng xe; Khách tính từ Bảng giá sinh viên.
  const codeFor = (t: VehicleType) => (renter && !blocked(t) ? (cars[t]?.code ?? "") : "");
  const estimates = {
    e_scooter: useRouteEstimate(codeFor("e_scooter"), dest?.id ?? null),
    e_bike: useRouteEstimate(codeFor("e_bike"), dest?.id ?? null),
    bike: useRouteEstimate(codeFor("bike"), dest?.id ?? null),
  };
  const kind = useSession().data?.renter_kind ?? "student";
  const tariffs = usePublicTariffs().data;
  const prices = useMemo(() => pricesFor(tariffs?.items ?? [], kind), [tariffs, kind]);
  const fareOf = (t: VehicleType): number | null => {
    if (renter) return estimates[t].data?.fare?.total ?? null;
    const p = prices[t];
    return p && way && !loop ? guestFare(p, way) : null;
  };
  const waiting = (t: VehicleType) => renter && codeFor(t) !== "" && estimates[t].isPending;
  const fare = type ? fareOf(type) : null;

  const route = (type ? estimates[type].data?.route : null) ?? way;
  const line = (way?.line ?? null) as LngLat[] | null;
  const bounds = useMemo(
    () =>
      origin && dest
        ? trackBounds([...(line ?? []), [origin.lon, origin.lat], [dest.lon, dest.lat]])
        : null,
    [line, origin, dest],
  );
  const stations = useMemo<MapStation[]>(
    () =>
      origin && dest && lots
        ? (loop ? [dest] : [origin, dest]).map((l) => ({
            id: l.id,
            name: l.name,
            position: [l.lon, l.lat],
            available: l.available,
            parked: l.available,
            capacity: l.capacity,
            label: {
              text: capFirst(lotName(l, lots)),
              tone: l.id === dest.id ? "to" : "plain",
            },
          }))
        : [],
    [origin, dest, lots, loop],
  );

  const wallet = useWallet(renter).data ?? null;
  const debtTopup = wallet && wallet.debt > 0 ? topupToRent(wallet.balance, wallet.debt) : null;
  const short = wallet && !debtTopup ? topupForTrip(wallet.balance, fare) : null;
  const topup = debtTopup ?? short?.topup ?? null;

  const from = origin?.id ?? null;
  const arrive = useArrive({
    destination: dest?.id ?? null,
    code: car?.code ?? null,
    held: heldThis,
    from,
  });
  const unlock = useUnlockFlow({
    enabled: renter,
    onPickOther: () => navigate(homePath({ from })),
    destination: dest?.id ?? null,
    from,
    onCode: (c) => arrive.goCode(c, unlockNow),
  });
  function unlockNow(code: string, batteryPct?: number | null) {
    unlock.check(code, batteryPct);
  }

  const back = homePath({
    from: only ? null : from,
    xe: heldThis ? null : scanned,
    pick: only ? null : picked,
  });
  if (map.data && !dest) return <Navigate to={APP_PATHS.map} replace />;

  const damage = damageList(car?.damage_notes, DAMAGE_CARD_TEXT.kinds);
  const noBattery = !!car && rangeShort(car.range_m, route?.length_m);
  const reserveError =
    reserve.error instanceof ApiError && reserve.variables === car?.code
      ? errorText(reserve.error.code)
      : null;
  const name = dest && lots ? lotName(dest, lots) : "";

  const primary = !car ? (
    <Button asChild className="w-full">
      <Link to={APP_PATHS.map}>{T.back}</Link>
    </Button>
  ) : !renter ? (
    <Button asChild className="w-full">
      <Link to={signInPath(location.pathname + location.search)}>{CARD_TEXT.signIn}</Link>
    </Button>
  ) : topup ? (
    <Button asChild className="w-full">
      <Link
        to={topupAmountPath(topup)}
        onClick={() => rememberUnlock(location.pathname + location.search)}
      >
        {T.topup(formatMoney(topup))}
      </Link>
    </Button>
  ) : only && !heldThis ? (
    // Vừa quét chính chiếc này: đang đứng cạnh xe, mở khóa luôn.
    <Button
      className="w-full"
      disabled={!online || unlock.pending}
      onClick={() => unlockNow(car.code, car.battery_pct)}
    >
      {unlock.pending ? UNLOCK_TEXT.checking : withCode(UNLOCK_TEXT.unlock(car.code), car.code)}
    </Button>
  ) : (
    <>
      <Button
        className={cn("w-full", !walk && "lg:hidden")}
        disabled={!online}
        aria-describedby={online ? undefined : OFFLINE_ID}
        onClick={() => navigate(scanPath(car.code, stationId, { from, held: heldThis }))}
      >
        {UNLOCK_TEXT.scan}
      </Button>
      {/* Laptop không có máy ảnh sau để quét: đã chọn xe nào trên màn thì mở khóa đúng chiếc đó. */}
      <Button
        className={cn("hidden w-full", !walk && "lg:inline-flex")}
        disabled={!online || unlock.pending}
        onClick={() => unlockNow(car.code, car.battery_pct)}
      >
        {unlock.pending ? UNLOCK_TEXT.checking : withCode(UNLOCK_TEXT.unlock(car.code), car.code)}
      </Button>
    </>
  );

  return (
    <RideShell
      title={T.documentTitle}
      back={{ to: back, label: T.back }}
      map={
        bounds && (way || loop || !renter || route) ? (
          <MapView
            key={`${origin?.id}:${dest?.id}:${line?.length ?? 0}`}
            className="h-full w-full rounded-none"
            label={T.map}
            zoomInLabel={GUEST_MAP_TEXT.zoomIn}
            zoomOutLabel={GUEST_MAP_TEXT.zoomOut}
            mode="renter"
            vehicles={NO_VEHICLES}
            stations={stations}
            routes={line && line.length > 1 && !loop ? [line] : undefined}
            initialBounds={bounds}
            // Sang Cơ sở khác: đường dài hơn khung tệp nền ở màn hẹp, thả giới hạn để thấy cả hai đầu.
            minZoom={9}
            bounded={!crossCampus}
            controlsClassName="hidden lg:flex lg:right-4 lg:bottom-10"
          />
        ) : null
      }
      footer={
        dest ? (
          <div className="flex flex-col gap-2.5">
            {car && wallet ? (
              <p
                className={cn(
                  "num m-0 flex flex-wrap justify-between gap-x-4 text-body-md",
                  topup ? "text-danger-strong" : "text-ink-secondary",
                )}
              >
                {debtTopup ? (
                  <span>
                    {T.debt} <b className="font-semibold">{formatMoney(wallet.debt)}</b>
                  </span>
                ) : (
                  <>
                    <span>
                      {T.wallet}{" "}
                      <b className={cn("font-semibold", !topup && "text-ink")}>
                        {formatMoney(wallet.balance)}
                      </b>
                    </span>
                    {short ? (
                      <span className="font-semibold">{T.need(formatMoney(short.need))}</span>
                    ) : fare !== null ? (
                      <span>
                        {T.after}{" "}
                        <b className="font-semibold text-ink">
                          {formatMoney(wallet.balance - fare)}
                        </b>
                      </span>
                    ) : null}
                  </>
                )}
              </p>
            ) : null}
            {primary}
          </div>
        ) : null
      }
      overlays={
        <>
          <OfflineBanner id={OFFLINE_ID} text={MAP_TRIP_TEXT.offline} />
          {unlock.dialogs}
        </>
      }
    >
      {map.isError && !map.data ? (
        <LoadError text={GUEST_MAP_TEXT.loadError} onRetry={() => map.refetch()} />
      ) : !dest || (only && !onlyVehicle) ? (
        <ListSkeleton label={DESTINATION_TEXT.loading} />
      ) : (
        <>
          <h1 className="m-0 text-balance font-semibold text-ink text-title-dialog">
            {loop ? T.loop : T.to(name)}
          </h1>
          <p className="num m-0 mt-0.5 min-h-5 text-body-md text-ink-secondary">
            {loop
              ? T.noWay
              : route
                ? T.way(formatWalkDistance(route.length_m), routeMinutes(route.duration_s))
                : null}
          </p>
          <fieldset className="m-0 mt-2 flex flex-col gap-1.5 border-0 p-0">
            <legend className="sr-only">{T.types}</legend>
            {shown.map((t) => (
              <VehicleOption
                key={t}
                type={t}
                car={cars[t]}
                reason={blocked(t)}
                on={type === t}
                fare={fareOf(t)}
                pending={waiting(t)}
                rate={prices[t]}
                onPick={() => setWanted(t)}
              />
            ))}
          </fieldset>
          {!car && !only ? (
            <p className="m-0 mt-3 text-pretty text-body-md text-ink">{T.allGone}</p>
          ) : null}
          {noBattery && car?.range_m != null && route ? (
            <div role="status" className="mt-3 flex flex-col gap-1 rounded-xl bg-yellow px-4 py-3">
              <p className="m-0 font-semibold text-body-md text-ink">
                {DESTINATION_TEXT.short(name)}
              </p>
              <p className="m-0 text-pretty text-body-md text-ink">
                {withCode(
                  DESTINATION_TEXT.shortNote(
                    car.code,
                    formatWalkDistance(car.range_m),
                    formatDistance(route.length_m),
                  ),
                  car.code,
                )}
              </p>
            </div>
          ) : null}
          {damage ? (
            <p className="m-0 mt-3 text-pretty rounded-xl bg-mist px-4 py-3 text-body-md text-ink">
              {DAMAGE_CARD_TEXT.minor(damage)}
            </p>
          ) : null}
          {renter && car && !topup ? (
            hold && left !== null ? (
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="num m-0 text-body-md text-ink-secondary">
                  {T.holding}{" "}
                  <b className="whitespace-nowrap font-semibold text-ink">{hold.vehicle_code}</b>
                  {", "}
                  {T.heldLeft(formatCountdown(left))}
                </p>
                <Button
                  variant="ghost"
                  size="md"
                  className="shrink-0"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate()}
                >
                  {cancel.isPending ? RESERVE_TEXT.cancelling : RESERVE_TEXT.cancel}
                </Button>
              </div>
            ) : only ? null : (
              <Button
                variant="ghost"
                size="md"
                className="mt-3 w-full"
                disabled={reserve.isPending || !online}
                onClick={() => reserve.mutate(car.code)}
              >
                {reserve.isPending
                  ? RESERVE_TEXT.holding
                  : withCode(T.hold(car.code, 10), car.code)}
              </Button>
            )
          ) : null}
          {reserveError ? (
            <p role="alert" className="m-0 mt-2 text-body-md text-danger-strong">
              {reserveError}
            </p>
          ) : null}
        </>
      )}
    </RideShell>
  );
}

function VehicleOption({
  type,
  car,
  reason,
  on,
  fare,
  pending,
  rate,
  onPick,
}: {
  type: VehicleType;
  car: FreeVehicle | null;
  /** Vì sao chưa chọn được; null là chọn được. */
  reason: string | null;
  on: boolean;
  fare: number | null;
  pending: boolean;
  rate?: { unlock: number; perMinute: number; perKm: number };
  onPick: () => void;
}) {
  return (
    <label
      className={cn(
        "relative grid min-h-[92px] grid-cols-[84px_minmax(0,1fr)_auto] items-center gap-3.5 rounded-xl py-2 pr-3.5 pl-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink has-[:focus-visible]:outline-offset-2",
        on && "shadow-[inset_0_0_0_2px_var(--color-ink)]",
        reason ? "cursor-default" : "cursor-pointer",
        !reason && !on && "hover:bg-mist",
      )}
    >
      <input
        type="radio"
        name="loai-xe"
        checked={on}
        disabled={!!reason}
        onChange={onPick}
        className="sr-only"
      />
      <img
        src={VEHICLE_PICTURE[type]}
        alt=""
        draggable={false}
        className={cn("h-[76px] w-[84px] object-contain", reason && "opacity-40 grayscale")}
      />
      <span className="min-w-0">
        <span
          className={cn(
            "block font-semibold text-body-lg",
            reason ? "text-ink-tertiary" : "text-ink",
          )}
        >
          {VEHICLE_TYPE_TEXT[type]}
        </span>
        <span className="num block text-pretty text-body-md text-ink-secondary">
          {reason ??
            (car
              ? withCode(
                  car.range_m != null && type !== "bike"
                    ? T.range(car.code, roughRange(car.range_m))
                    : car.code,
                  car.code,
                )
              : null)}
        </span>
        {!reason && !pending && fare === null && rate ? (
          <span className="num block text-body-sm text-ink-secondary">
            {CARD_TEXT.priceUnlock(formatMoney(rate.unlock))},{" "}
            {CARD_TEXT.priceRate(formatMoney(rate.perMinute), formatMoney(rate.perKm))}
          </span>
        ) : null}
      </span>
      {reason ? null : fare !== null ? (
        <strong className="num whitespace-nowrap font-semibold text-[18px] text-ink">
          {formatMoney(fare)}
        </strong>
      ) : pending ? (
        <span aria-hidden className="h-4 w-14 rounded bg-mist motion-safe:animate-pulse" />
      ) : null}
    </label>
  );
}
