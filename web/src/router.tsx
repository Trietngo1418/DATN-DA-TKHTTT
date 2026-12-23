// Ba cây route tải lười (AD-25): mỗi khu là một gói riêng. `/dev/*` chỉ có ở bản dev,
// Vite bỏ hẳn khỏi bản build vì nhánh `import.meta.env.DEV` là hằng false.
import { createBrowserRouter, type RouteObject } from "react-router";
import {
  requireRole,
  requireSection,
  requireSignedIn,
  requireStaff,
  skipIfSignedIn,
} from "./routes/guards";
import { RouteError } from "./routes/RouteError";

// Trang mở đầu điện ảnh (Epic 14 lần năm, thay trang cũ ở story 14.16). Trang cũ (`routes/landing`) chỉ còn ở
// route dev để đối chiếu; trang mới vẫn dùng CSS, chữ và bản đồ điện thoại của nó.
const landing = () => import("./routes/modau").then((m) => ({ Component: m.default }));
const app = () => import("./routes/app").then((m) => ({ Component: m.default }));
const admin = () => import("./routes/admin").then((m) => ({ Component: m.default }));

export const routes: RouteObject[] = [
  { path: "/", lazy: landing },
  // Đường dẫn cũ khi dựng song song (đã gửi đi trong lúc soát, script đo hiệu năng còn dùng).
  { path: "/mo-dau", lazy: landing },
  {
    path: "/app/dang-nhap",
    loader: skipIfSignedIn,
    lazy: () => import("./routes/account/Login").then((m) => ({ Component: m.default })),
  },
  // Màn tài khoản (Epic 2), mỗi màn một gói nhỏ.
  {
    path: "/app/dang-ky",
    lazy: () => import("./routes/account/Register").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/kich-hoat",
    lazy: () => import("./routes/account/Activate").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/dieu-khoan",
    lazy: () => import("./routes/account/Terms").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/quen-mat-khau",
    lazy: () => import("./routes/account/Forgot").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/dat-mat-khau",
    lazy: () => import("./routes/account/Reset").then((m) => ({ Component: m.default })),
  },
  // Vỏ app người thuê (story 2.6): hồ sơ, đổi mật khẩu (mọi vai trò), mục menu chưa có màn.
  {
    path: "/app/ho-so",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Profile").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/doi-mat-khau",
    loader: requireSignedIn,
    lazy: () => import("./routes/app/ChangePassword").then((m) => ({ Component: m.default })),
  },
  // Bảng giá (story 4.5): Khách cũng xem được, không chặn đăng nhập.
  {
    path: "/app/bang-gia",
    lazy: () => import("./routes/app/Tariffs").then((m) => ({ Component: m.default })),
  },
  // Ví: số dư, Nợ cước, lịch sử giao dịch (story 4.16).
  {
    path: "/app/vi",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Wallet").then((m) => ({ Component: m.default })),
  },
  // Nạp tiền VNPay và màn kết quả VNPay trả về (story 8.2).
  {
    path: "/app/vi/nap-tien",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Topup").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/vi/nap-tien/ket-qua",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/TopupResult").then((m) => ({ Component: m.default })),
  },
  // Quét QR hoặc nhập mã xe, Đang mở khóa (story 4.8).
  {
    path: "/app/quet",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Scan").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/mo-khoa/:commandId",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Unlocking").then((m) => ({ Component: m.default })),
  },
  // Chọn xe cho nơi đến (NT-05, 23/12): bước 2 của luồng thuê xe; Khách cũng xem được giá.
  {
    path: "/app/di/:stationId",
    lazy: () => import("./routes/app/Pick").then((m) => ({ Component: m.default })),
  },
  // Link cũ của màn Chọn điểm đến: về bước 1 với xe đó.
  {
    path: "/app/diem-den/:code",
    lazy: () => import("./routes/app/Destination").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/tai-khoan",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Account").then((m) => ({ Component: m.default })),
  },
  // Chụp Ảnh đội mũ trước khi mở khóa xe đạp điện, xe đạp (story 9.4).
  {
    path: "/app/mu/:code",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Helmet").then((m) => ({ Component: m.default })),
  },
  // Chuyến đang chạy (story 4.10).
  {
    path: "/app/chuyen",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Trip").then((m) => ({ Component: m.default })),
  },
  // Lái xe trong cảnh 3D (22/12).
  {
    path: "/app/chuyen/lai",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/drive/Ride").then((m) => ({ Component: m.default })),
  },
  // Chụp Ảnh trả xe (story 9.5).
  {
    path: "/app/chuyen/tra-xe",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/ReturnPhoto").then((m) => ({ Component: m.default })),
  },
  // Đang khóa xe (story 4.12), Kết thúc chuyến và đánh giá (story 4.14).
  {
    path: "/app/chuyen/khoa/:commandId",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Locking").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/chuyen/xong/:tripId",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/TripDone").then((m) => ({ Component: m.default })),
  },
  // Lịch sử chuyến và Chi tiết chuyến có lộ trình (story 4.16 phần 4.17).
  {
    path: "/app/lich-su",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Trips").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/lich-su/:tripId",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/TripDetail").then((m) => ({ Component: m.default })),
  },
  // Gửi khiếu nại cước (story 8.4), Khiếu nại và báo hỏng của tôi (story 8.6).
  {
    path: "/app/lich-su/:tripId/khieu-nai",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Complaint").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/ho-tro",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Cases").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/ho-tro/:kind/:id",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/CaseDetail").then((m) => ({ Component: m.default })),
  },
  // Báo hỏng xe (story 7.1): mở từ thẻ xe, Chuyến đang chạy, Chuyến vừa trả.
  {
    path: "/app/bao-hong/:code",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/DamageReport").then((m) => ({ Component: m.default })),
  },
  // Thông báo trong app (story 4.10).
  {
    path: "/app/thong-bao",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Notifications").then((m) => ({ Component: m.default })),
  },
  // Trợ giúp (NT-24): trợ lý của story 9.8 và số gọi đội vận hành.
  {
    path: "/app/tro-giup",
    loader: requireRole("renter"),
    lazy: () => import("./routes/app/Help").then((m) => ({ Component: m.default })),
  },
  {
    path: "/app/:section",
    loader: requireSection,
    lazy: () => import("./routes/app/Section").then((m) => ({ Component: m.default })),
  },
  { path: "/app/*", lazy: app },
  { path: "/admin/*", lazy: admin },
];

if (import.meta.env.DEV) {
  routes.push(
    {
      path: "/dev/chu",
      lazy: () => import("./routes/dev/Typography").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/linh-kien",
      lazy: () => import("./routes/dev/Components").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/ban-do",
      lazy: () => import("./routes/dev/MapDemo").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/va-cham",
      lazy: () => import("./routes/dev/VaCham").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/nhan-vat",
      lazy: () => import("./routes/dev/NhanVat").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/mo-hinh",
      lazy: () => import("./routes/dev/ModelDemo").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/co-so-n",
      lazy: () => import("./routes/dev/CampusDemo").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/dien-thoai",
      lazy: () => import("./routes/dev/PhoneDemo").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/thu-ktx",
      lazy: () => import("./routes/dev/ThuKtx").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/thu-chuong",
      lazy: () => import("./routes/dev/thu/ThuChuong").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/thu-ban-do",
      lazy: () => import("./routes/dev/thu/ThuBanDo").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/trang-cu",
      lazy: () => import("./routes/landing").then((m) => ({ Component: m.default })),
    },
    {
      path: "/dev/ban-do-man-dien-thoai",
      lazy: () => import("./routes/dev/PhoneMapSnap").then((m) => ({ Component: m.default })),
    },
  );
}

// Đường dẫn lạ (kể cả "/apple") về trang mở đầu.
routes.push({ path: "*", lazy: landing });

// Mọi route dùng chung màn lỗi tiếng Việt (gắn tĩnh, nên vẫn có khi gói tải lười hỏng).
for (const r of routes) r.ErrorBoundary = RouteError;

// Mọi route khu quản trị cần Nhân viên vận hành hoặc Quản trị viên (kể cả route nhóm khác thêm sau).
for (const r of routes) if (r.path?.startsWith("/admin")) r.loader ??= requireStaff;

export function createRouter() {
  return createBrowserRouter(routes);
}
