// Tab nhóm người thuê của Báo cáo thống kê (QT-25, story 12.5, FR-51; chỉ Quản trị viên). Làm lại
// 21/12/2026 theo hướng D1 "tiêu đề là kết luận" (`audit-ui-2026-12-21/report-redo/JUDGE.md`): câu to
// nói nhóm nào trả phần doanh thu lớn hơn hẳn phần người của mình; biểu đồ quả tạ phần người và phần
// doanh thu của mọi nhóm; khối "Nhóm do mô hình tự chia" cho thấy mô hình tách đúng các kiểu người thuê
// đã biết (vạch 80%); mỗi nhóm một dòng: số người, là ai, việc nên làm. Chỉ số tổng hợp, không tên hay
// mã người thuê; nhóm dưới 5 người gộp một dòng. Đổi tên nhóm và chạy lại ngay trên tab.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { RENTER_KIND_TEXT } from "@/copy/account";
import { BEHAVIOR_TEXT as B } from "@/copy/behavior";
import { capFirst, BEH_TEXT as H, lowFirst } from "@/copy/reportDecide";
import { formatDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText } from "../forms";
import { ADMIN_PATHS } from "../nav";
import { useRerun } from "../risk/queries";
import { Card, inputClass, PillSelect } from "../ui";
import {
  type Clusters,
  type Group,
  HEAD_RATIO,
  share,
  todoOf,
  todoText,
  whoText,
} from "./behaviorData";
import { ThresholdBars } from "./decisionCharts";
import { useReportFilters } from "./queries";
import { ReportsFrame } from "./Reports";
import { shortDay, vnDate } from "./reportData";
import { Lead, Num, OutlineLink, SectionHead, Sheet } from "./sheet";

type RenterKind = "student" | "staff";
const KINDS: readonly RenterKind[] = ["student", "staff"];

const behaviorKeys = {
  all: ["staff", "reports", "behavior"] as const,
  report: (kind: RenterKind | null, type: string | null) =>
    ["staff", "reports", "behavior", "report", kind, type] as const,
  clusters: ["staff", "reports", "behavior", "clusters"] as const,
};

export function Behavior() {
  const [filters, setFilters] = useReportFilters();
  const [sp, setSp] = useSearchParams();
  const rawKind = sp.get("nguoi-thue");
  const kind = KINDS.includes(rawKind as RenterKind) ? (rawKind as RenterKind) : null;

  const report = useQuery({
    queryKey: behaviorKeys.report(kind, filters.type),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/reports/behavior", {
          params: {
            query: {
              ...(kind ? { renter_kind: kind } : {}),
              ...(filters.type ? { vehicle_type: filters.type } : {}),
            },
          },
        }),
      ),
  });
  const clusters = useQuery({
    queryKey: behaviorKeys.clusters,
    queryFn: () => unwrap(api.GET("/api/v1/staff/behavior-clusters")),
  });
  const rerun = useRerun(
    "/api/v1/staff/behavior-clusters/runs",
    behaviorKeys.all,
    clusters.data?.running_run_id ?? null,
  );

  const r = report.data;
  const range =
    r?.data_start && r.data_end
      ? B.window(
          shortDay(vnDate(r.data_start)),
          shortDay(vnDate(new Date(Date.parse(r.data_end) - 1))),
        )
      : "";
  const centroidOf = (id: string | null) =>
    clusters.data?.groups.find((g) => g.id === id)?.centroid ?? null;
  const suggestedOf = (id: string | null) =>
    clusters.data?.groups.find((g) => g.id === id)?.suggested_name ?? null;

  const frame = (body: React.ReactNode) => (
    <ReportsFrame
      filters={filters}
      onFilters={setFilters}
      campusFilter={false}
      periodFilter={false}
      rangeText={range}
      extraFilters={
        <PillSelect<RenterKind | "all">
          label={B.renterKindLabel}
          value={kind ?? "all"}
          options={[
            { value: "all", label: B.allKinds },
            ...KINDS.map((k) => ({ value: k, label: RENTER_KIND_TEXT[k] })),
          ]}
          onChange={(v) => {
            const p = new URLSearchParams(sp);
            if (v === "all") p.delete("nguoi-thue");
            else p.set("nguoi-thue", v);
            setSp(p, { replace: true });
          }}
        />
      }
    >
      {body}
    </ReportsFrame>
  );

  if (report.isError && !r)
    return frame(
      <Card className="flex flex-col items-start gap-3">
        <p className="text-body-md text-ink">{B.failed}</p>
        <Button size="md" onClick={() => report.refetch()}>
          {B.retry}
        </Button>
      </Card>,
    );
  if (!r)
    return frame(
      <p role="status" className="text-body-md text-ink-secondary">
        {B.loading}
      </p>,
    );
  if (!r.run_id)
    return frame(
      <Card className="flex min-h-60 flex-col items-center justify-center gap-4 text-center">
        <p className="m-0 max-w-[48ch] text-pretty font-semibold text-ink text-title-dialog">
          {B.noRun}
        </p>
        <Button size="md" disabled={rerun.running} onClick={rerun.start}>
          {rerun.running ? B.rerunning : B.rerun}
        </Button>
        {rerun.failed ? (
          <p className="m-0 text-body-md text-danger-strong">{B.rerunFailed}</p>
        ) : null}
      </Card>,
    );

  const named = r.groups.filter((g) => g.cluster_id !== null && g.renter_share > 0);
  const top = named.reduce<Group | null>(
    (best, g) =>
      !best || g.revenue_share / g.renter_share > best.revenue_share / best.renter_share ? g : best,
    null,
  );
  const pays = !!top && top.revenue_share / top.renter_share >= HEAD_RATIO;
  const other = r.groups.find((g) => g.cluster_id === null);
  const maxShare = Math.max(0.01, ...named.flatMap((g) => [g.renter_share, g.revenue_share]));
  const c = clusters.data;
  return frame(
    <Sheet>
      {r.trips ? (
        <div className="flex flex-col gap-8">
          {pays && top ? (
            <>
              <Lead
                title={
                  <>
                    <Num>{H.people(top.renters)}</Num> {lowFirst(top.name ?? B.other)} {H.pays}{" "}
                    <Num tone="model">{share(top.revenue_share)}</Num> {H.revenue}
                  </>
                }
                line={H.lead(share(top.renter_share), `${formatDecimal(top.avg_distance_km)} km`)}
              />
              <div>
                <Button size="lg" asChild>
                  <Link to={ADMIN_PATHS.tariffs}>{B.openTariffs}</Link>
                </Button>
              </div>
            </>
          ) : (
            <Lead title={B.heroEven} />
          )}
        </div>
      ) : (
        <Lead title={B.noTrips} />
      )}
      {r.trips ? (
        // Mỗi nhóm đúng một dòng: ai, cần làm gì, và hai thanh cùng thang (phần người, phần doanh thu)
        // ngay cạnh, để không phải dò qua lại giữa một biểu đồ riêng và một danh sách riêng.
        <section className="flex flex-col">
          <SectionHead title={H.dumbTitle} />
          <ol className="m-0 list-none border-line border-t p-0" aria-label={H.dumbLabel}>
            {[...named]
              .sort((a, b) => b.revenue_share - a.revenue_share)
              .map((g) => (
                <GroupRow
                  key={g.cluster_id ?? "other"}
                  g={g}
                  centroid={centroidOf(g.cluster_id)}
                  suggested={suggestedOf(g.cluster_id)}
                  max={maxShare}
                  strong={pays && g === top}
                  // Nhóm đã có nút Mở bảng giá ở câu đầu trang thì dòng nhóm không lặp nút.
                  hideTariff={pays && g === top}
                />
              ))}
          </ol>
          {other && other.renters > 0 ? (
            <p className="m-0 pt-5 text-body-lg text-ink-secondary">
              {H.others(other.renters, share(other.revenue_share))}
            </p>
          ) : null}
        </section>
      ) : null}
      {r.trips && c ? <ModelPanel c={c} rerun={rerun} /> : null}
    </Sheet>,
  );
}

function ModelPanel({ c, rerun }: { c: Clusters; rerun: ReturnType<typeof useRerun> }) {
  const features = c.groups[0]?.centroid.length ?? 0;
  const checks = c.checks ?? [];
  const ok = checks.filter((x) => x.passed).length;
  const until = c.data_end ? shortDay(vnDate(new Date(Date.parse(c.data_end) - 1))) : null;
  const stale = c.data_end ? Date.now() - Date.parse(c.data_end) > 2 * 86_400_000 : false;
  return (
    <aside className="grid grid-cols-[minmax(0,1fr)_360px] gap-x-12 gap-y-4 border-line border-t pt-8">
      <div className="flex flex-col items-start gap-3">
        <h3 className="m-0 font-semibold text-body-lg text-ink">{H.modelTitle}</h3>
        <p className="m-0 text-body-md text-ink-secondary">{H.modelLine(c.renters, features)}</p>
        {until ? (
          <p className="m-0 flex items-center gap-2 text-body-md text-ink-secondary">
            <span
              aria-hidden
              className={cn(
                "size-2.5 rounded-full",
                stale ? "border-2 border-warning" : "bg-status-available",
              )}
            />
            {H.dataUntil(until)}
          </p>
        ) : null}
        <Button variant="ghost" size="md" disabled={rerun.running} onClick={rerun.start}>
          {rerun.running ? B.rerunning : B.rerun}
        </Button>
        {rerun.failed ? (
          <p className="m-0 text-body-md text-danger-strong">{B.rerunFailed}</p>
        ) : null}
      </div>
      {checks.length ? (
        <div className="flex flex-col gap-3">
          <p className="m-0 font-semibold text-body-md text-ink">
            {H.checksTitle(ok, checks.length)}
          </p>
          <ThresholdBars
            threshold={0.8}
            rows={checks.map((x) => ({
              label: x.name,
              value: x.share,
              text: share(x.share),
              ok: x.passed,
            }))}
          />
        </div>
      ) : null}
    </aside>
  );
}

function GroupRow({
  g,
  centroid,
  suggested,
  max,
  strong = false,
  hideTariff = false,
}: {
  g: Group;
  centroid: Parameters<typeof whoText>[1];
  suggested: string | null;
  /** Phần lớn nhất trong mọi nhóm: hai thanh của mọi dòng chung một thang. */
  max: number;
  strong?: boolean;
  hideTariff?: boolean;
}) {
  const todo = todoOf(g, centroid);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(g.name ?? "");
  const qc = useQueryClient();
  const rename = useMutation({
    mutationFn: (next: string | null) =>
      unwrap(
        api.PATCH("/api/v1/staff/behavior-clusters/{cluster_id}", {
          params: { path: { cluster_id: g.cluster_id ?? "" } },
          body: { name: next },
        }),
      ),
    onSuccess: () => {
      setEditing(false);
      qc.invalidateQueries({ queryKey: behaviorKeys.all });
    },
    // 404 hoặc 409 (nhóm của lần chạy cũ): tải lại để thấy nhóm mới.
    onError: () => qc.invalidateQueries({ queryKey: behaviorKeys.all }),
  });

  const nameRow: ReactNode = editing ? (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) rename.mutate(name.trim());
      }}
    >
      <label className="sr-only" htmlFor={`ten-${g.cluster_id}`}>
        {B.renameLabel}
      </label>
      <input
        id={`ten-${g.cluster_id}`}
        className={cn(inputClass, "max-w-[280px]")}
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
      />
      <Button type="submit" size="md" disabled={rename.isPending || !name.trim()}>
        {B.renameSave}
      </Button>
      <Button type="button" variant="text" size="md" onClick={() => setEditing(false)}>
        {B.renameCancel}
      </Button>
      {g.renamed && suggested ? (
        <Button type="button" variant="text" size="md" onClick={() => rename.mutate(null)}>
          {B.renameReset}
        </Button>
      ) : null}
      {rename.isError ? (
        <p role="alert" className="w-full text-body-sm text-danger-strong">
          {adminErrorText(rename.error)}
        </p>
      ) : null}
    </form>
  ) : (
    <div className="flex items-baseline gap-3">
      <span className="font-semibold text-ink text-title-page">{g.name ?? B.other}</span>
      {g.cluster_id ? (
        <Button
          variant="text"
          size="md"
          onClick={() => {
            setName(g.name ?? "");
            setEditing(true);
          }}
        >
          {B.rename}
        </Button>
      ) : null}
    </div>
  );
  return (
    <li className="grid grid-cols-[96px_minmax(0,1fr)_340px] items-start gap-x-10 border-line border-b py-6 last:border-b-0">
      <span className="flex flex-col">
        <span className="font-display font-semibold text-display-xs text-ink leading-none num">
          {g.renters}
        </span>
        <span className="pt-1 text-body-md text-ink-secondary">{H.peopleUnit}</span>
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        {nameRow}
        <p className="m-0 text-body-lg text-ink-secondary">
          {capFirst(whoText(g, centroid).replace(/^\d+ người, /, ""))}
        </p>
        {todo ? (
          <p className="m-0 text-body-lg text-ink">{todoText(todo)}</p>
        ) : (
          <p className="m-0 text-body-lg text-ink-tertiary">{B.doNothing}</p>
        )}
        {todo?.kind === "tariff" && !hideTariff ? (
          <span className="pt-2">
            <OutlineLink to={ADMIN_PATHS.tariffs}>{B.openTariffs}</OutlineLink>
          </span>
        ) : null}
      </div>
      <ShareBars people={g.renter_share} revenue={g.revenue_share} max={max} strong={strong} />
    </li>
  );
}

/** Hai thanh cùng thang: phần người (xám) trên, phần doanh thu (đậm) dưới. Thanh dưới dài hơn
 *  thanh trên nghĩa là nhóm trả nhiều hơn phần người của mình. */
function ShareBars({
  people,
  revenue,
  max,
  strong,
}: {
  people: number;
  revenue: number;
  max: number;
  strong: boolean;
}) {
  const w = (v: number) => `${Math.max(1, (v / max) * 100)}%`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_128px] items-center gap-x-3 gap-y-2 pt-1">
      <span className="block h-3">
        <span className="block h-full rounded-xs bg-ink-tertiary" style={{ width: w(people) }} />
      </span>
      <span className="text-body-md text-ink-secondary num">{H.dumbPeople(share(people))}</span>
      <span className="block h-3">
        <span
          className={cn("block h-full rounded-xs", strong ? "bg-chart-1" : "bg-ink")}
          style={{ width: w(revenue) }}
        />
      </span>
      <span className={cn("font-semibold text-body-md num", strong ? "text-chart-1" : "text-ink")}>
        {H.dumbRevenue(share(revenue))}
      </span>
    </div>
  );
}
