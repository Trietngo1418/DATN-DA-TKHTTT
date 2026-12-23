// Dữ liệu bộ bọc bản đồ nhận vào. Đợt C nối từ API công khai; trang dev dùng dữ liệu mẫu.
import type { TagTone } from "@/lib/stateTag";
import type { VehicleStatus, VehicleType } from "@/lib/vehicleDot";
import type { LngLat } from "./campuses";

export type MapVehicle = {
  id: string;
  /** Mã xe in trên thân, ví dụ "N-05". */
  code: string;
  vehicleType: VehicleType;
  status: VehicleStatus;
  position: LngLat;
  /** Không đỗ ở bãi (đang chạy, ngoài bãi): luôn vẽ chấm dù bản đồ nhìn xa (`dotsFromZoom`). */
  loose?: boolean;
};

/** Thẻ mã xe treo dưới ghim bãi: bấm mở xe. */
export type StationTag = { vehicleId: string; text: string; tone: TagTone };

/** Ghim bãi của bản đồ đội xe: số to là số xe dùng được (hay số xe đúng bộ lọc). */
export type StationBoard = {
  name: string;
  count: number;
  /** "15h cần 9". */
  line: string | null;
  short: boolean;
  /** Bãi thiếu nhiều nhất: viền đỏ. */
  worst: boolean;
  tags: readonly StationTag[];
};

export type MapStation = {
  id: string;
  name: string;
  position: LngLat;
  /** Số xe sẵn sàng (ghim người thuê). */
  available: number;
  /** Số xe đang đỗ và sức chứa (ghim quản trị). */
  parked: number;
  capacity: number;
  /** Bán kính bãi (m): ghim nhấc lên trên vòng xe của bãi. */
  radiusM?: number;
  /** Bãi đang thiếu xe theo ngưỡng của vận hành; không truyền thì coi là thiếu khi không còn xe. */
  short?: boolean;
  /** Có thì ghim quản trị vẽ bảng số của bản đồ đội xe thay cho số đỗ trên sức chứa. */
  board?: StationBoard;
  /** Có thì ghim là chấm mực kèm tên bãi bên cạnh (app người thuê): `me` chỗ lấy xe, `to` nơi đến. */
  label?: { text: string; tone: "me" | "to" | "plain" };
};

export type MapViewState = { center: LngLat; zoom: number };
