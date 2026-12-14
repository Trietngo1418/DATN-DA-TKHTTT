// Ba tab của mục "Bãi xe, vùng, giá": mỗi tab một đường dẫn, đặt cạnh tiêu đề màn.
import { CATALOG_TEXT as T } from "@/copy/admin";
import { ADMIN_PATHS } from "../nav";
import { PillTabs } from "../ui";

const TABS = [
  { to: ADMIN_PATHS.stations, label: T.stations },
  { to: ADMIN_PATHS.zones, label: T.zones },
  { to: ADMIN_PATHS.tariffs, label: T.tariffs },
] as const;

export function CatalogTabs() {
  return <PillTabs label={T.tabs} items={TABS} />;
}
