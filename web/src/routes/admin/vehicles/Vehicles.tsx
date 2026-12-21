// QT-05 Danh sách xe (story 5.8, FR-23, NFR-11): lọc theo mã, Loại xe, trạng thái, mức pin, Bãi xe;
// 20 xe một trang; bấm một dòng mở Chi tiết xe. Danh sách cũng là danh mục xe: Quản trị viên có nút
// Thêm xe (QT-06), Nhân viên vận hành chỉ xem. Bộ lọc và trang nằm trên URL.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { LoadError } from "@/components/LoadState";
import { SHELL_TEXT, VEHICLES_TEXT as T } from "@/copy/admin";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { cn } from "@/lib/utils";
import { AdminToolbar, usePerms } from "../shell";
import {
  FilterSelect,
  filterInputClass,
  ListBody,
  ListCard,
  ListEmpty,
  ListFilters,
  ListPager,
  rowClass,
  tdClass,
  thClass,
} from "../ui";
import { useStations, vehiclePath } from "./hooks";
import { VehicleDialog } from "./VehicleDialog";
import {
  BATTERY_BANDS,
  type BatteryBand,
  hasBattery,
  hasFilter,
  listQuery,
  pageCount,
  readFilter,
  seenText,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
  type VehicleFilter,
  type VehicleStatus,
  type VehicleType,
  writeFilter,
} from "./vehicleData";

export function Vehicles() {
  const [params, setParams] = useSearchParams();
  const f = readFilter(params);
  const [typed, setTyped] = useState(f.q);
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const canEdit = usePerms().has("catalog.manage");
  const stations = useStations();

  const set = (next: Partial<VehicleFilter>) =>
    setParams(writeFilter({ ...f, page: 1, ...next }), { replace: true });

  useEffect(() => {
    if (typed.trim() === f.q) return;
    const t = window.setTimeout(
      () => setParams(writeFilter({ ...f, q: typed, page: 1 }), { replace: true }),
      300,
    );
    return () => window.clearTimeout(t);
  }, [typed, f, setParams]);

  const list = useQuery({
    queryKey: ["staff", "vehicles", listQuery(f)],
    queryFn: () => unwrap(api.GET("/api/v1/staff/vehicles", { params: { query: listQuery(f) } })),
    placeholderData: keepPreviousData,
  });
  const data = list.data;
  const pages = data ? pageCount(data.total, data.page_size) : 1;
  const clear = () => {
    setTyped("");
    setParams({}, { replace: true });
  };

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen}>
        {canEdit ? (
          <Button variant="ghost" size="md" onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} />
            {T.add}
          </Button>
        ) : null}
      </AdminToolbar>
      <ListCard>
        <ListFilters count={data ? T.count(data.total) : null}>
          <label className="relative w-[200px]">
            <span className="sr-only">{T.search}</span>
            <Icon
              name="search"
              size={18}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-tertiary"
            />
            <input
              type="search"
              value={typed}
              placeholder={T.searchPlaceholder}
              onChange={(e) => setTyped(e.target.value)}
              className={cn(filterInputClass, "pl-9 uppercase placeholder:normal-case")}
            />
          </label>
          <FilterSelect
            label={T.filters.type}
            value={f.type}
            all={T.filters.allTypes}
            options={VEHICLE_TYPES.map((v) => ({ value: v, label: VEHICLE_TYPE_TEXT[v] }))}
            onChange={(v) => set({ type: v as VehicleType | "" })}
          />
          <FilterSelect
            label={T.filters.status}
            value={f.status}
            all={T.filters.allStatuses}
            options={VEHICLE_STATUSES.map((v) => ({ value: v, label: VEHICLE_STATUS_TEXT[v] }))}
            onChange={(v) => set({ status: v as VehicleStatus | "" })}
          />
          <FilterSelect
            label={T.filters.battery}
            value={f.battery}
            all={T.filters.allBattery}
            options={(Object.keys(BATTERY_BANDS) as BatteryBand[]).map((v) => ({
              value: v,
              label: T.battery[v],
            }))}
            onChange={(v) => set({ battery: v as BatteryBand | "" })}
          />
          <FilterSelect
            label={T.filters.station}
            value={f.station}
            all={T.filters.allStations}
            options={(stations.data ?? []).map((s) => ({
              value: s.id,
              label: T.stationName(s.campus, s.name),
            }))}
            onChange={(v) => set({ station: v })}
          />
          {hasFilter(f) ? (
            <Button variant="text" size="md" className="min-h-10" onClick={clear}>
              {T.clear}
            </Button>
          ) : null}
        </ListFilters>

        {list.isPending ? (
          <p role="status" className="sr-only">
            {T.loading}
          </p>
        ) : null}
        {list.isPending || list.isError || data ? (
          <ListBody
            dim={list.isPlaceholderData}
            skeleton={list.isPending ? 6 : undefined}
            head={
              <>
                <th className={thClass}>{T.col.code}</th>
                <th className={thClass}>{T.col.type}</th>
                <th className={thClass}>{T.col.status}</th>
                <th className={cn(thClass, "pr-8 text-right")}>{T.col.battery}</th>
                <th className={thClass}>{T.col.station}</th>
                <th className={cn(thClass, "text-right")}>{T.col.lastSeen}</th>
              </>
            }
            empty={
              list.isError && !data ? (
                <LoadError
                  compact
                  className="items-center"
                  text={T.loadError}
                  retry={SHELL_TEXT.retry}
                  onRetry={() => list.refetch()}
                />
              ) : data && data.items.length === 0 ? (
                <ListEmpty
                  text={hasFilter(f) ? T.empty : T.emptyAll}
                  action={
                    hasFilter(f) ? (
                      <Button variant="text" size="md" onClick={clear}>
                        {T.clear}
                      </Button>
                    ) : null
                  }
                />
              ) : null
            }
          >
            {data?.items.map((v) => (
              <tr key={v.id} className={rowClass} onClick={() => navigate(vehiclePath(v.id))}>
                <td className={tdClass}>
                  <span className="flex items-center gap-2">
                    <Link
                      to={vehiclePath(v.id)}
                      className="font-semibold text-ink no-underline num hover:underline focus-visible:underline"
                    >
                      {v.code}
                    </Link>
                    {v.is_simulated ? null : <Badge tone="info">{T.real}</Badge>}
                  </span>
                </td>
                <td className={tdClass}>{VEHICLE_TYPE_TEXT[v.vehicle_type]}</td>
                {/* Sẵn sàng là bình thường: ô để trống để xe bất thường nổi lên (audit 21/12). */}
                <td className={tdClass}>
                  {v.status === "available" ? null : (
                    <Badge status={v.status}>{VEHICLE_STATUS_TEXT[v.status]}</Badge>
                  )}
                </td>
                <td
                  className={cn(
                    tdClass,
                    "pr-8 text-right num",
                    !hasBattery(v.vehicle_type) && "text-ink-tertiary",
                    hasBattery(v.vehicle_type) &&
                      v.battery_pct < 20 &&
                      "font-semibold text-danger-strong",
                  )}
                >
                  {hasBattery(v.vehicle_type) ? `${v.battery_pct}%` : null}
                </td>
                <td
                  className={cn(
                    tdClass,
                    "max-w-[320px] truncate",
                    !v.station_name && "text-ink-tertiary",
                  )}
                >
                  {v.station_name ? T.stationName(v.campus, v.station_name) : T.noStation}
                </td>
                <td
                  className={cn(
                    tdClass,
                    "whitespace-nowrap text-right num",
                    !v.last_seen_at && "text-ink-tertiary",
                  )}
                >
                  {seenText(v.last_seen_at)}
                </td>
              </tr>
            ))}
          </ListBody>
        ) : null}

        {data ? (
          <ListPager
            page={f.page}
            pages={pages}
            onPage={(page) => setParams(writeFilter({ ...f, page }), { replace: true })}
          />
        ) : null}
      </ListCard>
      {adding ? (
        <VehicleDialog
          mode={{ kind: "new" }}
          onClose={() => setAdding(false)}
          onOpen={(id) => navigate(vehiclePath(id))}
        />
      ) : null}
    </>
  );
}
