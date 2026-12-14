// Luật nhỏ của luồng thuê xe phía app (story 4.8 đến 4.14): đọc nội dung QR quét được, nhịp hỏi
// lại lệnh xe, đồng hồ chuyến, dòng cách tính Cước. App không tự đếm 30 giây để quyết thất bại:
// chỉ server báo `failed`.
import type { components } from "@/api/schema";
import { formatFareBreakdown } from "./format";
import { qrTokenOf } from "./qr";
import { normalizeVehicleCode } from "./unlock";

export type FareOut = components["schemas"]["FareOut"];
export type CommandStatus = components["schemas"]["CommandStatus"];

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
