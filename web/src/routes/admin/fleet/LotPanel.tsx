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

/** Bãi: xe dùng được là vạch đặc, xe còn thiếu là vạch viền đỏ, xe dư là vạch xám. */
function LotRow({ lot, onPick }: { lot: Lot; onPick: () => void }) {
  const bars = Math.max(lot.usable, lot.need);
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
                  : i < lot.need
                    ? "bg-ink"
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
          {lot.gap < 0 ? T.lotShort(-lot.gap) : lot.gap > 0 ? T.lotSpare(lot.gap) : T.lotEven}
        </span>
      </button>
    </li>
  );
}

export function LotPanel({
  plan,
  skip,
  onPickLot,
}: {
  plan: LotPlan;
  /** Mã xe không chở theo bãi: xe đang hỏng, xe cần kiểm. */
  skip: ReadonlyMap<string, readonly string[]>;
  onPickLot: (id: string) => void;
}) {
  const { worst } = plan;
  const n = plan.moves.reduce((a, m) => a + m.n, 0);
  const codes = plan.moves.flatMap((m) => skip.get(m.from.id) ?? []);
  const [, month, day] = plan.day.split("-").map(Number);
  const order = worst
    ? [
        S.order(
          plan.moves.map((m) => S.movePart(m.n, lowFirst(stationShort(m.from.name)))),
          worst.name,
          T.hour(plan.hour),
          `${day}/${month}`,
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
          <ul className="m-0 mt-2 mb-3 flex list-none flex-col gap-1 p-0 text-body-md text-ink">
            {plan.moves.map((m) => (
              <li key={m.from.id} className="flex justify-between gap-3">
                <span>
                  {lotName(m.from.name)} <span aria-hidden>→</span>{" "}
                  <span className="sr-only">{T.moveTo}</span>
                  {lotName(worst.name)}
                </span>
                <b className="font-semibold num">{S.vehicles(m.n)}</b>
              </li>
            ))}
          </ul>
          <CopyOrder key={order} label={S.copyOrder(n)} text={order} />
        </>
      ) : (
        <p className="m-0 mt-2 text-body-md text-ink">{S.noDonor}</p>
      )}
    </section>
  );
}
