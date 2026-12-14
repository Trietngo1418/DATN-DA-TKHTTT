// Panel bãi (story 13.5 phần 13.6, màn 3D-03, FR-46): số đỗ trên sức chứa, số sẵn sàng và thời gian hết
// xe, dự báo khung kế tiếp, danh sách Xe ở bãi. Lối duy nhất ra ngoài là "Xem bảng bãi ở tab Vận hành".
// Bấm một Xe trong danh sách thì mở panel Xe.
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";
import { FloatingPanel } from "@/components/FloatingPanel";
import { STATUS_DOT } from "@/components/StatusChip";
import { SCENE_TEXT } from "@/copy/scene";
import { VEHICLE_STATUS_TEXT } from "@/copy/vehicle";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { vnHourOf } from "../reports/reportData";
import type { StaffVehicle } from "./fleetData";

const T = SCENE_TEXT.station;
type Station = components["schemas"]["FleetStationOut"];
type Slot = components["schemas"]["ForecastSlotOut"];

/** Khung dự báo kế tiếp: khung đầu tiên chưa bắt đầu. */
export function nextSlot(slots: readonly Slot[], now: number): Slot | null {
  return slots.find((s) => Date.parse(s.slot_start) > now) ?? null;
}

function useStationForecast(stationId: string) {
  return useQuery({
    queryKey: ["staff", "forecasts", stationId],
    queryFn: () =>
      unwrap(api.GET("/api/v1/staff/forecasts", { params: { query: { station_id: stationId } } })),
    staleTime: 10 * 60_000,
  });
}

function useStrip() {
  return useQuery({
    queryKey: ["staff", "monitor-strip"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/monitor-strip")),
    refetchInterval: 30_000,
  });
}

export function StationPanel({
  station,
  vehicles,
  onPickVehicle,
  onClose,
}: {
  station: Station;
  /** Xe đang thuộc bãi này. */
  vehicles: readonly StaffVehicle[];
  onPickVehicle: (id: string) => void;
  onClose: () => void;
}) {
  const forecast = useStationForecast(station.id);
  const strip = useStrip();
  const available = vehicles.filter((v) => v.status === "available").length;
  const slot = forecast.data?.stations[0]
    ? nextSlot(forecast.data.stations[0].slots, Date.now())
    : null;
  const empty =
    available === 0 && strip.data?.k2?.station_id === station.id && strip.data.k2.minutes != null
      ? T.emptyFor(formatDuration(strip.data.k2.minutes))
      : null;
  const rows: [string, string, boolean][] = [
    [T.parked, T.parkedValue(station.parked, station.capacity), false],
    [T.available, empty ? `${available} · ${empty}` : String(available), available === 0],
    [
      slot ? T.forecast(vnHourOf(slot.slot_start)) : T.forecastNone,
      slot
        ? T.forecastValue(Math.round(slot.predicted_rentals), slot.suggestion_label.toLowerCase())
        : T.noForecast,
      slot?.suggestion === "add",
    ],
  ];

  return (
    <FloatingPanel
      aria-label={T.label(station.name)}
      onClose={onClose}
      title={T.kind}
      className="pointer-events-auto w-[340px]"
    >
      <b className="block font-display-type text-display-xs uppercase leading-none">
        {station.name}
      </b>
      <dl className="mt-3 flex flex-col text-body-md">
        {rows.map(([k, v, warn]) => (
          <div key={k} className="flex justify-between gap-3 border-line border-t py-2">
            <dt className="text-ink-secondary">{k}</dt>
            <dd className={cn("text-right font-medium num", warn && "text-danger-strong")}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 font-mono text-label-mono-sm text-ink-tertiary uppercase">{T.here}</p>
      {vehicles.length === 0 ? (
        <p className="mt-1 text-body-sm text-ink-secondary">{T.empty}</p>
      ) : (
        <ul className="mt-1 flex max-h-[220px] flex-col overflow-y-auto">
          {vehicles.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => onPickVehicle(v.id)}
                className="flex w-full cursor-pointer items-center gap-2 border-line border-b py-2 text-left text-body-md hover:bg-mist"
              >
                <span
                  aria-hidden
                  className={cn("size-2.5 shrink-0 rounded-full", STATUS_DOT[v.status])}
                />
                <span className="font-medium">{v.code}</span>
                {v.vehicle_type !== "bike" ? (
                  <span className="text-ink-secondary num">· {T.battery(v.battery_pct)}</span>
                ) : null}
                <span className="ml-auto font-mono text-label-mono-sm text-ink-tertiary uppercase">
                  {VEHICLE_STATUS_TEXT[v.status]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Link
        to={`${ADMIN_PATHS.reports}?tab=van-hanh&bai=${station.id}`}
        className="mt-4 flex min-h-11 items-center justify-center rounded-nav bg-ink px-4 text-button-md font-medium text-card no-underline hover:bg-ink/90"
      >
        {T.toOps}
      </Link>
    </FloatingPanel>
  );
}
