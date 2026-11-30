// Biểu tượng dịch vụ (ô mực bo 12, scooter nét trắng và bạc hà): dùng chung cho thanh trên trang mở đầu và bản đồ xe.
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn("grid size-10 shrink-0 place-items-center rounded-md bg-ink", className)}
      aria-hidden
    >
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
        <circle cx="6" cy="17" r="4" fill="none" stroke="var(--color-card)" strokeWidth="2.2" />
        <circle cx="18" cy="17" r="4" fill="none" stroke="var(--color-card)" strokeWidth="2.2" />
        <path
          d="M6 17h8l3-11h-3"
          stroke="var(--color-mint)"
          strokeWidth="2.2"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
