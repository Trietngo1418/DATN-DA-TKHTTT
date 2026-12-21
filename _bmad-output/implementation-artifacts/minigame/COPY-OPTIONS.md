# Chữ mới của màn lái thử, chờ duyệt (21/12)

Chữ mới đang nằm tạm trong `web/src/copy/drive.ts`, khối `DRIVE_TEXT`, dùng phương án đánh dấu ★. Chọn một phương án cho mỗi dòng (hoặc viết lại), rồi sửa thẳng trong tệp đó và bỏ ghi chú "TẠM, CHỜ DUYỆT".

Chữ đã có thì dùng lại, không cần duyệt. Tên sự kiện, Mất kết nối, Đang tải lấy từ `SIM_TEXT` (`copy/admin.ts`). Điểm lái và /100 lấy từ `DRIVING_TEXT` (`copy/trip.ts`). Xe đổ và tên Cảnh báo lấy từ `ALERT_TITLE_TEXT` (`copy/alerts.ts`). Câu báo xe chưa có chuyến là `SIM_TEXT.routeNoTrip`.

Lint chữ (`node web/scripts/lint-copy.mjs`) báo "mảnh câu" ở mọi phương án vì đây là nhãn, nút ngắn; các lỗi khác đã sửa.

Đơn vị `km/h`, `g` không cần duyệt.

## 1. Nút mở màn lái ở Trình giả lập (`open`)

Nút tô đầy duy nhất của màn giả lập, chỉ hiện với scooter đang ở Cơ sở N. Cũng là tiêu đề thẻ trình duyệt.

1. ★ Lái thử N-05
2. Lái N-05
3. Tự lái N-05
4. Lái N-05 trong cảnh 3D
5. Chạy thử N-05

## 2. Nút bắt đầu (`start`)

Nút tô đầy duy nhất của màn lái, trước khi xe chạy. Bấm rồi mới gửi dữ liệu.

1. ★ Bắt đầu lái
2. Lái xe này
3. Bắt đầu
4. Nổ máy
5. Lên xe

## 3. Lối ra (`exit`)

Đi kèm phím Esc ở góc trên trái.

1. ★ Thoát
2. Dừng lái
3. Về danh sách xe
4. Thôi lái
5. Ra ngoài

## 4. Bảng phím: ga (`keys.throttle`)

Cạnh phím W, ↑.

1. ★ Ga
2. Tăng ga
3. Chạy
4. Vặn ga
5. Đi tới

## 5. Bảng phím: phanh (`keys.brake`)

Cạnh phím S, ↓. Đứng yên mà giữ phím thì xe lùi chậm.

1. ★ Phanh, lùi
2. Phanh
3. Phanh rồi lùi
4. Bóp phanh
5. Chậm lại, lùi

## 6. Bảng phím: lái (`keys.steer`)

Cạnh phím A, D (←, →).

1. ★ Lái
2. Rẽ
3. Rẽ trái, phải
4. Bẻ lái
5. Quẹo

## 7. Bảng phím và nhãn sau khi đổ: dựng xe (`keys.stand`)

Cạnh phím R. Sau khi xe đổ, nhãn này hiện giữa màn kèm phím R.

1. ★ Dựng xe
2. Dựng xe lên
3. Đỡ xe dậy
4. Dựng lại
5. Lên xe lại

## 8. Nhãn thanh gia tốc (`accel`)

Thanh ngang, trái là giảm tốc, phải là tăng tốc, hai vạch đỏ mang tên Phanh gấp và Tăng tốc gấp.

1. ★ Gia tốc
2. Gia tốc dọc
3. Lực ga, phanh
4. Tăng, giảm tốc
5. Ga và phanh

## 9. Nhãn đồng hồ nghiêng (`lean`)

Cung nửa vòng, kim là thân xe nhìn từ sau, hai đầu đỏ mang tên Đổ xe.

1. ★ Nghiêng
2. Độ nghiêng
3. Góc nghiêng
4. Nghiêng xe
5. Thăng bằng

## 10. Xe chưa có chuyến, chỗ điểm lái (`noTrip`)

Góc trên phải, thay cho số điểm lái.

1. ★ Chưa có chuyến
2. Chưa ai thuê xe này
3. Không có chuyến
4. Xe chưa có chuyến
5. Chưa tính điểm

## 11. Xe không lái thử được (`onlyN`)

Mở đường dẫn màn lái cho xe không phải scooter hoặc đang ở cơ sở khác.

1. ★ Chỉ lái thử scooter ở Cơ sở N.
2. Màn lái chỉ có scooter ở Cơ sở N.
3. Xe này không lái thử được, chọn một scooter ở Cơ sở N.
4. Chỉ scooter ở Cơ sở N mới lái thử được.
5. Lái thử cần một scooter đang ở Cơ sở N.

## 12. Thẻ ở danh sách xe giả lập (`manualTag`)

Hiện cạnh mã xe ở màn giả lập khi xe đang nhận khung lái, cùng hàng với thẻ như "Đổ xe", "Tua nhanh".

1. ★ Đang lái thử
2. Có người lái
3. Đang lái
4. Lái tay
5. Đang điều khiển

## 13. Máy giả lập chưa nhận lệnh lái (`simSilent`, `copy/drive.ts`)

Hiện ở góc trên trái màn lái khi đã lái hơn 3 giây mà máy giả lập chưa báo đang nhận khung. Xe trên bản đồ lúc đó đứng yên.

1. ★ Máy giả lập chưa nhận lệnh lái.
2. Máy giả lập đang tắt, xe trên bản đồ chưa chạy theo.
3. Xe trên bản đồ chưa chạy theo, hãy bật máy giả lập.
4. Chưa có tín hiệu từ máy giả lập.
5. Máy giả lập im lặng, lệnh lái chưa tới xe.

## Lỗi của màn lái thử (`ADMIN_ERROR_TEXT` trong `copy/admin.ts`)

Các mục 14 tới 18 nằm tạm trong `ADMIN_ERROR_TEXT`, có ghi chú "TẠM, CHỜ DUYỆT". Hiện ở màn lái khi máy chủ từ chối khung lái, hoặc thay nút "Bắt đầu lái" khi xe không lái được.

## 14. Xe không phải scooter (`DRIVE_SCOOTER_ONLY`)

1. ★ Chỉ lái thử được scooter điện.
2. Xe này không phải scooter nên không lái thử được.
3. Lái thử chỉ dành cho scooter điện.
4. Hãy chọn một scooter điện để lái thử.
5. Xe đạp điện chưa lái thử được.

## 15. Xe ra khỏi Cơ sở N (`DRIVE_OUT_OF_AREA`)

1. ★ Xe đã ra khỏi Cơ sở N, hãy quay đầu để lái tiếp.
2. Xe đã ra khỏi Cơ sở N.
3. Ngoài Cơ sở N không lái thử được, hãy quay lại.
4. Xe đi quá xa Cơ sở N, hãy quay về.
5. Lái thử chỉ trong Cơ sở N, xe vừa ra ngoài.

## 16. Xe đang được lái ở nơi khác (`DRIVE_BUSY`)

Một tài khoản khác hoặc một thẻ trình duyệt khác đang lái cùng xe, khung cuối chưa quá 10 giây.

1. ★ Xe này đang được lái ở thẻ khác, hãy chờ 10 giây rồi thử lại.
2. Xe này đang có người lái thử.
3. Một thẻ khác đang lái xe này.
4. Xe đang được lái ở nơi khác, hãy đóng thẻ kia trước.
5. Mỗi xe chỉ một người lái thử một lúc.

## 17. Xe đang bảo trì (`DRIVE_MAINTENANCE`)

1. ★ Xe đang bảo trì nên không lái thử được.
2. Xe đang bảo trì.
3. Hãy đưa xe ra khỏi bảo trì rồi mới lái thử.
4. Xe bảo trì không lái thử được.
5. Xe này đang nằm xưởng.

## 18. Xe trong chuyến của người khác (`DRIVE_TRIP_OTHER`)

Xe đang có chuyến của một người thuê không phải tài khoản demo (lananh.nguyen).

1. ★ Xe đang trong chuyến của người thuê khác.
2. Xe đang có người thuê khác đi.
3. Xe đang chở người thuê khác, hãy chọn xe khác.
4. Chuyến trên xe này không phải của tài khoản demo.
5. Xe đang bận chuyến của người khác.


**Đã duyệt 21/12/2026: theo ★ hết.**
