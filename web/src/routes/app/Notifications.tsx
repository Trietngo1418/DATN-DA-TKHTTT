// Màn Thông báo (NT-25, story 4.10): sáu loại thông báo của Người thuê, mới nhất trước. Mở một
// thông báo thì đánh dấu đã đọc (số trên chuông giảm theo số server trả) rồi đi tới màn liên quan.
// Danh sách rỗng có một câu và lối về bản đồ xe.
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { type NotificationOut, useNotifications, useReadNotification } from "@/api/renter";
import { Button } from "@/components/Button";
import { NOTIFICATIONS_TEXT as T } from "@/copy/notifications";
import { notificationView } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { formatWhen } from "@/lib/when";
import { AppPage } from "./AppPage";
import { APP_PATHS } from "./paths";

function Row({ n, onOpen }: { n: NotificationOut; onOpen: (n: NotificationOut) => void }) {
  const v = notificationView(n.kind, n.payload);
  const unread = n.read_at === null;
  return (
    <li className="border-line border-t first:border-t-0">
      <Link
        to={v.to}
        onClick={() => onOpen(n)}
        className="group -mx-3 flex gap-3 rounded-md px-3 py-4 text-ink no-underline hover:bg-mist"
      >
        <span
          aria-hidden
          className={cn(
            "mt-2 size-2.5 shrink-0 rounded-full",
            unread ? "bg-ink" : "bg-transparent",
          )}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={cn("text-body-lg", unread ? "font-semibold" : "font-medium")}>
            {unread ? <span className="sr-only">{`${T.unread}. `}</span> : null}
            {v.title}
          </span>
          <span className="text-pretty text-body-md text-ink-secondary num">{v.body}</span>
          <span className="font-mono text-label-mono-sm text-ink-tertiary num">
            {formatWhen(n.created_at)}
          </span>
        </span>
      </Link>
    </li>
  );
}

export default function Notifications() {
  const qc = useQueryClient();
  const list = useNotifications();
  const read = useReadNotification(qc);
  const items = list.data?.items ?? [];

  const open = (n: NotificationOut) => {
    if (n.read_at === null) read.mutate(n.id);
  };

  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      back={{ to: APP_PATHS.map, label: T.back }}
    >
      {list.isPending ? (
        <p role="status" className="m-0 text-body-lg text-ink-secondary">
          {T.loading}
        </p>
      ) : list.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="m-0 text-body-lg text-ink">{T.error}</p>
          <Button variant="ghost" size="md" onClick={() => list.refetch()}>
            {T.retry}
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-start gap-6">
          <p className="m-0 text-pretty text-body-lg text-ink-secondary">{T.empty}</p>
          <Button asChild>
            <Link to={APP_PATHS.map}>{T.toMap}</Link>
          </Button>
        </div>
      ) : (
        <ul aria-label={T.listLabel(list.data.unread)} className="m-0 list-none p-0">
          {items.map((n) => (
            <Row key={n.id} n={n} onOpen={open} />
          ))}
        </ul>
      )}
    </AppPage>
  );
}
