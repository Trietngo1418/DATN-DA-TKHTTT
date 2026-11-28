# Giọng chữ cho deck sơ đồ use case và sơ đồ hoạt động

Người đọc: thầy và lớp môn HTTT ở UEH. Slide chỉ ghi nhãn và vài dòng ngắn; ghi chú thuyết trình là lời nói. Câu trong ngoặc kép là nguyên văn. Mã nguồn [..] ở cuối tệp.

## 1. Mang gì từ copy-vi.md sang

**Giữ:**
- danh sách từ sáo và lời khoe
- cấm "không chỉ… mà còn", gạch ngang dài, emoji, Viết Hoa Từng Chữ
- bảng văn dịch
- một việc, một cách gọi
- cách viết số và tiền
- hai bài thử: dịch ngược sang tiếng Anh, đọc to

**Bỏ hoặc đổi:**
- Bỏ gọi "bạn" và giọng bán hàng. Người nói xưng "em" hoặc "nhóm em", gọi "thầy".
- Đảo luật "không lộ từ nội bộ". *Tác nhân*, *use case*, *include* là từ phải dùng. Từ riêng của nhóm (sa bàn, trình giả lập) vẫn phải giải thích.
- Luật "nút là động từ + vật" chuyển thành luật đặt tên use case và hành động.
- Không nói "nhé" với thầy. Lời nói dùng "dạ", "ạ".
- Luật "thiếu hư từ" chỉ áp cho ghi chú, vì chữ trên slide là nhãn.

## 2. Người Việt viết loại này thế nào

**Tên sơ đồ.** Không có chuẩn chung.
- [HUIT]: "Sơ đồ Use Case hệ thống", "b. Bằng sơ đồ hoạt động"
- [TDTU]: "3.4 Mô hình use case", "3.4.2 Use case lập hóa đơn đặt phòng"
- [VB1]: "VD1:Biểu đồ hoạt động rút tiền tại cây ATM:". Cùng bài lại viết "VD1: Sơ đồ tuần tự của chức năng đăng nhập."
- [GD]: "Biểu đồ hoạt động đăng nhập", "Lược đồ phân rã hệ thống con"

Mẫu hay gặp: loại sơ đồ + tên use case viết thường. Không tìm được nguyên văn "sơ đồ use case phân rã".

**Tên use case.** Phần lớn là động từ + danh từ.
- Viết tốt: "Thêm khóa học", "Đổi mật khẩu" [FPT]; "Nhập hàng", "Đăng ký thành viên" [HUIT]
- Người thật cũng viết lỗi: "Xem Quản Lý Khóa Học", "Create Quizzes" [FPT]; "UC Quản lý KH" [TDTU]

**Tác nhân và luồng.**
- Câu mở đặc tả: "Use case này mô tả quy trình đăng nhập vào hệ thống." [TDTU]
- Bước có chủ ngữ là tác nhân: "Hệ thống yêu cầu người dùng nhập email và mật khẩu." [VB1]
- Luồng thay thế: "Tại bước 4, nếu quản lý không duyệt phiếu nhập, quá trình kết thúc." [HUIT]
- Các hàng của bảng đặc tả: "Tên use case / Tóm tắt / Tác nhân / Use case liên quan / Dòng sự kiện chính / Dòng sự kiện phụ / Điều kiện tiên quyết / Hậu điều kiện" [HUIT]

**Slide và lời nói.**
- [HUST]: "Mỗi slide không nên trình bày nhiều chữ (khoảng 5 – 7 dòng )"; "Nói chứ không phải là đọc bài"; "1 slide/1 phút"; "Cần dẫn nhập và chuyển tiếp khi chuyển vấn đề."
- [BV] chê thói quen "chăm chăm đứng đọc lại slide".
- Sinh viên thật nói: "Dạ nhóm em được dẫn dắt bởi thầy mentor…" [CAP]

**Slide của thầy** [G].
- Tiêu đề là nhãn: "Common Mistakes in Context Diagrams".
- Cuối slide có một câu chốt: "A clear context diagram shows one process, correct external entities, and properly labeled flows."
- Luật đặt tên: "processes should be labeled with active verb-noun phrases".

## 3. Dấu vết AI và văn mẫu

Phần lớn những thứ dưới đây người Việt cũng tự viết, có từ trước khi có AI. Trên slide, ai viết thì chúng vẫn là chữ thừa.

| Dấu vết | Bằng chứng | Sửa |
|---|---|---|
| hành trình, trải nghiệm liền mạch, nâng tầm, giải pháp toàn diện | S1 gọi là chữ "leng keng màu mè" | Nói hành động hoặc con số: "Trả xe tại 4 bãi" |
| tối ưu hóa, đảm bảo, một cách hiệu quả | Người thật cũng viết: "tối ưu hóa việc xây dựng menu" [CAP], "để đảm bảo sự tương phản tối đa" [HUST] | Chỉ giữ "đảm bảo" khi đi kèm một việc kiểm tra được. Bỏ "một cách + tính từ" |
| không chỉ… mà còn | S1. Người thật cũng viết: "không chỉ chú ý… mà còn cần chú ý" [HUE] | Nói thẳng vế sau |
| Khẩu hiệu hai vế | copy-vi | Đổi thành nhãn |
| Tiêu đề dùng dấu hai chấm để hé lộ | "Từ Ý Tưởng đến Code: Giải phẫu hệ thống…" [VB3] | Đổi thành nhãn. Dấu hai chấm chỉ dùng để tách loại sơ đồ với tên use case |
| Câu hỏi tu từ | Không hẳn là dấu AI: [HUST] và [HUE] dạy mở bài bằng câu hỏi | Ghi chú: tối đa một câu, ở đầu bài. Tiêu đề: không dùng |
| Bộ ba đều | S11; khẩu hiệu UEH | Đếm đúng số thật |
| "được… bởi", "việc + động từ" | S12, S3. Người thật cũng viết: "giúp việc xử lý cho hệ thống" [HUIT] | Viết chủ động: "Hệ thống gửi OTP" |
| Gạch ngang dài | S5, S11 | Dùng dấu phẩy hoặc dấu chấm. Gạch đầu dòng vẫn dùng |
| Emoji | Không có trong slide của thầy | Không dùng |
| Viết Hoa Từng Chữ | [ND30]; [FPT] viết lẫn "Xóa Học Viên" với "Thêm khóa học" | Viết hoa kiểu câu |
| "Chúng ta hãy cùng" | Giọng giảng viên: "chúng ta sẽ tiếp tục tìm hiểu" [HUST] | Dùng "Mời thầy xem…" |
| "Đây là…" ở đầu mọi slide | Suy luận, dựa trên luật chuyển ý của [HUST] | Dùng một lần, rồi đổi cách mở |
| Mở bài khuôn | "khi cuộc sống của mỗi người ngày càng được nâng cao" [HUIT] | Mở bằng chính hệ thống |
| Chen tiếng Anh lộn xộn | "Flow of event", "Actors:" [TDTU] | Tiếng Anh chỉ dùng cho thuật ngữ UML |

## 4. Luật

### 4.1 Tiêu đề slide
- Tiêu đề là nhãn, 3 đến 8 tiếng, không chấm cuối. Ví dụ: "Sơ đồ use case tổng quát", "Sơ đồ use case: Quản lý xe", "Sơ đồ hoạt động thuê xe", "Tác nhân của hệ thống".
- Câu chốt nếu có thì tối đa một câu, đặt dưới hình, dưới 15 tiếng, nói một sự thật: "Người thuê có 6 use case, 4 use case cần đăng nhập."
- Slide tối đa 7 dòng [HUST]. Chữ không tả lại hình.

### 4.2 Nhãn trong sơ đồ
- **Use case:** động từ + danh từ tiếng Việt, 2 đến 5 tiếng, viết hoa kiểu câu, nhìn từ phía tác nhân. Ví dụ: "Thuê xe", "Nạp tiền", "Báo hỏng xe".
  - "Quản lý X" chỉ dùng ở sơ đồ tổng quát. Khi phân rã thì tách thành "Thêm X", "Sửa X", "Xóa X" [FPT].
  - Không viết tắt, không ghép hai động từ.
- **Hành động:** động từ + vật, ví dụ "Quét mã QR", "Kiểm tra số dư". Tên làn bơi phải trùng tên tác nhân.
- **Điều kiện rẽ nhánh:** đặt trong [ ], hai nhánh bù nhau, ví dụ "[Đủ số dư]" và "[Không đủ số dư]". [VB3] có "[Hết hàng]". Không viết "Nếu" trong ngoặc. Luật này theo quy ước UML.

### 4.3 Ghi chú thuyết trình
- Xưng "em" hoặc "nhóm em", gọi "thầy" và "các bạn".
- Mở bài: "Dạ, em chào thầy và các bạn. Nhóm em trình bày sơ đồ use case và sơ đồ hoạt động của hệ thống thuê xe trong trường." Câu này là phán đoán, không có nguồn.
- "ạ" chỉ dùng ở lời chào, lời chuyển và lời cảm ơn. Câu ngắn, có hư từ: "Nhánh này thì hệ thống khóa xe lại luôn."
- Chỉ đúng chỗ trên hình: "nhánh dưới", "use case "Trả xe" bên phải". Gọi tên y như trên sơ đồ.
- Chuyển ý: "Tiếp theo em tách use case "Thuê xe" ra để thầy xem kỹ hơn."
- Chỉ rào đón khi có giả định thật, và nói một lần: "Nhóm em giả định mỗi xe có một mã QR." Phần chưa làm thì nói thẳng: "Phần đặt trước nhóm em chưa vẽ."
- Mỗi slide khoảng 1 phút [HUST].

### 4.4 Thuật ngữ
- **use case**: giữ tiếng Anh, viết thường giữa câu. Đây là cách sinh viên dùng nhiều nhất ([HUIT], [TDTU], [FPT], [SD]). "Ca sử dụng" thì nghe kiểu sách vở, chỉ gặp ở [VB1] và phần mô tả học phần của [SD]. Không viết "Usecase". "UC" chỉ dùng làm mã trong bảng đặc tả.
- **tác nhân**: dùng tiếng Việt ([HUIT], [TDTU], [FPT]). Không xen "actor".
- **sơ đồ**: dùng cho mọi loại sơ đồ, như [NEU] và [HUIT]. Không trộn với "biểu đồ" như [VB1].
- Tên tác nhân phải giống hệt nhau ở sơ đồ, slide và ghi chú.

### 4.5 Số và đơn vị
- Số đếm viết bằng số: "3 tác nhân". Không viết "1 số" [HUST]. Không viết "nhiều", ghi con số.
- Định dạng: "10.000đ", "15 phút", "1,5 km", "20%". Số phải khớp với đặc tả.

### 4.6 Viết hoa
- Viết hoa kiểu câu [ND30: "Viết hoa chữ cái đầu âm tiết thứ nhất của một câu hoàn chỉnh"]. Không in hoa cả tiêu đề [HUST].
- Tên riêng giữ nguyên: UEH, MoMo, QR.
- Tên use case nhắc trong câu thì đặt trong ngoặc kép.

## 5. Checklist cho từng slide

1. Tiêu đề là nhãn, 3 đến 8 tiếng, không chấm cuối.
2. Slide không quá 7 dòng.
3. Có tối đa một câu chốt, dưới 15 tiếng.
4. Không có từ nào trong danh sách sáo.
5. Không có "không chỉ… mà còn", câu hai vế hay bộ ba đều.
6. Không có "được… bởi", "việc + động từ" hay "một cách + tính từ".
7. Không có gạch ngang dài, emoji, Viết Hoa Từng Chữ.
8. Tên use case là động từ + danh từ tiếng Việt.
9. Tên làn bơi trùng tên tác nhân.
10. Điều kiện rẽ nhánh đặt trong [ ] và hai nhánh bù nhau.
11. "use case", "tác nhân", "sơ đồ" dùng thống nhất.
12. Số đếm viết bằng số và khớp đặc tả.
13. Ghi chú xưng "em", gọi "thầy".
14. Ghi chú có câu chuyển ý, không đọc lại chữ trên slide.
15. Đọc to hết trong 1 phút.

## Nguồn

- [G] Slide của thầy: `c:\Users\ngotr\Desktop\DATN\IS.Week 3.pdf.pdf`. Câu "Concrete Example: Complete Use Case Diagram" do người giao việc đưa, không có trong tệp này.
- [HUIT] Mẫu bài tập nhóm PTTK HTTT, ĐH Công Thương TP.HCM, 2025: https://docs.google.com/document/d/19RUDv9pdXSwgSxyfZdViY-ETFECmj9lm/
- [TDTU] Đồ án HTTT doanh nghiệp, ĐH Tôn Đức Thắng, 2019: https://cs.sharelatex.com/articles/phan-tich-va-thiet-ke-he-thong-quan-ly-khach-san/gjgjhkvvcqph.pdf
- [FPT] Tài liệu dự án, FPT PolySchool, 2025: https://docs.google.com/document/d/1D4aZh4q3WyaLdFglPdBVjHTB53_ZsJf5gDKmVhKSMfU/
- [VB1] https://viblo.asia/p/phan-tich-thiet-ke-he-thong-thong-tin-su-dung-bieu-do-uml-phan-2-0bDM6wpAG2X4
- [VB3] https://viblo.asia/p/tu-y-tuong-den-code-giai-phau-he-thong-qua-cac-bieu-do-uml-erd-G24B8GyOLz3 (có thể có AI hỗ trợ viết)
- [GD] https://docs.google.com/document/d/1xYoC7RI4Tm_ex6WRKsubfsWZmNHkwyKRUFLRHom-9pA/ và https://docs.google.com/document/d/1_GLSlEEL401t5qvXVLtcParRF790TMa3/ (hai tài liệu nay đã bị gỡ hoặc khóa, chữ lấy từ đoạn trích của công cụ tìm kiếm)
- [SD] https://saodo.edu.vn/uploads/about/ctdt2020-cntt/dcct/53.cntt018_compresspdf.pdf
- [NEU] https://saa.neu.edu.vn/images/ckeditor/files/Thong%20bao/ais%202.pdf
- [HUST] https://users.soict.hust.edu.vn/huonglt/IT/Bai%205-Viet%20bao%20cao%20va%20Thuyet%20trinh.pdf
- [CAP] https://coda.io/@zeano/capstone-project/slide-3 (công cụ đọc trích lại)
- [HUE] https://csdlkhoahoc.hueuni.edu.vn/data/2023/8/HUONG_DAN_NGUOI_HOC_TO_CHUC_HOAT_DONG_THUYET_TRINH.docx
- [BV] https://www.brandsvietnam.com/congdong/topic/328656-Su-that-ve-PowerPoint-Lam-cho-bai-thuyet-trinh-tro-nen-te-hon (qua kết quả tìm kiếm)
- [ND30] https://cdn.thuvienphapluat.vn/phap-luat/2022-2/CTNN/phu-lucviethoa.pdf
- S1, S3, S5, S11, S12: xem `c:\Users\ngotr\Desktop\DATN\.claude\skills\design-hybrid\references\copy-study-vi.md`

**Giới hạn:** Không tìm được nghiên cứu nào đo cụm từ AI trong văn học thuật tiếng Việt. Không tìm được slide HTTT nào của UEH. Mẫu lời nói của sinh viên chỉ có [CAP] và [HUE].
