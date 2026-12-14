// Một khiếu nại hoặc Báo hỏng của tôi (NT-23): nội dung đã gửi, trạng thái, kết quả (số tiền được
// hoàn, lúc trả lời) và lối về Chi tiết chuyến. Mục của người khác: server trả 403. Vừa gửi khiếu
// nại xong (state `sent`) thì một dòng xác nhận ở đầu.
import { Link, useLocation, useParams } from "react-router";
import { ApiError } from "@/api/client";
import { type CaseOut, useCase } from "@/api/support";
import { Button } from "@/components/Button";
import { errorText } from "@/copy/errors";
import { CASE_KIND_TEXT, CASE_TEXT as T } from "@/copy/support";
import { caseKindOf, caseState, resultAmount } from "@/lib/cases";
import { formatMoney } from "@/lib/format";
import { formatWhen } from "@/lib/when";
import { AppPage } from "./AppPage";
import { CaseStatusTag } from "./Cases";
import { APP_PATHS } from "./paths";
import { StatusScreen } from "./StatusScreen";

export default function CaseDetail() {
  const params = useParams();
  const kind = caseKindOf(params.kind) ?? "complaint";
  const known = caseKindOf(params.kind) !== null;
  const item = useCase(kind, params.id ?? "");
  const title = T.documentTitle(CASE_KIND_TEXT[kind]);

  const err = item.error instanceof ApiError ? item.error : null;
  if (!known || (err && [403, 404, 422].includes(err.status))) {
    return (
      <StatusScreen
        documentTitle={title}
        tone="failed"
        title={err?.status === 403 ? errorText("FORBIDDEN") : T.missing}
        actions={
          <Button asChild className="w-full">
            <Link to={APP_PATHS.support}>{T.back}</Link>
          </Button>
        }
      />
    );
  }
  const c = item.data;
  if (!c) {
    return (
      <StatusScreen
        documentTitle={title}
        tone={item.isError ? "failed" : "waiting"}
        title={item.isError ? T.error : T.loading}
        actions={
          item.isError ? (
            <Button className="w-full" onClick={() => item.refetch()}>
              {T.retry}
            </Button>
          ) : null
        }
      />
    );
  }
  return <Detail c={c} title={title} />;
}

function Detail({ c, title }: { c: CaseOut; title: string }) {
  const sent = (useLocation().state as { sent?: boolean } | null)?.sent === true;
  const state = caseState(c.kind, c.status);
  const requested = resultAmount(c.result, "requested_amount");
  const refund = resultAmount(c.result, "refund_amount");
  const decidedAt = typeof c.result.decided_at === "string" ? c.result.decided_at : null;
  const note =
    c.kind === "complaint"
      ? state === "accepted"
        ? T.acceptedNote
        : state === "rejected"
          ? T.rejectedNote
          : T.pendingNote
      : null;

  return (
    <AppPage
      documentTitle={title}
      headline={CASE_KIND_TEXT[c.kind]}
      lede={T.meta(c.vehicle_code, formatWhen(c.created_at))}
      back={{ to: APP_PATHS.support, label: T.back }}
    >
      <div className="flex flex-col gap-6">
        {sent ? (
          <p role="status" className="m-0 rounded-xl bg-mint px-4 py-3 text-body-md text-ink">
            {T.sent}
          </p>
        ) : null}
        <dl className="m-0 flex flex-col">
          <div className="flex items-center justify-between gap-4 border-line border-t py-3">
            <dt className="text-body-md text-ink-secondary">{T.status}</dt>
            <dd className="m-0">
              <CaseStatusTag c={c} />
            </dd>
          </div>
          {requested !== null ? <Row label={T.requested} value={formatMoney(requested)} /> : null}
          {refund !== null ? <Row label={T.refund} value={formatMoney(refund)} strong /> : null}
          {decidedAt ? (
            <Row
              label={c.kind === "complaint" ? T.decidedAt : T.doneAt}
              value={formatWhen(decidedAt)}
            />
          ) : null}
        </dl>
        {note ? <p className="m-0 text-pretty text-body-md text-ink-secondary">{note}</p> : null}
        <section className="flex flex-col gap-2">
          <h2 className="m-0 font-mono text-label-mono font-normal uppercase text-ink-tertiary">
            {T.content}
          </h2>
          <p className="m-0 whitespace-pre-line text-pretty text-body-lg text-ink">{c.content}</p>
        </section>
        {c.trip_id ? (
          <Button asChild variant="ghost" className="self-start">
            <Link to={APP_PATHS.tripDetail(c.trip_id)}>{T.toTrip}</Link>
          </Button>
        ) : null}
      </div>
    </AppPage>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-line border-t py-3">
      <dt className="text-body-md text-ink-secondary">{label}</dt>
      <dd
        className={`m-0 text-right num ${strong ? "text-body-lg font-semibold text-ink" : "text-body-md text-ink"}`}
      >
        {value}
      </dd>
    </div>
  );
}
