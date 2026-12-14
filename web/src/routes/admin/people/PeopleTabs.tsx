// Hai tab của mục "Tài khoản, nhật ký": tài khoản nhân viên (story 6.4) và nhật ký thao tác.
import { PEOPLE_TEXT as T } from "@/copy/admin";
import { ADMIN_PATHS } from "../nav";
import { PillTabs } from "../ui";

const TABS = [
  { to: ADMIN_PATHS.staffAccounts, label: T.staff },
  { to: ADMIN_PATHS.auditLog, label: T.audit },
] as const;

export function PeopleTabs() {
  return <PillTabs label={T.tabs} items={TABS} />;
}
