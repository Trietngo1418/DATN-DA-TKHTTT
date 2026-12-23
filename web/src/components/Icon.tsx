// Biểu tượng nét mảnh kiểu Lucide, vẽ inline (DESIGN.md). Chép nguyên nét từ mockups/app-flow.html.
// Biểu tượng chỉ để trang trí thì để aria-hidden; có nghĩa riêng thì truyền `label`.
import type { ReactNode, SVGProps } from "react";

const PATHS = {
  // chuông
  bell: (
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </>
  ),
  // đèn pin
  flash: (
    <>
      <path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z" />
      <path d="M6 6h12" />
      <path d="M12 12v.01" />
    </>
  ),
  // đóng
  x: (
    <>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </>
  ),
  // quay lại
  back: (
    <>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </>
  ),
  // mũi tên phải
  chev: (
    <>
      <path d="m9 18 6-6-6-6" />
    </>
  ),
  // mũi tên xuống
  down: (
    <>
      <path d="m6 9 6 6 6-6" />
    </>
  ),
  // sao
  star: (
    <>
      <path d="M12 2.8l2.85 5.8 6.4.93-4.63 4.5 1.09 6.37L12 17.4l-5.71 3l1.09-6.37-4.63-4.5 6.4-.93z" />
    </>
  ),
  // dấu kiểm
  check: (
    <>
      <path d="M20 6 9 17l-5-5" />
    </>
  ),
  // định vị
  locate: (
    <>
      <path d="M2 12h3M19 12h3M12 2v3M12 19v3" />
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.2" />
    </>
  ),
  // cộng
  plus: (
    <>
      <path d="M5 12h14M12 5v14" />
    </>
  ),
  // trừ
  minus: (
    <>
      <path d="M5 12h14" />
    </>
  ),
  // xoay
  rotate: (
    <>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </>
  ),
  // cảnh báo
  alert: (
    <>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </>
  ),
  // khóa
  lock: (
    <>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  // tìm
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  // chỗ trên bản đồ
  pin: (
    <>
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  // giờ
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  // ví
  wallet: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h13v4M3 7v10a2 2 0 0 0 2 2h16V9H5a2 2 0 0 1-2-2Z" />
      <path d="M17 14h.01" />
    </>
  ),
  // người
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  // quét mã
  scan: (
    <>
      <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
      <path d="M7 12h10" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  name: IconName;
  size?: number;
  /** Có nhãn thì đọc được bằng trình đọc màn hình; không có thì ẩn. */
  label?: string;
};

export function Icon({ name, size = 20, label, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
