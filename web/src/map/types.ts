// Dữ liệu bộ bọc bản đồ nhận vào. Đợt C nối từ API công khai; trang dev dùng dữ liệu mẫu.
import type { VehicleStatus, VehicleType } from "@/lib/vehicleDot";
import type { LngLat } from "./campuses";

export type MapVehicle = {
  id: string;
  /** Mã xe in trên thân, ví dụ "N-05". */
  code: string;
  vehicleType: VehicleType;
  status: VehicleStatus;
  position: LngLat;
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
};

export type MapViewState = { center: LngLat; zoom: number };
