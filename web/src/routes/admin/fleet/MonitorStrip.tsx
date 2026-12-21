// Mảnh dùng chung của khối việc nổi trên bản đồ đội xe (story 5.7, 12.1): bảng nổi, số lớn, dòng có
// chấm, lối tới chỗ xử lý. Audit 21/12: khối "Tình hình" gộp vào Hàng việc (F-01); K1 Xe dùng được,
// K2 Bãi hết xe và bãi sẽ thiếu ở cao điểm kế tiếp thành tối đa hai dòng có chấm dưới hàng việc
// (`useSituationLines`); số lớn duy nhất là số việc quá hạn. Số xe sẵn sàng ở bãi đếm từ ảnh chụp đội
// xe đang sống, dự báo từ `/staff/forecasts`.
import { type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";
import type { CampusKey } from "@/map/campuses";
import { ADMIN_PATHS } from "../nav";
import { useForecasts } from "../reports/queries";
import { usePerms } from "../shell";
import { tripPath } from "../trips/tripData";
import type { StaffVehicle } from "./fleetData";
import { type StripLine, stripView, type Target } from "./monitorData";
import { useMonitorStrip } from "./monitorQueries";
import { peakView, SITUATION_REST, situation } from "./peakData";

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

/** Dòng có chấm của K1, K2, cao điểm cho Cơ sở đang xem: đỏ trước vàng, tối đa hai dòng. */
export function useSituationLines(
  campus: CampusKey,
  vehicles: readonly StaffVehicle[],
): StripLine[] {
  const strip = useMonitorStrip();
  const perms = usePerms();
  const forecasts = useForecasts(perms.has("forecast.view"));
  const stations = forecasts.data?.stations;
  return useMemo(() => {
    if (!strip.data) return [];
    const now = Date.now();
    const lines = stripView(strip.data, campus, vehicles).lines;
    const available = new Map<string, number>();
    for (const v of vehicles)
      if (v.station_id && v.status === "available")
        available.set(v.station_id, (available.get(v.station_id) ?? 0) + 1);
    const peak =
      stations && vehicles.length
        ? peakView(stations, campus, (id) => available.get(id) ?? 0, now)
        : null;
    const { lead, rest } = situation(lines, peak, campus);
    return lead ? [lead, ...rest].slice(0, SITUATION_REST) : [];
  }, [strip.data, campus, vehicles, stations]);
}

export function SituationRow({ line, pick }: { line: StripLine; pick: Pickers }) {
  return (
    <ToTarget target={line.target} pick={pick}>
      <DotLine tone={line.tone}>{line.text}</DotLine>
    </ToTarget>
  );
}

/** Bấm tới chỗ xử lý: danh sách Xe, trang Chuyến, panel Xe hay bãi, hoặc đổi Cơ sở. */
export function ToTarget({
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
