---
title: "Đề xuất sửa tài liệu sau bước UX – Hệ thống chia sẻ xe hai bánh UEH"
created: 2026-11-28
status: chờ duyệt ở cổng 1
kind: đề xuất thay đổi (correct-course)
---

# Đề xuất sửa tài liệu sau bước UX

Tệp này **chỉ là đề xuất**. Chưa có tài liệu nguồn nào bị sửa. Người làm đồ án duyệt ở cổng 1; duyệt xong mới áp theo thứ tự ở mục 4.

**Nguồn quyết định:**
- `ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo4/sitemap.md`, mục 5 (QĐ1–QĐ10), mục 6 (17 chỗ lệch) và mục 7;
- `.memlog.md` từ 27/11;
- `gate1-ux-open.md`, nhóm D;
- `.working/redo4/dashboard-audit.md`, mục 4 và mục 6;
- `DESIGN.md`, `EXPERIENCE.md`.

**Cách đánh dấu mức sửa:**
- **B** (bắt buộc): tài liệu đang nói khác quyết định đã chốt, khác giao diện đã duyệt, hoặc mâu thuẫn với tài liệu khác. Gồm cả các chỗ một quyết định đã ghi rõ "cần sửa tài liệu".
- **B·FR** (bắt buộc nếu duyệt FR mới): chỉ phải sửa khi FR mới tương ứng được duyệt.
- **T** (tùy chọn): không ai sai, chỉ làm rõ hoặc bổ sung. Bỏ qua thì không có chỗ lệch.

---

## 1. Tóm tắt

### 1.1 Con số trước và sau

Có ba phương án cho bốn FR mới (lý do ở mục 2):
- **Phương án A (khuyến nghị):** thêm FR-53, FR-54, FR-55; Trình giả lập ghi là công cụ demo, ngoài danh sách yêu cầu.
- **Phương án B:** thêm cả bốn FR, gồm FR-56 cho Trình giả lập.
- **Phương án C:** không thêm FR nào.

| Hạng mục | Hiện tại | Phương án A | Phương án B | Phương án C |
| --- | --- | --- | --- | --- |
| FR | 52 | **55** (FR-53, 54, 55) | 56 (thêm FR-56) | 52 |
| NFR | 24 | 24 | 24 | 24 |
| Tổng yêu cầu nộp | 76 | 79 | 80 | 76 |
| Use case | 46 | 49 (UC47–UC49) | 50 (thêm UC50) | 46 |
| Sơ đồ hoạt động | 46 | 49 | 50 | 46 |
| Tác nhân (UC, DFD) | 9 | 9 | 9 | 9 |
| Tiến trình DFD (mọi mức) | 75, trong đó 62 nguyên thủy | 78 (thêm 5.6.4, 7.5, 9.4), 65 nguyên thủy | 79 (thêm 5.7), 66 nguyên thủy | 76 (chỉ thêm 5.6.4 cho QĐ5) |
| Tiến trình mức 1 | 9 | 9 (đổi tên tiến trình 7) | 9 | 9 |
| Kho | 17 | 18 (thêm D18 Cấu hình hệ thống; D12 Khiếu nại thành kho toàn cục) | 18 | 17 |
| Luồng trong 14 sơ đồ | 394 | 433 | 437 | khoảng 410 |
| Luồng sơ đồ ngữ cảnh | 43 | 48 | 50 | 45 |
| Số sơ đồ DFD | 14 | 14 | 14 | 14 |

Phương án C vẫn phải sửa các chỗ lệch không phụ thuộc FR mới (QĐ2, QĐ3, QĐ4, QĐ5, QĐ10, hỏi lại khi khóa xe). Phương án C có nghĩa là bốn màn mới (danh sách chuyến bên quản trị, theo dõi khiếu nại và báo hỏng, cấu hình, trình giả lập) phải bỏ khỏi giao diện, hoặc ghép vào FR cũ như mục 2 mô tả.

**Đã chạy thử DFD.** Tôi chép `model.py` và `check.py` sang thư mục tạm, áp đúng các sửa ở mục 3.4, rồi chạy `check.py` cho phương án A và B. Kết quả: **0 lỗi**, cân bằng cha–con đủ ở cả 14 sơ đồ, mọi kho có đọc và có ghi, phủ đủ FR-01 đến FR-55 (B: đến FR-56). Thêm phần tùy chọn của QĐ9 (đổi tên 8.5) cũng ra 0 lỗi. `check.py` cần sửa một dòng: đổi `range(1, 53)` để phủ được FR mới.

### 1.2 Số sửa theo tài liệu (phương án A)

Đếm theo số dòng trong bảng ở mục 3; một dòng có thể gồm vài câu hoặc vài luồng.

| Tài liệu | B | B·FR | T | Ghi chú |
| --- | --- | --- | --- | --- |
| PRD `prd.md` | 15 | 12 | 18 | |
| PRD `addendum.md` | 2 | 0 | 3 | |
| Bản nộp `docs/yeu-cau-he-thong.md` và doc "Yêu cầu FR và NFR" | 16 | 8 | 7 | |
| Use case: `uc-model.md`, `notes`, `act`, `uc` | 6 | 5 | 7 | 6 sơ đồ hoạt động vẽ lại bắt buộc, 3 sơ đồ mới, 4 sơ đồ chỉ sửa chữ (tùy chọn); 5 sơ đồ use case |
| DFD: `model.py`, `check.py`, `layout2.json` | 15 | 11 | 2 | |
| Doc "Quy trình vận hành" | 23 | 4 | 9 | |
| **Cộng** | **77** | **40** | **46** | |

Phương án C bỏ toàn bộ cột B·FR. Nhưng khi đó phải bỏ khỏi giao diện:
- màn QT-11, QT-12 (hoặc thêm một dòng sửa FR-47);
- màn NT-23 và QT-29.

### 1.3 Tài liệu và slide bị ảnh hưởng

- PRD và addendum (nguồn chuẩn, sửa trước).
- Bản nộp `docs/yeu-cau-he-thong.md`. Nguồn gốc của nó là doc spec https://claude.ai/artifact/DYALXt66wRMtxEjMn31kaB, nên doc này phải sửa cùng lúc cho hai bên khớp nhau.
- Bộ use case: `uc-model.md`, `notes/ucNN.json`, `act/*.act`, `uc/*.uc`. Các sơ đồ use case bị ảnh hưởng:
  - sơ đồ tổng quát p0;
  - các sơ đồ phân rã p1, p3, p7, p9;
  - p5, chỉ khi theo phương án B.
- DFD: `model.py`, `check.py`, `layout2.json`. Phải xuất lại ảnh của 11 trên 14 sơ đồ và sơ đồ ngữ cảnh.
- Doc "Quy trình vận hành": https://claude.ai/artifact/GSsYDvhXPbFtK11DVwBSuQ. Đã đọc toàn văn bản rev 11; tám quy trình QT1–QT8 đều có chỗ phải sửa.
- Slide đã nộp. Ở đây chỉ liệt kê, chưa sửa:
  - bộ use case https://claude.ai/artifact/SSWKnzmQDD479hYdGHC7o9 (62 slide);
  - bộ DFD https://claude.ai/artifact/JC3K9JJfUekV1j8623gXkW;
  - hai bộ sơ đồ ngữ cảnh https://claude.ai/artifact/W8yPu6NbuTJFffgRTAEnb9 và https://claude.ai/artifact/GeZRZq9bsGXoWjE8qWcjYD.

  Chi tiết từng bộ ở mục 4.
- Tài liệu UX: `sitemap.md` cần cập nhật cột FR/UC của NT-12, NT-23, QT-11, QT-29, QT-30 và cột vai trò của QT-19, QT-20, QT-21, sau khi áp xong. Việc này ngoài phạm vi tệp này nhưng ghi lại để không sót.

---

## 2. Bốn FR mới đề xuất

Theo luật đã duyệt, mỗi tính năng nằm gọn trong **đúng một FR**: ngưỡng, quyền xem và quyền riêng tư đều ghi trong dòng đó, không rải sang yêu cầu cũ. Nhờ vậy rút riêng được một FR mà không kéo theo yêu cầu khác. Số hiệu đặt tiếp theo FR-52 và ghi **(mới)**, đúng quy ước PRD §0. Mỗi FR cần người làm đồ án duyệt riêng (câu hỏi Q1–Q4 ở mục 5).

### 2.1 FR-53: danh sách và chi tiết Chuyến bên quản trị (QĐ6)

Đặt ở PRD §4.5 "Lịch sử chuyến và thông báo". Trong bản nộp, đặt ở mục "2. Nhân viên vận hành".

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-53 (mới) | Danh sách và chi tiết Chuyến bên quản trị. Nhân viên vận hành và Quản trị viên xem danh sách mọi Chuyến, lọc theo khoảng thời gian, Loại xe, Người thuê và Cờ vi phạm (chưa xét, đã xác nhận, đã bỏ). Chi tiết một Chuyến gồm lộ trình trên bản đồ, thời gian, quãng đường, đánh giá, Sự kiện lái và Điểm lái, Ảnh trả xe kèm kết quả AI, Ảnh đội mũ, Cờ vi phạm và kết quả xét cờ; xét cờ (xác nhận hoặc bỏ) làm ngay trong chi tiết. Chỉ Quản trị viên thấy Cước và tiền hoàn; Nhân viên vận hành không nhận hai trường này ở cả giao diện lẫn API. Danh sách và chi tiết chỉ để xem, không sửa được dữ liệu Chuyến | Dễ | Lọc "Cờ vi phạm chưa xét" thì ra đúng các Chuyến của kịch bản ảnh xe đổ nghiêng; mở một Chuyến đã đánh giá thì thấy đúng số sao và nhận xét; đăng nhập Nhân viên vận hành thì không có cột Cước, gọi API chi tiết Chuyến bằng token nhân viên thì không có trường Cước; đăng nhập Quản trị viên thì Cước khớp Giao dịch trừ cước trong Ví của Người thuê |

- **(a) Lợi ích.** Ba yêu cầu đang nộp đã ngầm cần màn này mà chưa yêu cầu nào mô tả nó:
  - kiểm chứng FR-15 ghi "Đánh giá hiện trong chi tiết Chuyến bên quản trị";
  - FR-47 cần nơi hiện Cờ vi phạm "bên quản trị";
  - kiểm chứng NFR-11 ghi "Mở danh sách 1.000 Chuyến mẫu".

  FR-53 lấp đúng chỗ phụ thuộc ngầm đó. Ngoài ra, chỉ ra được rõ ràng một ranh giới quyền (Nhân viên vận hành không thấy tiền) đúng nguyên tắc PRD §4.10. Giao diện cũng đã duyệt màn QT-11 và QT-12.
- **(b) Rủi ro trừ điểm và khối lượng.** Thấp. Đây là một truy vấn đọc kho Chuyến (D6), một bộ lọc và một lần ẩn trường theo vai trò. Khối lượng: khoảng 1 story (API danh sách và chi tiết, ẩn Cước theo vai trò, hai màn). Rủi ro chính là quên ẩn Cước ở API, nhưng NFR-09 đã bắt kiểm tra quyền ở API nên cách làm đã có sẵn.
- **(c) Không thêm FR.**
  - *Cách 1:* ghép "danh sách và chi tiết Chuyến" vào FR-47. Hệ quả: rải tính năng sang một FR AI. Rút FR-47 thì mất luôn danh sách Chuyến, kéo theo kiểm chứng của FR-15 và NFR-11 không còn chỗ dựa.
  - *Cách 2:* giữ màn trên giao diện mà không ghi FR. Hệ quả: kiểm chứng FR-15 và NFR-11 trỏ vào một thứ không có trong danh sách yêu cầu, và quy tắc "Nhân viên vận hành không thấy Cước" không nằm ở đâu.
- **(d) Khuyến nghị: thêm.**

### 2.2 FR-54: Người thuê theo dõi khiếu nại Cước và Báo hỏng của mình (QĐ8)

Đặt ở PRD §4.5. Trong bản nộp, đặt ở bảng "FR – Ví và hỗ trợ".

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-54 (mới) | Người thuê theo dõi khiếu nại Cước và Báo hỏng của mình. Một danh sách gồm các khiếu nại Cước (chờ xử lý; đã chấp nhận kèm số tiền hoàn; đã từ chối) và các phiếu Báo hỏng (mới, đang xử lý, đã xong) do chính Người thuê gửi, mới nhất trước. Mở một mục thì xem lại nội dung đã gửi và kết quả. Người thuê không thấy loại, mức độ hay tóm tắt do AI gợi ý, ghi chú nội bộ và tên người xử lý; chỉ xem được mục của chính mình | Dễ | Gửi một khiếu nại và một Báo hỏng: cả hai hiện ngay, trạng thái "chờ xử lý" và "mới"; Quản trị viên chấp nhận hoàn 1.600đ và Nhân viên vận hành đóng phiếu thì hai mục đổi thành "đã chấp nhận · hoàn 1.600đ" và "đã xong"; không mục nào hiện loại hay mức AI gợi ý; đổi ID trong API sang mục của Người thuê khác thì bị từ chối |

- **(a) Lợi ích.** Khép vòng cho người thuê. Hiện nay người thuê gửi khiếu nại (FR-21) và Báo hỏng (FR-19) xong thì chỉ biết kết quả qua thông báo. Màn này cho thấy việc đang ở đâu, đúng như hành trình UJ-3 trong `EXPERIENCE.md`: khiếu nại của Minh "hiện trong mục Khiếu nại và báo hỏng" rồi chuyển sang "đã chấp nhận". Dữ liệu đã có sẵn trong kho Khiếu nại (D12) và Báo hỏng (D8).
- **(b) Rủi ro trừ điểm và khối lượng.** Thấp. Đây là hai truy vấn đọc theo người thuê và một màn danh sách; cả hai trạng thái đều do FR-26 và FR-34 ghi sẵn. Khối lượng khoảng nửa story. Rủi ro nhỏ: lộ kết quả AI cho người thuê (đã chặn bằng câu "không thấy loại, mức độ AI gợi ý" ngay trong dòng FR).
- **(c) Không thêm FR.**
  - *Cách 1:* chỉ dựa vào thông báo (FR-20 có loại "kết quả khiếu nại cước" và "Báo hỏng đã xử lý"), bỏ màn NT-23 và mục menu "Khiếu nại và báo hỏng". Hệ quả: người thuê không biết việc đang chờ hay đã có người nhận; UJ-3 trong `EXPERIENCE.md` phải bỏ hai câu.
  - *Cách 2:* ghép vào FR-19 và FR-21. Hệ quả: rải sang hai yêu cầu cũ, trái luật đã duyệt.
- **(d) Khuyến nghị: thêm.**

### 2.3 FR-55: cấu hình hệ thống cho Quản trị viên (QĐ8)

Đặt ở PRD §4.10. Tên mục đổi thành "Quản lý người dùng, nhật ký và cấu hình". Trong bản nộp, đặt ở bảng "FR – Quản trị viên".

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-55 (mới) | Cấu hình hệ thống. Quản trị viên xem và sửa trên một màn các giá trị sau: thời hạn mã OTP; thời gian Đặt giữ; thời gian Khóa đăng nhập tạm thời; mốc mất kết nối (Xe đang đỗ, Xe đang chạy); trọng số Điểm lái; tốc độ giới hạn theo Loại xe. Các con số ghi trong yêu cầu khác (10 phút, 15 phút, 1 phút, trọng số 8/5/10/20) là giá trị mặc định. Mỗi giá trị có miền hợp lệ; ngoài miền thì không lưu và báo ngay tại ô sai. Giá trị mới áp dụng từ lần tính kế tiếp, không tính lại dữ liệu cũ. Mỗi lần sửa ghi nhật ký thao tác kèm giá trị cũ và mới. Chỉ Quản trị viên xem và sửa được, kiểm tra cả ở API | Vừa | Đổi thời gian Đặt giữ từ 10 xuống 2 phút: lượt giữ mới tự hủy sau 2 phút; đổi trọng số phanh gấp từ 8 lên 10: Chuyến mới có 1 lần phanh gấp được 90 điểm, Chuyến cũ giữ 92 điểm; nhập trọng số âm thì bị từ chối; nhật ký thao tác hiện đúng giá trị cũ và mới; token Nhân viên vận hành gọi API cấu hình thì bị từ chối (403) |

- **(a) Lợi ích.**
  - PRD §4 ("Cách đọc bảng"), FR-52 và bản nộp ("Giả định triển khai") đều đã hứa các mốc thời gian và trọng số là "giá trị cấu hình", "khi demo dùng giá trị rút gọn", nhưng chưa yêu cầu nào nói ai đổi và đổi ở đâu.
  - Màn Cấu hình cho phép rút gọn mốc ngay trước mặt giảng viên, thay vì sửa mã rồi khởi động lại. Ví dụ: demo FR-08 (đặt giữ 10 phút) và FR-27 (mất kết nối 15 phút) trong vài phút.
  - Đây là chức năng quản trị tự nhiên của một hệ thống thông tin.
- **(b) Rủi ro trừ điểm và khối lượng.** Vừa, nên xếp độ khó Vừa.
  - Mỗi giá trị trong danh sách phải thật sự được đọc từ cấu hình ở đúng mô-đun dùng nó: đăng ký, đặt giữ, đăng nhập, cảnh báo, Điểm lái. Sót một giá trị thì giảng viên chọn đúng giá trị đó là trượt.
  - Vì vậy danh sách để **đóng, 6 nhóm**, cố ý không gồm ngưỡng pin 20% (đang là số cố định trong FR-10 và FR-27) và các ngưỡng KPI giả định của dashboard (xem câu Q5).
  - Khối lượng khoảng 1 story: bảng cấu hình, một màn, đọc giá trị ở 5 chỗ, ghi nhật ký. Cần làm sớm (bước 1 của §8.1) để các story sau đọc cấu hình ngay từ đầu.
- **(c) Không thêm FR.** Giá trị để trong tệp cấu hình (biến môi trường của docker-compose), bỏ màn QT-29. Hệ quả:
  - không có chỗ lệch tài liệu;
  - muốn đổi mốc khi demo thì phải sửa tệp rồi khởi động lại;
  - lời hứa "giá trị cấu hình" chỉ đúng ở mức kỹ thuật;
  - audit dashboard (mục 6) cũng đã xét và nghiêng về hướng này.

  Phương án lai, giữ màn Cấu hình chỉ để xem, vẫn là một tính năng không có FR, nên không khuyến nghị.
- **(d) Khuyến nghị: thêm, với danh sách đóng 6 nhóm như trên.**

### 2.4 FR-56: điều khiển Trình giả lập (QĐ8)

Nếu thêm thì đặt ở PRD §4.12 "Tích hợp thiết bị IoT". Trong bản nộp, đặt ở bảng "FR – Tích hợp IoT".

| ID | Yêu cầu | Độ khó | Kiểm chứng |
| --- | --- | --- | --- |
| FR-56 (mới) | Điều khiển Trình giả lập (công cụ demo). Quản trị viên chọn một Xe giả lập và chạy một kịch bản: chạy theo tuyến, tụt pin, phanh gấp, tăng tốc gấp, mất kết nối, đổ xe, di chuyển khi không có Chuyến. Trình giả lập gửi dữ liệu qua đúng API của FR-39 như Xe thật. Màn này không ghi thẳng vào CSDL, chỉ ra lệnh cho Trình giả lập; chỉ Quản trị viên dùng được; tự ẩn khi hệ thống chạy với Xe thật | Vừa | Chạy kịch bản "đổ xe" cho một Xe: trong ≤ 1 phút có Cảnh báo kèm mức độ; chạy "mất kết nối" cho một Xe đang chạy: sau 1 phút có Cảnh báo mất kết nối; tài khoản Nhân viên vận hành không mở được màn này |

- **(a) Lợi ích.** Có màn bấm được để tạo tình huống demo cho FR-27, FR-44, FR-52 ngay trên web quản trị, và màn nhìn ấn tượng hơn khi bảo vệ.
- **(b) Rủi ro trừ điểm và khối lượng.**
  - Phần lõi (các kịch bản) đã phải làm cho FR-44, FR-49, FR-51, FR-52 (addendum, mục Trình giả lập), nên khối lượng thêm chỉ là màn điều khiển và kênh lệnh tới Trình giả lập, khoảng 1 story.
  - Rủi ro điểm nằm ở chỗ khác. Về mô hình, Trình giả lập đóng vai Thiết bị IoT, tức là **tác nhân ngoài** của hệ thống. Đưa việc điều khiển nó vào danh sách yêu cầu sẽ:
    - (1) sinh luồng DFD "Quản trị viên → hệ thống → Thiết bị IoT: kịch bản giả lập", tức là hệ thống ra lệnh cho xe "giả vờ đổ", điều không có ở xe thật;
    - (2) mở câu hỏi "khi gắn xe thật thì yêu cầu này đi đâu".

    Một yêu cầu chỉ đúng trong môn học là chỗ dễ bị hỏi vặn.
- **(c) Không thêm FR.** Ghi màn này là **công cụ demo của Trình giả lập, ngoài danh sách yêu cầu**: một câu ở PRD §4.12 (Ghi chú), addendum (mục Trình giả lập) và bản nộp (Giả định triển khai). Hệ quả:
  - không UC, không tiến trình DFD;
  - giao diện vẫn giữ nhóm "Công cụ demo" chỉ Quản trị viên thấy, đúng QĐ8;
  - bước kiến trúc (cổng 2) nên cho trang này chạy như một phần của Trình giả lập, chỉ có lối vào từ web quản trị, để ranh giới hệ thống trên DFD vẫn đúng;
  - không có gì để bị trừ điểm.
- **(d) Khuyến nghị: không thêm.** Theo cách (c).

### 2.5 "Yêu cầu trả xe" giữa Chuyến (QĐ4): bổ sung vào FR cũ, không thêm FR

Theo UC32 và UC33 (bản 25-11), khi Xe bị xếp Báo hỏng mức nặng lúc đang có Chuyến thì người thuê nhận hộp thoại "Trả xe này ở bãi gần nhất". Hiện chưa FR nào có ý này.

**Phương án theo sitemap: bổ sung vào FR-42**

| ID | Câu cũ | Câu mới đề xuất | Kiểm chứng mới |
| --- | --- | --- | --- |
| FR-42 ⟳ | … gợi ý loại lỗi (…) và mức độ nhẹ/nặng. Báo hỏng mức nặng tự chuyển Xe sang bảo trì | … Báo hỏng mức nặng tự chuyển Xe sang bảo trì. Nếu Xe đang có Chuyến thì Người thuê nhận yêu cầu trả xe ở Bãi xe gần nhất; Chuyến vẫn tiếp tục, Cước tính tới lúc trả, và trả xong Xe vẫn ở bảo trì | Thêm vào cuối: "gửi ảnh gãy khung cho một Xe đang có Chuyến: người thuê nhận yêu cầu trả xe; trả ở bãi gần nhất thì Chuyến đóng bình thường và Xe vẫn ở bảo trì" |

**Rủi ro làm lan yêu cầu:**
1. FR-42 là FR AI, độ khó Dễ. Thêm ý này buộc kiểm chứng của nó dựng cả một Chuyến đang chạy, kéo theo FR-09, FR-13 và thông báo của FR-20. Một FR "Dễ" trở thành FR phụ thuộc ba FR khác.
2. FR-42 chỉ phủ trường hợp **AI** xếp nặng. UC33 còn trường hợp **nhân viên nâng mức lên nặng**. Trường hợp này thuộc FR-26, nên ghi vào FR-42 thì vẫn hở một nửa.
3. Rút FR-42 (ví dụ AI phân loại ảnh không đạt NFR-21) thì mất luôn yêu cầu trả xe, và phải sửa thêm FR-20 (loại thông báo thứ 6).

**Phương án thay (khuyến nghị): bổ sung vào FR-26**

FR-26 đã là nơi ghi hệ quả của mức nặng ("Xe có Báo hỏng mức nặng chưa xong thì không cho thuê"), không phải FR AI, và phủ cả hai đường (AI hay nhân viên xếp nặng).

| ID | Câu cũ | Câu mới đề xuất | Kiểm chứng mới |
| --- | --- | --- | --- |
| FR-26 ⟳ | … Xe có Báo hỏng mức nặng chưa xong thì không cho thuê; mức nhẹ vẫn cho thuê và hiện ghi chú | … Xe có Báo hỏng mức nặng chưa xong thì không cho thuê; nếu lúc đó Xe đang có Chuyến thì Người thuê nhận yêu cầu trả xe ở Bãi xe gần nhất, Chuyến vẫn tiếp tục, Cước tính tới lúc trả. Mức nhẹ vẫn cho thuê và hiện ghi chú | Thêm: "nâng một phiếu của Xe đang có Chuyến lên mức nặng: người thuê nhận yêu cầu trả xe; trả xong Xe vẫn ở bảo trì" |

Phương án thay vẫn có rủi ro lan: FR-26 (độ khó Vừa) nặng thêm, và FR-20 vẫn liệt kê loại thông báo này. Nhưng rút FR-42 không còn kéo theo yêu cầu trả xe. Chọn một trong hai ở câu Q6.

---

## 3. Bảng sửa từng tài liệu

Cột "Mức" theo cách đánh dấu ở đầu tệp. "QĐn" là quyết định n ở `sitemap.md` mục 5. "Lệch #n" là chỗ lệch n ở `sitemap.md` mục 6. "28/11" là các quyết định sau critique trong `.memlog.md`.

### 3.1 PRD (`prds/prd-ueh-escooter-sharing-2026-11-03/prd.md`)

| # | Vị trí | Câu cũ | Câu mới đề xuất | Lý do | Mức |
| --- | --- | --- | --- | --- | --- |
| P1 | §0, đoạn 2 | "yêu cầu thêm sau mang số tiếp theo (FR-47 đến FR-52, NFR-24)" | "(FR-47 đến FR-55, NFR-24)" | Thêm FR-53–55 | B·FR |
| P2 | §0, quy tắc chấm điểm | "Phạm vi hiện tại: 52 FR + 24 NFR" | "Phạm vi hiện tại: 55 FR + 24 NFR" | Thêm FR | B·FR |
| P3 | §2.3 UJ-1 | "Mở app ở chế độ khách, Khoa xem được ngay bản đồ xe và bảng giá mà chưa cần đăng nhập." | "Quét QR là mở thẳng vào app; chưa cần đăng nhập, Khoa đã xem được bản đồ xe và bảng giá." | QĐ1 | T |
| P4 | §2.3 UJ-2 (cả đoạn) | Lan chạm xe đạp điện pin 64%, 18 km, chụp ảnh đội mũ, đi tới tòa B | "Lan đã đăng nhập từ trước. Ở Bãi giảng đường, Lan chạm vào scooter điện N-05: pin 82%, còn đi được khoảng 24 km. Lan chọn điểm đến là Bãi tòa N1; app vẽ tuyến gợi ý 0,5 km kèm thời gian và cước ước tính 3.500đ, trước cả khi mở khóa. Lan quét QR; xe xác nhận mở khóa và chuyển sang "đang chạy". (Nếu là xe đạp điện, trước bước mở khóa Lan phải chụp ảnh đang đội mũ bảo hiểm và AI xác nhận có mũ.) Trong lúc đi, màn hình chuyến hiện cước tạm tính cỡ lớn, thời gian và quãng đường. Tới Bãi tòa N1, Lan bấm kết thúc chuyến và chụp ảnh xe đã dựng ngay ngắn: xe tự khóa, ví bị trừ đúng 3.500đ. Màn kết thúc chuyến hiện điểm lái 92/100 vì một lần phanh gấp, chỗ phanh được đánh dấu trên lộ trình." Giữ nguyên câu "Tình huống lỗi", thêm: "Nếu xe bị xếp báo hỏng nặng giữa chuyến, app yêu cầu Lan trả xe ở bãi gần nhất." | Gate1 D1; QĐ3, QĐ4 | B |
| P5 | §2.3 UJ-3 | "Trong danh sách chờ duyệt…"; "duyệt hoàn một phần tiền" | "Trong danh sách khiếu nại chờ xử lý…"; "chấp nhận và hoàn một phần tiền"; thêm câu cuối: "Khiếu nại trong mục Khiếu nại và báo hỏng của Minh chuyển sang đã chấp nhận." | Lệch #7 (tên theo UC23); FR-54 | T (câu cuối: B·FR) |
| P6 | §2.3 UJ-4 | "bấm vào chiếc xe và khóa xe từ panel; trạng thái xe đổi trong vòng 10 giây." | "bấm vào chiếc xe và chọn khóa xe từ panel. Vì xe đang chạy, panel hỏi lại trước khi gửi lệnh; Hùng xác nhận, trạng thái xe đổi trong vòng 10 giây và cảnh báo chuyển sang đang xử lý." | 28/11 hỏi lại khi khóa từ xa; QĐ5 | B |
| P7 | §2.3 UJ-4, câu cuối ca | "Cuối ca, Hùng xem một chuyến bị gắn cờ vi phạm…" | "Cuối ca, Hùng lọc danh sách chuyến theo cờ vi phạm, mở chi tiết một chuyến có ảnh trả xe cho thấy xe đổ nghiêng…" | QĐ6, FR-53 | B·FR |
| P8 | §2.3 UJ-5 | "gợi ý nên thêm xe ở bãi ký túc xá" | "gợi ý nên thêm xe ở Bãi tòa N1" | Gate1 D3: IA chỉ có 3 bãi ở Cơ sở N, không có bãi ký túc xá | B |
| P9 | §2.3, dòng `[ASSUMPTION]` đầu mục | "…chưa xác nhận từng hành trình." | Xóa thẻ sau khi người làm đồ án xác nhận ở câu Q9 | Gate1 D6 | T |
| P10 | §2.4, đoạn mở | "Hệ thống có bốn vai trò và hai hệ thống ngoài." và bảng chỉ có Thiết bị IoT, VNPay | "…bốn vai trò và năm hệ thống ngoài"; thêm ba dòng Dịch vụ tìm đường, Dịch vụ AI, Dịch vụ email; dòng "VNPay" đổi thành "Cổng thanh toán (VNPay sandbox)" | Khớp 9 tác nhân của UC và DFD (lệch #16) | T |
| P11 | §2.4 bảng vai trò, dòng Khách, cột Giao diện | "App người thuê (PWA)" | "Trang mở đầu và phần chưa đăng nhập của app người thuê (PWA), trên laptop hoặc điện thoại" | QĐ1 | T |
| P12 | §2.4 bảng vai trò, dòng Nhân viên vận hành, cột Cách có tài khoản | "Quản trị viên tạo" | "Quản trị viên tạo; nhân viên nhận email có link đặt mật khẩu" | QĐ10 | T |
| P13 | §2.4 ma trận, dòng "Danh mục Xe, Bãi xe, vùng" | NVVH: "Xem" | NVVH: "Xem danh sách Xe; thấy Bãi xe và vùng trên bản đồ" | 28/11: thanh bên của NVVH ẩn hẳn mục "Bãi xe, vùng, giá" (câu Q8) | B |
| P14 | §2.4 ma trận, dòng "Dự báo nhu cầu (AI)" | NVVH: "Xem gợi ý" | NVVH: "Xem dự báo và gợi ý" | QĐ9: dự báo nằm ở tab vận hành, cả hai vai trò thấy | B |
| P15 | §2.4 ma trận, dòng "Nạp tiền, xem Giao dịch" | QTV: "Tất cả; nạp/hoàn thủ công" | QTV: "Của từng Người thuê (trong hồ sơ); nạp/hoàn thủ công" | Lệch #13: không FR, không UC nào cho xem toàn bộ Giao dịch (câu Q10) | T |
| P16 | §2.4 ma trận, thêm 3 dòng | — | "Danh sách, chi tiết Chuyến của mọi Người thuê \| — \| — \| Xem, không thấy Cước \| ✓"; "Theo dõi khiếu nại, Báo hỏng \| — \| Của mình \| — \| —"; "Cấu hình hệ thống \| — \| — \| — \| ✓" | FR-53, 54, 55 | B·FR |
| P17 | §3 Vận hành, "Cảnh báo" | "thông báo tự động gửi Nhân viên vận hành, sinh ra từ ngưỡng (FR-27) hoặc từ mô hình phát hiện bất thường (FR-44)." | "thông báo tự động gửi Nhân viên vận hành và Quản trị viên, sinh ra từ ngưỡng (FR-27) hoặc từ mô hình phát hiện bất thường (FR-44); có trạng thái *mới*, *đang xử lý*, *đã xử lý*." | QĐ5; lệch #9 | B |
| P18 | §3 Địa điểm, "Dock sạc" | "vị trí sạc dành cho Xe điện, đặt tại Bãi xe." | "…đặt tại Bãi xe; là dữ liệu nạp sẵn khi cài đặt, không có màn quản lý riêng." | Lệch #11 | T |
| P19 | §4, đoạn "Nền tảng" | "Khách mở bằng link hoặc quét QR" | "Khách vào từ trang mở đầu (mặt ngoài của cùng PWA, chạy cả laptop lẫn điện thoại) hoặc quét QR trên Xe để mở thẳng vào app; đăng nhập xong rẽ sang app người thuê hoặc web quản trị theo vai trò" | QĐ1, QĐ2 | T |
| P20 | §4, "Tra theo số hiệu" | "FR-18, 20 ở §4.5"; "FR-31, 32, 38 ở §4.10" | "FR-18, 20, 53, 54 ở §4.5"; "FR-31, 32, 38, 55 ở §4.10" | Thêm FR | B·FR |
| P21 | FR-04 | "Quên mật khẩu: đặt lại qua email" | "Quên mật khẩu: đặt lại qua email; dùng chung cho Người thuê, Nhân viên vận hành và Quản trị viên". Kiểm chứng thêm: "thử với cả một tài khoản Nhân viên vận hành" | QĐ2 | B |
| P22 | FR-05 | "Xem, sửa hồ sơ cá nhân; đổi mật khẩu" | "Người thuê xem, sửa hồ sơ cá nhân; mọi vai trò có tài khoản đổi được mật khẩu" | QĐ2 | B |
| P23 | FR-11 | "Chọn điểm đến; hiện Tuyến gợi ý…" | "Chọn điểm đến trước khi mở khóa (từ thẻ Xe) hoặc trong lúc đi; hiện Tuyến gợi ý…" | QĐ3 (PRD §1 đã hứa biết cước trước khi đi; FR-11 không cấm, chỉ làm rõ) | T |
| P24 | FR-13 | "Kết thúc Chuyến khi Xe ở trong bán kính Bãi xe; …" / Kiểm chứng "Ngoài bãi thì báo lỗi" | "…; ngoài bán kính thì báo lỗi kèm Bãi xe gần nhất; …" / "Ngoài bãi thì báo lỗi và chỉ Bãi xe gần nhất" | Lệch #4; gate1 D4 (UJ-2, UC14, DFD 3.4.1 đã có) | T |
| P25 | FR-20 ⟳ | "Thông báo trong app: Chuyến kết thúc, số dư dưới Số dư tối thiểu, Báo hỏng đã xử lý" / "Tạo lần lượt 3 tình huống…" | "Thông báo trong app, 6 loại: Chuyến kết thúc; số dư dưới Số dư tối thiểu; Báo hỏng đã xử lý; Cước tạm tính đạt 80% số dư; kết quả khiếu nại Cước (chấp nhận hoặc từ chối); yêu cầu trả xe khi Xe bị xếp Báo hỏng mức nặng giữa Chuyến. Chuông hiện số chưa đọc; mở thông báo thì đánh dấu đã đọc" / "Tạo lần lượt 6 tình huống, mỗi tình huống sinh đúng một thông báo; chuông hiện số chưa đọc, mở một thông báo thì số giảm 1" | QĐ4; lệch #5. Lưu ý: 3 trong 6 loại sinh từ FR-12, FR-34 và FR-26 (hoặc FR-42); rút một FR đó thì phải bỏ loại tương ứng ở đây | B |
| P26 | FR-24 | "Khóa hoặc mở Xe từ xa, bật còi để tìm xe" / "Trạng thái Xe đổi trong ≤ 10 giây" | "Khóa hoặc mở Xe từ xa, bật còi để tìm xe; khóa một Xe đang di chuyển hoặc đang có Chuyến thì giao diện hỏi lại trước khi gửi lệnh" / "Trạng thái Xe đổi trong ≤ 10 giây; khóa một Xe đang chạy thì hiện bước hỏi lại, bấm hủy thì không có Lệnh xe nào được gửi" | 28/11: giữ bước hỏi lại. Đề xuất **không** sửa FR-40 (xem ghi chú dưới bảng) | B |
| P27 | FR-26 (hoặc FR-42) | Xem mục 2.5 | Xem mục 2.5 | QĐ4; lệch #6 | B |
| P28 | FR-27 ⟳ | Câu yêu cầu hiện có / Kiểm chứng hiện có | Thêm vào cuối câu yêu cầu: "Mỗi Cảnh báo, kể cả Cảnh báo của FR-44, có trạng thái mới / đang xử lý / đã xử lý; Nhân viên vận hành nhận việc và đóng Cảnh báo; hệ thống lưu người nhận việc và thời điểm đổi trạng thái." Thêm vào kiểm chứng: "nhận việc rồi đóng một Cảnh báo: danh sách hiện đúng trạng thái, người nhận và thời điểm" | QĐ5; lệch #9; audit dashboard mục 6, dòng 1 | B |
| P29 | FR-32 | "Quản lý tài khoản nhân viên: tạo, gán vai trò, vô hiệu hóa" / "Nhân viên mới đăng nhập được, chỉ thấy menu vận hành" | "…: tạo (hệ thống gửi email có link đặt mật khẩu tới nhân viên mới), gán vai trò, vô hiệu hóa" / "Nhân viên mới nhận email, đặt mật khẩu qua link rồi đăng nhập được, chỉ thấy menu vận hành" | QĐ10. Hiện kiểm chứng "đăng nhập được" không nói mật khẩu đầu tiên từ đâu ra | B |
| P30 | FR-34 | "Quản trị viên duyệt hoặc từ chối yêu cầu hoàn tiền; duyệt thì tự cộng tiền vào Ví" / "Người thuê nhận thông báo kết quả" | "Quản trị viên chấp nhận khiếu nại Cước kèm số tiền hoàn (toàn bộ hoặc một phần) hoặc từ chối; chấp nhận thì tự cộng đúng số tiền đó vào Ví" / "Chấp nhận hoàn một phần: số dư tăng đúng số đó; từ chối: số dư giữ nguyên; cả hai trường hợp người thuê nhận thông báo kết quả" | Lệch #7; UJ-3 "hoàn một phần" chưa có FR | T |
| P31 | FR-43 ⟳ | "…lớn hơn số Xe đang đỗ…" (câu yêu cầu và kiểm chứng) | "…lớn hơn số Xe sẵn sàng đang đỗ…" | Audit dashboard mục 6, dòng 2. Không sửa thì giao diện hiện cả hai số | T |
| P32 | FR-46 ⟳ | "…thao tác (khóa/mở, chuyển bảo trì)…" | "…thao tác (khóa/mở, bật còi, chuyển bảo trì)…" | Lệch #10; UC27 cho bật còi từ cảnh 3D; gate1 D4 | T |
| P33 | NFR-02 ⟳ | "Từ lúc mở app đến lúc mở khóa Xe không quá 3 thao tác; …" | Thêm: "Bước xem Tuyến gợi ý trước khi mở khóa là tùy chọn, không tính vào số thao tác" | QĐ3: tránh trượt NFR-02 khi demo có chọn điểm đến trước | B |
| P34 | §4.5, bảng | — | Thêm dòng FR-53 và FR-54 (mục 2.1, 2.2); câu mở "Phục vụ UJ-2, UJ-3, UJ-4" giữ nguyên | FR mới | B·FR |
| P35 | §4.8, câu mở | "…nhận Cảnh báo và gửi Lệnh xe từ xa." | "…nhận Cảnh báo, nhận việc và đóng Cảnh báo, gửi Lệnh xe từ xa." | QĐ5 | T |
| P36 | §4.10, tên mục và bảng | "4.10 Quản lý người dùng và nhật ký" | "4.10 Quản lý người dùng, nhật ký và cấu hình"; thêm dòng FR-55 (mục 2.3) | FR-55 | B·FR |
| P37 | §4.12, "Ghi chú" | "…trong môn học, Trình giả lập đóng vai Thiết bị IoT cho cả 3 Loại xe…" | Thêm: "Trình giả lập có bảng điều khiển kịch bản (cho Xe chạy, tụt pin, phanh gấp, mất kết nối, đổ xe) chỉ Quản trị viên mở được, dùng khi demo. Đây là công cụ của Trình giả lập, không thuộc danh sách yêu cầu." (Phương án B: thay câu này bằng dòng FR-56) | QĐ8; mục 2.4 | B |
| P38 | §7, dòng rủi ro đầu | "52 FR và 24 NFR cho một người" | "55 FR và 24 NFR cho một người" | Thêm FR | B·FR |
| P39 | §8.1, đoạn đầu và thứ tự làm | "Toàn bộ 52 FR và 24 NFR" | "Toàn bộ 55 FR và 24 NFR"; bước 1 thêm FR-55 (cấu hình làm sớm để các mô-đun đọc giá trị ngay từ đầu); bước 2 thêm FR-53, FR-54 | Thêm FR | B·FR |
| P40 | §8.1, `[NOTE FOR PM]` | "Đợt 10/11/2026 thêm 4 FR…" | Thêm: "Đợt <ngày áp> thêm FR-53 đến FR-55 sau bước UX, mỗi tính năng một dòng. Nếu phải rút: FR-55 trước (Vừa, chạm nhiều mô-đun), rồi FR-54; FR-53 rút sau cùng vì kiểm chứng của FR-15 và NFR-11 dựa vào nó." | Luật rút riêng | T |
| P41 | §10 SM-1 | "(hiện là 52 FR + 24 NFR)" | "(hiện là 55 FR + 24 NFR)" | Thêm FR | B·FR |
| P42 | §10 | SM-3; SM-C1, SM-C2, SM-C3 | (1) SM-3 thêm "Cơ sở N có 37 Xe ở 3 Bãi xe (Giảng đường, Tòa N1, Quảng trường), 13 Xe còn lại chia cho A và B"; (2) SM-C1, SM-C3 ghi là nguyên tắc, không phải chỉ số; (3) SM-C2 đổi thành số đo được: "mỗi mô hình học máy phải tốt hơn một mốc đơn giản trên cùng tập kiểm thử: FR-43 so với 'cùng khung giờ tuần trước', FR-49 so với 'kiểm tra sau mỗi N km'"; (4) thêm **SM-5. Vận hành trên dữ liệu giả lập:** độ sẵn sàng giờ cao điểm ≥ 90%; thời gian nhận việc và sửa xong (mốc 2 giờ, 48 giờ); số phút bãi trống trong cao điểm ≤ 60; chuyến mỗi xe mỗi ngày theo Loại xe; công thức FR-36 khớp tính tay trên một ngày mẫu | Audit dashboard mục 4 và mục 6, dòng 3; 28/11: 3 bãi ở Cơ sở N. Chỉ số thành công không phải FR nên không bị trừ điểm | T |
| P43 | §11 câu hỏi mở 2 | "Cảm giác sản phẩm … để giai đoạn UX làm rõ." | Chuyển xuống "Đã chốt": "Cảm giác sản phẩm đã chốt ở `DESIGN.md` và `EXPERIENCE.md` (28/11/2026)." | Bước UX xong | T |
| P44 | §12 | — | Thêm các giả định: FR-53 (Nhân viên vận hành không thấy Cước và tiền hoàn); FR-54 (người thuê không thấy kết quả AI); FR-55 (danh sách đóng 6 nhóm, ngưỡng pin 20% và ngưỡng KPI không chỉnh được) | Thêm FR | B·FR |
| P45 | Frontmatter | `updated: 2026-11-10` | Ngày áp | Theo dõi phiên bản | B·FR |

**Ghi chú về FR-40.** Quyết định 28/11 ghi "cần sửa UC27, FR-24, FR-40". Đề xuất chỉ sửa FR-24. FR-40 nói về hệ thống gửi Lệnh xe xuống Xe và chờ xác nhận, tức là lớp giữa hệ thống và thiết bị. Bước hỏi lại là việc của giao diện, xảy ra trước khi có Lệnh xe. Ghi vào cả FR-40 thì một tính năng nằm ở hai dòng, trái luật "đúng một FR". Xem câu Q7.

**Không đổi:** FR-22, FR-36, FR-47, FR-51 (PRD), UC40, FR-43 (trừ tùy chọn P31). Theo QĐ5, bấm Xe trên bản đồ 2D mở panel xe như cảnh 3D. Đây là chi tiết giao diện; FR-23 đã có "xem chi tiết Xe", nên không cần ghi thêm vào FR-22 để khỏi tăng phần phải demo.

**Đếm cho PRD:**
- B = P4, P6, P8, P13, P14, P17, P21, P22, P25, P26, P27, P28, P29, P33, P37 (15).
- B·FR = P1, P2, P7, P16, P20, P34, P36, P38, P39, P41, P44, P45 (12).
- T = P3, P5, P9, P10, P11, P12, P15, P18, P19, P23, P24, P30, P31, P32, P35, P40, P42, P43 (18). P5 có câu cuối là B·FR nhưng tính chung vào T.

### 3.2 PRD addendum (`addendum.md`)

| # | Vị trí | Câu cũ | Câu mới đề xuất | Lý do | Mức |
| --- | --- | --- | --- | --- | --- |
| A1 | "Đã chốt" | Chỉ có mục nền tảng app người thuê | Thêm: "**Trang mở đầu (chốt 27/11/2026):** là mặt ngoài của cùng PWA. Chưa đăng nhập thì thấy trang mở đầu, chạy cả laptop lẫn điện thoại; QR trên xe mở thẳng vào app; đăng nhập xong rẽ theo vai trò." | QĐ1 | T |
| A2 | "Gợi ý công nghệ" → Trình giả lập | Mô tả script gửi dữ liệu và các kịch bản | Thêm: "Có bảng điều khiển kịch bản cho Quản trị viên (chạy theo tuyến, tụt pin, phanh gấp, tăng tốc gấp, mất kết nối, đổ xe, di chuyển khi không có Chuyến), dùng khi demo; là một phần của Trình giả lập, không thuộc danh sách yêu cầu (PRD §4.12)." | QĐ8; mục 2.4 | B |
| A3 | "Phần cứng (tham khảo)" | Mô tả node ESP32, relay, MPU6050 | Thêm: "Ghi đông có giá kẹp điện thoại, để người thuê xem màn chuyến (cước tạm tính) trong lúc đi." | 27/11: xe có giá kẹp điện thoại, cần ghi vào mô tả xe | B |
| A4 | "Cảnh 3D", câu cuối | "App người thuê vẫn dùng bản đồ 2D cho nhẹ." | "App người thuê vẫn dùng bản đồ 2D cho nhẹ; 3D chỉ là điểm nhấn nhỏ (dùng lại mô hình xe của trang mở đầu ở thẻ xe, màn mở khóa, màn kết thúc chuyến)." | 27/11 (app người thuê) | T |
| A5 | "Cho giai đoạn UX" | "Cảm giác sản phẩm chưa được xác định…" | "Đã chốt ở `DESIGN.md` và `EXPERIENCE.md` (28/11/2026)." | Bước UX xong | T |

### 3.3 Bản nộp (`docs/yeu-cau-he-thong.md`) và doc spec "Yêu cầu FR và NFR" (DYALXt66wRMtxEjMn31kaB)

Bản nộp phải khớp PRD. Mọi dòng FR/NFR sửa ở 3.1 cũng sửa ở đây, viết theo giọng thường của bản nộp. Bảng dưới chỉ ghi vị trí trong bản nộp và các chỗ riêng của nó. Doc spec trên claude.ai là nguồn của tệp này (dòng 3), nên áp cùng các sửa để hai bên khớp nhau.

*Lưu ý:* `git status` cho thấy tệp này đang có thay đổi chưa commit (77 dòng thêm, 51 dòng bớt so với commit đầu). Bảng dưới dựa trên bản đang có trên đĩa. Nên commit bản đó trước khi áp.

| # | Vị trí | Câu cũ | Câu mới đề xuất | Lý do | Mức |
| --- | --- | --- | --- | --- | --- |
| N1 | Đầu tệp, các dòng "Cập nhật" | — | Thêm "> Cập nhật <ngày áp>: sau bước UX, thêm FR-53, FR-54, FR-55 (danh sách chuyến bên quản trị, theo dõi khiếu nại và báo hỏng, cấu hình); sửa FR-04, FR-05, FR-20, FR-24, FR-26, FR-27, FR-32, NFR-02 theo quyết định giao diện." | Quy ước của tệp | B·FR |
| N2 | Đoạn giới thiệu (dòng 10) | "Hệ thống có 52 yêu cầu chức năng (trong đó 10 tính năng AI và 1 cảnh 3D)" | "Hệ thống có 55 yêu cầu chức năng (trong đó 10 tính năng AI và 1 cảnh 3D)" | Thêm FR | B·FR |
| N3 | Bảng vai trò, dòng Khách | "App người thuê (web trên điện thoại, PWA)" | "Trang mở đầu và phần chưa đăng nhập của app người thuê (PWA), trên laptop hoặc điện thoại" | QĐ1 | T |
| N4 | Ma trận, dòng "Thêm/sửa/xóa xe, bãi, vùng hoạt động" | NVVH "Xem" | "Xem danh sách xe; thấy bãi và vùng trên bản đồ" | Như P13 | B |
| N5 | Ma trận, dòng "Dự báo nhu cầu thuê xe (AI)" | NVVH "Xem gợi ý" | "Xem dự báo và gợi ý" | Như P14 | B |
| N6 | Ma trận, dòng "Nạp tiền, xem giao dịch" | QTV "Tất cả, nạp/hoàn thủ công" | Như P15 | Lệch #13 | T |
| N7 | Ma trận, thêm 3 dòng | — | Như P16 | FR mới | B·FR |
| N8 | "Giả định triển khai", dòng "Dữ liệu xe đến từ trình giả lập" | — | Thêm câu: "Trình giả lập có bảng điều khiển kịch bản cho quản trị viên dùng khi demo; đây là công cụ của trình giả lập, không thuộc danh sách yêu cầu." | QĐ8; mục 2.4 | B |
| N9 | Mục 1, câu mở | "Phía người thuê có 22 FR và 6 NFR" | "Phía người thuê có 23 FR và 6 NFR" | Thêm FR-54 | B·FR |
| N10 | FR-04, FR-05 | Như PRD | Như P21, P22. Hai FR này đang nằm ở mục "1. Người thuê" nên phải ghi rõ "dùng chung cho nhân viên vận hành và quản trị viên", nếu không tài liệu ngầm nói chỉ người thuê dùng | QĐ2 | B (2 dòng) |
| N11 | FR-11, FR-13 | Như PRD | Như P23, P24 | QĐ3; lệch #4 | T (2 dòng) |
| N12 | FR-20 | Như PRD | Như P25 | QĐ4 | B |
| N13 | Bảng "FR – Ví và hỗ trợ" | — | Thêm dòng FR-54 | FR-54 | B·FR |
| N14 | NFR-02 | Như PRD | Như P33 | QĐ3 | B |
| N15 | Mục 2, câu mở | "Nhân viên vận hành có 7 FR" | "Nhân viên vận hành có 8 FR"; thêm dòng FR-53 | FR-53 | B·FR |
| N16 | FR-24, FR-26, FR-27 | Như PRD | Như P26, mục 2.5, P28 | 28/11; QĐ4; QĐ5 | B (3 dòng) |
| N17 | FR-46 | Như PRD | Như P32 | Lệch #10 | T |
| N18 | Mục 3, câu mở | "Quản trị viên có toàn bộ quyền của nhân viên vận hành (FR-22 đến FR-27 và FR-46), cộng thêm 11 FR…" | "…(FR-22 đến FR-27, FR-46 và FR-53), cộng thêm 12 FR về danh mục, tiền, giá, tài khoản, cấu hình và báo cáo" | Thêm FR | B·FR |
| N19 | FR-32 | Như PRD | Như P29 | QĐ10 | B |
| N20 | FR-34 | Như PRD | Như P30 | Lệch #7 | T |
| N21 | Bảng "FR – Quản trị viên" | — | Thêm dòng FR-55 | FR-55 | B·FR |
| N22 | Mục 5, FR-42 (nếu chọn FR-42 ở câu Q6) | Như PRD | Như mục 2.5 | QĐ4 | (tính ở N16 nếu chọn FR-26) |
| N23 | Mục 5, FR-43, cột "Vai trò dùng" | "Quản trị viên (nhân viên xem gợi ý)" | "Nhân viên vận hành, quản trị viên" | QĐ9 | B |
| N24 | Mục 5, FR-44, cột "Vai trò dùng" | "Nhân viên vận hành" | "Nhân viên vận hành, quản trị viên" | Lệch #17: hẹp hơn ma trận cùng tệp | B |
| N25 | Mục 5, FR-45, cột "Vai trò dùng" | "Người thuê" | "Khách, người thuê (trên bản đồ); nhân viên, quản trị viên xem" | Lệch #17 | B |
| N26 | Mục 5, FR-51, cột kiểm chứng | "…đổi tên nhóm được lưu; số trên biểu đồ khớp tính tay; …" | "…tên gợi ý khớp đặc điểm kiểu đã gài; đổi tên nhóm được lưu; số trên biểu đồ khớp tính tay, lọc theo loại xe thì số đổi đúng; …" | Lệch #17: thiếu hai ý so với PRD | B |
| N27 | Mục 5, NFR-18 | "phân loại ảnh báo hỏng, chấm ảnh trả xe, chấm ảnh trả xe và ảnh đội mũ mỗi loại ≤ 10 giây" | "phân loại ảnh báo hỏng, chấm ảnh trả xe và chấm ảnh đội mũ mỗi loại ≤ 10 giây" | Lệch #17: lặp chữ | B |
| N28 | Mục 5, FR-43, câu yêu cầu | Như PRD | Như P31 | Audit dashboard | T |

*Phương án B:* thêm FR-56 vào "FR – Tích hợp IoT"; mục 4 đổi "2 FR" thành "3 FR"; N8 bỏ.

**Đếm cho bản nộp:** B = N4, N5, N8, N10 (2), N12, N14, N16 (3), N19, N23, N24, N25, N26, N27 (16). B·FR = N1, N2, N7, N9, N13, N15, N18, N21 (8). T = N3, N6, N11 (2), N17, N20, N28 (7).

### 3.4 Use case (`docs/uml/src`)

Sửa `uc-model.md` trước, rồi `notes/ucNN.json` (bản nháp chữ cho slide: tác nhân, bắt đầu khi, kết thúc khi, ý chính, lời nói), rồi `act/*.act` và `uc/*.uc`. Theo README, slide không ghi số DFD và mã FR; các mã chỉ nằm ở `uc-model.md`.

| # | Vị trí | Câu cũ | Câu mới đề xuất | Lý do | Mức | Sơ đồ phải vẽ lại |
| --- | --- | --- | --- | --- | --- | --- |
| U1 | UC04 Đặt lại mật khẩu | "· Người thuê; phụ: Dịch vụ email" | "· Người thuê, Nhân viên vận hành (Quản trị viên kế thừa); phụ: Dịch vụ email". Thêm ghi chú: "Nhân viên mới cũng đặt mật khẩu lần đầu ở bước 'mở link, nhập mật khẩu mới', từ thư của UC07." `notes/uc04.json`: actors, trigger ("Người dùng bấm quên mật khẩu") | QĐ2, QĐ10 | B | `uc04`: làn "Người thuê" thành "Người thuê / Nhân viên vận hành" (như `uc03`); `p1` thêm đường nối Nhân viên vận hành với UC04 |
| U2 | UC05 Cập nhật hồ sơ cá nhân | "· Người thuê" | "· Người thuê; Nhân viên vận hành (Quản trị viên kế thừa) chỉ đổi mật khẩu". `notes/uc05.json`: actors | QĐ2 | B | `uc05`: đổi tên làn; nhánh "Sửa thông tin" thêm guard "người thuê"; `p1` thêm đường nối |
| U3 | UC07 Cập nhật trạng thái và vai trò tài khoản | "· Quản trị viên · …" và các bước | "· Quản trị viên; phụ: Dịch vụ email · …". Nhánh nhân viên mới thêm: "→ hệ thống tạo tài khoản chờ đặt mật khẩu, tạo link đặt mật khẩu → gửi thư có link qua Dịch vụ email → nhân viên đặt mật khẩu ở bước của UC04". `notes/uc07.json`: actors, points, notes | QĐ10 | B | `uc07`: thêm làn "Dịch vụ email"; sau `a6` ở nhánh "Nhân viên mới" thêm 2 nút ("Tạo link đặt mật khẩu", "Gửi thư có link đặt mật khẩu"); `p1` thêm đường nối Dịch vụ email với UC07 |
| U4 | UC09 Tìm tuyến gợi ý | "Chọn điểm đến → … → lưu tuyến gợi ý vào chuyến (D6) → …" | "Chọn điểm đến từ thẻ xe (trước khi mở khóa) hoặc từ màn hình chuyến (đang có chuyến) → … → đang có chuyến: lưu tuyến gợi ý vào chuyến (D6); chưa mở khóa: giữ điểm đến, khi mở khóa thì hệ thống lấy lại tuyến và lưu vào chuyến mới → …". `notes/uc09.json`: trigger "Người thuê chọn điểm đến từ thẻ xe trước khi mở khóa, hoặc khi đang có chuyến"; notes | QĐ3; lệch #3 | B | `uc09`: `a1` thành "Chọn điểm đến từ thẻ xe hoặc màn hình chuyến"; sau `a3` thêm nút quyết định "Đang có chuyến" / "Chưa mở khóa" trước `a4` |
| U5 | UC11 Mở khóa xe | "… xe xác nhận: tạo chuyến, đánh dấu lượt giữ đã dùng, xe sang đang chạy …" | "… xe xác nhận: tạo chuyến (gắn tuyến gợi ý nếu đã chọn điểm đến trước), đánh dấu lượt giữ đã dùng …" | QĐ3 | T | `uc11`: sửa chữ một nút, không đổi hình |
| U6 | UC17 Đánh giá chuyến | "… DFD 3.4.4 · FR-15. …" | Thêm ghi chú: "Đánh giá hiện ở chi tiết chuyến bên quản trị (UC47)." | QĐ6; lệch #14 | B·FR | — |
| U7 | UC26 Xem trạng thái đội xe | "… chọn xe xem chi tiết (lịch sử chuyến, báo hỏng, kết quả lệnh) …" | "… bấm xe trên bản đồ 2D hoặc cảnh 3D mở panel xe (trạng thái, lệnh, bảo trì), như nhau ở cả hai chế độ; cảnh báo hiện trên cả hai …" | QĐ5 | T | — |
| U8 | UC27 Điều khiển xe từ xa | "Chọn xe → chọn lệnh khóa, mở hoặc bật còi → gọi UC28 → …" | "Chọn xe → chọn lệnh → lệnh khóa mà xe đang di chuyển hoặc đang có chuyến: hiện bước hỏi lại (tên xe, hậu quả) → nhân viên hủy thì dừng, xác nhận thì đi tiếp → gọi UC28 → …". `notes/uc27.json`: points thêm "Khóa xe đang chạy thì hỏi lại trước khi gửi lệnh" | 28/11: giữ bước hỏi lại | B | `uc27`: sau `a2` thêm nút quyết định "Khóa xe đang chạy" / "Lệnh khác"; nhánh hỏi lại: Hệ thống "Hiện bước hỏi lại" → Nhân viên quyết định "Hủy" (kết thúc luồng) / "Xác nhận" → hợp về `k1` |
| U9 | UC30 Nhận cảnh báo xe | "… gửi cảnh báo cho nhân viên → nhân viên xem cảnh báo, xử lý (…)". Kết thúc: "Cảnh báo mới đã ghi và gửi tới nhân viên" | "… gửi cảnh báo cho nhân viên và quản trị viên; cảnh báo hiện trên bản đồ 2D và cảnh 3D (trạng thái *mới*) → nhân viên nhận việc → hệ thống ghi *đang xử lý*, người nhận việc, thời điểm → nhân viên xử lý (có thể dùng UC27 hoặc UC29, chỉ ghi chú) → nhân viên đóng cảnh báo → hệ thống ghi *đã xử lý*, thời điểm". `notes/uc30.json`: end "Cảnh báo đã được nhân viên đóng (đã xử lý)" | QĐ5; lệch #9 | B | `uc30`: thay `a5` bằng 4 nút ("Nhận việc" ở làn Nhân viên, "Ghi đang xử lý, người nhận việc" ở làn Hệ thống, "Xử lý xe, đóng cảnh báo" ở làn Nhân viên, "Ghi đã xử lý, thời điểm" ở làn Hệ thống) |
| U10 | UC34 Xác nhận cờ vi phạm | "Mở danh sách chuyến có cờ vi phạm → xem ảnh trả xe …" | "Lọc danh sách chuyến theo cờ vi phạm (UC47) → mở chi tiết chuyến, xem ảnh trả xe …" | QĐ6 | T | `uc34`: sửa chữ `a1`, `a3` |
| U11 | UC36 Cập nhật danh mục xe | — | Thêm ghi chú: "Danh sách xe là danh mục xe: Nhân viên vận hành xem (UC26), Quản trị viên thêm, sửa, xóa ngay trên danh sách." | QĐ7; lệch #12 | T | — |
| U12 | UC40, UC41, UC43 | — | Thêm ghi chú: "Cùng một màn Báo cáo thống kê, mỗi use case một tab; dự báo nằm ở tab vận hành." UC41 giữ tên (Quản trị viên vẫn xem dự báo qua UC40 vì kế thừa) | QĐ7, QĐ9 | T | Tùy chọn: nếu đổi UC41 thành "Xem báo cáo doanh thu" thì vẽ lại `uc41`, `p8` và đổi tên DFD 8.5 (mục 3.5, D19) |
| U13 | UC03 Đăng nhập | "Chưa kích hoạt → báo kích hoạt trước." | "Chưa kích hoạt → báo kích hoạt trước, mở màn nhập mã (UC02)." | Lệch #2 | T | `uc03`: sửa chữ `a7` |
| U14 | UC08 Xem bản đồ xe và bảng giá | "Mở app → …" | "Mở trang mở đầu hoặc quét QR trên xe (mở thẳng vào app) → …" | QĐ1 | T | — |
| U15 | Thêm **UC47 Xem danh sách và chi tiết chuyến** (nhóm 3) | — | "· Nhân viên vận hành (Quản trị viên kế thừa) · DFD 3.7 · FR-53, FR-15, FR-47. Mở danh sách chuyến → lọc theo thời gian, loại xe, người thuê, cờ vi phạm → chọn chuyến → hệ thống lấy lộ trình, đánh giá, sự kiện lái, điểm lái, ảnh trả xe kèm kết quả AI, ảnh đội mũ, cờ vi phạm → người xem là quản trị viên: hiện cả cước và tiền hoàn; nhân viên vận hành: ẩn cước → chuyến có cờ chưa xét: nhân viên xét cờ ngay trong chi tiết (UC34, chỉ ghi chú). Chỉ đọc." Thêm `notes/uc47.json` | FR-53 | B·FR | Sơ đồ mới `uc47-xem-danh-sach-va-chi-tiet-chuyen.act`; `p3` thêm Nhân viên vận hành và UC47; `p0` thêm UC47 |
| U16 | Thêm **UC48 Theo dõi khiếu nại và báo hỏng** (nhóm 9) | — | "· Người thuê · DFD 9.4 · FR-54. Mở mục Khiếu nại và báo hỏng → hệ thống lấy khiếu nại cước và phiếu báo hỏng của chính người này, mới nhất trước → hiện trạng thái (khiếu nại: chờ xử lý, đã chấp nhận kèm số tiền hoàn, đã từ chối; phiếu: mới, đang xử lý, đã xong) → chọn một mục xem nội dung đã gửi và kết quả. Không hiện kết quả AI, ghi chú nội bộ. Chỉ đọc." Thêm `notes/uc48.json` | FR-54 | B·FR | Sơ đồ mới `uc48-theo-doi-khieu-nai-va-bao-hong.act`; `p9`, `p0` thêm UC48 |
| U17 | Thêm **UC49 Cập nhật cấu hình hệ thống** (nhóm 7) | — | "· Quản trị viên · DFD 7.5 · FR-55, NFR-10. Mở màn cấu hình → hệ thống hiện giá trị hiện hành → sửa một hay nhiều giá trị → ngoài miền hợp lệ thì báo tại ô sai, nhập lại (vòng lặp về nút hợp) → lưu cấu hình (D18) → ghi nhật ký kèm giá trị cũ và mới (D10). Giá trị mới áp dụng từ lần tính kế tiếp." Thêm `notes/uc49.json` | FR-55 | B·FR | Sơ đồ mới `uc49-cap-nhat-cau-hinh-he-thong.act`; `p7`, `p0` thêm UC49 |
| U18 | Đầu `uc-model.md`, README | "46 use case (UC01–UC46)", "46 sơ đồ hoạt động" | "49 use case (UC01–UC49)", "49 sơ đồ hoạt động" | Thêm UC | B·FR | — |

*Phương án B:* thêm UC50 "Điều khiển trình giả lập" (Quản trị viên; phụ: Thiết bị IoT; DFD 5.7; FR-56), sơ đồ `uc50`, sửa `p5` và `p0`.

**Sơ đồ hoạt động:**
- Vẽ lại bắt buộc (6): `uc04`, `uc05`, `uc07`, `uc09`, `uc27`, `uc30`.
- Vẽ mới (3): `uc47`, `uc48`, `uc49`.
- Sửa chữ tùy chọn (4): `uc03`, `uc11`, `uc34`, `uc41`.

**Sơ đồ use case vẽ lại:** `p0`, `p1`, `p3`, `p7`, `p9` (5 sơ đồ). Sau khi sửa, chạy `node act.mjs act ../act` và `node uc.mjs uc ../uc`; hai script báo đường cắt, đè chữ và lỗi ngữ nghĩa UML.

**Đếm cho use case:**
- B = U1, U2, U3, U4, U8, U9 (6), kéo theo vẽ lại 6 sơ đồ hoạt động và `p1`.
- B·FR = U6, U15, U16, U17, U18 (5), kéo theo 3 sơ đồ hoạt động mới và vẽ lại `p0`, `p3`, `p7`, `p9`.
- T = U5, U7, U10, U11, U12, U13, U14 (7).

### 3.5 DFD (`docs/dfd/src`)

Mọi dòng dưới đây đã được chạy thử trên bản sao của `model.py`: `check.py` ra 0 lỗi (mục 1.1). Ký hiệu nút như trong `model.py` (`E:` tác nhân, `S:` kho, `P:` tiến trình, `X:` tiến trình ngoài sơ đồ).

| # | Sơ đồ, vị trí | Cũ | Mới đề xuất | Lý do | Mức |
| --- | --- | --- | --- | --- | --- |
| D1 | `STORES['D12']` Khiếu nại | phạm vi `'4'` | phạm vi `'global'`; "gồm" thêm "trạng thái xử lý" | Tiến trình 9.4 mới phải đọc D12 | B·FR |
| D2 | `STORES['D14']` Cảnh báo | "…mức độ, thời điểm, trạng thái gửi" | "…mức độ, thời điểm, trạng thái (mới, đang xử lý, đã xử lý), người nhận việc, thời điểm đổi trạng thái" | QĐ5; lệch #9 | B |
| D3 | `STORES` thêm D18 | — | `'D18': ('Cấu hình hệ thống', 'Thời hạn OTP, thời hạn đặt giữ, mốc mất kết nối, ngưỡng cảnh báo, trọng số điểm lái, tốc độ giới hạn theo loại xe, thời hạn lưu ảnh', 'global')`. Phần "gồm" nên khớp đúng danh sách cuối cùng của FR-55 | FR-55; sitemap QĐ8 ("kho riêng") | B·FR |
| D4 | Sơ đồ ngữ cảnh `c41` | "Thư mã OTP và đặt lại mật khẩu" | "Thư mã OTP, đặt lại và đặt mật khẩu" | QĐ10 | B |
| D5 | Sơ đồ ngữ cảnh, thêm luồng | — | `c45` E:ops→P:0 "Yêu cầu đặt lại, đổi mật khẩu" (QĐ2, **B**); `c46` E:ops→P:0 "Nhận việc, đóng cảnh báo" (QĐ5, **B**); `c47` P:0→E:ops "Danh sách và chi tiết chuyến" (**B·FR**); `c48` P:0→E:renter "Trạng thái khiếu nại và báo hỏng" (**B·FR**); `c49` E:admin→P:0 "Giá trị cấu hình mới" (**B·FR**) | Như cột trái | B (2), B·FR (3) |
| D6 | Diagram 0, tiến trình | `'3' … 'FR-08–10, 12–15, 18, 20, 30, 35, 47, 48, 52'`; `'7' 'Quản lý danh mục và bảng giá' 'FR-28, 29, 30, 35'`; `'9' … 'FR-20, 41'` | 3: thêm `53`; 7: tên "Quản lý danh mục, bảng giá và cấu hình", thêm `55`; 9: thêm `54` | FR mới | B·FR |
| D7 | Diagram 0, đổi nhãn | `m1` "Thư mã OTP và đặt lại mật khẩu"; S:D6→P:2 "Chuyến đang chạy"; P:4→S:D9 "Thông báo hoàn tiền"; P:6→S:D9 "Thông báo báo hỏng"; S:D6→P:6 "Chuyến có cờ, số chuyến" | `m1` như D4 (QĐ10); "Chuyến đang chạy, nếu đã mở khóa" (QĐ3); "Thông báo kết quả khiếu nại" (QĐ4, lệch #7); "Thông báo báo hỏng, yêu cầu trả xe" (QĐ4); "Chuyến có cờ, chuyến đang chạy, số chuyến" (QĐ4) | Như cột | B |
| D8 | Diagram 0, đổi nhãn P:7→S:D10 | "Thao tác đổi giá" | "Thao tác đổi giá, đổi cấu hình" | FR-55 | B·FR |
| D9 | Diagram 0, thêm luồng | — | `o11` E:ops→P:1 "Yêu cầu đặt lại, đổi mật khẩu" [c45] (**B**); `o12` E:ops→P:5 "Nhận việc, đóng cảnh báo" [c46] (**B**); `o13` P:3→E:ops "Danh sách và chi tiết chuyến" [c47]; P:4→S:D12 "Khiếu nại và kết quả xử lý"; S:D12→P:4 "Khiếu nại đã lưu"; S:D12→P:9 "Khiếu nại của người thuê"; S:D8→P:9 "Báo hỏng của người thuê"; `r13` P:9→E:renter "Trạng thái khiếu nại và báo hỏng" [c48]; `a12` E:admin→P:7 "Giá trị cấu hình mới" [c49]; S:D18→P:7 "Cấu hình hiện hành"; P:7→S:D18 "Cấu hình đã cập nhật"; S:D18→P:1 "Thời hạn OTP"; S:D18→P:3 "Thời hạn giữ xe, trọng số điểm lái, tốc độ giới hạn"; S:D18→P:5 "Ngưỡng cảnh báo, mốc mất kết nối" (từ `o13` trở đi: **B·FR**) | QĐ2, QĐ5; FR-53, 54, 55 | B (2), B·FR (12 luồng, tính 1 dòng) |
| D10 | Diagram 1 | P:1.2→S:D1 "Trạng thái kích hoạt"; không có luồng 1.2 tới email | Đổi nhãn thành "Trạng thái kích hoạt, mã OTP mới"; thêm P:1.2→E:email "Thư mã OTP mới" [m1] | Lệch #2: gửi lại mã (UC02 bản 25-11) chưa có luồng tới Dịch vụ email | B |
| D11 | Diagram 1 | Chỉ Người thuê vào 1.4, 1.5 | Thêm E:ops→P:1.4 "Yêu cầu đặt lại, mật khẩu mới" [o11]; E:ops→P:1.5 "Mật khẩu đổi" [o11] | QĐ2 | B |
| D12 | Diagram 1 | P:1.7→S:D1 "Trạng thái, vai trò mới" | Đổi nhãn thành "Tài khoản nhân viên mới, trạng thái, vai trò"; thêm P:1.7→E:email "Thư đặt mật khẩu cho nhân viên mới" [m1] | QĐ10 | B |
| D13 | Diagram 1 | — | Thêm S:D18→P:1.1 "Thời hạn OTP" | FR-55 | B·FR |
| D14 | Diagram 2 | S:D6→P:2.3 "Chuyến đang chạy" | "Chuyến đang chạy, nếu đã mở khóa" | QĐ3: 2.3 chạy được cả khi chưa có Chuyến | B |
| D15 | Diagram 3 | `('3.7', 'Tra cứu lịch sử chuyến', 'FR-18', 'Một truy vấn đọc, không ghi')` | `('3.7', 'Tra cứu chuyến', 'FR-18, 53', 'Một truy vấn đọc; người thuê chỉ thấy chuyến của mình, nhân viên thấy mọi chuyến, cước chỉ quản trị viên thấy')`; thêm P:3.7→E:ops "Danh sách và chi tiết chuyến" [o13]. 3.7 đã đọc D6 (có đánh giá, cờ, ảnh) và D4, nên luồng ra đánh giá cho nhân viên (lệch #14) đi qua đây | QĐ6; FR-53 | B·FR |
| D16 | Diagram 3 | — | Thêm S:D18→P:3.1 "Thời hạn đặt giữ"; S:D18→P:3.6 "Trọng số điểm lái, tốc độ giới hạn" | FR-55 | B·FR |
| D17 | Diagram 4 | P:4.7→S:D9 "Thông báo kết quả hoàn tiền" | "Thông báo kết quả khiếu nại cước" (gồm cả khi từ chối) | QĐ4; sitemap mục 7 | B |
| D18 | Diagram 5 | — | Thêm E:ops→P:5.6 "Nhận việc, đóng cảnh báo" [o12] (**B**); S:D18→P:5.6 "Ngưỡng cảnh báo, mốc mất kết nối" (**B·FR**) | QĐ5; FR-55 | B |
| D19 | Diagram 5.6 | 3 tiến trình; S:D14→P:5.6.3 "Cảnh báo chưa gửi" | Thêm `('5.6.4', 'Cập nhật trạng thái cảnh báo', 'FR-27', 'Một lần ghi trạng thái, người nhận việc và thời điểm')` với 3 luồng: E:ops→P:5.6.4 "Nhận việc, đóng cảnh báo"; S:D14→P:5.6.4 "Cảnh báo đang mở"; P:5.6.4→S:D14 "Trạng thái, người nhận việc, thời điểm". Đổi nhãn S:D14→P:5.6.3 thành "Cảnh báo mới chưa gửi" | QĐ5; lệch #9 | B |
| D20 | Diagram 5.6 | — | Thêm S:D18→P:5.6.1 "Ngưỡng cảnh báo, mốc mất kết nối" | FR-55 | B·FR |
| D21 | Diagram 6, tiến trình 6.2 | 6.2 không biết Xe có đang chạy, không ghi D9 | Thêm S:D6→P:6.2 "Chuyến đang chạy của xe"; P:6.2→S:D9 "Yêu cầu trả xe" | QĐ4; lệch #6; UC32 | B |
| D22 | Diagram 6, tiến trình 6.4 | 6.4 không ghi D2; P:6.4→S:D9 "Thông báo báo hỏng đã xử lý" | Thêm S:D6→P:6.4 "Chuyến đang chạy của xe"; P:6.4→S:D2 "Trạng thái bảo trì"; đổi nhãn thành "Thông báo đã xử lý, yêu cầu trả xe" | QĐ4; UC33 (nâng lên nặng thì Xe sang bảo trì, hiện DFD 6.4 thiếu luồng ghi D2) | B |
| D23 | Diagram 7 | 4 tiến trình | Thêm `('7.5', 'Cập nhật cấu hình hệ thống', 'FR-55', 'Một lần ghi giá trị cấu hình kèm nhật ký')` với 4 luồng: E:admin→P:7.5 "Giá trị cấu hình mới" [a12]; S:D18→P:7.5 "Cấu hình hiện hành"; P:7.5→S:D18 "Cấu hình đã cập nhật"; P:7.5→S:D10 "Thao tác đổi cấu hình" | FR-55 | B·FR |
| D24 | Diagram 9 | 3 tiến trình | Thêm `('9.4', 'Theo dõi khiếu nại và báo hỏng', 'FR-54', 'Một truy vấn đọc hai kho, chỉ phiếu của chính người thuê')` với 3 luồng: S:D12→P:9.4 "Khiếu nại của người thuê"; S:D8→P:9.4 "Báo hỏng của người thuê"; P:9.4→E:renter "Trạng thái khiếu nại và báo hỏng" [r13] | FR-54 | B·FR |
| D25 | `check.py`, phần phủ FR | `missing = [n for n in range(1, 53) …]` | `range(1, 56)` (phương án B: `range(1, 57)`). README: "phủ 52 FR" thành "phủ 55 FR" | Thêm FR; nếu không sửa, script không bắt được FR mới thiếu tiến trình | B·FR |
| D26 | `layout2.json` | `"5.6": {"ladders": [["P:5.6.1", "S:D14", "P:5.6.2", "S:D14#2", "P:5.6.3"]]}` | Thêm `"S:D14#3", "P:5.6.4"` vào cuối bậc thang. Sơ đồ 7 và 9 không có bố cục riêng (null) nên tự xếp. Kiểm lại sau khi chạy `ladder.mjs` | Thêm 5.6.4 | B |
| D27 | Diagram 8 (tùy chọn) | `('8.5', 'Lập báo cáo doanh thu và dự báo', 'FR-36, 37, 43', …)`; S:D16→P:8.5; nhãn `a7`, `c29` "Báo cáo doanh thu và dự báo nhu cầu" | `('8.5', 'Lập báo cáo doanh thu', 'FR-36, 37', 'Một báo cáo doanh thu, xuất Excel')`; bỏ S:D16→P:8.5; nhãn "Báo cáo doanh thu"; S:D16→P:8.4 thành "Dự báo lượt thuê, gợi ý thêm bớt xe" | QĐ9: tab doanh thu chỉ còn doanh thu. Đã chạy thử: 0 lỗi. Chỉ làm nếu đổi tên UC41 (U12) | T |
| D28 | `STORES['D3']` (tùy chọn) | "…sức chứa, dock sạc, cơ sở…" | "…sức chứa, dock sạc (nạp sẵn), cơ sở…" | Lệch #11 | T |

*Phương án B:* thêm `c50` E:admin→P:0 "Kịch bản giả lập" và `c51` P:0→E:iot "Lệnh kịch bản giả lập"; Diagram 0 thêm `a13`, `i4`, tiến trình 5 thêm `56`; Diagram 5 thêm `('5.7', 'Điều khiển trình giả lập', 'FR-56', …)` với 2 luồng. Đã chạy thử: 0 lỗi.

**Dự kiến kết quả `check.py` sau khi áp (phương án A):** 14 sơ đồ; 78 tiến trình, 65 nguyên thủy; 433 luồng; 0 lỗi. Kho D9 có 9 tiến trình ghi; D12 có 4 tiến trình ghi, 5 đọc; D14 có 3 ghi, 2 đọc; D18 có 1 tiến trình ghi (7.5), 6 tiến trình đọc trên các sơ đồ.

**Sơ đồ phải xuất lại ảnh (phương án A):**
- sơ đồ ngữ cảnh;
- Diagram 0, 1, 2, 3, 4, 5, 5.6, 6, 7, 9.

Tổng là 11 trên 15 ảnh. Diagram 3.2, 3.4, 3.5 và 8 giữ nguyên (8 đổi nếu áp D27). Chạy `python check.py`, `spec2.py`, rồi `ladder.mjs`.

**Đếm cho DFD:**
- B = D2, D4, D5, D7, D9, D10, D11, D12, D14, D17, D18, D19, D21, D22, D26 (15 dòng).
- B·FR = D1, D3, D6, D8, D13, D15, D16, D20, D23, D24, D25 (11 dòng). D5, D9, D18 còn có thêm phần B·FR (3 luồng ngữ cảnh, 12 luồng Diagram 0, 1 luồng Diagram 5).
- T = D27, D28 (2).

### 3.6 Doc "Quy trình vận hành" (GSsYDvhXPbFtK11DVwBSuQ)

Đã đọc toàn văn (rev 11, 8 quy trình). Doc này cho sửa bằng chế độ gợi ý (suggestion); khi áp nên đặt sửa thành gợi ý để người làm đồ án bấm chấp nhận từng chỗ.

| # | Vị trí | Câu cũ | Câu mới đề xuất | Lý do | Mức |
| --- | --- | --- | --- | --- | --- |
| Q1 | Đoạn mở đầu | "Số hiệu FR/NFR theo danh sách yêu cầu đã nộp (48 FR, 24 NFR)." | "(55 FR, 24 NFR)." Nếu không duyệt FR mới thì "(52 FR, 24 NFR)" | Lệch #16: doc cũ hơn bản nộp | B |
| Q2 | Tác nhân, câu mở và bảng | "Bốn vai trò người dùng và ba hệ thống ngoài"; dòng "VNPay (sandbox)" | "…và năm hệ thống ngoài"; thêm dòng "Dịch vụ tìm đường" (vẽ tuyến gợi ý, thời gian), "Dịch vụ email" (thư OTP, đặt lại và đặt mật khẩu); "VNPay (sandbox)" thành "Cổng thanh toán (VNPay sandbox)" | Lệch #16 | B |
| Q3 | Bảng tác nhân, dòng Khách, cột Giao diện | "App người thuê (PWA)" | "Trang mở đầu và phần chưa đăng nhập của app người thuê (PWA)" | QĐ1 | T |
| Q4 | Bảng tác nhân, dòng Quản trị viên, cột Giao diện | "Web quản trị" | "Web quản trị, cảnh 3D cơ sở N" | Lệch #15: trái ma trận và quan hệ kế thừa | B |
| Q5 | Bảng tác nhân, dòng Nhân viên vận hành | "Theo dõi đội xe, xử lý cảnh báo và báo hỏng…" | "Theo dõi đội xe, nhận việc và đóng cảnh báo, xử lý báo hỏng, xem dự báo nhu cầu…" | QĐ5, QĐ9 | T |
| Q6 | QT1, "Bắt đầu khi" | "Khách mở app bằng link hoặc quét QR trên xe" | "Khách mở trang mở đầu hoặc quét QR trên xe (mở thẳng vào app)" | QĐ1 | T |
| Q7 | QT1, Ngoại lệ | Không có gửi lại mã | Thêm: "Mã OTP sai hoặc hết hạn: hệ thống báo, người dùng nhập lại hoặc bấm gửi lại mã; mã cũ hết hiệu lực." | Lệch #16 (thay đổi 25-11 chưa vào doc) | B |
| Q8 | QT1, Ngoại lệ "Quên mật khẩu" | "Quên mật khẩu: hệ thống gửi link đặt lại qua email (FR-04)." | "Quên mật khẩu (người thuê và nhân viên dùng chung): hệ thống gửi link đặt lại qua email (FR-04)." | QĐ2 | B |
| Q9 | QT2, Tác nhân và bước 2, 4 | "VNPay sandbox", "trang thanh toán VNPay", "VNPay gọi ngược…" | "Cổng thanh toán (VNPay sandbox)"; "trang cổng thanh toán"; "Cổng thanh toán gọi ngược…" | Lệch #16: tên tác nhân | T |
| Q10 | QT3, giữa bước 1 và 2 | — | Thêm bước: "*(Tuỳ chọn)* Từ thẻ xe, người thuê chọn điểm đến để xem tuyến gợi ý và cước ước tính trước khi mở khóa (FR-11)." | QĐ3; sitemap mục 7 | B |
| Q11 | QT4, bước 1 | "*(Tuỳ chọn)* Người thuê chọn điểm đến; …" | "*(Tuỳ chọn, nếu chưa chọn ở quy trình 3)* Người thuê chọn điểm đến; …" | QĐ3 | B |
| Q12 | QT4, bước 7 | "Người thuê nhận thông báo chuyến kết thúc (FR-20) và có thể đánh giá 1–5 sao (FR-15)." | "Màn kết thúc chuyến hiện cước và điểm lái 0–100 kèm các sự kiện lái trên lộ trình (FR-52); người thuê nhận thông báo chuyến kết thúc (FR-20) và có thể đánh giá 1–5 sao (FR-15)." Yêu cầu liên quan thêm FR-52 | Lệch #16: thiếu FR-52 | B |
| Q13 | QT4, Ngoại lệ | — | Thêm: "Xe bị xếp báo hỏng nặng giữa chuyến: app chen hộp thoại yêu cầu trả xe ở bãi gần nhất; cước tính tới lúc trả." và "Xe không xác nhận lệnh khóa sau 30 giây: chuyến chưa đóng, bấm lại chỉ trừ tiền một lần." | QĐ4 (câu đầu, B); UC14 bản 25-11 (câu sau, T) | B |
| Q14 | QT5, bước 3 | "Yêu cầu vào danh sách chờ duyệt của quản trị viên." | "AI gợi ý loại khiếu nại và tóm tắt 2–3 câu (FR-50); khiếu nại vào danh sách chờ xử lý của quản trị viên." Yêu cầu liên quan thêm FR-50 | Lệch #16: thiếu FR-50 | B |
| Q15 | QT5, bước 4 | "…rồi duyệt (toàn bộ hoặc một phần) hoặc từ chối (FR-34)." | "…rồi chấp nhận kèm số tiền hoàn (toàn bộ hoặc một phần) hoặc từ chối (FR-34)." | Lệch #7: tên theo UC23 | T |
| Q16 | QT5, sau bước 6 | — | Thêm: "Người thuê theo dõi trạng thái khiếu nại ở mục Khiếu nại và báo hỏng (FR-54)." | FR-54 | B·FR |
| Q17 | QT5, Ngoại lệ | — | Thêm: "Chuyến đã có khiếu nại đang chờ: không gửi thêm được." và "AI không trả kịp 10 giây: khiếu nại để 'chưa phân loại', quản trị viên tự xếp." | UC21, UC22 bản 25-11 | T |
| Q18 | QT6, bước 3 | "Mức nặng: xe tự chuyển sang bảo trì, biến mất khỏi bản đồ người thuê. …" | "Mức nặng: xe tự chuyển sang bảo trì, biến mất khỏi bản đồ người thuê; nếu xe đang có chuyến, người thuê nhận yêu cầu trả xe ở bãi gần nhất. …" | QĐ4; lệch #6 | B |
| Q19 | QT6, Ngoại lệ 1 | "…nếu hạ xuống mức nhẹ, xe được cho thuê lại." | "…nếu hạ xuống mức nhẹ, xe vẫn ở bảo trì cho tới khi nhân viên đưa ra." | Lệch #8: trái UC33, UC29 | B |
| Q20 | QT6, Ngoại lệ | — | Thêm: "Đưa xe ra khỏi bảo trì khi còn phiếu mức nặng chưa xong: bị chặn kèm lý do." | Lệch #16 (thay đổi 25-11) | B |
| Q21 | QT6, trước bước 1 hoặc thành nhánh riêng | — | Thêm: "Đầu ca, nhân viên xem danh sách xe có nguy cơ hỏng trong 7 ngày tới, mỗi xe kèm 1–3 yếu tố, và tự chọn xe chuyển sang bảo trì (FR-49)." Yêu cầu liên quan thêm FR-49 | Lệch #16: thiếu FR-49 | B |
| Q22 | QT6, sau bước 6 | — | Thêm: "Người báo hỏng theo dõi trạng thái phiếu ở mục Khiếu nại và báo hỏng (FR-54)." | FR-54 | B·FR |
| Q23 | QT7, Tác nhân | "Thiết bị IoT, hệ thống, mô hình phát hiện bất thường, nhân viên vận hành" | "Thiết bị IoT, hệ thống, nhân viên vận hành" (mô hình học máy là một phần của hệ thống, không phải tác nhân) | Lệch #16 | B |
| Q24 | QT7, bước 4 | "…khi gặp xe đổ/va chạm, lộ trình lạ…" | "…khi gặp xe đổ, lộ trình lạ…" | FR-44 đã bỏ "va chạm" ngày 10/11 | B |
| Q25 | QT7, bước 5 | "Nhân viên mở cảnh báo, bấm vào xe trên bản đồ 2D hoặc cảnh 3D để xem chi tiết (FR-23)." | "Cảnh báo hiện trên bản đồ 2D và cảnh 3D với trạng thái *mới*. Nhân viên nhận việc (cảnh báo chuyển sang *đang xử lý*), bấm vào xe để mở panel xe; xử lý xong thì đóng cảnh báo (*đã xử lý*) (FR-27)." | QĐ5 | B |
| Q26 | QT7, bước 6 | "Nhân viên gửi lệnh từ xa: khóa, mở hoặc bật còi…" | Thêm: "Khóa một xe đang chạy thì giao diện hỏi lại trước khi gửi lệnh (FR-24)." | 28/11 hỏi lại | B |
| Q27 | QT7, Ngoại lệ "Cuối ca" | "Cuối ca: nhân viên xem các chuyến bị gắn cờ vi phạm từ ảnh trả xe, xác nhận hoặc bỏ cờ…" | "Cuối ca: nhân viên lọc danh sách chuyến theo cờ vi phạm, xét cờ trong chi tiết chuyến (FR-47, FR-53)…" | QĐ6 | B·FR |
| Q28 | QT7, thêm bước | — | Thêm: "Nhân viên xem dự báo số lượt thuê 7 ngày theo bãi và khung giờ, cùng gợi ý thêm, bớt xe, ở tab vận hành của báo cáo (FR-43)." | QĐ9; lệch #15 | B |
| Q29 | QT8, Tác nhân | "Quản trị viên, hệ thống, mô hình dự báo" | "Quản trị viên, hệ thống, dịch vụ email" | Lệch #16; QĐ10 | B |
| Q30 | QT8, bước 3 | "Tạo tài khoản nhân viên vận hành, gán vai trò (FR-32)." | "Tạo tài khoản nhân viên vận hành, gán vai trò; nhân viên nhận email có link đặt mật khẩu (FR-32)." | QĐ10 | B |
| Q31 | QT8, bước 5 | "Xem dự báo số lượt thuê 7 ngày tới…; làm theo gợi ý thêm/bớt xe ở bãi (FR-43)." | Giữ, thêm: "(nhân viên vận hành cũng xem, xem quy trình 7)". | QĐ9; lệch #15 | B |
| Q32 | QT8, thêm bước | — | Thêm: "Xem biểu đồ nhóm hành vi người thuê để tham khảo khi đặt bảng giá (FR-51)." | Lệch #16: thiếu FR-51 | B |
| Q33 | QT8, thêm bước | — | Thêm: "Chỉnh giá trị cấu hình (thời hạn OTP, thời gian đặt giữ, mốc mất kết nối, trọng số điểm lái, tốc độ giới hạn theo loại xe); mỗi lần sửa vào nhật ký (FR-55)." Yêu cầu liên quan thêm FR-51, FR-55 | FR-55 | B·FR |
| Q34 | Bảng tác nhân, dòng Thiết bị IoT | "…Trong môn học là trình giả lập" | "…Trong môn học là trình giả lập, có bảng điều khiển kịch bản để demo" | QĐ8 | T |
| Q35 | QT6, bước 5 | "Nhân viên sửa xe, ghi chú, đóng phiếu 'đã xong' và đưa xe ra khỏi bảo trì (FR-25)." | Giữ, thêm "(không đưa ra được khi còn phiếu nặng khác chưa xong)" | UC29 bản 25-11 | T |
| Q36 | Sơ đồ luồng chính (hình nhúng) | "luồng chính một Chuyến · 4 tác nhân, 2 điểm chặn" | Giữ nguyên; chỉ cần kiểm có cần thêm nhánh chọn điểm đến trước khi mở khóa | QĐ3 | T |

**Đếm cho doc Quy trình vận hành:** B = Q1, Q2, Q4, Q7, Q8, Q10, Q11, Q12, Q13, Q14, Q18, Q19, Q20, Q21, Q23, Q24, Q25, Q26, Q28, Q29, Q30, Q31, Q32 (23). B·FR = Q16, Q22, Q27, Q33 (4). T = Q3, Q5, Q6, Q9, Q15, Q17, Q34, Q35, Q36 (9).

---

## 4. Thứ tự áp và khối lượng

Áp **một lượt**, ngay sau cổng 1 và trước bước kiến trúc (cổng 2), để kiến trúc đọc tài liệu đã khớp.

| Bước | Việc | Tệp | Khối lượng ước tính |
| --- | --- | --- | --- |
| 0 | Ghi các câu trả lời cổng 1 vào `.memlog.md`; commit bản đang có của `docs/yeu-cau-he-thong.md` (đang có thay đổi chưa commit) | `.memlog.md`, git | 10 phút |
| 1 | Sửa PRD (nguồn chuẩn), rồi addendum | `prd.md`, `addendum.md` | 45 dòng PRD, 5 dòng addendum; khoảng 1 giờ |
| 2 | Sửa bản nộp theo PRD, rồi đồng bộ doc spec trên claude.ai | `docs/yeu-cau-he-thong.md`; doc DYALXt66wRMtxEjMn31kaB | 31 chỗ; khoảng 45 phút. Đối chiếu cuối: đếm FR theo từng mục (23 + 8 + 12 + 2 + 10 = 55) |
| 3 | Sửa mô hình use case: `uc-model.md` → `notes` (9 tệp sửa, 3 tệp mới) → `act` (6 sửa, 3 mới, 4 sửa chữ tùy chọn) → `uc` (p0, p1, p3, p7, p9); chạy `act.mjs`, `uc.mjs` đến khi hết cảnh báo | `docs/uml/src/*` | 9 sơ đồ hoạt động và 5 sơ đồ use case; khoảng 2,5–3 giờ (p0 đông nhất, script báo đường cắt) |
| 4 | Sửa DFD: `model.py` → `check.py` (range) → `layout2.json` → `python check.py` (phải 0 lỗi) → `spec2.py` → `ladder.mjs` | `docs/dfd/src/*`; ảnh trong `docs/dfd/` | 39 luồng thêm, khoảng 12 nhãn đổi, 3 tiến trình, 1 kho; xuất lại 11 ảnh; khoảng 1,5 giờ. Bản vá đã thử nằm ở `C:\Users\ngotr\AppData\Local\Temp\claude\44150528d09748d3\038a9feb-f4c6-430e-a2e9-76f4332fc9b9\scratchpad\dfdsim\patch_a.py` (thư mục tạm, có thể bị dọn) |
| 5 | Sửa doc "Quy trình vận hành" dưới dạng gợi ý để người làm đồ án chấp nhận từng chỗ | doc GSsYDvhXPbFtK11DVwBSuQ | 36 chỗ; khoảng 1 giờ |
| 6 | Cập nhật slide (danh sách bên dưới) | 4 bộ slide | khoảng 2–3 giờ |
| 7 | Cập nhật tài liệu UX cho khớp (cột FR/UC trong `sitemap.md`; ghi chú ở gate1 rằng D4, D5 đã áp) và ghi một dòng event vào `.memlog.md` | thư mục UX | 20 phút |

**Tổng ước tính:** khoảng 9–11 giờ làm việc, phần lớn là vẽ lại sơ đồ và slide.

**Slide phải cập nhật (chỉ liệt kê):**
- **Bộ use case** (SSWKnzmQDD479hYdGHC7o9, 62 slide):
  - slide sơ đồ use case tổng quát (p0);
  - slide phân rã nhóm 1 (p1), nhóm 3 (p3), nhóm 7 (p7), nhóm 9 (p9);
  - slide sơ đồ hoạt động UC04, UC05, UC07, UC09, UC27, UC30;
  - thêm 3 slide sơ đồ hoạt động UC47, UC48, UC49 (bộ thành khoảng 65 slide);
  - slide nào có câu đếm "46 use case" thì sửa số.

  Tùy chọn: UC03, UC11, UC34, UC41. Lời nói đi kèm lấy từ `notes/*.json`.
- **Bộ DFD** (JC3K9JJfUekV1j8623gXkW):
  - slide Diagram 0, 1, 2, 3, 4, 5, 5.6, 6, 7, 9;
  - slide danh mục kho (thêm D18; D12 thành kho toàn cục; D14 đổi phần "gồm");
  - slide nào ghi số tiến trình, số luồng hay phủ FR thì sửa số.
- **Hai bộ sơ đồ ngữ cảnh** (W8yPu6NbuTJFffgRTAEnb9 và GeZRZq9bsGXoWjE8qWcjYD):
  - thêm 5 luồng: ba luồng của Nhân viên vận hành, một luồng tới Người thuê, một luồng từ Quản trị viên;
  - đổi nhãn luồng tới Dịch vụ email.

  Phương án B thêm 2 luồng nữa.
- **Doc spec "Yêu cầu FR và NFR"** (DYALXt66wRMtxEjMn31kaB): sửa như bản nộp (bước 2).

Slide và giao diện không ghi mã đối chiếu (FR, UC, số DFD), đúng luật đã duyệt. Mã chỉ nằm trong các tệp nguồn.

---

## 5. Câu hỏi cho cổng 1

Mỗi câu có khuyến nghị. Trả lời bằng "theo khuyến nghị" là đủ cho câu nào đồng ý.

**Q1. Duyệt FR-53 (danh sách và chi tiết Chuyến bên quản trị, Nhân viên vận hành không thấy Cước)?**
*Khuyến nghị:* duyệt. Kiểm chứng của FR-15 và NFR-11 đã ngầm dựa vào màn này.

**Q2. Duyệt FR-54 (người thuê theo dõi khiếu nại và Báo hỏng của mình)?**
*Khuyến nghị:* duyệt. Độ khó Dễ, chỉ đọc dữ liệu có sẵn, khép vòng UJ-3.

**Q3. Duyệt FR-55 (màn Cấu hình) với danh sách đóng 6 nhóm:** thời hạn OTP, thời gian Đặt giữ, thời gian Khóa đăng nhập tạm thời, mốc mất kết nối, trọng số Điểm lái, tốc độ giới hạn theo Loại xe?
*Khuyến nghị:* duyệt với đúng danh sách này; xếp Vừa; làm ở bước 1. Nếu muốn giảm rủi ro thì phương án thay là để giá trị trong tệp cấu hình và bỏ màn QT-29.

**Q4. Trình giả lập: thêm FR-56, hay ghi là công cụ demo ngoài danh sách yêu cầu?**
*Khuyến nghị:* ghi là công cụ demo, không thêm FR (phương án A). Trình giả lập là tác nhân ngoài; đưa vào danh sách yêu cầu sẽ sinh luồng DFD sai bản chất và một yêu cầu chỉ đúng trong môn học.

**Q5. Các ngưỡng KPI giả định của dashboard (gate1 C4) có đưa lên màn Cấu hình không?**
*Khuyến nghị:* không. Đặt cứng trong mã và ghi là giả định trong báo cáo, để màn Cấu hình khớp đúng danh sách của FR-55. Khuyến nghị này khác khuyến nghị ở gate1 C4; nếu người làm đồ án muốn chỉnh được thì phải thêm vào câu yêu cầu của FR-55 và vào kiểm chứng.

**Q6. "Yêu cầu trả xe" giữa Chuyến ghi vào FR-42 (như sitemap) hay FR-26?**
*Khuyến nghị:* FR-26. Lý do: phủ được cả khi AI xếp nặng lẫn khi nhân viên nâng mức; không gắn vào FR AI; rút FR-42 không kéo theo tính năng này (mục 2.5).

**Q7. Bước hỏi lại khi khóa xe đang chạy: chỉ sửa FR-24, không sửa FR-40?**
*Khuyến nghị:* chỉ FR-24 (và UC27). FR-40 là lớp gửi lệnh xuống xe; ghi ở hai dòng trái luật "đúng một FR".

**Q8. Ma trận quyền ghi Nhân viên vận hành "Xem" danh mục Bãi xe, vùng, nhưng quyết định 28/11 ẩn hẳn mục "Bãi xe, vùng, giá" khỏi thanh bên của nhân viên. Sửa bên nào?**
*Khuyến nghị:* sửa ma trận (PRD và bản nộp) thành "xem danh sách Xe; thấy Bãi xe và vùng trên bản đồ"; giữ thanh bên như đã duyệt.

**Q9. Hành trình người dùng:**
- (a) sửa UJ-2 theo bản UX (scooter N-05, Giảng đường tới Tòa N1, 3.500đ; bước ảnh đội mũ thành câu "nếu là xe đạp điện…");
- (b) UJ-5 đổi "bãi ký túc xá" thành "Bãi tòa N1";
- (c) xác nhận cả năm hành trình theo `EXPERIENCE.md` và gỡ thẻ `[ASSUMPTION]` ở PRD §2.3.

*Khuyến nghị:* đồng ý cả ba.

**Q10. Giao dịch của mọi Ví (lệch #13, màn QT-16): không FR, không UC nào có. Giữ hay bỏ?**
*Khuyến nghị:* bỏ màn QT-16. Quản trị viên xem Giao dịch trong hồ sơ từng người thuê (đã có ở UC24 và FR-33). Sửa ô ma trận "Tất cả" như P15. Phương án thay: giữ màn và thêm một FR, tức FR mới thứ tư.

**Q11. Áp những sửa tùy chọn nào?**
*Khuyến nghị:*
- Nên áp:
  - FR-13 chỉ bãi gần nhất (P24);
  - FR-46 thêm bật còi (P32);
  - FR-34 chấp nhận kèm số tiền hoàn (P30);
  - PRD §10 thêm SM-5 và sửa SM-C2 (P42);
  - năm hệ thống ngoài (P10, Q2 đã là B);
  - các sửa chữ trong doc Quy trình vận hành.
- Không áp:
  - FR-43 "xe sẵn sàng đang đỗ" (P31), vì giao diện hiện cả hai số;
  - đổi tên UC41 và DFD 8.5 (U12, D27).
- Còn lại tùy ý.

FR-13, FR-46, FR-34 đều là tính năng giao diện đã có, nên thêm vào FR không tăng việc làm, chỉ tăng chỗ phải demo.

**Q12. DFD cho FR-54: tạo tiến trình 9.4 và đưa kho Khiếu nại (D12) thành kho toàn cục, hay đặt việc theo dõi vào tiến trình 4.3 (Cung cấp số dư và giao dịch)?**
*Khuyến nghị:* 9.4 và D12 toàn cục. Tiến trình rõ nghĩa hơn, Diagram 4 đã đủ 7 tiến trình, và cách này đã chạy thử 0 lỗi.
