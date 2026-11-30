---
title: 'Đợt F (story 14.5 + 14.6): nhịp 0 tới 4 của trang mở đầu điện ảnh'
type: 'feature'
created: '2026-11-30'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-14-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/audit-landing-2026-11-30.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nhịp 0 tới 4 (story 14.5, 14.6) đã được dựng trong các vòng sửa 29–30/11 theo audit, ngoài quy trình: hai story vẫn ghi backlog, chưa có spec, chưa qua review. Còn thiếu hai chi tiết trong tiêu chí: nút "Bỏ qua, chọn sau" ở màn ước tính, và dòng "0,5 km theo đường app vẽ · 2 phút tính thật · Điểm lái 92" ở màn kết thúc chuyến.

**Approach:** Ghi nhận bản đang chạy làm kết quả của đợt F (người làm đồ án duyệt trạng thái hiện tại ngày 30/11), ánh xạ từng tiêu chí với bản chạy và với các quyết định của người làm đồ án đã thay tiêu chí cũ, vá hai chi tiết thiếu trên điện thoại nổi HTML, rồi review và đóng hai story.

Quyết định của người làm đồ án thay tiêu chí cũ (không phải phần thiếu):
- Nhịp 3: ngôi thứ ba chéo sau thay góc ghi đông 24 mm (chọn 29/11); không có giá kẹp điện thoại (CAD gốc không có, bỏ 29/11); điện thoại nổi không tay.
- Cước giữa chuyến 3.300đ lúc 01:12 · 0,3 km theo công thức backend, thay 2.900đ (chọn 30/11).
- Chữ theo bảng "Chữ đã chốt" 30/11 (nhịp 0 câu phụ mới; nhịp 1 "Xe nào hiện cũng đi được", 2a "Không quét được thì nhập mã", 4 "Khỏi dắt xe về bãi cũ"); tiêu đề không dấu chấm cuối.
- Nhãn số xe nhịp 0 lấy số thật từ API ("Còn 34 xe ở Cơ sở N"), không gõ cứng 26.
- Điện thoại nổi dựng bằng HTML đè trên cảnh; không thanh tiến trình góc dưới; bỏ vệt GPS và ghim P nổi 3D (bác 30/11).

</frozen-after-approval>

## Implementation Notes

Ánh xạ tiêu chí với bản chạy (commit 0895251 → 516102b):

| Tiêu chí | Bản chạy |
| --- | --- |
| 14.5 nhịp 0: máy đứng yên, đẩy vào màn điện thoại xuyên mặt kính; chữ, nhãn số xe, hai nút | `rig.ts` hold 0 và đoạn 0 → 1 (đợt E); `Overlay.tsx` khối 0; nhãn từ `usePublicMap`; màn điện thoại 3D bù ACES (`uiColor.ts`) |
| 14.5 cú chuyển 0 → 1: bản đồ phẳng dựng thành Cơ sở N, chữ trên màn nét | `Phone.tsx` (màn dùng ảnh bản đồ thật `phone-map.webp` + mặt bằng cùng hình học), `anim.ts` |
| 14.5 nhịp 1: ngang mắt, thẻ "24 km · pin 82%" | Thẻ xe trên điện thoại nổi (`PhoneHud.tsx` màn card) + thẻ pin số thật trên scooter (`Overlay.tsx` `.batt`), xe pin yếu mờ đi (`LowBatteryScooter`) |
| 14.5 nhịp 2a: khung quét khớp QR, điện thoại bay vào không tay | Máy nhìn nhãn `qr_label` (`rig.ts` hold 2a); màn scan → code → unlocked; đèn sàn và chốt khóa (`story.ts` `unlockedAt`, `lockLift`) |
| 14.5 nhịp 2b: thẻ ước tính 3.500đ · 0,5 km · 2 phút, nút "Bỏ qua, chọn sau" | Màn estimate có tuyến vẽ dần cùng dải trên mặt đất; **thêm nút "Bỏ qua, chọn sau"** |
| 14.6 nhịp 3: số đếm theo cuộn, trần tốc độ, chữ nhịp 3 | Màn trip đếm theo `tripNumbers` (công thức `pricing.py`), `TRIP_RATE` trần tốc độ (`progress.ts`) |
| 14.6 nhịp 4: góc cao sau lưng xe, ô sáng bạc hà, khung bốn góc, thẻ cước chốt | Hold 4; `BayGlow.tsx`; màn photo (khung ngắm trong suốt trên xe) → ended; **thêm dòng "0,5 km theo đường app vẽ · 2 phút tính thật · Điểm lái 92"** |
| Review giám đốc thẩm mỹ | Chạy ở step-oneshot trên ảnh chụp 1440 và 390 |

Vá trong đợt:
- `web/src/copy/landing.ts` -- thêm `estimateSkip: "Bỏ qua, chọn sau"`, `endDetail: "0,5 km theo đường app vẽ · 2 phút tính thật · Điểm lái 92"`.
- `web/src/routes/landing/PhoneHud.tsx`, `hud.css` -- nút chữ "Bỏ qua, chọn sau" dưới thẻ ước tính (kiểu `button-text`: chữ gạch chân); dòng chi tiết trên màn kết thúc, trên dòng bãi lấy → bãi trả.

- Sau review: đổi tên lớp trong điện thoại nổi (`hud-batt`, `hud-bar`) vì trùng `.batt`, `.bar` của trang; công thức đầu chuyến chỉ ghi phí mở khóa; dọn vật liệu sao riêng khi rời trang; màn nhập mã giữ khung quét mờ phía sau; nhãn mono 16px chữ phụ; bỏ nghiêng, `will-change`, `drop-shadow` khi máy đứng ở nhịp (chữ nét); khung ngắm ôm cả xe, một câu hướng dẫn; dấu kiểm màn kết thúc nền mực; đèn sàn bạc hà hạ cường độ để không cháy trắng; thẻ pin xe yếu thành thẻ trắng viền đỏ; tiêu đề 2a không tách cụm; khổ dọc đỉnh điện thoại chụp ảnh dưới vùng chữ, tiêu đề cách thanh trên 20px.

## Review Triage Log

Hai lớp chạy song song bằng agent Opus: Blind Hunter (B, 16 mục) trên diff `1a133aa..` của `web/src`; giám đốc thẩm mỹ (T, 18 mục) trên 28 ảnh chụp 1440 và 390. Bỏ qua Edge Case Hunter và Verification Gap: đợt này chủ yếu ghi nhận bản đã chạy và vá giao diện, đường dữ liệu mới (bảng nhịp 6, thẻ pin) đã có test đơn vị và e2e.

| Mục | Verdict | Hướng | Bằng chứng |
| --- | --- | --- | --- |
| B1 `.batt` trùng lớp, icon pin trên thanh trạng thái ẩn | high | patch | Ảnh u0.16 không có icon pin; đổi `hud-batt` |
| B2 `.bar` trùng lớp, vạch pin 82% ẩn | high | patch | Ảnh thẻ xe không có vạch pin; đổi `hud-bar` |
| B3 giá chuyến mẫu viết cứng nhiều nơi | medium | patch một phần + defer | Thêm test `tripNumbers(1)` khớp `estimateFare`, `endFormula`; nối câu phụ và `SCOOTER_TARIFF` với API để sau |
| B4 bảng nhịp 6 không có trạng thái tải/lỗi | medium | defer | API công khai lỗi thì bảng ẩn hẳn, không sai số |
| B5 trang tĩnh không có bảng bãi, bảng giá | medium | defer | Trang tĩnh ngoài phạm vi 14.5/14.6 (thuộc 14.8) |
| B6 thẻ pin gắn số theo thứ tự, `?? 0` | low/medium | patch một phần | Bỏ xe không rõ pin thay vì hiện 0%; gắn số theo từng xe để sau |
| B7 khớp bãi theo tên | medium | defer | Đúng; tên bãi là dữ liệu seed cố định, đổi sang id sau buổi trình |
| B8 ba cách đếm số xe | medium | defer | Lệch tối đa 1 xe (N-05); hợp nhất sau |
| B9 bãi hết xe chỉ báo bằng màu | medium | patch | Thêm chữ "Hết xe" và đơn vị đọc cho trình đọc màn hình |
| B10 rò vật liệu GPU | medium | patch | Dọn vật liệu dải đèn, nhãn QR, xe pin yếu |
| B11 `LowBatteryScooter` không báo lỗi tải | low | reject | Mất xe pin yếu không làm hỏng trang; mô hình dùng chung với đàn xe đã báo lỗi |
| B12 mốc số rời rạc ngoài `story.ts` | medium | defer | Đúng; gom về `beats`/`story` sau buổi trình |
| B13 công thức "+ 0đ (0 phút)" đầu chuyến | low | patch | Chỉ ghi phí mở khóa khi chưa đi |
| B14 chú thích cũ sai | low | patch | Sửa chú thích 2a, 2b, `PHONE_TEXT` |
| B15 thiếu test hàm thuần mới | medium | defer | Thêm test `smoothRoute`, `chase3Params`, `photoShift` sau |
| B16 bảng nhịp 6 khổ dọc cuộn lồng | low | patch | `overscroll-behavior: contain` |
| T1 khung ngắm đè câu phụ khổ dọc | high | patch | Đỉnh máy dưới 40% chiều cao khung |
| T2 đĩa đỏ "14" | high | patch | Thẻ trắng viền đỏ, cùng kiểu thẻ pin khác |
| T3 bồn cỏ sau tiêu đề nhịp 3 | medium | defer | Cần chỉnh khung máy nhịp 3, rủi ro lệch các mốc khác |
| T4 dải tuyến 2b thành mảng bạc hà | medium | patch | Thu bề ngang dải N-05 (px 2,5, tối thiểu 0,32 m) |
| T5 màn nhập mã đen trơn | medium | patch | Khung quét mờ 0,35 phía sau |
| T6 nhãn mono dưới 11px | medium | patch | 16px, màu chữ phụ |
| T7 tiêu đề 2a tách cụm | medium | patch | Khoảng trắng không ngắt trong cụm |
| T8 chữ điện thoại mềm | medium | patch | Bỏ nghiêng khi đứng, bỏ `will-change` và `drop-shadow` |
| T9 câu phụ khổ dọc đè cảnh | medium | defer | Màn mờ khổ dọc chỉnh chung ở 14.8 |
| T10 xe khuất ở khổ dọc nhịp 2b, 3 | medium | defer | Khung máy khổ dọc làm ở 14.8 |
| T11 xe chạm mép dưới nhịp 3 (1440) | low | defer | Chỉnh khung máy nhịp 3 cùng T3 |
| T12 đèn sàn không đổi màu | medium | patch | Đèn có đổi (đo `d1ffca`) nhưng cường độ 3 cháy trắng; hạ còn 1,1 khi bạc hà |
| T13 khung ngắm cắt bánh sau, hai câu hướng dẫn | low | patch | Khung rộng hơn, chip vào dải dưới, một câu |
| T14 màn kết thúc ngắt cụm, ba chỗ bạc hà | low | patch | Hai dòng chi tiết; dấu kiểm nền mực |
| T15 mảnh "Vă" ló ra trái thẻ xe | low | defer | Nằm trong ảnh bản đồ chụp sẵn; chụp lại bỏ nhãn đường ở vùng dưới |
| T16 lưỡi liềm quanh chấm xe màn nhịp 0 | low | defer | Vòng sóng của ghim N-05 vẽ trên canvas; chỉnh hình ghim sau |
| T17 nhịp 0: chữ nhỏ trên màn 3D, nút "Đăng nhập" trần, đường nối nền khổ dọc | medium | defer | Màn 3D nhịp 0 cần vẽ lại bố cục chữ to; thanh viên thuốc nhịp 0 và khung khổ dọc ở 14.8 |
| T18 tiêu đề khổ dọc sát thanh trên | low | patch | Thêm 20px |
