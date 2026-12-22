# Chữ mới của màn lái trong app người thuê, chờ duyệt (22/12)

Chữ đang chạy tạm theo ★, nằm ở `web/src/copy/drive.ts` và khối `DRIVE_` của `web/src/copy/errors.ts`.
Lint chữ báo "mảnh câu" ở các nhãn và nút ngắn, như bảng 21/12.

## 1. Nút mở màn lái ở màn Chuyến (`open`)

1. ★ Lái xe
2. Tự lái xe
3. Lái chuyến này
4. Vào màn lái
5. Lái xe trong 3D

## 2. Nút sang bước chụp khi đã vào bãi (`park`)

1. ★ Đỗ xe, chụp ảnh
2. Đỗ ở đây
3. Dừng xe, chụp ảnh
4. Xong, chụp ảnh xe
5. Xuống xe chụp ảnh

## 3. Nút quay về tay lái (`back`)

1. ★ Lái lại
2. Lên xe lại
3. Chỉnh lại xe
4. Đỗ lại
5. Quay lại lái

## 4. Gợi ý khi máy hỗ trợ đi thật (`walkReal`)

1. ★ Cầm máy đi quanh xe
2. Bước quanh xe để canh góc
3. Đi vòng quanh xe để chụp
4. Bước tới lui để canh góc
5. Cầm máy bước tới gần xe

## 5. Gợi ý khi máy chỉ đếm được bước (`walkSteps`)

1. ★ Xoay máy để nhìn, bước tới để đi
2. Xoay máy nhìn quanh, bước để đi
3. Quay máy về phía xe rồi bước tới
4. Xoay người để nhìn, bước để đi
5. Hướng máy về đâu, bước về đó

## 6. Gợi ý khi dùng cần ảo (`walkStick`)

1. ★ Kéo để nhìn, đẩy cần để đi
2. Kéo màn hình để nhìn, đẩy cần để bước
3. Vuốt để nhìn, đẩy cần để đi
4. Vuốt nhìn quanh, cần để đi
5. Đẩy cần để đi, kéo để xoay

## 7. Ảnh đạt (`pass`)

1. ★ Xe đỗ đúng rồi
2. Đỗ đúng chỗ rồi
3. Ảnh đạt, xe đỗ đúng
4. Bạn đỗ xe đúng rồi
5. Xe đã đỗ gọn

## 8. Ảnh không đạt (`fail`)

1. ★ Chưa đạt
2. Ảnh chưa đạt
3. Xe đỗ chưa đúng
4. Chụp lại nhé
5. Chưa đúng chỗ đỗ

## 9. Tên việc trong bảng phím (`keys`)

1. ★ Nhìn quanh / Đi bộ / Kéo chuột
2. Xoay góc nhìn / Bước đi / Kéo chuột
3. Nhìn / Đi / Kéo chuột
4. Ngó quanh / Đi / Giữ chuột kéo
5. Quay đầu / Đi bộ / Rê chuột

## 10. Xe không lái được (`onlyN`)

1. ★ Chỉ lái được scooter ở Cơ sở N.
2. Màn lái chỉ có ở Cơ sở N, cho scooter.
3. Xe này không lái trên màn hình được.
4. Scooter ở Cơ sở N mới lái được.
5. Bạn chọn scooter ở Cơ sở N để lái.

## 11. Thẻ ở Trình giả lập khi có người lái (`manualTag`)

1. ★ Đang có người lái
2. Người thuê đang lái
3. Có người lái
4. Đang được lái
5. Lái từ app

## 12. Ra khỏi vùng lái (`DRIVE_OUT_OF_AREA`)

1. ★ Xe đã ra khỏi Cơ sở N, bạn quay đầu lại nhé.
2. Bạn đi quá Cơ sở N rồi, quay lại nhé.
3. Hết đường lái rồi, bạn quay đầu xe.
4. Ngoài Cơ sở N chưa lái được, bạn quay lại.
5. Bạn đang ra khỏi khuôn viên, quay lại nhé.

## 13. Mở màn lái ở hai máy (`DRIVE_BUSY`)

1. ★ Xe này đang được lái trên máy khác. Bạn chờ 10 giây rồi thử lại.
2. Có máy khác đang lái xe này, bạn chờ 10 giây.
3. Bạn đang mở màn lái ở máy khác.
4. Xe đang được lái ở nơi khác, thử lại sau 10 giây.
5. Bạn đóng màn lái ở máy kia rồi thử lại.

## 14. Trong bãi, xe chưa vào ô (`parkMove`)

1. ★ Vào ô có mũi tên
2. Chạy vào ô đang sáng
3. Đưa xe vào ô có mũi tên
4. Đỗ vào ô đang sáng
5. Vào ô xanh để đỗ

## 15. Xe trong ô, đầu xe chưa quay vào trong (`parkTurn`)

1. ★ Quay đầu xe theo mũi tên
2. Đầu xe quay vào trong
3. Xoay xe theo chiều mũi tên
4. Xe đang nằm ngang, quay đầu vào trong
5. Đỗ thuận đầu theo mũi tên
