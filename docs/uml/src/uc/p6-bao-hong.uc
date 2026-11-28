title: 6. Xử lý báo hỏng và vi phạm
size 1180 720
font 16
boundary 340 16 560 688 | 6. Xử lý báo hỏng và vi phạm
actor R   160 150 | Người thuê
actor O   160 430 | Nhân viên vận hành
actor A   160 620 | Quản trị viên
actor AI 1040 150 | Dịch vụ AI
uc u31 520 120 | Báo hỏng xe
uc u32 770 230 | Phân loại ảnh báo hỏng
uc u33 520 360 | Xử lý báo hỏng
uc u34 520 480 | Xác nhận cờ vi phạm
uc u35 520 600 | Xem danh sách nguy cơ hỏng
assoc R u31
include u31 u32
assoc AI u32
assoc O u33
assoc O u34
assoc O u35
gen A O
