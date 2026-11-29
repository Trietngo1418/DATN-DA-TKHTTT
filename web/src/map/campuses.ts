// Ranh giới ba Cơ sở UEH, sinh từ OpenStreetMap ngày 17/11/2026 (© OpenStreetMap contributors, ODbL).
// Way 263170654 (A), 418922109 (B), 1098298110 (N). Tâm là tâm diện tích của ranh giới OSM gốc, giữ
// cố định: ranh giới N đã bổ sung khu tòa N1 và quảng trường nhưng tâm (gốc của cảnh 3D) không đổi.
export type LngLat = [number, number];

export type CampusKey = "A" | "B" | "N";

export const CAMPUS_POLYGONS: Record<CampusKey, LngLat[]> = {
  A: [
    [106.694433, 10.782916],
    [106.694746, 10.78263],
    [106.695108, 10.782977],
    [106.695171, 10.782919],
    [106.695297, 10.783051],
    [106.695311, 10.783072],
    [106.694902, 10.783422],
    [106.694433, 10.782916],
  ],
  B: [
    [106.66843, 10.761261],
    [106.668526, 10.760837],
    [106.667454, 10.760592],
    [106.667435, 10.760691],
    [106.667514, 10.760709],
    [106.66743, 10.761062],
    [106.66778, 10.761142],
    [106.66843, 10.761261],
  ],
  N: [
    [106.639519, 10.706126],
    [106.639496, 10.706156],
    [106.638995, 10.705771],
    [106.639227, 10.705479],
    // Bổ sung khu tòa N1, quảng trường (OSM chưa vẽ; đo trên ảnh flycam, khớp backend osm_data.py).
    [106.640052, 10.704439],
    [106.640543, 10.704826],
    [106.641016, 10.70539],
    [106.641012, 10.705813],
    [106.641092, 10.705819],
    [106.641096, 10.705901],
    [106.64115, 10.705907],
    [106.641555, 10.705799],
    [106.642083, 10.705807],
    [106.64208, 10.706281],
    [106.642009, 10.706281],
    [106.641911, 10.706356],
    [106.641819, 10.706388],
    [106.641729, 10.706373],
    [106.641587, 10.706314],
    [106.641412, 10.706271],
    [106.640754, 10.70714],
    [106.640126, 10.70665],
    [106.640231, 10.706603],
    [106.640298, 10.706333],
    [106.63988, 10.706233],
    [106.639839, 10.706372],
    [106.639519, 10.706126],
  ],
};

export const CAMPUS_CENTERS: Record<CampusKey, LngLat> = {
  A: [106.694891, 10.783028],
  B: [106.667963, 10.760939],
  N: [106.640577, 10.706015],
};

/** Điểm có nằm trong ranh giới Cơ sở không (thuật toán tia, đủ chính xác ở phạm vi vài trăm mét). */
export function insideCampus(key: CampusKey, [lng, lat]: LngLat): boolean {
  const poly = CAMPUS_POLYGONS[key];
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Hộp bao của ranh giới Cơ sở, dạng [[tây, nam], [đông, bắc]] cho fitBounds. */
export function campusBounds(key: CampusKey): [[number, number], [number, number]] {
  const xs = CAMPUS_POLYGONS[key].map((p) => p[0]);
  const ys = CAMPUS_POLYGONS[key].map((p) => p[1]);
  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ];
}
