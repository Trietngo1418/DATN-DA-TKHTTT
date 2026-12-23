// Người đang mở ở bên phải trang Người thuê (FR-31, FR-10; điểm lái story 10.4): các lần vi phạm và nút
// khóa đứng trước, rồi từng mục mở ra tại chỗ. Ví chỉ Quản trị viên thấy, nhân viên không có Cước (API bỏ
// hẳn các trường tiền).
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { RidingCompare } from "@/components/RidingCompare";
import { StateTag } from "@/components/StateTag";
import { SHELL_TEXT, RENTER_TEXT as T, TRIP_TEXT } from "@/copy/admin";
import { DRIVING_TEXT } from "@/copy/driving";
import { formatDate, formatDistance, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { scoreText } from "../driving/drivingData";
import { useRenterDriving } from "../driving/queries";
import { ADMIN_PATHS } from "../nav";
import { usePerms } from "../shell";
import { shortDay, tripPath } from "../trips/tripData";
import { Card } from "../ui";
import { Fold, Line } from "./parts";
import { type useLock, useRenter } from "./queries";
import {
  activatedText,
  displayName,
  isRepeat,
  type RenterDetail,
  type RenterRow,
  type RenterTrip,
  renterState,
  stationLabel,
} from "./renterData";
import { WalletFold } from "./WalletFold";

export const RENTER_PANEL_ID = "nguoi-dang-mo";

/** Vỏ đứng yên khi đổi người, để nhận con trỏ bàn phím sau khi khóa. */
function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      id={RENTER_PANEL_ID}
      tabIndex={-1}
      aria-label={label}
      className="flex max-h-full min-h-0 flex-col rounded-xl"
    >
      {children}
    </section>
  );
}

/** Tài khoản bình thường thì không có nhãn. */
export function StatusTag({ r }: { r: Pick<RenterRow, "status" | "account_locked"> }) {
  const state = renterState(r);
  if (state === "active") return null;
  return <StateTag tone={state === "locked" ? "urgent" : "plain"}>{T.state[state]}</StateTag>;
}

export function RenterPanel({
  id,
  today,
  lock,
}: {
  id: string;
  today: string;
  lock: ReturnType<typeof useLock>;
}) {
  const renter = useRenter(id);
  const box = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi người thì về đầu thẻ
  useEffect(() => {
    box.current?.scrollTo({ top: 0 });
  }, [id]);
  const r = renter.data;
  if (!r)
    return (
      <Frame label={T.screen}>
        <Card className="p-6">
          {!renter.isError ? (
            <ListSkeleton label={T.loading} rows={5} />
          ) : renter.error instanceof ApiError && [404, 422].includes(renter.error.status) ? (
            <p role="alert" className="m-0 text-body-md text-ink">
              {DRIVING_TEXT.renterNotFound}
            </p>
          ) : (
            <LoadError
              compact
              text={T.loadError}
              retry={SHELL_TEXT.retry}
              onRetry={() => renter.refetch()}
            />
          )}
        </Card>
      </Frame>
    );
  return (
    <Frame label={displayName(r)}>
      <Card
        ref={box}
        aria-busy={renter.isPlaceholderData}
        inert={renter.isPlaceholderData}
        className={cn(
          "min-h-0 overflow-y-auto p-6 transition-opacity",
          renter.isPlaceholderData && "opacity-60",
        )}
      >
        {/* Đổi người thì các mục mở ra và form đang gõ bắt đầu lại từ đầu. */}
        <Profile key={r.id} r={r} today={today} lock={lock} />
      </Card>
    </Frame>
  );
}

function Profile({
  r,
  today,
  lock,
}: {
  r: RenterDetail;
  today: string;
  lock: ReturnType<typeof useLock>;
}) {
  const perms = usePerms();
  const [adjusting, setAdjusting] = useState(false);
  const activated = activatedText(r);
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h2 className="m-0 min-w-0 font-semibold text-ink text-title-page">{displayName(r)}</h2>
        <span className="mt-1 shrink-0 empty:hidden">
          <StatusTag r={r} />
        </span>
      </div>
      <p className="m-0 mt-1 text-body-md text-ink-secondary [overflow-wrap:anywhere]">{r.email}</p>
      <p className="m-0 text-body-md text-ink-secondary num">
        {[T.kinds[r.renter_kind], r.phone].filter(Boolean).join(" · ")}
      </p>

      {r.violations.length ? (
        <section className="mt-5">
          <h3 className="m-0 mb-1 flex items-baseline justify-between gap-3 font-semibold text-body-lg text-ink">
            {T.violations}
            <span className="font-normal text-body-md text-ink-secondary num">
              {T.violationsOf(r.confirmed_violations, r.trips_total)}
            </span>
          </h3>
          {r.violations.map((t) => (
            <TripLink key={t.id} t={t} today={today} />
          ))}
        </section>
      ) : null}

      {perms.has("renters.lock") ? <LockStep r={r} lock={lock} quiet={adjusting} /> : null}

      <div className="mt-4">
        <DrivingLine id={r.id} />
        <Fold
          label={T.tripsShort}
          value={r.trips_total.toLocaleString("vi-VN")}
          start={!r.violations.length}
        >
          {r.recent_trips.map((t) => (
            <TripLink key={t.id} t={t} today={today} aside={asideOf(t)} />
          ))}
          {r.trips_total === 0 ? (
            <p className="m-0 pb-2.5 text-body-md text-ink-secondary">{T.noTrips}</p>
          ) : null}
          {r.trips_total > r.recent_trips.length ? (
            <Button asChild variant="ghost" size="md" className="mt-2.5 mb-3 w-full">
              <Link to={`${ADMIN_PATHS.trips}?q=${encodeURIComponent(r.email)}&nguoi=${r.id}`}>
                {T.allTrips(r.trips_total)}
              </Link>
            </Button>
          ) : null}
        </Fold>
        {perms.has("wallet.manage") ? (
          <WalletFold
            renterId={r.id}
            today={today}
            adjusting={adjusting}
            onAdjusting={setAdjusting}
          />
        ) : null}
        <Line label={T.created}>{formatDate(r.created_at)}</Line>
        {activated ? <Line label={T.activated}>{activated}</Line> : null}
      </div>
    </>
  );
}

/** Bên phải một chuyến: Cước với Quản trị viên, quãng đường với nhân viên. */
function asideOf(t: RenterTrip): string {
  if (!t.ended_at) return T.running;
  if (t.fare === undefined) return formatDistance(t.actual_m);
  return t.fare === null ? "" : formatMoney(t.fare);
}

/** Một chuyến: bấm cả dòng để mở ở trang Chuyến. */
function TripLink({ t, today, aside }: { t: RenterTrip; today: string; aside?: string }) {
  return (
    <div className="border-line border-t">
      <Link
        to={tripPath(t.id)}
        className="-mx-2 grid min-h-10 grid-cols-[44px_52px_minmax(0,1fr)_auto_14px] items-center gap-2 rounded-xs px-2 text-body-md text-ink no-underline num hover:bg-mist"
      >
        <span>{shortDay(t.started_at, today)}</span>
        <b className="font-semibold">{t.vehicle_code}</b>
        <span className="truncate text-ink-secondary">
          {t.end_station ? stationLabel(t.end_station) : t.ended_at ? TRIP_TEXT.outside : null}
        </span>
        <span>{aside}</span>
        <Icon name="chev" size={14} className="text-ink-secondary" />
      </Link>
    </div>
  );
}

/** Khóa hoặc mở tài khoản. Chỉ tô đầy khi đó là việc nên làm, và khi form ví chưa mở. */
function LockStep({
  r,
  lock,
  quiet,
}: {
  r: RenterDetail;
  lock: ReturnType<typeof useLock>;
  quiet: boolean;
}) {
  const main = (r.account_locked || isRepeat(r)) && !quiet;
  const note = r.account_locked ? T.lockedNote : isRepeat(r) ? T.lockNote : null;
  return (
    <div className="mt-4">
      <Button
        variant={main ? "primary" : "ghost"}
        size="md"
        disabled={lock.isPending}
        onClick={() => lock.mutate({ renter: r, lock: !r.account_locked })}
        className={cn(
          !main &&
            !r.account_locked &&
            "border-danger-strong text-danger-strong hover:border-danger-strong hover:bg-mist hover:text-danger-strong",
        )}
      >
        {r.account_locked ? T.unlock : T.lock}
      </Button>
      {note ? <p className="m-0 mt-2 text-body-md text-ink-secondary">{note}</p> : null}
    </div>
  );
}

function DrivingLine({ id }: { id: string }) {
  const can = usePerms().has("driving_score.view");
  const q = useRenterDriving(id, can);
  if (q.isLoadingError)
    return (
      <LoadError
        compact
        className="border-line border-t py-3"
        text={DRIVING_TEXT.loadError}
        retry={SHELL_TEXT.retry}
        onRetry={() => q.refetch()}
      />
    );
  if (q.data?.average == null) return null;
  const score = TRIP_TEXT.score(scoreText(q.data.average));
  const riding = q.data.compare;
  if (!riding) return <Line label={T.score}>{score}</Line>;
  return (
    <Fold label={T.score} value={score} start={riding.rough}>
      <RidingCompare riding={riding} className="pt-1 pb-4" />
    </Fold>
  );
}
