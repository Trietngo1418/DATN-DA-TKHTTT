// Đường dẫn các màn của app người thuê ngoài menu (menu ở `menu.ts`): ví, nạp tiền, chuyến.
import { RENTER_PATHS } from "./menu";

export const APP_PATHS = {
  map: "/app",
  wallet: RENTER_PATHS.wallet,
  topup: "/app/vi/nap-tien",
  topupResult: "/app/vi/nap-tien/ket-qua",
  /** Chuyến đang chạy (một Người thuê có tối đa một Chuyến mở). */
  trip: "/app/chuyen",
  /** Chụp Ảnh trả xe trước khi khóa (NT-13). */
  tripReturn: "/app/chuyen/tra-xe",
  /** Tự lái scooter giả lập của Chuyến trong cảnh 3D Cơ sở N (22/12). */
  tripDrive: "/app/chuyen/lai",
  trips: RENTER_PATHS.trips,
  tripDetail: (id: string) => `${RENTER_PATHS.trips}/${encodeURIComponent(id)}`,
  support: RENTER_PATHS.support,
  notifications: RENTER_PATHS.notifications,
  scan: "/app/quet",
} as const;

/** Màn Đang mở khóa của một lệnh (tải lại trang vẫn theo đúng lệnh); `?den=` giữ Bãi điểm đến để
 *  "Thử lại" gửi lệnh mới cùng điểm đến. */
export const unlockingPath = (commandId: string, destination?: string | null) =>
  `/app/mo-khoa/${encodeURIComponent(commandId)}${destination ? `?den=${encodeURIComponent(destination)}` : ""}`;
/** Màn Đang khóa xe của một lệnh khóa. */
export const lockingPath = (commandId: string) =>
  `/app/chuyen/khoa/${encodeURIComponent(commandId)}`;
/** Màn Kết thúc chuyến (cước chốt, đánh giá). */
export const tripDonePath = (tripId: string) => `/app/chuyen/xong/${encodeURIComponent(tripId)}`;
/** Màn chụp Ảnh đội mũ trước khi mở khóa xe đạp điện, xe đạp (NT-08); kèm Bãi điểm đến nếu đã chọn. */
export const helmetPath = (code: string, destination?: string | null) =>
  `/app/mu/${encodeURIComponent(code)}${destination ? `?den=${encodeURIComponent(destination)}` : ""}`;
/** Màn quét mang theo xe và Bãi điểm đến đã chọn ở Chọn điểm đến: quét xong mới mở khóa, kèm
 *  điểm đến; màn quét chỉ nhận đúng xe đó. `from: "map"` (xe đang giữ, mở từ bản đồ): đóng màn quét
 *  thì về bản đồ thay vì về bước chọn điểm đến. */
export const scanPath = (
  code: string,
  destination?: string | null,
  from: "destination" | "map" = "destination",
) =>
  `/app/quet?xe=${encodeURIComponent(code)}${destination ? `&den=${encodeURIComponent(destination)}` : ""}${from === "map" ? "&tu=ban-do" : ""}`;
/** Màn Chọn điểm đến trước khi mở khóa (NT-05, tùy chọn). */
export const destinationPath = (code: string) => `/app/diem-den/${encodeURIComponent(code)}`;
/** Gửi khiếu nại cước một Chuyến (NT-18). */
export const complaintPath = (tripId: string) =>
  `/app/lich-su/${encodeURIComponent(tripId)}/khieu-nai`;
/** Một khiếu nại hoặc Báo hỏng của tôi (NT-23); `slug` là "khieu-nai" hoặc "bao-hong". */
export const casePath = (slug: string, id: string) =>
  `/app/ho-tro/${slug}/${encodeURIComponent(id)}`;
/** Màn Báo hỏng xe (NT-22); `?chuyen=` gắn Chuyến vừa trả (Chuyến đang mở thì server tự gắn). */
export const damagePath = (code: string, tripId?: string | null) =>
  `/app/bao-hong/${encodeURIComponent(code)}${tripId ? `?chuyen=${encodeURIComponent(tripId)}` : ""}`;
