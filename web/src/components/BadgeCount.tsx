// Huy hiệu số trên chuông, mục menu: nền danger-strong (chữ trắng ngà đạt 6,4:1), tròn hẳn.
// Không phải vùng thông báo trực tiếp (live region): vùng xuất hiện cùng lúc với nội dung thì
// trình đọc màn hình thường bỏ qua. Màn có số đổi trực tiếp tự đặt một vùng aria-live luôn có mặt.
import { cn } from "@/lib/utils";

type BadgeCountProps = {
  count: number;
  /** Nhãn đọc cho trình đọc màn hình, nhận số đã chuẩn hóa. */
  label: (count: number) => string;
  className?: string;
};

export function BadgeCount({ count, label, className }: BadgeCountProps) {
  if (!Number.isFinite(count) || count < 1) return null;
  const n = Math.floor(count);
  return (
    <span
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger-strong px-1",
        "font-mono text-label-mono-sm leading-none text-card num",
        className,
      )}
    >
      <span aria-hidden="true">{n > 99 ? "99+" : n}</span>
      <span className="sr-only">{label(n)}</span>
    </span>
  );
}
