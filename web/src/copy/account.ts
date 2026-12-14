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
  lede: "Thuê xe cần email trường. Mã kích hoạt sẽ gửi về hộp thư đó.",
  termsBefore: "Tôi đồng ý với ",
  termsLink: "điều khoản sử dụng",
  location: "Cho phép dùng vị trí",
  locationHint: "App cần vị trí để chỉ xe gần bạn và kiểm tra bãi trả xe.",
  locationAsking: "Đang chờ trình duyệt hỏi quyền vị trí.",
  locationDenied:
    "Trình duyệt đang chặn vị trí. Bạn mở quyền vị trí trong cài đặt của trình duyệt rồi thử lại.",
  locationUnsupported:
    "Trình duyệt này không cho dùng vị trí. Hãy mở trang bằng Chrome hoặc Safari trên điện thoại.",
  needTerms: "Bạn cần đồng ý điều khoản thì mới tạo được tài khoản.",
  needLocation: "Bạn cần cho phép dùng vị trí thì mới tạo được tài khoản.",
  submit: "Tạo tài khoản",
  submitting: "Đang tạo tài khoản",
  haveAccount: "Đã có tài khoản?",
  signIn: "Đăng nhập",
  pending: "Email này đã đăng ký nhưng chưa kích hoạt.",
  activate: "Nhập mã kích hoạt",
} as const;

export const TERMS_TEXT = {
  documentTitle: `Điều khoản sử dụng · ${ACCOUNT_BRAND}`,
  headline: "Điều khoản sử dụng",
  note: "Bản tạm để minh họa, chưa có giá trị pháp lý.",
  clauses: [
    "Mỗi tài khoản gắn với một email trường và chỉ một người. Bạn tự giữ mật khẩu của mình.",
    "Ví cần còn từ 10.000đ mới mở khóa được xe. Tiền chỉ trừ một lần, lúc xe đã khóa ở bãi.",
    "Xe phải trả trong bãi. Đỗ ngoài bãi thì chưa khóa được và cước vẫn tính.",
    "Xe đạp điện cần ảnh đội mũ bảo hiểm trước khi mở khóa.",
    "Vị trí của bạn chỉ dùng trong lúc tìm xe và lúc đang thuê. Ảnh đội mũ và ảnh trả xe lưu có thời hạn.",
    "Xe hỏng giữa đường thì báo hỏng trong app. Thấy cước sai thì gửi khiếu nại để được xem lại.",
  ],
  back: "Quay lại đăng ký",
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
