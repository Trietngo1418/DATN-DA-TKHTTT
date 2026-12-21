// Màn Nguy cơ hỏng (QT-08, story 11.5, FR-49, FR-25), bản 21/12/2026 tối (audit gọn chữ). Hàng trên:
// câu đầu "Kiểm N xe trước khi cho thuê tiếp" và nút chép danh sách, bên phải là độ tin (hai hàng mười
// chấm). Dưới đó một dòng đỏ khi có xe bị báo hỏng mà chưa ai nhận phiếu, xe vẫn cho thuê (mỗi phiếu
// một thẻ). Cuối là một bảng 10 xe đầu: mỗi loại báo hỏng 90 ngày một cột, ô lặp lại từ 2 lần tô đỏ;
// 40 xe còn lại mở thêm trong cùng bảng. Xe cần kiểm ở bãi cho xe sáng mai thì tab Vận hành tự trừ
// khỏi lệnh chở. Không hiện điểm `risk` (không phải xác suất).
import { Fragment, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { NAV_TEXT as N, SHELL_TEXT } from "@/copy/admin";
import { DAMAGE_CATEGORY_TEXT } from "@/copy/damage";
import { errorText } from "@/copy/errors";
import { capFirst, stationShort } from "@/copy/reportDecide";
import { RISK_DECIDE as D, RISK_TEXT as T } from "@/copy/risk";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { MAINTENANCE_BLOCK_TEXT } from "@/copy/vehiclePanel";
import { cn } from "@/lib/utils";
import { ConfirmPair } from "../ConfirmPair";
import { blockReasons } from "../fleet/panelData";
import { ADMIN_PATHS } from "../nav";
import { shortDay, vnDate } from "../reports/reportData";
import { CopyOrder, Lead, Num, OutlineLink, SectionHead, Sheet, TaskRow } from "../reports/sheet";
import { AdminToolbar, usePerms } from "../shell";
import { Card, PillSelect, tableClass, tdClass, thClass } from "../ui";
import { mlKeys, useEnterMaintenance, useFailureRisk, useRerun } from "./queries";
import {
  checkList,
  factorsText,
  kindColumns,
  kindCount,
  type RiskItem,
  type RiskList,
  TOP,
  toCheck,
  trustNumbers,
} from "./riskData";

const CAMPUSES = ["N", "A", "B"] as const;
type CampusFilter = (typeof CAMPUSES)[number] | "all";
type Note = { id: string; ok: boolean; text: string };

const vehiclePath = (id: string) => `${ADMIN_PATHS.vehicles}/${id}`;
const day = (iso: string) => shortDay(vnDate(iso));
const lotName = (name: string | null) => (name ? capFirst(stationShort(name)) : D.noLot);

/** Thẻ nhỏ trong dòng việc gấp: một xe hay một bãi kèm con số. */
function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="whitespace-nowrap rounded-full border border-line px-2.5 py-0.5 text-body-md num">
      {children}
    </span>
  );
}

/** Dòng việc gấp: nhãn nói hậu quả, rồi các thẻ. */
function ChipRow({ label, chips }: { label: string; chips: string[] }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className="font-semibold">{label}</span>
      {chips.map((c) => (
        <Chip key={c}>{c}</Chip>
      ))}
    </span>
  );
}

export function FailureRisk() {
  const perms = usePerms();
  const navigate = useNavigate();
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
  const [note, setNote] = useState<Note | null>(null);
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
  // Cột loại hỏng tính một lần trên mọi xe đang lọc: mở 40 xe còn lại thì cột không đổi chỗ.
  const kinds = kindColumns(items, check);
  const unclaimed = (list.data?.unclaimed ?? []).filter(
    (u) => campus === "all" || u.campus === campus,
  );
  const unclaimedRow = unclaimed.length ? (
    <TaskRow tone="bad" action={<OutlineLink to={ADMIN_PATHS.damage}>{D.openDamage}</OutlineLink>}>
      <ChipRow
        label={D.unclaimedLabel}
        chips={unclaimed.map(
          (u) => `${u.vehicle_code} · ${DAMAGE_CATEGORY_TEXT[u.category]} · ${day(u.created_at)}`,
        )}
      />
    </TaskRow>
  ) : null;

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
  const cols = 6 + Math.max(1, kinds.length);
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
            <ul className="m-0 w-full max-w-[880px] list-none p-0 text-left">{unclaimedRow}</ul>
          ) : null}
        </Card>
      ) : (
        <Sheet>
          {/* Khổ dưới 1280: độ tin xuống dưới câu đầu. */}
          <div className="grid grid-cols-1 items-start gap-12 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="flex flex-col gap-8">
              {check.length ? (
                <Lead
                  title={
                    <>
                      {D.leadPre} <Num tone="bad">{D.vehicles(check.length)}</Num> {D.leadPost}
                    </>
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
            </div>
            <Trust data={list.data} canRun={canRerun} rerun={rerun} />
          </div>

          {unclaimedRow ? (
            <ul className="m-0 list-none border-line border-y p-0">{unclaimedRow}</ul>
          ) : null}

          {top.length ? (
            <section className="flex min-w-0 flex-col gap-4">
              <SectionHead title={D.topTitle} />
              <div className="overflow-x-auto">
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th colSpan={3} aria-hidden />
                      <th
                        colSpan={Math.max(1, kinds.length)}
                        className="whitespace-nowrap px-3 pt-2 text-center font-normal text-body-sm text-ink-secondary"
                      >
                        {D.kindsHead}
                      </th>
                      <th colSpan={3} aria-hidden />
                    </tr>
                    <tr>
                      <th className={cn(thClass, "w-10 text-right")}>#</th>
                      <th className={thClass}>{D.colVehicle}</th>
                      <th className={thClass}>{D.colLot}</th>
                      {kinds.length ? (
                        kinds.map((k) => (
                          <th key={k} className={cn(thClass, "text-center")}>
                            {DAMAGE_CATEGORY_TEXT[k]}
                          </th>
                        ))
                      ) : (
                        <th className={thClass} aria-hidden />
                      )}
                      <th className={cn(thClass, "text-right")}>{D.colRepairs}</th>
                      <th className={thClass}>{D.colLast}</th>
                      <th className={thClass} aria-hidden />
                    </tr>
                  </thead>
                  <tbody>
                    {top.map((i) => (
                      <Row
                        key={i.vehicle_id}
                        i={i}
                        kinds={kinds}
                        cols={cols}
                        action={action(i)}
                        note={note?.id === i.vehicle_id ? note : null}
                      />
                    ))}
                  </tbody>
                  {showRest ? (
                    <tbody>
                      {rest.map((i) => (
                        <Row
                          key={i.vehicle_id}
                          i={i}
                          kinds={kinds}
                          cols={cols}
                          onOpen={() => navigate(vehiclePath(i.vehicle_id))}
                          action={null}
                          note={null}
                        />
                      ))}
                    </tbody>
                  ) : null}
                </table>
              </div>
              {rest.length ? (
                <Button
                  variant="ghost"
                  size="md"
                  className="self-start"
                  aria-expanded={showRest}
                  onClick={() => setShowRest((v) => !v)}
                >
                  {showRest ? D.hideRest(rest.length) : D.showRest(rest.length)}
                </Button>
              ) : null}
            </section>
          ) : null}
        </Sheet>
      )}
    </>
  );
}

/** Một xe trong bảng: hạng, mã (mở chi tiết), bãi, số lần báo hỏng 90 ngày theo loại, đã sửa, việc. */
function Row({
  i,
  kinds,
  cols,
  action,
  note,
  onOpen,
}: {
  i: RiskItem;
  kinds: readonly RiskItem["damage_kinds"][number]["category"][];
  cols: number;
  action: React.ReactNode;
  note: Note | null;
  /** Xe ngoài 10 xe đầu: bấm cả dòng mở chi tiết Xe. */
  onOpen?: () => void;
}) {
  const off = i.status === "maintenance";
  const anyKind = kinds.some((k) => kindCount(i, k) > 0);
  return (
    <Fragment>
      <tr
        className={cn("h-14", onOpen && "cursor-pointer hover:bg-mist", off && "text-ink-tertiary")}
        onClick={onOpen}
      >
        <td className={cn(tdClass, "text-right text-ink-tertiary num")}>{i.rank}</td>
        <td className={cn(tdClass, "whitespace-nowrap")}>
          <Link
            to={vehiclePath(i.vehicle_id)}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "font-semibold no-underline num hover:underline focus-visible:underline",
              off ? "text-ink-secondary" : "text-ink",
            )}
          >
            {i.code}
          </Link>{" "}
          <span className="text-ink-secondary">{VEHICLE_TYPE_TEXT[i.vehicle_type]}</span>
        </td>
        <td className={cn(tdClass, "whitespace-nowrap")}>{lotName(i.station_name)}</td>
        {anyKind || !kinds.length ? (
          kinds.length ? (
            kinds.map((k) => {
              const n = kindCount(i, k);
              return (
                <td
                  key={k}
                  className={cn(
                    tdClass,
                    "text-center num",
                    n >= 2 && !off
                      ? "bg-danger-surface font-semibold text-danger-strong"
                      : n === 1
                        ? "text-ink-secondary"
                        : "",
                  )}
                >
                  {n || null}
                </td>
              );
            })
          ) : (
            <td className={cn(tdClass, "max-w-[280px] truncate text-ink-secondary")}>
              {capFirst(factorsText(i))}
            </td>
          )
        ) : (
          <td
            colSpan={kinds.length}
            title={capFirst(factorsText(i))}
            className={cn(tdClass, "max-w-[280px] truncate text-ink-secondary")}
          >
            {capFirst(factorsText(i))}
          </td>
        )}
        <td className={cn(tdClass, "text-right num")}>{i.repairs_90d || null}</td>
        <td className={cn(tdClass, "whitespace-nowrap text-ink-secondary num")}>
          {i.last_repair_at ? day(i.last_repair_at) : null}
        </td>
        <td className={cn(tdClass, "whitespace-nowrap text-right")}>
          {i.status === "maintenance" || i.status === "in_trip" ? (
            <Badge status={i.status}>{VEHICLE_STATUS_TEXT[i.status]}</Badge>
          ) : onOpen ? (
            i.status === "available" ? (
              <span aria-hidden className="text-ink-tertiary">
                ›
              </span>
            ) : (
              <Badge status={i.status}>{VEHICLE_STATUS_TEXT[i.status]}</Badge>
            )
          ) : (
            action
          )}
        </td>
      </tr>
      {note ? (
        <tr>
          <td colSpan={cols} className={tdClass}>
            <p
              role={note.ok ? "status" : "alert"}
              className={cn("m-0 text-body-md", note.ok ? "text-ink" : "text-danger-strong")}
            >
              {note.text}
            </p>
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}

/** Độ tin: một câu kết luận, hai hàng mười chấm (danh sách AI và cách cũ theo km), học tới ngày nào. */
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
  const base = Math.round(ev.base);
  return (
    <aside className="flex flex-col gap-5">
      <h3 className="m-0 text-balance font-semibold text-body-lg text-ink">{D.trustTitle(hits)}</h3>
      <div className="flex flex-col gap-3">
        <DotRow label={D.trustModel} hit={hits} model />
        <DotRow label={D.trustBase} hit={base} />
      </div>
      {until ? (
        <p className="m-0 flex items-center gap-2 text-body-md text-ink-secondary">
          <span
            aria-hidden
            className={cn(
              "size-2.5 shrink-0 rounded-full",
              stale ? "border-2 border-warning" : "bg-status-available",
            )}
          />
          {D.trustUntil(until)}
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
    </aside>
  );
}

/** Mười chấm, tô bao nhiêu xe trong 10 xe đầu bị báo hỏng thật; số đếm đứng cuối hàng. */
function DotRow({ label, hit, model = false }: { label: string; hit: number; model?: boolean }) {
  return (
    <div role="img" aria-label={D.trustRow(label, hit)} className="flex flex-col gap-1.5">
      <span className={cn("text-body-md", model ? "text-ink" : "text-ink-secondary")}>{label}</span>
      <span className="flex items-center gap-1.5">
        {Array.from({ length: 10 }, (_, k) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: mười chấm cố định
            key={k}
            className={cn(
              "size-4 rounded-full border-2",
              model ? "border-chart-1" : "border-ink-tertiary",
              k < hit ? (model ? "bg-chart-1" : "bg-ink-tertiary") : "bg-transparent",
            )}
          />
        ))}
        <span
          className={cn(
            "pl-2 text-body-lg num",
            model ? "font-semibold text-ink" : "text-ink-secondary",
          )}
        >
          {hit}
        </span>
      </span>
    </div>
  );
}
