title: 2. Tra cứu xe và lập tuyến
size 1120 520
font 16
boundary 340 16 470 488 | 2. Tra cứu xe và lập tuyến
actor K   160 140 | Khách
actor R   160 390 | Người thuê
actor T   970 330 | Dịch vụ tìm đường
uc u08 575 170 w=150 | Xem bản đồ xe và bảng giá
uc u09 575 360 | Tìm tuyến gợi ý
assoc K u08
assoc R u09
assoc T u09
gen R K
