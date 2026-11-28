title: 3. Quản lý chuyến đi
size 1340 960
font 16
boundary 330 16 760 928 | 3. Quản lý chuyến đi
actor R   160 400 | Người thuê
actor O   160 830 | Nhân viên vận hành
actor AI 1220 470 | Dịch vụ AI
uc u10 500 105 | Đặt giữ xe
uc u11 500 225 | Mở khóa xe
uc u13 500 345 | Theo dõi chuyến đang~chạy
uc u14 500 470 | Kết thúc chuyến
uc u18 500 730 | Xem lịch sử chuyến
uc u47 500 850 w=190 | Xem danh sách và chi tiết chuyến
uc u12 880 120 | Kiểm tra ảnh đội mũ
uc u28 880 310 dash | Gửi lệnh xe (thuộc 5)
uc u15 890 600 | Tính cước và trừ ví
uc u16 920 715 | Tính điểm lái
uc u17 600 615 | Đánh giá chuyến
assoc R u10
assoc R u11
assoc R u13
assoc R u14
assoc R u18
assoc O u47
extend u12 u11
include u11 u28
include u14 u28
include u14 u15
include u14 u16 lt=0.68
extend u17 u14
assoc AI u12
assoc AI u14
