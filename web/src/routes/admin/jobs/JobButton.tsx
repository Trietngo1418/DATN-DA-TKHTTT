// Nút của bước kế tiếp, dùng ở trang Việc cần làm, panel xe và trang phiếu hỏng: cùng tên, cùng tác dụng
// ở mọi nơi. Lỗi hiện ngay dưới nút. Không đủ quyền hoặc việc của người khác thì không có nút. "Đã sửa
// xong", "Cho thuê lại" trên việc người khác đang giữ thì hỏi lại, nói rõ tên người đó.
import { useState } from "react";
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { JOBS_TEXT as T } from "@/copy/jobs";
import { MAINTENANCE_BLOCK_TEXT } from "@/copy/vehiclePanel";
import { cn } from "@/lib/utils";
import { usePermissions } from "../queries";
import { usePerms } from "../shell";
import { canStep, type Job, otherHolders, stepLabel, waitsForTrip } from "./jobData";
import { type ReportEdit, stepError, useJobStep } from "./queries";

export function JobButton({
  job,
  primary = false,
  size = "md",
  className,
  edit,
  note,
  onDone,
}: {
  job: Job;
  primary?: boolean;
  size?: "md" | "lg";
  className?: string;
  /** Phần vừa sửa trên phiếu, ghi cùng bước. */
  edit?: ReportEdit;
  /** Kết quả của lần kiểm, ghi cùng bước. */
  note?: string;
  onDone?: () => void;
}) {
  const perms = usePerms();
  const me = usePermissions().data?.user_id ?? null;
  const step = useJobStep(onDone);
  const [asking, setAsking] = useState(false);
  if (!canStep(job, perms, me)) return null;
  // Lỗi chưa tới mức nặng thì xe trả xong mới đưa đi sửa được: nói luôn, không đưa nút bấm là lỗi.
  if (waitsForTrip(job, edit?.severity))
    return (
      <span className={cn("block text-body-md text-ink-secondary", className)}>
        {MAINTENANCE_BLOCK_TEXT.VEHICLE_IN_TRIP}
      </span>
    );
  const holders = otherHolders(job, me);
  return (
    <span className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Button
        variant={primary ? undefined : "ghost"}
        size={size}
        className="w-full"
        disabled={step.isPending}
        onClick={() => (holders.length ? setAsking(true) : step.mutate({ job, edit, note }))}
      >
        {stepLabel(job)}
      </Button>
      {step.isError ? (
        <span role="alert" className="text-body-md text-danger-strong">
          {stepError(step.error)}
        </span>
      ) : null}
      <Dialog
        open={asking && holders.length > 0}
        onOpenChange={setAsking}
        title={T.held.title(job.vehicle_code, holders.join(", "), job.checking)}
        description={job.checking ? T.held.releases : T.held.closes}
        actions={
          <>
            <Button
              disabled={step.isPending}
              onClick={() => {
                setAsking(false);
                step.mutate({ job, edit, note, takeover: true });
              }}
            >
              {stepLabel(job)}
            </Button>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              {T.held.stay}
            </Button>
          </>
        }
      />
    </span>
  );
}
