// QT-14 Hồ sơ người thuê (story 5.11; FR-31, FR-10, AD-16, AD-17): thông tin tài khoản, khóa hoặc mở
// tài khoản (chỉ Quản trị viên, hỏi lại tại chỗ trước khi khóa), lịch sử Chuyến (nhân viên không thấy
// cột Cước), số vi phạm đã xác nhận, chỗ cho Điểm lái (story 10.6), khối Ví và giao dịch (story 8.1,
// chỉ Quản trị viên).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Link, useParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { InlineConfirm } from "@/components/InlineConfirm";
import { StatusChip } from "@/components/StatusChip";
import { SHELL_TEXT, RENTER_TEXT as T, TARIFF_TEXT } from "@/copy/admin";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText } from "../forms";
import { ADMIN_PATHS } from "../nav";
import { AdminToolbar, usePerms } from "../shell";
import { TripHistory } from "../trips/TripHistory";
import { Card, CardTitle } from "../ui";
import { displayName, type RenterDetail, renterState } from "./renterData";
import { WalletBlock } from "./WalletBlock";

const renterKey = (id: string) => ["staff", "renter", id] as const;

export function RenterProfile() {
  const { id = "" } = useParams();
  const perms = usePerms();
  const renter = useQuery({
    queryKey: renterKey(id),
    queryFn: () =>
      unwrap(api.GET("/api/v1/staff/renters/{renter_id}", { params: { path: { renter_id: id } } })),
  });

  return (
    <>
      <title>{SHELL_TEXT.title(T.profile)}</title>
      <AdminToolbar title={T.profile}>
        <Link
          to={ADMIN_PATHS.renters}
          className="text-body-md text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink"
        >
          {T.back}
        </Link>
      </AdminToolbar>
      {renter.isPending ? (
        <Card>
          <p className="text-body-md text-ink-secondary">{T.loading}</p>
        </Card>
      ) : renter.isError ? (
        <Card>
          <p className="text-body-md text-danger-strong">{adminErrorText(renter.error)}</p>
        </Card>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[320px_minmax(0,1fr)] gap-3">
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
            <AccountCard r={renter.data} canLock={perms.has("renters.lock")} />
            <Card>
              <CardTitle>{T.violations}</CardTitle>
              <p className="font-display-type text-display-xs text-ink num">
                {T.violationCount(renter.data.confirmed_violations)}
              </p>
            </Card>
            <Placeholder title={T.drivingScore} />
          </div>
          <div
            className={cn(
              "grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] gap-3",
              perms.has("wallet.manage") ? "grid-rows-2" : "grid-rows-1",
            )}
          >
            <TripHistory
              filter={{ renter_id: id }}
              withFare={perms.has("trips.fare")}
              show="vehicle"
              empty={T.noTrips}
            />
            {perms.has("wallet.manage") ? <WalletBlock renterId={id} /> : null}
          </div>
        </div>
      )}
    </>
  );
}

function AccountCard({ r, canLock }: { r: RenterDetail; canLock: boolean }) {
  const qc = useQueryClient();
  const [asking, setAsking] = useState(false);
  const state = renterState(r);
  const toggle = useMutation({
    mutationFn: (lock: boolean) =>
      unwrap(
        lock
          ? api.POST("/api/v1/staff/renters/{renter_id}/lock", {
              params: { path: { renter_id: r.id } },
            })
          : api.POST("/api/v1/staff/renters/{renter_id}/unlock", {
              params: { path: { renter_id: r.id } },
            }),
      ),
    onSuccess: (next) => {
      setAsking(false);
      qc.setQueryData(renterKey(r.id), next);
      qc.invalidateQueries({ queryKey: ["staff", "renters"] });
    },
  });

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{T.account}</CardTitle>
      <div className="flex flex-col gap-1">
        <h2 className="text-title-dialog font-semibold text-ink">{displayName(r)}</h2>
        <span>
          <StatusChip tone={state === "locked" ? "overdue" : "default"}>
            {T.state[state]}
          </StatusChip>
        </span>
      </div>
      <dl className="m-0 flex flex-col">
        <Item label={T.fields.email}>{r.email}</Item>
        <Item label={T.fields.phone}>{r.phone ?? T.noPhone}</Item>
        <Item label={T.fields.kind}>{TARIFF_TEXT.renterKind[r.renter_kind]}</Item>
        <Item label={T.fields.created}>{formatDate(r.created_at)}</Item>
        <Item label={T.fields.activated}>
          {r.activated_at ? formatDate(r.activated_at) : T.notActivated}
        </Item>
      </dl>
      {r.account_locked ? <p className="text-help text-ink-secondary">{T.lockedNote}</p> : null}
      {canLock ? (
        asking ? (
          <InlineConfirm
            question={T.lockQuestion(displayName(r))}
            consequence={T.lockConsequence}
            confirmLabel={T.lockConfirm}
            busy={toggle.isPending}
            onConfirm={() => toggle.mutate(true)}
            onCancel={() => setAsking(false)}
          />
        ) : r.account_locked ? (
          <Button
            variant="ghost"
            size="md"
            disabled={toggle.isPending}
            onClick={() => toggle.mutate(false)}
            className="self-start"
          >
            {T.unlock}
          </Button>
        ) : (
          <Button variant="danger" onClick={() => setAsking(true)} className="self-start">
            {T.lock}
          </Button>
        )
      ) : null}
      {toggle.isError ? (
        <p role="alert" className="text-body-sm text-danger-strong">
          {adminErrorText(toggle.error)}
        </p>
      ) : null}
    </Card>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-line border-b py-2">
      <dt className="text-body-sm text-ink-secondary">{label}</dt>
      <dd className="m-0 min-w-0 truncate text-right text-body-md text-ink num">{children}</dd>
    </div>
  );
}

function Placeholder({ title }: { title: string }) {
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      <p className="text-body-md text-ink-tertiary">{T.notYet}</p>
    </Card>
  );
}
