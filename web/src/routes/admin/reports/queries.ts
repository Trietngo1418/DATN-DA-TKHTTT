// Truy vấn màn Báo cáo thống kê: vận hành (kỳ này và kỳ trước), dự báo theo Bãi, doanh thu, tệp Excel.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";
import { REPORT_PERIODS, type ReportPeriod } from "@/copy/reports";
import { VEHICLE_TYPES } from "@/lib/vehicleDot";
import type { DateRange } from "./reportData";

export type CampusCode = components["schemas"]["CampusCode"];
export type VehicleType = components["schemas"]["VehicleType"];
export const CAMPUS_CODES: readonly CampusCode[] = ["N", "A", "B"];

export type ReportFilters = {
  period: ReportPeriod;
  campus: CampusCode | null;
  type: VehicleType | null;
};

/** Bộ lọc nằm trên URL (`?ky=7&co-so=N&loai=e_bike`) để chép link và để tab sau dùng lại. */
export function useReportFilters(): [ReportFilters, (next: Partial<ReportFilters>) => void] {
  const [sp, setSp] = useSearchParams();
  const ky = sp.get("ky");
  const cs = sp.get("co-so");
  const loai = sp.get("loai");
  const filters: ReportFilters = {
    period: (REPORT_PERIODS as readonly string[]).includes(ky ?? "") ? (ky as ReportPeriod) : "7",
    campus: (CAMPUS_CODES as readonly string[]).includes(cs ?? "") ? (cs as CampusCode) : null,
    type: (VEHICLE_TYPES as readonly string[]).includes(loai ?? "") ? (loai as VehicleType) : null,
  };
  const set = (next: Partial<ReportFilters>) => {
    const f = { ...filters, ...next };
    setSp(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set("ky", f.period);
        if (f.campus) p.set("co-so", f.campus);
        else p.delete("co-so");
        if (f.type) p.set("loai", f.type);
        else p.delete("loai");
        return p;
      },
      { replace: true },
    );
  };
  return [filters, set];
}

export function useOperations(range: DateRange, f: ReportFilters) {
  return useQuery({
    queryKey: ["staff", "reports", "operations", range, f.campus, f.type],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/reports/operations", {
          params: {
            query: {
              start: range.start,
              end: range.end,
              campus: f.campus ?? undefined,
              vehicle_type: f.type ?? undefined,
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useForecasts(enabled = true) {
  return useQuery({
    queryKey: ["staff", "forecasts", "all"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/forecasts")),
    staleTime: 10 * 60_000,
    enabled,
  });
}

export function useRevenue(range: DateRange, type: VehicleType | null) {
  return useQuery({
    queryKey: ["staff", "reports", "revenue", range, type],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/reports/revenue", {
          params: {
            query: { start: range.start, end: range.end, vehicle_type: type ?? undefined },
          },
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/** Tải tệp Excel của kỳ rồi lưu bằng thẻ <a download>. */
export async function downloadRevenueXlsx(
  range: DateRange,
  type: VehicleType | null,
): Promise<void> {
  const { data, error, response } = await api.GET("/api/v1/staff/reports/revenue.xlsx", {
    params: { query: { start: range.start, end: range.end, vehicle_type: type ?? undefined } },
    parseAs: "blob",
  });
  if (error || !data) throw new Error(`xlsx ${response.status}`);
  const cd = response.headers.get("Content-Disposition") ?? "";
  const name = /filename="([^"]+)"/.exec(cd)?.[1] ?? `doanh-thu-${range.start}-${range.end}.xlsx`;
  const url = URL.createObjectURL(data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
