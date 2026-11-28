title: 4. Quản lý ví và hoàn tiền
size 1180 760
font 16
boundary 340 16 560 728 | 4. Quản lý ví và hoàn tiền
actor R   160 230 | Người thuê
actor A   160 600 | Quản trị viên
actor V  1040 130 | Cổng thanh toán
actor AI 1040 360 | Dịch vụ AI
uc u19 540 110 | Nạp tiền vào ví
uc u20 540 220 | Xem số dư và giao dịch
uc u21 540 340 | Gửi khiếu nại cước
uc u22 760 470 w=160 | Phân loại và tóm tắt khiếu nại
uc u23 540 575 w=210 | Xử~lý~khiếu~nại~cước và~yêu~cầu~hoàn~tiền
uc u24 540 680 | Điều chỉnh số dư thủ công
assoc R u19
assoc R u20
assoc R u21
assoc V u19
include u21 u22
assoc AI u22
assoc A u23
assoc A u24
