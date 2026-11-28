// Tên Loại xe và Trạng thái xe trên giao diện (từ điển thuật ngữ của PRD).
import type { VehicleStatus, VehicleType } from "@/components/VehicleDot";

export const VEHICLE_TYPE_TEXT: Record<VehicleType, string> = {
  e_scooter: "Scooter điện",
  e_bike: "Xe đạp điện",
  bike: "Xe đạp",
};

export const VEHICLE_STATUS_TEXT: Record<VehicleStatus, string> = {
  available: "Sẵn sàng",
  reserved: "Đã đặt giữ",
  in_trip: "Đang chạy",
  low_battery: "Pin yếu",
  maintenance: "Bảo trì",
  offline: "Mất kết nối",
};
