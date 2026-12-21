// Trạng thái tải và lỗi dùng chung (audit 21/12, luật "Lỗi, tải, rỗng"): đang tải là khung xương đúng
// hình danh sách để bố cục không nhảy; lỗi là một câu kèm nút Thử lại. Chữ lấy từ copy của từng màn.
import { Button } from "@/components/Button";
import { COMMON_TEXT } from "@/copy/errors";
import { cn } from "@/lib/utils";

/** Một vạch xám nhạt thay cho chữ đang tải. */
export function SkeletonBar({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("block h-3.5 rounded-xs bg-mist motion-safe:animate-pulse", className)}
    />
  );
}

/** Khung xương của danh sách hàng hai tầng (ví, lịch sử, hỗ trợ, hàng việc). */
export function ListSkeleton({
  label,
  rows = 4,
  className,
}: {
  /** Câu đang tải của màn, chỉ cho trình đọc màn hình. */
  label: string;
  rows?: number;
  className?: string;
}) {
  return (
    <div role="status" className={cn("flex flex-col", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: hàng giả không có định danh
          key={i}
          className="flex items-start justify-between gap-4 border-line border-t py-3.5 first:border-t-0"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <SkeletonBar className="h-4 w-2/5" />
            <SkeletonBar className="w-3/5" />
          </span>
          <SkeletonBar className="h-4 w-16 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Lỗi tải: một câu ("Chưa tải được <tên>.", xem `loadErrorText`) và nút viền Thử lại. */
export function LoadError({
  text,
  retry = COMMON_TEXT.retry,
  onRetry,
  compact = false,
  className,
}: {
  text: string;
  /** Mặc định "Thử lại" theo bảng từ chuẩn. */
  retry?: string;
  onRetry: () => void;
  /** Quản trị: chữ 14px. */
  compact?: boolean;
  className?: string;
}) {
  return (
    <div role="alert" className={cn("flex flex-col items-start gap-3", className)}>
      <p className={cn("m-0 text-pretty text-ink", compact ? "text-body-md" : "text-body-lg")}>
        {text}
      </p>
      <Button variant="ghost" size="md" onClick={onRetry}>
        {retry}
      </Button>
    </div>
  );
}
