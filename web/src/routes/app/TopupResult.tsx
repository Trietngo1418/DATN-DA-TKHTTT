// Màn Kết quả nạp tiền (NT-21, story 8.2): VNPay trả người dùng về đây kèm `?don=<id>`. Màn chỉ
// đọc trạng thái đơn ở server (IPN mới là nơi cộng tiền), hỏi lại mỗi 1,5 giây khi đơn còn chờ,
// quá 2 phút thì thôi tự hỏi và cho người dùng tự bấm hỏi lại.
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { refreshWallet, useTopup } from "@/api/renter";
import { Button } from "@/components/Button";
import { MoneyFigure } from "@/components/MoneyFigure";
import { TOPUP_RESULT_TEXT as T } from "@/copy/wallet";
import { nextPollMs, TOPUP_POLL_LIMIT_MS } from "@/lib/topup";
import { AppPage } from "./AppPage";
import { TOPUP_PATH } from "./RenterDock";

function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-8 flex flex-col gap-3 sm:flex-row">{children}</div>;
}

function LinkButton({
  to,
  variant,
  children,
}: {
  to: string;
  variant: "primary" | "ghost";
  children: string;
}) {
  return (
    <Button asChild variant={variant} className="w-full sm:w-auto">
      <Link to={to}>{children}</Link>
    </Button>
  );
}

export default function TopupResult() {
  const [params] = useSearchParams();
  const id = params.get("don");
  const qc = useQueryClient();
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [slow, setSlow] = useState(false);
  const order = useTopup(id, (status) =>
    slow ? false : nextPollMs(status, startedAt, Date.now()),
  );
  const status = order.data?.status;

  // Hết 2 phút mà đơn vẫn chờ: thôi tự hỏi, đổi chữ trên màn.
  useEffect(() => {
    setSlow(false);
    const left = TOPUP_POLL_LIMIT_MS - (Date.now() - startedAt);
    const timer = window.setTimeout(() => setSlow(true), Math.max(left, 0));
    return () => window.clearTimeout(timer);
  }, [startedAt]);

  // Đơn đã trả: thẻ số dư trên bản đồ và lịch sử Ví lấy lại số mới.
  useEffect(() => {
    if (status === "paid") refreshWallet(qc);
  }, [status, qc]);

  function askAgain() {
    setStartedAt(Date.now());
    order.refetch();
  }

  const back = { to: "/app/vi", label: T.back };
  const page = (headline: string, lede: ReactNode, body: ReactNode) => (
    <AppPage documentTitle={T.documentTitle} headline={headline} lede={lede} back={back}>
      {body}
    </AppPage>
  );

  const missing =
    !id ||
    (order.error instanceof ApiError && (order.error.status === 404 || order.error.status === 422));
  if (missing) {
    return page(
      T.missingHeadline,
      T.missingLede,
      <Actions>
        <LinkButton to="/app/vi" variant="primary">
          {T.toWallet}
        </LinkButton>
        <LinkButton to="/app" variant="ghost">
          {T.toMap}
        </LinkButton>
      </Actions>,
    );
  }

  if (order.isError) {
    return page(
      T.slowHeadline,
      <span role="alert">{T.errorLede}</span>,
      <Actions>
        <Button className="w-full sm:w-auto" onClick={askAgain}>
          {T.checkAgain}
        </Button>
      </Actions>,
    );
  }

  const o = order.data;
  if (o?.status === "paid") {
    return page(
      T.paidHeadline,
      null,
      <div role="status">
        <MoneyFigure
          label={T.paidLabel}
          amount={o.amount}
          breakdown={o.balance != null ? T.newBalance(o.balance) : ""}
          size="sm"
        />
        {o.debt ? (
          <p className="m-0 mt-2 text-body-md text-danger-strong num">{T.debtLeft(o.debt)}</p>
        ) : null}
        <p className="m-0 mt-4 text-body-md text-ink-secondary">{T.paidNote}</p>
        <Actions>
          <LinkButton to="/app" variant="primary">
            {T.toMap}
          </LinkButton>
          <LinkButton to="/app/vi" variant="ghost">
            {T.toWallet}
          </LinkButton>
        </Actions>
      </div>,
    );
  }

  if (o?.status === "failed") {
    return page(
      T.failedHeadline,
      <span role="status">{T.failedLede(o.amount)}</span>,
      <Actions>
        <LinkButton to={TOPUP_PATH} variant="primary">
          {T.again}
        </LinkButton>
        <LinkButton to="/app/vi" variant="ghost">
          {T.toWallet}
        </LinkButton>
      </Actions>,
    );
  }

  // Đang tải lần đầu hoặc đơn còn chờ IPN.
  return page(
    slow ? T.slowHeadline : T.pendingHeadline,
    <span role="status">{slow ? T.slowLede : T.pendingLede}</span>,
    <Actions>
      {slow ? (
        <Button className="w-full sm:w-auto" onClick={askAgain}>
          {T.checkAgain}
        </Button>
      ) : null}
      <LinkButton to="/app/vi" variant={slow ? "ghost" : "primary"}>
        {T.toWallet}
      </LinkButton>
    </Actions>,
  );
}
