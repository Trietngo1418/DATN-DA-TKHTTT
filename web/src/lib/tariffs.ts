// Thứ tự nhóm giá trên màn Bảng giá: loại của Người thuê đang đăng nhập lên trước.
import type { RenterKind } from "./account";

export const RENTER_KINDS: readonly RenterKind[] = ["student", "staff"];

/** Khách và nhân viên (không có loại) thấy thứ tự mặc định: sinh viên rồi giảng viên, nhân viên. */
export function kindOrder(own: RenterKind | null | undefined): RenterKind[] {
  return own ? [own, ...RENTER_KINDS.filter((k) => k !== own)] : [...RENTER_KINDS];
}
