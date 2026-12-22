// Nhãn tình trạng xe có màu (22/12): `sm` trong ô xe, `lg` trong câu đọc. Màu lấy từ `lib/stateTag`.
import { TAG_CLASS, type TagTone } from "@/lib/stateTag";
import { cn } from "@/lib/utils";

export function StateTag({
  tone,
  size = "sm",
  children,
}: {
  tone: TagTone;
  size?: "sm" | "lg";
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-block whitespace-nowrap font-semibold num",
        size === "sm"
          ? "rounded-[5px] px-1.5 text-[12px] leading-5"
          : "rounded-[7px] px-2.5 text-body-lg leading-7",
        TAG_CLASS[tone],
      )}
    >
      {children}
    </span>
  );
}
