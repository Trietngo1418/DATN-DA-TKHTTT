// Khởi tạo MapLibre một lần cho cả app: chỉ định URL worker (bộ tối ưu phụ thuộc của Vite dời
// tệp worker khỏi chỗ MapLibre tự tìm), và đăng ký giao thức pmtiles:// dùng chung một bộ đọc.
import { addProtocol, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Protocol } from "pmtiles";

let ready = false;

export function ensureMapRuntime(): void {
  if (ready) return;
  setWorkerUrl(workerUrl);
  const protocol = new Protocol();
  addProtocol("pmtiles", protocol.tile);
  ready = true;
}
