// Hook cho "Khiếu nại và báo hỏng" của Người thuê (FR-21, FR-54): gửi khiếu nại Cước một Chuyến,
// danh sách khiếu nại và Báo hỏng của mình, một mục. Schema `/me/*` không có trường AI hay nội bộ.
import { type QueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./client";
import type { components } from "./schema";

export type CaseOut = components["schemas"]["CaseOut"];
export type ComplaintOut = components["schemas"]["ComplaintOut"];
export type CaseKind = CaseOut["kind"];

export const caseKeys = {
  all: ["me", "cases"] as const,
  one: (kind: CaseKind, id: string) => ["me", "cases", kind, id] as const,
};

/** Khiếu nại và Báo hỏng của tôi, mới nhất trước. */
export function useCases(enabled = true) {
  return useQuery({
    queryKey: caseKeys.all,
    queryFn: () => unwrap(api.GET("/api/v1/me/cases")),
    enabled,
    staleTime: 10_000,
  });
}

/** Một khiếu nại hoặc Báo hỏng của tôi (mục của người khác: 403). */
export function useCase(kind: CaseKind, id: string) {
  return useQuery({
    queryKey: caseKeys.one(kind, id),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/me/cases/{kind}/{case_id}", {
          params: { path: { kind, case_id: id } },
        }),
      ),
    retry: false,
  });
}

/** Gửi khiếu nại Cước một Chuyến đã kết thúc. */
export function useSubmitComplaint(qc: QueryClient) {
  return useMutation({
    mutationFn: (body: { trip_id: string; content: string; amount: number }) =>
      unwrap(api.POST("/api/v1/me/complaints", { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: caseKeys.all }),
  });
}
