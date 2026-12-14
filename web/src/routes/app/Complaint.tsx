// Gửi khiếu nại cước (NT-18, story 8.4 phần 8.4): mở từ Chi tiết chuyến của chính mình. Nội dung
// 10 đến 2.000 ký tự, số tiền mong hoàn từ 0 tới Cước của Chuyến (app kiểm trước, server kiểm lại).
// Gửi xong sang màn của khiếu nại vừa tạo; Chuyến đã có khiếu nại chờ xử lý thì server trả 409.
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError } from "@/api/client";
import { useSubmitComplaint } from "@/api/support";
import { type TripOut, useTrip } from "@/api/trips";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";
import { errorText } from "@/copy/errors";
import { COMPLAINT_TEXT as T } from "@/copy/support";
import { COMPLAINT_MAX, caseSlug, complaintProblems } from "@/lib/cases";
import { formatNumber } from "@/lib/format";
import { parseAmount } from "@/lib/topup";
import { cn } from "@/lib/utils";
import { formatWhen } from "@/lib/when";
import { AppPage } from "./AppPage";
import { APP_PATHS, casePath } from "./paths";
import { StatusScreen } from "./StatusScreen";

export default function Complaint() {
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
            <Link to={APP_PATHS.trips}>{T.back}</Link>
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
            <Link to={APP_PATHS.trip}>{T.back}</Link>
          </Button>
        }
      />
    );
  }
  return <Form trip={t} fare={t.fare.total} />;
}

function Form({ trip, fare }: { trip: TripOut; fare: number }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const submit = useSubmitComplaint(qc);
  const [content, setContent] = useState("");
  const [amount, setAmount] = useState("");
  const [tried, setTried] = useState(false);
  const contentId = useId();
  const contentHelpId = useId();
  const problems = complaintProblems(content, amount, fare);
  const shown = tried ? problems : {};

  const send = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (problems.content || problems.amount) return;
    submit.mutate(
      { trip_id: trip.id, content: content.trim(), amount: parseAmount(amount) ?? 0 },
      {
        onSuccess: (c) =>
          navigate(casePath(caseSlug("complaint"), c.id), { replace: true, state: { sent: true } }),
      },
    );
  };

  const contentError = shown.content ? T.problem[shown.content] : null;
  const amountError =
    shown.amount === "max" ? T.problem.max(fare) : shown.amount ? T.problem[shown.amount] : null;
  const serverError =
    submit.error instanceof ApiError
      ? errorText(submit.error.code)
      : submit.error
        ? errorText(null)
        : null;
  const back = APP_PATHS.tripDetail(trip.id);

  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={T.trip(trip.vehicle_code, formatWhen(trip.started_at), fare)}
      back={{ to: back, label: T.back }}
    >
      <form noValidate onSubmit={send} className="flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={contentId} className="text-body-md font-medium text-ink">
            {T.contentLabel}
          </label>
          <textarea
            id={contentId}
            aria-invalid={contentError ? true : undefined}
            aria-describedby={contentHelpId}
            rows={5}
            maxLength={COMPLAINT_MAX}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className={cn(
              "w-full resize-y rounded-md border-[1.5px] bg-card px-4 py-3 text-body-lg text-ink",
              contentError
                ? "border-danger-strong"
                : "border-line hover:border-ink-tertiary focus-visible:border-ink",
            )}
          />
          <p
            id={contentHelpId}
            className={cn(
              "m-0 flex justify-between gap-4 text-help",
              contentError ? "text-danger-strong" : "text-ink-tertiary",
            )}
          >
            <span>{contentError ?? T.contentHint}</span>
            <span className="shrink-0 num">{T.counter(formatNumber(content.trim().length))}</span>
          </p>
        </div>
        <TextField
          label={T.amountLabel}
          hint={T.amountHint(fare)}
          error={amountError}
          value={amount}
          inputMode="numeric"
          autoComplete="off"
          placeholder={T.amountPlaceholder}
          onChange={(e) => setAmount(e.target.value)}
          trailing={<span className="px-3 text-body-lg text-ink-tertiary">đ</span>}
        />
        <p className="m-0 text-pretty text-body-md text-ink-secondary">{T.note}</p>
        {serverError ? (
          <p role="alert" className="m-0 text-pretty text-body-md text-danger-strong">
            {serverError}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={submit.isPending}>
          {submit.isPending ? T.sending : T.submit}
        </Button>
      </form>
    </AppPage>
  );
}
