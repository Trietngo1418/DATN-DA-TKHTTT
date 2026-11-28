// Bốn loại nút của DESIGN.md: primary (nền mực, mỗi khung một nút tô đầy), ghost (viền 1,5px),
// text (gạch chân), danger (chỉ trong bước hỏi lại). Cao tối thiểu 44px trên điện thoại.
// Chữ trên nút có động từ và vật: "Mở khóa N-05", không "OK".
import { ButtonBase, type ButtonBaseProps } from "@/components/ui/button";

export type ButtonProps = ButtonBaseProps & {
  variant?: "primary" | "ghost" | "text" | "danger";
};

export function Button({ variant = "primary", size, type, asChild, ...props }: ButtonProps) {
  return (
    <ButtonBase
      variant={variant}
      size={size ?? (variant === "danger" ? "md" : "lg")}
      asChild={asChild}
      // `type` chỉ dành cho thẻ <button>; với asChild (thường là <a>) thì không gắn.
      type={asChild ? undefined : (type ?? "button")}
      {...props}
    />
  );
}
