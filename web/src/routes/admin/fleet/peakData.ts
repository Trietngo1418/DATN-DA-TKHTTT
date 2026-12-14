// Khối "Trước cao điểm" trên bản đồ đội xe (story 12.1; nghiên cứu KPI 14/12/2026 mục 4.4): khung
// cao điểm kế tiếp của Cơ sở đang xem, còn bao lâu, bãi nào sẽ thiếu bao nhiêu xe so với số xe sẵn
// sàng lúc này, và bãi cùng Cơ sở dư xe nhất lúc đó để lấy xe. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { hourLabel } from "@/copy/reports";
import type { CampusKey } from "@/map/campuses";
import {
  type Donor,
  donorAtPeak,
  peakSlotHour,
  slotsAtHour,
  vehiclesNeeded,
  vnDate,
} from "../reports/reportData";
import { span } from "./monitorData";

type StationForecast = components["schemas"]["StationForecastOut"];

export type PeakShort = { stationId: string; station: string; gap: number };
export type PeakView = {
  /** "15h–18h". */
  slot: string;
  /** Thời gian còn lại tới đầu khung: "2 giờ 10". */
  left: string;
  /** Khung rơi vào ngày khác hôm nay (giờ Việt Nam). */
  tomorrow: boolean;
  /** Bãi sẽ thiếu, thiếu nhiều trước. */
  short: PeakShort[];
  /** Bãi cùng Cơ sở dư xe nhất lúc đó, cho bãi thiếu nhiều nhất. */
  donor: Donor | null;
};

/** Khung cao điểm chưa bắt đầu gần nhất của Cơ sở; null khi chưa có dự báo. */
export function peakView(
  forecasts: readonly StationForecast[],
  campus: CampusKey,
  availableOf: (stationId: string) => number,
  now: number,
): PeakView | null {
  const stations = forecasts.filter((s) => s.campus === campus);
  const hour = peakSlotHour(stations);
  if (hour === null) return null;
  const start = stations
    .flatMap((s) => slotsAtHour(s.slots, hour))
    .map((s) => s.slot_start)
    .filter((t) => Date.parse(t) > now)
    .sort()[0];
  if (!start) return null;
  const short: PeakShort[] = [];
  for (const st of stations) {
    const slot = st.slots.find((s) => s.slot_start === start);
    if (!slot) continue;
    const gap = vehiclesNeeded(slot.predicted_rentals) - availableOf(st.station_id);
    if (gap > 0) short.push({ stationId: st.station_id, station: st.name, gap });
  }
  short.sort((a, b) => b.gap - a.gap || a.station.localeCompare(b.station));
  const day = vnDate(start);
  return {
    slot: `${hourLabel(hour)}–${hourLabel(hour + 3)}`,
    left: span((Date.parse(start) - now) / 60_000),
    tomorrow: day !== vnDate(new Date(now)),
    short,
    donor: short[0] ? donorAtPeak(stations, hour, availableOf, day, short[0].stationId) : null,
  };
}
