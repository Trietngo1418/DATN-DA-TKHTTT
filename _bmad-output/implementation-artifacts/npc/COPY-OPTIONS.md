# Chữ của kịch bản người thuê ảo (22/12)

Trang đang chạy theo phương án ★. Tên ngắn của bãi, giờ, số người lấy từ dữ liệu.

## 1. Hai cách giả lập (`views`)

1. ★ Kịch bản / Từng xe
2. Cả đội xe / Từng xe
3. Theo giờ / Từng xe
4. Đám đông / Một xe
5. Chạy kịch bản / Điều khiển xe

## 2. Tiêu đề thẻ chọn (`pick`)

1. ★ Chọn một kịch bản
2. Chạy khung giờ nào
3. Chọn khung giờ để chạy
4. Hôm nay chạy kịch bản nào
5. Kịch bản có sẵn

## 3. Dòng dưới tên kịch bản (`row`)

1. ★ 6h30 đến 7h30, khoảng 28 người
2. Khoảng 28 người, từ 6h30 tới 7h30
3. 6h30 đến 7h30, chừng 28 người tới
4. 28 người trong 60 phút
5. Từ 6h30, khoảng 28 người thuê

## 4. Nút chạy (`start`, `starting`)

1. ★ Chạy kịch bản / Đang chuẩn bị
2. Bắt đầu chạy / Đang chuẩn bị
3. Cho người thuê tới / Đang chuẩn bị
4. Chạy / Đang mở
5. Bắt đầu / Đang chuẩn bị

## 5. Dưới đồng hồ (`pace`)

1. ★ Cao điểm sáng, tua nhanh 10 lần
2. Cao điểm sáng, nhanh gấp 10
3. Cao điểm sáng, 1 giây bằng 10 giây
4. Cao điểm sáng (nhanh 10 lần)
5. Đang tua nhanh 10 lần

## 6. Lúc chưa ai tới (`skipping`)

1. ★ Đang vắng người, tua nhanh tới lượt kế
2. Chưa ai tới, đang tua nhanh
3. Vắng người, đồng hồ chạy nhanh hơn
4. Đang tua tới người kế tiếp
5. Bãi vắng, tua tới lượt thuê sau

## 7. Hết giờ, còn chuyến (`draining`)

1. ★ Còn 7 chuyến đang đi
2. Chờ 7 chuyến trả xe
3. 7 chuyến chưa trả xe
4. Hết giờ, còn 7 chuyến trên đường
5. Đang chờ 7 xe về bãi

## 8. Ba số đếm (`counts`)

1. ★ người tới / có xe / bỏ đi
2. người tới / thuê được / bỏ đi
3. đã tới / có xe đi / không có xe
4. người tới / được phục vụ / về tay không
5. tới bãi / lấy được xe / bỏ đi

## 9. Chú giải ô người (`keys`)

1. ★ Có xe / Sang bãi khác / Bỏ đi
2. Thuê được / Đi bộ sang bãi khác / Bỏ đi
3. Lấy xe tại bãi / Sang bãi khác / Bỏ đi
4. Có xe / Đổi bãi / Không có xe
5. Có xe ngay / Phải đi bộ / Bỏ đi

## 10. Biểu đồ (`chart`, `inBand`, `outBand`)

1. ★ Người tới so với dự kiến / Trong khoảng dự kiến / Ngoài khoảng dự kiến
2. Số người tới / Đúng như dự kiến / Lệch dự kiến
3. Thực tế và dự kiến / Trong dải / Ngoài dải
4. Lượt tới theo giờ / Khớp dự kiến / Không khớp dự kiến
5. Đông hay vắng / Bình thường / Khác thường

## 11. Danh sách việc (`feed`, `events`)

1. ★ Vừa xảy ra: "N-07 rời ký túc xá, tới tòa N1", "N-07 đã trả ở tòa N1"
2. Mới nhất: "N-07 đi từ ký túc xá sang tòa N1", "N-07 trả xe ở tòa N1"
3. Diễn biến: "N-07 mở khóa ở ký túc xá", "N-07 về tòa N1"
4. Đang diễn ra: "N-07 chạy sang tòa N1", "N-07 tới tòa N1"
5. Chuyến mới: "N-07, ký túc xá sang tòa N1", "N-07 xong chuyến ở tòa N1"

## 12. Không có xe (`walk`, `lost`)

1. ★ "Ký túc xá không có xe hợp chuyến, một người bỏ đi"
2. "Một người ở ký túc xá không tìm được xe, bỏ đi"
3. "Ký túc xá hết xe đi được, một người bỏ đi"
4. "Một người rời ký túc xá vì không có xe"
5. "Ký túc xá thiếu xe, mất một lượt thuê"

## 13. Chạy xong (`doneLost`, `doneAll`)

1. ★ 5 người bỏ đi vì không có xe / Ai tới cũng có xe
2. 5 người không thuê được xe / Không ai phải bỏ đi
3. Mất 5 lượt thuê vì thiếu xe / Đủ xe cho mọi người
4. Thiếu xe cho 5 người / Đủ xe
5. 5 người về tay không / Mọi người đều có xe

## 14. So với bình thường (`usual`)

1. ★ Thường từ 2 tới 14 người.
2. Chạy thử 30 lần thì từ 2 tới 14 người.
3. Mọi lần khoảng 2 tới 14 người.
4. Bình thường mất 2 tới 14 người.
5. Đội xe này thường mất 2 tới 14 người.

## 15. Nút sau khi xong (`again`, `other`, `clean`)

1. ★ Chạy lại / Đổi kịch bản / Xóa chuyến giả lập
2. Chạy lần nữa / Chọn kịch bản khác / Xóa chuyến vừa chạy
3. Chạy lại / Kịch bản khác / Dọn chuyến giả lập
4. Làm lại / Đổi / Dọn sạch
5. Chạy tiếp / Quay lại danh sách / Xóa dữ liệu giả lập

## 16. Nguồn số liệu (`basis`, `assumed`)

1. ★ Số liệu lấy từ đâu / Giả định
2. Dựa trên nghiên cứu nào / Tự đặt
3. Nguồn số liệu / Chưa có nguồn, tự đặt
4. Căn cứ của kịch bản / Giả định
5. Vì sao chọn số này / Ước chừng

## 17. Lần chạy trước bị ngắt (`interrupted`)

1. ★ Lần chạy trước bị ngắt giữa chừng.
2. Lần trước chạy chưa xong.
3. Kịch bản trước dừng giữa chừng.
4. Lần chạy trước chưa tới cuối.
5. Máy chủ khởi động lại nên lần trước bị dừng.
