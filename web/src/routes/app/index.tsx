// Bước 1 của luồng thuê xe (23/12, bản thử user duyệt): mở app là gặp "Bạn muốn đi đâu?". Trên là bản
// đồ với tên từng bãi (bấm bãi là chọn nơi đến), dưới là danh sách nơi đến kèm quãng đường, nơi ở Cơ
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
import { RIDE_TEXT as T } from "@/copy/ride";
import { MAP_TRIP_TEXT } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatWalkDistance } from "@/lib/format";
import { qrTokenOf } from "@/lib/qr";
import { formatCountdown } from "@/lib/reservation";
import { capFirst, type Lot, lotName, pickOrigin, placesFrom } from "@/lib/ride";
import { normalizeVehicleCode, takeRememberedUnlock } from "@/lib/unlock";
import { MapView } from "@/map/MapView";
import type { MapStation } from "@/map/types";
import { AccountBar } from "./AccountBar";
import { LotDialog } from "./LotDialog";
import { APP_PATHS, homePath, pickPath } from "./paths";
import { PlaceRow, RideShell } from "./RideShell";
import { useUnlockFlow } from "./UnlockDialogs";
import { useArrive } from "./useArrive";
import { useHoldCountdown } from "./useHoldCountdown";
import { useOrigin } from "./useOrigin";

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

  const chosenLot = params.get("tu");
  const guess = useOrigin(lots, chosenLot, renter);
  // Xe đứng ở đâu thì đi từ đó.
  const origin = useMemo(() => {
    if (!car || !lots) return guess;
    return pickOrigin(lots, {
      chosen: car.station_id,
      at: car.lon != null && car.lat != null ? [car.lon, car.lat] : null,
    });
  }, [car, lots, guess]);
  const lot = origin?.lot ?? null;
  const ways = useStationWays(lot?.id ?? null).data;
  const places = useMemo(
    () => (lots && lot ? placesFrom(lots, lot, ways ?? new Map(), car?.vehicle_type) : null),
    [lots, lot, ways, car?.vehicle_type],
  );

  const arrive = useArrive({ destination: null, code: null, held: false, from: null });
  const unlock = useUnlockFlow({
    enabled: renter,
    onPickOther: () => navigate(APP_PATHS.map),
    onCode: (c) => arrive.goCode(c, () => {}),
  });
  const [choosing, setChoosing] = useState(false);

  const to = (l: Lot) => pickPath(l.id, { from: lot?.id, xe: car && !heldThis ? car.code : null });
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
            text: me && atLot ? T.here : capFirst(lotName(l, lots ?? [])),
            tone: me ? "me" : "plain",
          },
        };
      }),
    [lots, lot?.id, atLot],
  );
  const pickOnMap = (id: string) => {
    const l = lots?.find((x) => x.id === id);
    if (!l) return;
    if (l.id === lot?.id && !car) setChoosing(true);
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
          {unlock.dialogs}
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
            <div className="flex min-h-touch items-center justify-between gap-3 text-body-md text-ink-secondary">
              <p className="m-0 min-w-0">
                {T.from}{" "}
                <b className="font-semibold text-ink">{T.fromLot(lotName(lot, lots ?? []))}</b>
                {" · "}
                <span className="num whitespace-nowrap">{T.left(lot.available)}</span>
              </p>
              <button
                type="button"
                aria-label={T.changeLotLabel}
                onClick={() => setChoosing(true)}
                className="min-h-touch shrink-0 cursor-pointer rounded-md px-2 font-semibold text-ink hover:bg-mist"
              >
                {T.changeLot}
              </button>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h1 className="m-0 font-semibold text-ink text-title-dialog">{T.ask}</h1>
            {car || !renter ? null : (
              <>
                <Link
                  to={APP_PATHS.scan}
                  className="inline-flex min-h-touch items-center gap-2 rounded-pill bg-mist px-4 text-button-md font-semibold text-ink no-underline hover:bg-line/60 lg:hidden"
                >
                  <Icon name="scan" size={18} />
                  {T.scan}
                </Link>
                {/* Laptop không quét được: gõ mã in trên xe. */}
                <button
                  type="button"
                  onClick={unlock.enterCode}
                  className="hidden min-h-touch cursor-pointer items-center rounded-pill bg-mist px-4 text-button-md font-semibold text-ink hover:bg-line/60 lg:inline-flex"
                >
                  {T.enterCode}
                </button>
              </>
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
