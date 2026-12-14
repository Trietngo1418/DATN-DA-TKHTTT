// Dải số góc trên trái màn giám sát (story 5.7; K1 Xe dùng được, K2 Bãi hết xe, việc quá hạn). Luật
// trình bày 14/12/2026: việc gấp nhất thành số lớn kèm một câu 16px; việc khác là dòng 16px có chấm
// dưới đường kẻ mảnh; số trong ngưỡng không ghi; không có gì thì một câu yên tâm. Mỗi việc bấm được
// tới chỗ xử lý.
import { type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { MONITOR_TEXT as T } from "@/copy/admin";
import { cn } from "@/lib/utils";
import type { CampusKey } from "@/map/campuses";
import { ADMIN_PATHS } from "../nav";
import { tripPath } from "../trips/tripData";
import type { StaffVehicle } from "./fleetData";
import { campusLabel, type StripLine, stripView, type Target } from "./monitorData";
import { useMonitorStrip, useWorkQueue } from "./monitorQueries";

export type Pickers = {
  onPickVehicle: (id: string) => void;
  onPickStation: (id: string, campus: CampusKey) => void;
  onPickCampus: (campus: CampusKey) => void;
};

/** Bảng nổi trên bản đồ có tiêu đề 16px đậm (không nhãn mono). */
export function OverlayCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pointer-events-auto w-full rounded-xl bg-card p-panel text-ink">
      <h2 className="m-0 mb-2 font-semibold text-body-lg text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** Số lớn của việc đầu: đỏ khi gấp, mực khi cần để ý. */
export function LeadFigure({ text, tone }: { text: string; tone: "alert" | "warn" }) {
  return (
    <span
      className={cn(
        "block font-display-type text-display-xs uppercase leading-none num",
        tone === "alert" ? "text-danger-strong" : "text-ink",
      )}
    >
      {text}
    </span>
  );
}

/** Dòng 16px có chấm. */
export function DotLine({ tone, children }: { tone: "alert" | "warn"; children: ReactNode }) {
  return (
    <>
      <span
        aria-hidden
        className={cn(
          "mt-1.5 size-2.5 shrink-0 rounded-full",
          tone === "alert" ? "bg-danger" : "bg-warning",
        )}
      />
      <span className="min-w-0 num">{children}</span>
    </>
  );
}

const ROW =
  "flex w-full items-start gap-2.5 rounded-md px-1 py-1.5 text-left text-body-lg text-ink no-underline hover:bg-mist";

export function MonitorStrip({
  campus,
  vehicles,
  ...pick
}: {
  campus: CampusKey;
  /** Mọi Xe: nguyên nhân thiếu xe của Cơ sở đang xem, Cơ sở của từng việc quá hạn. */
  vehicles: readonly StaffVehicle[];
} & Pickers) {
  const strip = useMonitorStrip();
  const queue = useWorkQueue();
  const view = useMemo(
    () =>
      strip.data ? stripView(strip.data, campus, vehicles, queue.data ?? [], Date.now()) : null,
    [strip.data, campus, vehicles, queue.data],
  );
  if (!view) return null;
  const [lead, ...rest] = view.lines;

  return (
    <OverlayCard title={T.strip(campusLabel(campus))}>
      {lead ? (
        <>
          <ToTarget target={lead.target} pick={pick} className="-mx-1 flex-col gap-2 px-1 py-1">
            <LeadFigure text={lead.figure} tone={lead.tone} />
            <span className="text-body-lg text-ink num">{lead.lead}</span>
          </ToTarget>
          {rest.length ? (
            <ul className="m-0 mt-2 flex list-none flex-col border-line border-t p-0 pt-1.5">
              {rest.map((l) => (
                <li key={l.key}>
                  <Row line={l} pick={pick} />
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="m-0 text-body-lg text-ink">{T.calm}</p>
      )}
    </OverlayCard>
  );
}

function Row({ line, pick }: { line: StripLine; pick: Pickers }) {
  return (
    <ToTarget target={line.target} pick={pick}>
      <DotLine tone={line.tone}>{line.text}</DotLine>
    </ToTarget>
  );
}

/** Bấm tới chỗ xử lý: danh sách Xe, trang Chuyến, panel Xe hay bãi, hoặc đổi Cơ sở. */
function ToTarget({
  target: t,
  pick,
  className,
  children,
}: {
  target: Target;
  pick: Pickers;
  className?: string;
  children: ReactNode;
}) {
  const cls = cn(ROW, className);
  if (t.kind === "vehicles")
    return (
      <Link to={`${ADMIN_PATHS.vehicles}?trang-thai=${t.status}`} className={cls}>
        {children}
      </Link>
    );
  if (t.kind === "trip")
    return (
      <Link to={tripPath(t.id)} className={cls}>
        {children}
      </Link>
    );
  return (
    <button
      type="button"
      className={cn(cls, "cursor-pointer")}
      onClick={() =>
        t.kind === "vehicle"
          ? pick.onPickVehicle(t.id)
          : t.kind === "station"
            ? pick.onPickStation(t.id, t.campus)
            : pick.onPickCampus(t.campus)
      }
    >
      {children}
    </button>
  );
}
