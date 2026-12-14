// Khiếu nại và báo hỏng (NT-23, story 8.6 phần 8.6): khiếu nại cước và phiếu Báo hỏng của chính
// mình, mới nhất trước, mỗi dòng có loại, mã xe, lúc gửi, trạng thái ("Đã chấp nhận · hoàn
// 1.600đ"). Chạm một dòng xem lại nội dung đã gửi và kết quả. Không có trường AI hay ghi chú nội bộ.
import { Link } from "react-router";
import { type CaseOut, useCases } from "@/api/support";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { DAMAGE_CATEGORY_TEXT } from "@/copy/damage";
import { CASE_KIND_TEXT, CASE_STATE_TEXT, CASES_TEXT as T } from "@/copy/support";
import { caseOpen, caseSlug, caseState, resultAmount } from "@/lib/cases";
import { cn } from "@/lib/utils";
import { formatWhen } from "@/lib/when";
import { AppPage } from "./AppPage";
import { APP_PATHS, casePath } from "./paths";

/** Nhãn trạng thái của một mục; khiếu nại được hoàn tiền thì kèm số tiền. */
export function caseStatusText(c: Pick<CaseOut, "kind" | "status" | "result">): string {
  const state = caseState(c.kind, c.status);
  const refund = state === "accepted" ? resultAmount(c.result, "refund_amount") : null;
  return refund !== null
    ? `${CASE_STATE_TEXT[state]} · ${T.refund(refund)}`
    : CASE_STATE_TEXT[state];
}

export function CaseStatusTag({ c }: { c: Pick<CaseOut, "kind" | "status" | "result"> }) {
  const state = caseState(c.kind, c.status);
  return (
    <span
      className={cn(
        "inline-flex rounded-pill px-2.5 py-1 text-body-sm font-semibold whitespace-nowrap",
        caseOpen(state)
          ? "bg-yellow text-ink"
          : state === "rejected"
            ? "bg-mist text-ink-secondary"
            : "bg-mint text-ink",
      )}
    >
      {caseStatusText(c)}
    </span>
  );
}

/** Báo hỏng không ghi mô tả thì dòng phụ hiện loại lỗi. */
function caseCategoryText(c: CaseOut): string {
  const cat = c.result.category;
  return typeof cat === "string" && cat in DAMAGE_CATEGORY_TEXT
    ? DAMAGE_CATEGORY_TEXT[cat as keyof typeof DAMAGE_CATEGORY_TEXT]
    : "";
}

function CaseRow({ c }: { c: CaseOut }) {
  return (
    <li className="border-line border-t first:border-t-0">
      <Link
        to={casePath(caseSlug(c.kind), c.id)}
        className="-mx-3 flex min-h-touch items-center justify-between gap-4 rounded-lg px-3 py-3 text-ink no-underline hover:bg-mist focus-visible:bg-mist"
      >
        <div className="flex min-w-0 flex-col gap-1">
          <p className="m-0 text-body-sm text-ink-tertiary num">{formatWhen(c.created_at)}</p>
          <p className="m-0 text-body-lg font-medium text-ink">
            {CASE_KIND_TEXT[c.kind]}
            {c.vehicle_code ? (
              <>
                {" · "}
                <span className="whitespace-nowrap">{c.vehicle_code}</span>
              </>
            ) : null}
          </p>
          <p className="m-0 line-clamp-2 text-pretty text-body-md text-ink-secondary">
            {c.content || caseCategoryText(c)}
          </p>
          <span>
            <CaseStatusTag c={c} />
          </span>
        </div>
        <Icon name="chev" size={18} className="shrink-0 text-ink-tertiary" />
      </Link>
    </li>
  );
}

export default function Cases() {
  const cases = useCases();
  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      back={{ to: APP_PATHS.map, label: T.back }}
    >
      {cases.isPending ? (
        <p role="status" className="m-0 text-body-lg text-ink-secondary">
          {T.loading}
        </p>
      ) : cases.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="m-0 text-body-lg text-ink">{T.error}</p>
          <Button variant="ghost" size="md" onClick={() => cases.refetch()}>
            {T.retry}
          </Button>
        </div>
      ) : cases.data.length > 0 ? (
        <ul aria-label={T.list} className="m-0 list-none p-0">
          {cases.data.map((c) => (
            <CaseRow key={`${c.kind}:${c.id}`} c={c} />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-4">
          <p className="m-0 text-pretty text-body-lg text-ink">{T.empty}</p>
          <p className="m-0 text-pretty text-body-md text-ink-secondary">{T.emptyNote}</p>
          <Button asChild>
            <Link to={APP_PATHS.trips}>{T.toTrips}</Link>
          </Button>
        </div>
      )}
    </AppPage>
  );
}
