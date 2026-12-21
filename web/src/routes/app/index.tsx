// Bản đồ xe (màn NT-01, NT-02): bản đồ phủ màn ở Cơ sở N, chấm theo Loại xe, ghim P kèm số xe sẵn sàng,
// bộ lọc "Tất cả" + ba Loại xe kèm số xe, chạm chấm mở thẻ xe. Dữ liệu từ API công khai, làm mới mỗi
// 10 giây. Thanh trên theo Nav Pill của style gốc: tên dịch vụ trên viên thuốc trắng, góc phải là
// AccountBar. Khách (story 4.4): thẻ xe có nút "Đăng nhập để thuê xe". Người thuê (story 4.5): giá theo
// loại của mình, thẻ số dư có lối nạp tiền ở đáy. Link QR trên xe `/app/x/<qr_token>` mở bản đồ với
// thẻ của đúng xe đó (xe không còn cho thuê thì thẻ nói lý do và có nút "Chọn xe khác").
// Thẻ xe của Người thuê (audit 21/12, quyết định 4): hai nút viền "Giữ xe 10 phút", "Chọn điểm đến"
// và một nút tô đầy "Quét để mở khóa" mở màn quét; không còn nút mở khóa một chạm (mở khóa phải đứng
// cạnh xe), kể cả xe đang giữ: màn quét khi đó chỉ nhận đúng xe đang giữ. Đáy bản đồ có dải Xe đang
// giữ và nút lớn "Quét để mở khóa"; đang có Chuyến mở thì nút đưa về màn Chuyến. Mất mạng thì nút quét
// tắt, thẻ kèm câu mất mạng.
// Laptop từ 1024px (story 4.18): thanh bên trái thay menu, bản đồ trong khung bo lớn; cột trái là
// danh sách xe gom theo bãi kèm ô nhập mã để mở khóa, mở thẻ xe thì cột thu thành dải hẹp; thẻ xe
// nằm bên phải, nút chính của thẻ là ô nhập mã chỉ nhận mã của xe đang xem. Laptop không quét được nên
// xe đang giữ có nút "Mở khóa N-05", không bắt gõ lại mã (audit C1).
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useSession } from "@/api/account";
import { ApiError } from "@/api/client";
import { usePublicMap, usePublicTariffs } from "@/api/queries";
import {
  refreshReservation,
  useCancelReservation,
  useCurrentReservation,
  useReserve,
  useVehicleByQr,
} from "@/api/renter";
import { useCurrentTrip } from "@/api/trips";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { Icon } from "@/components/Icon";
import { NavRow } from "@/components/NavRow";
import { errorText } from "@/copy/errors";
import { BRAND } from "@/copy/landing";
import { GUEST_MAP_TEXT as T } from "@/copy/map";
import {
  DAMAGE_CARD_TEXT,
  QR_UNAVAILABLE_TEXT,
  RENTER_MAP_TEXT as R,
  RESERVE_TEXT,
  UNLOCK_TEXT,
} from "@/copy/renter";
import { MAP_TRIP_TEXT } from "@/copy/trip";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { signInPath } from "@/lib/account";
import { damageList } from "@/lib/damage";
import { hasOpenDialog } from "@/lib/dialogStack";
import { useOnline } from "@/lib/online";
import { qrPath, qrTokenOf } from "@/lib/qr";
import { formatCountdown } from "@/lib/reservation";
import { takeRememberedUnlock } from "@/lib/unlock";
import { cn } from "@/lib/utils";
import type { VehicleType } from "@/lib/vehicleDot";
import { vehicleGroups } from "@/lib/vehicleList";
import { MapView } from "@/map/MapView";
import {
  countByType,
  pricesFor,
  toMapStations,
  toMapVehicles,
  toVehicleInfo,
  vehicleInfo,
} from "@/map/publicData";
import { VehicleCard } from "@/map/VehicleCard";
import { AccountBar } from "./AccountBar";
import { APP_PATHS, damagePath, destinationPath, scanPath } from "./paths";
import { BalanceCard, HeldPanel, useHoldCountdown } from "./RenterDock";
import { RenterRail } from "./RenterRail";
import { RenterVehicleCard } from "./RenterVehicleCard";
import { useUnlockFlow } from "./UnlockDialogs";
import { prefetchVehicle3D, Vehicle3D } from "./Vehicle3D";
import { CodeUnlock, VehicleListPanel, VehicleListStrip } from "./VehicleList";

type Filter = VehicleType | "all";

/** Chiều cao phần đầu trang đè lên bản đồ ở điện thoại (logo, chuông, bộ lọc Loại xe). */
const TOP_CHROME_PX = 144;

export default function VehicleMap() {
  const navigate = useNavigate();
  const qrToken = qrTokenOf(useParams()["*"]);
  const session = useSession();
  const user = session.data;
  const renter = user?.role === "renter" ? user : null;
  const map = usePublicMap({ refetchMs: 10_000 });
  const tariffs = usePublicTariffs();
  const qr = useVehicleByQr(qrToken);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const all = useMemo(() => (map.data ? toMapVehicles(map.data) : []), [map.data]);
  const vehicles = useMemo(
    () => (filter === "all" ? all : all.filter((v) => v.vehicleType === filter)),
    [all, filter],
  );
  const stations = useMemo(() => (map.data ? toMapStations(map.data) : []), [map.data]);
  const counts = useMemo(() => countByType(all), [all]);
  const groups = useMemo(() => vehicleGroups(map.data?.vehicles ?? [], filter), [map.data, filter]);
  const kind = renter?.renter_kind ?? "student";
  const prices = useMemo(() => pricesFor(tariffs.data?.items ?? [], kind), [tariffs.data, kind]);

  // Link QR: xe còn trên bản đồ thì chọn chấm của nó (một lần, khi đã có dữ liệu bản đồ); xe không còn
  // cho thuê thì vẫn mở thẻ theo dữ liệu tra QR, kèm lý do. Đóng thẻ hay chọn xe khác thì về `/app`.
  const qrApplied = useRef<string | null>(null);
  useEffect(() => {
    const code = qr.data?.code;
    if (!code || !map.data || qrApplied.current === qrToken) return;
    qrApplied.current = qrToken;
    if (map.data.vehicles.some((v) => v.code === code && v.lon != null)) setSelected(code);
  }, [qr.data, map.data, qrToken]);
  // Quay về từ nạp tiền (hộp từ chối "Nạp 10.000đ"): mở lại thẻ của xe đang định mở, nếu xe còn
  // trên bản đồ. Chỉ một lần mỗi lần vào bản đồ.
  const restored = useRef(false);
  useEffect(() => {
    if (!renter || !map.data || qrToken || restored.current) return;
    restored.current = true;
    const code = takeRememberedUnlock();
    if (code && map.data.vehicles.some((v) => v.code === code && v.lon != null)) setSelected(code);
  }, [renter, map.data, qrToken]);
  const leaveQr = () => {
    if (qrToken) navigate("/app", { replace: true });
  };
  const select = (id: string | null) => {
    setSelected(id);
    if (id !== qr.data?.code) leaveQr();
  };
  const close = () => {
    setSelected(null);
    leaveQr();
  };

  // Đặt giữ (story 4.6): xe đã giữ biến mất khỏi bản đồ, panel ở đáy đếm ngược theo mốc server.
  const qc = useQueryClient();
  const held = useCurrentReservation(!!renter);
  const hold = held.data ?? null;
  const reserve = useReserve(qc);
  const cancel = useCancelReservation(qc);
  const left = useHoldCountdown(hold, held.dataUpdatedAt, () => refreshReservation(qc));
  const unlock = useUnlockFlow({ enabled: !!renter, onPickOther: close });
  const unlockHeld = (code: string, batteryPct?: number | null) => unlock.check(code, batteryPct);
  const trip = useCurrentTrip(!!renter).data ?? null;
  const online = useOnline();

  const fromMap = selected && map.data ? vehicleInfo(map.data, selected) : null;
  const qrVehicle = qrToken && qr.data && !selected ? qr.data : null;
  const info = fromMap ?? (qrVehicle ? toVehicleInfo(qrVehicle) : null);
  const heldThis = !!info && hold?.vehicle_code === info.code;
  // Báo hỏng (story 7.3): lỗi nặng chưa xong thì xe vào bảo trì, thẻ mở từ QR nêu đúng lý do;
  // lỗi nhẹ vẫn cho thuê, thẻ kèm ghi chú.
  const raw = selected
    ? map.data?.vehicles.find((v) => v.code === selected)
    : (qrVehicle ?? undefined);
  const unavailable =
    !fromMap && qrVehicle && !heldThis
      ? qrVehicle.damage_major
        ? DAMAGE_CARD_TEXT.major
        : QR_UNAVAILABLE_TEXT[qrVehicle.status]
      : "";
  const minorDamage = damageList(raw?.damage_notes, DAMAGE_CARD_TEXT.kinds);
  // Lỗi giữ xe chỉ thuộc về thẻ đang mở.
  const reserveError =
    reserve.error instanceof ApiError && reserve.variables === info?.code
      ? errorText(reserve.error.code)
      : null;

  // Điểm nhấn 3D của thẻ xe (story 13.7): nạp sẵn three.js lúc máy rảnh, sau khi bản đồ đã có dữ liệu.
  const mapLoaded = !!map.data;
  useEffect(() => (mapLoaded ? prefetchVehicle3D() : undefined), [mapLoaded]);

  // Esc đóng thẻ xe và trả tiêu điểm về chỗ cũ (nếu không có hộp thoại nào đang mở).
  const returnFocus = useRef<Element | null>(null);
  const open = info !== null;
  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || hasOpenDialog()) return;
      setSelected(null);
      if (qrToken) navigate("/app", { replace: true });
      const back = returnFocus.current;
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, qrToken, navigate]);

  // Xe đang chọn trượt vào phần bản đồ còn thấy được: điện thoại thì lên trên thẻ xe ở đáy, laptop
  // thì sang trái thẻ ở góc phải (link QR mở thẻ ngay, chấm xe không bị thẻ che).
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardBox, setCardBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = cardRef.current;
    if (!open || !el) return;
    const measure = () => setCardBox({ w: el.offsetWidth, h: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);
  const followAt = selected ? (all.find((v) => v.id === selected)?.position ?? null) : null;
  const followOffset = useMemo<readonly [number, number] | undefined>(() => {
    if (!cardBox) return undefined;
    // Điện thoại: giữa khoảng trống giữa đầu trang (logo, bộ lọc, khoảng 144px) và mép trên thẻ.
    return window.innerWidth < 768
      ? [0, (TOP_CHROME_PX - cardBox.h) / 2]
      : [-(cardBox.w + 32) / 2, 0];
  }, [cardBox]);

  // Dấu cho kiểm thử và chụp ảnh: bản đồ đã vẽ xong và đã có dữ liệu xe (không sớm hơn). Rời trang thì gỡ.
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    if (!mapReady || !map.data) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapReady, map.data]);

  const signInTo = qrToken ? signInPath(qrPath(qrToken)) : undefined;

  const filterChips = (className: string) => (
    <FilterChips
      selected="ring"
      label={T.filterLabel}
      value={filter}
      onValueChange={(v) => {
        if (!v) return;
        setFilter(v as Filter);
        select(null);
      }}
      className={className}
      options={[
        { value: "all", label: T.all, count: counts.all },
        ...(["e_scooter", "e_bike", "bike"] as const).map((t) => ({
          value: t,
          label: VEHICLE_TYPE_TEXT[t],
          count: counts[t],
        })),
      ]}
    />
  );

  return (
    <main
      className={cn(
        "relative h-dvh w-full overflow-hidden bg-map-base",
        renter && "lg:bg-canvas lg:py-4 lg:pr-4 lg:pl-[280px]",
      )}
    >
      <title>{T.documentTitle}</title>
      {renter ? <RenterRail /> : null}
      {/* Laptop của Người thuê: bản đồ và các lớp nổi nằm trong khung bo lớn cạnh thanh bên. */}
      <div className={cn("relative h-full w-full", renter && "lg:overflow-hidden lg:rounded-2xl")}>
        <MapView
          className="h-full w-full rounded-none"
          label={T.region}
          zoomInLabel={T.zoomIn}
          zoomOutLabel={T.zoomOut}
          mode="renter"
          vehicles={vehicles}
          stations={stations}
          selectedVehicleId={selected}
          onSelectVehicle={select}
          follow={followAt}
          followOffset={followOffset}
          controlsClassName={cn(
            "top-[calc(10rem+var(--offline-gap,0px))] right-4 md:top-[calc(6rem+var(--offline-gap,0px))] md:right-8",
            // Laptop: nút phóng to ở góc dưới phải; thẻ xe đang mở thì lùi sang trái thẻ.
            renter && "lg:top-auto lg:bottom-12",
            renter && (info ? "lg:right-[416px]" : "lg:right-6"),
          )}
          onReady={() => setMapReady(true)}
        />
        <header className="pointer-events-none absolute inset-x-0 top-[var(--offline-gap,0px)] flex flex-col gap-3 p-4 md:flex-row md:items-center md:gap-4 md:px-8 md:py-6">
          <div className="flex items-center justify-between gap-3 md:contents">
            <Link
              to="/"
              aria-label={T.home(BRAND)}
              className={cn(
                "pointer-events-auto inline-flex items-center gap-3 rounded-nav bg-card py-1.5 pr-1.5 pl-1.5 sm:pr-5 font-display-type text-[22px] uppercase leading-none text-ink no-underline",
                renter && "lg:hidden",
              )}
            >
              <BrandMark />
              <span className="hidden sm:inline">{BRAND}</span>
            </Link>
            <AccountBar className={cn("pointer-events-auto md:order-3", renter && "lg:ml-auto")} />
          </div>
          <div
            className={cn(
              "pointer-events-auto max-w-full self-start overflow-x-auto rounded-nav bg-card p-1.5 md:order-2 md:ml-auto",
              renter && "lg:hidden",
            )}
          >
            {filterChips("flex-nowrap gap-1")}
          </div>
        </header>
        {info ? (
          <div
            ref={cardRef}
            className={cn(
              "absolute inset-x-0 bottom-0 z-10 flex max-h-[calc(100dvh-9rem)] flex-col md:inset-x-auto md:right-8 md:bottom-8 md:w-[380px]",
              renter && "lg:top-24 lg:right-6 lg:bottom-auto lg:max-h-[calc(100%-13rem)]",
            )}
          >
            {renter ? (
              <RenterVehicleCard
                vehicle={info}
                price={prices[info.vehicleType]}
                onClose={close}
                muted={!!unavailable}
                visual={<Vehicle3D type={info.vehicleType} className="size-full rounded-lg" />}
                className="rounded-b-none md:rounded-b-xl"
                note={
                  unavailable ? (
                    <p
                      role="status"
                      className="m-0 flex items-start gap-2 rounded-md bg-mist p-3 text-pretty text-body-md text-ink"
                    >
                      <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
                      <span>{unavailable}</span>
                    </p>
                  ) : (
                    <>
                      {minorDamage ? (
                        <p className="m-0 flex items-start gap-2 rounded-md bg-mist p-3 text-pretty text-body-md text-ink">
                          <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
                          <span>{DAMAGE_CARD_TEXT.minor(minorDamage)}</span>
                        </p>
                      ) : null}
                      {heldThis && left !== null && !trip ? (
                        <p className="num m-0 rounded-md bg-mist p-3 text-body-md text-ink">
                          {RESERVE_TEXT.heldThis(formatCountdown(left))}
                        </p>
                      ) : null}
                      {reserveError ? (
                        <p role="alert" className="m-0 text-body-md text-danger-strong">
                          {reserveError}
                        </p>
                      ) : null}
                      {!online && !trip ? (
                        <p id="the-xe-mat-mang" className="m-0 text-body-md text-ink">
                          {MAP_TRIP_TEXT.offline}
                        </p>
                      ) : null}
                    </>
                  )
                }
                extra={
                  // Lối phụ là dòng điều hướng (luật link 21/12): cả dòng bấm được, dấu › bên phải.
                  <ul className="m-0 border-line border-t p-0">
                    <NavRow to={damagePath(info.code)}>{DAMAGE_CARD_TEXT.report}</NavRow>
                  </ul>
                }
                footer={
                  trip ? (
                    // Đang có chuyến: không giữ hay mở thêm xe, lối duy nhất là về chuyến đó.
                    <Button asChild className="w-full">
                      <Link to={APP_PATHS.trip}>{MAP_TRIP_TEXT.current(trip.vehicle_code)}</Link>
                    </Button>
                  ) : unavailable ? (
                    <Button className="w-full" onClick={close}>
                      {UNLOCK_TEXT.otherVehicle}
                    </Button>
                  ) : (
                    <>
                      <div className="flex gap-2">
                        {heldThis ? null : (
                          <Button
                            variant="ghost"
                            className="flex-1 px-3"
                            disabled={reserve.isPending}
                            onClick={() => reserve.mutate(info.code, { onSuccess: close })}
                          >
                            {reserve.isPending ? RESERVE_TEXT.holding : RESERVE_TEXT.hold}
                          </Button>
                        )}
                        {/* Bước tùy chọn (NT-05): không tính vào số lần chạm tới lúc mở khóa. */}
                        <Button asChild variant="ghost" className="flex-1 px-3">
                          <Link to={destinationPath(info.code)}>{UNLOCK_TEXT.destination}</Link>
                        </Button>
                      </div>
                      {/* Điện thoại: luôn quét ở cạnh xe rồi mới mở khóa, kể cả xe đang giữ (quyết định
                          4: không mở khóa một chạm từ xa); màn quét chỉ nhận đúng xe này. */}
                      {online ? (
                        <Button asChild className="w-full lg:hidden">
                          <Link to={heldThis ? scanPath(info.code, null, "map") : APP_PATHS.scan}>
                            {UNLOCK_TEXT.scan}
                          </Link>
                        </Button>
                      ) : (
                        <Button
                          className="w-full lg:hidden"
                          disabled
                          aria-describedby="the-xe-mat-mang"
                        >
                          {UNLOCK_TEXT.scan}
                        </Button>
                      )}
                      {heldThis ? (
                        // Laptop, xe đang giữ: không bắt gõ lại mã của chính xe đó (audit C1).
                        <Button
                          className="hidden w-full lg:flex"
                          disabled={unlock.pending || !online}
                          onClick={() => unlockHeld(info.code, info.batteryPct)}
                        >
                          {unlock.pending ? UNLOCK_TEXT.checking : UNLOCK_TEXT.unlock(info.code)}
                        </Button>
                      ) : (
                        <>
                          {/* Laptop không quét QR được: gõ mã in trên xe, chỉ nhận mã của xe này. */}
                          <CodeUnlock
                            className="hidden lg:flex"
                            expectCode={info.code}
                            pending={unlock.pending}
                            disabled={!online}
                            onUnlock={(code) => unlock.check(code, info.batteryPct)}
                          />
                        </>
                      )}
                    </>
                  )
                }
              />
            ) : (
              <VehicleCard
                vehicle={info}
                price={prices[info.vehicleType]}
                onClose={close}
                visual={<Vehicle3D type={info.vehicleType} className="-mt-1 h-32 md:h-36" />}
                className="min-h-0 overflow-y-auto rounded-b-none pb-[calc(24px+env(safe-area-inset-bottom))] md:rounded-b-xl md:pb-card"
                note={
                  unavailable ? (
                    <p role="status" className="m-0 rounded-md bg-mist p-3 text-body-md text-ink">
                      {unavailable}
                    </p>
                  ) : null
                }
                signInTo={signInTo}
              />
            )}
          </div>
        ) : (
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-start gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-8 md:left-8 md:w-[420px] md:p-0",
              renter && "lg:bottom-6 lg:left-[408px]",
            )}
          >
            {map.isPending ? (
              <p
                role="status"
                className="pointer-events-auto m-0 rounded-tag bg-card px-4 py-2 text-body-md text-ink-secondary"
              >
                {T.loading}
              </p>
            ) : null}
            {qrToken && qr.isPending ? (
              <p
                role="status"
                className="pointer-events-auto m-0 rounded-tag bg-card px-4 py-2 text-body-md text-ink-secondary"
              >
                {R.qrLoading}
              </p>
            ) : null}
            {qrToken && qr.isError ? (
              <div
                role="alert"
                className="pointer-events-auto flex w-full items-center justify-between gap-4 rounded-xl bg-card p-panel"
              >
                <p className="m-0 text-body-md text-ink">{R.qrNotFound}</p>
                <Button variant="ghost" size="md" onClick={leaveQr}>
                  {R.closeNote}
                </Button>
              </div>
            ) : null}
            {map.data && all.length === 0 ? (
              <p
                role="status"
                className="pointer-events-auto m-0 rounded-xl bg-card p-panel text-body-md text-ink"
              >
                {T.empty}
              </p>
            ) : null}
            {/* Chỉ báo lỗi khi chưa có dữ liệu nào; lần làm mới hỏng thì giữ dữ liệu cũ, thử lại ở lượt sau. */}
            {map.isError && !map.data ? (
              <div
                role="alert"
                className="pointer-events-auto flex w-full items-center justify-between gap-4 rounded-xl bg-card p-panel"
              >
                <p className="m-0 text-body-md text-ink">{T.loadError}</p>
                <Button variant="ghost" size="md" onClick={() => map.refetch()}>
                  {T.retry}
                </Button>
              </div>
            ) : null}
            {renter ? (
              <div className="pointer-events-auto flex w-full flex-col gap-2 md:w-[380px] lg:hidden">
                {hold && left !== null ? (
                  <HeldPanel
                    reservation={hold}
                    secondsLeft={left}
                    cancelling={cancel.isPending}
                    onCancel={() => cancel.mutate()}
                  />
                ) : null}
                <BalanceCard />
                {trip ? (
                  <Button asChild className="w-full">
                    <Link to={APP_PATHS.trip}>{MAP_TRIP_TEXT.current(trip.vehicle_code)}</Link>
                  </Button>
                ) : (
                  <>
                    {online ? null : (
                      <p
                        id="mat-mang"
                        className="m-0 rounded-xl bg-card px-4 py-2 text-body-md text-ink"
                      >
                        {MAP_TRIP_TEXT.offline}
                      </p>
                    )}
                    {/* Đang giữ xe: vẫn quét ở cạnh xe, màn quét chỉ nhận đúng xe đang giữ. */}
                    <Button
                      className="w-full"
                      disabled={!online}
                      aria-describedby={online ? undefined : "mat-mang"}
                      onClick={() =>
                        navigate(hold ? scanPath(hold.vehicle_code, null, "map") : APP_PATHS.scan)
                      }
                    >
                      {UNLOCK_TEXT.scan}
                    </Button>
                  </>
                )}
              </div>
            ) : null}
          </div>
        )}
        {renter && info ? (
          <VehicleListStrip code={info.code} vehicleType={info.vehicleType} onShowList={close} />
        ) : renter ? (
          <VehicleListPanel
            groups={groups}
            total={vehicles.length}
            filters={filterChips("gap-1.5")}
            onSelect={select}
            footer={
              <div className="flex flex-col gap-2 border-line border-t pt-4">
                {hold && left !== null ? (
                  <HeldPanel
                    reservation={hold}
                    secondsLeft={left}
                    cancelling={cancel.isPending}
                    onCancel={() => cancel.mutate()}
                    className="bg-mist"
                  />
                ) : null}
                {trip ? (
                  <Button asChild className="w-full">
                    <Link to={APP_PATHS.trip}>{MAP_TRIP_TEXT.current(trip.vehicle_code)}</Link>
                  </Button>
                ) : (
                  <>
                    {online ? null : (
                      <p className="m-0 text-body-md text-ink">{MAP_TRIP_TEXT.offline}</p>
                    )}
                    {hold ? (
                      // Đang giữ xe: không bắt gõ lại mã của chính xe đó (audit C1).
                      <Button
                        className="w-full"
                        disabled={unlock.pending || !online}
                        onClick={() => unlockHeld(hold.vehicle_code)}
                      >
                        {unlock.pending
                          ? UNLOCK_TEXT.checking
                          : UNLOCK_TEXT.unlock(hold.vehicle_code)}
                      </Button>
                    ) : (
                      <CodeUnlock
                        className="flex"
                        pending={unlock.pending}
                        disabled={!online}
                        onUnlock={(code) => unlock.check(code)}
                      />
                    )}
                  </>
                )}
              </div>
            }
          />
        ) : null}
      </div>
      {unlock.dialogs}
    </main>
  );
}
