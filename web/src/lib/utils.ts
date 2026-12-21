import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge phải biết thang cỡ chữ và màu riêng của DESIGN.md. Không biết thì nó coi
// `text-button-lg` là màu chữ và xóa mất `text-card` (chữ trên nút chính biến mất).
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        "display-xl",
        "display-lg",
        "display-md",
        "display-sm",
        "display-xs",
        "display-2xs",
        "title-page",
        "title-dialog",
        "body-lg",
        "body-md",
        "body-sm",
        "help",
        "button-lg",
        "button-md",
        "label-mono",
        "label-mono-sm",
      ],
      radius: ["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "pill", "nav", "tag", "toast", "dialog"],
      spacing: ["gutter-mobile", "gutter-desktop", "panel", "card", "section", "touch"],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
