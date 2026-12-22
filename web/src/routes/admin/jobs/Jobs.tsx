// Việc cần làm (22/12, gộp màn Cảnh báo và Phiếu hỏng; FR-25, FR-26, FR-27, UC29, UC30, UC33). Mỗi việc
// một dòng, một nút tên đúng việc ngoài đời; hệ thống tự ghi sổ (nhận phiếu, bảo trì, đóng phiếu), bấm
// nhầm thì "Hoàn tác". Việc gấp nhất đứng đầu và mang nút tô đầy duy nhất. Tab "Đã xong" là bảng tra
// cứu có lọc theo loại và xe. `?phieu=` mở chi tiết một phiếu hỏng, `?kiem=` mở phiếu kiểm của một xe.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { SHELL_TEXT } from "@/copy/admin";
import { JOBS_TEXT as T } from "@/copy/jobs";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ageMinutes } from "../alerts/alertData";
import { ReportPage } from "../damage/DamageReports";
import { span } from "../fleet/monitorData";
import { useFleet, usePermissions } from "../queries";
import { AdminToolbar } from "../shell";
import {
  FilterSelect,
  ListBody,
  ListCard,
  ListEmpty,
  ListFilters,
  ListPager,
  tdClass,
  thClass,
} from "../ui";
import { CheckSlip } from "./CheckSlip";
import { JobButton } from "./JobButton";
import { JobSay } from "./JobSay";
import {
  carPath,
  DONE_KINDS,
  type DoneJob,
  doneKindText,
  doneText,
  isMine,
  isWaiting,
  type Job,
  type JobFilter,
  jobPath,
  jobText,
  mapPath,
  needsHand,
  readFilter,
  reportPath,
  writeFilter,
} from "./jobData";
import { useDoneJobs, useJobs } from "./queries";
import { useFrom } from "./useFrom";

/** Tuổi việc chạy theo phút dù dữ liệu không đổi. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

/** Liên kết phủ kín dòng: bấm đâu cũng mở, bàn phím chỉ dừng một lần. */
const ROW_LINK =
  "text-ink no-underline after:absolute after:inset-0 after:content-[''] focus-visible:underline";

export function Jobs() {
  const [params, setParams] = useSearchParams();
  const report = params.get("phieu");
  const check = params.get("kiem");
  const jobs = useJobs(!report);
  if (report) return <ReportPage id={report} />;
  if (check) return <CheckSlip vehicleId={check} />;
  const filter = readFilter(params);
  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <h1 className="sr-only">{T.screen}</h1>
      <AdminToolbar>
        <div className="rounded-nav bg-card p-1">
          <FilterChips
            selected="ring"
            label={T.show}
            value={filter.done ? "done" : "open"}
            onValueChange={(v) =>
              setParams(writeFilter({ done: v === "done", kind: "", vehicle: "", page: 1 }), {
                replace: true,
              })
            }
            options={[
              { value: "open", label: T.open, count: jobs.data?.length },
              { value: "done", label: T.done },
            ]}
            className="flex-nowrap gap-1"
          />
        </div>
      </AdminToolbar>
      {filter.done ? <Done filter={filter} /> : <Open jobs={jobs} />}
    </>
  );
}

function Open({ jobs }: { jobs: ReturnType<typeof useJobs> }) {
  const now = useNow();
  const me = usePermissions().data?.user_id ?? null;
  // Dòng vừa bấm sáng lên một nhịp ở chỗ mới, để mắt theo được nó chạy xuống "Bạn đang làm".
  const [flash, setFlash] = useState<string | null>(null);
  if (!jobs.data)
    return (
      <ListCard>
        {jobs.isError ? (
          <LoadError text={T.loadError} retry={SHELL_TEXT.retry} onRetry={() => jobs.refetch()} />
        ) : (
          <ListSkeleton label={T.loading} rows={5} />
        )}
      </ListCard>
    );
  const todo = [...jobs.data.filter((j) => j.todo), ...jobs.data.filter(isWaiting)];
  const mine = jobs.data.filter((j) => isMine(j, me));
  const others = jobs.data.filter((j) => !needsHand(j) && !isMine(j, me));
  const row = (j: Job, primary: boolean) => (
    <JobRow
      key={`${j.key}:${j.todo}`}
      job={j}
      me={me}
      now={now}
      primary={primary}
      flash={flash === j.key}
      onDone={() => setFlash(j.key)}
    />
  );
  return (
    <ListCard className="overflow-y-auto">
      <h2 className="m-0 mb-5 font-display-type text-display-sm text-ink uppercase leading-[1.04] num">
        {todo.length || !mine.length ? T.lead(todo.length) : T.mineLead(mine.length)}
      </h2>
      {todo.length ? (
        <ul className="m-0 list-none p-0">{todo.map((j, i) => row(j, i === 0))}</ul>
      ) : null}
      {mine.length ? (
        // Khối nền riêng: mở trang là thấy ngay việc mình đang cầm.
        <section
          aria-label={T.mine}
          className={cn("-mx-3 rounded-lg bg-mist px-3 pb-1", todo.length ? "mt-8 pt-5" : "pt-1")}
        >
          {todo.length ? (
            <h3 className="m-0 mb-3 font-semibold text-ink text-title-dialog num">
              {T.mine} <span className="text-ink-secondary">{mine.length}</span>
            </h3>
          ) : null}
          <ul className="m-0 list-none p-0 [&>li:first-child]:border-t-0 [&_li]:hover:before:bg-line/60">
            {mine.map((j) => row(j, false))}
          </ul>
        </section>
      ) : null}
      {others.length ? (
        <>
          <h3 className="m-0 mt-8 mb-3 font-semibold text-ink text-title-dialog num">
            {T.others} <span className="text-ink-secondary">{others.length}</span>
          </h3>
          <ul className="m-0 list-none p-0">{others.map((j) => row(j, false))}</ul>
        </>
      ) : null}
    </ListCard>
  );
}

function JobRow({
  job,
  me,
  now,
  primary,
  flash,
  onDone,
}: {
  job: Job;
  me: string | null;
  now: number;
  primary: boolean;
  flash: boolean;
  onDone: () => void;
}) {
  const t = jobText(job, me, now);
  const from = useFrom();
  return (
    <li
      className={cn(
        "relative isolate grid min-h-[76px] grid-cols-[76px_minmax(0,1fr)_168px_20px] items-center gap-5 border-line border-t py-3",
        // Nền khi rê chuột rộng hơn dòng một chút, đường kẻ vẫn thẳng mép với tiêu đề.
        "before:absolute before:inset-x-[-12px] before:inset-y-0 before:-z-[1] before:rounded-sm before:content-[''] hover:before:bg-mist",
        flash && "motion-safe:before:animate-[job-flash_1.6s_ease-out]",
      )}
    >
      <span className="font-semibold text-ink text-title-dialog num">{job.vehicle_code}</span>
      <div className="min-w-0">
        <Link
          to={jobPath(job)}
          state={from}
          aria-label={T.rowName(job.vehicle_code, [t.what, t.hot].filter(Boolean).join(" "))}
          className={cn(ROW_LINK, "font-semibold text-body-lg num")}
        >
          <JobSay t={t} size="sm" />
        </Link>
        <p className="m-0 mt-0.5 text-body-md text-ink-secondary num">
          {t.meta.join(" · ")}
          {t.late ? (
            <>
              {" · "}
              <span className="text-danger-strong">{t.late}</span>
            </>
          ) : null}
        </p>
      </div>
      <JobButton job={job} primary={primary} className="relative z-[1]" onDone={onDone} />
      <Icon name="chev" size={18} className="col-start-4 text-ink-tertiary" />
    </li>
  );
}

/** Hôm nay chỉ giờ, ngày khác kèm ngày. */
function stamp(at: string): string {
  return formatDate(new Date()) === formatDate(at)
    ? formatTime(at)
    : `${formatTime(at)} ${formatDate(at).slice(0, 5)}`;
}

function Done({ filter }: { filter: JobFilter }) {
  const [, setParams] = useSearchParams();
  const list = useDoneJobs(filter);
  const fleet = useFleet();
  const vehicles = useMemo(
    () =>
      [...(fleet.data?.vehicles ?? [])].sort((a, b) =>
        a.code.localeCompare(b.code, "vi", { numeric: true }),
      ),
    [fleet.data],
  );
  const update = (patch: Partial<JobFilter>) =>
    setParams(writeFilter({ ...filter, page: 1, ...patch }), { replace: true });
  const filtered = !!(filter.kind || filter.vehicle);
  const data = list.data;
  const clear = filtered ? (
    <Button variant="text" size="md" onClick={() => update({ kind: "", vehicle: "" })}>
      {T.clear}
    </Button>
  ) : null;
  return (
    <ListCard>
      <ListFilters count={filtered && data ? T.results(data.total) : null}>
        <FilterSelect
          label={T.kind}
          value={filter.kind}
          all={T.allKinds}
          options={DONE_KINDS.map((k) => ({ value: k, label: doneKindText(k) }))}
          onChange={(v) => update({ kind: v as JobFilter["kind"] })}
        />
        <FilterSelect
          label={T.vehicle}
          value={filter.vehicle}
          all={T.allVehicles}
          options={vehicles.map((v) => ({ value: v.id, label: v.code }))}
          onChange={(v) => update({ vehicle: v })}
        />
        {clear}
      </ListFilters>
      <ListBody
        dim={list.isPlaceholderData}
        skeleton={!data && !list.isError ? 5 : undefined}
        head={
          <>
            <th className={thClass}>{T.col.vehicle}</th>
            <th className={thClass}>{T.col.what}</th>
            <th className={thClass}>{T.col.opened}</th>
            <th className={thClass}>{T.col.took}</th>
            <th className={thClass}>{T.col.assignee}</th>
            <td className="border-line border-b" />
          </>
        }
        empty={
          list.isError && !data ? (
            <LoadError
              compact
              className="items-center"
              text={T.loadError}
              retry={SHELL_TEXT.retry}
              onRetry={() => list.refetch()}
            />
          ) : data && data.items.length === 0 ? (
            <ListEmpty text={filtered ? T.emptyFilter : T.emptyDone} action={clear} />
          ) : null
        }
      >
        {data?.items.map((d) => (
          <DoneRow key={`${d.kind}:${d.id}`} d={d} />
        ))}
      </ListBody>
      <ListPager
        page={filter.page}
        pages={data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1}
        onPage={(page) => update({ page })}
      />
    </ListCard>
  );
}

function DoneRow({ d }: { d: DoneJob }) {
  const from = useFrom();
  return (
    <tr className="relative h-11 hover:bg-mist">
      <td className={cn(tdClass, "whitespace-nowrap")}>
        <Link
          to={
            d.kind === "damage"
              ? reportPath(d.id)
              : d.kind === "inspection"
                ? carPath(d.vehicle_id)
                : mapPath(d.vehicle_id)
          }
          state={from}
          className={cn(ROW_LINK, "font-semibold num")}
        >
          {d.vehicle_code}
        </Link>
      </td>
      <td className={cn(tdClass, "w-2/5")}>{doneText(d)}</td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>{stamp(d.opened_at)}</td>
      <td className={cn(tdClass, "whitespace-nowrap font-semibold num")}>
        {span(ageMinutes(d.opened_at, Date.parse(d.closed_at)))}
      </td>
      <td className={cn(tdClass, "whitespace-nowrap")}>{d.assignee_name}</td>
      <td className={cn(tdClass, "w-8")}>
        <Icon name="chev" size={16} className="text-ink-tertiary" />
      </td>
    </tr>
  );
}
