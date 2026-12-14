# C5 (bản rút gọn). Kiểm tĩnh luật gợi ý thêm/bớt xe

Kế hoạch: `_bmad-output/planning-artifacts/research/mo-phong-va-du-bao-2026-12-14/sim-forecast-research.md`, mục B6 và C5. Bản rút gọn, theo thứ tự ưu tiên của phiên chính.

## Intent

Dự báo tốt hơn mốc theo MAPE (C2), nhưng người vận hành dùng nó qua luật FR-43: thêm xe, giữ hay bớt xe. Câu hỏi đúng là luật có gợi ý thêm xe ở nơi thật sự thiếu xe không. Đánh giá dự báo bằng quyết định, không chỉ bằng MAPE (Gammelli và cộng sự, 2021).

## Tasks

- `app/ml/eval/rule_check.py`: lệnh `uv run python -m app.ml.eval.rule_check [--seeds N] [--first-seed N] [--end YYYY-MM-DD] [--out tệp.md]`.
  - Áp đúng `app.ml.results.suggest` lên dự báo tuần kiểm thử. Số Xe mỗi bãi là số Xe có bãi nhà ở đó.
  - Đối chiếu với lượt mất mà trình sinh ghi (C1). Đếm số ô thiếu xe, số ô bỏ sót và lượt mất trong đó, số báo động thừa, tỉ lệ "bớt xe".
  - So hai nguồn dự báo cho cùng luật: học từ Chuyến đã phục vụ (như hôm nay) và học từ nhu cầu thật (phục vụ + mất).
- Kết quả: `_bmad-output/implementation-artifacts/c5-kiem-luat-goi-y.md`.

## AC

- Gợi ý trong bảng trùng `suggest` từng ô. Số ô Thêm + Giữ + Bớt bằng tổng số ô.
- Seed 20261214 khớp kế hoạch B6: 185/252 ô "bớt xe" (73%), năm sáng ngày thường ở Bãi cổng chính B bị bỏ sót.
- Không đổi dữ liệu sinh hay mô hình đang chạy: lệnh chỉ đọc.

## Verification

`uv run python -m app.ml.eval.rule_check --seeds 10`, 17 giây. Có 101 ô thiếu xe, chứa 241 lượt mất.

| Nguồn dự báo cho luật | Lượt mất được gợi ý thêm xe đúng chỗ | Ô bỏ sót | Báo động thừa | Tỉ lệ bớt xe |
|---|---|---|---|---|
| Học từ Chuyến đã phục vụ (hôm nay) | 12/241 | 93/101 | 164 | 75% |
| Học từ nhu cầu thật | 153/241 | 47/101 | 185 | 75% |

Đọc ra:
- Luật hôm nay gần như không thấy chỗ thiếu xe. Lý do: dự báo học từ số Chuyến, mà số Chuyến đã bị số xe cắt.
- Ghi được lượt mất thì cùng luật bắt được 63% số lượt mất. Đây là lý do nên ghi sự kiện "mở ứng dụng, không có xe" (C1, mục Hoãn). Đổi lại, báo động thừa tăng từ 164 lên 185 ô.
- 86/88 lượt còn bỏ sót nằm ở Cơ sở A và B. Người thuê ở đó chủ yếu đi liên cơ sở, nhưng luật đếm cả scooter điện, loại không được đi liên cơ sở (5/13 Xe ở hai bãi đó). Luật nên chỉ đếm Xe đi được chuyến cần đi.
- Luật gợi ý bớt xe ở 3/4 số ô, phần lớn là ô dự báo làm tròn về 0. Tính riêng ô dự báo từ 1 lượt, tỉ lệ vẫn là 57%. Ngưỡng "số Xe từ gấp đôi dự báo" nên xem lại cùng nhóm vận hành.
- Có 133/164 báo động thừa mà số Chuyến phục vụ vượt số Xe của bãi. Nghĩa là Xe quay vòng trong khung, hoặc người thuê lấy Xe ở bãi khác cùng Cơ sở (giả định B2 của trình sinh).

Giới hạn: số Xe mỗi bãi lấy bằng số Xe có bãi nhà ở đó. Số này đúng cho khung đầu ngày vì trình sinh đưa Xe về bãi nhà mỗi đêm. Các khung sau nó cao hơn thật, và nó gồm cả Xe đang bảo trì. Ví dụ, Bãi cổng chính A lúc 18–21 giờ không phục vụ được lượt nào mà luật vẫn gợi ý "bớt xe" vì đếm 7 Xe.

Lượt review gộp (một agent đọc mã) xác nhận:
- biến thể "nhu cầu thật" không nhìn trước;
- định nghĩa thiếu xe, bỏ sót và báo động thừa nhất quán;
- số trong kết luận khớp bảng.

Đã sửa theo review:
- giải thích phần còn bỏ sót;
- ghi giới hạn của số Xe theo bãi nhà;
- tách tỉ lệ bớt xe ở ô có dự báo từ 1 lượt;
- đưa số liệu báo động thừa vào báo cáo;
- test dùng quan hệ thay vì số ghim, kiểm số phục vụ trùng giữa hai nguồn;
- bắt lỗi thiếu dữ liệu.

Test: `tests/test_ml_rule_check.py`.

## Hoãn

- Thí nghiệm đầy đủ:
  - cờ `strict_station` (chỉ lấy xe ở bãi đi);
  - điều xe đêm về số mục tiêu;
  - ba chính sách A/B/C với cùng luồng số ngẫu nhiên, 20 seed, kiểm định t ghép cặp cho hiệu số lượt mất.

  Bản rút gọn chỉ cho biết luật có thấy chỗ thiếu xe không. Bản đầy đủ mới cho biết chỉnh xe theo luật cứu được bao nhiêu lượt. Việc này cần khoảng 3 giờ và đổi hành vi trình sinh dưới cờ.
- Đổi ngưỡng "bớt xe" của FR-43 và chỉ đếm Xe đi được chuyến cần đi (bỏ scooter điện ở bãi liên cơ sở). Đây là quyết định sản phẩm, cần hỏi nhóm vận hành. Phiên này không tự đổi `suggest`.
