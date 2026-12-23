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
  account: "/app/tai-khoan",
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
/** Màn quét mang theo xe và nơi đến đã chọn. Quét xe khác cùng loại vẫn mở được (đứng cạnh chiếc nào
 *  thì lấy chiếc đó); `held` là đang giữ xe nên chỉ nhận đúng xe đó. */
export const scanPath = (
  code: string,
  destination: string,
  { from, held = false }: { from?: string | null; held?: boolean } = {},
) =>
  `/app/quet?xe=${encodeURIComponent(code)}&den=${encodeURIComponent(destination)}${from ? `&tu=${encodeURIComponent(from)}` : ""}${held ? "&giu=1" : ""}`;
/** `pick` là xe bấm chọn trong danh sách: chưa đứng cạnh xe nên vẫn phải quét mới mở khóa. */
const query = ({
  from,
  xe,
  pick,
}: {
  from?: string | null;
  xe?: string | null;
  pick?: string | null;
}) =>
  new URLSearchParams({
    ...(from ? { tu: from } : {}),
    ...(xe ? { xe } : {}),
    ...(pick ? { chon: pick } : {}),
  }).toString();
/** Bước 1, "Bạn muốn đi đâu?": `xe` là xe đã quét trước, `from` là bãi lấy xe đã chọn. */
export const homePath = (
  by: { from?: string | null; xe?: string | null; pick?: string | null } = {},
) => {
  const q = query(by);
  return q ? `/app?${q}` : "/app";
};
/** Bước 2, chọn xe cho một nơi đến. */
export const pickPath = (
  destination: string,
  by: { from?: string | null; xe?: string | null; pick?: string | null } = {},
) => {
  const q = query(by);
  return `/app/di/${encodeURIComponent(destination)}${q ? `?${q}` : ""}`;
};
/** Gửi khiếu nại cước một Chuyến (NT-18). */
export const complaintPath = (tripId: string) =>
  `/app/lich-su/${encodeURIComponent(tripId)}/khieu-nai`;
/** Một khiếu nại hoặc Báo hỏng của tôi (NT-23); `slug` là "khieu-nai" hoặc "bao-hong". */
export const casePath = (slug: string, id: string) =>
  `/app/ho-tro/${slug}/${encodeURIComponent(id)}`;
/** Màn Báo hỏng xe (NT-22); `?chuyen=` gắn Chuyến vừa trả (Chuyến đang mở thì server tự gắn). */
export const damagePath = (code: string, tripId?: string | null) =>
  `/app/bao-hong/${encodeURIComponent(code)}${tripId ? `?chuyen=${encodeURIComponent(tripId)}` : ""}`;
