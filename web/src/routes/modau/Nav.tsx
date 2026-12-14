// Thanh trên của trang mở đầu mới (story 14.16, khung chương 0 và 7 đã duyệt ở cổng b): tên dịch vụ trên viên thuốc
// trắng bên trái; khổ ngang có viên điều hướng (Cách thuê, Bản đồ xe, Bảng giá, Trợ giúp, Đăng ký) và nút đen
// "Đăng nhập" bên phải; khổ dọc chỉ còn biểu tượng và một nút theo chương ("Xem bản đồ xe" chương 1–6, "Đăng nhập"
// chương 7). Kiểu ở landing.css (`.bar`, `.brand`, `.pill`). Đặt đầu DOM để Tab đi đúng thứ tự đọc.
import { Link } from "react-router";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { BRAND, NAV_TEXT } from "@/copy/landing";

export type NavTarget = "howTo" | "map" | "prices" | "help";
/** Nút bên phải thanh: đăng nhập, bay tới bản đồ, hay không có. */
export type NavCta = "signIn" | "map" | null;

export function ModauNav({
  portrait,
  active,
  onGo,
  cta = "signIn",
  solid = false,
}: {
  portrait: boolean;
  /** Mục đang xem (nền xám nhạt như khung đã duyệt). */
  active: NavTarget | null;
  onGo: (to: NavTarget) => void;
  cta?: NavCta;
  /** Thanh nằm trên trang thường (phần cuộn thường, bản tĩnh): có nền để chữ cuộn không chui dưới nút. */
  solid?: boolean;
}) {
  const item = (to: NavTarget, label: string) => (
    <button
      type="button"
      className={active === to ? "on" : undefined}
      aria-current={active === to ? "true" : undefined}
      onClick={() => onGo(to)}
    >
      {label}
    </button>
  );
  return (
    <div className="landing md-head" data-solid={solid ? "1" : undefined}>
      <header data-bar="pill" className="bar">
        <Link to="/" className="brand" aria-label={BRAND}>
          <BrandMark />
          <span className="label">{BRAND}</span>
        </Link>
        {portrait ? null : (
          <nav className="pill" aria-label={NAV_TEXT.navLabel}>
            {item("howTo", NAV_TEXT.howTo)}
            {item("map", NAV_TEXT.map)}
            {item("prices", NAV_TEXT.prices)}
            {item("help", NAV_TEXT.help)}
            <Link to="/app/dang-ky">{NAV_TEXT.signUp}</Link>
          </nav>
        )}
        {cta === "signIn" ? (
          <Button asChild className="md:min-h-12 md:px-6">
            <Link to="/app/dang-nhap">{NAV_TEXT.signIn}</Link>
          </Button>
        ) : cta === "map" ? (
          <Button onClick={() => onGo("map")}>{NAV_TEXT.viewMap}</Button>
        ) : null}
      </header>
    </div>
  );
}
