// Hook TanStack Query cho luồng thuê xe của Người thuê (story 4.8 đến 4.16): lệnh mở khóa, Chuyến
// đang chạy, lệnh khóa khi kết thúc, lịch sử Chuyến và đánh giá. Lệnh xe đang chờ thì hỏi lại theo
// `commandPollMs` (dày khi mất SSE); SSE tới thì màn tự làm mới ngay.
import { type QueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { type CommandStatus, commandPollMs, type UnlockTarget } from "@/lib/trip";
import { ApiError, api, unwrap } from "./client";
import { renterKeys } from "./renter";
import type { components } from "./schema";

export type CommandStateOut = components["schemas"]["CommandStateOut"];
export type CurrentTripOut = components["schemas"]["CurrentTripOut"];
export type TripOut = components["schemas"]["TripOut"];
export type RouteEstimateOut = components["schemas"]["RouteEstimateOut"];
export type HelmetCheckOut = components["schemas"]["HelmetCheckOut"];
export type ReturnPhotoOut = components["schemas"]["ReturnPhotoOut"];

export const TRIP_PAGE_SIZE = 20;

export const tripKeys = {
  unlock: (id: string) => ["me", "unlock", id] as const,
  end: (id: string) => ["me", "trip-end", id] as const,
  current: ["me", "trip", "current"] as const,
  drive: ["me", "trip", "drive"] as const,
  list: (page: number) => ["me", "trips", page] as const,
  one: (id: string) => ["me", "trips", "one", id] as const,
  track: (id: string) => ["me", "trips", "track", id] as const,
  // Dưới ["me", "trips"]: đóng Chuyến làm mới luôn Điểm lái và điểm trung bình.
  driving: (id: string) => ["me", "trips", "driving", id] as const,
  score: ["me", "trips", "driving-score"] as const,
};

/** Gửi lệnh mở khóa; server kiểm lại điều kiện (409 `UNLOCK_REFUSED` kèm lý do). */
export function useStartUnlock() {
  return useMutation({
    mutationFn: (
      body: UnlockTarget & {
        destination_station_id: string;
        helmet_check_id?: string | null;
      },
    ) => unwrap(api.POST("/api/v1/me/unlocks", { body })),
  });
}

/** Trạng thái lệnh mở khóa; `trip_id` có khi xe đã xác nhận mở. */
export function useUnlockCommand(id: string, streamOpen: boolean) {
  return useQuery({
    queryKey: tripKeys.unlock(id),
    queryFn: () =>
      unwrap(api.GET("/api/v1/me/unlocks/{command_id}", { params: { path: { command_id: id } } })),
    refetchInterval: (q) => commandPollMs(q.state.data?.status as CommandStatus, streamOpen),
    retry: false,
  });
}

async function currentTrip(): Promise<CurrentTripOut | null> {
  try {
    // openapi-typescript sinh `route` của lời đáp là number[][] (mất kiểu cặp kinh độ, vĩ độ).
    return (await unwrap(api.GET("/api/v1/me/trips/current"))) as CurrentTripOut;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/** Xe vừa mở: lấy Chuyến mới trước khi sang màn khác, để màn đó không thấy "không có chuyến" cũ. */
export const fetchCurrentTrip = (qc: QueryClient) =>
  qc.fetchQuery({ queryKey: tripKeys.current, queryFn: currentTrip, staleTime: 0 });

/** Chuyến đang mở của tôi; không có thì `null` (API trả 404 `TRIP_NOT_FOUND`). */
export function useCurrentTrip(enabled = true, refetchMs: number | false = false) {
  return useQuery({
    queryKey: tripKeys.current,
    queryFn: currentTrip,
    enabled,
    refetchInterval: refetchMs,
    staleTime: 0,
  });
}

const driveInfo = () => unwrap(api.GET("/api/v1/me/trips/current/drive"));

/** Lái xe của Chuyến đang mở trong cảnh 3D: ngưỡng, Điểm lái tạm tính. Xe đạp, xe thật thì lỗi 4xx. */
export function useDriveInfo(enabled: boolean, refetchMs: number | false = false) {
  return useQuery({
    queryKey: tripKeys.drive,
    queryFn: driveInfo,
    enabled,
    refetchInterval: refetchMs,
    staleTime: 0,
    retry: false,
  });
}

/** Xe vừa mở có tự lái được không (scooter giả lập đang ở Cơ sở N). Hỏi không được thì coi như không. */
export async function canDrive(qc: QueryClient): Promise<boolean> {
  try {
    const d = await qc.fetchQuery({ queryKey: tripKeys.drive, queryFn: driveInfo, retry: false });
    return d.in_area && !d.blocked;
  } catch {
    return false;
  }
}

/** Bấm "Kết thúc chuyến": server kiểm vị trí Xe (có thể mất tới 15 giây) rồi gửi lệnh khóa. */
export function useEndTrip() {
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/me/trips/current/end")),
  });
}

/** Chọn hoặc đổi Bãi điểm đến giữa Chuyến (km khi đó tính theo thực tế, FR-14). */
export function useChangeDestination(qc: QueryClient) {
  return useMutation({
    mutationFn: (stationId: string) =>
      unwrap(api.PUT("/api/v1/me/trips/current/destination", { body: { station_id: stationId } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: tripKeys.current }),
  });
}

/** Đường từ xe tới một Bãi để chỉ đường giữa Chuyến (hộp chưa trả xe, yêu cầu trả xe). Chỉ đọc:
 *  không đổi điểm đến nên km vẫn tính như cũ (audit 21/12). Đổi bãi thì hỏi lại. */
export function useGuideRoute(stationId: string | null) {
  return useQuery({
    queryKey: ["me", "trip", "guide", stationId] as const,
    queryFn: () =>
      unwrap(api.POST("/api/v1/me/trips/current/guide", { body: { station_id: stationId ?? "" } })),
    enabled: !!stationId,
    staleTime: 60_000,
  });
}

/** Trạng thái lệnh khóa của lần kết thúc chuyến. */
export function useTripEnd(id: string, streamOpen: boolean) {
  return useQuery({
    queryKey: tripKeys.end(id),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/me/trip-ends/{command_id}", { params: { path: { command_id: id } } }),
      ),
    refetchInterval: (q) => commandPollMs(q.state.data?.status as CommandStatus, streamOpen),
    retry: false,
  });
}

/** Chuyến đã đóng thì Ví và lịch sử đổi: làm mới cả hai. */
export function refreshAfterTrip(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: tripKeys.current });
  qc.invalidateQueries({ queryKey: ["me", "trips"] });
  qc.invalidateQueries({ queryKey: renterKeys.wallet });
}

/** Lịch sử Chuyến, mới nhất trước, theo trang. */
export function useTrips(page: number, enabled = true) {
  return useQuery({
    enabled,
    queryKey: tripKeys.list(page),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/me/trips", { params: { query: { page, page_size: TRIP_PAGE_SIZE } } }),
      ),
    placeholderData: (prev) => prev,
    staleTime: 10_000,
  });
}

/** Một Chuyến của tôi (màn kết thúc chuyến, chi tiết chuyến). */
export function useTrip(id: string) {
  return useQuery({
    queryKey: tripKeys.one(id),
    queryFn: () =>
      unwrap(api.GET("/api/v1/me/trips/{trip_id}", { params: { path: { trip_id: id } } })),
    retry: false,
  });
}

/** Tuyến gợi ý và Cước ước tính từ Xe tới một Bãi (NT-05); dịch vụ tìm đường lỗi thì `route` null. */
export function useRouteEstimate(code: string, stationId: string | null) {
  return useQuery({
    queryKey: ["me", "route-estimate", code, stationId] as const,
    queryFn: () =>
      unwrap(
        api.POST("/api/v1/me/route-estimates", {
          body: { vehicle_code: code, destination_station_id: stationId ?? "" },
        }),
      ),
    enabled: code !== "" && !!stationId,
    retry: false,
    staleTime: 60_000,
  });
}

/** Đường từ một Bãi tới các Bãi khác (công khai): quãng đường ở màn chọn nơi đến. */
export function useStationWays(stationId: string | null) {
  return useQuery({
    queryKey: ["public", "station-ways", stationId] as const,
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/public/stations/{station_id}/ways", {
          params: { path: { station_id: stationId ?? "" } },
        }),
      ) as Promise<components["schemas"]["StationWaysOut"]>,
    enabled: !!stationId,
    staleTime: 10 * 60_000,
    select: selectWays,
  });
}
const selectWays = (d: components["schemas"]["StationWaysOut"]) =>
  new Map(d.items.map((i) => [i.station_id, i]));

/** Lộ trình một Chuyến của tôi dựng từ bản tin của Xe (màn Chi tiết chuyến). */
export function useTripTrack(id: string, enabled = true) {
  return useQuery({
    queryKey: tripKeys.track(id),
    queryFn: () =>
      unwrap(api.GET("/api/v1/me/trips/{trip_id}/track", { params: { path: { trip_id: id } } })),
    enabled,
    retry: false,
    staleTime: 60_000,
  });
}

export type TripDrivingOut = components["schemas"]["TripDrivingOut"];

/** Điểm lái và từng lần trừ điểm (loại, giờ, vị trí, điểm bị trừ) của một Chuyến của mình. */
export function useTripDriving(id: string, enabled = true) {
  return useQuery({
    queryKey: tripKeys.driving(id),
    queryFn: () =>
      unwrap(api.GET("/api/v1/me/trips/{trip_id}/driving", { params: { path: { trip_id: id } } })),
    enabled,
    retry: false,
    staleTime: 60_000,
  });
}

/** Điểm lái trung bình 10 Chuyến gần nhất của mình (null khi chưa có Chuyến nào có điểm). */
export function useMyDrivingScore(enabled = true) {
  return useQuery({
    queryKey: tripKeys.score,
    queryFn: () => unwrap(api.GET("/api/v1/me/driving-score")),
    enabled,
    staleTime: 60_000,
  });
}

/** Đánh giá sao (1 đến 5) và lời nhắn tùy chọn cho Chuyến đã kết thúc. */
export function useRateTrip(qc: QueryClient, id: string) {
  return useMutation({
    mutationFn: (body: { rating: number; comment?: string | null }) =>
      unwrap(
        api.POST("/api/v1/me/trips/{trip_id}/rating", { params: { path: { trip_id: id } }, body }),
      ),
    onSuccess: (trip) => {
      qc.setQueryData(tripKeys.one(id), trip);
      qc.invalidateQueries({ queryKey: ["me", "trips"] });
    },
  });
}

/** Gửi Ảnh đội mũ (multipart) cho một Xe; AI chấm trong ≤ 10 giây, lượt đạt có hạn 5 phút. */
export function useHelmetCheck() {
  return useMutation({
    mutationFn: ({ code, file }: { code: string; file: File }) =>
      unwrap(
        api.POST("/api/v1/me/helmet-checks", {
          // Kiểu sinh ra coi tệp là chuỗi; thân thật là FormData dựng ở bodySerializer.
          body: { vehicle_code: code, file: "" },
          bodySerializer: () => {
            const form = new FormData();
            form.append("vehicle_code", code);
            form.append("file", file);
            return form;
          },
        }),
      ),
  });
}

/** Gửi Ảnh trả xe của Chuyến đang mở (tối đa 3 lần); `proceed` thì sang bước khóa. */
export function useReturnPhoto() {
  return useMutation({
    /** `virtual`: ảnh chụp trong cảnh 3D của màn lái, server chấm theo cách riêng. */
    mutationFn: ({ file, virtual = false }: { file: File; virtual?: boolean }) =>
      unwrap(
        api.POST("/api/v1/me/trips/current/return-photos", {
          body: { file: "", virtual },
          bodySerializer: () => {
            const form = new FormData();
            form.append("file", file);
            if (virtual) form.append("virtual", "true");
            return form;
          },
        }),
      ),
  });
}
