// Mã xe in trên nhãn của mô hình (story 14.10): lấy từ dữ liệu nạp (`data/catalog-n.json`, backend
// `export-seed-geo`), không gõ tay, để nhãn trên xe luôn trùng mã xe trong CSDL và trên bản đồ.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { KTX_BAY_NAME } from "../ktx/place.ts";

export type VehicleKind = "e_scooter" | "e_bike" | "bike";

type Catalog = { stations: { name: string; vehicles?: { code: string; type: string }[] }[] };

/**
 * Xe chính của từng loại: mã, bãi đậu và Loại xe theo bộ số mẫu thống nhất (EXPERIENCE.md). Seed đổi mà xe
 * không còn ở bãi đó hay khác loại thì build dừng, không in nhầm mã lên xe.
 */
export const HERO: Record<VehicleKind, { code: string; station: string }> = {
  e_scooter: { code: "N-05", station: KTX_BAY_NAME },
  e_bike: { code: "N-12", station: "Bãi quảng trường" },
  bike: { code: "N-08", station: KTX_BAY_NAME },
};

let cache: Catalog | undefined;
function catalog(): Catalog {
  cache ??= JSON.parse(
    readFileSync(fileURLToPath(new URL("../../data/catalog-n.json", import.meta.url)), "utf8"),
  ) as Catalog;
  return cache;
}

/** Mã của xe chính loại `kind`; ném lỗi kèm bãi và mã khi dữ liệu nạp không khớp. */
export function heroCode(kind: VehicleKind): string {
  const { code, station } = HERO[kind];
  const st = catalog().stations.find((s) => s.name === station);
  if (!st) throw new Error(`catalog-n.json thiếu bãi "${station}" (xe chính ${code})`);
  if (!st.vehicles)
    throw new Error(
      "catalog-n.json chưa có mã xe theo bãi: chạy lại `uv run python -m app.cli export-seed-geo` ở backend",
    );
  const v = st.vehicles.find((x) => x.code === code);
  if (!v) throw new Error(`Xe chính ${code} không còn ở "${station}" trong dữ liệu nạp`);
  if (v.type !== kind)
    throw new Error(`Xe chính ${code} ở "${station}" là ${v.type}, mô hình cần ${kind}`);
  return code;
}
