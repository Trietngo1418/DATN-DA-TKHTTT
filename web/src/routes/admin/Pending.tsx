// Màn của mục chưa dựng ở bản này (story khác sẽ thay). Mục vẫn có trên thanh bên để thanh bên đủ
// cấu trúc theo vai trò (NFR-09); màn chỉ có tiêu đề và một lối về bản đồ đội xe.
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { SHELL_TEXT, PENDING_TEXT as T } from "@/copy/admin";
import { ADMIN_PATHS } from "./nav";
import { AdminToolbar } from "./shell";

export function Pending({ title }: { title: string }) {
  return (
    <>
      <title>{SHELL_TEXT.title(title)}</title>
      <AdminToolbar title={title} />
      <section className="flex flex-col items-start gap-6 rounded-xl bg-card p-card">
        <p className="max-w-[36rem] text-body-lg text-ink-secondary">{T.note}</p>
        <Button asChild variant="ghost" size="md">
          <Link to={ADMIN_PATHS.fleetMap}>{T.back}</Link>
        </Button>
      </section>
    </>
  );
}
