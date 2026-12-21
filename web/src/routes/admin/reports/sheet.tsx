// Khung chung của ba tab Báo cáo thống kê bản 21/12/2026: một tờ liền trên thẻ, câu kết luận to nhất
// trang (số trong câu dùng Barlow), tiêu đề khối là câu kết luận, dòng việc có chấm mức độ và nút viền.
import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { SHIFT_TEXT as S } from "@/copy/reportDecide";
import { cn } from "@/lib/utils";
import { Card } from "../ui";

/** Số trong câu kết luận: Barlow, to hơn chữ quanh nó. */
export function Num({ children, tone }: { children: ReactNode; tone?: "bad" | "model" }) {
  return (
    <span
      className={cn(
        "font-display font-semibold text-display-sm leading-none",
        tone === "bad" && "text-danger-strong",
        tone === "model" && "text-chart-1",
      )}
    >
      {children}
    </span>
  );
}

/** Câu kết luận mở đầu tab: cỡ lớn nhất trang, nền sáng. */
export function Lead({ title, line }: { title: ReactNode; line?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3">
      <h2 className="m-0 max-w-[34ch] text-balance font-sans font-semibold text-display-xs text-ink">
        {title}
      </h2>
      {line ? (
        <p className="m-0 max-w-[62ch] text-ink-secondary text-title-dialog">{line}</p>
      ) : null}
    </header>
  );
}

/** Tiêu đề khối: câu kết luận, dòng phụ nói hình đo gì. */
export function SectionHead({
  title,
  sub,
  aside,
}: {
  title: ReactNode;
  sub?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 pb-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="m-0 text-pretty font-semibold text-ink text-title-page">{title}</h3>
        {sub ? <p className="m-0 text-body-md text-ink-secondary">{sub}</p> : null}
      </div>
      {aside}
    </div>
  );
}

/** Một dòng việc: chấm mức độ, câu, nút viền bên phải. Cả tờ dùng chung. */
export function TaskRow({
  tone,
  children,
  action,
}: {
  tone: "bad" | "warn";
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li className="flex min-h-16 items-center gap-4 border-line border-b py-3 last:border-b-0">
      <span
        aria-hidden
        className={cn(
          "size-2.5 shrink-0 rounded-full",
          tone === "bad" ? "bg-danger" : "bg-warning",
        )}
      />
      <p className="m-0 min-w-0 flex-1 text-body-lg text-ink">{children}</p>
      {action ? <span className="shrink-0">{action}</span> : null}
    </li>
  );
}

export function OutlineLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Button variant="ghost" size="md" asChild>
      <Link to={to}>{children}</Link>
    </Button>
  );
}

export function Sheet({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-2">
      <Card className="flex flex-col gap-14 px-12 py-11">{children}</Card>
    </div>
  );
}

export function Rule() {
  return <hr className="m-0 border-0 border-line border-t" />;
}

/** Nút chép một lệnh hay danh sách để dán vào nhóm chat của đội; chép hỏng thì hiện chữ để chép tay. */
export function CopyOrder({
  text,
  label,
  quiet = false,
}: {
  text: string;
  label: string;
  /** Dòng việc phụ: nút viền thay cho nút tô đầy. */
  quiet?: boolean;
}) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button
        size={quiet ? "md" : "lg"}
        variant={quiet ? "ghost" : undefined}
        onClick={() =>
          navigator.clipboard
            .writeText(text)
            .then(() => setState("done"))
            .catch(() => setState("failed"))
        }
      >
        {label}
      </Button>
      {state === "done" ? (
        <p role="status" className="m-0 text-body-md text-ink-secondary">
          {S.copied}
        </p>
      ) : state === "failed" ? (
        <p role="alert" className="m-0 text-body-md text-ink">
          {S.copyFailed}: <span className="select-all">{text}</span>
        </p>
      ) : null}
    </div>
  );
}
