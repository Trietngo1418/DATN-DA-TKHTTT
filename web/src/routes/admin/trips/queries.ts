// Truy vấn trang Chuyến và bước xét vi phạm (một nút, có "Hoàn tác" trong 2 phút như Việc cần làm).
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";
import { TRIP_TEXT as T } from "@/copy/admin";
import { JOBS_TEXT } from "@/copy/jobs";
import { snacks, stepError } from "../jobs/queries";
import { filterQuery, TRIP_LIST_PAGE_SIZE, type TripDetail, type TripFilter } from "./tripData";

const LISTS = ["staff", "trips"] as const;
const POLL_MS = 30_000;
const LIVE_MS = 15_000;
/** Một lần hiện nhiều nhất từng này chuyến chờ xét (trần của API); xét bớt thì phần sau hiện ra. */
const PENDING_MAX = 50;

export const tripKey = (id: string) => ["staff", "trip", id] as const;

/** `keep`: đang mở chuyến khác thì giữ chuyến cũ (mờ đi) tới khi có dữ liệu mới, bản đồ khỏi dựng lại. */
export function useTrip(id: string, { keep = false }: { keep?: boolean } = {}) {
  return useQuery({
    queryKey: tripKey(id),
    queryFn: (): Promise<TripDetail> =>
      unwrap(api.GET("/api/v1/staff/trips/{trip_id}", { params: { path: { trip_id: id } } })),
    enabled: !!id,
    placeholderData: keep ? keepPreviousData : undefined,
    refetchInterval: (q) => (q.state.data && !q.state.data.ended_at ? LIVE_MS : false),
  });
}

export function useTripPhotos(id: string) {
  return useQuery({
    queryKey: [...tripKey(id), "photos"],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/trips/{trip_id}/photos", { params: { path: { trip_id: id } } }),
      ),
    enabled: !!id,
  });
}

export function useTripCounts(f: TripFilter, enabled: boolean) {
  const query = filterQuery(f);
  return useQuery({
    queryKey: [...LISTS, "counts", query],
    queryFn: () => unwrap(api.GET("/api/v1/staff/trips/counts", { params: { query } })),
    placeholderData: keepPreviousData,
    refetchInterval: POLL_MS,
    enabled,
  });
}

/** Chuyến chờ xét khớp bộ lọc, đứng riêng đầu trang. */
export function usePendingTrips(f: TripFilter, enabled: boolean) {
  const query = { ...filterQuery({ ...f, flag: "pending" }), page_size: PENDING_MAX };
  return useQuery({
    queryKey: [...LISTS, "pending", query],
    queryFn: () => unwrap(api.GET("/api/v1/staff/trips", { params: { query } })),
    placeholderData: keepPreviousData,
    refetchInterval: POLL_MS,
    enabled,
  });
}

export function useTripPages(f: TripFilter, enabled: boolean) {
  const query = { ...filterQuery(f), page_size: TRIP_LIST_PAGE_SIZE };
  return useInfiniteQuery({
    queryKey: [...LISTS, "pages", query],
    queryFn: ({ pageParam }) =>
      unwrap(api.GET("/api/v1/staff/trips", { params: { query: { ...query, page: pageParam } } })),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.page_size < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
    refetchInterval: POLL_MS,
    enabled,
  });
}

/**
 * Xác nhận hoặc bỏ cờ. `onDone` chạy ngay để mở chuyến kế tiếp. `onUndo` chạy lúc bấm "Hoàn tác" và trả
 * về việc làm khi đã lùi được, để biết trong lúc chờ người dùng có mở chuyến khác không.
 */
export function useReview(onDone: (t: TripDetail) => void, onUndo: (t: TripDetail) => () => void) {
  const qc = useQueryClient();
  const refresh = () =>
    Promise.all(
      [LISTS, ["staff", "trip"], ["staff", "renters"]].map((queryKey) =>
        qc.invalidateQueries({ queryKey }),
      ),
    );
  return useMutation({
    mutationFn: ({ trip, confirm }: { trip: TripDetail; confirm: boolean }) =>
      unwrap(
        api.POST("/api/v1/staff/trips/{trip_id}/violation-review", {
          params: { path: { trip_id: trip.id } },
          body: { confirm },
        }),
      ),
    onSuccess: ({ reviewed_at: since }, { trip, confirm }) => {
      const undo = async () => {
        if (!since) return;
        const back = onUndo(trip);
        try {
          await unwrap(
            api.POST("/api/v1/staff/trips/{trip_id}/violation-review/undo", {
              params: { path: { trip_id: trip.id } },
              body: { since },
            }),
          );
        } catch (e) {
          snacks.show({ title: stepError(e) });
          await refresh();
          return;
        }
        await refresh();
        back();
      };
      snacks.show({
        title: confirm
          ? T.did.confirmed(trip.renter_name ?? trip.renter_email)
          : T.did.dismissed(trip.vehicle_code),
        action: since ? { label: JOBS_TEXT.undo, onClick: () => void undo() } : undefined,
      });
      onDone(trip);
    },
    // Báo bằng thẻ nổi: người khác vừa xét thì danh sách tải lại và hai nút biến mất ngay.
    onError: (e) => snacks.show({ title: stepError(e) }),
    // Trả promise: hai nút còn khóa tới khi danh sách mới về, không bấm lặp sang chuyến kế tiếp.
    onSettled: refresh,
  });
}
