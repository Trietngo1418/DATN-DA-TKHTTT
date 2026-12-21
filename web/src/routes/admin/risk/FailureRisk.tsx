// Màn xe dễ hỏng (QT-08, story 11.5, FR-49, FR-25). Khối đen đầu trang: xe chưa bảo trì dễ hỏng nhất
// thành số lớn, kèm vì sao và việc nên làm, hai xe kế tiếp ở dòng dưới (luật trình bày 14/12/2026).
// Thẻ bên cạnh: độ trúng của lần kiểm gần nhất so với kiểm theo km. Bảng mọi xe xếp theo khả năng
// hỏng trong 7 ngày; bấm dòng mở chi tiết Xe; "Vào bảo trì" chuyển xe ngay từ danh sách (hệ thống
// không tự chuyển). Quản trị viên bấm "Chạy lại" để tính ngay. Bộ lọc Cơ sở trên URL.
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { NAV_TEXT as N, SHELL_TEXT } from "@/copy/admin";
import { errorText } from "@/copy/errors";
import { RISK_TEXT as T } from "@/copy/risk";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { MAINTENANCE_BLOCK_TEXT } from "@/copy/vehiclePanel";
import { formatDate, formatDecimal, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ConfirmPair } from "../ConfirmPair";
import { blockReasons } from "../fleet/panelData";
import { HeroBlock, heroButtonClass, NumberRow } from "../hero";
import { ADMIN_PATHS } from "../nav";
import { Headline } from "../reports/Headline";
import { AdminToolbar, usePerms } from "../shell";
import { Card, PillSelect, tableClass, tdClass, thClass } from "../ui";
import { mlKeys, useEnterMaintenance, useFailureRisk, useRerun } from "./queries";
import { checkText, factorsText, focusItems, type RiskItem, trustNumbers } from "./riskData";

const CAMPUSES = ["N", "A", "B"] as const;
type CampusFilter = (typeof CAMPUSES)[number] | "all";

const vehiclePath = (id: string) => `${ADMIN_PATHS.vehicles}/${id}`;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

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
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Xe đang được hỏi lại trước khi vào bảo trì (audit 21/12: bấm một lần chưa chạy), kèm nơi bấm:
  // khối đen hay hàng của bảng. Xe đứng đầu có ở cả hai nơi nhưng chỉ nơi vừa bấm hiện cặp nút.
  type Where = "hero" | "row";
  const [asking, setAsking] = useState<{ id: string; where: Where } | null>(null);
  const isAsking = (i: RiskItem, where: Where) =>
    asking?.id === i.vehicle_id && asking.where === where;
  const canRerun = perms.has("settings.manage");
  const canCommand = perms.has("fleet.command");

  const items = useMemo(
    () => (list.data?.items ?? []).filter((i) => campus === "all" || i.campus === campus),
    [list.data, campus],
  );
  const focus = focusItems(items);
  const focusIds = new Set(focus.map((i) => i.vehicle_id));
  const trust = trustNumbers(list.data?.evaluation ?? null);

  const toMaintenance = (i: RiskItem) => {
    setNote(null);
    setAsking(null);
    enter.mutate(i.vehicle_id, {
      onSuccess: () => setNote({ ok: true, text: T.entered(i.code) }),
      onError: (e) => {
        const why = blockReasons(e)
          ?.map((r) => MAINTENANCE_BLOCK_TEXT[r])
          .join(" ");
        setNote({
          ok: false,
          text: T.blocked(i.code, why || errorText(e instanceof ApiError ? e.code : null)),
        });
      },
    });
  };

  const finished = list.data?.finished_at;
  const status = finished ? T.updated(`${formatTime(finished)} ${formatDate(finished)}`) : null;

  const canEnter = (i: RiskItem) =>
    canCommand && i.status !== "maintenance" && i.status !== "in_trip";
  /** Bước hỏi lại tại chỗ: nút nguy hiểm "Vào bảo trì" chạy thật, "Hủy" bỏ qua. */
  const confirmPair = (i: RiskItem, onDark = false) => (
    <ConfirmPair
      confirm={T.enter}
      pending={enter.isPending}
      onDark={onDark}
      onConfirm={() => toMaintenance(i)}
      onCancel={() => setAsking(null)}
    />
  );
  const heroAction = (i: RiskItem) =>
    canEnter(i) ? (
      isAsking(i, "hero") ? (
        confirmPair(i, true)
      ) : (
        <button
          type="button"
          className={heroButtonClass}
          disabled={enter.isPending}
          onClick={() => setAsking({ id: i.vehicle_id, where: "hero" })}
        >
          {enter.isPending && enter.variables === i.vehicle_id ? T.entering : T.enter}
        </button>
      )
    ) : (
      <Link to={vehiclePath(i.vehicle_id)} className={heroButtonClass}>
        {T.open}
      </Link>
    );
  const action = (i: RiskItem, variant: "ghost" | "text" = "ghost") =>
    !canEnter(i) ? null : isAsking(i, "row") ? (
      confirmPair(i)
    ) : (
      <Button
        variant={variant}
        size="md"
        disabled={enter.isPending}
        onClick={(e) => {
          e.stopPropagation();
          setAsking({ id: i.vehicle_id, where: "row" });
        }}
      >
        {enter.isPending && enter.variables === i.vehicle_id ? T.entering : T.enter}
      </Button>
    );

  return (
    <>
      <title>{SHELL_TEXT.title(N.failureRisk)}</title>
      <AdminToolbar title={N.failureRisk} status={status}>
        {canRerun ? (
          <Button variant="ghost" size="md" disabled={rerun.running} onClick={rerun.start}>
            {rerun.running ? T.rerunning : T.rerun}
          </Button>
        ) : null}
      </AdminToolbar>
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
        {rerun.failed ? <p className="text-body-md text-danger-strong">{T.rerunFailed}</p> : null}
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
      ) : (
        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-12 content-start gap-4 overflow-y-auto pb-2">
          {list.data.items.length === 0 ? (
            <Card className="col-span-12 flex min-h-60 flex-col items-center justify-center gap-4 text-center">
              <p className="m-0 max-w-[48ch] text-pretty font-semibold text-ink text-title-dialog">
                {T.noRun}
              </p>
              {canRerun ? (
                <Button size="md" disabled={rerun.running} onClick={rerun.start}>
                  {rerun.running ? T.rerunning : T.rerun}
                </Button>
              ) : null}
            </Card>
          ) : (
            <>
              {/* Hàng A (luật R11.1): khối đen 8 cột và thẻ độ trúng 4 cột, cùng cao tối thiểu 256.
                  Xe hạng 2, 3 đã có ngay đầu bảng bên dưới nên khối đen không nhắc lại. */}
              {focus[0] ? (
                <HeroBlock
                  className="col-span-8"
                  figure={focus[0].code}
                  title={T.heroTitle}
                  line={T.heroDo(factorsText(focus[0]), checkText(focus[0]))}
                  tone="alert"
                  action={heroAction(focus[0])}
                />
              ) : (
                <HeroBlock
                  className="col-span-8"
                  figure={T.calmFigure}
                  unit={T.calmUnit}
                  title={T.calm}
                  tone="calm"
                />
              )}
              <Card className="col-span-4 flex min-h-64 min-w-0 flex-col">
                <Headline>
                  {!trust ? T.trustNone : trust.hits > trust.base ? T.trustBetter : T.trustWorse}
                </Headline>
                {trust ? (
                  <>
                    <NumberRow
                      label={T.trustModel}
                      value={T.trustOf(formatDecimal(trust.hits))}
                      tone="ok"
                      dense
                    />
                    <NumberRow
                      label={T.trustBase}
                      value={T.trustOf(formatDecimal(trust.base))}
                      tone="zero"
                      dense
                    />
                    <NumberRow
                      label={T.trustRandom}
                      value={T.trustOf(formatDecimal(trust.random))}
                      tone="zero"
                      dense
                    />
                  </>
                ) : null}
                <p className="m-0 mt-auto pt-3 text-body-md text-ink-secondary">{T.reference}</p>
              </Card>
            </>
          )}
          {note ? (
            <p
              role={note.ok ? "status" : "alert"}
              className={cn(
                "col-span-12 m-0 text-body-md",
                note.ok ? "text-ink-secondary" : "text-danger-strong",
              )}
            >
              {note.text}
            </p>
          ) : null}

          {items.length || list.data.items.length ? (
            <Card className="col-span-12 min-w-0">
              <Headline>{items.length ? T.allTitle(items.length) : T.empty}</Headline>
              {items.length ? (
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th className={cn(thClass, "w-16 text-right")}>{T.col.rank}</th>
                      <th className={thClass}>{T.col.vehicle}</th>
                      <th className={thClass}>{T.col.factors}</th>
                      <th className={cn(thClass, "text-right")}>
                        <span className="sr-only">
                          {T.col.status}, {T.col.action}
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr
                        key={i.vehicle_id}
                        onClick={() => navigate(vehiclePath(i.vehicle_id))}
                        className="cursor-pointer hover:bg-mist"
                      >
                        <td className={cn(tdClass, "text-right text-ink-tertiary num")}>
                          {focusIds.has(i.vehicle_id) ? (
                            <span
                              role="img"
                              aria-label={T.first}
                              className="mr-2 inline-block size-2 rounded-full bg-danger align-middle"
                            />
                          ) : null}
                          {i.rank}
                        </td>
                        <td className={cn(tdClass, "whitespace-nowrap")}>
                          <Link
                            to={vehiclePath(i.vehicle_id)}
                            onClick={(e) => e.stopPropagation()}
                            className="font-semibold text-ink no-underline num hover:underline focus-visible:underline"
                          >
                            {i.code}
                          </Link>
                          <span className="ml-2 text-ink-secondary">
                            {VEHICLE_TYPE_TEXT[i.vehicle_type]}
                          </span>
                        </td>
                        <td className={cn(tdClass, "text-ink-secondary")}>{cap(factorsText(i))}</td>
                        <td className={cn(tdClass, "whitespace-nowrap text-right")}>
                          {/* Chỉ ghi trạng thái khác thường, đặt cạnh nút; "Sẵn sàng" để trống. */}
                          {i.status === "available" ? null : (
                            <Badge status={i.status} className="mr-3">
                              {VEHICLE_STATUS_TEXT[i.status]}
                            </Badge>
                          )}
                          {action(i, "text")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </Card>
          ) : null}
        </div>
      )}
    </>
  );
}
