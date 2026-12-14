// Thanh trên của trang mở đầu mới (story 14.16, khung chương 0 và 7 đã duyệt ở cổng b): tên dịch vụ trên viên thuốc
// trắng bên trái; khổ ngang có viên điều hướng (Cách thuê, Bản đồ xe, Bảng giá, Trợ giúp, Đăng ký) và nút đen
// "Đăng nhập" bên phải; khổ dọc chỉ còn biểu tượng và nút "Đăng nhập". Kiểu ở landing.css (`.bar`, `.brand`, `.pill`).
import { Link } from "react-router";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { BRAND, NAV_TEXT } from "@/copy/landing";

export type NavTarget = "howTo" | "map" | "prices" | "help";

export function ModauNav({
  portrait,
  active,
  onGo,
  hideSignIn = false,
}: {
  portrait: boolean;
  /** Mục đang xem (nền xám nhạt như khung đã duyệt). */
  active: NavTarget | null;
  onGo: (to: NavTarget) => void;
  /** Khổ dọc chương 0: nút đăng nhập đã nằm ở đáy khung, thanh trên không nhắc lại. */
  hideSignIn?: boolean;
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
    <div className="landing md-head">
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
        {hideSignIn ? null : (
          <Button asChild className="md:min-h-12 md:px-6">
            <Link to="/app/dang-nhap">{NAV_TEXT.signIn}</Link>
          </Button>
        )}
      </header>
    </div>
  );
}
