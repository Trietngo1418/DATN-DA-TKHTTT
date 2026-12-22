// QT-29 Cấu hình hệ thống (story 6.5 phần 6.6, FR-55, AD-18): sáu nhóm giá trị vận hành gom thành ba khối
// trên một thẻ; miền hợp lệ hiện khi gõ, mặc định hiện khi giá trị đang lưu khác mặc định. Chỉ gửi mục đã đổi; sai ô nào báo ô đó, không lưu gì.
// Chỉ Quản trị viên mở được (route chặn theo quyền `settings.manage`).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { SHELL_TEXT, SETTINGS_TEXT as T } from "@/copy/admin";
import { cn } from "@/lib/utils";
import { adminErrorText, fieldErrorTypes } from "../forms";
import { snacks } from "../jobs/queries";
import { AdminToolbar } from "../shell";
import { Card, inputClass } from "../ui";
import {
  changedItems,
  diffDraft,
  draftOf,
  rangeHint,
  type SettingGroup,
  sectionsOf,
  settingFieldText,
  unitText,
  withUnit,
} from "./settingsData";

const settingsKey = ["staff", "settings"] as const;

export function Settings() {
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: () => unwrap(api.GET("/api/v1/staff/settings")),
  });
  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} />
      {settings.isPending ? (
        <Card>
          <p className="text-body-md text-ink-secondary">{T.loading}</p>
        </Card>
      ) : settings.isError ? (
        <Card>
          <p className="text-body-md text-danger-strong">{T.loadError}</p>
        </Card>
      ) : (
        // Dựng lại form mỗi khi dữ liệu đã lưu đổi, để bản nháp bám giá trị mới.
        <SettingsForm key={JSON.stringify(settings.data.groups)} groups={settings.data.groups} />
      )}
    </>
  );
}

function SettingsForm({ groups }: { groups: SettingGroup[] }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(() => draftOf(groups));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const diff = diffDraft(groups, draft);

  const save = useMutation({
    mutationFn: (values: Record<string, number>) =>
      unwrap(api.PUT("/api/v1/staff/settings", { body: { values } })),
    onSuccess: (data) => {
      qc.setQueryData(settingsKey, data);
      snacks.show({ title: T.saved });
    },
    onError: (err) => {
      const fields = fieldErrorTypes(err);
      setErrors(fields);
      setFormError(Object.keys(fields).length > 0 ? null : adminErrorText(err));
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (Object.keys(diff.errors).length > 0) {
      setErrors(diff.errors);
      return;
    }
    setErrors({});
    save.mutate(diff.values);
  };

  const pending = changedItems(groups, draft);
  const block = (sec: ReturnType<typeof sectionsOf>[number]) => (
    <section key={sec.key}>
      <h2 className="m-0 mb-1.5 font-semibold text-ink text-title-dialog">{T.sections[sec.key]}</h2>
      {sec.items.map((i) => {
        const error = errors[i.key] ? settingFieldText(errors[i.key], i) : null;
        const id = `cau-hinh-${i.key}`;
        return (
          <div key={i.key} className="group border-line border-t py-2">
            <div className="flex min-h-11 items-center gap-3">
              <label htmlFor={id} className="min-w-0 flex-1 text-body-lg text-ink">
                {T.keys[i.key] ?? i.key}
                {i.value === i.default ? null : (
                  <span className="block text-body-md text-ink-secondary num">
                    {T.byDefault(withUnit(i.default, i.unit))}
                  </span>
                )}
              </label>
              <span className="relative w-[132px] shrink-0">
                <input
                  id={id}
                  name={i.key}
                  inputMode="numeric"
                  autoComplete="off"
                  aria-invalid={!!error}
                  aria-describedby={`${id}-mien`}
                  className={cn(inputClass, "pr-14 text-right font-semibold")}
                  value={draft[i.key] ?? ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDraft((d) => ({ ...d, [i.key]: v }));
                    setErrors(({ [i.key]: _, ...rest }) => rest);
                  }}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body-md text-ink-secondary"
                >
                  {unitText(i.unit)}
                </span>
              </span>
            </div>
            {/* Khoảng cho phép chỉ hiện khi đang gõ ở ô này, hoặc khi gõ sai. */}
            <p
              id={`${id}-mien`}
              role={error ? "alert" : undefined}
              className={cn(
                "m-0 pt-1.5 text-right text-body-md",
                error ? "text-danger-strong" : "hidden text-ink-secondary group-focus-within:block",
              )}
            >
              {error ?? rangeHint(i)}
            </p>
          </div>
        );
      })}
    </section>
  );
  const [first, ...rest] = sectionsOf(groups);
  return (
    <Card className="flex max-h-full min-h-0 flex-col p-0">
      <form noValidate onSubmit={submit} className="flex min-h-0 flex-col">
        <div className="grid min-h-0 grid-cols-2 items-start gap-x-14 gap-y-8 overflow-y-auto p-8">
          {first ? block(first) : null}
          <div className="grid gap-8">{rest.map(block)}</div>
        </div>
        {/* Thanh lưu chỉ hiện khi có ô đã đổi. */}
        {pending.length > 0 ? (
          <div className="flex items-center gap-4 border-line border-t px-8 py-4">
            <ul className="m-0 flex min-w-0 flex-1 list-none flex-wrap gap-x-6 gap-y-1 p-0 text-body-md">
              {formError ? (
                <li role="alert" className="text-danger-strong">
                  {formError}
                </li>
              ) : (
                pending.map((c) => (
                  <li key={c.key} className="num">
                    {c.label} <b className="font-semibold">{T.change(c.from, c.to)}</b>
                  </li>
                ))
              )}
            </ul>
            <Button
              variant="ghost"
              size="md"
              disabled={save.isPending}
              onClick={() => {
                setDraft(draftOf(groups));
                setErrors({});
                setFormError(null);
              }}
            >
              {T.reset}
            </Button>
            <Button type="submit" size="md" disabled={save.isPending}>
              {save.isPending ? T.saving : T.save}
            </Button>
          </div>
        ) : null}
      </form>
    </Card>
  );
}
