// QT-27 Tài khoản nhân viên (story 6.4, FR-32, NFR-10): danh sách Nhân viên vận hành và Quản trị viên,
// thêm nhân viên (thư mời đặt mật khẩu, dùng lại màn Đặt mật khẩu mới), sửa họ tên, vai trò, vô hiệu
// hóa hoặc bật lại, gửi lại thư mời. Chỉ Quản trị viên vào được; không ai tự đổi quyền của mình.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useSession } from "@/api/account";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { InlineConfirm } from "@/components/InlineConfirm";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { StateTag } from "@/components/StateTag";
import { ROLE_TEXT, SHELL_TEXT, STAFF_TEXT as T } from "@/copy/admin";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText, fieldErrorTypes } from "../forms";
import { AdminToolbar } from "../shell";
import { Card, Field, inputClass, tableClass, tdClass, thClass } from "../ui";
import { PeopleTabs } from "./PeopleTabs";
import {
  checkDraft,
  hasIssues,
  issuesOf,
  NAME_MAX,
  nameOf,
  patchOf,
  STAFF_ROLES,
  type StaffAccount,
  type StaffDraft,
  type StaffInvited,
  type StaffIssues,
  type StaffRole,
  staffState,
} from "./staffData";

const staffKey = ["staff", "staff-accounts"] as const;

function at(iso: string): string {
  return `${formatDate(iso)} ${formatTime(iso)}`;
}

export function StaffAccounts() {
  const me = useSession().data?.id;
  const [dialog, setDialog] = useState<{ kind: "new" } | { kind: "edit"; id: string } | null>(null);
  const list = useQuery({
    queryKey: staffKey,
    queryFn: () => unwrap(api.GET("/api/v1/staff/staff-accounts")),
  });
  const rows = list.data ?? [];
  const editing = dialog?.kind === "edit" ? rows.find((r) => r.id === dialog.id) : undefined;

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} status={list.data ? T.count(rows.length) : undefined}>
        <PeopleTabs />
        <Button size="md" onClick={() => setDialog({ kind: "new" })}>
          <Icon name="plus" size={18} />
          {T.add}
        </Button>
      </AdminToolbar>
      <Card className="flex max-h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list.isPending ? (
            <p className="text-body-md text-ink-secondary">{T.loading}</p>
          ) : list.isError ? (
            <p className="text-body-md text-danger-strong">{T.loadError}</p>
          ) : rows.length === 0 ? (
            <p className="text-body-md text-ink-secondary">{T.empty}</p>
          ) : (
            <table className={tableClass}>
              <thead className="sticky top-0 z-[1] bg-card">
                <tr>
                  <th className={thClass}>{T.col.person}</th>
                  <th className={thClass}>{T.col.role}</th>
                  <th className={thClass}>
                    <span className="sr-only">{T.col.state}</span>
                  </th>
                  <th className={cn(thClass, "w-10")}>
                    <span className="sr-only">{T.edit}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const state = staffState(a);
                  const self = a.id === me;
                  return (
                    <tr
                      key={a.id}
                      className={cn("h-14", !self && "cursor-pointer hover:bg-mist")}
                      onClick={self ? undefined : () => setDialog({ kind: "edit", id: a.id })}
                    >
                      <td className={cn(tdClass, "max-w-[360px]")}>
                        <span className="flex items-baseline gap-2">
                          {self ? (
                            <b className="truncate font-semibold">{a.full_name ?? T.noName}</b>
                          ) : (
                            <button
                              type="button"
                              aria-label={`${T.edit} ${nameOf(a)}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDialog({ kind: "edit", id: a.id });
                              }}
                              className={cn(
                                "cursor-pointer truncate text-left font-semibold text-ink focus-visible:underline",
                                !a.full_name && "font-normal text-ink-tertiary",
                              )}
                            >
                              {a.full_name ?? T.noName}
                            </button>
                          )}
                          {self ? (
                            <span className="text-body-sm text-ink-secondary">{T.you}</span>
                          ) : null}
                        </span>
                        <span className="block truncate text-body-md text-ink-secondary">
                          {a.email}
                        </span>
                      </td>
                      <td className={cn(tdClass, "whitespace-nowrap")}>{ROLE_TEXT[a.role]}</td>
                      <td className={tdClass}>
                        {/* Tài khoản đang dùng là bình thường: chỉ tài khoản có chuyện mới mang nhãn. */}
                        {state === "active" ? null : (
                          <StateTag tone={state === "expired" ? "low" : "plain"}>
                            {T.state[state]}
                          </StateTag>
                        )}
                        {state === "pending" && a.invite_expires_at ? (
                          <span className="block text-body-md text-ink-secondary num">
                            {T.inviteUntil(at(a.invite_expires_at))}
                          </span>
                        ) : null}
                      </td>
                      <td className={cn(tdClass, "text-right")}>
                        {self ? null : (
                          <Icon name="chev" size={16} className="inline text-ink-secondary" />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </Card>
      {dialog?.kind === "new" ? <AddDialog onClose={() => setDialog(null)} /> : null}
      {editing ? <EditDialog a={editing} onClose={() => setDialog(null)} /> : null}
    </>
  );
}

function RoleField({ value, onChange }: { value: StaffRole; onChange: (r: StaffRole) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-body-md font-medium text-ink">{T.form.role}</span>
      <SegmentedToggle
        label={T.form.role}
        value={value}
        onValueChange={(v) => (v ? onChange(v as StaffRole) : null)}
        options={STAFF_ROLES.map((r) => ({ value: r, label: ROLE_TEXT[r] }))}
        className="self-start bg-mist"
      />
      <p className="text-body-md text-ink-tertiary">{T.roleHint[value]}</p>
    </div>
  );
}

function NameField({
  value,
  error,
  onChange,
}: {
  value: string;
  error: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={T.form.name} hint={T.form.nameHint} error={error ? T.formError.name : null}>
      {(p) => (
        <input
          {...p}
          autoComplete="off"
          maxLength={NAME_MAX + 20}
          className={inputClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

function AddDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<StaffDraft>({ email: "", full_name: "", role: "operator" });
  const [issues, setIssues] = useState<StaffIssues>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<StaffInvited | null>(null);

  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/staff/staff-accounts", {
          body: {
            email: draft.email.trim(),
            full_name: draft.full_name.trim() || null,
            role: draft.role,
          },
        }),
      ),
    onSuccess: (a) => {
      qc.invalidateQueries({ queryKey: staffKey });
      setDone(a);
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
    const found = checkDraft(draft, { withEmail: true });
    setIssues(found);
    if (!hasIssues(found)) create.mutate();
  };

  if (done) {
    return (
      <Dialog
        open
        onOpenChange={(o) => (o ? null : onClose())}
        title={done.email_sent ? T.created(done.email) : T.createdNoMail(done.email)}
        description={T.createdNote}
      >
        {done.email_sent ? null : (
          <p role="alert" className="text-body-md text-danger-strong">
            {T.notSent}
          </p>
        )}
        <Button onClick={onClose} className="w-full">
          {T.close}
        </Button>
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title={T.dialogAdd}
      description={T.dialogAddNote}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          label={T.form.email}
          hint={T.form.emailHint}
          error={issues.email ? T.formError.email[issues.email] : null}
        >
          {(p) => (
            <input
              {...p}
              type="email"
              autoComplete="off"
              spellCheck={false}
              maxLength={254}
              className={inputClass}
              value={draft.email}
              onChange={(e) => {
                setDraft({ ...draft, email: e.target.value });
                setIssues({ ...issues, email: undefined });
              }}
            />
          )}
        </Field>
        <NameField
          value={draft.full_name}
          error={!!issues.name}
          onChange={(full_name) => {
            setDraft({ ...draft, full_name });
            setIssues({ ...issues, name: undefined });
          }}
        />
        <RoleField value={draft.role} onChange={(role) => setDraft({ ...draft, role })} />
        {formError ? (
          <p role="alert" className="text-body-md text-danger-strong">
            {formError}
          </p>
        ) : null}
        <div className="flex flex-col gap-2">
          <Button type="submit" disabled={create.isPending} className="w-full">
            {create.isPending ? T.saving : T.create}
          </Button>
          <Button variant="text" size="md" onClick={onClose} className="self-center">
            {T.cancel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function EditDialog({ a, onClose }: { a: StaffAccount; onClose: () => void }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<StaffDraft>({
    email: a.email,
    full_name: a.full_name ?? "",
    role: a.role,
  });
  const [issues, setIssues] = useState<StaffIssues>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [resent, setResent] = useState<StaffInvited | null>(null);
  const state = staffState(a);

  const fail = (err: unknown) => {
    const fromServer = issuesOf(fieldErrorTypes(err));
    if (hasIssues(fromServer)) setIssues(fromServer);
    else setFormError(adminErrorText(err));
  };
  const store = (next: StaffAccount) =>
    qc.setQueryData<StaffAccount[]>(staffKey, (old) =>
      old?.map((r) => (r.id === next.id ? next : r)),
    );

  const save = useMutation({
    mutationFn: (body: ReturnType<typeof patchOf> | { status: "active" | "disabled" }) =>
      unwrap(
        api.PATCH("/api/v1/staff/staff-accounts/{account_id}", {
          params: { path: { account_id: a.id } },
          body,
        }),
      ),
    onSuccess: (next, body) => {
      store(next);
      qc.invalidateQueries({ queryKey: staffKey });
      if (!("status" in body)) onClose();
      setAsking(false);
    },
    onError: (err) => {
      setAsking(false);
      fail(err);
    },
  });
  const resend = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/staff/staff-accounts/{account_id}/invite", {
          params: { path: { account_id: a.id } },
        }),
      ),
    onSuccess: (next) => {
      setResent(next);
      qc.invalidateQueries({ queryKey: staffKey });
    },
    onError: fail,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const found = checkDraft(draft, { withEmail: false });
    setIssues(found);
    if (hasIssues(found)) return;
    const patch = patchOf(a, draft);
    if (Object.keys(patch).length === 0) onClose();
    else save.mutate(patch);
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title={T.dialogEdit}
      description={a.email}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <NameField
          value={draft.full_name}
          error={!!issues.name}
          onChange={(full_name) => {
            setDraft({ ...draft, full_name });
            setIssues({ ...issues, name: undefined });
          }}
        />
        <RoleField value={draft.role} onChange={(role) => setDraft({ ...draft, role })} />
        {draft.role !== a.role && state !== "disabled" ? (
          <p className="-mt-2 text-body-md text-ink-secondary">{T.roleChangeNote}</p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" size="md" disabled={save.isPending}>
            {save.isPending ? T.saving : T.save}
          </Button>
          <Button variant="text" size="md" onClick={onClose}>
            {T.cancel}
          </Button>
        </div>
      </form>

      <section className="flex flex-col gap-3 border-line border-t pt-4">
        <h3 className="m-0 font-semibold text-body-lg text-ink">{T.access}</h3>
        {state === "pending" || state === "expired" ? (
          <div className="flex flex-col gap-1">
            <Button
              variant="ghost"
              size="md"
              className="self-start"
              disabled={resend.isPending}
              onClick={() => resend.mutate()}
            >
              {T.resend}
            </Button>
            {resent ? (
              <p role="status" className="text-body-md text-ink-secondary">
                {resent.email_sent ? T.resent : T.notSent}
              </p>
            ) : null}
          </div>
        ) : null}
        {state === "disabled" ? (
          <div className="flex flex-col gap-2">
            <p className="text-body-md text-ink-secondary">{T.disabledNote}</p>
            <Button
              variant="ghost"
              size="md"
              className="self-start"
              disabled={save.isPending}
              onClick={() => save.mutate({ status: "active" })}
            >
              {T.enable}
            </Button>
          </div>
        ) : asking ? (
          <InlineConfirm
            question={T.disableQuestion(nameOf(a))}
            consequence={T.disableConsequence}
            confirmLabel={T.disable}
            busy={save.isPending}
            onConfirm={() => save.mutate({ status: "disabled" })}
            onCancel={() => setAsking(false)}
          />
        ) : (
          <Button variant="danger" size="md" className="self-start" onClick={() => setAsking(true)}>
            {T.disable}
          </Button>
        )}
        {formError ? (
          <p role="alert" className="text-body-md text-danger-strong">
            {formError}
          </p>
        ) : null}
      </section>
    </Dialog>
  );
}
