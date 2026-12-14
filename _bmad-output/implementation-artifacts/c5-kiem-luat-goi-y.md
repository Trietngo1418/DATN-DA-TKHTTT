# Kiểm tĩnh luật gợi ý thêm/bớt xe (C5, bản rút gọn)

Lệnh: `uv run python -m app.ml.eval.rule_check --seeds 10 --out ../_bmad-output/implementation-artifacts/c5-kiem-luat-goi-y.md`.

Hồ sơ `ml`, seed dữ liệu 20261214, 20261215, 20261216, 20261217, 20261218, 20261219, 20261220, 20261221, 20261222, 20261223. Tuần thử là 7 ngày cuối trước 14/12/2026. Số Xe mỗi bãi lấy bằng số Xe có bãi nhà ở đó. Số này đúng cho khung đầu ngày vì trình sinh đưa Xe về bãi nhà mỗi đêm; các khung sau nó cao hơn thật, và nó gồm cả Xe đang bảo trì.

Ô thiếu xe là ô có lượt thuê bị mất vì hết xe. Bỏ sót là ô thiếu xe mà luật không gợi ý thêm. Báo động thừa là ô luật gợi ý thêm mà không mất lượt nào.

## Kết luận

- Trên 10 seed có 101 ô thiếu xe, chứa 241 lượt thuê bị mất.
- Luật hôm nay chỉ gợi ý thêm xe đúng chỗ cho 12/241 lượt mất. Dự báo học từ Chuyến đã bị cắt bởi số xe, nên thấp đúng ở nơi thiếu xe.
- Cùng luật đó, dự báo học từ nhu cầu thật bắt được 153/241 lượt mất. Muốn vậy, hệ thống thật phải ghi được lượt mở ứng dụng mà không có xe.
- Luật gợi ý bớt xe ở 75% số ô. Phần lớn là ô dự báo làm tròn về 0 lượt. Tính riêng ô dự báo từ 1 lượt, tỉ lệ bớt xe là 57%: ngưỡng "số Xe từ gấp đôi dự báo" vẫn dễ đạt với khung 3 giờ ít lượt.
- 164 ô được gợi ý thêm mà không mất lượt nào. Ở 133 ô trong số đó, số Chuyến phục vụ vượt số Xe của bãi: Xe quay vòng trong khung, hoặc người thuê lấy Xe ở bãi khác cùng Cơ sở.
- Dự báo học từ nhu cầu thật đổi lại thêm báo động thừa: 185 ô so với 164.
- Vẫn còn 47 ô bỏ sót (88 lượt mất) dù học từ nhu cầu thật. Ở các ô này dự báo không vượt số Xe của bãi.
- 86/88 lượt trong số đó ở Cơ sở A và B, nơi người thuê chủ yếu đi liên cơ sở. Scooter điện không được đi liên cơ sở, nhưng luật vẫn đếm chúng: 5/13 Xe ở các bãi đó là scooter điện. Luật nên chỉ đếm Xe đi được chuyến cần đi.

## Từng seed

| Seed | Nguồn dự báo | Ô | Thêm | Giữ | Bớt | Tỉ lệ bớt | Ô thiếu xe (lượt mất) | Bỏ sót (lượt mất ở đó) | Báo động thừa |
|---|---|---|---|---|---|---|---|---|---|
| 20261214 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 21 | 46 | 185 | 73% | 14 (35) | 14 (35) | 21 |
| 20261214 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 27 | 38 | 187 | 74% | 14 (35) | 9 (14) | 22 |
| 20261215 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 11 | 53 | 188 | 75% | 7 (17) | 6 (16) | 10 |
| 20261215 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 16 | 48 | 188 | 75% | 7 (17) | 2 (2) | 11 |
| 20261216 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 18 | 47 | 187 | 74% | 11 (29) | 11 (29) | 18 |
| 20261216 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 23 | 42 | 187 | 74% | 11 (29) | 6 (11) | 18 |
| 20261217 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 16 | 42 | 194 | 77% | 9 (30) | 9 (30) | 16 |
| 20261217 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 26 | 32 | 194 | 77% | 9 (30) | 1 (4) | 18 |
| 20261218 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 25 | 33 | 194 | 77% | 11 (20) | 8 (15) | 22 |
| 20261218 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 32 | 26 | 194 | 77% | 11 (20) | 5 (9) | 26 |
| 20261219 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 17 | 53 | 182 | 72% | 11 (30) | 11 (30) | 17 |
| 20261219 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 24 | 47 | 181 | 72% | 11 (30) | 6 (11) | 19 |
| 20261220 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 13 | 49 | 190 | 75% | 14 (31) | 12 (29) | 11 |
| 20261220 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 19 | 42 | 191 | 76% | 14 (31) | 6 (15) | 11 |
| 20261221 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 22 | 44 | 186 | 74% | 11 (21) | 10 (19) | 21 |
| 20261221 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 31 | 34 | 187 | 74% | 11 (21) | 4 (5) | 24 |
| 20261222 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 14 | 41 | 197 | 78% | 4 (9) | 4 (9) | 14 |
| 20261222 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 25 | 30 | 197 | 78% | 4 (9) | 0 (0) | 21 |
| 20261223 | Học từ Chuyến đã phục vụ (hiện tại) | 252 | 15 | 54 | 183 | 73% | 9 (19) | 8 (17) | 14 |
| 20261223 | Học từ nhu cầu thật (phục vụ + mất) | 252 | 16 | 53 | 183 | 73% | 9 (19) | 8 (17) | 15 |
| Cộng 10 seed | Học từ Chuyến đã phục vụ (hiện tại) | 2520 | 172 | 462 | 1886 | 75% | 101 (241) | 93 (229) | 164 |
| Cộng 10 seed | Học từ nhu cầu thật (phục vụ + mất) | 2520 | 239 | 392 | 1889 | 75% | 101 (241) | 47 (88) | 185 |

## Các ô thiếu xe, seed 20261214

| Bãi xe | Ngày | Khung | Số Xe | Phục vụ | Mất | Dự báo (Chuyến) | Gợi ý | Dự báo (nhu cầu thật) | Gợi ý |
|---|---|---|---|---|---|---|---|---|---|
| Bãi cổng chính B | T2 07/12 | 6–9 giờ | 6 | 4 | 5 | 5,5 | Giữ | 9,2 | Thêm xe |
| Bãi cổng chính B | T5 10/12 | 6–9 giờ | 6 | 4 | 5 | 4,1 | Giữ | 8,9 | Thêm xe |
| Bãi cổng chính B | T4 09/12 | 6–9 giờ | 6 | 5 | 4 | 4,7 | Giữ | 8,7 | Thêm xe |
| Bãi cổng chính A | T5 10/12 | 15–18 giờ | 7 | 3 | 4 | 4,7 | Giữ | 6,0 | Giữ |
| Bãi cổng chính B | T6 11/12 | 6–9 giờ | 6 | 6 | 4 | 4,2 | Giữ | 8,5 | Thêm xe |
| Bãi cổng chính B | T3 08/12 | 6–9 giờ | 6 | 5 | 3 | 5,3 | Giữ | 9,0 | Thêm xe |
| Bãi cổng chính A | T4 09/12 | 15–18 giờ | 7 | 3 | 2 | 4,3 | Giữ | 4,6 | Giữ |
| Bãi cổng chính A | T6 11/12 | 18–21 giờ | 7 | 0 | 2 | 0,1 | Bớt xe | 0,2 | Bớt xe |
| Bãi cổng chính A | T2 07/12 | 15–18 giờ | 7 | 4 | 1 | 4,4 | Giữ | 4,7 | Giữ |
| Bãi cổng chính A | T2 07/12 | 18–21 giờ | 7 | 0 | 1 | 0,3 | Bớt xe | 0,5 | Bớt xe |
| Bãi cổng chính A | T3 08/12 | 15–18 giờ | 7 | 4 | 1 | 2,9 | Bớt xe | 6,0 | Giữ |
| Bãi cổng chính A | T4 09/12 | 18–21 giờ | 7 | 0 | 1 | 0,4 | Bớt xe | 0,8 | Bớt xe |
| Bãi cổng chính B | T5 10/12 | 15–18 giờ | 6 | 8 | 1 | 5,2 | Giữ | 5,7 | Giữ |
| Bãi cổng chính A | T6 11/12 | 15–18 giờ | 7 | 3 | 1 | 3,7 | Giữ | 5,2 | Giữ |
