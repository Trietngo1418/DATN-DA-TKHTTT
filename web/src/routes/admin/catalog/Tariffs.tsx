// QT-21 Bảng giá (story 6.3, FR-35): bảng các dòng giá theo loại Người thuê và Loại xe, form thêm và
// sửa dòng chưa hiệu lực. Dòng đã tới ngày hiệu lực (`locked`) không có nút sửa, xóa. Lỗi của
// backend (422 theo ô, 409 trùng mốc) hiện ngay dưới ô sai. Nhân viên vận hành chỉ xem.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, Fragment, useState } from "react";
import { api, unwrap } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { InlineConfirm } from "@/components/InlineConfirm";
import { ADMIN_LIST_TEXT as LT, SHELL_TEXT, TARIFF_TEXT as T } from "@/copy/admin";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatMoney, formatNumber, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { typedTime, typedVnDate } from "../dateInput";
import { adminErrorText } from "../forms";
import { AdminToolbar, usePerms } from "../shell";
import { Card, CardTitle, Field, inputClass, tableClass, tdClass, thClass } from "../ui";
import { CatalogTabs } from "./CatalogTabs";
import {
  checkDraft,
  effectiveFields,
  groupTariffs,
  MONEY_FIELDS,
  RENTER_KINDS,
  serverFieldErrors,
  type TariffDraft,
  type TariffPayload,
  type TariffRow,
  tariffFieldText,
  tariffStates,
  VEHICLE_TYPES,
} from "./tariffData";

const tariffsKey = ["staff", "tariffs"] as const;

function when(iso: string): string {
  return `${formatDate(iso)} ${formatTime(iso)}`;
}

function rowName(r: TariffRow): string {
  return T.rowName(
    T.renterKind[r.renter_kind],
    VEHICLE_TYPE_TEXT[r.vehicle_type],
    when(r.effective_from),
  );
}

// Dòng đang áp dụng là bình thường nên ô để trống, như xe Sẵn sàng; dòng đã hết hạn là chữ nhạt,
// dòng chờ tới ngày mới gắn nhãn (audit 21/12).

export function Tariffs() {
  const canEdit = usePerms().has("tariff.manage");
  const qc = useQueryClient();
  const tariffs = useQuery({
    queryKey: tariffsKey,
    queryFn: () => unwrap(api.GET("/api/v1/staff/tariffs")),
  });
  const [editing, setEditing] = useState<TariffRow | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Đổi khóa để form dựng lại từ đầu sau mỗi lần lưu (ô trống lại cho dòng kế tiếp).
  const [formRound, setFormRound] = useState(0);

  const remove = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE("/api/v1/staff/tariffs/{tariff_id}", { params: { path: { tariff_id: id } } }),
      ),
    onSuccess: (_, id) => {
      setDeleting(null);
      if (editing?.id === id) setEditing(null);
      setNotice(T.form.deleted);
      return qc.invalidateQueries({ queryKey: tariffsKey });
    },
  });

  const rows = tariffs.data ?? [];
  const states = tariffStates(rows);
  const cols = canEdit ? 7 : 6;

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen}>
        <CatalogTabs />
      </AdminToolbar>
      {/* R11.5: bảng giá 8 cột, biểu mẫu 4 cột; Nhân viên vận hành xem bảng 12 cột. Thẻ bảng cao
          vừa nội dung, dài hơn màn thì cuộn bên trong (audit 21/12). */}
      <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
        <Card
          className={cn(
            "flex max-h-full min-h-0 flex-col self-start overflow-y-auto",
            canEdit ? "col-span-8" : "col-span-12",
          )}
        >
          <CardTitle aside={tariffs.data ? String(rows.length) : undefined}>{T.list}</CardTitle>
          {!canEdit ? <p className="mb-3 text-body-md text-ink-secondary">{T.viewOnly}</p> : null}
          {tariffs.isPending ? (
            <p className="text-body-md text-ink-secondary" aria-live="polite">
              {T.loading}
            </p>
          ) : tariffs.isError ? (
            <p className="text-body-md text-danger-strong">{T.loadError}</p>
          ) : rows.length === 0 ? (
            <p className="text-body-md text-ink-secondary">{T.empty}</p>
          ) : (
            <table className={tableClass}>
              <thead>
                <tr>
                  <th className={thClass}>{T.col.vehicle}</th>
                  <th className={cn(thClass, "text-right")}>{T.col.unlock}</th>
                  <th className={cn(thClass, "text-right")}>{T.col.perMinute}</th>
                  <th className={cn(thClass, "text-right")}>{T.col.perKm}</th>
                  <th className={thClass}>{T.col.from}</th>
                  <th className={thClass}>{T.col.state}</th>
                  {canEdit ? (
                    <th className={thClass}>
                      <span className="sr-only">{T.col.actions}</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              {groupTariffs(rows).map((g) => (
                <tbody key={g.kind}>
                  <tr>
                    <th
                      scope="rowgroup"
                      colSpan={cols}
                      className="px-3 pt-5 pb-2 text-left text-body-md font-semibold text-ink"
                    >
                      {T.renterKind[g.kind]}
                    </th>
                  </tr>
                  {g.rows.map((r) => {
                    const state = states[r.id];
                    const muted = state === "past";
                    return (
                      <Fragment key={r.id}>
                        <tr className={cn("h-11", editing?.id === r.id && "bg-mist")}>
                          <td
                            className={cn(
                              tdClass,
                              "whitespace-nowrap",
                              muted && "text-ink-tertiary",
                            )}
                          >
                            {VEHICLE_TYPE_TEXT[r.vehicle_type]}
                          </td>
                          <td
                            className={cn(tdClass, "text-right num", muted && "text-ink-tertiary")}
                          >
                            {formatMoney(r.unlock_fee)}
                          </td>
                          <td
                            className={cn(tdClass, "text-right num", muted && "text-ink-tertiary")}
                          >
                            {formatMoney(r.per_minute)}
                          </td>
                          <td
                            className={cn(tdClass, "text-right num", muted && "text-ink-tertiary")}
                          >
                            {formatMoney(r.per_km)}
                          </td>
                          <td
                            className={cn(
                              tdClass,
                              "whitespace-nowrap num",
                              muted && "text-ink-tertiary",
                            )}
                          >
                            {when(r.effective_from)}
                          </td>
                          <td className={tdClass}>
                            {state === "upcoming" ? (
                              <Badge tone="info">{T.state[state]}</Badge>
                            ) : state === "past" ? (
                              <span className="whitespace-nowrap text-ink-tertiary">
                                {T.state[state]}
                              </span>
                            ) : null}
                          </td>
                          {canEdit ? (
                            // Nút chữ cao 40: ô hành động đệm 2px để hàng giữ cao 44 (R11.2).
                            <td className={cn(tdClass, "whitespace-nowrap py-0.5 text-right")}>
                              {r.locked ? (
                                <span
                                  role="img"
                                  aria-label={T.lockedHint}
                                  title={T.lockedHint}
                                  className="inline-grid size-10 place-items-center text-ink-tertiary"
                                >
                                  <Icon name="lock" size={16} />
                                </span>
                              ) : (
                                <span className="inline-flex gap-3">
                                  <Button
                                    variant="text"
                                    size="md"
                                    aria-label={T.editLabel(rowName(r))}
                                    onClick={() => {
                                      setNotice(null);
                                      setDeleting(null);
                                      setEditing(r);
                                    }}
                                  >
                                    {T.edit}
                                  </Button>
                                  <Button
                                    variant="text"
                                    size="md"
                                    aria-label={T.deleteLabel(rowName(r))}
                                    onClick={() => {
                                      setNotice(null);
                                      remove.reset();
                                      setDeleting(r.id);
                                    }}
                                  >
                                    {T.delete}
                                  </Button>
                                </span>
                              )}
                            </td>
                          ) : null}
                        </tr>
                        {deleting === r.id ? (
                          <tr>
                            <td colSpan={cols} className="border-line border-b px-3 py-3">
                              <InlineConfirm
                                question={T.confirm.question(rowName(r))}
                                consequence={
                                  remove.isError ? (
                                    <span className="text-danger-strong">
                                      {adminErrorText(remove.error)}
                                    </span>
                                  ) : (
                                    T.confirm.consequence
                                  )
                                }
                                confirmLabel={T.confirm.action}
                                busy={remove.isPending}
                                onConfirm={() => remove.mutate(r.id)}
                                onCancel={() => setDeleting(null)}
                                className="max-w-[560px]"
                              />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              ))}
            </table>
          )}
        </Card>
        {canEdit ? (
          <Card className="col-span-4 flex min-h-0 flex-col overflow-y-auto">
            <TariffForm
              key={editing?.id ?? `new-${formRound}`}
              editing={editing}
              notice={notice}
              onSaved={(text) => {
                setFormRound((n) => n + 1);
                setEditing(null);
                setNotice(text);
              }}
              onCancel={() => setEditing(null)}
              onSubmit={() => setNotice(null)}
            />
          </Card>
        ) : null}
      </div>
    </>
  );
}

function emptyDraft(): TariffDraft {
  return {
    renter_kind: "student",
    vehicle_type: "e_scooter",
    unlock_fee: "",
    per_minute: "",
    per_km: "",
    effective_date: "",
    effective_time: "",
  };
}

function draftOf(r: TariffRow): TariffDraft {
  return {
    renter_kind: r.renter_kind,
    vehicle_type: r.vehicle_type,
    unlock_fee: formatNumber(r.unlock_fee),
    per_minute: formatNumber(r.per_minute),
    per_km: formatNumber(r.per_km),
    ...effectiveFields(r.effective_from),
  };
}

const MONEY_LABEL = {
  unlock_fee: T.form.unlock,
  per_minute: T.form.perMinute,
  per_km: T.form.perKm,
} as const;

function TariffForm({
  editing,
  notice,
  onSaved,
  onCancel,
  onSubmit,
}: {
  editing: TariffRow | null;
  notice: string | null;
  onSaved: (notice: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<TariffDraft>(() =>
    editing ? draftOf(editing) : emptyDraft(),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async (payload: TariffPayload) => {
      if (!editing) return unwrap(api.POST("/api/v1/staff/tariffs", { body: payload }));
      const { renter_kind: _r, vehicle_type: _v, ...patch } = payload;
      return unwrap(
        api.PATCH("/api/v1/staff/tariffs/{tariff_id}", {
          params: { path: { tariff_id: editing.id } },
          body: patch,
        }),
      );
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: tariffsKey });
      onSaved(editing ? T.form.saved : T.form.added);
    },
    onError: (err) => {
      const fields = serverFieldErrors(err);
      setErrors(fields);
      setFormError(Object.keys(fields).length > 0 ? null : adminErrorText(err));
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
    onSubmit();
    const out = checkDraft(draft, new Date());
    if ("errors" in out) {
      setErrors(out.errors);
      return;
    }
    setErrors({});
    save.mutate(out.payload);
  };

  const err = (field: string) => (errors[field] ? tariffFieldText(field, errors[field]) : null);

  return (
    <form noValidate onSubmit={submit} className="flex flex-1 flex-col gap-4">
      <CardTitle>{editing ? T.form.edit : T.form.add}</CardTitle>
      <p aria-live="polite" className={cn("-mt-2 text-body-md text-ink", !notice && "sr-only")}>
        {notice}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label={T.form.renterKind}>
          {(p) => (
            <select
              {...p}
              className={inputClass}
              value={draft.renter_kind}
              disabled={!!editing}
              onChange={(e) => set("renter_kind", e.target.value)}
            >
              {RENTER_KINDS.map((k) => (
                <option key={k} value={k}>
                  {T.renterKind[k]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={T.form.vehicleType}>
          {(p) => (
            <select
              {...p}
              className={inputClass}
              value={draft.vehicle_type}
              disabled={!!editing}
              onChange={(e) => set("vehicle_type", e.target.value)}
            >
              {VEHICLE_TYPES.map((v) => (
                <option key={v} value={v}>
                  {VEHICLE_TYPE_TEXT[v]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {editing ? (
        <p className="-mt-2 truncate text-body-md text-ink-secondary">{T.form.fixedPair}</p>
      ) : null}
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
        <p role="alert" className="text-body-md text-danger-strong">
          {formError}
        </p>
      ) : null}
      <div className="mt-auto flex gap-3">
        <Button type="submit" size="md" className="flex-1" disabled={save.isPending}>
          {save.isPending ? T.form.saving : editing ? T.form.submitEdit : T.form.submitAdd}
        </Button>
        {editing ? (
          <Button variant="ghost" size="md" onClick={onCancel} disabled={save.isPending}>
            {T.form.cancelEdit}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
