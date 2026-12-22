// Nhà của UEH ở Cơ sở A, B có chiều cao ước theo số tầng đếm trên ảnh vệ tinh nghiêng (OSM không ghi).
// Tìm theo khoảng cách tới tâm nhà.
const KNOWN: readonly { lon: number; lat: number; radiusM: number; height: number }[] = [
  // Cơ sở B: tháp mặt tiền Nguyễn Tri Phương (13 hàng cửa sổ), dãy nhà chữ U mái xanh (4 tầng).
  { lon: 106.66813, lat: 10.76097, radiusM: 16, height: 50 },
  { lon: 106.66768, lat: 10.76095, radiusM: 20, height: 16 },
  // Cơ sở A: dãy nhà quanh sân trong, 5 tầng.
  { lon: 106.69494, lat: 10.78304, radiusM: 20, height: 19 },
];

export function knownHeight([lon, lat]: readonly [number, number]): number | undefined {
  for (const k of KNOWN) {
    const dx = (lon - k.lon) * 109_300;
    const dy = (lat - k.lat) * 110_600;
    if (Math.hypot(dx, dy) < k.radiusM) return k.height;
  }
  return undefined;
}
