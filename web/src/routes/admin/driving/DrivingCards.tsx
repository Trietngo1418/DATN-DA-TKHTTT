// Điểm lái bên quản trị (story 10.4 gộp 10.5, 10.6; FR-52, FR-53, FR-31; AD-18). Hai thẻ tự tải dữ
// liệu, chỉ nhận id, để màn của agent quản trị gắn vào:
// - `TripDrivingCard` cho Chi tiết chuyến QT-12: điểm lái, điểm trừ theo loại với trọng số đã chép lên
//   Chuyến, từng lần theo thời gian (quá tốc độ kèm tốc độ và giới hạn). Chuyến đang chạy: chưa có điểm.
// - `RenterDrivingCard` cho Hồ sơ người thuê QT-14: trung bình 10 Chuyến gần nhất và từng Chuyến (giờ
//   trả xe), mở được Chi tiết chuyến.
// Nhân viên không có quyền `driving_score.view` thì thẻ không hiện.
import { Link } from "react-router";
import { ApiError } from "@/api/client";
import { DRIVING_KIND_TEXT, DRIVING_TEXT as T } from "@/copy/driving";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { usePerms } from "../shell";
import { Card, CardTitle, thClass } from "../ui";
import {
  deductions,
  hasPenalty,
  type RenterDriving,
  scoreText,
  type TripDriving,
  tripScoreState,
} from "./drivingData";
import { useRenterDriving, useTripDriving } from "./queries";

const clockWithSeconds = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** Tiêu đề phụ trong thẻ: chữ 14 đậm vừa, nhỏ hơn tiêu đề thẻ 20 (không dùng nhãn mono). */
const subHeadClass = "m-0 font-medium text-body-md text-ink";

function Score({ value, className }: { value: number; className?: string }) {
  return (
    <p className={cn("flex items-baseline gap-1", className)}>
      <span className="font-display-type text-display-xs text-ink leading-none num">
        {scoreText(value)}
      </span>
      <span className="text-body-md text-ink-tertiary num">{T.outOf}</span>
    </p>
  );
}

function Skeleton({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">{label}</span>
      <div className="h-11 w-24 animate-pulse rounded-sm bg-mist motion-reduce:animate-none" />
      <div className="h-5 animate-pulse rounded-sm bg-mist motion-reduce:animate-none" />
    </div>
  );
}

function LoadError({
  error,
  notFound,
  fallback,
}: {
  error: unknown;
  notFound: string;
  fallback: string;
}) {
  return (
    <p role="alert" className="text-body-md text-danger-strong">
      {error instanceof ApiError && error.status === 404 ? notFound : fallback}
    </p>
  );
}

export function TripDrivingCard({ tripId, className }: { tripId: string; className?: string }) {
  const can = usePerms().has("driving_score.view");
  const q = useTripDriving(tripId, can);
  if (!can) return null;
  return (
    <Card className={className}>
      <CardTitle>{T.trip}</CardTitle>
      {q.data ? (
        <TripDrivingBody d={q.data} />
      ) : q.isError ? (
        <LoadError error={q.error} notFound={T.tripNotFound} fallback={T.loadError} />
      ) : (
        <Skeleton label={T.loading} />
      )}
    </Card>
  );
}

function TripDrivingBody({ d }: { d: TripDriving }) {
  const state = tripScoreState(d);
  const rows = deductions(d);
  return (
    <div className="flex flex-col gap-3">
      {state === "scored" && d.driving_score != null ? (
        <Score value={d.driving_score} />
      ) : (
        <p className="text-body-md text-ink-secondary">
          {state === "running" ? T.running : T.unscored}
        </p>
      )}
      {rows.length > 0 ? (
        <dl className="flex flex-col text-body-md">
          {rows.map((r) => (
            <div key={r.kind} className="flex justify-between gap-3 border-line border-t py-2">
              <dt className="text-ink">{DRIVING_KIND_TEXT[r.kind]}</dt>
              <dd className="text-right font-medium num">
                {T.times(r.count)}
                {r.points != null && r.points > 0 ? (
                  <span className="text-ink-secondary">{` · ${T.minus(r.points)}`}</span>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : state === "scored" ? (
        <p className="text-body-md text-ink-secondary">{T.clean}</p>
      ) : state === "running" ? (
        <p className="text-body-md text-ink-secondary">{T.noneYet}</p>
      ) : null}
      {d.events.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h3 className={subHeadClass}>{T.timeline}</h3>
          <ol className="flex flex-col text-body-md">
            {d.events.map((e) => (
              <li key={e.id} className="flex items-baseline gap-3 py-1">
                <span className="w-16 shrink-0 text-ink-tertiary num">
                  {clockWithSeconds.format(new Date(e.ts))}
                </span>
                <span className="min-w-0 flex-1">
                  {DRIVING_KIND_TEXT[e.kind]}
                  {e.kind === "overspeed" && e.speed_kmh != null && e.limit_kmh != null ? (
                    <span className="block text-body-md text-ink-secondary num">
                      {T.overspeed(scoreText(e.speed_kmh), scoreText(e.limit_kmh))}
                    </span>
                  ) : null}
                </span>
                {e.points != null && e.points > 0 ? (
                  <span className="shrink-0 text-ink-secondary num">{T.minus(e.points)}</span>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {d.score_weights != null && hasPenalty(rows) ? (
        <p className="m-0 text-body-md text-ink-secondary">{T.weightNote}</p>
      ) : null}
    </div>
  );
}

export function RenterDrivingCard({
  renterId,
  className,
}: {
  renterId: string;
  className?: string;
}) {
  const can = usePerms().has("driving_score.view");
  const q = useRenterDriving(renterId, can);
  if (!can) return null;
  return (
    <Card className={className}>
      <CardTitle>{T.renter}</CardTitle>
      {q.data ? (
        <RenterDrivingBody d={q.data} />
      ) : q.isError ? (
        <LoadError error={q.error} notFound={T.renterNotFound} fallback={T.loadError} />
      ) : (
        <Skeleton label={T.loading} />
      )}
    </Card>
  );
}

function RenterDrivingBody({ d }: { d: RenterDriving }) {
  const canOpen = usePerms().has("trips.view");
  if (d.average == null || d.trips.length === 0) {
    return <p className="text-body-md text-ink-secondary">{T.noScore}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Score value={d.average} />
        <p className="m-0 text-body-md text-ink-secondary">{T.averageOf(d.trips.length)}</p>
      </div>
      <table className="w-full border-collapse text-left text-body-md">
        <thead>
          <tr>
            <th scope="col" className={cn(thClass, "px-0")}>
              {T.colEnded}
            </th>
            <th scope="col" className={cn(thClass, "px-0 text-right")}>
              {T.colScore}
            </th>
          </tr>
        </thead>
        <tbody>
          {d.trips.map((t) => {
            const when = `${formatDate(t.ended_at)} ${formatTime(t.ended_at)}`;
            const score = scoreText(t.driving_score);
            return (
              <tr key={t.trip_id} className="border-line border-b last:border-b-0">
                <td className="py-1.5 pr-3 align-middle">
                  {canOpen ? (
                    <Link
                      to={`${ADMIN_PATHS.trips}/${t.trip_id}`}
                      aria-label={T.tripLink(when, score)}
                      className="text-ink no-underline hover:underline focus-visible:underline num"
                    >
                      {when}
                    </Link>
                  ) : (
                    <span className="text-ink num">{when}</span>
                  )}
                </td>
                <td className="py-1.5 text-right align-middle font-medium num">{score}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
