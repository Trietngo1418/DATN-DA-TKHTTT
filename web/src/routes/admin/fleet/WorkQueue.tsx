// Hàng việc, khối duy nhất của cột bên trái màn giám sát (story 5.7, K3; audit 21/12 A1). Khối
// "Tình hình" đã gộp vào đây (F-01): số lớn duy nhất là số việc quá hạn của Cơ sở đang xem (F-04);
// danh sách Cảnh báo và Báo hỏng theo độ trễ, chỉ dòng đầu có nút "Nhận việc"; K1, K2, cao điểm là
// tối đa hai dòng có chấm; cuối khối là "Cảnh báo 5 · Phiếu hỏng 3" (F-07), mỗi vế tới đúng trang. Mọi
// số việc đếm bằng `jobCounts` trên cùng truy vấn với chuông và thanh bên. Tối đa 3 việc và chỉ những
// việc hiện trọn trong cột (màn thấp thì ít hơn). Bấm dòng mở panel Xe. Thu gọn được.
import { type RefObject, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { TaskRow } from "@/components/TaskRow";
import { SHELL_TEXT, MONITOR_TEXT as T } from "@/copy/admin";
import { errorText } from "@/copy/errors";
import { cn } from "@/lib/utils";
import type { CampusKey } from "@/map/campuses";
import { ADMIN_PATHS } from "../nav";
import { usePerms } from "../shell";
import { linkClass } from "../ui";
import { CAMPUS_ORDER, type StaffVehicle } from "./fleetData";
import {
  LeadFigure,
  OverlayCard,
  type Pickers,
  SituationRow,
  useSituationLines,
} from "./MonitorStrip";
import {
  campusLabel,
  isCleared,
  jobCounts,
  jobsByLateness,
  overdueElsewhere,
  queueLead,
  type WorkItem,
  workDetail,
  workWhat,
} from "./monitorData";
import { useClaimJob, useWorkQueue } from "./monitorQueries";

/** Số việc hiện trên bản đồ; còn lại xem ở trang Cảnh báo, Phiếu hỏng. */
export const QUEUE_SHOWN = 3;

/** Số dòng đầu của danh sách hiện trọn trong cột panel; từ dòng bị cắt dở trở đi thì ẩn hẳn và khung
 * co lại vừa các dòng còn hiện. Đo lại khi cửa sổ đổi cỡ hoặc khi `content` (việc, chữ) đổi. */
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
    const column = ul.closest("section")?.parentElement;
    const ro = new ResizeObserver(measure);
    if (column) ro.observe(column);
    return () => {
      ro.disconnect();
      ul.style.maxHeight = "";
    };
  }, [ref, rows, content]);
  return Math.min(fit, rows);
}

export function WorkQueue({
  campus,
  vehicles,
  ...pick
}: {
  campus: CampusKey;
  /** Mọi Xe (mọi Cơ sở): Cơ sở và màu chấm của từng việc, nguyên nhân thiếu xe. */
  vehicles: readonly StaffVehicle[];
} & Pickers) {
  const queue = useWorkQueue();
  const perms = usePerms();
  const claim = useClaimJob();
  const [claimError, setClaimError] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const byId = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const campusOf = useMemo(() => new Map(vehicles.map((v) => [v.id, v.campus])), [vehicles]);
  const situation = useSituationLines(campus, vehicles);
  const now = Date.now();
  const items = queue.data ?? [];
  const jobs = jobsByLateness(items, campus, now, campusOf);
  // Số lớn chỉ của Cơ sở đang xem; Cơ sở này không có việc quá hạn thì chỉ còn lối sang nơi khác.
  const lead = queueLead(jobs, overdueElsewhere(items, campus, CAMPUS_ORDER, campusOf), now);
  const all = jobCounts(items);

  const shown = jobs.slice(0, QUEUE_SHOWN);
  // Một nút "Nhận việc" cho cả khối: việc trễ nhất chưa ai nhận trong các dòng đang hiện.
  const listRef = useRef<HTMLUListElement>(null);
  const fit = useWholeRows(
    listRef,
    open ? shown.length : 0,
    open ? shown.map((i) => `${i.kind}:${i.id}:${i.status}`).join() : "",
  );

  const pickJob = (i: WorkItem) => pick.onPickVehicle(i.vehicle_id);
  const runClaim = (i: WorkItem) => {
    setClaimError(null);
    claim.mutate(i, {
      onError: (e) => setClaimError(errorText(e instanceof ApiError ? e.code : null)),
    });
  };
  // Cảnh báo đã hết điều kiện chỉ còn chờ đóng (trang Cảnh báo): không giao nút tô đầy.
  const canClaim = (i: WorkItem) =>
    i.status === "new" &&
    !isCleared(i, now) &&
    perms.has(i.kind === "alert" ? "alert.handle" : "damage.handle");
  // Chỉ xét các dòng đang hiện trọn: dòng bị ẩn vì cột thấp không giữ nút chính.
  const claimable = shown.slice(0, fit).find(canClaim);

  // Chân khối chỉ khi đã có số thật; vế bằng 0 thì bỏ (luật số 0), lỗi tải không ghi "0".
  const links = queue.data
    ? [
        perms.has("alert.handle") && all.alerts > 0
          ? { to: ADMIN_PATHS.alerts, text: T.jobAlerts(all.alerts) }
          : null,
        perms.has("damage.handle") && all.damage > 0
          ? { to: ADMIN_PATHS.damage, text: T.jobDamage(all.damage) }
          : null,
      ].filter((l) => l !== null)
    : [];

  return (
    <OverlayCard
      title={T.queueTitle}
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
      {lead.figure || lead.elsewhere.length ? (
        <div className="mb-1 flex flex-col gap-1">
          {lead.figure ? <LeadFigure text={lead.figure} tone="alert" /> : null}
          {lead.elsewhere.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => pick.onPickCampus(c)}
              className="-mx-1 flex min-h-touch cursor-pointer items-center justify-between gap-2 rounded-md px-1 text-left font-semibold text-body-lg text-ink hover:bg-mist"
            >
              {T.leadElsewhere(campusLabel(c))}
              <Icon name="chev" size={16} />
            </button>
          ))}
        </div>
      ) : null}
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
          ) : jobs.length === 0 ? (
            <p className="m-0 text-body-md text-ink-secondary">
              {T.emptyQueue(campusLabel(campus))}
            </p>
          ) : (
            <ul ref={listRef} className="-mx-1 m-0 min-h-0 overflow-hidden p-0">
              {shown.map((i) => {
                const d = workDetail(i, now);
                return (
                  <TaskRow
                    key={`${i.kind}:${i.id}`}
                    status={byId.get(i.vehicle_id)?.status}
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
                    onSelect={() => pickJob(i)}
                    action={
                      i === claimable ? (
                        <>
                          <Button
                            size="md"
                            className="self-start"
                            disabled={claim.isPending}
                            onClick={() => runClaim(i)}
                          >
                            {T.claim}
                          </Button>
                          {claimError ? (
                            <span role="alert" className="text-body-md text-danger-strong">
                              {claimError}
                            </span>
                          ) : null}
                        </>
                      ) : null
                    }
                  />
                );
              })}
            </ul>
          )}
          {situation.length ? (
            <ul className="m-0 mt-2 flex list-none flex-col border-line border-t p-0 pt-1.5">
              {situation.map((l) => (
                <li key={l.key}>
                  <SituationRow line={l} pick={pick} />
                </li>
              ))}
            </ul>
          ) : null}
          {links.length ? (
            <p
              className={cn(
                "m-0 mt-2 shrink-0 border-line border-t pt-2 text-body-md text-ink-secondary num",
              )}
            >
              {links.map((l, k) => (
                <span key={l.to}>
                  {k > 0 ? T.jobSep : null}
                  <Link to={l.to} className={linkClass}>
                    {l.text}
                  </Link>
                </span>
              ))}
            </p>
          ) : null}
        </>
      ) : null}
    </OverlayCard>
  );
}
