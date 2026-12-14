// QT-12 Chi tiết chuyến (story 5.9, FR-53, FR-15): lộ trình trên bản đồ, thời gian, quãng đường, số sao
// và nhận xét, Bãi đích và Bãi trả. Màn chỉ để xem dữ liệu Chuyến; Quản trị viên thấy thêm Cước, cách
// tính, số đã trừ ví và đã hoàn (API bỏ hẳn các trường này với Nhân viên vận hành).
// Khối ảnh và Cờ vi phạm là phần giao diện xét cờ của story 9.5: Ảnh trả xe, Ảnh đội mũ kèm kết quả AI
// (chỉ để tham khảo), nút "Xác nhận vi phạm" và "Bỏ cờ" khi cờ đang chờ xét. Thẻ Điểm lái của story 10.4 tự tải.
// Bố cục R11.3: 8 cột trái là định danh (người thuê, xe, bãi) và diễn biến chuyến (lộ trình, đánh giá,
// điểm lái); 4 cột phải là trạng thái và hành động (cờ vi phạm, nút xét, Cước).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { InlineConfirm } from "@/components/InlineConfirm";
import { StatusChip } from "@/components/StatusChip";
import { SHELL_TEXT, TRIP_TEXT as T } from "@/copy/admin";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatDistance, formatDuration, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TripDrivingCard } from "../driving/DrivingCards";
import { adminErrorText } from "../forms";
import { fareParts } from "../money/complaintData";
import { TrackMap } from "../money/TrackMap";
import { ADMIN_PATHS } from "../nav";
import { AdminToolbar, usePerms } from "../shell";
import { Card, CardTitle } from "../ui";
import {
  type TripDetail as Detail,
  minutesOf,
  type PhotoKind,
  photosByKind,
  type TripPhoto,
  verdictText,
} from "./tripData";

const tripKey = (id: string) => ["staff", "trip", id] as const;
const PHOTO_KINDS: readonly PhotoKind[] = ["return", "helmet"];

function at(iso: string): string {
  return `${formatDate(iso)} ${formatTime(iso)}`;
}

export function TripDetail() {
  const { id = "" } = useParams();
  const perms = usePerms();
  const trip = useQuery({
    queryKey: tripKey(id),
    queryFn: (): Promise<Detail> =>
      unwrap(api.GET("/api/v1/staff/trips/{trip_id}", { params: { path: { trip_id: id } } })),
  });

  return (
    <>
      <title>{SHELL_TEXT.title(T.detail)}</title>
      <AdminToolbar title={T.detail}>
        <Link
          to={ADMIN_PATHS.trips}
          className="text-body-md text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink"
        >
          {T.back}
        </Link>
      </AdminToolbar>
      {trip.isPending ? (
        <Card>
          <p className="text-body-md text-ink-secondary">{T.loadingDetail}</p>
        </Card>
      ) : trip.isError ? (
        <Card>
          <p className="text-body-md text-danger-strong">{adminErrorText(trip.error)}</p>
        </Card>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-12 items-start gap-4 overflow-y-auto">
          <div className="col-span-8 flex min-w-0 flex-col gap-4">
            <InfoCard
              t={trip.data}
              renterLink={perms.has("renters.view")}
              vehicleLink={perms.has("vehicles.view")}
            />
            <RouteCard t={trip.data} />
            <RatingCard t={trip.data} />
            <TripDrivingCard tripId={trip.data.id} />
          </div>
          <div className="col-span-4 flex min-w-0 flex-col gap-4">
            <ViolationCard t={trip.data} canReview={perms.has("violation.review")} />
            {trip.data.fare !== undefined ? <FareCard t={trip.data} /> : null}
          </div>
        </div>
      )}
    </>
  );
}

function RouteCard({ t }: { t: Detail }) {
  const [mapIdle, setMapIdle] = useState(false);
  const onIdle = useCallback(() => setMapIdle(true), []);
  useEffect(() => {
    if (!mapIdle) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapIdle]);
  const minutes = minutesOf(t);

  return (
    <Card className="flex min-h-0 flex-col overflow-hidden p-0">
      <div className={cn("relative", t.track.length > 0 ? "h-[340px]" : "min-h-14")}>
        {t.track.length > 0 ? (
          <TrackMap
            track={t.track}
            label={T.map}
            zoomInLabel={T.zoomIn}
            zoomOutLabel={T.zoomOut}
            className="absolute inset-0"
            onIdle={onIdle}
          />
        ) : (
          <p className="m-0 bg-mist px-5 py-4 text-body-md text-ink-secondary">{T.noTrack}</p>
        )}
        {t.is_seed && t.track.length > 0 ? (
          <span className="pointer-events-none absolute top-3.5 left-3.5">
            <StatusChip className="bg-card">{T.seed}</StatusChip>
          </span>
        ) : null}
      </div>
      <dl className="m-0 grid grid-cols-4 gap-4 px-5 pt-3 pb-4">
        <Stat label={T.fields.started}>{at(t.started_at)}</Stat>
        <Stat label={T.fields.ended}>{t.ended_at ? at(t.ended_at) : T.running}</Stat>
        <Stat label={T.fields.duration}>
          {minutes === null ? T.running : formatDuration(minutes)}
        </Stat>
        <Stat label={T.fields.distance}>{formatDistance(t.actual_m)}</Stat>
      </dl>
    </Card>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-body-md text-ink-secondary">{label}</dt>
      <dd className="m-0 truncate font-semibold text-body-lg text-ink num">{children}</dd>
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-line border-t py-2">
      <dt className="shrink-0 text-body-md text-ink-secondary">{label}</dt>
      <dd className="m-0 min-w-0 truncate text-right text-body-md text-ink num">{children}</dd>
    </div>
  );
}

const linkClass = "text-ink no-underline hover:underline";

function InfoCard({
  t,
  renterLink,
  vehicleLink,
}: {
  t: Detail;
  renterLink: boolean;
  vehicleLink: boolean;
}) {
  const renter = t.renter_name?.trim() || t.renter_email;
  return (
    <Card>
      <CardTitle aside={t.renter_kind ? T.renterKind[t.renter_kind] : undefined}>
        {T.info}
      </CardTitle>
      <dl className="m-0 grid grid-cols-2 gap-x-8">
        <Item label={T.fields.renter}>
          {renterLink ? (
            <Link
              to={`${ADMIN_PATHS.renters}/${t.renter_id}`}
              className={linkClass}
              title={t.renter_email}
            >
              {renter}
            </Link>
          ) : (
            renter
          )}
        </Item>
        <Item label={T.fields.vehicle}>
          {vehicleLink ? (
            <Link to={`${ADMIN_PATHS.vehicles}/${t.vehicle_id}`} className={linkClass}>
              <span className="font-semibold">{t.vehicle_code}</span>
            </Link>
          ) : (
            <span className="font-semibold">{t.vehicle_code}</span>
          )}
          <span className="text-ink-tertiary"> · {VEHICLE_TYPE_TEXT[t.vehicle_type]}</span>
        </Item>
        <Item label={T.fields.destination}>{t.destination_station ?? T.noStation}</Item>
        <Item label={T.fields.endStation}>{t.end_station ?? T.noStation}</Item>
      </dl>
      {t.off_route ? (
        <p className="m-0 mt-2 text-body-md text-danger-strong">{T.offRoute}</p>
      ) : null}
    </Card>
  );
}

function RatingCard({ t }: { t: Detail }) {
  return (
    <Card>
      <CardTitle>{T.ratingTitle}</CardTitle>
      {t.rating == null ? (
        <p className="text-body-md text-ink-tertiary">{T.noRatingYet}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="text-title-dialog leading-none tracking-[0.12em] text-ink"
            >
              {"★".repeat(t.rating)}
              <span className="text-line">{"★".repeat(5 - t.rating)}</span>
            </span>
            <span className="text-body-md text-ink-secondary num">{T.stars(t.rating)}</span>
          </p>
          {t.comment?.trim() ? (
            <blockquote className="m-0 border-line border-l-2 pl-3 text-body-md text-ink">
              {t.comment}
            </blockquote>
          ) : (
            <p className="text-body-md text-ink-tertiary">{T.noComment}</p>
          )}
        </div>
      )}
    </Card>
  );
}

function FareCard({ t }: { t: Detail }) {
  return (
    <Card>
      <CardTitle>{T.fareTitle}</CardTitle>
      {t.fare == null ? (
        <p className="text-body-md text-ink-tertiary">{T.noFare}</p>
      ) : (
        <dl className="m-0">
          <Item label={T.fareTotal}>
            <b className="font-semibold">{formatMoney(t.fare)}</b>
          </Item>
          {t.fare_breakdown ? (
            <p className="m-0 -mt-1 truncate pb-2 text-right text-body-md text-ink-tertiary num">
              {fareParts(t.fare_breakdown)}
            </p>
          ) : null}
          <Item label={T.charged}>{formatMoney(t.charged ?? 0)}</Item>
          <Item label={T.refunded}>{formatMoney(t.refunded ?? 0)}</Item>
          <p className="m-0 border-line border-t pt-2 text-body-md text-ink-secondary">
            {t.billed_by_route ? T.billedRoute : T.billedActual}
          </p>
        </dl>
      )}
    </Card>
  );
}

function ViolationCard({ t, canReview }: { t: Detail; canReview: boolean }) {
  const qc = useQueryClient();
  const [asking, setAsking] = useState<"confirm" | "dismiss" | null>(null);
  const photos = useQuery({
    queryKey: [...tripKey(t.id), "photos"],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/trips/{trip_id}/photos", {
          params: { path: { trip_id: t.id } },
        }),
      ),
  });
  const review = useMutation({
    mutationFn: (confirm: boolean) =>
      unwrap(
        api.POST("/api/v1/staff/trips/{trip_id}/violation-review", {
          params: { path: { trip_id: t.id } },
          body: { confirm },
        }),
      ),
    onSettled: () => {
      setAsking(null);
      qc.invalidateQueries({ queryKey: tripKey(t.id) });
      qc.invalidateQueries({ queryKey: ["staff", "trips"] });
    },
  });
  const byKind = photosByKind(photos.data ?? []);
  const pending = t.violation_status === "pending";

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{T.violationTitle}</CardTitle>
      <div className="-mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <p
          className={cn(
            "text-body-md",
            pending ? "font-semibold text-danger-strong" : "text-ink",
            t.violation_status === "none" && "text-ink-secondary",
          )}
        >
          {T.violationState[t.violation_status]}
        </p>
        {t.reviewed_at ? (
          <span className="text-body-md text-ink-secondary num">
            {T.reviewedAt(at(t.reviewed_at))}
          </span>
        ) : null}
      </div>

      {photos.isPending ? null : photos.isError ? (
        <p className="m-0 text-body-md text-danger-strong">{adminErrorText(photos.error)}</p>
      ) : photos.data.length === 0 ? (
        <dl className="m-0">
          {PHOTO_KINDS.map((kind) => (
            <Item key={kind} label={T.photoKind[kind]}>
              <span className="text-ink-tertiary">{T.noPhoto}</span>
            </Item>
          ))}
        </dl>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {PHOTO_KINDS.map((kind) => (
              <PhotoSlot key={kind} kind={kind} photos={byKind[kind]} />
            ))}
          </div>
          <p className="m-0 text-body-md text-ink-secondary">{T.aiNote}</p>
        </>
      )}

      {pending && canReview ? (
        asking ? (
          <InlineConfirm
            question={asking === "confirm" ? T.confirmQuestion : T.dismissQuestion}
            consequence={asking === "confirm" ? T.confirmConsequence : T.dismissConsequence}
            confirmLabel={asking === "confirm" ? T.confirm : T.dismiss}
            busy={review.isPending}
            onConfirm={() => review.mutate(asking === "confirm")}
            onCancel={() => setAsking(null)}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="md" onClick={() => setAsking("confirm")}>
              {T.confirm}
            </Button>
            <Button variant="ghost" size="md" onClick={() => setAsking("dismiss")}>
              {T.dismiss}
            </Button>
          </div>
        )
      ) : null}
      {review.isError ? (
        <p role="alert" className="m-0 text-body-md text-danger-strong">
          {adminErrorText(review.error)}
        </p>
      ) : null}
    </Card>
  );
}

function PhotoSlot({ kind, photos }: { kind: PhotoKind; photos: TripPhoto[] }) {
  const label = T.photoKind[kind];
  const [latest, ...older] = photos;
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-1.5">
      <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-md bg-mist">
        {latest?.url ? (
          <img
            src={latest.url}
            alt={T.photoAlt(label, latest.attempt)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="px-3 text-center text-body-md text-ink-tertiary">
            {latest ? T.photoDeleted : T.noPhoto}
          </span>
        )}
      </div>
      <figcaption className="flex flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-2">
          <b className="text-body-md font-semibold text-ink">{label}</b>
          {latest && photos.length > 1 ? (
            <span className="text-body-md text-ink-tertiary num">{T.attempt(latest.attempt)}</span>
          ) : null}
        </span>
        {latest ? (
          <span
            className={cn(
              "text-body-md",
              latest.ai_verdict === "fail" ? "text-danger-strong" : "text-ink-secondary",
            )}
          >
            {verdictText(latest, T)}
          </span>
        ) : null}
        {older.map((p) => (
          <span key={p.id} className="text-body-md text-ink-tertiary">
            {T.attempt(p.attempt)} · {verdictText(p, T)}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
