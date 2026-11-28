title: 8. Lập báo cáo và phân tích
size 1180 640
font 16
boundary 340 16 600 608 | 8. Lập báo cáo và phân tích
actor O   160 140 | Nhân viên vận hành
actor A   160 420 | Quản trị viên
uc u40 540 120 | Xem báo cáo vận hành
uc u41 540 280 w=170 | Xem báo cáo doanh thu và dự báo
uc u42 800 400 | Xuất báo cáo Excel
uc u43 540 430 | Xem nhóm hành vi người thuê
uc u44 540 550 | Tra cứu nhật ký thao tác
assoc O u40
assoc A u41
assoc A u43
assoc A u44
extend u42 u41
gen A O
