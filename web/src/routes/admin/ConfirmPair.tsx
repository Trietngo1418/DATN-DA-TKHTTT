// Bước hỏi lại tại chỗ cho lệnh khó hoàn tác (vào bảo trì): bấm nút lần đầu chưa chạy, nút đó
// nhường chỗ cho cặp nút đỏ "Vào bảo trì" và "Hủy" ở đúng nơi vừa bấm (audit 21/12, sự cố N-12).
// Trang Nguy cơ hỏng và dải "vẫn đang cho thuê" của Phiếu hỏng dùng chung để hai nơi giống nhau.
import { Button } from "@/components/Button";
import { OVERLAY_TEXT } from "@/copy/overlay";
import { cn } from "@/lib/utils";

export function ConfirmPair({
  confirm,
  onConfirm,
  onCancel,
  pending = false,
  onDark = false,
  className,
}: {
  /** Chữ của nút đỏ: đúng tên lệnh vừa bấm. */
  confirm: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
  /** Nằm trên khối đen: nút Hủy dùng viền và chữ sáng. */
  onDark?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      <Button
        variant="danger"
        size="md"
        disabled={pending}
        onClick={(e) => {
          e.stopPropagation();
          onConfirm();
        }}
      >
        {confirm}
      </Button>
      <Button
        variant="ghost"
        size="md"
        className={onDark ? "border-card/40 text-card hover:bg-card/10" : undefined}
        onClick={(e) => {
          e.stopPropagation();
          onCancel();
        }}
      >
        {OVERLAY_TEXT.cancel}
      </Button>
    </span>
  );
}
