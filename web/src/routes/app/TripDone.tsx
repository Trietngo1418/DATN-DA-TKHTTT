// Màn Kết thúc chuyến (NT-15, làm lại 23/12): "Đã trả xe", xe khóa ở đâu lúc mấy giờ, Cước chốt là số to
// nhất, câu nói trả đúng số app đã báo (chỉ khi đúng thật) kèm ví còn bao nhiêu, rồi ba dòng cách tính.
// Có Nợ cước thì một khối riêng với nút nạp mang số tiền đủ để thuê lại. Điểm lái (story 10.5). Đánh giá
// 1 đến 5 sao (mỗi sao vùng chạm 44px) và nhận xét tùy chọn. Một nút tô đầy "Xong" dính đáy: đã chấm sao
// mà chưa gửi thì "Xong" gửi luôn rồi về màn đầu (gửi lỗi vẫn về); mất mạng thì về luôn. "Xong" không
// bao giờ bị khóa.
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError } from "@/api/client";
import { useWallet } from "@/api/renter";
import { type TripOut, useRateTrip, useTrip } from "@/api/trips";
import { Button } from "@/components/Button";
import { MoneyFigure } from "@/components/MoneyFigure";
import { errorText } from "@/copy/errors";
import { TRIP_DONE_TEXT as T } from "@/copy/trip";
import { formatDistance, formatMoney, formatTime } from "@/lib/format";
import { useOnline } from "@/lib/online";
import { paidAsQuoted, shortLot } from "@/lib/ride";
import { doneAction } from "@/lib/trip";
import { cn } from "@/lib/utils";
import { topupToRent } from "@/lib/wallet";
import { OfflineBanner } from "./AccountBar";
import { DrivingScore } from "./DrivingScore";
import { APP_PATHS, damagePath } from "./paths";
import { RenterRail } from "./RenterRail";
import { StatusScreen } from "./StatusScreen";
import { withCode } from "./UnlockDialogs";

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
  const navigate = useNavigate();
  const qc = useQueryClient();
  const wallet = useWallet();
  const rate = useRateTrip(qc, trip.id);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const w = wallet.data;
  const need = w ? topupToRent(w.balance, w.debt) : null;
  const ended = trip.ended_at ? formatTime(trip.ended_at) : "";

  const online = useOnline();
  // Đã chấm sao mà chưa bấm gửi: "Xong" gửi đánh giá rồi về bản đồ, thành công hay lỗi đều về.
  const unsent = !trip.rating && !rate.isSuccess ? stars : 0;
  const finish = () => {
    const action = doneAction({ unsentStars: unsent, online, sending: rate.isPending });
    if (action === "leave") {
      navigate(APP_PATHS.map);
      return;
    }
    rate.mutate(
      { rating: stars, comment: comment.trim() || null },
      { onSettled: () => navigate(APP_PATHS.map) },
    );
  };

  return (
    <main className="flex min-h-dvh flex-col bg-card px-gutter-mobile pt-[calc(1.5rem+var(--offline-gap,0px))] md:px-gutter-desktop md:pt-[calc(3rem+var(--offline-gap,0px))] lg:bg-canvas lg:pt-[calc(2rem+var(--offline-gap,0px))] lg:pb-8 lg:pl-[296px]">
      <RenterRail />
      <title>{T.documentTitle}</title>
      <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-6 lg:max-w-[640px] lg:flex-none lg:rounded-3xl lg:bg-card lg:p-10">
        <header className="flex flex-col gap-1">
          <h1 className="m-0 font-semibold text-ink text-title-page">{T.title}</h1>
          <p className="m-0 text-pretty text-body-lg text-ink-secondary">
            {withCode(
              T.locked(
                trip.vehicle_code,
                trip.end_station_name ? shortLot(trip.end_station_name) : null,
                ended,
              ),
              trip.vehicle_code,
            )}
          </p>
        </header>
        <div className="flex flex-col gap-3">
          <MoneyFigure amount={fare.total} srLabel={T.fare} />
          {w ? (
            <p className="num m-0 text-pretty text-body-lg text-ink">
              {paidAsQuoted(trip)
                ? T.asQuoted(formatMoney(w.balance))
                : T.balance(formatMoney(w.balance))}
            </p>
          ) : null}
          <dl className="num m-0 mt-2 flex flex-col text-body-lg text-ink">
            <FareRow label={T.unlockFee} value={fare.unlock_fee} />
            <FareRow label={T.minutes(fare.minutes)} value={fare.minute_fee} />
            <FareRow label={formatDistance(fare.billed_m)} value={fare.distance_fee} />
          </dl>
        </div>
        {w && w.debt > 0 ? (
          <div className="flex flex-col gap-2 border-line border-t pt-4">
            <p className="m-0 flex items-baseline justify-between gap-4 text-body-lg font-semibold text-danger-strong">
              <span>{T.debt}</span>
              <span className="num">{formatMoney(w.debt)}</span>
            </p>
            <p className="m-0 text-pretty text-body-md text-ink-secondary">{T.debtNote}</p>
            {need ? (
              <Button asChild variant="ghost" size="md" className="self-start">
                <Link to={`${APP_PATHS.topup}?so-tien=${need}`}>{T.topup(formatMoney(need))}</Link>
              </Button>
            ) : null}
          </div>
        ) : null}

        <DrivingScore
          tripId={trip.id}
          detailTo={APP_PATHS.tripDetail(trip.id)}
          className="border-line border-t pt-5"
        />

        <Rating
          trip={trip}
          rate={rate}
          stars={stars}
          setStars={setStars}
          comment={comment}
          setComment={setComment}
        />

        {/* Một nút tô đầy duy nhất, dính đáy trên điện thoại. */}
        <div className="sticky bottom-0 -mx-gutter-mobile mt-auto flex flex-col gap-1 bg-card px-gutter-mobile pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:-mx-gutter-desktop md:px-gutter-desktop lg:static lg:mx-0 lg:p-0">
          <Button size="lg" className="w-full" onClick={finish}>
            {T.done}
          </Button>
          <Button asChild variant="text" className="self-center">
            <Link to={damagePath(trip.vehicle_code, trip.id)}>{T.report}</Link>
          </Button>
        </div>
      </div>
      <OfflineBanner text={T.offline} />
    </main>
  );
}

function FareRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-line border-t py-2.5">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className="m-0">{formatMoney(value)}</dd>
    </div>
  );
}

type RateMutation = ReturnType<typeof useRateTrip>;

function Rating({
  trip,
  rate,
  stars,
  setStars,
  comment,
  setComment,
}: {
  trip: TripOut;
  rate: RateMutation;
  stars: number;
  setStars: (n: number) => void;
  comment: string;
  setComment: (s: string) => void;
}) {
  const commentId = useId();
  const hintId = useId();

  if (trip.rating) {
    return (
      <section className="flex flex-col gap-2 border-line border-t pt-5">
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
    <form onSubmit={submit} className="flex flex-col gap-3 border-line border-t pt-5">
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 p-0 text-body-md font-semibold text-ink">{T.rate}</legend>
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
        <Button
          type="submit"
          variant="ghost"
          size="md"
          className="self-start"
          disabled={rate.isPending}
        >
          {rate.isPending ? T.sending : T.send}
        </Button>
      ) : null}
    </form>
  );
}

function StarGlyph({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn("inline-flex", on ? "text-ink [&_path]:fill-yellow" : "text-ink-tertiary")}
    >
      <svg aria-hidden width="28" height="28" viewBox="0 0 24 24" fill="none">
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
