// Bước 1 của luồng thuê xe (23/12, bản thử user duyệt): mở app là gặp "Bạn muốn đi đâu?". Trên là bản
// đồ với tên và số xe từng bãi (bấm bãi nào là xem xe của bãi đó), dưới là từng chiếc xe đang có ở bãi lấy xe
// (bấm để đi đúng chiếc đó) rồi tới danh sách nơi đến kèm quãng đường, nơi ở Cơ
// sở khác đứng riêng. Chọn xong sang bước chọn xe (`Pick.tsx`); không có đường nào mở khóa mà bỏ qua
// nơi đến. Đứng cạnh xe thì quét trước: màn này hỏi tiếp nơi đến cho đúng chiếc đó (`?xe=`, link QR
// trên xe `/app/x/<qr_token>`). Xe đang giữ cũng vậy. Đang có Chuyến thì mục "Đi xe" là chuyến đó.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { useSession } from "@/api/account";
import { usePublicMap } from "@/api/queries";
import {
  refreshReservation,
  useCancelReservation,
  useCurrentReservation,
  usePublicVehicle,
  useVehicleByQr,
} from "@/api/renter";
import { useCurrentTrip, useStationWays } from "@/api/trips";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { GUEST_MAP_TEXT } from "@/copy/map";
import {
  DAMAGE_CARD_TEXT,
  QR_UNAVAILABLE_TEXT,
  RENTER_MAP_TEXT,
  RESERVE_TEXT,
  UNLOCK_TEXT,
} from "@/copy/renter";
import { PICK_TEXT, RIDE_TEXT as T } from "@/copy/ride";
import { MAP_TRIP_TEXT } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatWalkDistance } from "@/lib/format";
import { qrTokenOf } from "@/lib/qr";
import { formatCountdown } from "@/lib/reservation";
import {
  capFirst,
  carsAt,
  type FreeVehicle,
  type Lot,
  lotName,
  pickOrigin,
  placesFrom,
} from "@/lib/ride";
import { normalizeVehicleCode, takeRememberedUnlock } from "@/lib/unlock";
import { cn } from "@/lib/utils";
import { MapView } from "@/map/MapView";
import type { MapStation } from "@/map/types";
import { AccountBar } from "./AccountBar";
import { LotDialog } from "./LotDialog";
import { APP_PATHS, homePath, pickPath } from "./paths";
import { PlaceRow, RideShell } from "./RideShell";
import { useHoldCountdown } from "./useHoldCountdown";
import { useOrigin } from "./useOrigin";
import { VEHICLE_PICTURE } from "./vehicleModel";

const NO_VEHICLES: never[] = [];

export default function RideHome() {
  const renter = useSession().data?.role === "renter";
  const trip = useCurrentTrip(renter).data ?? null;
  if (trip) return <Navigate to={APP_PATHS.trip} replace />;
  return <Home renter={renter} />;
}

function Home({ renter }: { renter: boolean }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const qrToken = qrTokenOf(useParams()["*"]);
  const map = usePublicMap({ refetchMs: 10_000 });
  const lots = map.data?.stations;

  // Nạp tiền xong thì về đúng bước chọn xe đang làm dở.
  useEffect(() => {
    if (!renter || qrToken) return;
    const back = takeRememberedUnlock();
    if (back?.startsWith("/app")) navigate(back, { replace: true });
  }, [renter, qrToken, navigate]);

  // Xe đã biết trước: vừa quét, hoặc đang giữ.
  const qr = useVehicleByQr(qrToken);
  const held = useCurrentReservation(renter);
  const hold = held.data ?? null;
  const cancel = useCancelReservation(qc);
  const left = useHoldCountdown(hold, held.dataUpdatedAt, () => refreshReservation(qc));
  const asked = normalizeVehicleCode(params.get("xe") ?? "");
  const code = qr.data?.code ?? asked ?? hold?.vehicle_code ?? "";
  const byCode = usePublicVehicle(code);
  const vehicle = code ? (qr.data ?? byCode.data ?? null) : null;
  const heldThis = !!hold && hold.vehicle_code === code;
  const unavailable =
    vehicle && !heldThis && vehicle.status !== "available"
      ? vehicle.damage_major
        ? DAMAGE_CARD_TEXT.major
        : QR_UNAVAILABLE_TEXT[vehicle.status]
      : null;
  const notFound = (qrToken && qr.isError) || (!qrToken && !!asked && byCode.isError);
  const car = vehicle && !unavailable ? vehicle : null;
  // Xe bấm chọn trong danh sách của bãi: còn đang rảnh mới giữ lựa chọn.
  const picked = normalizeVehicleCode(params.get("chon") ?? "");
  const liked = car ? null : (map.data?.vehicles.find((v) => v.code === picked) ?? null);

  const chosenLot = params.get("tu");
  const guess = useOrigin(lots, chosenLot, renter);
  // Xe đứng ở đâu thì đi từ đó. Xe đang giữ thì trang công khai ẩn bãi, chỉ lượt giữ của mình mới có.
  const heldAt = heldThis ? hold.station_id : null;
  const origin = useMemo(() => {
    if (!car || !lots) return guess;
    return pickOrigin(lots, {
      chosen: heldAt ?? car.station_id,
      at: car.lon != null && car.lat != null ? [car.lon, car.lat] : null,
    });
  }, [car, heldAt, lots, guess]);
  const lot = origin?.lot ?? null;
  const ways = useStationWays(lot?.id ?? null).data;
  const places = useMemo(
    () =>
      lots && lot ? placesFrom(lots, lot, ways ?? new Map(), (car ?? liked)?.vehicle_type) : null,
    [lots, lot, ways, car, liked],
  );

  const [choosing, setChoosing] = useState(false);

  const here = useMemo(
    () => (lot && map.data ? carsAt(map.data.vehicles, lot.id) : []),
    [lot, map.data],
  );
  const like = (c: string) =>
    navigate(homePath({ from: lot?.id, pick: liked?.code === c ? null : c }), { replace: true });

  const to = (l: Lot) =>
    pickPath(l.id, {
      from: lot?.id,
      xe: car && !heldThis ? car.code : null,
      pick: liked?.code,
    });
  const canGo = useMemo(
    () => new Set([...(places?.same ?? []), ...(places?.other ?? [])].map((l) => l.id)),
    [places],
  );
  const atLot = origin?.here ?? false;
  const stations = useMemo<MapStation[]>(
    () =>
      (lots ?? []).map((l) => {
        const me = l.id === lot?.id;
        return {
          id: l.id,
          name: l.name,
          position: [l.lon, l.lat],
          available: l.available,
          parked: l.available,
          capacity: l.capacity,
          radiusM: l.radius_m,
          label: {
            text: T.lotCount(me && atLot ? T.here : capFirst(lotName(l, lots ?? [])), l.available),
            tone: me ? "me" : "plain",
          },
        };
      }),
    [lots, lot?.id, atLot],
  );
  const pickOnMap = (id: string) => {
    const l = lots?.find((x) => x.id === id);
    if (!l) return;
    // Chưa có xe: bấm bãi nào là xem xe của bãi đó. Đã quét xe rồi thì bãi bấm là nơi đến.
    if (!car) navigate(homePath({ from: l.id }), { replace: true });
    else if (canGo.has(l.id)) navigate(to(l));
  };

  // Dấu cho kiểm thử và chụp ảnh: bản đồ đã vẽ xong và đã có dữ liệu.
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    if (!mapReady || !places) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapReady, places]);

  const row = (l: Lot) => (
    <PlaceRow
      key={l.id}
      name={l.id === lot?.id ? T.loop : capFirst(lotName(l, lots ?? []))}
      detail={ways?.get(l.id) ? formatWalkDistance(ways.get(l.id)?.length_m ?? 0) : null}
      to={to(l)}
    />
  );

  return (
    <RideShell
      title={T.documentTitle}
      tabs
      corner={<AccountBar offlineText={MAP_TRIP_TEXT.offline} />}
      map={
        lot ? (
          <MapView
            className="h-full w-full rounded-none"
            label={T.map}
            zoomInLabel={GUEST_MAP_TEXT.zoomIn}
            zoomOutLabel={GUEST_MAP_TEXT.zoomOut}
            mode="renter"
            vehicles={NO_VEHICLES}
            stations={stations}
            onSelectStation={pickOnMap}
            fitCampus={lot.campus}
            controlsClassName="hidden lg:flex lg:right-4 lg:bottom-10"
            onReady={() => setMapReady(true)}
          />
        ) : null
      }
      overlays={
        <>
          {lots ? (
            <LotDialog
              open={choosing}
              onOpenChange={setChoosing}
              lots={lots}
              current={lot?.id ?? null}
              onPick={(id) => {
                setChoosing(false);
                navigate(homePath({ from: id }), { replace: true });
              }}
            />
          ) : null}
        </>
      }
    >
      {map.isError && !map.data ? (
        <LoadError text={GUEST_MAP_TEXT.loadError} onRetry={() => map.refetch()} />
      ) : (
        <>
          {unavailable || notFound ? (
            <div role="alert" className="mb-4 flex flex-col gap-3 rounded-xl bg-mist p-4">
              <p className="m-0 text-pretty text-body-lg text-ink">
                {unavailable ?? RENTER_MAP_TEXT.qrNotFound}
              </p>
              <Button asChild variant="ghost" size="md" className="self-start bg-card">
                <Link to={APP_PATHS.map} replace>
                  {UNLOCK_TEXT.otherVehicle}
                </Link>
              </Button>
            </div>
          ) : null}
          {car ? (
            <div className="flex min-h-touch items-center justify-between gap-3 text-body-md text-ink-secondary">
              <p className="m-0 min-w-0">
                {T.scanned} <b className="whitespace-nowrap font-semibold text-ink">{car.code}</b>
                {" · "}
                {VEHICLE_TYPE_TEXT[car.vehicle_type]}
                {heldThis && left !== null ? (
                  <span className="num whitespace-nowrap">{` · còn ${formatCountdown(left)}`}</span>
                ) : null}
              </p>
              {heldThis ? (
                <Button
                  variant="ghost"
                  size="md"
                  className="shrink-0"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate()}
                >
                  {cancel.isPending ? RESERVE_TEXT.cancelling : RESERVE_TEXT.cancel}
                </Button>
              ) : null}
            </div>
          ) : lot ? (
            <section aria-label={T.cars} className="mb-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="m-0 min-w-0 text-balance font-semibold text-ink text-title-dialog">
                  {T.lot(lotName(lot, lots ?? []))}
                </h2>
                <Button
                  variant="ghost"
                  size="md"
                  className="shrink-0"
                  aria-label={T.changeLotLabel}
                  onClick={() => setChoosing(true)}
                >
                  {T.changeLot}
                </Button>
              </div>
              {here.length ? (
                <ul className="-mx-5 m-0 mt-2 flex snap-x scroll-px-5 gap-1.5 overflow-x-auto px-5 py-1 md:-mx-8 md:px-8 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
                  {here.map((v) => (
                    <CarTile
                      key={v.code}
                      car={v}
                      on={liked?.code === v.code}
                      onPick={() => like(v.code)}
                    />
                  ))}
                </ul>
              ) : (
                <p className="m-0 mt-1 text-body-lg text-ink-secondary">{PICK_TEXT.none}</p>
              )}
            </section>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h1 className="m-0 font-semibold text-ink text-title-dialog">{T.ask}</h1>
            {/* Đứng cạnh xe rồi thì quét luôn. Laptop bấm thẳng vào xe trong danh sách. */}
            {car || !renter ? null : (
              <Link
                to={lot ? `${APP_PATHS.scan}?tu=${encodeURIComponent(lot.id)}` : APP_PATHS.scan}
                className="inline-flex min-h-touch items-center gap-2 rounded-pill bg-mist px-4 text-button-md font-semibold text-ink no-underline hover:bg-line/60 lg:hidden"
              >
                <Icon name="scan" size={18} />
                {T.scan}
              </Link>
            )}
          </div>
          {places && !(code && !vehicle && !notFound) ? (
            <>
              <ul className="m-0 mt-2 p-0">{places.same.map(row)}</ul>
              {places.other.length > 0 ? (
                <>
                  <h2 className="m-0 mt-4 font-normal text-body-md text-ink-secondary">
                    {T.other}
                  </h2>
                  <ul className="m-0 p-0">{places.other.map(row)}</ul>
                </>
              ) : null}
            </>
          ) : (
            <div className="mt-4">
              <ListSkeleton label={GUEST_MAP_TEXT.loading} />
            </div>
          )}
        </>
      )}
    </RideShell>
  );
}

/** Một chiếc xe đang có ở bãi: hình đúng loại, mã in trên xe, pin. Bấm để đi chiếc đó, bấm lại để thôi. */
function CarTile({ car, on, onPick }: { car: FreeVehicle; on: boolean; onPick: () => void }) {
  const type = VEHICLE_TYPE_TEXT[car.vehicle_type];
  const note = car.vehicle_type === "bike" ? type : T.battery(car.battery_pct);
  return (
    <li className="shrink-0 snap-start list-none">
      <button
        type="button"
        aria-pressed={on}
        aria-label={`${car.code}, ${type}${car.vehicle_type === "bike" ? "" : `, ${note}`}`}
        onClick={onPick}
        className={cn(
          "flex w-[92px] cursor-pointer flex-col items-center rounded-xl px-1 pt-1.5 pb-2 lg:w-full",
          on ? "bg-card shadow-[inset_0_0_0_2px_var(--color-ink)]" : "bg-mist hover:bg-line/60",
        )}
      >
        <img
          src={VEHICLE_PICTURE[car.vehicle_type]}
          alt=""
          draggable={false}
          className="h-[62px] w-[80px] object-contain mix-blend-multiply"
        />
        <span className="mt-1 whitespace-nowrap font-semibold text-body-lg text-ink">
          {car.code}
        </span>
        <span className="num whitespace-nowrap text-body-md text-ink-secondary">{note}</span>
      </button>
    </li>
  );
}
