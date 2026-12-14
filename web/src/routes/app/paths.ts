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
  trips: RENTER_PATHS.trips,
  tripDetail: (id: string) => `${RENTER_PATHS.trips}/${encodeURIComponent(id)}`,
  support: RENTER_PATHS.support,
  notifications: RENTER_PATHS.notifications,
  scan: "/app/quet",
} as const;

/** Màn Đang mở khóa của một lệnh (tải lại trang vẫn theo đúng lệnh). */
export const unlockingPath = (commandId: string) => `/app/mo-khoa/${encodeURIComponent(commandId)}`;
/** Màn Đang khóa xe của một lệnh khóa. */
export const lockingPath = (commandId: string) =>
  `/app/chuyen/khoa/${encodeURIComponent(commandId)}`;
/** Màn Kết thúc chuyến (cước chốt, đánh giá). */
export const tripDonePath = (tripId: string) => `/app/chuyen/xong/${encodeURIComponent(tripId)}`;
/** Màn chụp Ảnh đội mũ trước khi mở khóa xe đạp điện, xe đạp (NT-08). */
export const helmetPath = (code: string) => `/app/mu/${encodeURIComponent(code)}`;
