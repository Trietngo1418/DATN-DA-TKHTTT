// Phiếu kiểm (22/12): xe nhân viên tự đưa đi kiểm, chưa có báo hỏng nào. Trái là chiếc xe và chỗ hay
// hỏng để biết xem chỗ nào trước; phải là kết quả kiểm với đúng một nút: không hỏng thì cho thuê lại,
// có hỏng thì ghi phiếu sửa rồi mở luôn phiếu đó. Không có bảng riêng: phiếu là khoảng bảo trì đang mở.
import { type ReactNode, useId, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { SHELL_TEXT } from "@/copy/admin";
import {
  DAMAGE_CATEGORIES,
  DAMAGE_CATEGORY_TEXT,
  DAMAGE_SEVERITY_TEXT,
  DAMAGE_TEXT,
} from "@/copy/damage";
import { JOBS_TEXT as J, JOBS_TEXT } from "@/copy/jobs";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatTime } from "@/lib/format";
import type { DamageSeverity } from "../damage/damageData";
import { ADMIN_PATHS } from "../nav";
import { usePermissions } from "../queries";
import { CarSpots } from "../risk/CarSpots";
import { useFailureRisk } from "../risk/queries";
import { damageSpots } from "../risk/riskData";
import { AdminToolbar, usePerms } from "../shell";
import { Card, CardTitle, inputClass } from "../ui";
import { JobButton } from "./JobButton";
import { carPath, type Job, reportPath } from "./jobData";
import { snacks, stepError, useJobs, useReportFault } from "./queries";
import { useBack } from "./useFrom";

const T = JOBS_TEXT.slip;
type Category = (typeof DAMAGE_CATEGORIES)[number];
const LABEL = "font-medium text-body-md text-ink";

export function CheckSlip({ vehicleId }: { vehicleId: string }) {
  const jobs = useJobs();
  const back = useBack();
  const job = jobs.data?.find((j) => j.checking && j.vehicle_id === vehicleId);
  const title = job ? T.title(job.vehicle_code) : J.screen;
  return (
    <>
      <title>{SHELL_TEXT.title(title)}</title>
      <AdminToolbar title={title}>
        <Button variant="ghost" size="md" asChild>
          <Link to={back}>
            {back.startsWith(ADMIN_PATHS.jobs) ? DAMAGE_TEXT.back : DAMAGE_TEXT.goBack}
          </Link>
        </Button>
        {job && !back.includes(vehicleId) ? (
          <Button variant="ghost" size="md" asChild>
            <Link to={carPath(vehicleId)}>{DAMAGE_TEXT.openCar(job.vehicle_code)}</Link>
          </Button>
        ) : null}
      </AdminToolbar>
      {job ? (
        <div className="grid min-h-0 flex-1 grid-cols-12 items-start gap-4 overflow-y-auto">
          <Where job={job} />
          <Result key={job.vehicle_id} job={job} back={back} />
        </div>
      ) : (
        <Card>
          {jobs.isError && !jobs.data ? (
            <LoadError text={J.loadError} retry={SHELL_TEXT.retry} onRetry={() => jobs.refetch()} />
          ) : jobs.data ? (
            <p className="m-0 text-body-lg text-ink">{T.gone}</p>
          ) : (
            <ListSkeleton label={J.loading} rows={3} />
          )}
        </Card>
      )}
    </>
  );
}

function Where({ job }: { job: Job }) {
  const me = usePermissions().data?.user_id ?? null;
  const item = useFailureRisk().data?.items.find((i) => i.vehicle_id === job.vehicle_id);
  const spots = item ? damageSpots(item) : [];
  const who = job.assignee_id === me ? J.you : (job.assignee_name ?? J.staff);
  return (
    <Card className="col-span-7 min-w-0">
      <div className="mx-auto max-w-[440px]">
        <CarSpots type={job.vehicle_type} spots={spots} />
      </div>
      {item ? (
        <p className="m-0 mt-3 mb-4 text-center text-body-md text-ink-secondary">
          {spots.length ? T.spots : T.noSpots}
        </p>
      ) : null}
      <dl className="m-0 flex flex-col text-body-md">
        <Fact label={DAMAGE_TEXT.vehicle}>
          {job.vehicle_code} · {VEHICLE_TYPE_TEXT[job.vehicle_type].toLowerCase()}
        </Fact>
        <Fact label={T.lot}>{job.station_name ?? DAMAGE_TEXT.noStation}</Fact>
        <Fact label={T.sentBy}>{who}</Fact>
        <Fact label={T.since}>
          {formatTime(job.since)} {formatDate(job.since).slice(0, 5)}
        </Fact>
      </dl>
    </Card>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-line border-t py-2">
      <dt className="shrink-0 text-ink-secondary">{label}</dt>
      <dd className="m-0 min-w-0 text-right font-medium num">{children}</dd>
    </div>
  );
}

function Result({ job, back }: { job: Job; back: string }) {
  const navigate = useNavigate();
  const noteId = useId();
  const canFile = usePerms().has("damage.handle");
  const file = useReportFault(job.vehicle_id);
  const [result, setResult] = useState<"fine" | "fault">("fine");
  const [category, setCategory] = useState<Category | null>(null);
  const [severity, setSeverity] = useState<DamageSeverity | null>(null);
  const [note, setNote] = useState("");
  const submit = () => {
    if (!category || !severity) return;
    file.mutate(
      { category, severity, note },
      {
        onSuccess: ({ report_id }) => {
          snacks.show({ title: T.filed(job.vehicle_code) });
          void navigate(reportPath(report_id), { replace: true, state: { from: back } });
        },
      },
    );
  };
  return (
    <Card className="col-span-5 min-w-0">
      <CardTitle>{T.result}</CardTitle>
      <div className="flex flex-col gap-4">
        {canFile ? (
          <FilterChips
            selected="ring"
            label={T.result}
            value={result}
            onValueChange={(v) => setResult(v as "fine" | "fault")}
            options={[
              { value: "fine", label: T.fine },
              { value: "fault", label: T.fault },
            ]}
          />
        ) : null}
        {result === "fault" ? (
          <>
            <div className="flex flex-col gap-2">
              <span className={LABEL}>{DAMAGE_TEXT.category}</span>
              <FilterChips
                selected="ring"
                label={DAMAGE_TEXT.category}
                value={category ?? ""}
                onValueChange={(v) => setCategory(v as Category)}
                options={DAMAGE_CATEGORIES.map((c) => ({
                  value: c,
                  label: DAMAGE_CATEGORY_TEXT[c],
                }))}
              />
            </div>
            <div className="flex flex-col gap-2">
              <span className={LABEL}>{DAMAGE_TEXT.severity}</span>
              <FilterChips
                selected="ring"
                label={DAMAGE_TEXT.severity}
                value={severity ?? ""}
                onValueChange={(v) => setSeverity(v as DamageSeverity)}
                options={(["minor", "major"] as const).map((s) => ({
                  value: s,
                  label: DAMAGE_SEVERITY_TEXT[s],
                }))}
              />
            </div>
          </>
        ) : null}
        <div className="flex flex-col gap-2">
          <label htmlFor={noteId} className={LABEL}>
            {T.note}
          </label>
          <textarea
            id={noteId}
            rows={3}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={`${inputClass} min-h-20 resize-y py-2`}
          />
        </div>
        {result === "fine" ? (
          <JobButton
            job={job}
            primary
            size="lg"
            note={note.trim() || undefined}
            onDone={() => void navigate(back)}
          />
        ) : (
          <Button size="lg" disabled={file.isPending || !category || !severity} onClick={submit}>
            {T.file}
          </Button>
        )}
        {file.isError ? (
          <p role="alert" className="m-0 text-body-md text-danger-strong">
            {stepError(file.error)}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
