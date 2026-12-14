# Spec B0: Chuyến mẫu khớp trình sinh lịch sử và một tuần vận hành tin được

Theo việc B0 của `research/kpi-dashboard-research-2026-12-14.md` (mục 2 và bảng việc). Sửa `seed-trips` của story 5.9. Không thêm migration.

## Intent

Báo cáo, dự báo và danh sách Chuyến phải kể cùng một câu chuyện. Trước B0:

- `seed-trips` tự dựng 1.000 Chuyến theo nhịp giờ riêng, lệch hẳn `hist_trip`. Mô hình học khoảng 95 Chuyến mỗi ngày với đỉnh 16h. Báo cáo chỉ thấy khoảng 44 Chuyến mỗi ngày với đỉnh 12h.
- Các bảng `vehicle_status_history`, `damage_report`, `vehicle_command`, `reservation` rỗng.
- Mọi Chuyến mẫu đều "chưa tính điểm".

Nên dải "Cần làm" rỗng, ô "Không cho thuê" báo 0, và dự báo trông như hỏng.

Sau B0, một lệnh dựng đủ 63 ngày Chuyến từ `history.generate`, cộng một tuần vận hành có các tình huống mà màn quản trị cần cho thấy.

## Tasks

- [x] `app/seed/history.py`: cờ `demo` thêm nhóm "tan lớp ở tòa N1".
  - Gồm 14 Người thuê lấy xe ở Bãi tòa N1 lúc 16–17 giờ, các ngày thường, với xác suất 0,9.
  - Họ chỉ lấy xe đang ở N1 (`strict`), không có thì mất lượt.
  - Nhóm chạy trên luồng số riêng `demo_rng = default_rng([seed, 2])`.
  - Tắt cờ thì dữ liệu cũ giữ nguyên, có test dấu vân tay: ml 6049 Chuyến `af46a7253f70aeca`, report 1091 Chuyến `2c4bbf470e2e3193`.
- [x] `app/seed/marks.py`: khóa mẫu `5eed5eed…` (uuid5 tất định) cho mọi dòng mẫu không phải `trip`, để xóa và ghi lại mà không cần thêm cột.
- [x] `app/seed/trips.py` viết lại:
  - Chuyến lấy từ `history.generate("ml", seed, end, demo)`, trong cửa sổ `--days` (mặc định 63).
  - Cước tính bằng `compute_fare` theo Bảng giá có hiệu lực.
  - Sổ cái Ví ghi bằng `wallet.apply_txn` theo đúng thứ tự thời gian:
    - nạp lúc mở khóa khi ví thiếu;
    - trừ Cước lúc trả xe;
    - hoàn tiền lúc quyết khiếu nại.
  - Sự kiện lái của trình sinh ghi vào `driving_event`. Điểm lái tính bằng `driving.compute_score` với trọng số hiện hành, chép trọng số lên Chuyến như `trips.scoring.on_trip_end`.
  - Bản tin dọc tuyến lấy từ `sim_routes`.
  - Mỗi Người thuê của lịch sử có một tài khoản mẫu, ngày đăng ký trước Chuyến đầu tiên.
  - Chạy lại cùng tham số thì không đổi gì. Tham số khác thì báo `SeedConflict`.
  - `--reset` gọi `wipe`: xóa Chuyến `is_seed`, mọi thứ gắn vào chúng và dòng có khóa mẫu, kể cả dữ liệu của lệnh cũ trước B0, rồi tính lại Ví.
- [x] `app/seed/ops_week.py`: lập kế hoạch thuần `plan(history, window_start, now, key)`, ghi CSDL bằng `write`.
  - Chuyến hôm nay: chép cùng giờ của cùng thứ tuần trước, đến lúc chạy lệnh.
  - Lịch sử trạng thái:
    - đi, đỗ, đặt giữ;
    - bảo trì theo hỏng hóc của trình sinh;
    - 6 đợt pin yếu và 4 đợt mất kết nối ban ngày.
  - Tình huống gài sẵn, mỗi tình huống một Xe:
    - một Xe bảo trì hơn hai ngày, kèm phiếu nặng đang xử lý đã quá hạn 48 giờ;
    - hai Xe nằm không quá 48 giờ, ở Cơ sở A và B;
    - một Xe pin yếu và một Xe mất kết nối lúc này;
    - một Xe mở khóa hỏng 3 trong 5 lần trong 24 giờ.
  - Báo hỏng:
    - phiếu đã xong theo hỏng hóc của trình sinh;
    - một phiếu chưa ai nhận đã 27 giờ;
    - một phiếu mới, trên Xe khác.
  - Lệnh xe trong 7 ngày, kèm 4 lần hỏng lẻ tẻ.
  - Đặt giữ: 18% số Chuyến, thêm 7 lượt hết hạn và 4 lượt hủy.
  - Đánh giá và cờ vi phạm: cờ cũ hơn một ngày đã có người xét, luôn còn ít nhất 2 cờ chờ trong ngày cuối.
  - Khiếu nại, trên luồng số riêng:
    - khoảng 1% số Chuyến, 6 loại;
    - phần lớn đã có Quản trị viên quyết;
    - một khiếu nại chờ đã 5 ngày.
  - Xe đỗ ở bãi cuối của Chuyến hôm nay, không thì ở bãi nhà. Pin và lần nghe cuối khớp tình huống. Trạng thái do `recompute_status` suy ra (AD-7).
- [x] `app/cli.py`:
  - `seed-history --demo`;
  - `seed-trips --seed --days --end --demo --reset`, bỏ `--count`;
  - cảnh báo khi `hist_*` không cùng lần sinh.
- [x] README backend: mục "Bộ dữ liệu demo".

## AC

1. Cùng seed và ngày kết thúc: số Chuyến mẫu bằng số Chuyến của trình sinh trong cửa sổ, cộng Chuyến chép hôm nay, trừ Chuyến bỏ cho tình huống. Mọi Chuyến đã đóng có Bảng giá đúng Loại xe và nhóm giá của Người thuê, Cước bằng `compute_fare` như màn khiếu nại tính lại. Mọi giao dịch trừ Cước có `created_at` bằng lúc trả xe. Không giao dịch nào sinh nợ. Trên CSDL nháp: 6.431/6.431 Chuyến khớp.
2. Mọi Chuyến mẫu có Điểm lái và `score_weights` bằng trọng số hiện hành. Chuyến không có sự kiện lái được 100 điểm.
3. Chạy lại lần hai: không đổi dòng nào. Seed khác: `SeedConflict`. `--reset` ghi lại, Ví khớp sổ cái.
4. Tab Vận hành, kỳ 7 ngày:
   - không cho thuê ≥ 3 Xe, lâu nhất trên 24 giờ;
   - hai Xe gài sẵn trong danh sách nằm không ≥ 48 giờ;
   - Xe gài sẵn có 3 lần mở khóa hỏng.
5. Dải giám sát (5-7) có:
   - phiếu nặng quá hạn trên Xe bảo trì;
   - phiếu chưa nhận quá hạn;
   - ≥ 2 cờ vi phạm chờ xét.
6. Tab Doanh thu có:
   - hoàn tiền qua sổ cái, tỉ lệ dưới 5%;
   - ít nhất 1 khiếu nại chờ cũ hơn 4 ngày.
7. Không có `--demo` thì `generate()` ra đúng dữ liệu cũ, kiểm bằng dấu vân tay. Có `--demo` thì cao điểm 16 giờ ngày thường ở N1 đông hơn hẳn.

## Verification

- `uv run pytest -q tests/test_seed_trips.py tests/test_ml_history.py`: 16 test, trong đó 6 test của `seed-trips` chạy trên CSDL tạm. Cả bộ backend chạy xanh trước khi commit.
- CSDL nháp `ml_scratch_b0`, ngày 14/12/2026 lúc 21h:
  - Lệnh chạy: `seed-catalog`, `seed-accounts`, `seed-history --demo`, `seed-trips --demo --reset`. Chạy lại lần hai báo "không đổi gì".
  - Kết quả ghi:
    - 6.431 Chuyến, đã bỏ 28 Chuyến cho tình huống gài sẵn và Chuyến chồng nhau;
    - 223.528 bản tin;
    - 8.470 sự kiện lái;
    - 59 khiếu nại;
    - 150 Báo hỏng;
    - 1.369 lệnh xe;
    - 122 Đặt giữ;
    - 13.362 dòng lịch sử trạng thái.
  - Báo cáo kỳ 07–13/12:
    - 683 Chuyến, đỉnh 16h;
    - không cho thuê 4/50, lâu nhất N-28 bảo trì 52 giờ;
    - 4 Xe nằm không;
    - N-06 mở khóa hỏng 3/5;
    - doanh thu sau hoàn 4,95 triệu, 1 khiếu nại chờ 5 ngày;
    - dải giám sát có 2 việc quá hạn: phiếu nặng của N-28 và phiếu chưa nhận của B-04.
  - Sau khi chạy lại dự báo (`POST /staff/forecasts/runs`): Bãi tòa N1 thiếu 10–11 xe khung 15–18h các ngày thường.
- Ảnh chụp ở `shots/b0-seed/`:
  - `tong-quan.png`: dải giám sát và hàng việc;
  - `van-hanh.png`;
  - `doanh-thu.png`;
  - `chuyen-diem-lai.png`;
  - `nguoi-thue-diem-lai.png`: ngày đăng ký trước Chuyến đầu.
- Một lượt review gộp mã và độ tin của dữ liệu. Đã sửa:
  - `--reset` chỉ xóa bản tin mang đúng dấu của lệnh cũ, không xóa bản tin thật. Có test.
  - Đợt pin yếu, Đặt giữ, lệnh hỏng "ban ngày" tính theo giờ Việt Nam khi `now` ở UTC.
  - Bỏ Chuyến chồng nhau của cùng Người thuê hay cùng Xe (trình sinh không cấm). Không giao dịch nào sinh nợ.
  - Kiểm `--days` từ 2, `--end` tối đa 3 ngày trước. Cửa sổ ngắn không còn lỗi chỉ số.
  - Lịch sử trạng thái mang trạng thái thật lúc đầu cửa sổ.
  - Chỉ ghi Xe của danh mục mẫu.
  - `recompute_status` chạy theo `now` của kế hoạch.
  - Xe đang bảo trì thật (N-36 nạp sẵn) không bị chọn cho tình huống.
  - Cờ vi phạm chưa tới giờ xét thì còn chờ.
  - Lọc khóa mẫu bằng khoảng khóa, dùng chỉ mục.
  - Một lớp `CatalogMissing`.

## Hoãn

- Phút hết xe theo kỳ (V1) cần bảng `station_snapshot` (B2). Hiện cảnh N1 hết xe chỉ thấy ở dữ liệu Chuyến, ở dự báo và lúc xem trực tiếp vào 16–17 giờ ngày thường. K2 chỉ đo đợt đang diễn ra.
- `trip.start_station_id` (B1) chưa có. Báo cáo theo bãi vẫn gán Chuyến theo bãi hiện tại của Xe.
- Số Xe nằm không phụ thuộc ngày chạy. Sau cuối tuần có thể hơn 2, vì vài Xe ở Cơ sở A, B ít khách thật sự nằm không.
- "3 trong 5" đúng lúc chạy lệnh. Để lâu, cửa sổ 24 giờ trôi đi.
- Tab Doanh thu làm tròn tỉ lệ hoàn 0,28% thành "0%". Đây là chuyện định dạng của giao diện, giao lại người làm UI.
- Tài khoản mẫu của lệnh cũ trước B0 (`sv.mauNN`, `gv.mauNN`) còn lại sau `--reset`, ví về 0. Người thuê mẫu có cả giao dịch thật thì `balance_after` của giao dịch thật không tính lại.
- Một lượt Đặt giữ có thể bắt đầu trong vài phút cuối của một đợt bảo trì lịch sử. Hiếm, không ảnh hưởng số báo cáo.
- Điểm lái của Người thuê hung hăng đi quãng dài có thể xuống gần 0. Đây là công thức `compute_score` hiện hành (trừ theo số lần, không chia theo km), không sửa ở đây.
