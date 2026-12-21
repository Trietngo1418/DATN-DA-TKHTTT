// Luật nhỏ của luồng thuê xe phía app (story 4.8 đến 4.14): đọc nội dung QR quét được, nhịp hỏi
// lại lệnh xe, đồng hồ chuyến, dòng cách tính Cước. App không tự đếm 30 giây để quyết thất bại:
// chỉ server báo `failed`.
import type { components } from "@/api/schema";
import { formatFareBreakdown } from "./format";
import { qrTokenOf } from "./qr";
import { normalizeVehicleCode } from "./unlock";

export type FareOut = components["schemas"]["FareOut"];
export type CommandStatus = components["schemas"]["CommandStatus"];
type VehicleType = components["schemas"]["VehicleType"];

export type UnlockTarget = { qr_token: string } | { vehicle_code: string };

/** Nội dung QR in trên xe (`<PUBLIC_BASE_URL>/app/x/<qr_token>`) hoặc mã xe; QR lạ thì null. */
export function parseScanned(text: string): UnlockTarget | null {
  const raw = text.trim();
  if (raw === "") return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const token = qrTokenOf(url.pathname.replace(/^\/app\//, ""));
    return token ? { qr_token: token } : null;
  } catch {
    // Không phải URL: có thể là mã xe in trên nhãn.
  }
  const code = normalizeVehicleCode(raw);
  return code ? { vehicle_code: code } : null;
}

/** Hỏi lại lệnh đang chờ: mất luồng SSE thì mỗi giây (AC 4.9); còn luồng thì thưa hơn để phòng
 *  sự kiện lỡ. Lệnh đã xong thì thôi. */
export function commandPollMs(
  status: CommandStatus | undefined,
  streamOpen: boolean,
): number | false {
  if (status !== undefined && status !== "pending") return false;
  return streamOpen ? 3_000 : 1_000;
}

/** Lệnh quá hạn (`deadline_at`) thêm chừng này mà vẫn `pending` thì coi như bộ xử lý lệnh đang kẹt:
 *  màn chờ hiện lối ra. App vẫn không tự kết luận thất bại, chỉ cho người dùng rời màn. */
export const COMMAND_STUCK_GRACE_MS = 10_000;

/** Còn bao nhiêu mili giây nữa thì lệnh coi là kẹt (≤ 0 là đã kẹt); mốc hỏng thì không bao giờ kẹt. */
export function commandStuckInMs(deadlineAt: string | undefined, now: number): number {
  const t = deadlineAt ? Date.parse(deadlineAt) : Number.NaN;
  if (!Number.isFinite(t)) return Number.POSITIVE_INFINITY;
  return t + COMMAND_STUCK_GRACE_MS - now;
}

/** Đồng hồ chuyến từ số giây server gửi: "01:12", quá một giờ thì "1:01:12". */
export function formatTripClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(rest).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Thời lượng trên màn chuyến (C-09): giờ:phút "0:20", "1:05". Không in giây để khỏi lẫn với giờ
 *  trong ngày kiểu "20:14". */
export function formatTripDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, "0")}`;
}

/** Nút "Xong" của màn Kết thúc chuyến: đã chấm sao mà chưa gửi và còn mạng thì gửi trước rồi rời
 *  màn (gửi xong hay lỗi đều rời, xem `onSettled`). Mất mạng, chưa chấm sao, hoặc đang gửi dở mà
 *  bấm lần nữa thì rời màn ngay: không bao giờ giữ người thuê lại vì đánh giá. */
export function doneAction(s: {
  unsentStars: number;
  online: boolean;
  sending: boolean;
}): "send" | "leave" {
  return s.unsentStars > 0 && s.online && !s.sending ? "send" : "leave";
}

/** Dòng cách tính Cước bằng tiền từ `FareOut` của server. */
export function fareBreakdown(f: FareOut): string {
  return formatFareBreakdown({
    unlockFee: f.unlock_fee,
    minuteFee: f.minute_fee,
    minutes: f.minutes,
    distanceFee: f.distance_fee,
    meters: f.billed_m,
  });
}

/** Mã lỗi kết thúc chuyến tại chỗ không trả xe được, kèm bãi gần nhất (hộp thoại NT-11). */
export type NotHere = {
  kind: "outside" | "no_parking";
  stationName: string | null;
  distanceM: number | null;
};

export function notHereOf(code: string, details: unknown): NotHere | null {
  if (code !== "OUTSIDE_STATION" && code !== "IN_NO_PARKING_ZONE") return null;
  const d = (details ?? {}) as Record<string, unknown>;
  const near = (code === "IN_NO_PARKING_ZONE" ? (d.nearest_parkable_station ?? {}) : d) as Record<
    string,
    unknown
  >;
  const name = typeof near.station_name === "string" ? near.station_name : null;
  const dist =
    typeof near.distance_m === "number" && Number.isFinite(near.distance_m)
      ? near.distance_m
      : null;
  return {
    kind: code === "OUTSIDE_STATION" ? "outside" : "no_parking",
    stationName: name,
    distanceM: dist,
  };
}

export type CurrentTrip = components["schemas"]["CurrentTripOut"];
export type StationSpot = components["schemas"]["StationSpotOut"];

/** Làm mới Chuyến đang chạy: mất SSE thì theo nhịp bản tin xe (10 giây); còn SSE thì mỗi sự kiện
 *  `trips.trip_updated` đã làm mới, chỉ hỏi thưa để phòng lỡ. */
export function tripPollMs(streamOpen: boolean): number {
  return streamOpen ? 30_000 : 10_000;
}

/** Nhãn tuyến: có Tuyến gợi ý thì "Đúng tuyến" hay "Lệch tuyến"; không có tuyến thì không nhãn. */
export function routeTag(t: Pick<CurrentTrip, "route" | "off_route">): "on" | "off" | null {
  if (t.off_route) return "off";
  return t.route && t.route.length > 1 ? "on" : null;
}

/** Vì sao km tính theo thực tế (FR-14): lệch tuyến hoặc chọn, đổi điểm đến giữa chuyến. */
export function distanceBasis(
  t: Pick<CurrentTrip, "off_route" | "destination_changed" | "destination_station_id">,
): "off_route" | "changed" | null {
  if (t.off_route) return "off_route";
  if (t.destination_changed && t.destination_station_id) return "changed";
  return null;
}

/** Kiểm trước khi mở màn trả xe: xe chưa vào bãi thì hộp thoại bãi gần nhất. Chưa có vị trí thì để
 *  server quyết (trả `LOCATION_STALE` nếu cần). */
export function notHereBefore(station: StationSpot | null | undefined): NotHere | null {
  if (!station || station.inside) return null;
  return { kind: "outside", stationName: station.station_name, distanceM: station.distance_m };
}

/** Bãi để chỉ đường trong hộp thoại NT-11: id lấy từ chi tiết lỗi hoặc từ Bãi gần nhất. */
export function guideStationId(code: string, details: unknown): string | null {
  const d = (details ?? {}) as Record<string, unknown>;
  const near = (code === "IN_NO_PARKING_ZONE" ? (d.nearest_parkable_station ?? {}) : d) as Record<
    string,
    unknown
  >;
  return typeof near.station_id === "string" ? near.station_id : null;
}

/** Nửa cạnh nhỏ nhất của khung lộ trình (độ, ~28 m): chuyến đứng yên vẫn thấy được Bãi quanh xe. */
const MIN_HALF_SPAN = 0.00025;

/** Khung bao lộ trình [[tây, nam], [đông, bắc]] để bản đồ Chi tiết chuyến đặt vừa; trống thì null. */
export function trackBounds(
  line: readonly (readonly [number, number])[],
): [[number, number], [number, number]] | null {
  if (line.length === 0) return null;
  const xs = line.map((p) => p[0]);
  const ys = line.map((p) => p[1]);
  const pad = (lo: number, hi: number): [number, number] => {
    const mid = (lo + hi) / 2;
    const half = Math.max((hi - lo) / 2, MIN_HALF_SPAN);
    return [mid - half, mid + half];
  };
  const [w, e] = pad(Math.min(...xs), Math.max(...xs));
  const [s, n] = pad(Math.min(...ys), Math.max(...ys));
  return [
    [w, s],
    [e, n],
  ];
}

/** Số giây của Chuyến đã kết thúc (để hiện đồng hồ chuyến); chưa kết thúc thì null. */
export function tripSeconds(t: { started_at: string; ended_at: string | null }): number | null {
  if (!t.ended_at) return null;
  return Math.max(0, (new Date(t.ended_at).getTime() - new Date(t.started_at).getTime()) / 1000);
}

export type StationOption = {
  id: string;
  name: string;
  campus: string;
  lon?: number;
  lat?: number;
};

/** Các Bãi điểm đến cho một Xe (NT-05): bỏ Bãi xe đang đỗ; scooter điện chỉ chạy trong khuôn viên
 *  nên chỉ còn Bãi cùng Cơ sở (Cơ sở của Bãi xe đang đỗ, xe không ở Bãi nào thì Cơ sở của Bãi gần
 *  xe nhất); xe đạp điện, xe đạp đi được sang Cơ sở khác. Biết vị trí xe thì xếp theo khoảng cách,
 *  không thì Bãi cùng Cơ sở lên trước, giữ thứ tự tên trong mỗi nhóm. Server cũng từ chối Bãi
 *  ngoài luật (`DESTINATION_NOT_ALLOWED`). */
export function destinationOptions(
  stations: readonly StationOption[],
  fromStationId: string | null,
  vehicle: { vehicleType?: VehicleType; at?: readonly [number, number] | null } = {},
): StationOption[] {
  const at = vehicle.at ?? null;
  const dist = (s: StationOption) =>
    at && s.lon != null && s.lat != null ? metersBetween(at, [s.lon, s.lat]) : null;
  const from =
    stations.find((s) => s.id === fromStationId) ??
    (at
      ? [...stations]
          .filter((s) => dist(s) != null)
          .sort((a, b) => (dist(a) ?? 0) - (dist(b) ?? 0))[0]
      : undefined);
  let rest = stations.filter((s) => s.id !== fromStationId);
  if (vehicle.vehicleType === "e_scooter" && from) {
    rest = rest.filter((s) => s.campus === from.campus);
    // Cơ sở chỉ có một bãi (A, B): đi rồi trả về đúng bãi đang đỗ.
    if (rest.length === 0) return [from];
  }
  if (at && rest.every((s) => dist(s) != null))
    return [...rest].sort((a, b) => (dist(a) ?? 0) - (dist(b) ?? 0));
  if (!from) return rest;
  return [
    ...rest.filter((s) => s.campus === from.campus),
    ...rest.filter((s) => s.campus !== from.campus),
  ];
}

/** Phút đi dự kiến của Tuyến gợi ý, làm tròn lên, ít nhất 1 phút. */
export function routeMinutes(durationS: number): number {
  return Math.max(1, Math.ceil(durationS / 60));
}

/** Pin có thể không đủ tới điểm đến (story 11.3, FR-11): quãng còn đi được ngắn hơn đường còn lại.
 *  Thiếu một trong hai số (xe đạp, chưa có đường) thì không nhắc. */
export function rangeShort(
  rangeM: number | null | undefined,
  routeM: number | null | undefined,
): boolean {
  return rangeM != null && routeM != null && routeM > rangeM;
}

const EARTH_M = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Khoảng cách mặt đất giữa hai điểm [lon, lat] (mét). */
export function metersBetween(a: readonly [number, number], b: readonly [number, number]): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Đường còn lại tới cuối Tuyến gợi ý khi Xe đang ở `at`: từ Xe tới đỉnh gần nhất của tuyến, rồi
 *  theo tuyến tới điểm cuối. Tuyến dưới hai điểm thì null. */
export function remainingAlong(
  line: readonly (readonly [number, number])[] | null | undefined,
  at: readonly [number, number] | null,
): number | null {
  if (!line || line.length < 2 || !at) return null;
  let nearest = 0;
  let best = Number.POSITIVE_INFINITY;
  line.forEach((p, i) => {
    const d = metersBetween(p, at);
    if (d < best) {
      best = d;
      nearest = i;
    }
  });
  let rest = best;
  for (let i = nearest; i < line.length - 1; i += 1) rest += metersBetween(line[i], line[i + 1]);
  return Math.round(rest);
}

export type StationStatus = { inside: boolean; name: string; distanceM: number | null };

/** Dòng trạng thái bãi của màn chuyến (audit 21/12, C-10): đã vào bãi nào, hoặc còn bao xa tới
 *  bãi đang chỉ đường, bãi điểm đến hay bãi gần nhất (theo thứ tự đó). Bãi đang chỉ đường chính là
 *  bãi gần nhất (thường gặp: bấm từ hộp "Chưa trả xe ở đây được") thì lấy cùng số khoảng cách server
 *  gửi như hộp đó, để hai chỗ không nói hai số khác nhau. */
export function stationStatus(
  station: StationSpot | null | undefined,
  guide: { id: string; name: string; leftM: number | null } | null,
  destination: { name: string | null | undefined; leftM: number | null },
): StationStatus | null {
  if (station?.inside) return { inside: true, name: station.station_name, distanceM: 0 };
  if (guide) {
    const sameAsNearest = station && station.station_id === guide.id;
    const left = sameAsNearest ? station.distance_m : guide.leftM;
    if (left !== null) return { inside: false, name: guide.name, distanceM: left };
  }
  if (destination.name && destination.leftM !== null) {
    return { inside: false, name: destination.name, distanceM: destination.leftM };
  }
  if (station) return { inside: false, name: station.station_name, distanceM: station.distance_m };
  return null;
}
