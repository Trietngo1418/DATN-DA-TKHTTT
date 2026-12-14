// Khối Tình hình, đầu cột panel bên trái màn giám sát (story 5.7: K1 Xe dùng được, K2 Bãi hết xe, việc
// quá hạn; story 12.1: bãi sẽ thiếu ở cao điểm kế tiếp). Luật trình bày 14/12/2026 và luật bố cục
// R7, R11.4: việc gấp nhất thành số lớn kèm một câu 16px; tối đa hai việc sau là dòng 16px có chấm dưới
// đường kẻ mảnh; số trong ngưỡng không ghi; không có gì thì một câu yên tâm. Mỗi việc bấm được tới chỗ
// xử lý. Số xe sẵn sàng ở bãi đếm từ ảnh chụp đội xe đang sống, dự báo từ `/staff/forecasts`.
import { type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { MONITOR_TEXT as T } from "@/copy/admin";
import { cn } from "@/lib/utils";
import type { CampusKey } from "@/map/campuses";
import { ADMIN_PATHS } from "../nav";
import { useForecasts } from "../reports/queries";
import { usePerms } from "../shell";
import { tripPath } from "../trips/tripData";
import type { StaffVehicle } from "./fleetData";
import { campusLabel, type StripLine, stripView, type Target } from "./monitorData";
import { useMonitorStrip, useWorkQueue } from "./monitorQueries";
import { peakView, situation } from "./peakData";

export type Pickers = {
  onPickVehicle: (id: string) => void;
  onPickStation: (id: string, campus: CampusKey) => void;
  onPickCampus: (campus: CampusKey) => void;
};

/** Bảng nổi trong cột panel của bản đồ: rộng cả cột, đệm 16, tiêu đề 16px đậm (không nhãn mono). */
export function OverlayCard({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "pointer-events-auto w-full shrink-0 rounded-xl bg-card p-4 text-ink",
        className,
      )}
    >
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 className="m-0 font-semibold text-body-lg text-ink">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** Số lớn của việc đầu: đỏ khi gấp, mực khi cần để ý. */
export function LeadFigure({ text, tone }: { text: string; tone: "alert" | "warn" }) {
  return (
    <span
      className={cn(
        "block font-display-type text-display-xs uppercase leading-none num",
        tone === "alert" ? "text-danger-strong" : "text-ink",
      )}
    >
      {text}
    </span>
  );
}

/** Dòng 16px có chấm. */
export function DotLine({ tone, children }: { tone: "alert" | "warn"; children: ReactNode }) {
  return (
    <>
      <span
        aria-hidden
        className={cn(
          "mt-1.5 size-2.5 shrink-0 rounded-full",
          tone === "alert" ? "bg-danger" : "bg-warning",
        )}
      />
      <span className="line-clamp-2 min-w-0 num">{children}</span>
    </>
  );
}

const ROW =
  "flex w-full items-start gap-2.5 rounded-md px-1 py-1.5 text-left text-body-md text-ink no-underline hover:bg-mist";

export function MonitorStrip({
  campus,
  vehicles,
  ...pick
}: {
  campus: CampusKey;
  /** Mọi Xe: nguyên nhân thiếu xe của Cơ sở đang xem, Cơ sở của từng việc quá hạn. */
  vehicles: readonly StaffVehicle[];
} & Pickers) {
  const strip = useMonitorStrip();
  const queue = useWorkQueue();
  const perms = usePerms();
  const forecasts = useForecasts(perms.has("forecast.view"));
  const stations = forecasts.data?.stations;
  const view = useMemo(() => {
    if (!strip.data) return null;
    const now = Date.now();
    const lines = stripView(strip.data, campus, vehicles, queue.data ?? [], now).lines;
    const available = new Map<string, number>();
    for (const v of vehicles)
      if (v.station_id && v.status === "available")
        available.set(v.station_id, (available.get(v.station_id) ?? 0) + 1);
    const peak =
      stations && vehicles.length
        ? peakView(stations, campus, (id) => available.get(id) ?? 0, now)
        : null;
    return situation(lines, peak, campus);
  }, [strip.data, campus, vehicles, queue.data, stations]);
  if (!view) return null;
  const { lead, rest } = view;

  return (
    <OverlayCard title={T.strip(campusLabel(campus))}>
      {lead ? (
        <>
          <ToTarget target={lead.target} pick={pick} className="-mx-1 flex-col gap-2 px-1 py-1">
            <LeadFigure text={lead.figure} tone={lead.tone} />
            <span className="text-body-lg text-ink num">{lead.lead}</span>
          </ToTarget>
          {rest.length ? (
            <ul className="m-0 mt-2 flex list-none flex-col border-line border-t p-0 pt-1.5">
              {rest.map((l) => (
                <li key={l.key}>
                  <Row line={l} pick={pick} />
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="m-0 text-body-lg text-ink">{view.calm}</p>
      )}
    </OverlayCard>
  );
}

function Row({ line, pick }: { line: StripLine; pick: Pickers }) {
  return (
    <ToTarget target={line.target} pick={pick}>
      <DotLine tone={line.tone}>{line.text}</DotLine>
    </ToTarget>
  );
}

/** Bấm tới chỗ xử lý: danh sách Xe, trang Chuyến, panel Xe hay bãi, hoặc đổi Cơ sở. */
function ToTarget({
  target: t,
  pick,
  className,
  children,
}: {
  target: Target;
  pick: Pickers;
  className?: string;
  children: ReactNode;
}) {
  const cls = cn(ROW, className);
  if (t.kind === "vehicles")
    return (
      <Link to={`${ADMIN_PATHS.vehicles}?trang-thai=${t.status}`} className={cls}>
        {children}
      </Link>
    );
  if (t.kind === "trip")
    return (
      <Link to={tripPath(t.id)} className={cls}>
        {children}
      </Link>
    );
  return (
    <button
      type="button"
      className={cn(cls, "cursor-pointer")}
      onClick={() =>
        t.kind === "vehicle"
          ? pick.onPickVehicle(t.id)
          : t.kind === "station"
            ? pick.onPickStation(t.id, t.campus)
            : pick.onPickCampus(t.campus)
      }
    >
      {children}
    </button>
  );
}
