// Đọc và xử lý khiếu nại cước (FR-34). Mỗi trạng thái một danh sách; số khiếu nại đang chờ dùng chung cho
// chấm số ở thanh bên và đầu trang.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";
import { COMPLAINT_TEXT as T } from "@/copy/admin";
import { formatMoney } from "@/lib/format";
import { snacks } from "../jobs/queries";
import {
  type ComplaintCategory,
  type ComplaintStatus,
  renterLabel,
  type StaffComplaint,
} from "./complaintData";

const LISTS = ["staff", "complaints"] as const;
const detailKey = (id: string) => ["staff", "complaint", id] as const;

export function useComplaints(status: ComplaintStatus, enabled = true) {
  return useQuery({
    queryKey: [...LISTS, status],
    enabled,
    queryFn: () => unwrap(api.GET("/api/v1/staff/complaints", { params: { query: { status } } })),
    refetchInterval: status === "pending" ? 60_000 : false,
  });
}

export function usePendingComplaints(enabled: boolean): number {
  return useComplaints("pending", enabled).data?.length ?? 0;
}

export function useComplaint(id: string) {
  return useQuery({
    queryKey: detailKey(id),
    enabled: !!id,
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/complaints/{complaint_id}", {
          params: { path: { complaint_id: id } },
        }),
      ),
  });
}

/** Trả lời của lệnh sửa không kèm lộ trình: giữ lộ trình đã tải. */
function useStore() {
  const qc = useQueryClient();
  return (next: StaffComplaint) => {
    qc.setQueryData<StaffComplaint>(detailKey(next.id), (old) => ({
      ...next,
      track: old?.track ?? next.track,
    }));
    return qc.invalidateQueries({ queryKey: LISTS });
  };
}

export function useRecategorize(id: string) {
  const store = useStore();
  return useMutation({
    mutationFn: (category: ComplaintCategory) =>
      unwrap(
        api.PATCH("/api/v1/staff/complaints/{complaint_id}", {
          params: { path: { complaint_id: id } },
          body: { category },
        }),
      ),
    onSuccess: store,
  });
}

/** `refund` là 0 thì từ chối. */
export function useDecide(onDone: (c: StaffComplaint) => void) {
  const store = useStore();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, refund, note }: { id: string; refund: number; note: string }) =>
      unwrap(
        api.POST("/api/v1/staff/complaints/{complaint_id}/decision", {
          params: { path: { complaint_id: id } },
          body: { accept: refund > 0, refund_amount: refund, internal_note: note.trim() || null },
        }),
      ),
    onSuccess: async (c) => {
      snacks.show({
        title:
          c.status === "accepted"
            ? T.did.accepted(formatMoney(c.refund_amount ?? 0), renterLabel(c))
            : T.did.rejected(renterLabel(c)),
      });
      onDone(c);
      await store(c);
    },
    // Người khác vừa xử lý (409): tải lại để thấy kết quả thật.
    onError: (_e, { id }) => {
      void qc.invalidateQueries({ queryKey: detailKey(id) });
      void qc.invalidateQueries({ queryKey: LISTS });
    },
  });
}
