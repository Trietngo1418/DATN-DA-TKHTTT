// Panel bãi (story 13.5 phần 13.6, màn 3D-03, FR-46): số đỗ trên sức chứa, số dùng được và thời gian hết
// xe, số xe cần ở khung bản đồ đang nêu, danh sách Xe ở bãi. Lối ra duy nhất là dự báo cả ngày ở tab Vận hành.
// Bấm một Xe trong danh sách thì mở panel Xe.
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";
import { STATUS_DOT } from "@/components/Badge";
import { Button } from "@/components/Button";
import { FloatingPanel } from "@/components/FloatingPanel";
import { SCENE_TEXT } from "@/copy/scene";
import { VEHICLE_STATUS_TEXT } from "@/copy/vehicle";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { carState, damageKind, type Lot } from "./boardData";
import type { StaffVehicle } from "./fleetData";
import type { WorkItem } from "./monitorData";

const T = SCENE_TEXT.station;
type Station = components["schemas"]["FleetStationOut"];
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
  damage,
  risky,
  lot,
  when,
  onPickVehicle,
  onClose,
}: {
  station: Station;
  /** Xe đang thuộc bãi này. */
  vehicles: readonly StaffVehicle[];
  /** Phiếu hỏng đang mở theo xe: xe hỏng không tính là dùng được. */
  damage: ReadonlyMap<string, WorkItem>;
  /** Xe AI xếp vào nhóm dễ hỏng: vẫn thuê được nhưng nên kiểm trước, không chở đi. */
  risky: ReadonlySet<string>;
  /** Số xe cần của bãi ở khung đang nêu bên trái, và khung đó ("15h"). */
  lot: Lot | null;
  when: string | null;
  onPickVehicle: (id: string) => void;
  onClose: () => void;
}) {
  const strip = useStrip();
  const check = (v: StaffVehicle) => risky.has(v.id) && carState(v, damage) === "usable";
  // Xe có chuyện đứng trước: hỏng, rồi cần kiểm, rồi xe thường.
  const order = (v: StaffVehicle) => (damage.has(v.id) ? 0 : check(v) ? 1 : 2);
  const listed = [...vehicles].sort((a, b) => order(a) - order(b));
  const available = vehicles.filter((v) => carState(v, damage) === "usable").length;
  const empty =
    available === 0 && strip.data?.k2?.station_id === station.id && strip.data.k2.minutes != null
      ? T.emptyFor(formatDuration(strip.data.k2.minutes))
      : null;
  const rows: [string, string, boolean][] = [
    [T.parked, T.parkedValue(station.parked, station.capacity), false],
    [T.available, empty ? `${available} · ${empty}` : String(available), available === 0],
    ...(lot && when
      ? ([
          [
            T.need(when),
            lot.gap < 0 ? T.needShort(lot.need, -lot.gap) : String(lot.need),
            lot.gap < 0,
          ],
        ] as [string, string, boolean][])
      : []),
  ];

  return (
    <FloatingPanel
      aria-label={T.label(station.name)}
      onClose={onClose}
      className="pointer-events-auto max-h-full w-[340px] overflow-y-auto"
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
      <h3 className="m-0 mt-4 font-semibold text-body-lg text-ink">{T.here}</h3>
      {vehicles.length === 0 ? (
        <p className="mt-1 text-body-md text-ink-secondary">{T.empty}</p>
      ) : (
        <ul className="mt-1 flex max-h-[220px] flex-col overflow-y-auto">
          {listed.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => onPickVehicle(v.id)}
                className="flex w-full cursor-pointer items-center gap-2 border-line border-b py-2 text-left text-body-md hover:bg-mist"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-2.5 shrink-0 rounded-full",
                    damage.has(v.id)
                      ? "bg-danger-strong"
                      : check(v)
                        ? "bg-warning"
                        : STATUS_DOT[v.status],
                  )}
                />
                <span className="font-medium">{v.code}</span>
                {v.vehicle_type !== "bike" ? (
                  <span className="text-ink-secondary num">· {T.battery(v.battery_pct)}</span>
                ) : null}
                {damage.has(v.id) ? (
                  <span className="ml-auto text-danger-strong">
                    {T.broken(damageKind(damage.get(v.id)?.category))}
                  </span>
                ) : (
                  <span className="ml-auto text-ink-secondary">
                    {check(v) ? T.check : VEHICLE_STATUS_TEXT[v.status]}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button asChild variant="ghost" size="md" className="mt-4 w-full">
        <Link to={`${ADMIN_PATHS.reports}?tab=van-hanh&bai=${station.id}`}>{T.toOps}</Link>
      </Button>
    </FloatingPanel>
  );
}
