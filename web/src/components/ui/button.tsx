// Nút gốc theo khuôn shadcn/ui, phần màu và cỡ đè theo DESIGN.md.
// Linh kiện dự án dùng `Button` ở `@/components/Button`, không gọi thẳng tệp này.
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-medium",
    "cursor-pointer select-none transition-colors duration-150",
    "disabled:pointer-events-none",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        // Mỗi khung chỉ một nút tô đầy.
        primary:
          "rounded-sm bg-ink text-card hover:bg-ink/85 active:bg-ink-secondary disabled:bg-mist disabled:text-ink-tertiary",
        ghost:
          "rounded-xs border-[1.5px] border-ink-secondary bg-transparent text-ink-secondary hover:border-ink hover:text-ink active:bg-mist disabled:border-line disabled:text-ink-tertiary",
        // Luật link (chốt 21/12/2026, Text Link Button của style gốc): không gạch chân thường trực,
        // chữ đậm màu mực, gạch chân chỉ khi rê chuột hoặc khi tập trung bằng bàn phím.
        text: "rounded-xs bg-transparent px-1 font-semibold text-ink decoration-1 underline-offset-4 hover:underline focus-visible:underline",
        // Chỉ dùng trong bước hỏi lại.
        danger:
          "rounded-xs bg-danger-strong text-card hover:brightness-90 active:brightness-75 disabled:bg-mist disabled:text-ink-tertiary",
      },
      size: {
        lg: "min-h-touch px-6 text-button-lg",
        // md dùng cho cặp nút trong bước hỏi lại ("Khóa N-08" + "Hủy"): cả hai cùng size="md".
        md: "min-h-touch px-4 text-button-md md:min-h-10",
      },
    },
    compoundVariants: [{ variant: "text", className: "min-h-touch px-1" }],
    defaultVariants: { variant: "primary", size: "lg" },
  },
);

export type ButtonBaseProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function ButtonBase({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonBaseProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
