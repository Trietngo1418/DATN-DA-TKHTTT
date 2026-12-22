// QT-06 Thêm, sửa xe (story 5.8 phần 6.1, FR-28): chọn Loại xe, mã xe, Bãi xe (thêm mới có thêm ô
// Xe giả lập). Lưu xong khi thêm: hiện nhãn QR, Mã thiết bị và khóa bí mật của xe thật đúng một lần.
// Sai ô nào báo ô đó (lỗi 422/409 của API đọc theo `loc`).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { VEHICLES_TEXT as T, TOOLBAR_TEXT } from "@/copy/admin";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { cn } from "@/lib/utils";
import { adminErrorText, fieldErrorTypes } from "../forms";
import { adminKeys } from "../queries";
import { Field, inputClass } from "../ui";
import { useStations } from "./hooks";
import { QrLabel } from "./QrLabel";
import {
  checkDraft,
  hasIssues,
  issuesOf,
  normalizeCode,
  patchOf,
  VEHICLE_TYPES,
  type VehicleCreated,
  type VehicleDetail,
  type VehicleDraft,
  type VehicleIssues,
  type VehicleType,
} from "./vehicleData";

export type DialogMode = { kind: "new" } | { kind: "edit"; vehicle: VehicleDetail };

export function VehicleDialog({
  mode,
  onClose,
  onOpen,
  onSaved,
}: {
  mode: DialogMode;
  onClose: () => void;
  /** Sau khi thêm: mở Chi tiết xe vừa thêm. */
  onOpen?: (id: string) => void;
  onSaved?: (v: VehicleDetail) => void;
}) {
  const qc = useQueryClient();
  const stations = useStations();
  // Giữ bản lúc mở form: dữ liệu làm mới giữa chừng không được biến ô chưa sửa thành ô đã sửa.
  const [editing] = useState(mode.kind === "edit" ? mode.vehicle : null);
  const [draft, setDraft] = useState<VehicleDraft>(
    editing
      ? {
          vehicle_type: editing.vehicle_type,
          code: editing.code,
          station_id: editing.station_id ?? "",
          is_simulated: editing.is_simulated,
        }
      : { vehicle_type: "e_scooter", code: "", station_id: "", is_simulated: true },
  );
  const [issues, setIssues] = useState<VehicleIssues>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<VehicleCreated | null>(null);

  const save = useMutation({
    mutationFn: () => {
      if (editing) {
        return unwrap(
          api.PATCH("/api/v1/staff/vehicles/{vehicle_id}", {
            params: { path: { vehicle_id: editing.id } },
            body: patchOf(editing, draft),
          }),
        );
      }
      return unwrap(
        api.POST("/api/v1/staff/vehicles", {
          body: {
            code: normalizeCode(draft.code),
            vehicle_type: draft.vehicle_type,
            station_id: draft.station_id,
            is_simulated: draft.is_simulated,
          },
        }),
      );
    },
    onSuccess: (v) => {
      qc.invalidateQueries({ queryKey: ["staff", "vehicles"] });
      qc.invalidateQueries({ queryKey: adminKeys.fleet });
      if (editing) {
        qc.setQueryData(["staff", "vehicle", v.id], v);
        onSaved?.(v);
        onClose();
      } else {
        setCreated(v as VehicleCreated);
      }
    },
    onError: (err) => {
      const fromServer = issuesOf(fieldErrorTypes(err));
      if (hasIssues(fromServer)) setIssues(fromServer);
      else setFormError(adminErrorText(err));
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const found = checkDraft(draft);
    if (located) delete found.station;
    setIssues(found);
    if (hasIssues(found)) return;
    if (editing && Object.keys(patchOf(editing, draft)).length === 0) {
      onClose();
      return;
    }
    save.mutate();
  };

  if (created) return <CreatedView v={created} onClose={onClose} onOpen={onOpen} />;

  const located = !!editing?.telemetry;
  const byCampus = (stations.data ?? []).reduce<Record<string, { id: string; name: string }[]>>(
    (acc, s) => {
      acc[s.campus] = [...(acc[s.campus] ?? []), { id: s.id, name: s.name }];
      return acc;
    },
    {},
  );

  return (
    <Dialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title={editing ? T.dialogEdit(editing.code) : T.dialogAdd}
      description={editing ? undefined : T.dialogNote}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-body-md font-medium text-ink">{T.form.type}</span>
          <SegmentedToggle
            label={T.form.type}
            value={draft.vehicle_type}
            onValueChange={(v) =>
              v ? setDraft({ ...draft, vehicle_type: v as VehicleType }) : null
            }
            options={VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_TYPE_TEXT[t] }))}
            className="self-start bg-mist"
          />
        </div>
        <Field
          label={T.form.code}
          hint={T.form.codeHint}
          error={issues.code ? T.formError.code[issues.code] : null}
        >
          {(p) => (
            <input
              {...p}
              autoComplete="off"
              spellCheck={false}
              maxLength={12}
              className={cn(inputClass, "font-mono uppercase")}
              value={draft.code}
              onChange={(e) => {
                setDraft({ ...draft, code: e.target.value });
                setIssues({ ...issues, code: undefined });
              }}
            />
          )}
        </Field>
        {/* Xe đã gửi vị trí thì bãi đi theo vị trí đó, sửa tay sẽ bị bản tin kế tiếp ghi đè. */}
        {located ? null : (
          <Field
            label={editing ? T.form.stationEdit : T.form.station}
            error={issues.station ? T.formError.station : null}
          >
            {(p) => (
              <select
                {...p}
                className={inputClass}
                value={draft.station_id}
                onChange={(e) => {
                  setDraft({ ...draft, station_id: e.target.value });
                  setIssues({ ...issues, station: undefined });
                }}
              >
                <option value="">{T.form.pickStation}</option>
                {Object.entries(byCampus).map(([campus, list]) => (
                  <optgroup key={campus} label={TOOLBAR_TEXT.campusName(campus)}>
                    {list.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
          </Field>
        )}
        {editing ? null : (
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={draft.is_simulated}
              onChange={(e) => setDraft({ ...draft, is_simulated: e.target.checked })}
              className="mt-0.5 size-5 accent-ink"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-body-md font-medium text-ink">{T.form.simulated}</span>
              <span className="text-body-md text-ink-tertiary">{T.form.simulatedHint}</span>
            </span>
          </label>
        )}
        {formError ? (
          <p role="alert" className="text-body-md text-danger-strong">
            {formError}
          </p>
        ) : null}
        <div className="flex flex-col gap-2">
          <Button type="submit" disabled={save.isPending} className="w-full">
            {save.isPending ? T.saving : editing ? T.save : T.add}
          </Button>
          <Button variant="text" size="md" onClick={onClose} className="self-center">
            {T.cancel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function CreatedView({
  v,
  onClose,
  onOpen,
}: {
  v: VehicleCreated;
  onClose: () => void;
  onOpen?: (id: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title={T.created(v.code)}
      description={T.createdNote}
      className="md:w-[520px]"
    >
      <QrLabel id={v.id} code={v.code} url={v.qr_url} />
      <dl className="m-0 flex flex-col">
        <div className="flex items-baseline justify-between gap-3 border-line border-t py-2">
          <dt className="text-body-md text-ink-secondary">{T.fields.device}</dt>
          <dd className="m-0 text-body-md text-ink num">{v.device_code}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-line border-t py-2">
          <dt className="text-body-md text-ink-secondary">{T.fields.kind}</dt>
          <dd className="m-0 text-body-md text-ink">
            {v.is_simulated ? T.simDevice : T.realDevice}
          </dd>
        </div>
      </dl>
      {v.device_secret ? (
        <div className="flex flex-col gap-2 rounded-md bg-mist p-3">
          <span className="text-body-md font-medium text-ink">{T.secret}</span>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all font-mono text-body-md text-ink">
              {v.device_secret}
            </code>
            <Button
              variant="ghost"
              size="md"
              onClick={() => {
                void navigator.clipboard?.writeText(v.device_secret ?? "");
                setCopied(true);
              }}
            >
              {copied ? T.copied : T.copy}
            </Button>
          </div>
          <p className="text-body-md text-danger-strong">{T.secretNote}</p>
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <Button className="w-full" onClick={() => (onOpen ? onOpen(v.id) : onClose())}>
          {T.openDetail}
        </Button>
        <Button variant="text" size="md" onClick={onClose} className="self-center">
          {T.close}
        </Button>
      </div>
    </Dialog>
  );
}
