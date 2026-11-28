# PRD Quality Review — PRD – Hệ thống chia sẻ xe hai bánh UEH

*Mức nghiêm ngặt được hiệu chỉnh theo bối cảnh: đồ án môn HTTT, một người làm, GV trừ điểm mỗi yêu cầu đã liệt kê mà không demo được. Vì vậy mỗi FR/NFR được xem là một cam kết chấm điểm, và cột "Kiểm chứng" được đọc như tiêu chí nghiệm thu.*

## Overall verdict

Tài liệu này mạnh ở những phần ít PRD làm tốt: thuật ngữ chặt, NFR có ngưỡng số, phạm vi và "Không làm" ghi rõ, chỉ số đối trọng có thật, và lý do pháp lý cho việc dùng nhiều loại xe được nói thẳng. Rủi ro tập trung ở cơ chế tiền và thiết bị. Cước, tức tính năng tạo khác biệt và là điều kiện của SM-2, chưa có công thức. Chưa có luật xử lý khi Cước vượt số dư. Các mốc thời gian của Thiết bị IoT (5 phút/lần, ≤ 10 giây, 30 giây, ≤ 2 giây) mâu thuẫn nhau. Ba lỗ này nằm đúng trên luồng chính, nên nếu không vá trước khi chia story thì "trừ đúng số Cước" không có đáp án để đối chiếu khi demo. Ngoài ra, danh sách nộp GV, mẫu số của SM-1, chưa được chốt dù file gốc đã bị sửa.

## Decision-readiness — adequate

Phần lớn quyết định được nêu thẳng và có lý do: dùng ba Loại xe vì Luật 36/2024 (§1), AI chấm Ảnh trả xe nhưng không chặn kết thúc Chuyến "vì Cước vẫn đang chạy và AI có thể chấm nhầm" (§4.3), AI được chặn mở khóa khi không thấy mũ "vì lúc đó chưa phát sinh tiền" (NFR-20), cảnh 3D chỉ cam kết cho cơ sở N (§4.8), không chia tầng bắt buộc/mở rộng (§8.1). Các câu hỏi mở đều thật sự còn mở. Câu 1 đã chốt được gạch đi thay vì để lửng.

Điểm yếu nằm ở quyết định có tác động lớn nhất tới điểm số: lấy danh sách nào làm cam kết với GV. PRD coi đó là chuyện bên lề (Câu hỏi mở 4, dòng cuối bảng Rủi ro). Thực tế đây là quyết định chi phối SM-1 và toàn bộ rủi ro trừ điểm.

### Findings

- **[high]** Danh sách nộp GV chưa chốt, mà nó là mẫu số của SM-1 (§11 Câu hỏi mở 4, §7 dòng cuối, §10 SM-1). Câu hỏi 4 vẫn hỏi "có cập nhật `docs/yeu-cau-he-thong.md` theo các mục ⟳ không?", nhưng trong cây làm việc file này đã bị sửa (chưa commit): đã thêm FR-47, FR-48, NFR-24 và các dòng ⟳. Bản đã commit vẫn là 46 FR, 23 NFR, chỉ có scooter và "5 tính năng AI". Vậy câu hỏi thật là *GV có nhận bản sửa không, và nhận bản nào*. Nếu GV chỉ giữ bản cũ thì các yêu cầu ⟳ (FR-07, FR-27, FR-30, FR-35…) lệch với thứ GV sẽ chấm. Nếu GV nhận bản mới thì số cam kết tăng từ 69 lên 72. PRD không chỉ ra rằng lần nộp lại này cũng là dịp duy nhất để *bớt* cam kết: chỉ cần tối thiểu 20 yêu cầu, và §7 tự nhận rủi ro số một là "48 FR và 24 NFR cho một người". SM-C1 chỉ cấm thêm, không xét bớt. *Fix:* đổi Câu hỏi mở 4 thành một quyết định có hai nhánh: (a) nộp lại bản mới, và quyết định luôn có cắt các yêu cầu Khó/rủi ro hay không; (b) giữ bản cũ, và khi đó ghi rõ FR-47, FR-48, NFR-24 cùng các thay đổi ⟳ là ngoài danh sách chấm. Gắn `[NOTE FOR PM]` tại §8.1.
- **[medium]** Chưa quyết nền tảng app người thuê (§4.10 "App/web người thuê", FR-06 Kiểm chứng "Mở app ở chế độ ẩn danh", FR-28 "QR … quét được bằng app"). "Chế độ ẩn danh" ngụ ý web chạy trên trình duyệt. Addendum lại nhắc "kế hoạch app Flutter". Quét QR bằng camera, chụp Ảnh đội mũ/Ảnh trả xe và quyền vị trí (NFR-05) đều phụ thuộc lựa chọn này, và NFR-01/NFR-02 được đo trên nó. *Fix:* chốt "web di động (PWA)" hoặc "app native" ở §4.10, hoặc đưa thành câu hỏi mở cho giai đoạn kiến trúc kèm hạn chốt.

## Substance over theater — strong

Ít đồ trang trí. Năm JTBD đều dẫn tới tính năng cụ thể. Việc đưa "Người làm đồ án" vào làm một bên liên quan (§2.1) là trung thực và giải thích được nhiều lựa chọn phạm vi. Năm UJ có tên người, tình huống và nhánh lỗi. NFR gần như đều có ngưỡng (≤ 2 giây, ≥ 30 FPS, MAPE ≤ 30%, 5 lần/15 phút), không có câu kiểu "hệ thống phải bảo mật". Phần Tầm nhìn gắn với UEH, với các cơ sở A/B/N và với luật Việt Nam, nên không thể đem dán vào PRD khác.

### Findings

- **[low]** Phần khác biệt liệt kê tính năng thay vì giá trị cho người dùng (§1 đoạn 3). Câu "tính cước theo tuyến tối ưu thay vì chỉ theo thời gian; bảy tính năng AI…; cảnh 3D" nói hệ thống có gì, chưa nói người thuê được gì. Chỉ JTBD ở §2.1 ("cần biết trước chi phí") mới ngầm cho thấy lý do của việc tính cước theo tuyến. Với môn học, "bảy tính năng AI" là điểm cộng khi bảo vệ, nhưng đó là lý do của người làm đồ án chứ không phải của người thuê. *Fix:* thêm một mệnh đề: "Người thuê biết trước Cước trước khi đi, và không bị tính thêm khi kẹt đường" (nếu đúng với công thức được chốt).

## Strategic coherence — adequate

Luận điểm đọc được: những quãng đi ngắn trong và giữa các cơ sở UEH, cộng với ràng buộc pháp lý, dẫn tới hệ thống nhiều Loại xe có Vùng hoạt động theo Loại xe. Thứ hai, luận điểm thật của đồ án: "mọi yêu cầu demo được". Chỉ số thành công đo đúng luận điểm thứ hai (SM-1, SM-2 với cả ba Loại xe). Ba chỉ số đối trọng (SM-C1..C3) đều có đối tượng cụ thể. Ít PRD làm được điều này. Thứ tự làm ở §8.1 đi theo độ khó, hợp với luận điểm "đừng để mất điểm".

### Findings

- **[medium]** Tính năng tạo khác biệt lại được làm sau cùng và định nghĩa yếu nhất (§1, §8.1 bước 3, FR-11/FR-14, Câu hỏi mở 5). "Tính cước theo tuyến tối ưu" là điểm khác biệt đầu tiên so với TNGo, nhưng FR-11 và FR-14 bị xếp vào bước 3. Trong khi đó bước 1 đã làm "thuê, trả, Ví". Như vậy luồng chính sẽ được dựng với một công thức Cước tạm, rồi viết lại khi làm FR-14, và SM-2 ("Ví bị trừ đúng Cước") được kiểm chứng trên công thức nào thì chưa rõ. *Fix:* chốt ngay công thức Cước cơ bản (phí mở khóa + phút + km theo thực tế) cho bước 1, và mô tả FR-14 như một lớp thay phần km bằng Tuyến gợi ý, để bước 3 không phải viết lại luồng tiền.

## Done-ness clarity — thin

Cột "Kiểm chứng" là một lựa chọn tốt cho bối cảnh này, và nhiều dòng là điều kiện đạt thật (FR-01, FR-10, FR-24 "≤ 10 giây", FR-30, FR-35, FR-44 "≤ 1 phút", FR-47, NFR-04, NFR-09). Nhưng có ba lỗ trên luồng chính khiến người viết story không biết thế nào là "đạt": công thức Cước, trường hợp Cước vượt số dư, và chuỗi thời gian của Thiết bị IoT. Thêm vào đó là một nhóm dòng Kiểm chứng chỉ là thao tác hoặc chỉ phủ một phần yêu cầu.

### Findings

- **[critical]** Cước không có công thức, nên "trừ đúng số Cước" không có đáp án (§3 "Cước", FR-13, FR-14, FR-35, SM-2). Thuật ngữ chỉ nói "tính theo Bảng giá và Tuyến gợi ý, hoặc theo quãng đường thực tế nếu đi lệch tuyến". Bảng giá có ba thành phần (phí mở khóa, đơn giá/phút, đơn giá/km), nhưng PRD không nói: (1) phần /phút dùng thời gian thực tế hay thời gian ước tính của Tuyến gợi ý; (2) Chuyến không chọn điểm đến (FR-11 không bắt buộc, UJ-2 chọn điểm đến *sau* khi mở khóa) thì tính thế nào; (3) Người thuê trả xe ở Bãi xe khác điểm đến đã chọn thì sao; (4) "lệch tuyến" là gì (đã treo ở Câu hỏi mở 5). Kiểm chứng FR-14 chỉ ghi "so sánh Cước", không có kết quả mong đợi. FR-13, FR-14, FR-35, NFR-04 và SM-2 đều dựa vào con số này. *Fix:* thêm một mục "Quy tắc tính Cước" ở §4.3 với công thức và một ví dụ số (ví dụ: xe đạp điện, Sinh viên, 1,2 km, 6 phút → X đồng), trả lời bốn trường hợp trên, và sửa Kiểm chứng FR-14 thành "Cước đúng tuyến = …; Cước lệch tuyến = … theo ví dụ".
- **[high]** Chưa có luật khi Cước vượt số dư, trong khi NFR-04 hứa "không bao giờ âm" (FR-10, FR-13, NFR-04). FR-10 chặn mở khóa khi "số dư dưới mức tối thiểu", nhưng mức này không có giá trị và không có chỗ cấu hình. Cước bị trừ lúc *kết thúc* (FR-13), nên một Chuyến dài hoàn toàn có thể làm Cước lớn hơn số dư. Lúc đó hoặc số dư âm (vi phạm NFR-04), hoặc không cho kết thúc Chuyến, hoặc trừ về 0 và ghi nợ. PRD không chọn cách nào. Đây là đúng loại câu GV hay hỏi khi demo. *Fix:* chọn một luật (ví dụ: cảnh báo khi Cước tạm tính chạm số dư, cho kết thúc và ghi nợ, chặn Chuyến sau cho tới khi nạp), ghi giá trị "mức tối thiểu" (hoặc ghi là cấu hình được ở FR-35), và thêm tình huống này vào Kiểm chứng NFR-04.
- **[high]** Các mốc thời gian của Thiết bị IoT mâu thuẫn nhau (FR-39, FR-27, FR-24, FR-40, NFR-03, NFR-18). (1) FR-39 cho xe đỗ gửi "5 phút/lần", FR-27 cảnh báo "mất kết nối > 5 phút": mọi Xe đang đỗ đều nằm sát ngưỡng, chỉ cần trễ một nhịp là ra cảnh báo giả. (2) FR-24 hứa trạng thái đổi "≤ 10 giây" và FR-40 chờ xác nhận 30 giây, nhưng PRD không nói Lệnh xe tới được Xe bằng đường nào. Nếu Thiết bị IoT chỉ gọi API theo nhịp 5 phút/lần thì một lệnh khóa xe đỗ có thể mất tới 5 phút. Addendum nhắc EMQX (MQTT), còn §3 và FR-39 nói "qua API". (3) NFR-03 đòi "thao tác thuê, trả xe phản hồi ≤ 2 giây", trong khi mở khóa cần Xe xác nhận (tới 30 giây) và với xe đạp điện còn có bước AI chấm Ảnh đội mũ (≤ 10 giây theo NFR-18). (4) Phát hiện "Xe di chuyển khi không có Chuyến" (FR-27) sẽ trễ tới 5 phút nếu xe đỗ chỉ báo về 5 phút/lần, và Kiểm chứng FR-27 không đặt giới hạn thời gian. *Fix:* nói rõ Lệnh xe được đẩy xuống (push, ví dụ MQTT) chứ không chờ nhịp gửi dữ liệu; đổi ngưỡng mất kết nối thành "> 2 nhịp gửi" (ví dụ > 12 phút khi đỗ); định nghĩa NFR-03 là thời gian server phản hồi đã nhận lệnh, không tính thời gian chờ Xe hay AI; thêm giới hạn thời gian vào Kiểm chứng FR-27.
- **[high]** FR-44 phát hiện "xe bị đổ hoặc va chạm" mà không có dữ liệu đầu vào (FR-39 so với FR-44, NFR-22). FR-39 chỉ nhận "vị trí, tốc độ, trạng thái khóa, % pin". Không trường nào cho phép nhận ra xe đổ hay va chạm (cần gia tốc hoặc góc nghiêng). Kiểm chứng FR-44 ("chạy kịch bản giả lập xe đổ") và NFR-22 ("≥ 8/10 tình huống … đổ xe") vì vậy không làm được với dữ liệu hiện có, trừ khi Trình giả lập gửi thêm trường. *Fix:* thêm "gia tốc/góc nghiêng (IMU)" vào FR-39 (Trình giả lập sinh được, và xe thật về sau cần cảm biến này), hoặc bỏ "đổ/va chạm" khỏi FR-44 và NFR-22.
- **[medium]** Kiểm chứng chỉ phủ một phần yêu cầu. FR-11: chỉ kiểm "Tuyến được vẽ", không kiểm "thời gian và Cước ước tính" (mà đây là phần Khó). FR-03: không kiểm đăng xuất. FR-05: không kiểm đổi mật khẩu. FR-20: có ba loại thông báo nhưng chỉ kiểm "chuông hiện số", và ngưỡng "số dư thấp" chưa có giá trị. FR-42: không kiểm "mức nặng tự chuyển Xe sang bảo trì". FR-47: không kiểm "ghi vào hồ sơ Người thuê". NFR-15: không kiểm "tự động mỗi ngày". Với luật GV trừ điểm, phần không được kiểm là chỗ dễ bị hỏi vặn nhất. *Fix:* mỗi mệnh đề trong cột Yêu cầu cần có ít nhất một vế tương ứng ở cột Kiểm chứng.
- **[medium]** Một số Kiểm chứng là thao tác, không phải điều kiện đạt. FR-06 "Mở app ở chế độ ẩn danh" (thấy gì thì đạt?). NFR-01 "Mở trên điện thoại thật", và chữ "dùng tốt" trong yêu cầu là tính từ. FR-36 "Biểu đồ khớp dữ liệu mẫu", trong khi "tỉ lệ sử dụng Xe" và "công suất Bãi xe" chưa có công thức. FR-43 "gợi ý Bãi xe cần thêm hoặc bớt Xe" không có luật gợi ý. *Fix:* viết lại theo dạng "làm X thì thấy Y". Ví dụ NFR-01: "ở 360 px không có thanh cuộn ngang, mọi nút bấm được". FR-36: định nghĩa tỉ lệ sử dụng = phút có Chuyến / phút khả dụng.
- **[medium]** Kiểm chứng NFR-09 mâu thuẫn với ma trận quyền (NFR-09 so với §4.10). NFR-09 ghi "Nhân viên vận hành gọi API Bảng giá … bị từ chối (403)", nhưng ma trận quyền cho *mọi* vai trò, kể cả Khách, "Xem … Bảng giá" (FR-06). Nếu làm đúng NFR-09 thì FR-06 hỏng, và ngược lại. *Fix:* sửa thành "gọi API *sửa* Bảng giá hoặc API doanh thu bị từ chối (403)".
- **[medium]** FR-26 và FR-42 làm mất ý nghĩa của mức độ lỗi (§4.7, FR-10). FR-26 ghi "Xe chưa xử lý xong không cho thuê", tức mọi Báo hỏng đang mở, kể cả mức nhẹ, đều chặn thuê. Khi đó việc "mức nặng tự chuyển bảo trì" ở FR-42 không còn tạo ra khác biệt gì. Danh sách lý do từ chối ở FR-10 cũng không có "Xe có Báo hỏng mở", và một Người thuê có thể chặn bất kỳ Xe nào chỉ bằng cách gửi Báo hỏng. *Fix:* chọn một luật: chỉ mức nặng mới chặn thuê, còn mức nhẹ vẫn cho thuê và hiện ghi chú. Thêm lý do tương ứng vào FR-10.
- **[low]** Một số Kiểm chứng phụ thuộc thời gian thật mà PRD không nhắc cách rút ngắn khi demo: FR-08 (10 phút), NFR-06 (15 phút), NFR-24 (30 ngày), NFR-15 (mỗi ngày). *Fix:* ghi một dòng chung: các mốc thời gian cấu hình được, và khi demo dùng giá trị rút gọn.

## Scope honesty — adequate

Đây là phần mạnh về hình thức. Có §2.2 (người không phục vụ), §8.2 có lý do cho từng hạng mục, §9 có định hướng "Không làm", và có ghi chú cho cơ sở A/B "không nằm trong danh sách yêu cầu nộp GV". Ghi chú phần cứng ở §4.12 nói thẳng rằng thiết bị khóa cho xe đạp thường chưa được thiết kế. Có năm `[ASSUMPTION]`, đều được liệt kê lại ở §12. Số mục còn mở (5 câu hỏi mở còn hiệu lực, 5 giả định) là hợp lý cho stakes này. Điểm trừ chính là quyết định về danh sách nộp GV (đã nêu ở Decision-readiness).

### Findings

- **[low]** Không có `[NOTE FOR PM]` nào, dù có ít nhất ba điểm căng thật: danh sách GV, 72 cam kết so với mức tối thiểu 20, và ngày demo chưa có (Câu hỏi mở 2) trong khi §8.1 sắp lịch theo nó. Các điểm này nằm rải rác trong văn xuôi và bảng rủi ro. *Fix:* gắn `[NOTE FOR PM]` tại §8.1 và §10 SM-1.
- **[low]** Vòng đời dữ liệu của Ảnh trả xe và Cờ vi phạm bị bỏ ngỏ (NFR-24, FR-47). NFR-24 chỉ quy định tự xóa *Ảnh đội mũ* sau 30 ngày. Ảnh trả xe, cũng như hồ sơ vi phạm "đã xác nhận được ghi vào hồ sơ Người thuê", không có thời hạn lưu và không có hệ quả nào (§9 đã loại phạt tiền). *Fix:* ghi rõ hồ sơ vi phạm chỉ để xem, chưa có hệ quả trong phiên bản này (`[NON-GOAL for MVP]`), và nêu thời hạn lưu Ảnh trả xe.

## Downstream usability — adequate

PRD này đứng đầu chuỗi (UX → kiến trúc → story), nên phần này quan trọng. Thuật ngữ ở §3 là điểm sáng: 25 thuật ngữ, có định nghĩa phân biệt Xe điện với Loại xe, và giải thích vì sao khóa điện vẫn dắt xe đi được (đây là lý do tồn tại của cảnh báo ở FR-27). Mỗi nhóm tính năng có đoạn mở đầu nói rõ phục vụ UJ nào (trừ vài nhóm), nên tách riêng ra vẫn đọc được. Bảng FR theo nhóm có cột Độ khó, thuận cho việc chia story.

### Findings

- **[low]** Thuật ngữ bị trôi nghĩa. "Cơ sở", "campus" và "khuôn viên" dùng lẫn nhau (§1 "trong campus", §11.1 "khuôn viên từng cơ sở", §6 "nằm trong campus") nhưng không có trong §3, dù §3 tuyên bố "không dùng từ đồng nghĩa". "Khóa" mang ba nghĩa: Khóa xe (§3), tài khoản bị khóa bởi Quản trị viên (FR-31), và khóa tạm 15 phút (NFR-06). FR-10 "tài khoản bị khóa" không rõ gồm những loại nào. *Fix:* thêm "Cơ sở" vào §3. Tách "Khóa tài khoản" (thủ công) và "Khóa đăng nhập tạm thời".
- **[low]** "Vùng hoạt động" được định nghĩa là "đa giác" (§3), trong khi scooter điện "chỉ chạy trong khuôn viên từng cơ sở" (§11.1), tức cần nhiều đa giác tách rời cho một Loại xe. Kiến trúc sẽ đọc định nghĩa này theo nghĩa đen. *Fix:* "một hoặc nhiều đa giác".
- **[low]** Bên vận hành của FR-47 (xác nhận/bỏ Cờ vi phạm) không xuất hiện trong UJ nào. Các nhóm §4.5, §4.6, §4.9, §4.12 không ghi "Phục vụ UJ-x". *Fix:* thêm một câu vào UJ-4 về việc Hùng xem một Cờ vi phạm, và bổ sung dòng "Phục vụ" còn thiếu.

## Shape fit — strong

Dạng tài liệu khớp sản phẩm: hệ thống nhiều vai trò, có người thuê, vận hành và quản trị, nên năm UJ có tên người là cần thiết, không thừa. Cách trình bày FR thành bảng theo nhóm, có cột Kiểm chứng thay cho các gạch đầu dòng hệ quả, hợp với mục đích chấm điểm theo từng yêu cầu, và giữ được số hiệu khớp với danh sách gốc. Ma trận quyền ở §4.10 là đúng chỗ cho một hệ thống có phân quyền ở API (NFR-09). Không thấy dấu hiệu hình thức hóa quá mức.

## Mechanical notes

- **Số hiệu:** FR-01…FR-48 đủ, không trùng. NFR-01…NFR-24 đủ, không trùng. Thứ tự trong bảng không tăng dần (ví dụ FR-48 đứng trước FR-45, FR-21 nằm giữa FR-17 và FR-33). Đó là do nhóm theo tính năng, chấp nhận được. Có UJ-1…5, SM-1…4, SM-C1…3. Các tham chiếu chéo (Câu hỏi mở 4/5, FR-27 trong §3, §8.1, NFR-04 trong §4.4) đều trỏ đúng chỗ.
- **Giả định:** 5 thẻ `[ASSUMPTION]` inline (tiêu đề, §2.3, §4.9, §6, §8.1) khớp 5 mục ở §12.
- **Số liệu khớp:** "bảy tính năng AI" (§1) khớp 7 dòng có nhãn *(AI)* (FR-41..45, 47, 48). "48 FR và 24 NFR" (§7, §8.1) khớp.
- **Hai nguồn sự thật:** Kiểm chứng trong PRD đã chặt hơn `docs/yeu-cau-he-thong.md`: FR-30 thêm "còn xe đạp đi tới cơ sở khác thì không", FR-48 thêm "scooter điện không có bước chụp". GV chấm theo danh sách nộp, nên mọi chỉnh sửa Kiểm chứng phải được đồng bộ về file đó, hoặc PRD phải ghi bên nào là bản chuẩn.
- **Viết hoa thuật ngữ:** "Giao dịch" có lúc viết thường ("giao dịch nạp", §4.4 và NFR-04). "Mã thiết bị" có lúc viết "mã thiết bị". Lỗi nhỏ.
- **Câu hỏi mở 1** đã chốt nhưng vẫn giữ số thứ tự. Nên giữ như vậy để các tham chiếu "Câu hỏi mở 4/5" không bị lệch.
