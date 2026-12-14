// QT-29 Cấu hình hệ thống (story 6.5 phần 6.6, FR-55, AD-18): sáu nhóm giá trị vận hành trên một màn,
// mỗi ô có đơn vị, miền hợp lệ và mặc định. Chỉ gửi mục đã đổi; sai ô nào báo ô đó, không lưu gì.
// Chỉ Quản trị viên mở được (route chặn theo quyền `settings.manage`).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { SHELL_TEXT, SETTINGS_TEXT as T } from "@/copy/admin";
import { cn } from "@/lib/utils";
import { adminErrorText, fieldErrorTypes } from "../forms";
import { AdminToolbar } from "../shell";
import { Card, CardTitle, Field, inputClass } from "../ui";
import {
  diffDraft,
  draftOf,
  rangeHint,
  type SettingGroup,
  settingFieldText,
  unitText,
} from "./settingsData";

const settingsKey = ["staff", "settings"] as const;

export function Settings() {
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: () => unwrap(api.GET("/api/v1/staff/settings")),
  });
  // Lời báo đã lưu đặt ở đây vì form dựng lại sau khi lưu.
  const [notice, setNotice] = useState<string | null>(null);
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
        <SettingsForm
          key={JSON.stringify(settings.data.groups)}
          groups={settings.data.groups}
          notice={notice}
          onNotice={setNotice}
        />
      )}
    </>
  );
}

function SettingsForm({
  groups,
  notice,
  onNotice,
}: {
  groups: SettingGroup[];
  notice: string | null;
  onNotice: (text: string | null) => void;
}) {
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
      onNotice(T.saved);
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
    onNotice(null);
    if (Object.keys(diff.errors).length > 0) {
      setErrors(diff.errors);
      return;
    }
    setErrors({});
    save.mutate(diff.values);
  };

  return (
    <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-3 items-start gap-3">
          {groups.map((g) => (
            <Card key={g.group}>
              <CardTitle>{T.groups[g.group] ?? g.group}</CardTitle>
              {T.groupNotes[g.group] ? (
                <p className="-mt-1 mb-3 text-help text-ink-tertiary">{T.groupNotes[g.group]}</p>
              ) : null}
              <div className="flex flex-col gap-4">
                {g.items.map((i) => (
                  <Field
                    key={i.key}
                    label={T.keys[i.key] ?? i.key}
                    hint={rangeHint(i)}
                    error={errors[i.key] ? settingFieldText(errors[i.key], i) : null}
                  >
                    {(p) => (
                      <div className="relative">
                        <input
                          {...p}
                          name={i.key}
                          inputMode="numeric"
                          autoComplete="off"
                          className={cn(inputClass, "pr-16 text-right")}
                          value={draft[i.key] ?? ""}
                          onChange={(e) => {
                            const v = e.target.value;
                            setDraft((d) => ({ ...d, [i.key]: v }));
                            setErrors(({ [i.key]: _, ...rest }) => rest);
                            onNotice(null);
                          }}
                        />
                        <span
                          aria-hidden
                          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body-md text-ink-tertiary"
                        >
                          {unitText(i.unit)}
                        </span>
                      </div>
                    )}
                  </Field>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
      <Card className="flex shrink-0 items-center gap-3 py-3">
        <p aria-live="polite" className="text-body-md text-ink">
          {formError ? (
            <span role="alert" className="text-danger-strong">
              {formError}
            </span>
          ) : (
            (notice ?? T.changed(diff.changed))
          )}
        </p>
        <div className="ml-auto flex gap-3">
          <Button
            variant="ghost"
            size="md"
            disabled={diff.changed === 0 || save.isPending}
            onClick={() => {
              setDraft(draftOf(groups));
              setErrors({});
              setFormError(null);
            }}
          >
            {T.reset}
          </Button>
          <Button type="submit" size="md" disabled={diff.changed === 0 || save.isPending}>
            {save.isPending ? T.saving : T.save}
          </Button>
        </div>
      </Card>
    </form>
  );
}
