// Truy vấn Điểm lái bên quản trị (quyền `driving_score.view`): một Chuyến
// (`GET /staff/trips/{id}/driving`) và trung bình 10 Chuyến gần nhất của một Người thuê
// (`GET /staff/renters/{id}/driving-score`).
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";

export const drivingKeys = {
  trip: (id: string) => ["staff", "driving", "trip", id] as const,
  renter: (id: string) => ["staff", "driving", "renter", id] as const,
};

/** Chuyến đang chạy thì hỏi lại để thấy lần trừ điểm mới; đã đóng thì điểm không đổi nữa (AD-18). */
const LIVE_POLL_MS = 10_000;

export function useTripDriving(tripId: string, enabled = true) {
  return useQuery({
    queryKey: drivingKeys.trip(tripId),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/trips/{trip_id}/driving", {
          params: { path: { trip_id: tripId } },
        }),
      ),
    enabled,
    refetchInterval: (q) => (q.state.data && !q.state.data.ended ? LIVE_POLL_MS : false),
  });
}

export function useRenterDriving(renterId: string, enabled = true) {
  return useQuery({
    queryKey: drivingKeys.renter(renterId),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/renters/{renter_id}/driving-score", {
          params: { path: { renter_id: renterId } },
        }),
      ),
    enabled,
  });
}
