// Truy vấn trang Người thuê: ba nhóm của danh sách, hồ sơ, giao dịch ví, và bước khóa hay mở tài khoản
// (một nút, bấm nhầm có "Hoàn tác" là gọi bước ngược lại).
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";
import { RENTER_TEXT as T, WALLET_TEXT } from "@/copy/admin";
import { JOBS_TEXT } from "@/copy/jobs";
import { formatMoney } from "@/lib/format";
import { snacks, stepError } from "../jobs/queries";
import {
  type AdjustKind,
  displayName,
  type RenterDetail,
  type RenterFilter,
  type RenterGroup,
  TXN_PAGE_SIZE,
} from "./renterData";

/** Hồ sơ nằm dưới cùng khóa: xét vi phạm ở trang Chuyến làm mới cả hai. */
const RENTERS = ["staff", "renters"] as const;
const POLL_MS = 30_000;
/** Người vi phạm nhiều lần hiện hết một lượt (trần của API); nhóm khác 20 người một lượt. */
const PAGE_SIZE: Record<RenterGroup, number> = {
  repeat: 50,
  rough: 50,
  locked: 20,
  other: 20,
};

const renterKey = (id: string) => [...RENTERS, "detail", id] as const;
const txnKey = (id: string) => ["staff", "renter-transactions", id] as const;

export function useRenterCounts() {
  return useQuery({
    queryKey: [...RENTERS, "counts"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/renters/counts")),
    refetchInterval: POLL_MS,
  });
}

export function useRenterPages(group: RenterGroup, f: RenterFilter, enabled: boolean) {
  const query = {
    group,
    q: f.q || undefined,
    renter_kind: f.kind || undefined,
    page_size: PAGE_SIZE[group],
  };
  return useInfiniteQuery({
    queryKey: [...RENTERS, "pages", query],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/api/v1/staff/renters", { params: { query: { ...query, page: pageParam } } }),
      ),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.page_size < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
    refetchInterval: POLL_MS,
    enabled,
  });
}

/** Đang mở người khác thì giữ hồ sơ cũ (mờ đi) tới khi có dữ liệu mới. */
export function useRenter(id: string) {
  return useQuery({
    queryKey: renterKey(id),
    queryFn: (): Promise<RenterDetail> =>
      unwrap(api.GET("/api/v1/staff/renters/{renter_id}", { params: { path: { renter_id: id } } })),
    enabled: !!id,
    placeholderData: keepPreviousData,
  });
}

function setLocked(id: string, lock: boolean): Promise<RenterDetail> {
  const params = { path: { renter_id: id } };
  return unwrap(
    lock
      ? api.POST("/api/v1/staff/renters/{renter_id}/lock", { params })
      : api.POST("/api/v1/staff/renters/{renter_id}/unlock", { params }),
  );
}

/**
 * Khóa hoặc mở tài khoản. `onDone` chạy ngay để mở người kế tiếp, `onListed` chạy khi danh sách mới đã
 * về. `onUndo` chạy lúc bấm "Hoàn tác" và trả về việc làm khi đã lùi được, để biết trong lúc chờ người
 * dùng có mở người khác không.
 */
export function useLock({
  onDone,
  onListed,
  onUndo,
}: {
  onDone: (r: RenterDetail) => void;
  onListed: (r: RenterDetail) => void;
  onUndo: (r: RenterDetail) => () => void;
}) {
  const qc = useQueryClient();
  const apply = async (id: string, lock: boolean) => {
    const next = await setLocked(id, lock);
    qc.setQueryData(renterKey(id), next);
  };
  const refresh = () => qc.invalidateQueries({ queryKey: RENTERS });
  return useMutation({
    mutationFn: ({ renter, lock }: { renter: RenterDetail; lock: boolean }) =>
      apply(renter.id, lock),
    onSuccess: (_, { renter, lock }) => {
      const undo = async () => {
        const back = onUndo(renter);
        try {
          await apply(renter.id, !lock);
        } catch (e) {
          snacks.show({ title: stepError(e) });
          await refresh();
          return;
        }
        await refresh();
        back();
      };
      const who = displayName(renter);
      snacks.show({
        title: lock ? T.did.locked(who) : T.did.unlocked(who),
        action: { label: JOBS_TEXT.undo, onClick: () => void undo() },
      });
      onDone(renter);
    },
    onError: (e) => snacks.show({ title: stepError(e) }),
    // Trả promise: nút còn khóa tới khi danh sách mới về, không bấm lặp sang người kế tiếp.
    onSettled: async (_, error, { renter }) => {
      await refresh();
      if (!error) onListed(renter);
    },
  });
}

/** Giao dịch ví, mới trước. Số dư hiện tại là "số dư sau" của giao dịch đầu tiên. */
export function useRenterTxns(id: string) {
  return useInfiniteQuery({
    queryKey: txnKey(id),
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/api/v1/staff/renters/{renter_id}/transactions", {
          params: {
            path: { renter_id: id },
            query: { page: pageParam, page_size: TXN_PAGE_SIZE },
          },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.page_size < last.total ? last.page + 1 : undefined,
  });
}

/** Nạp hoặc hoàn thủ công. Gửi lại cùng khóa thì máy chủ vẫn chỉ ghi một giao dịch. */
export const adjustKey = (id: string) => ["staff", "wallet-adjust", id] as const;

export function useAdjust(id: string, onDone: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: adjustKey(id),
    mutationFn: (body: {
      kind: AdjustKind;
      amount: number;
      reason: string;
      idempotency_key: string;
    }) =>
      unwrap(
        api.POST("/api/v1/staff/renters/{renter_id}/wallet-adjustments", {
          params: { path: { renter_id: id } },
          body,
        }),
      ),
    onSuccess: async (t) => {
      snacks.show({ title: WALLET_TEXT.done(WALLET_TEXT.kind[t.kind], formatMoney(t.amount)) });
      await qc.invalidateQueries({ queryKey: txnKey(id) });
      onDone();
    },
  });
}
