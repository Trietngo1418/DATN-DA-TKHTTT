// Bản đồ xe cho Khách (màn NT-01, NT-02; phần Khách của story 4.4): bản đồ phủ màn ở Cơ sở N, chấm theo Loại xe,
// ghim P kèm số xe sẵn sàng, bộ lọc "Tất cả" + ba Loại xe kèm số xe, chạm chấm mở thẻ xe với nút "Đăng nhập để
// thuê xe". Dữ liệu từ API công khai, làm mới mỗi 10 giây. Thanh trên theo Nav Pill của style gốc: tên dịch vụ
// trên viên thuốc trắng, nút đen đặc "Đăng nhập".
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { usePublicMap, usePublicTariffs } from "@/api/queries";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { BRAND } from "@/copy/landing";
import { GUEST_MAP_TEXT as T } from "@/copy/map";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import type { VehicleType } from "@/lib/vehicleDot";
import { MapView } from "@/map/MapView";
import {
  countByType,
  studentPrices,
  toMapStations,
  toMapVehicles,
  vehicleInfo,
} from "@/map/publicData";
import { VehicleCard } from "@/map/VehicleCard";
import { AccountBar } from "./AccountBar";

type Filter = VehicleType | "all";

export default function GuestMap() {
  const map = usePublicMap({ refetchMs: 10_000 });
  const tariffs = usePublicTariffs();
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const all = useMemo(() => (map.data ? toMapVehicles(map.data) : []), [map.data]);
  const vehicles = useMemo(
    () => (filter === "all" ? all : all.filter((v) => v.vehicleType === filter)),
    [all, filter],
  );
  const stations = useMemo(() => (map.data ? toMapStations(map.data) : []), [map.data]);
  const counts = useMemo(() => countByType(all), [all]);
  const prices = useMemo(() => studentPrices(tariffs.data?.items ?? []), [tariffs.data]);
  const info = selected && map.data ? vehicleInfo(map.data, selected) : null;
  // Dấu cho kiểm thử và chụp ảnh: bản đồ đã vẽ xong và đã có dữ liệu xe (không sớm hơn). Rời trang thì gỡ.
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    if (!mapReady || !map.data) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapReady, map.data]);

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
        onSelectVehicle={setSelected}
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
              setSelected(null);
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
      {map.isPending ? (
        <p
          role="status"
          className="absolute bottom-4 left-4 rounded-tag bg-card px-4 py-2 font-mono text-label-mono uppercase text-ink-secondary md:bottom-8 md:left-8"
        >
          {T.loading}
        </p>
      ) : null}
      {map.data && all.length === 0 ? (
        <p
          role="status"
          className="absolute bottom-4 left-4 rounded-xl bg-card p-panel text-body-md text-ink md:bottom-8 md:left-8"
        >
          {T.empty}
        </p>
      ) : null}
      {/* Chỉ báo lỗi khi chưa có dữ liệu nào; lần làm mới hỏng thì giữ dữ liệu cũ, thử lại ở lượt sau. */}
      {map.isError && !map.data ? (
        <div
          role="alert"
          className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-4 rounded-xl bg-card p-panel md:right-auto md:left-8 md:bottom-8 md:w-[420px]"
        >
          <p className="text-body-md text-ink">{T.error}</p>
          <Button variant="ghost" size="md" onClick={() => map.refetch()}>
            {T.retry}
          </Button>
        </div>
      ) : null}
      {info ? (
        <div className="absolute inset-x-0 bottom-0 z-10 md:inset-x-auto md:right-8 md:bottom-8 md:w-[380px]">
          <VehicleCard
            vehicle={info}
            price={prices[info.vehicleType]}
            onClose={() => setSelected(null)}
            className="rounded-b-none pb-[calc(24px+env(safe-area-inset-bottom))] md:rounded-b-xl md:pb-card"
          />
        </div>
      ) : null}
    </main>
  );
}
