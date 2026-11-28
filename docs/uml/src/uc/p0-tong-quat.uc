title: Sơ đồ use case tổng quát
size 1560 905
font 18
boundary 340 128 900 670 | Hệ thống chia sẻ xe hai bánh UEH
actor T 900 50 | Dịch vụ tìm đường
actor E 1120 50 | Dịch vụ email
actor K 150 215 | Khách
actor R 150 440 | Người thuê
actor I 1420 335 | Thiết bị IoT trên xe
actor O 1420 500 | Nhân viên vận hành
actor A 1420 690 | Quản trị viên
actor AI 625 845 | Dịch vụ AI
actor V 880 845 w=240 | Cổng thanh toán
uc u2 485 250 w=190 | 2. Tra cứu xe và lập tuyến
uc u1 795 265 w=190 | 1. Quản lý tài khoản
uc u5 1145 330 w=170 | 5. Giám sát và điều khiển xe
uc u8 1140 455 w=170 | 8. Lập báo cáo và phân tích
uc u6 640 555 w=170 | 6. Xử lý báo hỏng và vi phạm
uc u4 785 750 w=170 | 4. Quản lý ví và hoàn tiền
uc u7 1115 665 w=190 | 7. Quản lý danh mục, bảng giá và cấu hình
uc u3 715 655 w=150 | 3. Quản lý chuyến đi
uc u9 510 705 w=150 | 9. Hỗ trợ người thuê
assoc K u2
assoc T u2
assoc R u1
assoc R u3
assoc R u4
assoc R u6
assoc R u9
assoc E u1
assoc O u1
assoc O u3
assoc O u5
assoc O u6
assoc O u8
assoc I u5
assoc A u4
assoc A u7
assoc AI u3
assoc AI u4
assoc AI u6
assoc AI u9
assoc V u4
gen R K
gen A O
