// Khối "Trước cao điểm" dưới dải số (story 12.1; nghiên cứu KPI 14/12/2026 mục 4.4): khung cao điểm
// kế tiếp của Cơ sở đang xem và còn bao lâu; bãi thiếu nhiều nhất thành số lớn, kèm bãi cùng Cơ sở
// dư xe để lấy; tối đa hai bãi thiếu khác ở dòng dưới; đủ xe thì một câu yên tâm. Số xe sẵn sàng lấy
// từ ảnh chụp đội xe đang sống, dự báo từ `/staff/forecasts`. Bấm bãi mở panel bãi.
import { useMemo } from "react";
import { MONITOR_TEXT as T } from "@/copy/admin";
import { cn } from "@/lib/utils";
import type { CampusKey } from "@/map/campuses";
import { useForecasts } from "../reports/queries";
import { usePerms } from "../shell";
import type { StaffVehicle } from "./fleetData";
import { DotLine, LeadFigure, OverlayCard } from "./MonitorStrip";
import { peakView } from "./peakData";

const ROW =
  "flex w-full cursor-pointer items-start gap-2.5 rounded-md px-1 py-1.5 text-left text-body-lg text-ink hover:bg-mist";

export function PeakBlock({
  campus,
  vehicles,
  onPickStation,
}: {
  campus: CampusKey;
  vehicles: readonly StaffVehicle[];
  onPickStation: (id: string, campus: CampusKey) => void;
}) {
  const perms = usePerms();
  const forecasts = useForecasts(perms.has("forecast.view"));
  const availableAt = useMemo(() => {
    const out = new Map<string, number>();
    for (const v of vehicles)
      if (v.station_id && v.status === "available")
        out.set(v.station_id, (out.get(v.station_id) ?? 0) + 1);
    return out;
  }, [vehicles]);
  const stations = forecasts.data?.stations;
  const view = useMemo(
    () =>
      stations && vehicles.length
        ? peakView(stations, campus, (id) => availableAt.get(id) ?? 0, Date.now())
        : null,
    [stations, campus, availableAt, vehicles.length],
  );
  if (!view) return null;
  const [worst, ...more] = view.short;

  return (
    <OverlayCard title={T.peakTitle(view.slot, view.left, view.tomorrow)}>
      {worst ? (
        <>
          <button
            type="button"
            className={cn(ROW, "-mx-1 flex-col gap-2 py-1")}
            onClick={() => onPickStation(worst.stationId, campus)}
          >
            <LeadFigure text={T.peakFigure(worst.gap)} tone="warn" />
            <span className="text-body-lg text-ink">
              {view.donor
                ? T.peakDonor(worst.station, view.donor.station, view.donor.spare)
                : T.peakNoDonor(worst.station)}
            </span>
          </button>
          {more.length ? (
            <ul className="m-0 mt-2 flex list-none flex-col border-line border-t p-0 pt-1.5">
              {more.slice(0, 2).map((s) => (
                <li key={s.stationId}>
                  <button
                    type="button"
                    className={ROW}
                    onClick={() => onPickStation(s.stationId, campus)}
                  >
                    <DotLine tone="warn">{T.peakMore(s.station, s.gap)}</DotLine>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="m-0 text-body-lg text-ink">{T.peakCalm}</p>
      )}
    </OverlayCard>
  );
}
