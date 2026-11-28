---
title: "Cổng duyệt 1 – Điểm còn mở của UX"
created: 2026-11-28
updated: 2026-11-28
spines:
  - DESIGN.md
  - EXPERIENCE.md
---

# Cổng duyệt 1: điểm còn mở của UX

Tệp này gom mọi điểm người làm đồ án cần quyết ở cổng duyệt 1, sau khi hai tệp spine đã chốt ngày 28/11/2026. Mỗi điểm có nguồn, câu hỏi và khuyến nghị. Trong lúc chưa quyết, bản dựng theo khuyến nghị; điểm nào người làm đồ án đổi thì sửa spine và ghi vào `.memlog.md`.

Có 42 điểm, chia sáu nhóm: A chữ đợt 2 (12), B phần còn lại sau critique (10), C giả định (11), D lệch với PRD và tài liệu (6), E màn chỉ có spine (1), F việc chuyển sang cổng 2 (2). Năm điểm nên quyết trước nằm ngay dưới đây.

## Năm điểm nên quyết trước

1. **Duyệt đợt chữ 2 của trang mở đầu và app (A1),** gồm cả tên của thao tác cuối chuyến (A7). Chữ đã nằm trên bảng phân cảnh, màn mẫu và bản thử; nếu không duyệt thì phải chép lại từ bản sao lưu trước khi dựng.
2. **Hành trình của Lan lệch PRD (D1).** PRD kể Lan đi xe đạp điện tới tòa B; toàn bộ màn mẫu và trang mở đầu dùng scooter N-05 tới Bãi tòa N1. Cần chọn sửa PRD hay giữ hai phiên bản.
3. **Giả định người thuê dùng laptop (C1):** mở khóa bằng nhập mã xe, kết thúc chuyến phải làm trên điện thoại.
4. **Cảnh hạ cánh của trang mở đầu (B2):** tầm thành phố với ba cơ sở, hay Cơ sở N có thẻ xe.
5. **Bộ sửa tài liệu và bốn FR mới (D4, D5),** vì cổng 1 cũng là nơi duyệt từng FR mới.

## A. Chữ đợt 2 (`.working/redo4/copy2.md`, mục 5)

Agent giám đốc thẩm mỹ chọn và áp đợt chữ này ngày 28/11 theo quyền người làm đồ án giao. Mỗi tệp đã sửa có bản sao lưu `*.copy2-before.*`.

**A1. Duyệt cả đợt chữ 2.** Tiêu đề mới cho nhịp 1, 2a, 4, 5b, nhãn 5a, chữ bảng nhịp 6, thẻ cước chốt nhịp 4 và 22 chỗ sửa trong app (bảng ở `copy2.md` mục 2 và 4).
*Khuyến nghị:* duyệt. Mọi dòng đã qua lint (0 lỗi, 0 cảnh báo), đã sửa hai lỗi sai sự thật bắt buộc (lời hứa "đúng bằng cước ước tính" ở nhịp 4 và câu hai vế ở nhịp 5), và cả trang đọc nối thành một mạch gỡ từng nỗi lo.

**A2. "Mã QR mờ vẫn mở được xe" có vần mờ và mở.**
*Khuyến nghị:* giữ. Nếu đọc lên thấy giống câu chơi chữ do máy viết thì đổi sang "Mã QR trầy vẫn mở được xe" (đã qua lint).

**A3. "Đi xe sang tận cơ sở B"** dùng chữ "tận" kiểu miền Nam và chỉ gọi tên cơ sở B.
*Khuyến nghị:* giữ, vì cảnh đang bay đúng tới cơ sở B và chữ "tận" cho thấy quãng xa. Phương án thay có số: "Cơ sở N sang B chừng 35 phút".

**A4. 35 phút (N sang B, xe đạp điện) và 20 phút (B sang A, xe đạp) là số ví dụ,** suy từ quyết định giá ngày 27/11, chưa đo trên đường thật.
*Khuyến nghị:* giữ trên trang với chữ "chừng", và để chân trang ghi số liệu chỉ để minh họa. Khi có số đo thật thì thay.

**A5. Nhịp 2b và 5a không có tiêu đề.**
*Khuyến nghị:* giữ không tiêu đề. 2b đã có thẻ cước ước tính là con số lớn của nhịp; 5a là cú máy rộng nhất trang, để hình tự nói.

**A6. Chữ "bãi nào" xuất hiện ở nhịp 4 và nhịp 6.**
*Khuyến nghị:* giữ như một lời gọi lại có chủ ý. Nếu thấy lặp thì đổi nhịp 4 thành "Trả xe ở bãi khác cũng được".

**A7. Một việc đang có hai tên: "Kết thúc chuyến" và "Trả xe".** Nút trên màn chuyến hiện là "Kết thúc chuyến" theo quyết định 27/11; audit chữ đề xuất "Trả xe".
*Khuyến nghị:* giữ "Kết thúc chuyến" trên nút, vì đó là tên trong PRD, use case và tài liệu nộp, và nút này mở cả chuỗi trả xe (vị trí, ảnh, khóa). Dùng "trả xe" cho các bước bên trong và cho chữ trên trang mở đầu.

**A8. Chưa có chữ cho lúc AI không thấy mũ bảo hiểm** (màn chụp ảnh đội mũ).
*Khuyến nghị:* dùng câu audit đề xuất: "Chưa thấy mũ bảo hiểm trong ảnh, bạn đội mũ vào rồi chụp lại." Thêm trạng thái này vào màn khi dựng.

**A9. Ba dòng nhỏ ở trang mở đầu chưa sửa:** "cạnh mặt bắc giảng đường" (cần xem thực địa), chú giải "Vùng scooter", thẻ xe trên điện thoại "82% · 40 m" thiếu chữ "Pin".
*Khuyến nghị:* đổi chú giải thành "Scooter chạy trong vạch", thêm chữ "Pin" vào thẻ, và tạm bỏ chữ "mặt bắc" (chỉ ghi "cạnh giảng đường") cho tới khi xem thực địa.

**A10. `build.mjs` của bảng phân cảnh có thêm một dòng lọc bản sao lưu.**
*Khuyến nghị:* giữ. Đây là việc kỹ thuật, không ảnh hưởng nội dung.

**A11. `90-tail.html` của bảng phân cảnh còn ghi câu nhịp 5 cũ là "câu đã duyệt" và nhắc nút "Xem xe gần bạn".**
*Khuyến nghị:* để nguyên vì đó là nhật ký của bản đã duyệt, nhưng thêm một dòng ghi rằng chữ hiện hành nằm ở `EXPERIENCE.md`.

**A12. Cỡ chữ trong `v4.css` đã đổi** (`.t1` từ 124 xuống 112, `.t5` từ 86 lên 108) để vừa chữ mới.
*Khuyến nghị:* giữ; đảo ngược được bằng `v4.copy2-before.css`.

## B. Phần còn để quyết sau critique (`.working/redo4/critique/critique.md`)

Các câu 3.1 tới 3.9, 3.11, 3.12 đã có quyết định ngày 28/11 (memlog). Câu 3.13 (frontmatter DESIGN.md) đã xử lý trong lượt chốt spine. Còn lại:

**B1. Thẻ "24 KM" ở nhịp 1 của bản thử v4 có nền trong mờ,** tức kính mờ bọc chữ trên cảnh, trái `DESIGN.md`. Quyết định ngày 28/11 chỉ sửa chữ phụ, chưa nói tới thẻ.
*Khuyến nghị:* đổi thẻ sang thẻ trắng đặc `{colors.card}` có đường dẫn tới xe, như các thẻ nổi khác. Làm ở giai đoạn dựng.

**B2. Cảnh hạ cánh ở nhịp 6.** Bảng phân cảnh và bản thử hạ ở tầm thành phố với ba cơ sở; giao diện khổ 1440 hạ ở Cơ sở N với bảng ba bãi và thẻ xe.
*Khuyến nghị:* máy quay hạ ở tầm thành phố để khép vòng với nhịp 5, rồi bản đồ tự sà xuống Cơ sở N (cơ sở đang chọn mặc định) ngay khi giao diện trượt vào, để bảng "Bãi nào còn xe" có ba bãi thật để trả lời.

**B3. Nhịp 3 của bản thử v4 đặt chữ bên phải trên nền cây rậm;** bản phác đặt chữ bên trái có màn mờ.
*Khuyến nghị:* theo bản phác (chữ bên trái, màn mờ từ mép trái), như luật chữ trên cảnh trong `DESIGN.md`.

**B4. Chip dưới số KPI dùng chữ mono in hoa và xuống hai dòng** ("TÒA N1 · HẠN 60 / PHÚT").
*Khuyến nghị:* đổi chip sang chữ thường cỡ 12px, hoặc đưa ngưỡng xuống dòng chữ phụ dưới số.

**B5. Nút "Xuất Excel 14 ngày" nằm lạc dưới cuối bảng doanh thu.**
*Khuyến nghị:* đưa lên thanh lọc, cạnh ô chọn khoảng ngày.

**B6. Điện thoại trên trang mở đầu (cho Khách) lại hiện ảnh đại diện "LA" và chuông của người đã đăng nhập.**
*Khuyến nghị:* đổi màn điện thoại thành màn của Khách: không có ảnh đại diện, chuông và số dư; nút đáy là "Đăng nhập".

**B7. Nửa dưới tab Nhóm hành vi đang trống.**
*Khuyến nghị:* không thêm nội dung ngoài PRD; chia bảng nhóm thành số tuyệt đối (số người, số chuyến, doanh thu) như yêu cầu nhóm hành vi đã có.

**B8. Panel xe chưa hiện lệnh gần nhất** (ai gửi, lúc nào, kết quả), trong khi dữ liệu đã có từ nhật ký và lệnh xe.
*Khuyến nghị:* thêm một dòng "Lệnh gần nhất" vào panel xe. Không cần FR mới.

**B9. Chưa có quy tắc gộp và giãn cảnh báo lặp** (ví dụ cùng một xe báo mất kết nối nhiều lần).
*Khuyến nghị:* gộp cảnh báo cùng xe, cùng loại thành một dòng trong hàng việc khi dòng cũ chưa đóng; ghi ngưỡng giãn ở màn Cấu hình.

**B10. Ghim xe chồng nhau trong cảnh 3D khi một bãi có nhiều xe.**
*Khuyến nghị:* trong cảnh 3D chỉ hiện ghim bãi có số xe; chấm từng xe chỉ hiện khi máy quay sà xuống bãi đó hoặc khi xe có cảnh báo.

## C. Giả định cần xác nhận ([ASSUMPTION] trong hai spine và memlog)

**C1. Người thuê dùng laptop** mở khóa bằng nhập mã xe, còn kết thúc chuyến phải làm trên điện thoại vì cần chụp ảnh xe trong bãi (memlog 27/11; người làm đồ án chưa phản đối).
*Khuyến nghị:* xác nhận. Laptop không có camera sau để quét QR hay chụp xe; giữ màn chuyến trên laptop ở chế độ xem và câu nhắc "Kết thúc chuyến trên điện thoại".

**C2. Cao dòng chữ display 0,95** (không dưới 0,93) thay cho 0,9 của style gốc và của vài màn mẫu.
*Khuyến nghị:* xác nhận. Con số lấy từ bản thử khối xám đã duyệt và từ quyết định "giãn dòng đủ chỗ cho dấu" ngày 27/11.

**C3. Viền mực quanh chấm pin yếu và chấm bảo trì** để đạt tương phản 3:1 trên thẻ trắng (2,4:1 và 3,4:1 hiện tại).
*Khuyến nghị:* chấp nhận; chỉ là viền 1px, không đổi màu trạng thái đã duyệt.

**C4. Các ngưỡng KPI có ghi [giả định]:** đỏ dưới 85% cho xe dùng được; hạn nhận việc 5 phút, 10 phút, 4 giờ, 1 ngày và hạn xong 7 ngày, 24 giờ trong hàng việc; pin 20–30% là vàng; xe nằm không từ 24 giờ; hiện 3 xe nguy cơ hỏng; chuyến mỗi xe 2–6 là bình thường; tỉ lệ sử dụng cao điểm trên 70% hoặc dưới 10%; tỉ lệ hoàn tiền trên 3%; nhóm có tỉ trọng chuyến gấp đôi tỉ trọng người.
*Khuyến nghị:* nhận làm ngưỡng mặc định, đặt ở màn Cấu hình để Quản trị viên chỉnh được, và ghi rõ trong báo cáo đồ án là ngưỡng giả định (căn cứ ở `dashboard-audit.md`).

**C5. Sản phẩm chỉ có chế độ sáng.**
*Khuyến nghị:* xác nhận. Style đã chọn là style sáng, trang mở đầu đã chốt không dùng nền tối, và PRD không có yêu cầu chế độ tối.

**C6. Điểm chuyển bố cục app người thuê giữa điện thoại và laptop là 1024px.**
*Khuyến nghị:* chấp nhận 1024px; dưới mức đó dùng bố cục điện thoại.

**C7. Trạng thái rỗng, trạng thái đang tải cảnh 3D và đường lùi khi không có WebGL ở app và web quản trị** (công tắc 3D bị tắt kèm câu giải thích, thẻ xe dùng ảnh tĩnh) chưa có màn mẫu.
*Khuyến nghị:* chấp nhận cách ghi trong `EXPERIENCE.md`, mục State Patterns; chữ cụ thể viết khi dựng và qua lint.

**C8. Luật đọc màn hình, bàn phím, giảm chuyển động ở app và web quản trị, và vài luật tương tác chung** (không có thao tác chỉ dùng được khi rê chuột, hộp thoại không chồng lên nhau, Esc đóng lớp trên cùng) là đề xuất của lượt chốt spine.
*Khuyến nghị:* chấp nhận; đây là mức sàn thông thường, không phát sinh màn mới.

**C9. Trạng thái mất mạng của PWA chưa có quyết định.**
*Khuyến nghị:* khi mất mạng thì hiện một dải báo ở đầu màn, khóa nút quét và nút kết thúc chuyến (vì cần máy chủ xác nhận), giữ số cước cuối cùng đã nhận. Không làm chế độ ngoại tuyến đầy đủ.

**C10. Âm thanh trên trang mở đầu chưa có quyết định ở lần làm lại thứ tư** (bản cũ có nút bật tiếng; các mẫu cũ như Hubtown không còn ràng buộc).
*Khuyến nghị:* không làm âm thanh trong bản này, để dồn sức cho hình và máy quay.

**C11. Khối "Tổng kết ca"** của audit KPI (cuối ca: số việc đã đóng, còn mở, thời gian nhận việc) chưa nằm trong năm thay đổi đã áp.
*Khuyến nghị:* để ngoài phạm vi bản này; hàng việc lọc "từ ca trước" đã đủ cho bàn giao ca.

## D. Lệch giữa UX và PRD, tài liệu nộp

**D1. Hành trình UJ-2 của Lan.** PRD: Lan chạm xe đạp điện (pin 64%, 18 km), chụp ảnh đội mũ, đi tới bãi cạnh tòa B. UX: Lan thuê scooter N-05 ở Bãi giảng đường, đi 0,5 km tới Bãi tòa N1, cước 3.500đ; nhánh xe đạp điện là bước phụ.
*Khuyến nghị:* sửa UJ-2 trong PRD theo bản UX (scooter, Cơ sở N), và giữ bước chụp ảnh đội mũ thành câu "nếu là xe đạp điện thì…" để vẫn phủ yêu cầu ảnh đội mũ. Lý do: trang mở đầu, app và web quản trị đã dùng chung một bộ số quanh chuyến N-05.

**D2. Tên nhân vật trên màn mẫu là "Lan Anh"** (ảnh đại diện "LA"), trong khi PRD gọi là "Lan".
*Khuyến nghị:* coi "Lan Anh" là họ tên đầy đủ hiện trên hồ sơ; trong tài liệu và lời thuyết trình vẫn gọi "Lan".

**D3. UJ-5 nhắc "bãi ký túc xá",** nhưng IA chỉ có ba bãi ở Cơ sở N và chưa đưa ký túc xá lên bản đồ (PRD chỉ phục vụ cơ sở A, B, N).
*Khuyến nghị:* sửa UJ-5 thành một bãi có thật trong bộ số mẫu, ví dụ Bãi tòa N1 (đang thiếu xe lúc cao điểm).

**D4. Bộ sửa tài liệu dồn lại** (PRD, bản nộp `docs/yeu-cau-he-thong.md`, use case, DFD, doc Quy trình vận hành). Danh sách chính ở `.working/redo4/sitemap.md` mục 6 và 7. Các mục thêm sau khi sitemap chốt:
- UC27, FR-24, FR-40: bước hỏi lại khi khóa xe đang chạy;
- FR-27, UC30, kho D14: cảnh báo có trạng thái mới, đang xử lý, đã xử lý, kèm thời điểm và người nhận việc;
- PRD §10: SM-C2 thành số đo được, thêm SM-5 cho vận hành trên dữ liệu giả lập;
- FR-43 (tùy chọn): đếm "xe sẵn sàng đang đỗ" thay vì "xe đang đỗ";
- mô tả xe: có giá kẹp điện thoại trên ghi đông;
- UC07 và DFD 1.7: email đặt mật khẩu cho nhân viên mới;
- FR-20 và kho D9: sáu loại thông báo;
- các chỗ lệch sitemap mục 6 còn ghi "chưa có quyết định": số 2 (đăng nhập khi chưa kích hoạt), 4 (chỉ bãi gần nhất khi trả sai chỗ chưa có FR), 7 (tên và luồng xử lý khiếu nại), 8 (hạ báo hỏng nặng xuống nhẹ), 10 (bật còi từ cảnh 3D), 11 (dock sạc), 12 (Nhân viên vận hành xem bãi, vùng, bảng giá), 13 (giao dịch của mọi ví), 16 (doc Quy trình vận hành cũ), 17 (bản nộp thiếu so với PRD).
*Khuyến nghị:* làm một lượt sau cổng 1, theo hướng sửa đã ghi trong sitemap mục 6; với các chỗ "chưa có quyết định" thì theo bộ use case bản 25-11, riêng số 4 và số 10 thì bổ sung vào FR-13 và FR-46 vì giao diện đã có hai tính năng đó.

**D5. Bốn FR mới cần duyệt từng cái:** danh sách và chi tiết chuyến bên quản trị (có lọc cờ vi phạm, ẩn cước với Nhân viên vận hành); người thuê theo dõi khiếu nại và phiếu báo hỏng; màn Cấu hình của Quản trị viên; điều khiển Trình giả lập. Ngoài ra, "Yêu cầu trả xe" giữa chuyến hiện chưa có FR.
*Khuyến nghị:* duyệt cả bốn, mỗi tính năng gói đúng một FR có cột kiểm chứng demo được. Với "Yêu cầu trả xe", không thêm FR mà bổ sung vào FR-42 như sitemap đã ghi.

**D6. PRD §2.3 ghi năm hành trình là [ASSUMPTION],** người làm đồ án chưa xác nhận từng hành trình.
*Khuyến nghị:* xác nhận năm hành trình theo bản viết trong `EXPERIENCE.md` mục Key Flows, sau khi quyết D1 và D3.

## E. Màn chỉ có spine, chưa có hình mẫu

**E1.** Khoảng 30 màn chỉ có spine (bảng ở `EXPERIENCE.md`, mục Information Architecture), đáng kể nhất là nhóm đăng ký, kích hoạt, đăng nhập; nhóm ví, nạp tiền, lịch sử, khiếu nại, báo hỏng, thông báo trên điện thoại; và các màn danh mục, cấu hình, trình giả lập của web quản trị.
*Khuyến nghị:* không phác thêm ở bước UX. Khi dựng, mỗi story có giao diện tự dựng màn theo spine và qua agent giám đốc thẩm mỹ; riêng nhóm đăng ký và kích hoạt (Flow 1) nên được phác trước khi dựng vì đó là lần đầu tân sinh viên gặp sản phẩm.

## F. Chuyển sang cổng 2 (kiến trúc)

**F1. Công nghệ 3D:** thử WebGPURenderer với R3F 9 hay giữ WebGL; công cụ dựng máy quay (spline tự viết, GSAP, Theatre.js); quy trình sinh mô hình lúc build (`research-3d.md`).
*Khuyến nghị:* làm một bản thử trên đúng cảnh xe trong studio trước khi chốt, như research đã đề xuất.

**F2. Thư viện bản đồ 2D và việc khớp nhịp 6.** Khung cuối của cảnh 3D trang mở đầu phải trùng từng điểm với lớp bản đồ bấm được; bản đồ người thuê và bản đồ đội xe dùng chung thư viện.
*Khuyến nghị:* chọn một thư viện bản đồ vector cho cả hai bản đồ, và dựng mặt nổi nhịp 5, 6 từ cùng dữ liệu OSM để hai lớp chung hình học.
