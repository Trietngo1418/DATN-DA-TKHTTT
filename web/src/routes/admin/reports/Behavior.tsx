// Tab nhóm người thuê của Báo cáo thống kê (QT-25, story 12.5, FR-51; chỉ Quản trị viên). Theo
// nghiên cứu KPI 14/12/2026 mục 4.3: câu kết luận so tỉ trọng doanh thu với tỉ trọng người; biểu đồ
// tỉ trọng người, chuyến, doanh thu của từng nhóm; mỗi nhóm một câu "là ai" và một việc nên làm (bảng
// giá, nhắc, bãi xe). Chỉ số tổng hợp, không tên hay mã người thuê; nhóm dưới 5 người là "Khác".
// Lọc loại người thuê, Loại xe; đổi tên nhóm và chạy lại ngay trên tab.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { StatusChip } from "@/components/StatusChip";
import { RENTER_KIND_TEXT } from "@/copy/account";
import { BEHAVIOR_TEXT as B } from "@/copy/behavior";
import { cn } from "@/lib/utils";
import { adminErrorText } from "../forms";
import { HeroBlock, heroButtonClass } from "../hero";
import { ADMIN_PATHS } from "../nav";
import { useRerun } from "../risk/queries";
import { Card, inputClass, PillSelect } from "../ui";
import {
  behaviorHero,
  type CentroidOf,
  type Group,
  type Behavior as Report,
  share,
  standoutLine,
  todoOf,
  todoText,
  whoText,
} from "./behaviorData";
import { Headline } from "./Headline";
import { useReportFilters } from "./queries";
import { ReportsFrame } from "./Reports";
import { shortDay, vnDate } from "./reportData";

type RenterKind = "student" | "staff";
const KINDS: readonly RenterKind[] = ["student", "staff"];

const behaviorKeys = {
  all: ["staff", "reports", "behavior"] as const,
  report: (kind: RenterKind | null, type: string | null) =>
    ["staff", "reports", "behavior", "report", kind, type] as const,
  clusters: ["staff", "reports", "behavior", "clusters"] as const,
};

const SERIES = [
  { key: "renter_share", label: B.series.renters, bar: "bg-line" },
  { key: "trip_share", label: B.series.trips, bar: "bg-ink-tertiary" },
  { key: "revenue_share", label: B.series.revenue, bar: "bg-chart-1" },
] as const;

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
        <>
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
          <Button
            variant="ghost"
            size="md"
            className="ml-auto"
            disabled={rerun.running}
            onClick={rerun.start}
          >
            {rerun.running ? B.rerunning : B.rerun}
          </Button>
          {rerun.failed ? (
            <p className="w-full text-body-sm text-danger-strong">{B.rerunFailed}</p>
          ) : null}
        </>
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
      </Card>,
    );

  const hero = behaviorHero(r, centroidOf);
  return frame(
    <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-12 content-start gap-4 overflow-y-auto pb-2">
      {r.trips ? (
        // Khối đen trọn hàng (luật R1): tab này không có thẻ tóm tắt nào đáng đứng cạnh. Việc của
        // các nhóm khác đã có ở thẻ "Việc nên làm" bên dưới nên khối đen không nhắc lại.
        <HeroBlock
          className="col-span-12 min-h-0"
          figure={hero.figure}
          title={hero.title}
          line={hero.line}
          tone={hero.pays ? "warn" : "calm"}
          figureClass={hero.pays ? "text-display-lg" : "text-display-md"}
          action={
            hero.pays ? (
              <Link to={ADMIN_PATHS.tariffs} className={heroButtonClass}>
                {B.openTariffs}
              </Link>
            ) : null
          }
        />
      ) : (
        <Card className="col-span-12 flex min-h-60 items-center justify-center">
          <p className="m-0 font-semibold text-ink text-title-dialog">{B.noTrips}</p>
        </Card>
      )}
      {r.trips ? (
        <>
          {/* Hàng B: bằng chứng và việc nên làm ngang hàng nhau, chia 6/6, cùng cao. */}
          <ShareChart r={r} />
          <Groups r={r} centroidOf={centroidOf} suggestedOf={suggestedOf} />
        </>
      ) : null}
    </div>,
  );
}

function ShareChart({ r }: { r: Report }) {
  return (
    <Card className="col-span-6 min-w-0">
      <Headline>{standoutLine(r)}</Headline>
      <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 pb-4">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2 text-body-md text-ink-secondary">
            <span aria-hidden className={cn("h-2.5 w-4 rounded-xs", s.bar)} />
            {s.label}
          </li>
        ))}
      </ul>
      <ul className="m-0 flex list-none flex-col gap-5 p-0">
        {r.groups.map((g) => (
          <li key={g.cluster_id ?? "other"} className="flex flex-col gap-1">
            <div className="flex items-center gap-2 pb-1">
              <span className="font-semibold text-body-lg text-ink">{g.name ?? B.other}</span>
              {g.standout ? <StatusChip tone="warning">{B.standout}</StatusChip> : null}
            </div>
            {SERIES.map((s) => (
              <div key={s.key} className="grid grid-cols-[minmax(0,1fr)_44px] items-center gap-3">
                <span className="h-2.5 rounded-xs bg-mist">
                  <span
                    role="img"
                    aria-label={`${s.label} ${share(g[s.key])}`}
                    className={cn("block h-full rounded-xs", s.bar)}
                    style={{ width: `${Math.max(1, g[s.key] * 100)}%` }}
                  />
                </span>
                <span className="text-right text-body-md text-ink num">{share(g[s.key])}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Groups({
  r,
  centroidOf,
  suggestedOf,
}: {
  r: Report;
  centroidOf: CentroidOf;
  suggestedOf: (id: string | null) => string | null;
}) {
  const withTodo = r.groups.filter((g) => todoOf(g, centroidOf(g.cluster_id))).length;
  return (
    <Card className="col-span-6 min-w-0">
      <Headline>{withTodo ? B.groupsTitle(withTodo) : B.groupsNone}</Headline>
      <ol className="m-0 flex list-none flex-col p-0">
        {r.groups.map((g, i) => (
          <GroupRow
            key={g.cluster_id ?? "other"}
            g={g}
            first={i === 0}
            centroid={centroidOf(g.cluster_id)}
            suggested={suggestedOf(g.cluster_id)}
          />
        ))}
      </ol>
    </Card>
  );
}

function GroupRow({
  g,
  first,
  centroid,
  suggested,
}: {
  g: Group;
  first: boolean;
  centroid: Parameters<typeof whoText>[1];
  suggested: string | null;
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
    <li className={cn("flex flex-col gap-1.5 py-3", !first && "border-line border-t")}>
      {editing ? (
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
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold text-body-lg text-ink">{g.name ?? B.other}</span>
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
      )}
      <p className="text-body-md text-ink-secondary">{whoText(g, centroid)}</p>
      {todo ? (
        <p className="flex items-start gap-2 text-body-md text-ink">
          <StatusChip className="mt-0.5">{B.todo[todo.kind]}</StatusChip>
          <span className="min-w-0">
            {todoText(todo)}
            {todo.kind === "tariff" ? (
              <>
                {" "}
                <Link
                  to={ADMIN_PATHS.tariffs}
                  className="whitespace-nowrap text-ink underline decoration-1 underline-offset-4"
                >
                  {B.openTariffs}
                </Link>
              </>
            ) : null}
          </span>
        </p>
      ) : g.cluster_id ? (
        <p className="text-body-md text-ink-tertiary">{B.doNothing}</p>
      ) : null}
    </li>
  );
}
