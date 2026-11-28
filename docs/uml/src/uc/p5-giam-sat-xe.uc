title: 5. Giám sát và điều khiển xe
size 1180 760
font 16
boundary 340 16 560 728 | 5. Giám sát và điều khiển xe
actor O   160 300 | Nhân viên vận hành
actor A   160 560 | Quản trị viên
actor I  1040 505 | Thiết bị IoT trên xe
uc u26 540 110 | Xem trạng thái đội xe
uc u27 540 230 | Điều khiển xe từ xa
uc u28 770 340 | Gửi lệnh xe
uc u29 540 450 | Chuyển trạng thái bảo trì
uc u30 540 570 | Nhận cảnh báo xe
uc u25 770 610 | Gửi bản tin trạng thái
assoc O u26
assoc O u27
assoc O u29
assoc O u30
include u27 u28
assoc I u28
assoc I u25
gen A O
