// Khung trái của bản đồ đội xe: bãi nào thiếu xe, chở từ đâu (audit 22/12). Xe hỏng, pin yếu, cảnh báo
// nằm ở trang Việc cần làm; trên bản đồ chỉ còn thẻ mã xe và thông báo nổi. Một nút tô đầy duy nhất là
// "Chép lệnh chở". Chưa có dự báo thì không có khung.
import { MONITOR_TEXT as T } from "@/copy/admin";
import { lowFirst, SHIFT_TEXT as S, stationShort } from "@/copy/reportDecide";
import { cn } from "@/lib/utils";
import { CopyOrder } from "../reports/sheet";
import type { Lot, LotPlan } from "./boardData";

const lotName = (name: string) => {
  const s = stationShort(name);
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Bãi: vạch đặc là xe phải giữ, viền đỏ là xe còn thiếu, vàng là xe cần kiểm, xám là xe chở đi được. */
function LotRow({ lot, onPick }: { lot: Lot; onPick: () => void }) {
  const bars = Math.max(lot.usable, lot.need);
  const keep = lot.usable - lot.held - lot.spare;
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        className="-mx-2 grid min-h-9 w-[calc(100%+16px)] cursor-pointer grid-cols-[96px_minmax(0,1fr)_58px] items-center gap-2.5 rounded-md px-2 text-left text-body-md text-ink hover:bg-mist"
      >
        <span className="truncate">{lotName(lot.name)}</span>
        <span aria-hidden className="flex gap-[3px]">
          {Array.from({ length: bars }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: vạch xe không có mã
              key={i}
              className={cn(
                "h-3.5 min-w-0 max-w-[9px] flex-1 rounded-[3px]",
                i >= lot.usable
                  ? "border-[1.5px] border-danger"
                  : i < keep
                    ? "bg-ink"
                    : i < keep + lot.held
                      ? "bg-warning"
                      : "bg-line",
              )}
            />
          ))}
        </span>
        <span
          className={cn(
            "whitespace-nowrap text-right font-semibold num",
            lot.gap < 0 ? "text-danger-strong" : "text-ink",
          )}
        >
          {lot.gap < 0 ? T.lotShort(-lot.gap) : lot.spare > 0 ? T.lotSpare(lot.spare) : T.lotEven}
        </span>
      </button>
    </li>
  );
}

export function LotPanel({
  plan,
  skip,
  checks,
  onPickLot,
}: {
  plan: LotPlan;
  /** Mã xe không chở theo bãi: xe đang hỏng, xe cần kiểm. */
  skip: ReadonlyMap<string, readonly string[]>;
  /** Mã xe cần kiểm theo bãi: lý do bãi dư nhiều mà chở được ít. */
  checks: ReadonlyMap<string, readonly string[]>;
  onPickLot: (id: string) => void;
}) {
  const { worst } = plan;
  const held = plan.lots.filter((l) => l.held > 0).flatMap((l) => checks.get(l.id) ?? []);
  // Vì sao chở không đủ: khung kế tiếp cần xe; vạch vàng là xe cần kiểm, phải giữ lại.
  const why = (
    <>
      {plan.keeps.map((l) => (
        <p key={l.id} className="m-0 mt-2 text-body-md text-ink-secondary">
          <span className="font-semibold text-ink">{lotName(l.name)}</span>{" "}
          {l.later ? T.needAt(l.later.when, l.later.need) : null}
        </p>
      ))}
      {held.length ? (
        <p className="m-0 mt-2 flex items-baseline gap-2 text-body-md text-ink-secondary">
          <span aria-hidden className="h-3 w-[9px] shrink-0 rounded-[3px] bg-warning" />
          <span>
            <span className="font-semibold text-ink num">{held.join(", ")}</span> {S.keyHeld}
          </span>
        </p>
      ) : null}
    </>
  );
  const n = plan.moves.reduce((a, m) => a + m.n, 0);
  const codes = [...new Set(plan.moves.flatMap((m) => skip.get(m.from.id) ?? []))];
  const receivers = [...new Set(plan.moves.map((m) => m.to))];
  const [, month, day] = plan.day.split("-").map(Number);
  const order = worst
    ? [
        ...receivers.map((to) =>
          S.order(
            plan.moves
              .filter((m) => m.to === to)
              .map((m) => S.movePart(m.n, lowFirst(stationShort(m.from.name)))),
            to.name,
            T.hour(plan.hour),
            `${day}/${month}`,
          ),
        ),
        codes.length ? S.orderSkip(codes.join(", ")) : null,
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  return (
    <section
      aria-label={T.barsAt(plan.when)}
      className="pointer-events-auto min-h-0 w-full shrink overflow-y-auto rounded-xl bg-card p-5 text-ink"
    >
      <h2
        className={cn(
          "m-0 text-balance font-display-type text-[34px] uppercase leading-[1.04] num",
          worst ? "text-danger-strong" : "text-ink",
        )}
      >
        {worst ? T.lead(stationShort(worst.name), -worst.gap) : T.enough}
      </h2>
      <p className="m-0 mt-2.5 mb-1 font-semibold text-body-md text-ink">{T.barsAt(plan.when)}</p>
      <ul className="m-0 list-none p-0">
        {plan.lots.map((l) => (
          <LotRow key={l.id} lot={l} onPick={() => onPickLot(l.id)} />
        ))}
      </ul>
      {!worst ? null : plan.moves.length ? (
        <>
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-body-md text-ink">
            {plan.moves.map((m) => (
              <li key={`${m.from.id}-${m.to.id}`} className="flex justify-between gap-3">
                <span>
                  {lotName(m.from.name)} <span aria-hidden>→</span>{" "}
                  <span className="sr-only">{T.moveTo}</span>
                  {lotName(m.to.name)}
                </span>
                <b className="font-semibold num">{S.vehicles(m.n)}</b>
              </li>
            ))}
          </ul>
          {why}
          <div className="mt-3">
            <CopyOrder key={order} label={S.copyOrder(n)} text={order} />
          </div>
        </>
      ) : (
        <>
          <p className="m-0 mt-2 text-body-md text-ink">{S.noDonor}</p>
          {why}
        </>
      )}
    </section>
  );
}
