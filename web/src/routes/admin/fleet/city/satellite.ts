// Ảnh vệ tinh Esri World Imagery (lớp trực tuyến, xem tới đâu tải tới đó). Vùng này có ảnh tới mức 19.
const TILE_BASE =
  "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";

export const SATELLITE_MAX_ZOOM = 19;
export const SATELLITE_TILES = `${TILE_BASE}/{z}/{y}/{x}`;
/** Ghi nguồn theo trường `copyrightText` của dịch vụ, kèm câu "Powered by Esri" bắt buộc. */
export const SATELLITE_ATTRIBUTION =
  '<a href="https://www.esri.com">Powered by Esri</a> · Esri, Vantor, Earthstar Geographics, and the GIS User Community'; // copy-ok: ghi nguồn bắt buộc theo điều khoản Esri

export function satelliteUrl(z: number, x: number, y: number): string {
  return `${TILE_BASE}/${z}/${y}/${x}`;
}
