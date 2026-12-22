// Nút của bước kế tiếp, dùng ở trang Việc cần làm, panel xe và trang phiếu hỏng: cùng tên, cùng tác dụng
// ở mọi nơi. Lỗi hiện ngay dưới nút. Không đủ quyền hoặc việc của người khác thì không có nút.
import { Button } from "@/components/Button";
import { MAINTENANCE_BLOCK_TEXT } from "@/copy/vehiclePanel";
import { cn } from "@/lib/utils";
import { usePermissions } from "../queries";
import { usePerms } from "../shell";
import { canStep, type Job, stepLabel, waitsForTrip } from "./jobData";
import { type ReportEdit, stepError, useJobStep } from "./queries";

export function JobButton({
  job,
  primary = false,
  size = "md",
  className,
  edit,
  onDone,
}: {
  job: Job;
  primary?: boolean;
  size?: "md" | "lg";
  className?: string;
  /** Phần vừa sửa trên phiếu, ghi cùng bước. */
  edit?: ReportEdit;
  onDone?: () => void;
}) {
  const perms = usePerms();
  const me = usePermissions().data?.user_id ?? null;
  const step = useJobStep();
  if (!canStep(job, perms, me)) return null;
  // Lỗi chưa tới mức nặng thì xe trả xong mới đưa đi sửa được: nói luôn, không đưa nút bấm là lỗi.
  if (waitsForTrip(job, edit?.severity))
    return (
      <span className={cn("block text-body-md text-ink-secondary", className)}>
        {MAINTENANCE_BLOCK_TEXT.VEHICLE_IN_TRIP}
      </span>
    );
  return (
    <span className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Button
        variant={primary ? undefined : "ghost"}
        size={size}
        className="w-full"
        disabled={step.isPending}
        onClick={() => step.mutate({ job, edit }, { onSuccess: onDone })}
      >
        {stepLabel(job)}
      </Button>
      {step.isError ? (
        <span role="alert" className="text-body-md text-danger-strong">
          {stepError(step.error)}
        </span>
      ) : null}
    </span>
  );
}
