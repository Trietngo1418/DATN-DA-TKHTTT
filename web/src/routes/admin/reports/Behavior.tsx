// Tab nhóm người thuê của Báo cáo thống kê (QT-25, story 12.5, FR-51; chỉ Quản trị viên). Bản 21/12/2026
// tối (audit gọn chữ): câu to nói nhóm nào trả phần doanh thu lớn hơn hẳn phần người của mình; một bảng,
// mỗi nhóm một dòng: số người, chuyến mỗi tuần, km mỗi chuyến, hai thanh cùng thang (phần người, phần
// doanh thu) và việc nên làm; nhóm dưới 5 người là dòng nhạt cuối bảng. Dưới cùng một dải: mô hình
// tách đúng các kiểu người thuê cài sẵn chưa (vạch 80%), chạy lại. Chỉ số tổng hợp, không tên hay mã
// người thuê. Đổi tên nhóm hiện khi rê chuột hay đưa phím vào dòng, ô sửa mở thành dòng riêng bên dưới.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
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
import { Card, inputClass, PillSelect, tableClass, tdClass, thClass } from "../ui";
import { type Clusters, type Group, HEAD_RATIO, share, todoOf, type whoText } from "./behaviorData";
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
  const maxShare = Math.max(
    0.01,
    ...[...named, ...(other ? [other] : [])].flatMap((g) => [g.renter_share, g.revenue_share]),
  );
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
        <section className="flex flex-col">
          <SectionHead
            title={H.plainHead(
              r.groups.reduce((n, g) => n + g.renters, 0),
              named.length,
            )}
          />
          <div className="overflow-x-auto">
            <table className={tableClass} aria-label={H.dumbLabel}>
              <thead>
                <tr>
                  <th className={cn(thClass, "min-w-[168px]")}>{H.colGroup}</th>
                  <th className={cn(thClass, "text-right")}>{H.colPeople}</th>
                  <th
                    className={cn(
                      thClass,
                      "max-w-[90px] whitespace-normal text-right xl:max-w-none",
                    )}
                  >
                    {H.colTrips}
                  </th>
                  <th
                    className={cn(
                      thClass,
                      "max-w-[80px] whitespace-normal text-right xl:max-w-none",
                    )}
                  >
                    {H.colKm}
                  </th>
                  <th className={thClass}>
                    <span className="flex flex-col gap-1">
                      <span className="flex items-center gap-2">
                        <span aria-hidden className="size-2.5 rounded-xs bg-ink-tertiary" />
                        {H.legendPeople}
                      </span>
                      <span className="flex items-center gap-2">
                        <span aria-hidden className="size-2.5 rounded-xs bg-vehicle-teal" />
                        {H.legendRevenue}
                      </span>
                    </span>
                  </th>
                  <th className={cn(thClass, "min-w-[168px]")}>{H.colTodo}</th>
                </tr>
              </thead>
              <tbody>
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
                {other && other.renters > 0 ? (
                  <tr className="h-14 text-ink-secondary">
                    <td className={cn(tdClass, "text-body-lg")}>{H.otherRow}</td>
                    <td className={cn(tdClass, "text-right text-body-lg num")}>{other.renters}</td>
                    <td className={cn(tdClass, "text-right text-body-lg num")}>
                      {formatDecimal(other.trips_per_week)}
                    </td>
                    <td className={cn(tdClass, "text-right text-body-lg num")}>
                      {formatDecimal(other.avg_distance_km)}
                    </td>
                    <td className={tdClass}>
                      <ShareBars
                        people={other.renter_share}
                        revenue={other.revenue_share}
                        max={maxShare}
                        strong={false}
                      />
                    </td>
                    <td className={cn(tdClass, "text-ink-tertiary")}>—</td>
                  </tr>
                ) : null}
                {r.unassigned_renters > 0 ? (
                  <tr className="h-14 text-ink-secondary">
                    <td className={cn(tdClass, "text-body-lg")}>{H.fewRow}</td>
                    <td className={cn(tdClass, "text-right text-body-lg num")}>
                      {r.unassigned_renters}
                    </td>
                    <td colSpan={4} className={tdClass} />
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      {r.trips && c ? <ModelPanel c={c} rerun={rerun} /> : null}
    </Sheet>,
  );
}

/** Dải độ tin: mô hình tách đúng các kiểu người thuê cài sẵn chưa; bên phải chạy lại (dữ liệu cũ thì báo). */
function ModelPanel({ c, rerun }: { c: Clusters; rerun: ReturnType<typeof useRerun> }) {
  const checks = c.checks ?? [];
  const ok = checks.filter((x) => x.passed).length;
  const until = c.data_end ? shortDay(vnDate(new Date(Date.parse(c.data_end) - 1))) : null;
  const stale = c.data_end ? Date.now() - Date.parse(c.data_end) > 2 * 86_400_000 : false;
  return (
    <aside className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-12 gap-y-4 border-line border-t pt-8">
      <div className="flex max-w-[480px] flex-col gap-3">
        {checks.length ? (
          <>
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
          </>
        ) : null}
      </div>
      <div className="flex flex-col items-end gap-2">
        <span className="flex flex-wrap items-center justify-end gap-4">
          {stale && until ? (
            <span className="flex items-center gap-2 text-body-md text-ink-secondary">
              <span aria-hidden className="size-2.5 rounded-full border-2 border-warning" />
              {H.dataUntil(until)}
            </span>
          ) : null}
          <Button variant="ghost" size="md" disabled={rerun.running} onClick={rerun.start}>
            {rerun.running ? B.rerunning : B.rerun}
          </Button>
        </span>
        {rerun.failed ? (
          <p className="m-0 text-body-md text-danger-strong">{B.rerunFailed}</p>
        ) : null}
      </div>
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

  return (
    <Fragment>
      <tr className="group h-14">
        <td className={tdClass}>
          <span className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-semibold text-body-lg text-ink">{g.name ?? B.other}</span>
            {g.cluster_id && !editing ? (
              <Button
                variant="text"
                size="md"
                className="sr-only focus-visible:not-sr-only group-hover:not-sr-only"
                onClick={() => {
                  setName(g.name ?? "");
                  setEditing(true);
                }}
              >
                {B.rename}
              </Button>
            ) : null}
          </span>
        </td>
        <td className={cn(tdClass, "text-right font-semibold text-body-lg num")}>{g.renters}</td>
        <td className={cn(tdClass, "text-right text-body-lg num")}>
          {formatDecimal(g.trips_per_week)}
        </td>
        <td className={cn(tdClass, "text-right text-body-lg num")}>
          {formatDecimal(g.avg_distance_km)}
        </td>
        <td className={cn(tdClass, "w-[150px] xl:w-[240px]")}>
          <ShareBars people={g.renter_share} revenue={g.revenue_share} max={max} strong={strong} />
        </td>
        <td className={cn(tdClass, "max-w-[36ch]")}>
          {todo ? (
            <span className="flex flex-col items-start gap-2">
              <span className="text-body-md text-ink">{capFirst(todo.act)}</span>
              {todo.kind === "tariff" && !hideTariff ? (
                <OutlineLink to={ADMIN_PATHS.tariffs}>{B.openTariffs}</OutlineLink>
              ) : null}
            </span>
          ) : (
            <span className="text-ink-tertiary">—</span>
          )}
        </td>
      </tr>
      {editing ? (
        <tr>
          <td colSpan={6} className={tdClass}>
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
          </td>
        </tr>
      ) : null}
    </Fragment>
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
    <div className="grid grid-cols-[minmax(0,1fr)_48px] items-center gap-x-3 gap-y-1.5">
      <span className="block h-3">
        <span className="block h-full rounded-xs bg-ink-tertiary" style={{ width: w(people) }} />
      </span>
      <span className="text-body-md text-ink-secondary num">{share(people)}</span>
      <span className="block h-3">
        <span
          className={cn("block h-full rounded-xs", strong ? "bg-chart-1" : "bg-vehicle-teal")}
          style={{ width: w(revenue) }}
        />
      </span>
      <span className={cn("font-semibold text-body-md num", strong ? "text-chart-1" : "text-ink")}>
        {share(revenue)}
      </span>
    </div>
  );
}
