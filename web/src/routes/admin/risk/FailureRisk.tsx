// Màn Nguy cơ hỏng (QT-08, story 11.5, FR-49, FR-25), bản 21/12/2026: một tờ ra quyết định như ba tab
// Báo cáo. Câu đầu: số xe trong 10 xe đầu cần kiểm trước khi cho thuê tiếp, chỗ hỏng lặp lại nhiều
// nhất, nút chép danh sách gom theo bãi cho đội kỹ thuật. Ngay dưới: báo hỏng chưa ai nhận trên xe
// vẫn cho thuê (hỏng chắc chắn, gấp hơn dự đoán). Mỗi xe trong 10 xe đầu một dòng việc: loại hỏng
// 90 ngày, số lần đã sửa, bãi, nút viền "Vào bảo trì" có hỏi lại (hệ thống không tự chuyển). Cột phải:
// danh sách này trúng hơn kiểm theo km bao nhiêu, đo trên lịch sử, học tới ngày nào. 40 xe còn lại
// gập; mỗi dòng bấm cả dòng mở chi tiết Xe. Không hiện điểm `risk` (không phải xác suất).
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { NAV_TEXT as N, SHELL_TEXT } from "@/copy/admin";
import { DAMAGE_CATEGORY_TEXT } from "@/copy/damage";
import { errorText } from "@/copy/errors";
import { SHIFT_TEXT as S } from "@/copy/reportDecide";
import { RISK_DECIDE as D, RISK_TEXT as T } from "@/copy/risk";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { MAINTENANCE_BLOCK_TEXT } from "@/copy/vehiclePanel";
import { formatDecimal, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ConfirmPair } from "../ConfirmPair";
import { blockReasons } from "../fleet/panelData";
import { ADMIN_PATHS } from "../nav";
import { ErrorBars, TenDots } from "../reports/decisionCharts";
import { useForecasts } from "../reports/queries";
import { inCampus, shortDay, vnDate } from "../reports/reportData";
import { CopyOrder, Lead, Num, OutlineLink, SectionHead, Sheet, TaskRow } from "../reports/sheet";
import { clashText, donorClashes, shiftDay, shiftPlans, stationDays } from "../reports/shiftPlan";
import { AdminToolbar, usePerms } from "../shell";
import { Card, PillSelect } from "../ui";
import { mlKeys, useEnterMaintenance, useFailureRisk, useRerun } from "./queries";
import {
  checkList,
  commonKinds,
  factorsText,
  kindsText,
  type RiskItem,
  type RiskList,
  TOP,
  toCheck,
  trustNumbers,
} from "./riskData";

const CAMPUSES = ["N", "A", "B"] as const;
type CampusFilter = (typeof CAMPUSES)[number] | "all";

const vehiclePath = (id: string) => `${ADMIN_PATHS.vehicles}/${id}`;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const day = (iso: string) => shortDay(vnDate(iso));

export function FailureRisk() {
  const perms = usePerms();
  const [sp, setSp] = useSearchParams();
  const raw = sp.get("co-so");
  const campus: CampusFilter = CAMPUSES.includes(raw as never) ? (raw as CampusFilter) : "all";
  const list = useFailureRisk();
  const rerun = useRerun(
    "/api/v1/staff/failure-risk/runs",
    mlKeys.risk,
    list.data?.running_run_id ?? null,
  );
  const enter = useEnterMaintenance();
  // Kết quả lệnh vào bảo trì, hiện ngay dưới dòng xe vừa bấm.
  const [note, setNote] = useState<{ id: string; ok: boolean; text: string } | null>(null);
  // Xe đang được hỏi lại trước khi vào bảo trì (bấm một lần chưa chạy).
  const [asking, setAsking] = useState<string | null>(null);
  const [showRest, setShowRest] = useState(false);
  const canRerun = perms.has("settings.manage");
  const canCommand = perms.has("fleet.command");

  const items = useMemo(
    () => (list.data?.items ?? []).filter((i) => campus === "all" || i.campus === campus),
    [list.data, campus],
  );
  // "10 xe đầu" là 10 hạng đầu của cả đội (mốc độ tin đo trên đó); lọc cơ sở chỉ bớt xe khỏi nhóm này.
  const top = items.filter((i) => i.rank <= TOP);
  const rest = items.filter((i) => i.rank > TOP);
  // Xe đang có chuyến chưa kéo được: vẫn ở danh sách, không tính vào số xe cần kiểm ngay.
  const check = toCheck(items).filter((i) => i.status !== "in_trip");
  const kinds = commonKinds(check);
  const unclaimed = (list.data?.unclaimed ?? []).filter(
    (u) => campus === "all" || u.campus === campus,
  );
  const unclaimedRow = unclaimed.length ? (
    <TaskRow tone="bad" action={<OutlineLink to={ADMIN_PATHS.damage}>{D.openDamage}</OutlineLink>}>
      {D.unclaimed(
        new Set(unclaimed.map((u) => u.vehicle_id)).size,
        unclaimed
          .map(
            (u) =>
              `${u.vehicle_code} ${DAMAGE_CATEGORY_TEXT[u.category].toLowerCase()} ${day(u.created_at)}`,
          )
          .join(", "),
      )}
    </TaskRow>
  ) : null;
  // Lệnh chở xe sáng mai (tab Vận hành) lấy xe ở bãi đang đỗ xe cần kiểm: báo ngay ở đây.
  const forecasts = useForecasts();
  const fcStations = (forecasts.data?.stations ?? []).filter((s) =>
    inCampus(s, campus === "all" ? null : campus),
  );
  const clashes = donorClashes(shiftPlans(stationDays(fcStations, shiftDay(new Date()))), check);

  const toMaintenance = (i: RiskItem) => {
    setNote(null);
    setAsking(null);
    enter.mutate(i.vehicle_id, {
      onSuccess: () => setNote({ id: i.vehicle_id, ok: true, text: T.entered(i.code) }),
      onError: (e) => {
        const why = blockReasons(e)
          ?.map((r) => MAINTENANCE_BLOCK_TEXT[r])
          .join(" ");
        setNote({
          id: i.vehicle_id,
          ok: false,
          text: T.blocked(i.code, why || errorText(e instanceof ApiError ? e.code : null)),
        });
      },
    });
  };
  const canEnter = (i: RiskItem) =>
    canCommand && i.status !== "maintenance" && i.status !== "in_trip";
  const action = (i: RiskItem) =>
    !canEnter(i) ? null : asking === i.vehicle_id ? (
      <ConfirmPair
        confirm={T.enter}
        pending={enter.isPending}
        onConfirm={() => toMaintenance(i)}
        onCancel={() => setAsking(null)}
      />
    ) : (
      <Button
        variant="ghost"
        size="md"
        disabled={enter.isPending}
        onClick={() => setAsking(i.vehicle_id)}
      >
        {enter.isPending && enter.variables === i.vehicle_id ? T.entering : T.enter}
      </Button>
    );

  const today = shortDay(vnDate(new Date()));
  return (
    <>
      <title>{SHELL_TEXT.title(N.failureRisk)}</title>
      <AdminToolbar title={N.failureRisk} />
      <div className="flex shrink-0 flex-wrap items-center gap-2 pb-3">
        <PillSelect<CampusFilter>
          label={T.campus}
          value={campus}
          options={[
            { value: "all", label: T.allCampuses },
            ...CAMPUSES.map((c) => ({ value: c, label: T.campusName(c) })),
          ]}
          onChange={(v) => {
            const next = new URLSearchParams(sp);
            if (v === "all") next.delete("co-so");
            else next.set("co-so", v);
            setSp(next, { replace: true });
          }}
        />
      </div>

      {list.isError && !list.data ? (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-body-md text-ink">{T.failed}</p>
          <Button size="md" onClick={() => list.refetch()}>
            {T.retry}
          </Button>
        </Card>
      ) : !list.data ? (
        <p role="status" className="text-body-md text-ink-secondary">
          {T.loading}
        </p>
      ) : list.data.items.length === 0 ? (
        <Card className="flex min-h-60 flex-col items-center justify-center gap-4 text-center">
          <p className="m-0 max-w-[48ch] text-pretty font-semibold text-ink text-title-dialog">
            {canRerun ? T.noRun : D.noRunPlain}
          </p>
          {canRerun ? (
            <Button size="md" disabled={rerun.running} onClick={rerun.start}>
              {rerun.running ? T.rerunning : T.rerun}
            </Button>
          ) : null}
          {rerun.failed ? (
            <p className="m-0 text-body-md text-danger-strong">{T.rerunFailed}</p>
          ) : null}
          {unclaimedRow ? (
            <div className="w-full max-w-[880px] text-left">{unclaimedRow}</div>
          ) : null}
        </Card>
      ) : (
        <Sheet>
          <div className="flex flex-col gap-8">
            {check.length ? (
              <Lead
                title={
                  <>
                    {D.leadPre} <Num tone="bad">{D.vehicles(check.length)}</Num> {D.leadPost}
                  </>
                }
                line={
                  kinds.length
                    ? D.leadKinds(kinds.map(([k, n]) => D.kindCars(k, n)).join(", "))
                    : null
                }
              />
            ) : (
              <Lead
                title={
                  !items.length
                    ? T.empty
                    : top.some((i) => i.status === "in_trip")
                      ? D.calmTrip
                      : T.calm
                }
              />
            )}
            {check.length ? (
              <CopyOrder
                label={D.copyList(check.length)}
                text={[
                  checkList(check, D.copyHead(today), D.noLot),
                  unclaimed.length
                    ? D.copyUnclaimed(
                        unclaimed
                          .map(
                            (u) =>
                              `${u.vehicle_code} (${DAMAGE_CATEGORY_TEXT[u.category].toLowerCase()})`,
                          )
                          .join(", "),
                      )
                    : null,
                ]
                  .filter(Boolean)
                  .join("\n")}
              />
            ) : null}
            {unclaimedRow || clashes.length ? (
              <ul className="m-0 list-none border-line border-y p-0">
                {unclaimedRow}
                {clashes.map((c) => (
                  <TaskRow
                    key={c.lot}
                    tone={c.left >= c.moved ? "warn" : "bad"}
                    action={<OutlineLink to={ADMIN_PATHS.reports}>{S.openShift}</OutlineLink>}
                  >
                    {clashText(c)}
                  </TaskRow>
                ))}
              </ul>
            ) : null}
          </div>

          {top.length ? (
            // Khổ dưới 1280: cột độ tin xuống dưới để danh sách không bị ép còn 270px.
            <div className="grid grid-cols-1 gap-12 xl:grid-cols-[minmax(0,1fr)_320px]">
              <section className="min-w-0">
                <SectionHead title={D.topTitle} sub={D.topSub} />
                <ol className="m-0 list-none border-line border-t p-0">
                  {top.map((i) => (
                    <TopRow
                      key={i.vehicle_id}
                      i={i}
                      action={action(i)}
                      note={note?.id === i.vehicle_id ? note : null}
                    />
                  ))}
                </ol>
                {rest.length ? (
                  <div className="flex flex-col gap-3 pt-6">
                    <Button
                      variant="ghost"
                      size="md"
                      className="self-start"
                      aria-expanded={showRest}
                      onClick={() => setShowRest((v) => !v)}
                    >
                      {showRest ? D.hideRest(rest.length) : D.showRest(rest.length)}
                    </Button>
                    {showRest ? (
                      <ul className="m-0 list-none border-line border-t p-0">
                        {rest.map((i) => (
                          <RestRow key={i.vehicle_id} i={i} />
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </section>
              <Trust data={list.data} canRun={canRerun} rerun={rerun} />
            </div>
          ) : null}
        </Sheet>
      )}
    </>
  );
}

/** Một xe trong 10 xe đầu: hạng, mã (mở chi tiết), loại, bãi; dòng dưới là việc cần kiểm. */
function TopRow({
  i,
  action,
  note,
}: {
  i: RiskItem;
  action: React.ReactNode;
  note: { ok: boolean; text: string } | null;
}) {
  const off = i.status === "maintenance";
  const why = kindsText(i);
  const repaired =
    i.repairs_90d > 0 && i.last_repair_at ? D.repaired(i.repairs_90d, day(i.last_repair_at)) : null;
  return (
    <li
      className={cn(
        "grid grid-cols-[32px_minmax(0,1fr)_auto] items-start gap-x-4 border-line border-b py-4 last:border-b-0",
        off && "text-ink-tertiary",
      )}
    >
      <span className="pt-0.5 text-right text-body-lg text-ink-tertiary num">{i.rank}</span>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-body-lg">
          <Link
            to={vehiclePath(i.vehicle_id)}
            className={cn(
              "font-semibold no-underline num hover:underline focus-visible:underline",
              off ? "text-ink-secondary" : "text-ink",
            )}
          >
            {i.code}
          </Link>
          <span className="text-ink-secondary">{VEHICLE_TYPE_TEXT[i.vehicle_type]}</span>
          {i.station_name ? <span className="text-ink-tertiary">· {i.station_name}</span> : null}
        </p>
        <p className={cn("m-0 text-body-md", off ? "text-ink-tertiary" : "text-ink-secondary")}>
          {off && i.maintenance_since
            ? D.inMaintenance(day(i.maintenance_since))
            : [why ? D.kinds(why) : cap(factorsText(i)), repaired].filter(Boolean).join(", ")}
        </p>
        {note ? (
          <p
            role={note.ok ? "status" : "alert"}
            className={cn("m-0 text-body-md", note.ok ? "text-ink" : "text-danger-strong")}
          >
            {note.text}
          </p>
        ) : null}
      </div>
      <span className="self-center">
        {i.status === "in_trip" ? (
          <span className="text-body-md text-ink-secondary">{D.inTrip}</span>
        ) : (
          action
        )}
      </span>
    </li>
  );
}

/** Xe ngoài 10 xe đầu: tra cứu, bấm cả dòng mở chi tiết Xe. */
function RestRow({ i }: { i: RiskItem }) {
  return (
    <li className="border-line border-b last:border-b-0">
      <Link
        to={vehiclePath(i.vehicle_id)}
        className="flex min-h-12 items-center gap-4 py-2 text-ink no-underline hover:bg-mist focus-visible:bg-mist"
      >
        <span className="w-8 shrink-0 text-right text-body-md text-ink-tertiary num">{i.rank}</span>
        <span className="w-14 shrink-0 font-semibold text-body-md num">{i.code}</span>
        <span className="min-w-0 flex-1 truncate text-body-md text-ink-secondary">
          {kindsText(i) ? D.kinds(kindsText(i)) : cap(factorsText(i))}
        </span>
        {i.status === "available" ? null : (
          <Badge status={i.status}>{VEHICLE_STATUS_TEXT[i.status]}</Badge>
        )}
        <span aria-hidden className="pr-2 text-ink-tertiary">
          ›
        </span>
      </Link>
    </li>
  );
}

/** Độ tin như tab Vận hành: thanh so cách cũ, một hàng chấm làm tròn, học tới ngày nào. */
function Trust({
  data,
  canRun,
  rerun,
}: {
  data: RiskList;
  canRun: boolean;
  rerun: ReturnType<typeof useRerun>;
}) {
  const ev = trustNumbers(data.evaluation);
  const until = data.data_end ? day(new Date(Date.parse(data.data_end) - 1).toISOString()) : null;
  const stale = data.data_end ? Date.now() - Date.parse(data.data_end) > 2 * 86_400_000 : false;
  if (!ev) return <aside className="text-body-md text-ink-secondary">{T.trustNone}</aside>;
  const hits = Math.round(ev.hits);
  return (
    <aside className="flex flex-col gap-4">
      <h3 className="m-0 text-balance font-semibold text-body-lg text-ink">
        {ev.hits > ev.base ? T.trustBetter : T.trustWorse}
      </h3>
      <p className="-mt-2 m-0 text-body-md text-ink-secondary">{D.trustSub}</p>
      <ErrorBars
        rows={[
          {
            label: D.trustModel,
            value: ev.hits,
            text: D.trustOf(formatDecimal(ev.hits)),
            model: true,
          },
          { label: D.trustBase, value: ev.base, text: D.trustOf(formatDecimal(ev.base)) },
        ]}
      />
      <div className="flex flex-col gap-2 pt-2">
        <TenDots hit={hits} label={D.trustDots(hits)} />
        <p className="m-0 text-body-md text-ink-secondary">
          <span className="font-semibold text-ink">{D.trustHits(hits)}</span> {D.trustHitsTail}
        </p>
      </div>
      {data.finished_at && until ? (
        <p className="m-0 flex items-center gap-2 text-body-md text-ink-secondary">
          <span
            aria-hidden
            className={cn(
              "size-2.5 shrink-0 rounded-full",
              stale ? "border-2 border-warning" : "bg-status-available",
            )}
          />
          {S.trustMeta(`${formatTime(data.finished_at)} ${day(data.finished_at)}`, until)}
        </p>
      ) : null}
      {canRun && (stale || rerun.running) ? (
        <Button
          variant="ghost"
          size="md"
          className="self-start"
          disabled={rerun.running}
          onClick={rerun.start}
        >
          {rerun.running ? T.rerunning : T.rerun}
        </Button>
      ) : null}
      {rerun.failed ? <p className="m-0 text-body-md text-danger-strong">{T.rerunFailed}</p> : null}
      <p className="m-0 text-body-sm text-ink-tertiary">{D.trustLimit}</p>
    </aside>
  );
}
