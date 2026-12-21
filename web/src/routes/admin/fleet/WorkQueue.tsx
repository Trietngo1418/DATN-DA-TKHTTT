// Hàng việc trong cột panel bên trái màn giám sát (story 5.7, K3; luật bố cục R11.4): Cảnh báo chưa xử
// lý, Báo hỏng chưa xong, Cờ chờ xét của Cơ sở đang xem, theo thứ tự của API (việc gấp, quá hạn, rồi cũ
// trước), tối đa 3 việc và chỉ những việc hiện trọn trong cột (màn thấp thì ít hơn); còn nữa thì lối
// sang danh sách cảnh báo. Mỗi dòng có tuổi và hạn ghi bằng phần còn lại hay phần trễ (phần trễ đứng
// đầu); bấm dòng mở panel Xe, Cờ thì mở trang Chuyến để xét. Thu gọn được.
import { type RefObject, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { TaskRow } from "@/components/TaskRow";
import { SHELL_TEXT, MONITOR_TEXT as T } from "@/copy/admin";
import type { CampusKey } from "@/map/campuses";
import { ADMIN_PATHS } from "../nav";
import { tripPath } from "../trips/tripData";
import type { StaffVehicle } from "./fleetData";
import { OverlayCard } from "./MonitorStrip";
import { campusLabel, splitByCampus, workChip, workDetail, workWhat } from "./monitorData";
import { useWorkQueue } from "./monitorQueries";

/** Số việc hiện trên bản đồ; còn lại xem ở danh sách cảnh báo. */
export const QUEUE_SHOWN = 3;

/** Số dòng đầu của danh sách hiện trọn trong cột panel; từ dòng bị cắt dở trở đi thì ẩn hẳn và khung
 * co lại vừa các dòng còn hiện, phần dư dồn xuống trên chú giải. Đo lại khi cửa sổ đổi cỡ, khi panel
 * khác trong cột đổi cao, hoặc khi `content` (việc, chữ) đổi. */
function useWholeRows(
  ref: RefObject<HTMLUListElement | null>,
  rows: number,
  content: string,
): number {
  const [fit, setFit] = useState(rows);
  useLayoutEffect(() => {
    const ul = ref.current;
    if (!ul || !content) {
      setFit(rows);
      return;
    }
    const measure = () => {
      ul.style.maxHeight = "";
      const limit = ul.clientHeight + 1;
      let n = 0;
      let bottom = 0;
      let cut = false;
      for (const li of Array.from(ul.children) as HTMLElement[]) {
        const end = li.offsetTop - ul.offsetTop + li.offsetHeight;
        cut ||= end > limit;
        li.style.visibility = cut ? "hidden" : "";
        if (!cut) {
          n += 1;
          bottom = end;
        }
      }
      if (cut) ul.style.maxHeight = `${bottom}px`;
      setFit(n);
    };
    measure();
    const own = ul.closest("section");
    const column = own?.parentElement;
    const ro = new ResizeObserver(measure);
    // Panel bên cạnh có thể dựng lại thành phần tử mới (đang tải → có số): theo dõi lại mỗi lần cột
    // đổi con, nếu không thì panel mới cao lên mà hàng việc không đo lại, hàng cuối bị cắt nửa.
    const watch = () => {
      ro.disconnect();
      for (const el of Array.from(column?.children ?? [])) if (el !== own) ro.observe(el);
      if (column) ro.observe(column);
    };
    watch();
    const mo = new MutationObserver(watch);
    if (column) mo.observe(column, { childList: true });
    return () => {
      mo.disconnect();
      ro.disconnect();
      ul.style.maxHeight = "";
    };
  }, [ref, rows, content]);
  return Math.min(fit, rows);
}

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

  const shown = split.here.slice(0, QUEUE_SHOWN);
  const listRef = useRef<HTMLUListElement>(null);
  const fit = useWholeRows(
    listRef,
    open ? shown.length : 0,
    open ? shown.map((i) => `${i.kind}:${i.id}:${i.status}`).join() : "",
  );
  const more = split.here.length - fit;

  return (
    <OverlayCard
      title={queue.data && split.here.length ? T.queue(split.here.length) : T.queueTitle}
      className="flex min-h-0 shrink flex-col"
      aside={
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? T.collapse : T.expand}
          onClick={() => setOpen(!open)}
          className="-m-1.5 grid size-8 cursor-pointer place-items-center rounded-full text-ink hover:bg-mist"
        >
          <Icon name="down" size={16} className={open ? "rotate-180" : undefined} />
        </button>
      }
    >
      {open ? (
        <>
          {queue.isPending ? (
            <ListSkeleton label={T.loading} rows={3} />
          ) : queue.isError && !queue.data ? (
            <LoadError
              compact
              text={T.loadError}
              retry={SHELL_TEXT.retry}
              onRetry={() => queue.refetch()}
            />
          ) : split.here.length === 0 ? (
            <p className="text-body-md text-ink-secondary">{T.emptyQueue(campusLabel(campus))}</p>
          ) : (
            <ul ref={listRef} className="-mx-1 m-0 min-h-0 overflow-hidden p-0">
              {shown.map((i) => {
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
                          <span className="text-danger-strong">{d.late}</span> · {d.text}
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
          <div className="mt-2 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-line border-t pt-2">
            <Link
              to={ADMIN_PATHS.alerts}
              className="text-body-md text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink"
            >
              {more > 0 ? T.moreAlerts(more) : T.allAlerts}
            </Link>
            {split.others.map(([c, n]) => (
              <button
                key={c}
                type="button"
                onClick={() => onPickCampus(c)}
                className="cursor-pointer text-body-md text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink num"
              >
                {T.otherCampus(campusLabel(c), n)}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </OverlayCard>
  );
}
