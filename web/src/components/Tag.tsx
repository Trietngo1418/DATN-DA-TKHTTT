// Nhãn bạc hà: chữ mono 12px in hoa trên nền mint, bo 64, có thể có chấm mực phía trước
// (mockups/landing-desktop.html .tag). Dùng cho nhãn nổi bật nhỏ ("Còn 26 xe ở Cơ sở N").
import type * as React from "react";
import { cn } from "@/lib/utils";

type TagProps = React.ComponentProps<"span"> & { dot?: boolean };

export function Tag({ className, dot = false, children, ...props }: TagProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-tag bg-mint px-3 py-1.5 font-mono text-label-mono uppercase text-ink",
        className,
      )}
      {...props}
    >
      {dot ? <span aria-hidden className="size-2 shrink-0 rounded-full bg-ink" /> : null}
      {children}
    </span>
  );
}
