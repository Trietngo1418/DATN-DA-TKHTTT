// QT-21 Bảng giá (story 6.3, FR-35), làm lại 22/12: bên trái là giá đang áp dụng theo loại Người thuê và
// Loại xe, kèm tiền của một chuyến mẫu để so được với nhau; giá đã hẹn nằm ngay dưới giá nó sẽ thay.
// Bấm một dòng để hẹn giá mới (điền sẵn giá đang áp dụng, từ 00:00 ngày mai) hoặc sửa giá đã hẹn. Dòng
// đã tới ngày hiệu lực (`locked`) không sửa, không xóa. Nhân viên vận hành chỉ xem.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { InlineConfirm } from "@/components/InlineConfirm";
import { VehicleDot } from "@/components/VehicleDot";
import { ADMIN_LIST_TEXT as LT, SHELL_TEXT, TARIFF_TEXT as T } from "@/copy/admin";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatMoney, formatNumber, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { typedTime, typedVnDate } from "../dateInput";
import { adminErrorText } from "../forms";
import { snacks } from "../jobs/queries";
import { AdminToolbar, usePerms } from "../shell";
import { Card, Field, inputClass, tableClass, tdClass, thClass } from "../ui";
import { CatalogTabs } from "./CatalogTabs";
import {
  checkDraft,
  draftPrice,
  effectiveFields,
  groupTariffs,
  MONEY_FIELDS,
  sampleFare,
  serverFieldErrors,
  type TariffDraft,
  type TariffPayload,
  type TariffRow,
  tariffFieldText,
  tariffStates,
  tomorrow,
  VEHICLE_TYPES,
} from "./tariffData";

const tariffsKey = ["staff", "tariffs"] as const;

const when = (iso: string) =>
  formatTime(iso) === "00:00" ? formatDate(iso) : `${formatTime(iso)} ${formatDate(iso)}`;

const rowName = (r: TariffRow) =>
  T.rowName(T.renterKind[r.renter_kind], VEHICLE_TYPE_TEXT[r.vehicle_type], when(r.effective_from));

const MONEY_CELL = "whitespace-nowrap text-right num";

export function Tariffs() {
  const canEdit = usePerms().has("tariff.manage");
  const tariffs = useQuery({
    queryKey: tariffsKey,
    queryFn: () => unwrap(api.GET("/api/v1/staff/tariffs")),
  });
  const [picked, setPicked] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);

  const rows = tariffs.data ?? [];
  const states = tariffStates(rows);
  const groups = groupTariffs(rows);
  const past = rows.filter((r) => states[r.id] === "past").length;
  const current = (r: TariffRow) =>
    rows.find(
      (x) =>
        states[x.id] === "current" &&
        x.renter_kind === r.renter_kind &&
        x.vehicle_type === r.vehicle_type,
    );
  const row =
    rows.find((r) => r.id === picked && states[r.id] !== "past") ??
    groups[0]?.rows.find((r) => states[r.id] === "current") ??
    rows.find((r) => states[r.id] !== "past");

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen}>
        <CatalogTabs />
      </AdminToolbar>
      <div
        className={cn(
          "grid min-h-0 flex-1 items-start gap-4",
          canEdit
            ? "grid-cols-[minmax(0,1fr)_272px] min-[1300px]:grid-cols-[minmax(0,1fr)_380px]"
            : "grid-cols-1",
        )}
      >
        <Card className="max-h-full overflow-y-auto">
          {!canEdit ? (
            <p className="m-0 mb-3 text-body-md text-ink-secondary">{T.viewOnly}</p>
          ) : null}
          {tariffs.isPending ? (
            <p className="m-0 text-body-md text-ink-secondary" aria-live="polite">
              {T.loading}
            </p>
          ) : tariffs.isError ? (
            <p className="m-0 text-body-md text-danger-strong">{T.loadError}</p>
          ) : rows.length === 0 ? (
            <p className="m-0 text-body-md text-ink-secondary">{T.empty}</p>
          ) : (
            <div className="grid gap-8">
              {groups.map((g) => (
                <section key={g.kind}>
                  <h2 className="m-0 mb-1 font-semibold text-ink text-title-dialog">
                    {T.renterKind[g.kind]}
                  </h2>
                  <table
                    className={cn(tableClass, "table-fixed max-[1299px]:[&_:is(td,th)]:px-1.5")}
                  >
                    <thead>
                      <tr>
                        <th className={cn(thClass, "w-[33%] min-[1300px]:w-[30%]")}>
                          {T.col.vehicle}
                        </th>
                        <th className={cn(thClass, "text-right")}>{T.col.unlock}</th>
                        <th className={cn(thClass, "text-right")}>{T.col.perMinute}</th>
                        <th className={cn(thClass, "text-right")}>{T.col.perKm}</th>
                        <th className={cn(thClass, "w-[24%] whitespace-normal text-right")}>
                          {T.sample}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows
                        .filter((r) => showPast || states[r.id] !== "past")
                        // Giá đang áp dụng, rồi giá sẽ thay nó, rồi giá cũ.
                        .sort(
                          (a, b) =>
                            VEHICLE_TYPES.indexOf(a.vehicle_type) -
                              VEHICLE_TYPES.indexOf(b.vehicle_type) ||
                            ORDER[states[a.id]] - ORDER[states[b.id]],
                        )
                        .map((r) => (
                          <PriceRow
                            key={r.id}
                            r={r}
                            state={states[r.id]}
                            selected={canEdit && row?.id === r.id}
                            onPick={
                              canEdit && states[r.id] !== "past" ? () => setPicked(r.id) : undefined
                            }
                          />
                        ))}
                    </tbody>
                  </table>
                </section>
              ))}
              {past > 0 ? (
                <button
                  type="button"
                  aria-expanded={showPast}
                  onClick={() => setShowPast(!showPast)}
                  className="-mx-3 -mt-4 flex min-h-10 cursor-pointer items-center gap-2 self-start justify-self-start rounded-xs px-3 text-body-md text-ink-secondary hover:bg-mist hover:text-ink"
                >
                  {T.past(past)}
                  <Icon
                    name="chev"
                    size={14}
                    className={cn("transition-transform", showPast && "rotate-90")}
                  />
                </button>
              ) : null}
            </div>
          )}
        </Card>
        {canEdit && row ? (
          <TariffForm
            key={row.id}
            row={row}
            editing={states[row.id] === "upcoming"}
            base={current(row)}
            onSaved={setPicked}
          />
        ) : null}
      </div>
    </>
  );
}

const ORDER = { current: 0, upcoming: 1, past: 2 } as const;

function PriceRow({
  r,
  state,
  selected,
  onPick,
}: {
  r: TariffRow;
  state: keyof typeof ORDER;
  selected: boolean;
  onPick?: () => void;
}) {
  const cell = cn(tdClass, state === "past" && "text-ink-secondary");
  const name = VEHICLE_TYPE_TEXT[r.vehicle_type];
  return (
    <tr
      aria-current={selected || undefined}
      onClick={onPick}
      className={cn("h-13", onPick && "cursor-pointer hover:bg-mist", selected && "bg-mist")}
    >
      <td className={cell}>
        <button
          type="button"
          disabled={!onPick}
          aria-label={state === "current" ? T.change(name) : rowName(r)}
          className="flex items-center gap-2.5 whitespace-nowrap text-left text-body-md enabled:cursor-pointer min-[1300px]:text-body-lg"
        >
          {state === "current" ? (
            <>
              <VehicleDot vehicleType={r.vehicle_type} status="available" size={16} />
              <b className="font-semibold text-ink">{name}</b>
            </>
          ) : (
            <span className={cn("pl-6.5 num", state === "upcoming" && "font-medium text-info")}>
              {T.from(when(r.effective_from))}
            </span>
          )}
        </button>
      </td>
      <td className={cn(cell, MONEY_CELL)}>{formatMoney(r.unlock_fee)}</td>
      <td className={cn(cell, MONEY_CELL)}>{formatMoney(r.per_minute)}</td>
      <td className={cn(cell, MONEY_CELL)}>{formatMoney(r.per_km)}</td>
      <td className={cn(cell, MONEY_CELL, "font-semibold text-body-lg")}>
        {formatMoney(sampleFare(r))}
      </td>
    </tr>
  );
}

const MONEY_LABEL = {
  unlock_fee: T.form.unlock,
  per_minute: T.form.perMinute,
  per_km: T.form.perKm,
} as const;

function TariffForm({
  row: r,
  editing,
  base,
  onSaved,
}: {
  row: TariffRow;
  /** Đang sửa giá đã hẹn; ngược lại là hẹn giá mới từ giá đang áp dụng. */
  editing: boolean;
  /** Giá đang áp dụng, để so chuyến mẫu. */
  base: TariffRow | undefined;
  onSaved: (id: string) => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<TariffDraft>(() => ({
    renter_kind: r.renter_kind,
    vehicle_type: r.vehicle_type,
    unlock_fee: formatNumber(r.unlock_fee),
    per_minute: formatNumber(r.per_minute),
    per_km: formatNumber(r.per_km),
    ...(editing ? effectiveFields(r.effective_from) : tomorrow(new Date())),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const price = draftPrice(draft);
  const same = !!price && MONEY_FIELDS.every((f) => price[f] === r[f]);
  const at = effectiveFields(r.effective_from);
  const unchanged =
    same &&
    (!editing ||
      (draft.effective_date === at.effective_date && draft.effective_time === at.effective_time));

  const save = useMutation({
    mutationFn: async (payload: TariffPayload) => {
      if (!editing) return unwrap(api.POST("/api/v1/staff/tariffs", { body: payload }));
      const { renter_kind: _r, vehicle_type: _v, ...patch } = payload;
      return unwrap(
        api.PATCH("/api/v1/staff/tariffs/{tariff_id}", {
          params: { path: { tariff_id: r.id } },
          body: patch,
        }),
      );
    },
    onSuccess: async (saved) => {
      await qc.invalidateQueries({ queryKey: tariffsKey });
      snacks.show({ title: editing ? T.form.saved : T.form.added });
      onSaved(saved.id);
    },
    onError: (err) => {
      const fields = serverFieldErrors(err);
      setErrors(fields);
      setFormError(Object.keys(fields).length > 0 ? null : adminErrorText(err));
    },
  });
  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/staff/tariffs/{tariff_id}", { params: { path: { tariff_id: r.id } } }),
      ),
    onSuccess: async () => {
      snacks.show({ title: T.form.deleted });
      onSaved(base?.id ?? "");
      await qc.invalidateQueries({ queryKey: tariffsKey });
    },
  });

  const set = (key: keyof TariffDraft, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    // Hai ô ngày, giờ chung một lỗi theo tên trường của API (`effective_from`).
    const field = key === "effective_date" || key === "effective_time" ? "effective_from" : key;
    setErrors(({ [field]: _, ...rest }) => rest);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const out = checkDraft(draft, new Date());
    if ("errors" in out) {
      setErrors(out.errors);
      return;
    }
    setErrors({});
    save.mutate(out.payload);
  };

  const err = (field: string) => (errors[field] ? tariffFieldText(field, errors[field]) : null);
  const before = base ? sampleFare(base) : null;
  const after = price ? sampleFare(price) : null;

  return (
    <Card className="max-h-full overflow-y-auto p-6">
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <h2 className="m-0 text-pretty font-semibold text-ink text-title-dialog">
            {editing ? T.form.edit : T.change(VEHICLE_TYPE_TEXT[r.vehicle_type].toLowerCase())}
          </h2>
          <p className="m-0 mt-0.5 text-body-md text-ink-secondary">
            {editing ? `${VEHICLE_TYPE_TEXT[r.vehicle_type]}, ` : null}
            {editing ? T.renterKind[r.renter_kind].toLowerCase() : T.renterKind[r.renter_kind]}
          </p>
        </div>
        <div className="border-line border-y py-3">
          <span className="text-body-md text-ink-secondary">{T.sample}</span>
          <p aria-live="polite" className="m-0 font-semibold text-ink text-title-page num">
            {before !== null && after !== null && before !== after ? (
              <>
                <span className="font-normal text-ink-secondary">{formatMoney(before)} → </span>
                {formatMoney(after)}
              </>
            ) : (
              formatMoney(after ?? before ?? 0)
            )}
          </p>
        </div>
        {MONEY_FIELDS.map((f) => (
          <Field key={f} label={MONEY_LABEL[f]} error={err(f)}>
            {(p) => (
              <div className="relative">
                <input
                  {...p}
                  className={cn(inputClass, "pr-8 text-right")}
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft[f]}
                  onChange={(e) => set(f, e.target.value)}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body-md text-ink-tertiary"
                >
                  {T.form.currency}
                </span>
              </div>
            )}
          </Field>
        ))}
        <Field label={T.form.from} hint={T.form.fromHint} error={err("effective_from")}>
          {(p) => (
            // Ngày dd/mm/yyyy và giờ 24 giờ, không dùng ô datetime-local (hiện kiểu Mỹ mm/dd/yyyy).
            <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
              <input
                {...p}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder={LT.datePlaceholder}
                className={cn(inputClass, "text-left")}
                value={draft.effective_date}
                onChange={(e) => set("effective_date", typedVnDate(e.target.value))}
              />
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                aria-label={T.form.time}
                aria-invalid={p["aria-invalid"]}
                aria-describedby={p["aria-describedby"]}
                placeholder={T.form.timePlaceholder}
                className={cn(inputClass, "text-left")}
                value={draft.effective_time}
                onChange={(e) => set("effective_time", typedTime(e.target.value))}
              />
            </div>
          )}
        </Field>
        {formError ? (
          <p role="alert" className="m-0 text-body-md text-danger-strong">
            {formError}
          </p>
        ) : null}
        <Button type="submit" size="md" disabled={save.isPending || unchanged}>
          {save.isPending ? T.form.saving : editing ? T.form.submitEdit : T.form.submitAdd}
        </Button>
        {!editing ? null : asking ? (
          <InlineConfirm
            question={T.confirm.question(VEHICLE_TYPE_TEXT[r.vehicle_type].toLowerCase())}
            consequence={
              remove.isError ? (
                <span className="text-danger-strong">{adminErrorText(remove.error)}</span>
              ) : (
                T.confirm.consequence
              )
            }
            confirmLabel={T.confirm.action}
            busy={remove.isPending}
            onConfirm={() => remove.mutate()}
            onCancel={() => setAsking(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="-mx-2 min-h-10 cursor-pointer self-start rounded-xs px-2 text-body-md text-danger-strong hover:bg-mist"
          >
            {T.confirm.action}
          </button>
        )}
      </form>
    </Card>
  );
}
