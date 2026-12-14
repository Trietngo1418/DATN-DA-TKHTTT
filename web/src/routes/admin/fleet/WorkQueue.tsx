// Hàng việc góc trên phải màn giám sát (story 5.7, K3): Cảnh báo chưa xử lý, Báo hỏng chưa xong, Cờ
// chờ xét của Cơ sở đang xem, theo thứ tự của API (việc gấp, quá hạn, rồi cũ trước). Mỗi dòng có tuổi
// và hạn ghi bằng phần còn lại hay phần trễ; bấm dòng mở panel Xe, Cờ thì mở trang Chuyến để xét.
// Ẩn khi panel Xe hay panel bãi đang mở (cùng góc); thu gọn được.
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { FloatingPanel } from "@/components/FloatingPanel";
import { Icon } from "@/components/Icon";
import { TaskRow } from "@/components/TaskRow";
import { MONITOR_TEXT as T } from "@/copy/admin";
import type { CampusKey } from "@/map/campuses";
import { ADMIN_PATHS } from "../nav";
import { tripPath } from "../trips/tripData";
import type { StaffVehicle } from "./fleetData";
import { campusLabel, splitByCampus, workChip, workDetail, workWhat } from "./monitorData";
import { useWorkQueue } from "./monitorQueries";

export function WorkQueue({
  campus,
  vehicles,
  onPickVehicle,
  onPickCampus,
}: {
  campus: CampusKey;
  /** Mọi Xe (mọi Cơ sở): Cơ sở và màu chấm của từng việc. */
  vehicles: readonly StaffVehicle[];
  onPickVehicle: (id: string) => void;
  onPickCampus: (c: CampusKey) => void;
}) {
  const queue = useWorkQueue();
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);
  const byId = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const campusOf = useMemo(() => new Map(vehicles.map((v) => [v.id, v.campus])), [vehicles]);
  const split = useMemo(
    () => splitByCampus(queue.data ?? [], campusOf, campus),
    [queue.data, campusOf, campus],
  );
  const now = Date.now();

  return (
    <FloatingPanel className="pointer-events-auto flex max-h-full w-[340px] flex-col">
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 className="m-0 font-semibold text-body-lg text-ink">
          {queue.data && split.here.length ? T.queue(split.here.length) : T.queueTitle}
        </h2>
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? T.collapse : T.expand}
          onClick={() => setOpen(!open)}
          className="-m-1.5 grid size-8 cursor-pointer place-items-center rounded-full text-ink hover:bg-mist"
        >
          <Icon name="down" size={16} className={open ? "rotate-180" : undefined} />
        </button>
      </header>
      {open ? (
        <>
          {queue.isPending ? (
            <p role="status" className="text-body-md text-ink-secondary">
              {T.loading}
            </p>
          ) : queue.isError && !queue.data ? (
            <p role="alert" className="text-body-md text-danger-strong">
              {T.loadError}
            </p>
          ) : split.here.length === 0 ? (
            <p className="text-body-md text-ink-secondary">{T.emptyQueue(campusLabel(campus))}</p>
          ) : (
            <ul className="-mx-1 m-0 min-h-0 overflow-y-auto p-0">
              {split.here.map((i) => {
                const d = workDetail(i, now);
                const chip = workChip(i);
                return (
                  <TaskRow
                    key={`${i.kind}:${i.id}`}
                    status={i.kind === "violation" ? undefined : byId.get(i.vehicle_id)?.status}
                    title={workWhat(i)}
                    meta={
                      d.late ? (
                        <>
                          {d.text} · <span className="text-danger-strong">{d.late}</span>
                        </>
                      ) : (
                        d.text
                      )
                    }
                    chip={chip.text}
                    chipTone={chip.tone}
                    onSelect={() =>
                      i.kind === "violation"
                        ? navigate(tripPath(i.id))
                        : onPickVehicle(i.vehicle_id)
                    }
                  />
                );
              })}
            </ul>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-line border-t pt-2">
            <Link
              to={ADMIN_PATHS.alerts}
              className="text-body-sm text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink"
            >
              {T.allAlerts}
            </Link>
            {split.others.map(([c, n]) => (
              <button
                key={c}
                type="button"
                onClick={() => onPickCampus(c)}
                className="cursor-pointer text-body-sm text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink num"
              >
                {T.otherCampus(campusLabel(c), n)}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </FloatingPanel>
  );
}
