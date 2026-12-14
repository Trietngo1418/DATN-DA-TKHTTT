// Đường dây đội vận hành trên màn Trợ giúp. Số thật đặt bằng biến build `VITE_HELP_HOTLINE` (chỉ cần
// chữ số); bỏ trống thì dùng số mẫu của bản demo. Số hỏng (ít hơn 8 chữ số) cũng về số mẫu.
export const HOTLINE_DEMO = "02800000000";

export type Hotline = { tel: string; label: string };

/** Số gọi được (`tel:`) và cách đọc nhóm số kiểu Việt Nam: "028 0000 0000", "0912 345 678",
 *  "1900 1234". */
export function hotlineOf(raw: string | undefined | null): Hotline {
  const digits = (raw ?? "").replace(/\D/g, "");
  const n = digits.length >= 8 ? digits : HOTLINE_DEMO;
  let label: string;
  if (/^(1800|1900)\d{4,6}$/.test(n)) label = `${n.slice(0, 4)} ${n.slice(4)}`;
  else if (n.length === 11 && n.startsWith("02"))
    label = `${n.slice(0, 3)} ${n.slice(3, 7)} ${n.slice(7)}`;
  else if (n.length === 10) label = `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
  else label = n;
  return { tel: n, label };
}

export const HELP_HOTLINE = hotlineOf(import.meta.env.VITE_HELP_HOTLINE as string | undefined);
