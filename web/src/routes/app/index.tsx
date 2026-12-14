// Bản đồ xe (màn NT-01, NT-02): bản đồ phủ màn ở Cơ sở N, chấm theo Loại xe, ghim P kèm số xe sẵn sàng,
// bộ lọc "Tất cả" + ba Loại xe kèm số xe, chạm chấm mở thẻ xe. Dữ liệu từ API công khai, làm mới mỗi
// 10 giây. Thanh trên theo Nav Pill của style gốc: tên dịch vụ trên viên thuốc trắng, góc phải là
// AccountBar. Khách (story 4.4): thẻ xe có nút "Đăng nhập để thuê xe". Người thuê (story 4.5): giá theo
// loại của mình, thẻ số dư có lối nạp tiền ở đáy. Link QR trên xe `/app/x/<qr_token>` mở bản đồ với
// thẻ của đúng xe đó (xe không còn cho thuê thì thẻ nói lý do).
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useSession } from "@/api/account";
import { usePublicMap, usePublicTariffs } from "@/api/queries";
import { useVehicleByQr } from "@/api/renter";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { BRAND } from "@/copy/landing";
import { GUEST_MAP_TEXT as T } from "@/copy/map";
import { QR_UNAVAILABLE_TEXT, RENTER_MAP_TEXT as R } from "@/copy/renter";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { signInPath } from "@/lib/account";
import { hasOpenDialog } from "@/lib/dialogStack";
import { qrPath, qrTokenOf } from "@/lib/qr";
import type { VehicleType } from "@/lib/vehicleDot";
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
import { BalanceCard } from "./RenterDock";

type Filter = VehicleType | "all";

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

  const fromMap = selected && map.data ? vehicleInfo(map.data, selected) : null;
  const qrVehicle = qrToken && qr.data && !selected ? qr.data : null;
  const info = fromMap ?? (qrVehicle ? toVehicleInfo(qrVehicle) : null);
  const unavailable = !fromMap && qrVehicle ? QR_UNAVAILABLE_TEXT[qrVehicle.status] : "";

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

  // Dấu cho kiểm thử và chụp ảnh: bản đồ đã vẽ xong và đã có dữ liệu xe (không sớm hơn). Rời trang thì gỡ.
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    if (!mapReady || !map.data) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapReady, map.data]);

  const signInTo = qrToken ? signInPath(qrPath(qrToken)) : undefined;

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-map-base">
      <title>{T.documentTitle}</title>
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
        controlsClassName="top-[calc(10rem+var(--offline-gap,0px))] right-4 md:top-[calc(6rem+var(--offline-gap,0px))] md:right-8"
        onReady={() => setMapReady(true)}
      />
      <header className="pointer-events-none absolute inset-x-0 top-[var(--offline-gap,0px)] flex flex-col gap-3 p-4 md:flex-row md:items-center md:gap-4 md:px-8 md:py-6">
        <div className="flex items-center justify-between gap-3 md:contents">
          <Link
            to="/"
            aria-label={T.home(BRAND)}
            className="pointer-events-auto inline-flex items-center gap-3 rounded-nav bg-card py-1.5 pr-1.5 pl-1.5 sm:pr-5 font-display-type text-[22px] uppercase leading-none text-ink no-underline"
          >
            <BrandMark />
            <span className="hidden sm:inline">{BRAND}</span>
          </Link>
          <AccountBar className="pointer-events-auto md:order-3" />
        </div>
        <div className="pointer-events-auto max-w-full self-start overflow-x-auto rounded-nav bg-card p-1.5 md:order-2 md:ml-auto">
          <FilterChips
            label={T.filterLabel}
            value={filter}
            onValueChange={(v) => {
              if (!v) return;
              setFilter(v as Filter);
              select(null);
            }}
            className="flex-nowrap gap-1"
            options={[
              { value: "all", label: T.all, count: counts.all },
              ...(["e_scooter", "e_bike", "bike"] as const).map((t) => ({
                value: t,
                label: VEHICLE_TYPE_TEXT[t],
                count: counts[t],
              })),
            ]}
          />
        </div>
      </header>
      {info ? (
        <div className="absolute inset-x-0 bottom-0 z-10 md:inset-x-auto md:right-8 md:bottom-8 md:w-[380px]">
          <VehicleCard
            vehicle={info}
            price={prices[info.vehicleType]}
            onClose={close}
            className="rounded-b-none pb-[calc(24px+env(safe-area-inset-bottom))] md:rounded-b-xl md:pb-card"
            priceLabel={renter ? R.priceLabel(kind) : undefined}
            priceLink={
              <Link
                to="/app/bang-gia"
                className="inline-flex min-h-touch items-center text-body-md text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink"
              >
                {R.tariffs}
              </Link>
            }
            note={
              unavailable ? (
                <p role="status" className="m-0 rounded-md bg-mist p-3 text-body-md text-ink">
                  {unavailable} {R.pickOther}
                </p>
              ) : null
            }
            signInTo={signInTo}
            actions={renter ? false : undefined}
          />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-start gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-8 md:left-8 md:w-[420px] md:p-0">
          {map.isPending ? (
            <p
              role="status"
              className="pointer-events-auto m-0 rounded-tag bg-card px-4 py-2 font-mono text-label-mono uppercase text-ink-secondary"
            >
              {T.loading}
            </p>
          ) : null}
          {qrToken && qr.isPending ? (
            <p
              role="status"
              className="pointer-events-auto m-0 rounded-tag bg-card px-4 py-2 font-mono text-label-mono uppercase text-ink-secondary"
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
              <p className="m-0 text-body-md text-ink">{T.error}</p>
              <Button variant="ghost" size="md" onClick={() => map.refetch()}>
                {T.retry}
              </Button>
            </div>
          ) : null}
          {renter ? <BalanceCard className="pointer-events-auto w-full md:w-[380px]" /> : null}
        </div>
      )}
    </main>
  );
}
