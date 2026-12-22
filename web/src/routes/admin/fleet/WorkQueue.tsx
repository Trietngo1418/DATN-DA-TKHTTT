// Khung trái của bản đồ đội xe (audit 22/12, thay "Hàng việc" và "Tình hình"): xếp theo điều phải làm,
// không theo thứ tự phiếu. Việc khẩn; bãi thiếu xe và lệnh chở; xe hỏng vẫn cho thuê; xe cần sạc; việc
// khác chưa ai nhận; việc đang có người làm. Không giấu việc nào: khung dài thì cuộn bên trong. Một nút
// tô đầy duy nhất là "Chép lệnh chở".
import { type ReactNode, useMemo, useState } from "react";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { SHELL_TEXT, MONITOR_TEXT as T } from "@/copy/admin";
import { errorText } from "@/copy/errors";
import { lowFirst, SHIFT_TEXT as S, stationShort } from "@/copy/reportDecide";
import { RISK_TEXT } from "@/copy/risk";
import { MAINTENANCE_BLOCK_TEXT } from "@/copy/vehiclePanel";
import { cn } from "@/lib/utils";
import type { CampusKey } from "@/map/campuses";
import { ConfirmPair } from "../ConfirmPair";
import { CopyOrder } from "../reports/sheet";
import { useEnterMaintenance } from "../risk/queries";
import { usePerms } from "../shell";
import { damageKind, groupJobs, type Lot, type LotPlan } from "./boardData";
import type { StaffVehicle } from "./fleetData";
import { isCleared, jobsByLateness, type WorkItem, workDetail, workWhat } from "./monitorData";
import { useClaimJob, useWorkQueue } from "./monitorQueries";
import { blockReasons } from "./panelData";

const upFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lotName = (name: string | null) => (name ? upFirst(stationShort(name)) : null);

/** Một nhóm việc: đường kẻ ngăn, tiêu đề đậm. */
function Group({ title, children }: { title?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-line border-t pt-3.5 first:border-t-0 first:pt-0">
      {title ? <h3 className="m-0 font-semibold text-body-md text-ink">{title}</h3> : null}
      {children}
    </section>
  );
}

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

function Shortage({
  plan,
  skip,
  onPickLot,
}: {
  plan: LotPlan;
  /** Mã xe không chở theo bãi: xe đang hỏng, xe cần kiểm. */
  skip: ReadonlyMap<string, readonly string[]>;
  onPickLot: (id: string) => void;
}) {
  if (!plan.worst) return null;
  const to = plan.worst.name;
  const n = plan.moves.reduce((a, m) => a + m.n, 0);
  const codes = plan.moves.flatMap((m) => skip.get(m.from.id) ?? []);
  const [, month, day] = plan.day.split("-").map(Number);
  const order = [
    S.order(
      plan.moves.map((m) => S.movePart(m.n, lowFirst(stationShort(m.from.name)))),
      to,
      T.hour(plan.hour),
      `${day}/${month}`,
    ),
    codes.length ? S.orderSkip(codes.join(", ")) : null,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <Group>
      <h2 className="m-0 text-balance font-display-type text-[34px] text-danger-strong uppercase leading-[1.04] num">
        {T.lead(stationShort(to), -plan.worst.gap)}
      </h2>
      <p className="m-0 mt-2.5 mb-1 font-semibold text-body-md text-ink">{T.barsAt(plan.when)}</p>
      <ul className="m-0 list-none p-0">
        {plan.lots.map((l) => (
          <LotRow key={l.id} lot={l} onPick={() => onPickLot(l.id)} />
        ))}
      </ul>
      {plan.moves.length ? (
        <>
          <ul className="m-0 mt-2 mb-3 flex list-none flex-col gap-1 p-0 text-body-md text-ink">
            {plan.moves.map((m) => (
              <li key={m.from.id} className="flex justify-between gap-3">
                <span>
                  {lotName(m.from.name)} <span aria-hidden>→</span>{" "}
                  <span className="sr-only">{T.moveTo}</span>
                  {lotName(to)}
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
    </Group>
  );
}

/** Một việc: tên bấm mở xe, dòng phụ, nút viền bên phải. */
function JobRow({
  title,
  meta,
  late,
  onPick,
  action,
  error,
  stack = false,
}: {
  title: ReactNode;
  meta?: string | null;
  late?: string | null;
  onPick: () => void;
  action?: ReactNode;
  error?: string | null;
  /** Dòng phụ luôn xuống dòng (việc có tên dài). */
  stack?: boolean;
}) {
  return (
    <li className="py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <button
          type="button"
          onClick={onPick}
          className="-mx-2 min-h-10 min-w-0 flex-1 cursor-pointer rounded-md px-2 py-1 text-left text-body-md text-ink hover:bg-mist"
        >
          {title}
          {meta ? (
            <span className={cn("text-ink-secondary", stack ? "block" : "max-[1439px]:block")}>
              <span aria-hidden className={stack ? "hidden" : "max-[1439px]:hidden"}>
                {" · "}
              </span>
              {meta}
            </span>
          ) : null}
          {late ? <span className="block text-danger-strong num">{late}</span> : null}
        </button>
        {action}
      </div>
      {error ? (
        <p role="alert" className="m-0 mt-1 text-body-md text-danger-strong">
          {error}
        </p>
      ) : null}
    </li>
  );
}

export function WorkQueue({
  campus,
  vehicles,
  plan,
  skip,
  onPickVehicle,
  onPickStation,
}: {
  campus: CampusKey;
  /** Mọi Xe (mọi Cơ sở). */
  vehicles: readonly StaffVehicle[];
  plan: LotPlan | null;
  skip: ReadonlyMap<string, readonly string[]>;
  onPickVehicle: (id: string) => void;
  onPickStation: (id: string) => void;
}) {
  const queue = useWorkQueue();
  const perms = usePerms();
  const claim = useClaimJob();
  const enter = useEnterMaintenance();
  const [asking, setAsking] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const byId = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const campusOf = useMemo(() => new Map(vehicles.map((v) => [v.id, v.campus])), [vehicles]);
  const now = Date.now();
  const jobs = jobsByLateness(queue.data ?? [], campus, now, campusOf);
  const g = groupJobs(jobs, (id) => byId.get(id)?.status, now);

  const fail = (key: string, text: string | null) =>
    setErrors(({ [key]: _, ...rest }) => (text ? { ...rest, [key]: text } : rest));
  const runClaim = async (key: string, items: readonly WorkItem[]) => {
    fail(key, null);
    // Lần lượt: một việc lỗi (vừa có người nhận) không chặn các việc còn lại.
    for (const i of items) {
      try {
        await claim.mutateAsync(i);
      } catch (e) {
        fail(key, errorText(e instanceof ApiError ? e.code : null));
      }
    }
  };
  const claimable = (i: WorkItem) =>
    i.status === "new" &&
    !isCleared(i, now) &&
    perms.has(i.kind === "alert" ? "alert.handle" : "damage.handle");
  const claimButton = (key: string, items: readonly WorkItem[]) =>
    items.every(claimable) ? (
      <Button
        variant="ghost"
        size="md"
        disabled={claim.isPending}
        onClick={() => void runClaim(key, items)}
      >
        {T.claim}
      </Button>
    ) : null;

  const maintain = (i: WorkItem) => {
    fail(i.vehicle_id, null);
    setAsking(null);
    enter.mutate(i.vehicle_id, {
      onError: (e) => {
        const why = blockReasons(e)
          ?.map((r) => MAINTENANCE_BLOCK_TEXT[r])
          .join(" ");
        fail(
          i.vehicle_id,
          RISK_TEXT.blocked(
            i.vehicle_code,
            why || errorText(e instanceof ApiError ? e.code : null),
          ),
        );
      },
    });
  };

  const single = (i: WorkItem) => {
    const d = workDetail(i, now);
    return (
      <JobRow
        key={`${i.kind}:${i.id}`}
        title={<b className="font-semibold">{workWhat(i)}</b>}
        stack
        meta={d.text}
        late={d.late}
        onPick={() => onPickVehicle(i.vehicle_id)}
        action={claimButton(i.id, [i])}
        error={errors[i.id]}
      />
    );
  };

  const calm = !!queue.data && !jobs.length && !plan?.worst;
  return (
    <section
      aria-label={T.queueTitle}
      className="pointer-events-auto flex min-h-0 w-full shrink flex-col gap-3.5 overflow-y-auto rounded-xl bg-card p-5 text-ink"
    >
      {g.urgent.length ? (
        <Group>
          <ul className="m-0 list-none p-0">{g.urgent.map(single)}</ul>
        </Group>
      ) : null}
      {plan?.worst ? <Shortage plan={plan} skip={skip} onPickLot={onPickStation} /> : null}
      {queue.isPending ? (
        <ListSkeleton label={T.loading} rows={3} />
      ) : queue.isError && !queue.data ? (
        <LoadError
          compact
          text={T.loadError}
          retry={SHELL_TEXT.retry}
          onRetry={() => queue.refetch()}
        />
      ) : null}
      {calm ? <p className="m-0 text-body-md text-ink">{T.calm}</p> : null}
      {g.rented.length ? (
        <Group title={T.rentedTitle}>
          <ul className="m-0 list-none p-0">
            {g.rented.map((i) => (
              <JobRow
                key={i.id}
                title={
                  <>
                    <b className="mr-2 font-semibold num">{i.vehicle_code}</b>
                    {damageKind(i.category) ?? ""}
                  </>
                }
                meta={lotName(i.station_name)}
                onPick={() => onPickVehicle(i.vehicle_id)}
                action={
                  !perms.has("fleet.command") ? null : asking === i.vehicle_id ? (
                    <ConfirmPair
                      confirm={RISK_TEXT.enter}
                      pending={enter.isPending}
                      onConfirm={() => maintain(i)}
                      onCancel={() => setAsking(null)}
                    />
                  ) : (
                    <Button
                      variant="ghost"
                      size="md"
                      disabled={enter.isPending}
                      onClick={() => setAsking(i.vehicle_id)}
                    >
                      {enter.isPending && enter.variables === i.vehicle_id
                        ? RISK_TEXT.entering
                        : RISK_TEXT.enter}
                    </Button>
                  )
                }
                error={errors[i.vehicle_id]}
              />
            ))}
          </ul>
        </Group>
      ) : null}
      {g.charge.length ? (
        <Group
          title={
            <>
              {T.chargeTitle}
              {g.charge.length === 1 && g.charge[0].station ? (
                <span className="font-normal text-ink-secondary">
                  {" · "}
                  {lotName(g.charge[0].station)}
                </span>
              ) : null}
            </>
          }
        >
          <ul className="m-0 list-none p-0">
            {g.charge.map((c) => {
              const key = `charge:${c.station}`;
              return (
                <li key={key} className="py-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1 text-body-md">
                      {c.items.map((i) => (
                        <button
                          key={i.id}
                          type="button"
                          onClick={() => onPickVehicle(i.vehicle_id)}
                          className="-ml-2 min-h-10 cursor-pointer whitespace-nowrap rounded-md px-2 hover:bg-mist num"
                        >
                          <b className="font-semibold">{i.vehicle_code}</b>{" "}
                          {T.percent(byId.get(i.vehicle_id)?.battery_pct ?? 0)}
                        </button>
                      ))}
                      {g.charge.length > 1 && c.station ? (
                        <span className="w-full text-ink-secondary">{lotName(c.station)}</span>
                      ) : null}
                    </span>
                    {claimButton(key, c.items)}
                  </div>
                  {errors[key] ? (
                    <p role="alert" className="m-0 mt-1 text-body-md text-danger-strong">
                      {errors[key]}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Group>
      ) : null}
      {g.other.length ? (
        <Group>
          <ul className="m-0 list-none p-0">{g.other.map(single)}</ul>
        </Group>
      ) : null}
      {g.doing.length ? (
        <Group>
          <ul className="m-0 list-none p-0">
            {g.doing.map((i) => {
              const late = workDetail(i, now).late;
              return (
                <li key={`${i.kind}:${i.id}`}>
                  <button
                    type="button"
                    onClick={() => onPickVehicle(i.vehicle_id)}
                    className="-mx-2 flex min-h-10 w-[calc(100%+16px)] cursor-pointer items-center justify-between gap-3 rounded-md px-2 text-left text-body-md text-ink-secondary hover:bg-mist"
                  >
                    <span className="min-w-0">
                      {i.kind === "damage" ? T.repairing(i.vehicle_code) : workWhat(i)}
                      {i.assignee_name ? ` · ${i.assignee_name}` : ""}
                    </span>
                    {late ? <span className="shrink-0 num">{late}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </Group>
      ) : null}
    </section>
  );
}
