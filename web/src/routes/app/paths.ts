// Đường dẫn các màn của app người thuê ngoài menu (menu ở `menu.ts`): ví, nạp tiền, chuyến.
import { RENTER_PATHS } from "./menu";

export const APP_PATHS = {
  map: "/app",
  wallet: RENTER_PATHS.wallet,
  topup: "/app/vi/nap-tien",
  topupResult: "/app/vi/nap-tien/ket-qua",
  /** Chuyến đang chạy (một Người thuê có tối đa một Chuyến mở). */
  trip: "/app/chuyen",
  trips: RENTER_PATHS.trips,
  tripDetail: (id: string) => `${RENTER_PATHS.trips}/${encodeURIComponent(id)}`,
  support: RENTER_PATHS.support,
  notifications: RENTER_PATHS.notifications,
} as const;
