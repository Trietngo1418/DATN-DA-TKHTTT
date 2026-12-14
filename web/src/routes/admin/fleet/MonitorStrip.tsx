// Dải số góc trên trái màn giám sát (story 5.7; K1 Xe dùng được, K2 Bãi hết xe, việc quá hạn). Chỉ
// dòng cần làm mới có chấm đỏ hay vàng, mỗi dòng bấm được tới chỗ xử lý; các số trong ngưỡng gom thành
// một dòng nhỏ không màu; không có gì thì một câu yên tâm.
import { useMemo } from "react";
import { Link } from "react-router";
import { FloatingPanel } from "@/components/FloatingPanel";
import { MONITOR_TEXT as T } from "@/copy/admin";
import { cn } from "@/lib/utils";
import type { CampusKey } from "@/map/campuses";
import { ADMIN_PATHS } from "../nav";
import { tripPath } from "../trips/tripData";
import type { StaffVehicle } from "./fleetData";
import { campusLabel, type StripLine, stripView } from "./monitorData";
import { useMonitorStrip, useWorkQueue } from "./monitorQueries";

const LINE =
  "flex w-full items-start gap-2.5 rounded-md px-1 py-1.5 text-left text-body-sm font-medium text-ink no-underline hover:bg-mist";

export function MonitorStrip({
  campus,
  vehicles,
  onPickVehicle,
  onPickStation,
  onPickCampus,
}: {
  campus: CampusKey;
  /** Mọi Xe: nguyên nhân thiếu xe của Cơ sở đang xem, Cơ sở của từng việc quá hạn. */
  vehicles: readonly StaffVehicle[];
  onPickVehicle: (id: string) => void;
  onPickStation: (id: string, campus: CampusKey) => void;
  onPickCampus: (campus: CampusKey) => void;
}) {
  const strip = useMonitorStrip();
  const queue = useWorkQueue();
  const view = useMemo(
    () =>
      strip.data ? stripView(strip.data, campus, vehicles, queue.data ?? [], Date.now()) : null,
    [strip.data, campus, vehicles, queue.data],
  );
  if (!view) return null;
  const normal = view.normal.join(" · ");

  return (
    <FloatingPanel title={T.strip(campusLabel(campus))} className="pointer-events-auto w-full">
      {view.lines.length > 0 ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {view.lines.map((l) => (
            <li key={l.key}>
              <Line
                line={l}
                onPickVehicle={onPickVehicle}
                onPickStation={onPickStation}
                onPickCampus={onPickCampus}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-1 text-body-md font-medium text-ink">{T.calm}</p>
      )}
      {normal ? (
        <p className="mt-1 px-1 text-help text-ink-tertiary num">
          {normal.charAt(0).toUpperCase() + normal.slice(1)}
        </p>
      ) : null}
    </FloatingPanel>
  );
}

function Line({
  line,
  onPickVehicle,
  onPickStation,
  onPickCampus,
}: {
  line: StripLine;
  onPickVehicle: (id: string) => void;
  onPickStation: (id: string, campus: CampusKey) => void;
  onPickCampus: (campus: CampusKey) => void;
}) {
  const body = (
    <>
      <span
        aria-hidden
        className={cn(
          "mt-1.5 size-2.5 shrink-0 rounded-full",
          line.tone === "alert" ? "bg-danger" : "bg-warning",
        )}
      />
      <span className="min-w-0 num">{line.text}</span>
    </>
  );
  const t = line.target;
  if (t.kind === "vehicles")
    return (
      <Link to={`${ADMIN_PATHS.vehicles}?trang-thai=${t.status}`} className={LINE}>
        {body}
      </Link>
    );
  if (t.kind === "trip")
    return (
      <Link to={tripPath(t.id)} className={LINE}>
        {body}
      </Link>
    );
  return (
    <button
      type="button"
      className={cn(LINE, "cursor-pointer")}
      onClick={() =>
        t.kind === "vehicle"
          ? onPickVehicle(t.id)
          : t.kind === "station"
            ? onPickStation(t.id, t.campus)
            : onPickCampus(t.campus)
      }
    >
      {body}
    </button>
  );
}
