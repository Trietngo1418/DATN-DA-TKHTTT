// Chữ của luồng thuê xe một đường (23/12, duyệt trên bản thử bấm được): chọn nơi đến, chọn xe,
// thanh mục ở đáy và màn Tài khoản. Chữ thêm sau bản thử ghi ở COPY-OPTIONS.md mục R78 trở đi.
import { ACCOUNT_BRAND } from "./account";

export const RIDE_TEXT = {
  documentTitle: `Đi xe · ${ACCOUNT_BRAND}`,
  ask: "Bạn muốn đi đâu?",
  left: (n: number) => (n > 0 ? `còn ${n} xe` : "hết xe"),
  /** Tiêu đề phần xe đang có: "Bãi ký túc xá", "Cơ sở B". */
  lot: (name: string) => (name.startsWith("Cơ sở") ? name : `Bãi ${name}`),
  /** Nhãn bãi trên bản đồ kèm số xe đang có. */
  lotCount: (name: string, n: number) => `${name} · ${n > 0 ? `${n} xe` : "hết xe"}`,
  cars: "Xe đang có ở bãi",
  battery: (pct: number) => `Pin ${pct}%`,
  scanned: "Đi bằng",
  scan: "Quét mã xe",
  other: "Sang cơ sở khác",
  loop: "Đi một vòng rồi trả lại đây",
  here: "Bạn ở đây",
  map: "Bản đồ các bãi xe",
  changeLot: "Đổi bãi",
  changeLotLabel: "Đổi bãi lấy xe",
  lotTitle: "Lấy xe ở bãi nào?",
  nearest: "Tìm bãi gần tôi nhất",
  nearestBusy: "Đang tìm bãi",
  nearestFail: "Máy chưa cho xem vị trí, bạn chọn bãi trong danh sách nhé.",
} as const;

export const PICK_TEXT = {
  documentTitle: `Chọn xe · ${ACCOUNT_BRAND}`,
  to: (name: string) => `Tới ${name}`,
  loop: "Đi một vòng",
  way: (distance: string, minutes: number) => `${distance} · khoảng ${minutes} phút`,
  noWay: "Cước tính theo đường đi thật",
  types: "Loại xe",
  range: (code: string, range: string) => `${code} · còn ${range}`,
  none: "Bãi này hết xe",
  campusOnly: (campus: string) => `Chỉ chạy trong Cơ sở ${campus}`,
  hold: (code: string, minutes: number) => `Giữ ${code} trong ${minutes} phút`,
  holding: "Đang giữ",
  heldLeft: (time: string) => `còn ${time}`,
  wallet: "Ví có",
  after: "Đi xong còn",
  need: (money: string) => `Cần có ${money}`,
  debt: "Nợ cước",
  topup: (money: string) => `Nạp ${money}`,
  back: "Đổi nơi đến",
  map: "Đường tới bãi",
  allGone: "Bãi này vừa hết xe, bạn lấy xe ở bãi khác nhé.",
} as const;

export const TABS_TEXT = {
  nav: "Các mục của app",
  ride: "Đi xe",
  trips: "Chuyến",
  wallet: "Ví",
  account: "Tài khoản",
  riding: "đang có chuyến",
} as const;

export const ACCOUNT_PAGE_TEXT = {
  documentTitle: `Tài khoản · ${ACCOUNT_BRAND}`,
  headline: "Tài khoản",
  changePassword: "Đổi mật khẩu",
} as const;
