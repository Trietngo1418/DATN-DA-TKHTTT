// Mục menu chưa có màn (`/app/:section`): trạng thái rỗng có lối quay lại bản đồ xe. Nhóm khác
// dựng màn thật bằng route tĩnh cùng đường dẫn thì route này tự nhường. Loader ở routes/guards.ts.
import { useParams } from "react-router";
import { ACCOUNT_BRAND, RENTER_MENU_TEXT as M, SECTION_TEXT as T } from "@/copy/account";
import { AppPage, useAccountBack } from "./AppPage";
import { sectionOf } from "./menu";

export default function Section() {
  const back = useAccountBack();
  const key = sectionOf(useParams().section) ?? "help";
  return (
    <AppPage documentTitle={`${M[key]} · ${ACCOUNT_BRAND}`} headline={M[key]} back={back}>
      <p className="m-0 text-pretty text-body-lg text-ink-secondary">{T.note}</p>
    </AppPage>
  );
}
