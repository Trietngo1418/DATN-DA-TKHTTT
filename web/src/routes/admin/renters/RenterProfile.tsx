// QT-14 Hồ sơ người thuê (story 5.11; FR-31, FR-10, AD-16, AD-17): thông tin tài khoản, khóa hoặc mở
// tài khoản (chỉ Quản trị viên, hỏi lại tại chỗ trước khi khóa), lịch sử Chuyến (nhân viên không thấy
// cột Cước), số vi phạm đã xác nhận, thẻ Điểm lái (story 10.4), khối Ví và giao dịch (story 8.1,
// chỉ Quản trị viên). Bố cục R11.3: 8 cột trái là định danh và dòng thời gian (Chuyến, giao dịch ví),
// 4 cột phải là trạng thái tài khoản, vi phạm, điểm lái và nút khóa.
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
import { RenterDrivingCard } from "../driving/DrivingCards";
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
        <div className="grid min-h-0 flex-1 grid-cols-12 items-start gap-4 overflow-y-auto">
          <div className="col-span-8 flex min-w-0 flex-col gap-4">
            <IdentityCard r={renter.data} />
            <TripHistory
              filter={{ renter_id: id }}
              withFare={perms.has("trips.fare")}
              show="vehicle"
              empty={T.noTrips}
            />
            {perms.has("wallet.manage") ? <WalletBlock renterId={id} /> : null}
          </div>
          <div className="col-span-4 flex min-w-0 flex-col gap-4">
            <AccountCard r={renter.data} canLock={perms.has("renters.lock")} />
            <RenterDrivingCard renterId={renter.data.id} />
          </div>
        </div>
      )}
    </>
  );
}

/** Định danh: họ tên, email, điện thoại, loại, ngày đăng ký và kích hoạt. */
function IdentityCard({ r }: { r: RenterDetail }) {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="m-0 font-display-type text-display-xs uppercase leading-none text-ink">
        {displayName(r)}
      </h2>
      <dl className="m-0 grid grid-cols-2 gap-x-8">
        <Item label={T.fields.email}>{r.email}</Item>
        <Item label={T.fields.phone}>{r.phone ?? T.noPhone}</Item>
        <Item label={T.fields.kind}>{TARIFF_TEXT.renterKind[r.renter_kind]}</Item>
        <Item label={T.fields.created}>{formatDate(r.created_at)}</Item>
        <Item label={T.fields.activated}>
          {r.activated_at ? formatDate(r.activated_at) : T.notActivated}
        </Item>
      </dl>
    </Card>
  );
}

/** Trạng thái tài khoản, số vi phạm đã xác nhận và nút khóa, mở. */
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
      <CardTitle
        aside={
          <StatusChip tone={state === "locked" ? "overdue" : "default"}>
            {T.state[state]}
          </StatusChip>
        }
      >
        {T.account}
      </CardTitle>
      <dl className="m-0 flex flex-col">
        <Item label={T.violations}>
          <span className={cn(r.confirmed_violations > 0 && "font-semibold text-danger-strong")}>
            {T.violationCount(r.confirmed_violations)}
          </span>
        </Item>
      </dl>
      {r.account_locked ? (
        <p className="m-0 text-body-md text-ink-secondary">{T.lockedNote}</p>
      ) : null}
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
        <p role="alert" className="m-0 text-body-md text-danger-strong">
          {adminErrorText(toggle.error)}
        </p>
      ) : null}
    </Card>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-line border-t py-2">
      <dt className="shrink-0 text-body-md text-ink-secondary">{label}</dt>
      <dd className="m-0 min-w-0 truncate text-right text-body-md text-ink num">{children}</dd>
    </div>
  );
}
