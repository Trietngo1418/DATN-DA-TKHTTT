// Chữ lớp display: Barlow Condensed 700. Khi in hoa, ký hiệu tiền "đ" sau chữ số vẫn giữ chữ thường
// ("500đ", không "500Đ"); chữ "đ" trong từ ("Đội xe") vẫn in hoa như thường.
import type * as React from "react";
import { cn } from "@/lib/utils";

const CURRENCY = /(?<=\d)đ/g;

export function splitCurrency(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(CURRENCY)) {
    const pos = m.index ?? 0;
    out.push(text.slice(at, pos));
    out.push(
      <span key={`d-${pos}`} className="normal-case">
        đ
      </span>,
    );
    at = pos + 1;
  }
  out.push(text.slice(at));
  return out;
}

type DisplayTextProps = {
  as?: "h1" | "h2" | "h3" | "p" | "span";
  text: string;
  size?: "xl" | "lg" | "md" | "sm" | "xs";
  uppercase?: boolean;
  className?: string;
};

const SIZE = {
  xl: "text-display-xl",
  lg: "text-display-lg",
  md: "text-display-md",
  sm: "text-display-sm",
  xs: "text-display-xs",
} as const;

export function DisplayText({
  as: Tag = "h2",
  text,
  size = "md",
  uppercase = true,
  className,
}: DisplayTextProps) {
  // Mặc định in hoa (DESIGN.md: chữ display nén in hoa); ngắt dòng cân giữa hai cụm từ.
  return (
    <Tag
      className={cn(
        "m-0 text-balance font-display-type text-ink",
        SIZE[size],
        uppercase && "uppercase",
        className,
      )}
    >
      {splitCurrency(text)}
    </Tag>
  );
}
