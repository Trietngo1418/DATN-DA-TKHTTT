// Chữ của bản đồ dùng chung (bản đồ người thuê, bản đồ đội xe).
export const MAP_TEXT = {
  stationRenter: (name: string, available: number) => `${name}, ${available} xe sẵn sàng`,
  stationAdmin: (name: string, parked: number, capacity: number) =>
    `${name}, ${parked} trên ${capacity} chỗ đang có xe`,
} as const;
