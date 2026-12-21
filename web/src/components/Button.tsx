// Bốn loại nút của DESIGN.md: primary (nền mực, mỗi khung một nút tô đầy), ghost (viền 1,5px),
// text (chữ đậm, gạch chân chỉ khi rê chuột hoặc tập trung), danger (chỉ trong bước hỏi lại).
// Cao tối thiểu 44px trên điện thoại. Chữ trên nút có động từ và vật: "Mở khóa N-05", không "OK".
import { ButtonBase, type ButtonBaseProps } from "@/components/ui/button";

export type ButtonProps = ButtonBaseProps & {
  variant?: "primary" | "ghost" | "text" | "danger";
};

/** Lớp cho link viết tay (thẻ <a> hay <Link> không bọc trong Button): cùng luật với nút chữ,
 *  không gạch chân thường trực, chỉ gạch khi rê chuột hoặc tập trung bằng bàn phím. */
export const LINK_CLASS =
  "cursor-pointer font-semibold text-ink decoration-1 underline-offset-4 hover:underline focus-visible:underline";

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
