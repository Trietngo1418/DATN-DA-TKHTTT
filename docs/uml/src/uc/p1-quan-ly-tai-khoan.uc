title: 1. Quản lý tài khoản
size 1240 900
font 16
boundary 340 16 470 868 | 1. Quản lý tài khoản
actor R   160 400 | Người thuê
actor O   990 300 | Nhân viên vận hành
actor E   990 610 | Dịch vụ email
actor A  1130 790 | Quản trị viên
uc u02 575 110 | Kích hoạt tài khoản
uc u03 575 215 | Đăng nhập
uc u05 575 320 | Cập nhật hồ~sơ cá nhân
uc u06 575 425 | Tra cứu hồ~sơ người thuê
uc u04 575 530 | Đặt lại mật khẩu
uc u01 575 640 | Đăng ký tài khoản
uc u07 575 780 w=180 | Cập nhật trạng thái và vai trò tài khoản
assoc R u01
assoc R u02
assoc R u04
assoc R u05
assoc R u03
assoc O u03
assoc O u04
assoc O u05
assoc O u06
assoc A u07
assoc E u01
assoc E u04
assoc E u07
gen A O
