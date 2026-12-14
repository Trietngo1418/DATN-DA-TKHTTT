// Khối Điểm lái (story 10.4) dùng ở Kết thúc chuyến (NT-15) và Chi tiết chuyến (NT-17): điểm trên
// 100, câu luật một dòng, danh sách các lần bị trừ điểm (loại, giờ, điểm trừ) đánh số khớp với số
// trên lộ trình. Chuyến chưa có điểm (chuyến cũ, chưa đóng) thì "Chưa có cho chuyến này".
import { type Map as MapLibre, Marker } from "maplibre-gl";
import { useEffect } from "react";
import { Link } from "react-router";
import { type TripDrivingOut, useTripDriving } from "@/api/trips";
import { Button } from "@/components/Button";
import { DRIVING_TEXT as T } from "@/copy/trip";
import { eventClock } from "@/lib/driving";
import { formatDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";

type DrivingEvent = TripDrivingOut["events"][number];

export function DrivingScore({
  tripId,
  detailTo,
  className,
}: {
  tripId: string;
  /** Kết thúc chuyến: lối sang Chi tiết chuyến để xem các lần trên lộ trình. */
  detailTo?: string;
  className?: string;
}) {
  const driving = useTripDriving(tripId);
  const d = driving.data;
  const score = d?.driving_score ?? null;

  return (
    <section
      className={cn("flex flex-col gap-3", className)}
      aria-labelledby={`diem-lai-${tripId}`}
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={`diem-lai-${tripId}`} className="m-0 text-body-md font-semibold text-ink">
          {T.title}
        </h2>
        {score !== null ? (
          <p className="m-0 flex items-baseline gap-1">
            <span className="sr-only">{T.scoreLabel(score)}</span>
            <span
              aria-hidden
              className="font-display-type text-display-xs leading-none text-ink num"
            >
              {score}
            </span>
            <span aria-hidden className="font-mono text-label-mono text-ink-tertiary">
              {T.outOf}
            </span>
          </p>
        ) : (
          <p className="m-0 text-body-md text-ink-tertiary">
            {driving.isPending ? T.loading : driving.isError ? T.error : T.pending}
          </p>
        )}
      </div>
      {d && score !== null ? (
        <>
          <p className="m-0 text-pretty text-body-sm text-ink-secondary">{T.rule}</p>
          {d.events.length > 0 ? (
            <ol aria-label={T.list} className="m-0 flex list-none flex-col p-0">
              {d.events.map((e, i) => (
                <EventRow key={e.id} e={e} n={i + 1} />
              ))}
            </ol>
          ) : (
            <p className="m-0 rounded-md bg-mint px-4 py-3 text-pretty text-body-md text-ink">
              {T.clean}
            </p>
          )}
          {detailTo && d.events.length > 0 ? (
            <Button asChild variant="ghost" className="self-start">
              <Link to={detailTo}>{T.toDetail}</Link>
            </Button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function EventRow({ e, n }: { e: DrivingEvent; n: number }) {
  const detail =
    e.kind === "overspeed" && e.speed_kmh != null && e.limit_kmh != null
      ? T.overspeed(formatDecimal(e.speed_kmh), e.limit_kmh)
      : null;
  return (
    <li className="flex items-center gap-3 border-line border-t py-2.5">
      <span
        aria-hidden
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-ink font-mono text-label-mono-sm text-card"
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-body-md text-ink">
          {T.kind[e.kind]}
          <span className="text-ink-tertiary num"> · {eventClock(e.ts)}</span>
        </p>
        {detail ? <p className="m-0 text-body-sm text-ink-secondary num">{detail}</p> : null}
      </div>
      {e.points != null ? (
        <span className="shrink-0 text-body-md font-semibold text-danger-strong num">
          <span aria-hidden>{T.points(e.points)}</span>
          <span className="sr-only">{T.pointsLabel(e.points)}</span>
        </span>
      ) : null}
    </li>
  );
}

/** Đánh số các lần bị trừ điểm lên bản đồ lộ trình (cùng số với danh sách). */
export function useDrivingMarkers(
  map: MapLibre | null,
  events: readonly DrivingEvent[] | undefined,
) {
  useEffect(() => {
    if (!map || !events || events.length === 0) return;
    const markers = events.map((e, i) => {
      const el = document.createElement("span");
      el.className =
        "inline-flex size-6 items-center justify-center rounded-full border-2 border-card bg-ink font-mono text-label-mono-sm text-card";
      el.textContent = String(i + 1);
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", T.marker(i + 1, T.kind[e.kind], eventClock(e.ts)));
      return new Marker({ element: el }).setLngLat([e.lon, e.lat]).addTo(map);
    });
    return () => {
      for (const m of markers) m.remove();
    };
  }, [map, events]);
}
