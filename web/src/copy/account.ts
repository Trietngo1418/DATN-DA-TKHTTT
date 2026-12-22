// Chữ của các màn tài khoản: đăng ký, điều khoản, kích hoạt, đăng nhập, quên và đặt mật khẩu,
// hồ sơ, đổi mật khẩu, menu người thuê. Lỗi từ backend ánh xạ ở copy/errors.ts.
import type { PasswordProblem, RenterKind } from "@/lib/account";

export const ACCOUNT_BRAND = "Xe hai bánh UEH";

export const FIELD_TEXT = {
  email: "Email trường",
  emailHint: "Đuôi @st.ueh.edu.vn hoặc @ueh.edu.vn",
  emailEmpty: "Nhập email trường của bạn.",
  password: "Mật khẩu",
  passwordHint: "Từ 8 ký tự",
  confirm: "Nhập lại mật khẩu",
  mismatch: "Hai lần nhập mật khẩu chưa khớp.",
  showPassword: "Hiện mật khẩu",
  hidePassword: "Ẩn mật khẩu",
} as const;

export const PASSWORD_PROBLEM_TEXT: Record<PasswordProblem, string> = {
  empty: "Nhập mật khẩu.",
  short: "Mật khẩu cần từ 8 ký tự.",
  long: "Mật khẩu dài quá giới hạn, hãy rút ngắn lại.",
};

export const RENTER_KIND_TEXT: Record<RenterKind, string> = {
  student: "Tài khoản sinh viên",
  staff: "Tài khoản giảng viên, nhân viên",
};

export const ACCOUNT_LAYOUT_TEXT = {
  home: `${ACCOUNT_BRAND}, về trang mở đầu`,
  map: "Bản đồ xe",
} as const;

export const REGISTER_TEXT = {
  documentTitle: `Đăng ký · ${ACCOUNT_BRAND}`,
  headline: "Đăng ký",
  lede: "Mã kích hoạt sẽ gửi về email trường của bạn.",
  termsBefore: "Tôi đồng ý với ",
  termsLink: "điều khoản sử dụng",
  location: "Cho phép dùng vị trí",
  locationHint: "Vị trí dùng để chỉ xe gần bạn và kiểm tra bãi lúc trả xe.",
  locationAsking: "Đang chờ trình duyệt hỏi quyền vị trí.",
  locationDenied:
    "Trình duyệt đang chặn vị trí. Bạn mở quyền vị trí trong cài đặt của trình duyệt rồi thử lại.",
  locationUnsupported:
    "Trình duyệt này không cho dùng vị trí. Hãy mở trang bằng Chrome hoặc Safari trên điện thoại.",
  needTerms: "Đồng ý điều khoản sử dụng để tạo tài khoản.",
  needLocation: "Cho phép dùng vị trí để tạo tài khoản.",
  submit: "Tạo tài khoản",
  submitting: "Đang tạo tài khoản",
  signIn: "Đăng nhập",
  pending: "Email này đã đăng ký nhưng chưa kích hoạt.",
  activate: "Nhập mã kích hoạt",
} as const;

export const TERMS_TEXT = {
  documentTitle: `Điều khoản sử dụng · ${ACCOUNT_BRAND}`,
  headline: "Điều khoản sử dụng",
  note: "Bản dùng thử, chưa có giá trị pháp lý.",
  clauses: [
    "Mỗi tài khoản gắn với một email trường và chỉ một người. Bạn tự giữ mật khẩu của mình.",
    "Ví cần còn từ 10.000đ mới mở khóa được xe. Tiền chỉ trừ một lần, lúc xe đã khóa ở bãi.",
    "Xe phải trả trong bãi. Đỗ ngoài bãi thì chưa khóa được và cước vẫn tính.",
    "Xe đạp điện cần ảnh đội mũ bảo hiểm trước khi mở khóa.",
    "Vị trí của bạn chỉ dùng trong lúc tìm xe và lúc đang thuê. Ảnh đội mũ và ảnh trả xe lưu có thời hạn.",
    "Xe hỏng giữa đường thì báo hỏng trong app. Thấy cước sai thì gửi khiếu nại để được xem lại.",
  ],
  back: "Quay lại",
  tracker: "8th Wall XR Engine © 2026 Niantic Spatial, Inc.", // copy-ok: ghi nguồn bắt buộc theo giấy phép
} as const;

export const ACTIVATE_TEXT = {
  documentTitle: `Kích hoạt tài khoản · ${ACCOUNT_BRAND}`,
  headline: "Kích hoạt",
  sentTo: (email: string) => `Mã 6 số đã gửi tới ${email}.`,
  ttl: (minutes: number) => `Mã hết hạn sau ${minutes} phút. Chưa thấy thư thì xem cả hộp thư rác.`,
  askEmail: "Nhập email đã đăng ký để nhận mã kích hoạt.",
  emailLabel: "Email đã đăng ký",
  code: "Mã kích hoạt",
  codeFormat: "Mã gồm 6 chữ số.",
  submit: "Kích hoạt tài khoản",
  submitting: "Đang kiểm tra mã",
  resend: "Gửi lại mã",
  resending: "Đang gửi mã mới",
  resent: "Đã gửi mã mới về hộp thư, còn mã cũ thì không dùng được nữa.",
  notSent: "Chưa gửi được thư. Bạn thử gửi lại mã sau ít phút.",
  wait: (seconds: number) => `Vừa gửi mã xong, chờ ${seconds} giây rồi gửi lại.`,
  attemptsLeft: (n: number) => `Mã chưa đúng, bạn còn ${n} lần thử nữa.`,
  doneHeadline: "Đã kích hoạt",
  doneNote: "Bạn đã đăng nhập. Giá thuê xe tính theo loại tài khoản này.",
  toMap: "Vào bản đồ xe",
  signIn: "Đăng nhập",
} as const;

export const LOGIN_TEXT = {
  documentTitle: `Đăng nhập · ${ACCOUNT_BRAND}`,
  headline: ACCOUNT_BRAND,
  forgot: "Quên mật khẩu?",
  submit: "Đăng nhập",
  submitting: "Đang đăng nhập",
  lockedFor: (minutes: number) =>
    `Sai mật khẩu 5 lần liền nên đăng nhập đang tạm khóa. Bạn thử lại sau ${minutes} phút.`,
  retryIn: (left: string) => `Thử lại sau ${left}`,
  unlocked: "Hết thời gian tạm khóa, bạn đăng nhập lại được rồi.",
  notActivated: "Tài khoản này chưa kích hoạt. Mã kích hoạt sẽ gửi về email trường của bạn.",
  sendCode: "Gửi mã kích hoạt",
  sendingCode: "Đang gửi mã",
  register: "Tạo tài khoản",
  /** Trang đăng nhập mở từ web quản trị (`next` bắt đầu bằng /admin): nhân viên không tự đăng ký. */
  staffNote: "Tài khoản nhân viên do Quản trị viên cấp.",
} as const;

export const FORGOT_TEXT = {
  documentTitle: `Quên mật khẩu · ${ACCOUNT_BRAND}`,
  headline: "Quên mật khẩu",
  lede: "Nhập email đã đăng ký, link đặt lại mật khẩu sẽ gửi về hộp thư đó.",
  submit: "Gửi link đặt lại",
  submitting: "Đang gửi link",
  sentHeadline: "Đã gửi link",
  sentTo: (email: string) => `Link đặt lại mật khẩu đã gửi tới ${email}.`,
  ttl: (minutes: number) =>
    `Link dùng được một lần trong ${minutes} phút. Chưa thấy thư thì xem cả hộp thư rác.`,
  notSent: "Chưa gửi được thư. Bạn thử gửi lại link sau ít phút.",
  resend: "Gửi lại link",
  resending: "Đang gửi lại",
  resent: "Đã gửi link mới, link cũ không dùng được nữa.",
  wait: (seconds: number) => `Vừa gửi link xong, chờ ${seconds} giây rồi gửi lại.`,
  register: "Đăng ký tài khoản",
  back: "Quay lại đăng nhập",
} as const;

export const RESET_TEXT = {
  documentTitle: `Đặt mật khẩu mới · ${ACCOUNT_BRAND}`,
  headline: "Đặt mật khẩu mới",
  checking: "Đang kiểm tra link",
  forEmail: (email: string) => `Mật khẩu mới cho tài khoản ${email}.`,
  password: "Mật khẩu mới",
  submit: "Lưu mật khẩu mới",
  submitting: "Đang lưu",
  expiredHeadline: "Link đã hết hạn",
  expiredNote: "Link đặt lại chỉ dùng được trong thời hạn ghi trong thư. Gửi link mới để làm tiếp.",
  invalidHeadline: "Link không dùng được",
  resend: "Gửi lại link",
  doneHeadline: "Đã đổi mật khẩu",
  doneNote: "Các phiên đăng nhập cũ đã thoát. Bạn đăng nhập lại bằng mật khẩu mới.",
  signIn: "Đăng nhập",
} as const;

export const SIGN_OUT_TEXT = {
  signOut: "Đăng xuất",
  signingOut: "Đang đăng xuất",
} as const;

export const SHELL_TEXT = {
  signIn: "Đăng nhập",
  openMenu: (name: string) => `Mở menu tài khoản của ${name}`,
  menuTitle: "Menu tài khoản",
  close: "Đóng menu",
  bell: "Thông báo",
  unread: (n: number) => `${n} thông báo chưa đọc`,
  toAdmin: "Vào web quản trị",
  offline: "Đang mất mạng.",
  back: "Quay lại",
} as const;

/** Bảy mục menu ảnh đại diện (UX-DR25, UX-DR28), đúng thứ tự trong EXPERIENCE.md. */
export const RENTER_MENU_TEXT = {
  trips: "Lịch sử chuyến",
  wallet: "Ví",
  support: "Khiếu nại và báo hỏng",
  tariffs: "Bảng giá",
  help: "Trợ giúp",
  profile: "Hồ sơ",
  signOut: "Đăng xuất",
  notifications: "Thông báo",
} as const;

/** Thanh bên trái của app người thuê trên laptop (story 4.18): thay menu ảnh đại diện. */
export const RAIL_TEXT = {
  nav: "Điều hướng app người thuê",
  home: "Về trang mở đầu",
  map: "Bản đồ xe",
  riding: "Đang đi",
  profile: "Hồ sơ",
  balance: (money: string) => `số dư ${money}`,
  debt: (money: string) => `nợ ${money}`,
} as const;

export const SECTION_TEXT = {
  note: "Màn này đang được làm, các đợt sau sẽ có. Trong lúc chờ, bạn quay lại bản đồ xe để thuê xe.",
  back: "Về bản đồ xe",
} as const;

export const PROFILE_TEXT = {
  documentTitle: `Hồ sơ · ${ACCOUNT_BRAND}`,
  headline: "Hồ sơ",
  email: "Email trường",
  kind: "Loại tài khoản",
  fullName: "Họ và tên",
  phone: "Số điện thoại",
  phoneHint: "10 số, bắt đầu bằng 0",
  save: "Lưu hồ sơ",
  saving: "Đang lưu",
  saved: "Đã lưu hồ sơ.",
  changePassword: "Đổi mật khẩu",
  // Mẫu G-04 (errors.ts loadErrorText), nút Thử lại đứng cạnh.
  loadError: "Chưa tải được hồ sơ.",
} as const;

export const CHANGE_PASSWORD_TEXT = {
  documentTitle: `Đổi mật khẩu · ${ACCOUNT_BRAND}`,
  headline: "Đổi mật khẩu",
  lede: "Các máy khác đang đăng nhập sẽ phải đăng nhập lại.",
  current: "Mật khẩu hiện tại",
  currentEmpty: "Nhập mật khẩu hiện tại.",
  next: "Mật khẩu mới",
  submit: "Đổi mật khẩu",
  submitting: "Đang đổi",
  done: "Đã đổi mật khẩu. Máy này vẫn đăng nhập, các máy khác đã thoát.",
  backProfile: "Về hồ sơ",
  backAdmin: "Về web quản trị",
} as const;
