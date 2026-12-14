// Màn Kết thúc chuyến (NT-15, story 4.14): Cước chốt cỡ lớn kèm dòng cách tính bằng tiền, km tính
// theo đường app vẽ hay theo thực tế, thời gian, quãng đường, số dư mới; có Nợ cước thì hiện riêng
// kèm lối nạp tiền. Chỗ Điểm lái giữ sẵn (story 10.5). Đánh giá 1 đến 5 sao (mỗi sao vùng chạm
// 44px) và nhận xét tùy chọn; bỏ qua thì không lưu gì, "Xong" về bản đồ. Đầu màn là xe 3D đã khóa
// (điểm nhấn thứ ba của story 13.7).
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { Link, useParams } from "react-router";
import { ApiError } from "@/api/client";
import { useWallet } from "@/api/renter";
import { type TripOut, useRateTrip, useTrip } from "@/api/trips";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { MoneyFigure } from "@/components/MoneyFigure";
import { errorText } from "@/copy/errors";
import { TRIP_DONE_TEXT as T } from "@/copy/trip";
import { formatDistance, formatDuration, formatMoney } from "@/lib/format";
import { fareBreakdown } from "@/lib/trip";
import { cn } from "@/lib/utils";
import { OfflineBanner } from "./AccountBar";
import { DrivingScore } from "./DrivingScore";
import { APP_PATHS, damagePath } from "./paths";
import { RenterRail } from "./RenterRail";
import { StatusScreen } from "./StatusScreen";
import { withCode } from "./UnlockDialogs";
import { Vehicle3D } from "./Vehicle3D";

export default function TripDone() {
  const { tripId = "" } = useParams();
  const trip = useTrip(tripId);

  if (trip.error instanceof ApiError && (trip.error.status === 404 || trip.error.status === 422)) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="failed"
        title={T.missing}
        actions={
          <Button asChild className="w-full">
            <Link to={APP_PATHS.map}>{T.toMap}</Link>
          </Button>
        }
      />
    );
  }
  const t = trip.data;
  if (!t) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone={trip.isError ? "failed" : "waiting"}
        title={trip.isError ? T.error : T.loading}
        actions={
          trip.isError ? (
            <Button className="w-full" onClick={() => trip.refetch()}>
              {T.retry}
            </Button>
          ) : null
        }
      />
    );
  }
  if (!t.ended_at || !t.fare) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="idle"
        title={T.open}
        actions={
          <Button asChild className="w-full">
            <Link to={APP_PATHS.trip}>{T.toTrip}</Link>
          </Button>
        }
      />
    );
  }
  return <Done trip={t} fare={t.fare} />;
}

function Done({ trip, fare }: { trip: TripOut; fare: NonNullable<TripOut["fare"]> }) {
  const wallet = useWallet();
  const km = formatDistance(fare.billed_m);
  const w = wallet.data;

  return (
    <main className="min-h-dvh bg-card px-gutter-mobile pt-[calc(1.5rem+var(--offline-gap,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-gutter-desktop md:pt-[calc(3rem+var(--offline-gap,0px))] lg:bg-canvas lg:pt-[calc(2rem+var(--offline-gap,0px))] lg:pl-[296px]">
      <RenterRail />
      <title>{T.documentTitle}</title>
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6 lg:max-w-[640px] lg:rounded-3xl lg:bg-card lg:p-10">
        {/* Điểm nhấn 3D thứ ba (story 13.7): xe đã khóa, dải đèn đỏ, chốt khóa hạ. */}
        <Vehicle3D type={trip.vehicle_type} className="h-36 md:h-44" />
        <span className="inline-flex items-center gap-2 self-start rounded-pill bg-mint px-3 py-1.5 text-body-md font-medium text-ink">
          <Icon name="check" size={16} />
          {/* Một khối chữ: khoảng cách của flex không chen vào giữa mã xe và phần câu. */}
          <span>
            {withCode(T.locked(trip.vehicle_code, trip.end_station_name), trip.vehicle_code)}
          </span>
        </span>
        <MoneyFigure label={T.fare} amount={fare.total} breakdown={fareBreakdown(fare)} />
        <p className="-mt-3 m-0 text-pretty text-body-sm text-ink-secondary">
          {trip.billed_by_route ? T.byRoute(km) : T.byActual(km)}
        </p>

        <dl className="m-0 flex flex-col">
          <Row label={T.time} value={formatDuration(fare.minutes)} />
          <Row label={T.distance} value={formatDistance(trip.actual_m)} />
          {w ? <Row label={T.balance} value={formatMoney(w.balance)} strong /> : null}
          {w && w.debt > 0 ? (
            <div className="flex flex-col gap-2 border-line border-t py-3">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-body-md font-semibold text-danger-strong">{T.debt}</dt>
                <dd className="m-0 text-body-lg font-semibold text-danger-strong num">
                  {formatMoney(w.debt)}
                </dd>
              </div>
              <p className="m-0 text-pretty text-body-sm text-ink-secondary">{T.debtNote}</p>
              <Button asChild variant="ghost" className="self-start">
                <Link to={APP_PATHS.topup}>{T.topup}</Link>
              </Button>
            </div>
          ) : null}
        </dl>

        <DrivingScore tripId={trip.id} detailTo={APP_PATHS.tripDetail(trip.id)} />

        <Rating trip={trip} />

        <div className="flex flex-col gap-2">
          <Button asChild size="lg" className="w-full">
            <Link to={APP_PATHS.map}>{T.done}</Link>
          </Button>
          <Button asChild variant="text" className="self-center">
            <Link to={damagePath(trip.vehicle_code, trip.id)}>{T.report}</Link>
          </Button>
        </div>
      </div>
      <OfflineBanner />
    </main>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-line border-t py-3">
      <dt className="text-body-md text-ink-secondary">{label}</dt>
      <dd
        className={cn(
          "m-0 text-right num",
          strong ? "text-body-lg font-semibold text-ink" : "text-body-md text-ink",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function Rating({ trip }: { trip: TripOut }) {
  const qc = useQueryClient();
  const rate = useRateTrip(qc, trip.id);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const commentId = useId();
  const hintId = useId();

  if (trip.rating) {
    return (
      <section className="flex flex-col gap-2 rounded-xl bg-mist p-panel">
        <h2 className="m-0 text-body-md font-semibold text-ink">{T.rate}</h2>
        <Stars value={trip.rating} />
        <p role="status" className="m-0 text-body-md text-ink-secondary">
          {rate.isSuccess ? T.thanks : T.rated(trip.rating)}
        </p>
      </section>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (stars < 1) return;
    rate.mutate({ rating: stars, comment: comment.trim() || null });
  };
  const error =
    rate.error instanceof ApiError
      ? errorText(rate.error.code)
      : rate.error
        ? errorText(null)
        : null;

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl bg-mist p-panel">
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 p-0 text-body-md font-semibold text-ink">{T.rate}</legend>
        <p className="m-0 text-pretty text-body-sm text-ink-secondary">{T.rateHint}</p>
        <div className="-ml-2.5 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="relative inline-flex size-touch cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink"
            >
              <input
                type="radio"
                name="sao"
                value={n}
                checked={stars === n}
                onChange={() => setStars(n)}
                className="sr-only"
                aria-label={T.star(n)}
              />
              <StarGlyph on={n <= stars} />
            </label>
          ))}
        </div>
      </fieldset>
      {stars > 0 ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={commentId} className="text-body-md font-medium text-ink">
            {T.comment}
          </label>
          <textarea
            id={commentId}
            aria-describedby={hintId}
            maxLength={500}
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full resize-y rounded-md border-[1.5px] border-line bg-card px-4 py-3 text-body-lg text-ink hover:border-ink-tertiary focus-visible:border-ink"
          />
          <p id={hintId} className="m-0 text-help text-ink-tertiary">
            {T.commentHint}
          </p>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="m-0 text-body-md text-danger-strong">
          {error}
        </p>
      ) : null}
      {stars > 0 ? (
        <Button type="submit" className="self-start" disabled={rate.isPending}>
          {rate.isPending ? T.sending : T.send}
        </Button>
      ) : null}
    </form>
  );
}

function StarGlyph({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cn("inline-flex", on ? "text-ink" : "text-ink-tertiary")}>
      <svg
        aria-hidden
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill={on ? "currentColor" : "none"}
      >
        <path
          d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <p role="img" aria-label={T.star(value)} className="m-0 -ml-1 flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <StarGlyph key={n} on={n <= value} />
      ))}
    </p>
  );
}
