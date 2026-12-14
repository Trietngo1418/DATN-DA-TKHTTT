---
status: final
stepsCompleted: [1, 2, 3, 4]
created: 2026-11-28
updated: 2026-12-13
gate: 'cổng duyệt 3 đã qua 28/11/2026; correct course 13/12/2026 đã duyệt (sprint-change-proposal-2026-12-13.md)'
counts: { epics: 15, stories: 88, stories_before_merge_2026_12_13: 119, backlog_units: 68, units_total: 79, ui_stories: 66, fr_uncovered: 0, nfr_uncovered: 0 }
inputDocuments:
  - _bmad-output/planning-artifacts/prds/prd-ueh-escooter-sharing-2026-11-03/prd.md
  - _bmad-output/planning-artifacts/prds/prd-ueh-escooter-sharing-2026-11-03/addendum.md
  - _bmad-output/planning-artifacts/architecture/architecture-ueh-escooter-sharing-2026-11-28/ARCHITECTURE-SPINE.md
  - _bmad-output/planning-artifacts/gate2-architecture-questions.md
  - _bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/DESIGN.md
  - _bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/EXPERIENCE.md
  - _bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo4/sitemap.md
  - _bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/mockups/
  - docs/uml/src/uc-model.md
---

# UEH E-Scooter Sharing (Hệ thống chia sẻ xe hai bánh UEH) - Epic Breakdown

## Overview

Tài liệu này chia toàn bộ yêu cầu của PRD (55 FR, 24 NFR), các quyết định kiến trúc (33 AD) và hợp đồng UX (DESIGN.md, EXPERIENCE.md, 52 màn ở sitemap, mockups) thành epic và story để agent phát triển dựng từng phần. Thuật ngữ viết hoa (Xe, Bãi xe, Chuyến, Lệnh xe, Trình giả lập…) dùng đúng PRD §3. Mã FR, UC, AD chỉ dùng để truy vết trong tài liệu, không bao giờ lên giao diện.

**Quy ước của tài liệu này**

- Mỗi story có dòng **Giao diện:** `ui: true` hoặc `ui: false`, dòng **Phủ:** (FR, NFR, UX-DR, AD) và dòng **Phụ thuộc:** (story phải xong trước).
- Mọi story `ui: true` có acceptance criterion cuối: *"Qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng."*
- Acceptance criteria lấy từ cột Kiểm chứng của PRD; kiểm thử gắn marker theo AD-32 (`@pytest.mark.req("FR-xx")`, `test.describe("FR-xx …")`) hoặc một dòng trong `docs/demo/checklist.md`.
- Giá trị thời gian (10 phút, 15 phút, 30 ngày…) là mặc định cấu hình; kiểm thử dùng đồng hồ giả (`core.clock`).
- Khi một story để sẵn chỗ cho phần do story sau điền (ví dụ khối Điểm lái trên màn Kết thúc chuyến), story hiện tại vẫn đóng được độc lập; chỗ đó hiện trạng thái rỗng có chữ, và story sau ghi rõ nó điền vào đâu. Không story nào phụ thuộc story đứng sau nó.
- Thứ tự làm, mốc demo, bảng truy vết FR/NFR → story và câu hỏi cổng 3 nằm ở `gate3-stories-questions.md`.
- **Gộp theo cách 1 (correct course 13/12/2026).** 119 story ban đầu còn 88 mục: 20 story đã xong giữ nguyên số, 68 đơn vị còn lại. Story gộp giữ số của story đầu và có dòng "Gộp từ …"; bên dưới là từng phần gốc (`#### Phần X.Y`) giữ nguyên AC, dòng Phủ và Phụ thuộc gốc. Dòng **Phủ (cộng dồn)** và **Phụ thuộc (sau khi gộp)** ở đầu đơn vị là bản đã đổi số. Mỗi đơn vị là một spec và một lần build. Story đứng riêng có dòng Phụ thuộc đã đổi số kèm số cũ trong ngoặc.
- **Ngoại lệ thứ tự số:** 13.5 phụ thuộc 14.9 và 14.10 (mô hình ký túc xá và xe dùng chung cho giám sát và trang mở đầu). Thứ tự build theo `sprint-status.yaml`, xen kẽ một đơn vị trang mở đầu với một đơn vị luồng chính, không theo số story.

## Requirements Inventory

### Functional Requirements

FR-01: Đăng ký bằng email UEH và mật khẩu; loại Người thuê tự gán theo đuôi email (@st.ueh.edu.vn → Sinh viên, @ueh.edu.vn → Giảng viên/Nhân viên). Kiểm chứng: Gmail bị từ chối; email UEH hiện đúng loại.
FR-02: Xác thực email bằng mã OTP trước khi kích hoạt tài khoản. Kiểm chứng: chưa nhập OTP thì không đăng nhập được.
FR-03: Đăng nhập, đăng xuất. Kiểm chứng: sai mật khẩu thì báo lỗi; sau khi đăng xuất, mở lại trang cần đăng nhập thì bị chuyển về màn đăng nhập.
FR-04: Quên mật khẩu, đặt lại qua email; dùng chung cho Người thuê, Nhân viên vận hành, Quản trị viên. Kiểm chứng: link đặt lại tới hộp thư; đăng nhập được bằng mật khẩu mới; thử với cả tài khoản Nhân viên vận hành.
FR-05: Người thuê xem, sửa hồ sơ cá nhân; mọi vai trò có tài khoản đổi được mật khẩu. Kiểm chứng: thông tin mới được lưu; sau khi đổi mật khẩu, mật khẩu cũ không đăng nhập được.
FR-06: Khách chưa đăng nhập xem được bản đồ xe và Bảng giá. Kiểm chứng: chế độ ẩn danh vẫn thấy bản đồ và Bảng giá; bấm thuê thì bị chuyển sang đăng nhập.
FR-07: Bản đồ Xe sẵn sàng và Bãi xe, biểu tượng theo Loại xe, lọc theo Loại xe; chạm Xe xem mã xe, Loại xe, với Xe điện thêm % pin và quãng đường còn đi được. Kiểm chứng: Xe hiện đúng vị trí Trình giả lập gửi; lọc "xe đạp thường" chỉ còn xe đạp thường.
FR-08: Đặt giữ Xe 10 phút, quá hạn tự hủy. Kiểm chứng: Xe đã giữ biến mất với người khác, hết hạn thì hiện lại.
FR-09: Mở khóa bằng quét QR hoặc nhập mã xe. Kiểm chứng: quét QR in sẵn, Xe chuyển sang "đang chạy".
FR-10: Từ chối mở khóa khi: số dư dưới Số dư tối thiểu; có Nợ cước; Xe điện pin dưới 20%; Xe có Báo hỏng nặng chưa xong; đang có Chuyến khác; bị Khóa tài khoản. Kiểm chứng: thử từng tình huống, mỗi tình huống có thông báo riêng.
FR-11: Chọn điểm đến; hiện Tuyến gợi ý kèm thời gian và Cước ước tính. Kiểm chứng: tuyến vẽ trên bản đồ kèm thời gian; Cước ước tính khớp công thức với độ dài Tuyến gợi ý.
FR-12: Xem Chuyến đang chạy: thời gian, quãng đường, Cước tạm tính, vị trí Xe; nhắc khi Cước tạm tính đạt 80% số dư. Kiểm chứng: số tăng dần, Xe di chuyển; nạp ít tiền rồi đi lâu thì thông báo nhắc hiện.
FR-13: Kết thúc Chuyến khi Xe trong bán kính Bãi xe; ngoài bán kính báo lỗi kèm Bãi xe gần nhất; hệ thống khóa Xe, tính Cước, trừ Ví. Kiểm chứng: ngoài bãi báo lỗi và chỉ bãi gần nhất; trong bãi số dư giảm đúng số Cước tính tay.
FR-14: Tính Cước theo Tuyến gợi ý; Lệch tuyến thì tính theo km thực tế. Kiểm chứng: 2 Chuyến cùng điểm đi, điểm đến (đúng tuyến và Lệch tuyến), Cước mỗi Chuyến khớp công thức tính tay.
FR-15: Đánh giá Chuyến (1–5 sao, nhận xét). Kiểm chứng: đánh giá hiện trong chi tiết Chuyến bên quản trị.
FR-16: Nạp tiền vào Ví qua VNPay sandbox. Kiểm chứng: thanh toán bằng thẻ test, số dư tăng.
FR-17: Xem số dư và lịch sử Giao dịch. Kiểm chứng: Giao dịch mới hiện đầu danh sách.
FR-18: Xem lịch sử Chuyến và xem lại lộ trình trên bản đồ. Kiểm chứng: lộ trình khớp đường đi của Trình giả lập.
FR-19: Báo hỏng Xe: loại lỗi, mô tả, ảnh. Kiểm chứng: Báo hỏng kèm ảnh hiện bên quản trị.
FR-20: Thông báo trong app, 6 loại (Chuyến kết thúc; số dư dưới Số dư tối thiểu; Báo hỏng đã xử lý; Cước tạm tính đạt 80%; kết quả khiếu nại; yêu cầu trả xe khi Báo hỏng nặng giữa Chuyến); chuông hiện số chưa đọc; mở thì đánh dấu đã đọc. Kiểm chứng: 6 tình huống sinh đúng 6 thông báo; mở một thông báo thì số giảm 1.
FR-21: Gửi khiếu nại Cước, yêu cầu hoàn tiền cho một Chuyến. Kiểm chứng: yêu cầu hiện trong danh sách chờ duyệt (FR-34).
FR-22: Bản đồ đội xe 2D: màu theo 6 Trạng thái xe, biểu tượng theo Loại xe, tự làm mới mỗi 10 giây. Kiểm chứng: Xe đổi màu khi Trình giả lập đổi trạng thái.
FR-23: Danh sách Xe lọc theo Loại xe, Trạng thái xe, mức pin, Bãi xe; chi tiết Xe (lịch sử Chuyến, Báo hỏng). Kiểm chứng: lọc "pin < 20%" ra đúng danh sách.
FR-24: Khóa/mở Xe từ xa, bật còi; khóa Xe đang di chuyển hoặc đang có Chuyến thì hỏi lại trước khi gửi lệnh. Kiểm chứng: trạng thái đổi trong ≤ 10 giây; khóa Xe đang chạy hiện bước hỏi lại, bấm hủy thì không có Lệnh xe nào được gửi.
FR-25: Chuyển Xe sang hoặc ra khỏi bảo trì. Kiểm chứng: Xe bảo trì không hiện trên app người thuê.
FR-26: Xử lý Báo hỏng: nhận việc, trạng thái mới/đang xử lý/đã xong, ghi chú; Báo hỏng nặng chưa xong thì không cho thuê; Xe đang có Chuyến thì Người thuê nhận yêu cầu trả xe ở Bãi xe gần nhất, Chuyến tiếp tục; mức nhẹ vẫn cho thuê và hiện ghi chú. Kiểm chứng: người báo nhận thông báo khi xong; Xe có Báo hỏng nhẹ vẫn thuê được và hiện ghi chú; nâng phiếu của Xe đang có Chuyến lên nặng thì người thuê nhận yêu cầu trả xe; trả xong Xe vẫn ở bảo trì.
FR-27: Cảnh báo tự động: Xe điện pin < 20%; mất kết nối (đỗ > 15 phút, chạy > 1 phút không có bản tin); di chuyển khi không có Chuyến; ra khỏi Vùng hoạt động. Mọi Cảnh báo (kể cả FR-44) có trạng thái mới/đang xử lý/đã xử lý, nhận việc, đóng, lưu người nhận và thời điểm. Kiểm chứng: di chuyển Xe đang đỗ sinh Cảnh báo; tắt Xe đang chạy sau 1 phút có Cảnh báo mất kết nối; nhận việc rồi đóng thì danh sách đúng trạng thái, người nhận, thời điểm.
FR-28: Quản lý Xe: thêm, sửa, xóa, chọn Loại xe; tự sinh mã QR và Mã thiết bị. Kiểm chứng: QR của Xe mới quét được bằng app.
FR-29: Quản lý Bãi xe: thêm, sửa, xóa (tọa độ, bán kính, sức chứa). Kiểm chứng: Bãi mới hiện trên bản đồ app.
FR-30: Vẽ Vùng hoạt động (theo Loại xe) và Vùng cấm đỗ; chặn kết thúc Chuyến trong Vùng cấm đỗ. Kiểm chứng: kết thúc trong Vùng cấm đỗ bị từ chối; scooter điện ra ngoài khuôn viên sinh Cảnh báo, xe đạp đi tới Cơ sở khác thì không.
FR-31: Quản lý Người thuê: tìm, xem lịch sử (gồm vi phạm đã xác nhận), Khóa tài khoản hoặc mở. Kiểm chứng: Người thuê bị khóa không thuê được Xe.
FR-32: Quản lý tài khoản nhân viên: tạo (gửi email link đặt mật khẩu), gán vai trò, vô hiệu hóa. Kiểm chứng: nhân viên mới nhận email, đặt mật khẩu, đăng nhập, chỉ thấy menu vận hành.
FR-33: Quản trị viên nạp/hoàn tiền thủ công vào Ví, bắt buộc lý do. Kiểm chứng: số dư trong app đổi; Giao dịch có lý do.
FR-34: Quản trị viên chấp nhận khiếu nại kèm số tiền hoàn (toàn bộ hoặc một phần) hoặc từ chối; chấp nhận thì tự cộng vào Ví. Kiểm chứng: hoàn một phần thì số dư tăng đúng; từ chối giữ nguyên; cả hai trường hợp người thuê nhận thông báo.
FR-35: Cấu hình Bảng giá theo loại Người thuê và Loại xe (phí mở khóa, đơn giá/phút, đơn giá/km), có ngày hiệu lực. Kiểm chứng: Chuyến sau ngày hiệu lực tính giá mới; cùng quãng đường xe đạp thường và scooter điện ra Cước khác nhau.
FR-36: Dashboard: số Chuyến, doanh thu theo ngày, giờ cao điểm, tỉ lệ sử dụng Xe, công suất Bãi xe; lọc theo Loại xe. Kiểm chứng: số khớp tính tay (tỉ lệ sử dụng = phút có Chuyến / phút không bảo trì, không mất kết nối; công suất = Xe đang đỗ / sức chứa).
FR-37: Xuất báo cáo Chuyến và doanh thu ra Excel. Kiểm chứng: mở được file, số dòng khớp số Chuyến trong khoảng đã chọn.
FR-38: Nhật ký thao tác của Nhân viên vận hành và Quản trị viên, lọc theo người và thời gian. Kiểm chứng: đổi giá xong, nhật ký hiện ai đổi, lúc nào.
FR-39: Nhận dữ liệu từ Xe: vị trí, tốc độ, trạng thái khóa, gia tốc, góc nghiêng; Xe điện thêm % pin; 10 giây/lần khi chạy, 5 phút/lần khi đỗ. Kiểm chứng: dữ liệu Trình giả lập gửi có trong CSDL, đủ trường theo Loại xe.
FR-40: Gửi Lệnh xe (khóa, mở, còi) và nhận xác nhận; sau 30 giây không có xác nhận thì báo thất bại. Kiểm chứng: tắt Trình giả lập rồi gửi lệnh, giao diện báo thất bại.
FR-41: (AI) Chatbot trả lời về Bảng giá, cách thuê và trả xe; tra số dư, lịch sử Chuyến của chính người hỏi; hướng dẫn Báo hỏng. Kiểm chứng: hỏi "Số dư của tôi bao nhiêu?", bot trả đúng số dư.
FR-42: (AI) Phân loại ảnh Báo hỏng: loại lỗi (lốp, phanh, tay lái, xích/bàn đạp, gãy vỡ, khác) và mức nhẹ/nặng; nặng thì tự chuyển Xe sang bảo trì. Kiểm chứng: ảnh lốp xẹp ra loại "Lốp"; ảnh gãy khung ra "nặng" và Xe vào bảo trì.
FR-43: (AI) Dự báo lượt thuê theo Bãi xe và khung giờ cho 7 ngày; gợi ý thêm/bớt Xe. Kiểm chứng: biểu đồ dự báo cạnh dữ liệu thực tập kiểm thử; dự báo > số Xe thì "thêm xe", số Xe ≥ 2× dự báo thì "bớt xe".
FR-44: (AI) Phát hiện bất thường bằng Isolation Forest: Xe đổ (kể cả khi đỗ), lộ trình lạ, Xe điện hao pin bất thường; tạo Cảnh báo kèm mức độ. Kiểm chứng: kịch bản xe đổ, Cảnh báo hiện trong ≤ 1 phút.
FR-45: (AI) Dự đoán quãng đường còn đi được của Xe điện từ % pin và lịch sử hao pin (hồi quy); hiện ở FR-07; nhắc khi pin không đủ tới điểm đến FR-11. Kiểm chứng: so quãng đường dự đoán với quãng đường Xe giả lập đi được thực tế.
FR-46: Cảnh 3D Cơ sở N: tòa nhà, Bãi xe, Dock sạc, Xe (model theo Loại xe) di chuyển theo dữ liệu thời gian thực; bấm Xe hoặc Bãi xe xem trạng thái và thao tác (khóa/mở, còi, bảo trì); chuyển qua lại với bản đồ 2D. Kiểm chứng: bấm một Xe trong cảnh 3D, khóa từ panel, Xe đổi trạng thái.
FR-47: (AI) Ảnh trả xe: GPS trong bán kính Bãi xe và AI chấm xe đỗ ngay ngắn; không đạt cho chụp lại tối đa 2 lần; vẫn không đạt thì Chuyến vẫn kết thúc nhưng gắn Cờ vi phạm; vi phạm đã xác nhận ghi vào hồ sơ. Kiểm chứng: ảnh xe đổ nghiêng → AI báo không đạt, Chuyến vẫn kết thúc, Cờ vi phạm hiện bên quản trị; xác nhận xong vi phạm hiện trong hồ sơ Người thuê.
FR-48: (AI) Ảnh đội mũ trước mở khóa: bắt buộc với xe đạp điện, tùy chọn với xe đạp thường, không có với scooter điện; AI không thấy mũ thì từ chối và cho chụp lại. Kiểm chứng: ảnh không mũ bị từ chối mở khóa xe đạp điện; có mũ thì mở được; scooter điện không có bước chụp.
FR-49: (AI) Bảo trì dự đoán: mô hình ước tính Nguy cơ hỏng 7 ngày của từng Xe (đặc trưng km, số Chuyến từ lần bảo trì, Sự kiện lái, số lần đổ, lịch sử Báo hỏng, tuổi Xe, hao pin); chạy mỗi ngày, Quản trị viên chạy lại được; danh sách xếp theo nguy cơ kèm 1–3 yếu tố; không tự chuyển bảo trì. Kiểm chứng: bấm chạy lại, danh sách đủ Xe, giảm dần, có yếu tố; Xe giả lập chạy nhiều, đổ nhiều nằm trong top 10 và vẫn sẵn sàng; tập kiểm thử: top 10 có ≥ 5 Xe phát sinh Báo hỏng trong 7 ngày, hơn luật "mỗi N km", có tỉ lệ nền.
FR-50: (AI) Phân loại (6 loại) và tóm tắt 2–3 câu khiếu nại Cước từ nội dung và dữ liệu đúng Chuyến đó; ≤ 10 giây; danh sách chờ duyệt hiện loại, tóm tắt, lọc theo loại; Quản trị viên sửa được loại. Kiểm chứng: khiếu nại "xe hỏng phanh giữa đường…" ra loại "Xe hỏng giữa Chuyến" và tóm tắt nêu đúng Báo hỏng; lọc và sửa loại được; 30 mẫu gán nhãn đúng ≥ 70%, không tóm tắt nào trái dữ liệu.
FR-51: (AI) Phân cụm K-means Người thuê có ≥ 3 Chuyến trong 30 ngày; chọn k theo silhouette; chạy mỗi tuần, chạy lại được; tên nhóm gợi ý, đổi tên được; biểu đồ số Người thuê, Chuyến, doanh thu theo nhóm cho Quản trị viên, lọc loại Người thuê và Loại xe; chỉ số tổng hợp, nhóm < 5 người gộp "Khác". Kiểm chứng: 3 kiểu gài sẵn (≥ 20 người mỗi kiểu) rơi vào 3 nhóm ≥ 80%; tên khớp; đổi tên lưu được; số khớp tính tay; Nhân viên vận hành không thấy; kiểu 3 người vào "Khác".
FR-52: Điểm lái: Thiết bị IoT gửi phanh gấp, tăng tốc gấp, đổ xe; hệ thống tính quá tốc độ; Điểm lái = max(0, 100 − 8·phanh − 5·tăng tốc − 10·quá tốc độ − 20·đổ); Người thuê xem ở kết thúc Chuyến và lịch sử; nhân viên xem điểm trung bình 10 Chuyến trong hồ sơ; chỉ chủ và nhân viên xem được. Kiểm chứng: Chuyến gài 2 phanh + 1 tăng tốc → 3 Sự kiện, 79 điểm, liệt kê đúng; Chuyến sạch 100 điểm; trung bình khớp tính tay; đổi ID sang người khác bị từ chối.
FR-53: Danh sách và chi tiết Chuyến bên quản trị: lọc thời gian, Loại xe, Người thuê, Cờ vi phạm; chi tiết gồm lộ trình, thời gian, quãng đường, đánh giá, Sự kiện lái, Điểm lái, Ảnh trả xe + kết quả AI, Ảnh đội mũ, Cờ vi phạm, xét cờ ngay trong chi tiết; chỉ Quản trị viên thấy Cước và tiền hoàn (cả giao diện lẫn API); chỉ xem. Kiểm chứng: lọc "chưa xét" ra đúng Chuyến ảnh nghiêng; đánh giá hiện đúng; token nhân viên không có trường Cước; Cước của Quản trị viên khớp Giao dịch.
FR-54: Người thuê theo dõi khiếu nại Cước và Báo hỏng của mình, mới nhất trước, xem nội dung và kết quả; không thấy kết quả AI, ghi chú nội bộ, tên người xử lý. Kiểm chứng: gửi khiếu nại và Báo hỏng hiện "chờ xử lý"/"mới"; sau xử lý thành "đã chấp nhận · hoàn 1.600đ" và "đã xong"; không hiện loại AI; đổi ID sang người khác bị từ chối.
FR-55: Cấu hình hệ thống, 6 nhóm đóng: hạn OTP; thời gian Đặt giữ; thời gian Khóa đăng nhập tạm thời; mốc mất kết nối (đỗ, chạy); trọng số Điểm lái; tốc độ giới hạn theo Loại xe. Có miền hợp lệ, áp dụng từ lần tính kế tiếp, ghi nhật ký cũ/mới, chỉ Quản trị viên (kiểm ở API). Kiểm chứng: đổi Đặt giữ 10 → 2 phút thì lượt giữ mới tự hủy sau 2 phút; trọng số phanh 8 → 10 thì Chuyến mới 90, cũ giữ 92; trọng số âm bị từ chối; nhật ký đúng cũ/mới; token nhân viên gọi API cấu hình bị 403.

### NonFunctional Requirements

NFR-01: App người thuê dùng được trên điện thoại rộng từ 360 px; toàn bộ tiếng Việt (không cuộn ngang, mọi nút bấm được, không còn chữ tiếng Anh).
NFR-02: Từ mở app tới mở khóa không quá 3 thao tác; xe đạp điện không quá 4 (thêm Ảnh đội mũ); xem Tuyến gợi ý là tùy chọn, không tính.
NFR-03: Thao tác thuê, trả phản hồi ≤ 2 giây (không tính chờ Xe xác nhận và chờ AI chấm ảnh).
NFR-04: Số dư Ví không bao giờ âm (thiếu ghi Nợ cước); bấm kết thúc nhiều lần chỉ trừ 1 lần; một Giao dịch nạp chỉ cộng 1 lần dù VNPay gọi lại nhiều lần.
NFR-05: Phải đồng ý điều khoản và cấp quyền vị trí khi đăng ký; Người thuê chỉ xem dữ liệu của mình (đổi ID trong API bị từ chối).
NFR-06: Sai mật khẩu 5 lần liên tiếp thì Khóa đăng nhập tạm thời 15 phút.
NFR-07: Vị trí Xe trên bản đồ quản trị trễ ≤ 10 giây so với dữ liệu Xe gửi lên.
NFR-08: Dashboard thống kê tải ≤ 3 giây với 1.000 Chuyến mẫu.
NFR-09: Phân quyền kiểm ở API: Nhân viên vận hành gọi API sửa Bảng giá hay API doanh thu bị 403.
NFR-10: Mọi thao tác đổi giá, đổi tiền, Khóa tài khoản ghi nhật ký; nhật ký không sửa, xóa được từ giao diện và API.
NFR-11: Web quản trị tối ưu cho laptop từ 1366 px; danh sách trên 50 dòng có phân trang (thử 1.000 Chuyến mẫu).
NFR-12: Mật khẩu lưu dạng băm bcrypt.
NFR-13: Toàn bộ hệ thống chạy qua HTTPS khi triển khai.
NFR-14: Mỗi Xe xác thực bằng Mã thiết bị riêng; dữ liệu từ mã lạ bị từ chối.
NFR-15: Sao lưu CSDL tự động mỗi ngày, khôi phục được sang CSDL trống.
NFR-16: Đóng gói Docker, khởi chạy toàn bộ bằng một lệnh docker compose, chạy được trên máy mới.
NFR-17: Tài liệu API tự sinh theo OpenAPI (Swagger) ở /docs.
NFR-18: Chatbot phản hồi ≤ 5 giây; phân loại ảnh Báo hỏng, chấm Ảnh trả xe, chấm Ảnh đội mũ mỗi loại ≤ 10 giây.
NFR-19: Chatbot chỉ truy cập dữ liệu người đang chat; khóa API AI chỉ ở server.
NFR-20: Kết quả AI chỉ là gợi ý: nhân viên sửa loại lỗi, xác nhận/bỏ Cờ vi phạm; chatbot không tự thực hiện Giao dịch; ngoại lệ duy nhất là Ảnh đội mũ chặn mở khóa xe đạp điện.
NFR-21: Dự báo MAPE ≤ 30% trên tập kiểm thử; phân loại ảnh Báo hỏng, chấm Ảnh trả xe, chấm Ảnh đội mũ mỗi loại đúng ≥ 70% trên 30 ảnh mẫu.
NFR-22: Phát hiện đúng ≥ 8/10 tình huống bất thường giả lập; dự đoán quãng đường sai số trung bình ≤ 20%.
NFR-23: Cảnh 3D ≥ 30 FPS trên laptop với 50 Xe; tải xong ≤ 5 giây.
NFR-24: Ảnh trả xe và Ảnh đội mũ chỉ chủ, Nhân viên vận hành, Quản trị viên xem được; Ảnh đội mũ xóa sau 30 ngày; Ảnh trả xe xóa sau 30 ngày trừ Chuyến có Cờ vi phạm hoặc khiếu nại.

### Additional Requirements

Từ `ARCHITECTURE-SPINE.md` (final, cổng 2 đã qua ngày 28/11/2026). Không có starter template của bên thứ ba; story nền tảng đầu tiên dựng khung repo theo mục Structural Seed.

- **Khung repo (Epic 1 Story 1):** `compose.yaml` ở gốc (db PostGIS 18-3.7, mqtt EMQX 5.9.4, api, web Caddy 2.11, sim, mailpit, backup; profile `tunnel` ngrok), `.env.example`, `backend/` (uv, FastAPI 0.165, Python 3.13, 9 mô-đun + `simcontrol`, mỗi mô-đun 5 tệp router/schemas/service/repo/models), `simulator/` (uv), `web/` (Vite 8, React 19.3.1, TS 5.9.3, React Router 8 data mode, ba cây route `/`, `/app/*`, `/admin/*`), `tools/models/`, `infra/`, `scripts/trace.py`, `docs/api/device-contract.md`, `docs/demo/checklist.md`. Phiên bản theo bảng Stack.
- **Spike bắt buộc:** (1) GeoAlchemy2 0.21 + asyncpg 0.32: một truy vấn `ST_DWithin` qua session async; (2) scikit-learn 1.9 + pandas 3.1: một lần huấn luyện mẫu; trượt thì hạ pandas 2.x hoặc dùng psycopg 3 (Câu hỏi mở 6); (3) WebGPU tối đa 2 ngày cho trang mở đầu, có tiêu chí đạt (AD-28, cổng 2 Q5), luôn có đường lùi WebGL; (4) đo độ trễ thật của chatbot với model mặc định `claude-opus-5-5` so với mốc 5 giây của NFR-18 (Câu hỏi mở 4).
- **AD-1:** một tiến trình FastAPI 1 worker; MQTT consumer, APScheduler, SSE hub khởi động trong `lifespan`; việc nặng chạy `ProcessPoolExecutor`/`run_in_threadpool`.
- **AD-2:** mỗi bảng một mô-đun sở hữu; `reports`, `ml` chỉ đọc mọi bảng.
- **AD-3:** phản ứng có tiền của xác nhận lệnh chạy đồng bộ trong cùng giao dịch (callback `trips.on_unlock_confirmed`, `trips.on_lock_confirmed`); bus sự kiện trong bộ nhớ chỉ cho SSE, thông báo; `fleet.reconcile()` lúc khởi động.
- **AD-5:** PostGIS `geography(…,4326)`; phép không gian chỉ bằng `ST_DWithin`, `ST_Covers`, `ST_Distance`; mọi thay đổi lược đồ qua Alembic.
- **AD-6:** hợp đồng thiết bị MQTT 3.1.1; chủ đề `v1/dev/<mã>/telemetry|ack|cmd`; EMQX HTTP authn/authz gọi `/internal/mqtt/auth|acl` trên cổng 8001; khóa Xe ảo `HMAC(SIM_PROVISION_KEY, mã)`; payload có `"v": 1`; hợp đồng đầy đủ ở `docs/api/device-contract.md`.
- **AD-7:** `vehicle.status` chỉ ghi bởi `fleet.recompute_status()`; ưu tiên bảo trì > đang chạy > mất kết nối > đã đặt giữ > pin yếu > sẵn sàng; `vehicle_status_history`.
- **AD-8:** `vehicle_command` có hạn 30 giây do server giữ; job `commands.expire` mỗi giây; chuyển trạng thái bằng `UPDATE … WHERE status='pending' RETURNING`; ack muộn của lệnh mở thì gửi lệnh khóa bù; partial unique index (một lệnh chờ mỗi Xe, một Chuyến mở mỗi Xe và mỗi Người thuê, một Đặt giữ còn hạn mỗi Xe).
- **AD-9:** mở khóa theo `unlock-checks` → `helmet-checks` → `unlocks`; Chuyến tạo trong callback xác nhận; vị trí trả xe là `vehicle.last_location` (bản tin cũ > 60 giây thì gửi còi, quá 15 giây trả `LOCATION_STALE`).
- **AD-10:** chỉ `fleet.open_alert()` tạo Cảnh báo; `dedupe_key = <xe>:<loại>`; job `alerts.scan` mỗi phút.
- **AD-11:** km thực tế, Lệch tuyến, quá tốc độ tính ở server khi nhận bản tin.
- **AD-12:** Ví là sổ cái `wallet_txn` (`amount`, `balance_delta`, `debt_delta`, `balance_after`, `debt_after`), `idempotency_key` duy nhất (`trip:`, `vnp:`, `complaint:`, `manual:`); `CHECK (balance >= 0 AND debt >= 0)`; cộng tiền trả Nợ cước trước; tổng hoàn ≤ `trip.fare`.
- **AD-13:** tiền là số nguyên đồng; một hàm `catalog.pricing.compute_fare(tariff, seconds, billed_m)`; Bảng giá bất biến khi đã hiệu lực; làm tròn: phút làm tròn lên, phần km làm tròn tới đồng; doanh thu định nghĩa một lần ở `reports`.
- **AD-14:** VNPay chỉ IPN được cộng tiền; ký HMAC-SHA512; adapter giả; IPN URL là `PUBLIC_BASE_URL` cố định.
- **AD-15:** JWT HS256 8 giờ trong cookie httpOnly + Bearer; `token_version`; Khóa tài khoản không thu hồi token; bcrypt, chặn mật khẩu > 72 byte; OTP và link lưu dạng băm, dùng một lần.
- **AD-16:** ma trận quyền ở `core/permissions.py`; vùng đường dẫn `/public`, `/auth`, `/me`, `/staff`, `/payments`, `/internal`; schema theo vai trò (`TripDetailAdmin` kế thừa `TripDetailStaff`); `GET /me/permissions`.
- **AD-17:** `core.audit.record()` cùng giao dịch; trigger chặn UPDATE/DELETE `audit_log`; `PUT/DELETE /staff/audit-logs/*` trả 405.
- **AD-18:** `settings_registry.py` 6 nhóm FR-55; chỉ `catalog.settings` đọc/ghi `system_setting`; giá trị chép lên bản ghi lúc dùng; `APP_PROFILE=demo` rút ngắn mốc.
- **AD-19:** một luồng SSE `GET /api/v1/stream`; payload là schema Pydantic xuất OpenAPI; lọc theo quyền; SSE đứt quá 15 giây thì hỏi lại 10 giây/lần.
- **AD-20:** `LlmPort` 5 hàm (`chat`, `classify_damage_photo`, `check_return_photo`, `check_helmet_photo`, `triage_complaint`), adapter Anthropic SDK, `AI_MODEL` mặc định `claude-opus-5-5` effort thấp, đầu ra JSON schema, timeout riêng, `max_retries=0`, prompt có phiên bản ở `backend/prompts/`, `FakeLlm` cho kiểm thử và demo mất mạng.
- **AD-21:** cột `ai_*` riêng, cột chính thức do người xác nhận; `/me/*` không có `ai_*`.
- **AD-22:** ML ở `backend/app/ml/` (sklearn, pandas), `model_run`, tệp joblib, kết quả là bảng D15–D17; script đánh giá `ml/eval/` một lệnh, seed cố định, có mốc đơn giản.
- **AD-23:** APScheduler 3.11 `AsyncIOScheduler`, `max_instances=1`, `coalesce=True`, job idempotent; danh sách job: `commands.expire` (1 giây), `reservations.expire` (15 giây), `alerts.scan` (1 phút), `ml.range.train`, `ml.anomaly.train`, `ml.risk.run`, `ml.forecast.run` (hằng ngày), `ml.cluster.run` (hằng tuần), `media.retention` (hằng ngày).
- **AD-24:** ảnh qua `integrations/media` (`MediaStore`), khóa UUID, chỉ phát qua `GET /api/v1/media/<khóa>` có kiểm quyền, thu nhỏ 1600 px, job `media.retention`.
- **AD-25:** một app Vite `web/`, ba cây route tải lười; QR mở `/app/x/<mã>`; PWA `scope: /app/`, service worker chỉ lưu vỏ; mất mạng thì dải báo, khóa nút quét và kết thúc; shadcn/ui + Tailwind v4; mọi chữ qua `lint-copy.mjs`.
- **AD-26:** `web/src/api/schema.d.ts` sinh bằng openapi-typescript; `openapi-fetch` + TanStack Query; lỗi API có `error.code` ổn định, chữ tiếng Việt ở `web/src/copy/errors.ts`.
- **AD-27:** MapLibre GL qua bộ bọc `web/src/map/`; PMTiles cắt vùng TP.HCM tự phục vụ; `web/src/three/geo.ts → geoToScene()` dùng chung cho landing, giám sát 3D và `tools/models`.
- **AD-28:** R3F 9.8 + three 0.187 + drei 10 + postprocessing (SMAA, N8AO), WebGLRenderer mặc định; WebGPU chỉ cho landing sau spike; mô hình sinh bằng script Node `tools/models/` ra GLB meshopt; một GLB xe dùng chung; `InstancedMesh` theo Loại xe; máy quay `CatmullRomCurve3`; chữ trên cảnh là HTML đè; DPR ≤ 1,5; đường lùi không WebGL.
- **AD-29:** `docker compose up` một lệnh; api chạy `alembic upgrade head` rồi seed nếu CSDL trống; `PUBLIC_BASE_URL` cho QR, email, VNPay; tunnel ngrok tên miền cố định; `backup` chạy `pg_dump -Fc`, `infra/backup/restore.sh`.
- **AD-30:** Trình giả lập là tiến trình Python riêng, mỗi Xe ảo là một client MQTT; danh sách Xe ảo qua retained `sim/control/fleet`; kịch bản qua `sim/control/<lệnh>`; màn Trình giả lập gọi `POST /api/v1/staff/sim/*`; dữ liệu lịch sử bằng `uv run python -m app.cli seed-history` qua service miền, đồng hồ giả, cờ `is_seed`.
- **AD-31:** OpenRouteService `cycling-regular` qua `api.heigit.org`, cache `route_cache`, timeout 3 giây, lỗi thì không có Tuyến gợi ý; email SMTP mẫu tiếng Việt, Mailpit dev; adapter giả.
- **AD-32:** mỗi FR, NFR có ít nhất một kiểm tra viết theo cột Kiểm chứng; `scripts/trace.py` liệt kê 79 yêu cầu, thiếu kiểm tra là lỗi.
- **AD-33:** bộ mã dùng chung `StrEnum` ở `backend/app/core/enums.py` (loại lỗi, mức, loại khiếu nại, loại Cảnh báo, lý do từ chối mở khóa, 6 loại thông báo và khóa gộp); `support.notify(kind, recipient, dedupe_key, payload)`.
- **Quy ước:** JSON `snake_case`, tiền tố `/api/v1`, danh sách `{items, page, page_size, total}` tối đa 50; lỗi `{error:{code,message,details}}`; `timestamptz` UTC, hiển thị `Asia/Ho_Chi_Minh`; `core.clock.now()`; log JSON không chứa bí mật; ruff, Biome, TS strict; một story một nhánh, commit tiếng Việt.
- **Dữ liệu demo (SM-3):** 50 Xe giả lập, Cơ sở N 37 Xe ở 4 Bãi (Ký túc xá, Giảng đường, Tòa N1, Quảng trường), 13 Xe chia A và B; 1.000 Chuyến mẫu; vài nghìn Chuyến cho học máy; 3 kiểu Người thuê ≥ 20 người mỗi kiểu; hao mòn Xe.

### UX Design Requirements

Từ `DESIGN.md`, `EXPERIENCE.md` (final, cổng 1 đã qua 28/11/2026 theo mọi khuyến nghị của `gate1-ux-open.md`), sitemap 52 màn và `mockups/`. Khi màn mẫu và spine khác nhau thì spine thắng.

**Token và nền tảng giao diện**

UX-DR1: Token màu theo DESIGN.md (canvas #e5e5e5, card #fdfdfc, mist #f3f3f2, ink #0d0d0c, ink-secondary #444444, ink-tertiary #5e5e5e, line #c6c6c6, mint #d1ffca, yellow #fff100, vehicle-teal #005f69, danger #e5484d, danger-strong #b42328, danger-surface, warning #d99a1e, map-base #dedcd6, chart-1..4, chart-grid) thành biến CSS và theme Tailwind v4; chỉ chế độ sáng; không #fff, #000 thuần.
UX-DR2: Sáu màu trạng thái xe kèm dấu hình (sẵn sàng chấm đặc #1f8a5b; đã đặt giữ chấm trắng giữa #2f6fde; đang chạy chấm mực; pin yếu vạch ngang #d99a1e; bảo trì gạch chéo #8a8a88; mất kết nối chấm rỗng viền đỏ nét đứt); chấm pin yếu và bảo trì trên nền thẻ có viền mực mảnh để đạt 3:1; hình chấm mã hóa Loại xe (tròn teal scooter điện, tam giác mực xe đạp điện, vuông xám xe đạp).
UX-DR3: Ba phông tự lưu trữ có dấu tiếng Việt (Barlow Condensed 700 display, Be Vietnam Pro 400/500/600 thân, JetBrains Mono 400 nhãn); thang cỡ display-xl 150 → label-mono-sm 11; cao dòng display ≥ 0,93 (0,95 nhiều dòng, 1,0 số KPI); in hoa chỉ cho tiêu đề ≤ 6 tiếng; chữ "đ" luôn thường trong lớp display; `tabular-nums` cho số đổi theo thời gian; chữ nhỏ nhất 11px.
UX-DR4: Thang khoảng cách 4/8/12/16/24/40/64/80; card-padding 24, panel-padding 16, section-gap 80, gutter-mobile, gutter-desktop, touch-target 44; bo góc xs 6, sm 8, md 12, lg 16, xl 24, 2xl 28, 3xl 32, pill 40, nav 48, tag 64; giao diện phẳng không đổ bóng, không chuyển màu.
UX-DR5: Bộ 15 biểu tượng nét mảnh kiểu Lucide vẽ inline (chuông, đèn pin, đóng, quay lại, mũi tên phải, mũi tên xuống, sao, dấu kiểm, định vị, cộng, trừ, xoay, cảnh báo, khóa, tìm); không emoji.
UX-DR6: Định dạng hiển thị dùng chung `web/src/lib/format.ts`: "3.500đ", "0,5 km", "9,2 triệu", "chờ 2 giờ 10", "33/37", dòng cách tính bằng tiền "2.000đ mở khóa + 1.000đ (2 phút) + 500đ (0,5 km)"; giờ theo Asia/Ho_Chi_Minh.
UX-DR7: Máy soát chữ `lint-copy.mjs` theo `.claude/skills/design-hybrid/references/copy-vi.md` chạy trên mọi chuỗi giao diện; không "chúng tôi", không emoji, không mã FR/UC, không từ nội bộ; nút có động từ và vật; kết quả AI ghi "chỉ để tham khảo".

**Linh kiện (hình thức ở DESIGN.md, hành vi ở EXPERIENCE.md)**

UX-DR8: Nút `button-primary` (nền mực, cao ≥ 44px, mỗi khung một nút tô đầy), `button-ghost` (viền 1,5px), `button-text` (gạch chân), `button-danger` (chỉ trong bước hỏi lại).
UX-DR9: `nav-pill` thanh điều hướng viên thuốc trắng bo 48px của trang mở đầu, "Đăng nhập" là nút viền.
UX-DR10: `tag-mint` nhãn bạc hà mono in hoa; `status-chip` mono 11px nền mist có chấm trạng thái, chip "Quá hạn" nền đỏ nhạt chữ danger-strong; `badge-count` huy hiệu số nền danger-strong.
UX-DR11: `vehicle-card` thẻ xe: mã và loại xe, mô hình xe 3D xoay chậm (dừng khi giảm chuyển động, ảnh tĩnh khi không có WebGL), ba dòng pin/còn khoảng km, ở đâu, giá; giá trước nút quét; hai nút phụ (giữ xe 10 phút, chọn điểm đến) và nút chính (quét để mở khóa, Khách là "Đăng nhập để thuê xe"); điện thoại là bảng trượt, laptop là thẻ cạnh bản đồ với ô nhập mã.
UX-DR12: `floating-panel` bảng nổi trắng bo 24px đệm 16px trên bản đồ và cảnh 3D; `kpi-tile` nhãn mono, số display-xs, chip ngưỡng vàng/đỏ, bấm được tới danh sách cần xử lý.
UX-DR13: `task-row` và Hàng việc gộp Cảnh báo, Báo hỏng, Cờ vi phạm; tuổi so với hạn, người nhận, trạng thái; thứ tự: di chuyển không có Chuyến và ra khỏi vùng lên đầu, rồi quá hạn, rồi theo tuổi; bảng hạn K3.
UX-DR14: `toast` thông báo nổi khối mực rộng 380px góc trên vùng bản đồ, tự ẩn, không chặn; bấm mở panel xe hoặc bay tới xe 3D; luôn có bản ghi trong danh sách và chuông +1; đọc bằng `aria-live` lịch sự.
UX-DR15: `dialog` hộp thoại đáy màn điện thoại (bo 22px), lý do từng dòng có biểu tượng, nút gỡ; Từ chối mở khóa chỉ liệt kê điều kiện trượt, chia nhóm Xe và Người thuê; luôn có lối đóng; không chồng hộp thoại; Esc đóng lớp trên cùng.
UX-DR16: `inline-confirm` bước hỏi lại trong panel xe nền danger-surface, gọi tên xe và hậu quả, hai nút "Khóa N-08" (nguy hiểm) và "Hủy"; chỉ cho khóa xe đang chạy.
UX-DR17: Màn chờ lệnh xe: vòng chờ không xác định, câu "tối đa 30 giây", nút không bấm lại được, thất bại chuyển trạng thái ngay trong màn; không tự đếm giờ ở client (chờ SSE hoặc hỏi lệnh mỗi giây).
UX-DR18: `bottom-sheet` bảng trượt bo hai góc trên; `segmented-toggle` công tắc 2D/3D giữ nguyên bộ lọc, xe đang chọn và bảng nổi; `filter-chip` bộ lọc loại xe "Tất cả" + 3 loại kèm số xe, một lựa chọn.
UX-DR19: `admin-rail` thanh bên quản trị bo 28px, nhãn nhóm mono, ẩn hẳn mục không có quyền theo `GET /me/permissions`; không có màn "bị chặn".
UX-DR20: `money-figure` số tiền lớn display, số đều bề, luôn có dòng cách tính; cước tạm tính làm mới 10 giây, không đọc lại bằng trình đọc màn hình mỗi 10 giây.
UX-DR21: Ghim bãi xe (người thuê: chữ P + số xe sẵn sàng, "P 0" khi hết; quản trị: viên thuốc số đỗ/sức chứa, nền vàng khi thiếu); chấm xe theo loại (người thuê) hoặc theo trạng thái (quản trị); Xe pin < 20%, đã giữ, bảo trì không có chấm trên bản đồ người thuê.
UX-DR22: Cảnh báo trong cảnh 3D: cột sáng đỏ trên xe, vòng quầng, nhãn khối mực mã xe và việc.
UX-DR23: Chuông (người thuê: 6 loại thông báo; quản trị: danh sách Cảnh báo) với số chưa đọc.

**Trạng thái, tương tác, trợ năng, đáp ứng**

UX-DR24: Trạng thái theo bảng State Patterns: chờ xe 30 giây; mở khóa thất bại (không tạo Chuyến, không trừ tiền, "Thử lại"/"Chọn xe khác"); khóa thất bại (Chuyến vẫn mở, "Khóa lại"/"Gọi trợ giúp"); lệnh từ xa thất bại trong panel; không thấy mũ (chụp lại hoặc hủy); ảnh trả xe "Lần 1 / 3"; ngoài bãi/cấm đỗ; bãi hết xe (vàng 30, đỏ 60 phút cao điểm); quá hạn; rỗng (một câu + một lối đi tiếp); Nợ cước; đăng nhập bị khóa, chưa kích hoạt; AI chậm hoặc lỗi ("chưa phân loại", chatbot tạm bận); không có quyền (ẩn); không WebGL; đang tải cảnh 3D (bảng nổi hiện trước, nền tĩnh).
UX-DR25: Chữ đã chốt ở bảng "Chữ đã chốt" của EXPERIENCE.md (tên loại xe, tên 4 bãi Cơ sở N gồm "Bãi ký túc xá" từ 13/12/2026, menu người thuê, chờ mở khóa, mở khóa thất bại, khóa thất bại, ngoài bãi, yêu cầu trả xe, khóa từ xa khi xe đang chạy) và chữ đợt 2 đã duyệt ở cổng 1; nút cuối chuyến giữ "Kết thúc chuyến". Chữ tám chương của trang mở đầu chốt ở cổng b ngày 13/12/2026: tiêu đề "Mở khóa từ 500đ", "Xe nào hiện cũng đi được", "Không quét được thì nhập mã", "Đi tới đâu biết tiền tới đó", "Khóa xe là tiền dừng", "Ra khỏi trường thì đi xe đạp điện", "Biết giá trước khi mở khóa", "Bãi nào còn xe"; câu phụ mỗi chương một câu, một ý, bản chốt ghi ở dòng "Chữ" từng chương trong EXPERIENCE.md.
UX-DR26: Trợ năng: vùng chạm ≥ 44×44 trên điện thoại, ≥ 24px trên quản trị; màu không là tín hiệu duy nhất (dấu hình, hình chấm, chữ trên chip, nhãn chuỗi và bảng số trên biểu đồ); giảm chuyển động (landing nhảy thẳng tới nhịp, xe trong thẻ đứng yên, máy quay 3D chuyển tức thì, toast không trượt); `lang="vi"`; thứ tự Tab theo thứ tự đọc, vòng sáng tập trung rõ; mọi thao tác 3D có lối tương đương trong bảng nổi hoặc danh sách; mọi màn chụp ảnh, menu, hộp thoại có lối thoát.
UX-DR27: Đáp ứng: landing 1440 ngang và 390 dọc theo ghi chú "Khung dọc 390" của storyboard; app người thuê từ 360px, bản laptop 1440 với thanh bên trái, điểm chuyển 1024px, laptop mở khóa bằng nhập mã và kết thúc chuyến phải làm trên điện thoại; web quản trị và 3D từ 1366px, không có bản điện thoại.
UX-DR28: Bố cục: app người thuê "bản đồ là nhà" (bản đồ phủ màn, nút "Quét để mở khóa" lớn ở đáy, thẻ số dư có lối nạp, menu ảnh đại diện 7 mục, chuông góc trên); màn chuyến xếp dọc số cước lớn, thời gian/quãng đường, bản đồ thu gọn, nút kết thúc to; web quản trị thanh bên trái + thanh công cụ (công tắc 2D/3D, chọn cơ sở, lọc loại xe, giờ làm mới, chuông) + vùng chính bo 2xl có bảng nổi (KPI trên trái, hàng việc trên phải, chú thích dưới trái, panel phải); danh sách là thẻ lớn chứa bảng, chi tiết hai cột.
UX-DR29: PWA: manifest `scope: /app/`, cài lên màn hình chính, mất mạng thì dải báo và khóa nút quét, nút kết thúc chuyến.

**Trang mở đầu điện ảnh**

UX-DR30: Trang mở đầu là sân khấu 3D phủ màn, chữ và nút là HTML đè, cuộn điều khiển máy quay (tiến độ 0–1, không chiếm quyền cuộn, chậm lại ở nhịp, hình dùng tiến độ làm mượt, điều hướng dùng tiến độ chính xác, cuộn ngược chạy ngược); nút "Xem bản đồ xe" ở mọi nhịp chạy cú máy tới nhịp 6; sau nhịp 6 trang cuộn thường (bảng giá chi tiết, câu hỏi thường gặp, chân trang ghi số liệu minh họa và nguồn ảnh). Từ 13/12/2026 "nhịp" đọc là chương của kịch bản mới, "nhịp 6" là chương cuối; thanh cuộn gốc giữ chương hiện tại và URL theo chương, mở link có mốc chương thì vào thẳng chương đó; máy quay đọc tiến độ làm mượt riêng; khổ dọc có điểm đặt máy riêng cho từng chương. Khổ dọc không thu nhỏ điện thoại nổi: màn app hiện thành thẻ đáy giống bảng trượt của app (một số lớn, tối đa hai dòng, chữ từ 13 px), thẻ ước tính và thẻ chốt cũng neo ở đáy; thanh trên khổ dọc luôn có "Xem bản đồ xe" (cổng b 13/12/2026).
UX-DR31: Kịch bản trang mở đầu theo chương (viết lại ở correct course 13/12/2026, chốt chi tiết ở bmad-ux tháng 12/2026). Thang đi bộ là một buổi sáng của Lan ở ký túc xá Green Living Hub: mở trang, Bãi ký túc xá (số xe thật, xe pin yếu bị ẩn), mở khóa (quét hoặc nhập mã, ví từ 10.000đ), qua cầu (tiền tăng theo đường), tới lớp (trả ở Bãi giảng đường, xe khóa thì tiền dừng, chuyến 0,3 km chốt 3.300đ). Buổi chiều, ra đường lớn: scooter điện ở lại trong khuôn viên, Lan lấy xe đạp điện N-12 ở Bãi quảng trường, chụp ảnh đội mũ; máy cẩu một cú liền đổi sang thang thành phố. Sang cơ sở B, A: chọn Bãi cổng chính B thì biết trước 8,1 km, chừng 35 phút, 13.800đ, tới nơi trừ đúng số đó, Điểm lái 92; xe đạp nối sang A; A và B nhận ra được trên sa bàn bản C (nền bản đồ in kín mặt bàn, ba cơ sở nhô thành bệ, chọn ở cổng b). Chương "giữa hai tiết" (Bãi giảng đường → Bãi tòa N1, 0,5 km, 3.500đ) bỏ ở cổng a 13/12/2026 vì hai bãi thật chỉ cách nhau chừng 100 m. Tám chương có URL riêng; mức đời sống 1 (xe, xe buýt nội bộ, lá rơi, không có người). Chương cuối hạ cánh vào bản đồ xe thật (4 bãi Cơ sở N, giá ví dụ, "Đăng nhập để thuê xe"), khung cuối trùng từng điểm với lớp MapLibre bấm được; không vẽ tuyến chương 6, chấm xe xếp lưới nhỏ quanh tâm bãi. Mỗi chương một ý; mọi lời hứa trỏ được tới FR hoặc dữ liệu seed. Bảy nhịp cũ (0–6, chuyến Giảng đường → Tòa N1) là lịch sử của story 14.2–14.7.
UX-DR32: Chín mô hình 3D dựng bằng code: điện thoại (cao nhất, màn hình texture gấp đôi đổi theo nhịp), scooter điện N-05 (cao, QR đọc được, chữ UEH, dải đèn, khóa bánh, ghi đông đủ chi tiết, giá kẹp điện thoại, kèm bản rút gọn), xe đạp điện (vừa, bản rút gọn), xe đạp (vừa thấp), Cơ sở N (cao dọc tuyến, dạng phẳng và dạng khối chung hình học), bãi xe/ô đỗ/khóa, mặt nổi A–B–N, dải tuyến và chấm loại xe, nền studio; mô hình xe dùng chung cho landing, thẻ xe, màn mở khóa, kết thúc chuyến và giám sát 3D. Thêm từ 13/12/2026: ký túc xá Green Living Hub cùng rạch, cầu, đường nội bộ (mức chi tiết ngang Cơ sở N, theo ảnh thật, dùng chung cho trang mở đầu và giám sát 3D); xe đạp điện kiểu Việt Nam (gầm thấp như xe máy, có bàn đạp, giỏ, đèn pha, gương, baga) và xe đạp nâng cấp; vật thể cảnh dày (cây, ghế, đèn, xe đỗ, xe buýt nội bộ), mũ bảo hiểm cho màn chụp ảnh đội mũ, và sa bàn thành phố bản C có Cơ sở A, B nhận ra được. Mọi mô hình dựng bằng script theo ảnh thật; không tải hay mua mô hình. Từ 13/12/2026 bỏ nền studio và giá kẹp điện thoại (điện thoại nổi là HTML, không giá kẹp); nhãn QR của N-05 đặt trên hộp điều khiển theo CAD.
UX-DR33: Chất lượng cảnh: ánh sáng có hướng, bóng mềm, phản chiếu sơn và kính, vát cạnh, vật liệu có vân, không low-poly; chữ trên cảnh không có khung, dùng màn mờ từ mép và quầng sáng; chữ trên màn hình thiết bị nét khi máy đẩy sát; chữ nhỏ nhất trên cảnh 13 px ở khổ 390; ánh sáng tĩnh nướng bằng script, mô hình soát bằng ảnh chụp cùng góc với ảnh thật (DESIGN.md); đường lùi không WebGL đủ tiêu đề, câu phụ, nút, không tràn ngang ở 1440 và 390.

**Giám sát và dashboard**

UX-DR34: Màn giám sát: dải 3 ô luôn hiện (K1 Xe dùng được "33/37 · cần ít nhất 34"; K2 Bãi hết xe; số việc quá hạn kèm việc cũ nhất); khối "Trước cao điểm" (giờ cao điểm kế tiếp, K4, K5, K7, K6; mở sẵn đầu ca và 30 phút trước cao điểm, thu thành một dòng khi đã xem); hàng việc góc phải.
UX-DR35: Giám sát 3D Cơ sở N: công tắc 2D/3D; thanh máy quay với góc dựng sẵn (Toàn cảnh, Ký túc xá, Giảng đường, Tòa N1, Quảng trường), xoay, phóng to, thu nhỏ; panel xe (cùng nội dung 2D), panel bãi (đỗ/sức chứa, sẵn sàng, thời gian hết xe, dự báo cao điểm, danh sách xe, lối "Xem bảng bãi ở tab Vận hành"); cảnh báo trong cảnh; bấm toast thì máy bay tới xe.
UX-DR36: Tab Vận hành: lọc cơ sở, loại xe, kỳ; K8, K9, K1 lúc cao điểm, K10; biểu đồ chuyến theo giờ (thực tế nét liền, dự báo nét đứt, cùng thứ tuần trước, dải cao điểm); bảng bãi; lưới dự báo 7 ngày theo bãi.
UX-DR37: Tab Doanh thu (chỉ Quản trị viên): doanh thu sau hoàn so kỳ trước, K11 theo loại xe, tỉ lệ hoàn kèm số khiếu nại chờ, cột chồng theo ngày có đường tổng kỳ trước, bảng loại xe, nút xuất Excel.
UX-DR38: Tab Nhóm hành vi (chỉ Quản trị viên): K12 tỉ trọng người/chuyến/doanh thu, đánh dấu nhóm có tỉ trọng chuyến ≥ 2× tỉ trọng người, khối "Đọc nhanh", nút "Mở bảng giá".
UX-DR39: Biểu đồ theo skill `dataviz` và bảng màu chart-1..4, luôn có nhãn tên chuỗi và bảng số; tránh đồng hồ kim, biểu đồ tròn; Recharts.
UX-DR40: Bộ số mẫu thống nhất cho seed demo: 50 xe, Cơ sở N 37 xe; sáng 27/11 26 sẵn sàng (17 scooter điện, 5 xe đạp điện, 4 xe đạp), 2 đặt giữ, 5 đang chạy, 1 pin yếu, 2 bảo trì, 1 mất kết nối; Giảng đường 16/16, Tòa N1 3/12, Quảng trường 12/12 (số theo 3 bãi cũ). Từ 13/12/2026 Cơ sở N có 4 bãi: Bãi ký túc xá 8 xe (5 scooter điện, 2 xe đạp điện, 1 xe đạp), Bãi giảng đường 10 (4, 3, 3), Bãi tòa N1 10 (3, 4, 3), Bãi quảng trường 9 (3, 3, 3); theo loại xe vẫn 15, 12, 10. Sức chứa 16, 20, 16, 16. Lúc 8:10 sáng 27/11 (tính lại ở bmad-ux 13/12/2026): 26 sẵn sàng (11 scooter điện, 8 xe đạp điện, 7 xe đạp), 2 đặt giữ, 5 đang chạy, 1 pin yếu (N-03), 2 bảo trì, 1 mất kết nối, K1 33/37; đỗ/sức chứa Bãi ký túc xá 4/16 (3 sẵn sàng), Bãi giảng đường 16/20 (14), Bãi tòa N1 3/16 (0, hết xe 25 phút), Bãi quảng trường 9/16 (9). Bảng chi tiết ở "Bộ số mẫu thống nhất" của EXPERIENCE.md.

### FR Coverage Map

Mỗi FR gắn với epic chịu trách nhiệm chính; story cụ thể nằm ở bảng truy vết trong `gate3-stories-questions.md` mục (c) và ở dòng **Phủ:** của từng story.

FR-01: Epic 2 - Đăng ký bằng email trường, gán loại Người thuê
FR-02: Epic 2 - Kích hoạt bằng OTP
FR-03: Epic 2 - Đăng nhập, đăng xuất
FR-04: Epic 2 - Quên và đặt lại mật khẩu (mọi vai trò)
FR-05: Epic 2 - Hồ sơ và đổi mật khẩu (giao diện nhân viên ở Epic 5)
FR-06: Epic 4 - Khách xem bản đồ xe và Bảng giá
FR-07: Epic 4 - Bản đồ Xe, lọc Loại xe, thẻ xe (quãng đường dự đoán thay bằng mô hình ở Epic 11)
FR-08: Epic 4 - Đặt giữ 10 phút
FR-09: Epic 4 - Mở khóa bằng QR hoặc mã xe
FR-10: Epic 4 - Sáu điều kiện từ chối mở khóa (lý do Báo hỏng nặng hoàn tất ở Epic 7)
FR-11: Epic 10 - Điểm đến, Tuyến gợi ý, Cước ước tính
FR-12: Epic 4 - Màn Chuyến đang chạy, nhắc 80% số dư
FR-13: Epic 4 - Kết thúc Chuyến trong bán kính Bãi xe, khóa, tính Cước, trừ Ví
FR-14: Epic 10 - Cước theo Tuyến gợi ý, Lệch tuyến dùng km thực tế
FR-15: Epic 4 - Đánh giá Chuyến (hiện bên quản trị ở Epic 5)
FR-16: Epic 8 - Nạp tiền VNPay sandbox
FR-17: Epic 4 - Số dư và lịch sử Giao dịch
FR-18: Epic 4 - Lịch sử Chuyến và lộ trình
FR-19: Epic 7 - Báo hỏng kèm ảnh
FR-20: Epic 4 (hạ tầng và 3 loại đầu) và Epic 8 (đủ 6 loại, kiểm chứng trọn)
FR-21: Epic 8 - Gửi khiếu nại Cước
FR-22: Epic 5 - Bản đồ đội xe 2D
FR-23: Epic 5 - Danh sách và chi tiết Xe
FR-24: Epic 5 - Lệnh từ xa, bước hỏi lại
FR-25: Epic 5 - Vào, ra bảo trì
FR-26: Epic 7 - Xử lý Báo hỏng, chặn thuê, yêu cầu trả xe
FR-27: Epic 5 - Cảnh báo theo ngưỡng, nhận việc, đóng
FR-28: Epic 5 (story 5.8, gộp 6.1 ngày 13/12/2026) - Quản lý Xe, sinh QR và Mã thiết bị (dữ liệu nạp sẵn ở Epic 3)
FR-29: Epic 6 - Quản lý Bãi xe (dữ liệu nạp sẵn ở Epic 3)
FR-30: Epic 6 - Vẽ Vùng hoạt động và Vùng cấm đỗ
FR-31: Epic 5 - Tra cứu Người thuê, Khóa tài khoản
FR-32: Epic 6 - Tài khoản nhân viên
FR-33: Epic 8 - Nạp, hoàn tiền thủ công
FR-34: Epic 8 - Duyệt khiếu nại, hoàn tiền
FR-35: Epic 4 (Bảng giá mẫu, hàm Cước) và Epic 6 (màn cấu hình Bảng giá)
FR-36: Epic 12 - Dashboard thống kê
FR-37: Epic 12 - Xuất Excel
FR-38: Epic 6 - Nhật ký thao tác
FR-39: Epic 3 - Nhận bản tin thiết bị
FR-40: Epic 3 - Lệnh xe có hạn 30 giây (giao diện thất bại ở Epic 4 và 5)
FR-41: Epic 9 - Chatbot
FR-42: Epic 9 - AI phân loại ảnh Báo hỏng
FR-43: Epic 11 (mô hình) và Epic 12 (hiển thị)
FR-44: Epic 11 - Phát hiện bất thường
FR-45: Epic 11 - Dự đoán quãng đường còn đi được
FR-46: Epic 13 - Cảnh 3D Cơ sở N
FR-47: Epic 9 - Ảnh trả xe, Cờ vi phạm
FR-48: Epic 9 - Ảnh đội mũ
FR-49: Epic 11 - Bảo trì dự đoán
FR-50: Epic 9 - Phân loại, tóm tắt khiếu nại
FR-51: Epic 11 (mô hình) và Epic 12 (biểu đồ)
FR-52: Epic 10 - Sự kiện lái và Điểm lái
FR-53: Epic 5 - Danh sách, chi tiết Chuyến bên quản trị
FR-54: Epic 8 - Người thuê theo dõi khiếu nại và Báo hỏng
FR-55: Epic 1 (sổ cấu hình có kiểu) và Epic 6 (màn Cấu hình)

NFR: NFR-16, 17, 13, 15 ở Epic 1; NFR-05, 06, 09, 12 ở Epic 2; NFR-14 ở Epic 3; NFR-02, 03, 04 ở Epic 4; NFR-07, 11 ở Epic 5; NFR-10 ở Epic 1 và Epic 6; NFR-18, 19, 20, 24 ở Epic 9; NFR-21, 22 ở Epic 9 và 11; NFR-08 ở Epic 12; NFR-23 ở Epic 13; NFR-01 ở Epic 1 (máy soát chữ) và Epic 15 (kiểm trên điện thoại thật). Epic 15 đo lại và chốt bằng chứng cho mọi NFR.

## Epic List

Thứ tự epic là thứ tự làm, theo "làm phần khả thi trước" của PRD §8.1 và chỉ đạo của người làm đồ án: nền tảng → tài khoản → Trình giả lập và MQTT → thuê xe tới trừ Ví → web quản trị giám sát → vận hành còn lại → AI → học máy → báo cáo → 3D. Epic sau chỉ dựa trên epic trước. Từ correct course 13/12/2026, thứ tự build là xen kẽ: một đơn vị trang mở đầu (Epic 14), rồi một đơn vị luồng chính, theo `sprint-status.yaml`.

### Epic 1: Nền tảng chạy bằng một lệnh
Người làm đồ án (và giảng viên trên máy mới) khởi chạy toàn bộ hệ thống bằng `docker compose up`, mở được Swagger, trang web khung có đúng phông, màu, linh kiện và bản đồ nền; có khung kiểm thử gắn mã yêu cầu, HTTPS công khai và sao lưu. Hai spike kỹ thuật bắt buộc chạy trước khi dựng nghiệp vụ.
**FRs covered:** FR-55 (sổ cấu hình). **NFRs:** NFR-01 (máy soát chữ), NFR-10 (nhật ký chỉ thêm), NFR-13, NFR-15, NFR-16, NFR-17.

### Epic 2: Tài khoản và truy cập
Khách đăng ký bằng email trường, kích hoạt bằng OTP, đăng nhập và được rẽ đúng bề mặt theo vai trò; mọi vai trò đặt lại và đổi được mật khẩu; Người thuê sửa hồ sơ trong vỏ app PWA. Quyền được kiểm ở API ngay từ đầu.
**FRs covered:** FR-01, FR-02, FR-03, FR-04, FR-05. **NFRs:** NFR-05, NFR-06, NFR-09, NFR-12.

### Epic 3: Xe giả lập kết nối với hệ thống
50 Xe ảo của Trình giả lập xác thực bằng Mã thiết bị, gửi bản tin qua MQTT đúng chu kỳ như xe thật, nhận Lệnh xe và xác nhận trong 30 giây; hệ thống suy ra Trạng thái xe và có kịch bản demo điều khiển qua backend. Cơ sở N có Bãi ký túc xá và ranh khuôn viên mở rộng tới khu ký túc xá Green Living Hub (story 3.7, thêm 13/12/2026).
**FRs covered:** FR-39, FR-40. **NFRs:** NFR-14.

### Epic 4: Tìm xe, thuê và trả xe, trừ Ví
Khách xem bản đồ xe và Bảng giá; Người thuê giữ xe, quét QR mở khóa, theo dõi Chuyến, trả xe ở bãi và bị trừ đúng Cước một lần (Cước tính theo km thực tế), xem Ví, lịch sử Chuyến, nhận thông báo, đánh giá Chuyến. Đây là luồng chính SM-2 với cả ba Loại xe.
**FRs covered:** FR-06, FR-07, FR-08, FR-09, FR-10, FR-12, FR-13, FR-15, FR-17, FR-18, FR-20 (một phần), FR-35 (một phần). **NFRs:** NFR-02, NFR-03, NFR-04.

### Epic 5: Web quản trị giám sát và điều khiển đội xe
Nhân viên vận hành theo dõi đội xe trên bản đồ 2D thời gian thực, nhận và xử lý Cảnh báo theo ngưỡng trong hàng việc, khóa, mở, bật còi, chuyển bảo trì từ xa, xem danh sách Xe, Chuyến và Người thuê; Quản trị viên khóa tài khoản và điều khiển Trình giả lập khi demo.
**FRs covered:** FR-22, FR-23, FR-24, FR-25, FR-27, FR-28 (story 5.8 gộp 6.1 từ 13/12/2026), FR-31, FR-53. **NFRs:** NFR-07, NFR-11.

### Epic 6: Danh mục, Bảng giá, nhân viên, nhật ký và cấu hình
Quản trị viên thêm Xe (QR và Mã thiết bị tự sinh), quản lý Bãi xe, vẽ vùng, đặt Bảng giá có ngày hiệu lực, tạo tài khoản nhân viên, sửa cấu hình hệ thống và truy được ai đã đổi gì.
**FRs covered:** FR-29, FR-30, FR-32, FR-35, FR-38, FR-55 (FR-28 chuyển sang Epic 5 khi gộp 6.1 vào 5.8). **NFRs:** NFR-09, NFR-10.

### Epic 7: Báo hỏng và bảo trì
Người thuê báo hỏng kèm ảnh; Nhân viên vận hành nhận việc, phân loại, xử lý và đóng phiếu; Báo hỏng nặng chặn thuê và yêu cầu người đang đi trả xe, Báo hỏng nhẹ chỉ hiện ghi chú.
**FRs covered:** FR-19, FR-26, FR-10 (lý do Báo hỏng nặng). **NFRs:** NFR-24 (quyền xem ảnh).

### Epic 8: Nạp tiền, khiếu nại và hoàn tiền
Người thuê nạp tiền qua VNPay sandbox (có đường dự phòng nạp thủ công), gửi khiếu nại Cước và theo dõi kết quả cùng phiếu Báo hỏng; Quản trị viên duyệt và hoàn tiền; đủ sáu loại thông báo.
**FRs covered:** FR-16, FR-20, FR-21, FR-33, FR-34, FR-54. **NFRs:** NFR-04, NFR-10.

### Epic 9: Trợ lý AI cho chuyến đi, báo hỏng và khiếu nại
Năm tính năng mô hình ngôn ngữ đi qua một cổng: phân loại ảnh Báo hỏng, Ảnh đội mũ trước khi mở khóa xe đạp điện, Ảnh trả xe và Cờ vi phạm, chatbot, phân loại và tóm tắt khiếu nại; người quyết cuối vẫn là nhân viên.
**FRs covered:** FR-41, FR-42, FR-47, FR-48, FR-50. **NFRs:** NFR-18, NFR-19, NFR-20, NFR-21 (phần chấm ảnh), NFR-24.

### Epic 10: Tuyến gợi ý, Cước theo tuyến và Điểm lái
Người thuê chọn điểm đến để thấy tuyến, thời gian và Cước ước tính trước khi mở khóa; đi đúng tuyến thì km tính theo tuyến; mỗi Chuyến có Điểm lái kèm Sự kiện lái trên lộ trình.
**FRs covered:** FR-11, FR-14, FR-52.

### Epic 11: Học máy trên dữ liệu giả lập
Năm mô hình học máy chạy theo lịch trên dữ liệu Trình giả lập sinh ra: quãng đường còn đi được, phát hiện bất thường, Nguy cơ hỏng, dự báo lượt thuê, Nhóm hành vi; mỗi mô hình có script đánh giá thắng mốc đơn giản.
**FRs covered:** FR-43, FR-44, FR-45, FR-49, FR-51. **NFRs:** NFR-21 (MAPE), NFR-22.

### Epic 12: Báo cáo thống kê
Nhân viên vận hành và Quản trị viên xem tab Vận hành có dự báo và khối "Trước cao điểm"; Quản trị viên xem tab Doanh thu, Nhóm hành vi và xuất Excel.
**FRs covered:** FR-36, FR-37, FR-43 (hiển thị), FR-51 (biểu đồ). **NFRs:** NFR-08, NFR-09.

### Epic 13: Giám sát 3D Cơ sở N và mô hình xe
Nhân viên vận hành bật cảnh 3D Cơ sở N (gồm khu ký túc xá Green Living Hub từ 13/12/2026), thấy Xe di chuyển theo thời gian thực, bấm Xe hoặc Bãi xe để thao tác; ba mô hình xe dựng bằng code dùng chung cho app người thuê.
**FRs covered:** FR-46. **NFRs:** NFR-23.

### Epic 14: Trang mở đầu điện ảnh
Khách mở trang và đi theo một buổi sáng của sinh viên ở ký túc xá Green Living Hub: lấy scooter ở Bãi ký túc xá, qua cầu tới lớp; buổi chiều lấy xe đạp điện ra đường lớn, biết trước số tiền sang Cơ sở B; cảnh đổi sang thang thành phố, nơi xe đạp điện và xe đạp nối Cơ sở N với B và A; trang kết ở bản đồ xe thật để đăng nhập thuê xe. Làm lại lần năm theo correct course 13/12/2026.
**FRs covered:** FR-06 (mặt ngoài). **UX:** UX-DR30–UX-DR33.

### Epic 15: Sẵn sàng bảo vệ, đủ 79 kiểm chứng
Người làm đồ án có bảng truy vết 79/79 yêu cầu có kiểm tra, số đo hiệu năng, bảng kết quả AI và học máy, kịch bản demo chạy trọn trên máy mới và trên điện thoại thật.
**FRs covered:** kiểm chứng lại toàn bộ. **NFRs:** NFR-01, NFR-02, NFR-03, NFR-07, NFR-08, NFR-16, NFR-18, NFR-21, NFR-22, NFR-23 (đo và lưu bằng chứng).

## Epic 1: Nền tảng chạy bằng một lệnh

Người làm đồ án (và giảng viên trên máy mới) khởi chạy toàn bộ hệ thống bằng `docker compose up`, mở được Swagger, trang web khung có đúng phông, màu, linh kiện và bản đồ nền; có khung kiểm thử gắn mã yêu cầu, HTTPS công khai và sao lưu. Hai spike kỹ thuật bắt buộc chạy trước khi dựng nghiệp vụ. Không có starter template bên ngoài: story 1.1 dựng khung theo mục Structural Seed của spine kiến trúc.

### Story 1.1: Khung repo và docker compose một lệnh

Là người làm đồ án,
tôi muốn khởi chạy mọi dịch vụ bằng một lệnh `docker compose up`,
để giảng viên chạy được hệ thống trên máy mới mà không cài tay từng phần.

**Giao diện:** `ui: false`
**Phủ:** NFR-16; AD-1, AD-4, AD-25, AD-29; cây thư mục Structural Seed
**Phụ thuộc:** không

**Acceptance Criteria:**

**Given** repo mới clone và tệp `.env` chép từ `.env.example`
**When** chạy `docker compose up`
**Then** các dịch vụ `db` (postgis 18-3.7, volume gắn `/var/lib/postgresql`), `mqtt` (EMQX 5.9.4), `api`, `web` (Caddy 2.11), `sim`, `mailpit`, `backup` đều lên và giữ trạng thái chạy
**And** `GET /api/v1/health` qua Caddy trả 200, `web` phục vụ bản build Vite có ba đường `/`, `/app`, `/admin` (trang trống tạm), Caddy không proxy `/internal`

**Given** cây thư mục theo Structural Seed (`backend/` uv, `simulator/` uv, `web/`, `tools/models/`, `infra/`, `scripts/`, `docs/api/`, `docs/demo/`)
**When** chạy `uv run ruff check` ở `backend/` và `npm run lint` (Biome) ở `web/`
**Then** cả hai qua, phiên bản gói khớp bảng Stack (Python 3.13, FastAPI 0.165, React 19.3.1 ghim đúng, TypeScript 5.9.3)
**And** `api` chạy đúng 1 worker uvicorn; `.env` nằm trong `.gitignore`

### Story 1.2: Spike GeoAlchemy2 + asyncpg và scikit-learn + pandas

Là người làm đồ án,
tôi muốn thử trước hai tổ hợp thư viện chưa được kiểm sâu,
để biết sớm có phải hạ phiên bản trước khi viết nghiệp vụ không gian và học máy.

**Giao diện:** `ui: false`
**Phủ:** Câu hỏi mở 6 của spine; AD-5, AD-22
**Phụ thuộc:** 1.1

**Acceptance Criteria:**

**Given** container `db` có PostGIS và backend dùng SQLAlchemy 2.1 async + asyncpg 0.32 + GeoAlchemy2 0.21
**When** chạy script spike tạo một bảng `geography(Point,4326)`, ghi hai điểm và truy vấn `ST_DWithin` qua `AsyncSession`
**Then** truy vấn trả đúng điểm trong bán kính, không lỗi kiểu dữ liệu
**And** nếu trượt, ghi phương án lùi đã thử (psycopg 3) và kết quả

**Given** scikit-learn 1.9.1 và pandas 3.1.1 trong `backend/`
**When** chạy một lần huấn luyện mẫu (IsolationForest và một hồi quy trên DataFrame giả) rồi lưu, nạp lại bằng joblib
**Then** huấn luyện, dự đoán, lưu, nạp đều chạy; nếu trượt thì hạ pandas xuống 2.x và ghi lý do
**And** kết quả hai spike ghi vào `.memlog.md` của thư mục kiến trúc và sửa bảng Stack nếu đổi phiên bản

### Story 1.3: Lõi backend: cấu hình, đồng hồ, lỗi chuẩn, Alembic và Swagger

Là người làm đồ án,
tôi muốn một lõi backend có cấu hình, đồng hồ giả được, dạng lỗi thống nhất và tài liệu API tự sinh,
để mọi mô-đun sau dùng chung một cách và giảng viên đọc được API ở `/docs`.

**Giao diện:** `ui: false`
**Phủ:** NFR-17; AD-4, AD-26 (mã lỗi), Consistency Conventions
**Phụ thuộc:** 1.1

**Acceptance Criteria:**

**Given** `core/config.py` (pydantic-settings) và `core/clock.py`
**When** mã gọi `core.clock.now()`
**Then** trả giờ UTC có múi giờ; kiểm thử thay được đồng hồ giả; không chỗ nào khác đọc `os.environ`

**Given** một endpoint ném lỗi nghiệp vụ hoặc nhận dữ liệu sai kiểu
**When** client gọi
**Then** body luôn là `{ "error": { "code": "SCREAMING_SNAKE", "message": "…", "details": {…} } }`, kể cả lỗi 422 của FastAPI
**And** log ứng dụng là JSON một dòng có `request_id`, không chứa mật khẩu, OTP, token

**Given** Alembic khởi tạo với migration gốc bật PostGIS và `pgcrypto`
**When** `api` khởi động
**Then** tự chạy `alembic upgrade head`
**And** `/docs` và `/openapi.json` mở được, mọi endpoint có `response_model` và tag theo mô-đun; có lệnh `cli export-openapi`

### Story 1.4: Nhật ký thao tác chỉ thêm và sổ cấu hình có kiểu

Là Quản trị viên,
tôi muốn mọi thao tác nhạy cảm được ghi nhật ký không sửa được, và mọi giá trị cấu hình có kiểu, có miền hợp lệ,
để truy được ai đã đổi gì và các mô-đun đọc cấu hình ngay từ đầu.

**Giao diện:** `ui: false`
**Phủ:** NFR-10 (phần lưu trữ), FR-55 (sổ cấu hình, chưa có màn); AD-17, AD-18
**Phụ thuộc:** 1.3

**Acceptance Criteria:**

**Given** bảng `audit_log` (D10) và hàm `core.audit.record(actor, action, entity, entity_id, old, new)`
**When** một service gọi `record` trong cùng phiên CSDL rồi giao dịch bị rollback
**Then** không có dòng nhật ký nào được ghi; giao dịch commit thì có đúng một dòng
**And** lệnh `UPDATE` hay `DELETE` trên `audit_log` bị trigger từ chối

**Given** `core/settings_registry.py` khai báo 6 nhóm của FR-55 (hạn OTP, thời gian Đặt giữ, thời gian Khóa đăng nhập tạm thời, mốc mất kết nối khi đỗ và khi chạy, trọng số Điểm lái 8/5/10/20, tốc độ giới hạn theo Loại xe) với khóa, kiểu, mặc định, miền hợp lệ
**When** mô-đun gọi `catalog.settings.get(key)` lúc bảng `system_setting` (D18) còn trống
**Then** nhận giá trị mặc định đúng kiểu; ghi qua `catalog.settings.set` ngoài miền thì trả 422 mã `SETTING_OUT_OF_RANGE`; ghi hợp lệ thì xóa cache
**And** `APP_PROFILE=demo` rút ngắn các mốc thời gian theo `.env`

### Story 1.5: Bộ mã dùng chung, bus sự kiện sau commit và luồng SSE

Là người làm đồ án,
tôi muốn một danh sách mã dùng chung, một bus sự kiện phát sau commit và đúng một luồng SSE cho mỗi phiên,
để app, web quản trị và cảnh 3D nhận cập nhật đẩy theo cùng một hợp đồng.

**Giao diện:** `ui: false`
**Phủ:** AD-3, AD-19, AD-33
**Phụ thuộc:** 1.3

**Acceptance Criteria:**

**Given** `core/enums.py` khai báo các `StrEnum` của AD-33 (Loại xe, Trạng thái xe, loại lỗi, mức, loại khiếu nại, loại Cảnh báo, lý do từ chối mở khóa, 6 loại thông báo)
**When** xuất OpenAPI
**Then** các enum có trong `components.schemas` và cột CSDL dùng `text` + `CHECK` đúng các giá trị này

**Given** `core/events.py` và một service phát một sự kiện thử trong giao dịch
**When** giao dịch rollback
**Then** sự kiện không được phát; commit thì sự kiện được phát đúng một lần sau commit

**Given** client có token hợp lệ (token thử ký bằng khóa của `.env`) mở `GET /api/v1/stream`
**When** backend phát sự kiện có schema khai báo ở `core/sse_events.py`
**Then** client nhận `event` và `data` đúng schema; sự kiện được lọc theo vai trò trước khi gửi
**And** Caddy tắt buffer cho đường `/api/v1/stream`; không có token thì bị từ chối (401)

### Story 1.6: Khung frontend: ba cây route, token, phông, chữ tiếng Việt và kiểu API sinh tự động

Là người làm đồ án,
tôi muốn ứng dụng `web/` có sẵn token màu, phông, thang cỡ của DESIGN.md, máy soát chữ và client API có kiểu,
để mọi màn sau trông nhất quán và không lọt chữ tiếng Anh hay mã FR lên giao diện.

**Giao diện:** `ui: true`
**Phủ:** UX-DR1, UX-DR3, UX-DR4, UX-DR5, UX-DR6, UX-DR7; NFR-01 (máy soát chữ); AD-25, AD-26
**Phụ thuộc:** 1.3, 1.5

**Acceptance Criteria:**

**Given** `web/` Vite + React Router chế độ data với ba cây route tải lười `/`, `/app/*`, `/admin/*`
**When** mở từng route
**Then** mỗi route chỉ tải gói của mình; `<html lang="vi">`

**Given** token của DESIGN.md (màu, thang cỡ, khoảng cách, bo góc) và ba phông tự lưu trữ Barlow Condensed 700, Be Vietnam Pro 400/500/600, JetBrains Mono 400
**When** dựng một trang mẫu chữ
**Then** nền là `{colors.canvas}` #e5e5e5, không có #fff hay #000 thuần, cao dòng display không dưới 0,93, chữ "đ" thường trong lớp display, số đổi theo thời gian dùng `tabular-nums`
**And** bộ 15 biểu tượng nét mảnh vẽ inline có đủ, không có emoji

**Given** `web/src/lib/format.ts`
**When** định dạng 3500 đồng, 500 m, 9.200.000 đồng, 33 trên 37
**Then** ra đúng "3.500đ", "0,5 km", "9,2 triệu", "33/37"; giờ theo Asia/Ho_Chi_Minh

**Given** `lint-copy.mjs` theo `copy-vi.md` chạy trong `npm run lint`
**When** một chuỗi giao diện chứa "chúng tôi", emoji, mã FR hoặc chữ tiếng Anh
**Then** lint báo lỗi và chặn build

**Given** `npm run gen:api` chạy `openapi-typescript` trên `/openapi.json`
**When** frontend gọi `GET /api/v1/health` qua `openapi-fetch` bọc TanStack Query
**Then** kiểu dữ liệu sinh tự động, `web/src/copy/errors.ts` ánh xạ `error.code` sang chữ tiếng Việt, client SSE trong `web/src/lib/sse.ts` tự nối lại

**Given** trang mẫu chữ đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/landing-desktop.html`, `mockups/app-flow.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 1.7: Linh kiện cơ bản theo DESIGN.md

Là người làm đồ án,
tôi muốn bộ linh kiện cơ bản (nút, nhãn, chip, huy hiệu, bộ lọc, công tắc, số tiền lớn, chấm trạng thái xe) dựng một lần trên shadcn/ui,
để mọi màn dùng chung hình thức và hành vi.

**Giao diện:** `ui: true`
**Phủ:** UX-DR2, UX-DR8, UX-DR10, UX-DR18 (`segmented-toggle`, `filter-chip`), UX-DR20, UX-DR26 (vùng chạm, màu không là tín hiệu duy nhất)
**Phụ thuộc:** 1.6

**Acceptance Criteria:**

**Given** trang xem linh kiện nội bộ (chỉ có ở bản dev)
**When** mở trang
**Then** có `button-primary`, `button-ghost`, `button-text`, `button-danger`, `tag-mint`, `status-chip` (kể cả chip "Quá hạn"), `badge-count`, `filter-chip` ("Tất cả" + 3 Loại xe kèm số xe, một lựa chọn), `segmented-toggle`, `money-figure` (số display, dòng cách tính bằng tiền)
**And** nút cao tối thiểu 44px trên khổ điện thoại, không có bóng đổ hay chuyển màu

**Given** sáu Trạng thái xe và ba Loại xe
**When** vẽ chấm xe ở chế độ quản trị và chế độ người thuê
**Then** mỗi trạng thái có màu và dấu hình riêng theo bảng DESIGN.md; chấm pin yếu và bảo trì trên nền thẻ có viền mực mảnh; hình chấm mã hóa Loại xe (tròn teal, tam giác mực, vuông xám)

**Given** linh kiện được điều hướng bằng bàn phím
**When** Tab qua từng linh kiện
**Then** vòng sáng tập trung thấy rõ trên cả nền xám lẫn thẻ trắng

**Given** trang xem linh kiện đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html`, `mockups/admin-desktop.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 1.8: Linh kiện lớp nổi

Là người làm đồ án,
tôi muốn bộ linh kiện lớp nổi (hộp thoại, bảng trượt, bảng nổi, thông báo nổi, bước hỏi lại, ô KPI, hàng việc, thanh bên quản trị) dựng sẵn,
để màn người thuê và màn giám sát lắp ráp từ cùng một bộ.

**Giao diện:** `ui: true`
**Phủ:** UX-DR12, UX-DR13 (hình thức `task-row`), UX-DR14, UX-DR15, UX-DR16, UX-DR18 (`bottom-sheet`), UX-DR19 (hình thức `admin-rail`), UX-DR26
**Phụ thuộc:** 1.7

**Acceptance Criteria:**

**Given** trang xem linh kiện
**When** mở `dialog`, `bottom-sheet`, `floating-panel`, `toast`, `inline-confirm`, `kpi-tile`, `task-row`, `admin-rail`
**Then** mỗi linh kiện đúng bo góc, đệm, màu của DESIGN.md (hộp thoại điện thoại bo 22px, bảng nổi 24px đệm 16px, thông báo nổi khối mực rộng 380px, bước hỏi lại nền `danger-surface` với nút nguy hiểm và nút "Hủy")

**Given** một hộp thoại đang mở
**When** người dùng bấm Esc hoặc nút đóng
**Then** hộp thoại trên cùng đóng; không có hộp thoại chồng hộp thoại; mọi hộp thoại có lối đóng

**Given** một thông báo nổi xuất hiện
**When** vài giây trôi qua
**Then** thông báo tự ẩn, không chặn thao tác, được đọc bằng `aria-live="polite"`; khi bật giảm chuyển động thì hiện không trượt

**Given** `kpi-tile` nhận giá trị và ngưỡng
**When** giá trị gần ngưỡng hoặc vượt ngưỡng
**Then** chip ngưỡng đổi vàng hoặc đỏ, kèm chữ (màu không là tín hiệu duy nhất)

**Given** trang xem linh kiện đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` mục 3, `mockups/admin-desktop.html` màn 1) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 1.9: Bộ bọc bản đồ MapLibre, nền PMTiles tự phục vụ và phép quy đổi tọa độ chung

Là người làm đồ án,
tôi muốn mọi bản đồ 2D dùng một bộ bọc MapLibre với nền bản đồ phục vụ cùng origin, và một hàm `geoToScene` duy nhất,
để bản đồ người thuê, bản đồ đội xe, trang mở đầu và cảnh 3D khớp nhau và chạy được khi không có mạng ngoài.

**Giao diện:** `ui: true`
**Phủ:** UX-DR21 (hình thức chấm xe, ghim bãi); AD-27
**Phụ thuộc:** 1.7

**Acceptance Criteria:**

**Given** tệp PMTiles cắt vùng vừa ba Cơ sở A, B, N ở `web/public/tiles/` và kiểu nền dịu `{colors.map-base}`
**When** mở trang bản đồ thử khi máy tắt mạng ngoài
**Then** bản đồ nền vẫn hiện đủ, không gọi dịch vụ tile bên ngoài; tệp đủ nhỏ để tải qua tunnel (ghi kích thước vào memlog)

**Given** bộ bọc `web/src/map/` có lớp chấm xe (theo Loại xe hoặc theo trạng thái) và lớp ghim bãi ("P" + số, hoặc đỗ/sức chứa)
**When** truyền danh sách Xe và Bãi xe mẫu
**Then** chấm và ghim vẽ đúng vị trí, chạm hoặc bấm chấm phát sự kiện chọn xe

**Given** `web/src/three/geo.ts → geoToScene(lon, lat)` với gốc ở tâm Cơ sở N (1 đơn vị = 1 m, +X đông, −Z bắc)
**When** chạy kiểm thử đơn vị với ba điểm mốc đã biết
**Then** sai số dưới 1 m trong phạm vi ba Cơ sở; hàm xuất được cho `tools/models` import

**Given** trang bản đồ thử đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html`, `mockups/admin-desktop.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 1.10: Khung kiểm thử theo cột Kiểm chứng và bảng truy vết

Là người làm đồ án,
tôi muốn mỗi kiểm thử gắn mã yêu cầu và một script liệt kê 79 yêu cầu kèm kiểm tra tương ứng,
để không yêu cầu nào bị quên trước buổi bảo vệ.

**Giao diện:** `ui: false`
**Phủ:** AD-32; SM-1
**Phụ thuộc:** 1.3, 1.6

**Acceptance Criteria:**

**Given** compose `test` có Postgres thật và mọi adapter giả
**When** chạy `uv run pytest` trong `backend/`
**Then** kiểm thử acceptance chạy với `httpx.AsyncClient`, đồng hồ giả, marker `@pytest.mark.req("FR-xx")` được đăng ký

**Given** Playwright cấu hình hai khổ 360 px và 1366 px
**When** chạy `npx playwright test`
**Then** kiểm thử mẫu chạy được, tên dạng `test.describe("FR-xx …")`

**Given** `scripts/trace.py` đọc danh sách 55 FR + 24 NFR từ PRD và quét marker pytest, Playwright và dòng mã trong `docs/demo/checklist.md`
**When** chạy script
**Then** in bảng 79 dòng (yêu cầu → kiểm tra) và trả mã lỗi khác 0 khi còn yêu cầu không có kiểm tra; ở thời điểm này báo đúng số yêu cầu còn thiếu

### Story 1.11: HTTPS công khai qua tunnel tên miền cố định và sao lưu CSDL hằng ngày

*Gộp từ story 1.11 (HTTPS công khai qua tunnel tên miền cố định), 1.12 (Sao lưu CSDL hằng ngày và khôi phục) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: false`
**Phủ (cộng dồn):** NFR-13; AD-29 · NFR-15; AD-23, AD-29
**Phụ thuộc (sau khi gộp):** 1.1

#### Phần 1.11: HTTPS công khai qua tunnel tên miền cố định

Là người làm đồ án,
tôi muốn mở hệ thống trên điện thoại qua một URL HTTPS cố định,
để camera, GPS trình duyệt, QR in sẵn và IPN của VNPay đều dùng được khi demo.

**Giao diện:** `ui: false`
**Phủ:** NFR-13; AD-29
**Phụ thuộc:** 1.1

**Acceptance Criteria:**

**Given** profile `tunnel` có container ngrok (ảnh `ngrok/ngrok` 3.39.13) với dev domain cố định trỏ vào `web`
**When** chạy `docker compose --profile tunnel up`
**Then** mở `PUBLIC_BASE_URL` trên điện thoại thấy biểu tượng ổ khóa và trang web khung
**And** luồng SSE đi qua tunnel không bị buffer (sự kiện thử tới trình duyệt điện thoại trong 2 giây)

**Given** mọi URL tuyệt đối dựng từ `PUBLIC_BASE_URL`
**When** khởi động lại tunnel
**Then** tên miền không đổi; `docs/demo/checklist.md` có dòng NFR-13 kèm cách kiểm và hạn mức ngrok miễn phí

#### Phần 1.12: Sao lưu CSDL hằng ngày và khôi phục

Là Quản trị viên,
tôi muốn CSDL được sao lưu tự động và khôi phục được sang CSDL trống,
để không mất dữ liệu demo khi máy gặp sự cố.

**Giao diện:** `ui: false`
**Phủ:** NFR-15; AD-23, AD-29
**Phụ thuộc:** 1.1

**Acceptance Criteria:**

**Given** container `backup` chạy `pg_dump -Fc` theo chu kỳ (hằng ngày, hồ sơ demo rút ngắn) và giữ N bản
**When** một chu kỳ trôi qua
**Then** có tệp sao lưu mới trong volume, bản cũ quá N bị xóa

**Given** `infra/backup/restore.sh`
**When** khôi phục bản mới nhất sang một CSDL trống
**Then** khôi phục thành công, số dòng các bảng khớp bản gốc
**And** `docs/demo/checklist.md` có dòng NFR-15 ghi cách kiểm

## Epic 2: Tài khoản và truy cập

Khách đăng ký bằng email trường, kích hoạt bằng OTP, đăng nhập và được rẽ đúng bề mặt theo vai trò; mọi vai trò đặt lại và đổi được mật khẩu; Người thuê sửa hồ sơ trong vỏ app PWA. Quyền được kiểm ở API ngay từ đầu. Màn: MĐ-02 đến MĐ-07, NT-26, NT-27 và vỏ app người thuê.

### Story 2.1: Phiên đăng nhập JWT và ma trận quyền ở API

Là người làm đồ án,
tôi muốn ma trận quyền của PRD §2.4 nằm ở một chỗ và mọi endpoint khai báo quyền,
để Nhân viên vận hành hay Người thuê không gọi được API ngoài quyền của mình dù biết đường dẫn.

**Giao diện:** `ui: false`
**Phủ:** NFR-09 (khung), NFR-12, NFR-05 (vùng `/me`); AD-15, AD-16
**Phụ thuộc:** 1.3, 1.4

**Acceptance Criteria:**

**Given** bảng `user_account` (D1) có vai trò `renter`/`operator`/`admin`, loại Người thuê, `password_hash`, `token_version`, `account_locked`, đếm sai mật khẩu, `login_locked_until`
**When** tạo tài khoản bằng `uv run python -m app.cli create-admin`
**Then** mật khẩu lưu bằng bcrypt, mở bảng trong CSDL không thấy bản gốc; mật khẩu dài hơn 72 byte UTF-8 hoặc ngắn hơn 8 ký tự bị từ chối (422)

**Given** `core/permissions.py` có enum quyền và bảng vai trò → tập quyền, `admin` gồm mọi quyền của `operator`
**When** một endpoint ngoài `/public`, `/auth`, `/payments` thiếu `Depends(require(Perm.…))`
**Then** kiểm thử quét router báo lỗi
**And** endpoint thử chỉ dành cho Quản trị viên gọi bằng token `operator` trả 403, không token trả 401

**Given** dependency `current_user` nhận JWT HS256 (hạn 8 giờ, mang `sub`, `role`, `tv`) từ cookie `httpOnly; Secure; SameSite=Lax` hoặc header `Authorization: Bearer`
**When** `token_version` của tài khoản tăng
**Then** mọi token cũ bị từ chối 401
**And** `GET /api/v1/me/permissions` trả tập quyền của người gọi để frontend ẩn menu; endpoint `/me/*` luôn lọc theo `current_user.id`, không nhận id người dùng trong đường dẫn

### Story 2.2: Đăng ký bằng email trường và kích hoạt bằng mã OTP

*Gộp từ story 2.2 (Đăng ký bằng email trường), 2.3 (Kích hoạt tài khoản bằng mã OTP) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-01, NFR-05 (đồng ý điều khoản, quyền vị trí); UC01; màn MĐ-03, MĐ-07 · FR-02; UC02; màn MĐ-04; AD-31 (cổng email, Mailpit); FR-55 (hạn OTP đọc từ cấu hình)
**Phụ thuộc (sau khi gộp):** 1.8, 2.1

#### Phần 2.2: Đăng ký bằng email trường

Là Khách có email UEH,
tôi muốn đăng ký bằng email trường và mật khẩu, đồng ý điều khoản và cấp quyền vị trí,
để có tài khoản Người thuê đúng loại Sinh viên hoặc Giảng viên/Nhân viên.

**Giao diện:** `ui: true`
**Phủ:** FR-01, NFR-05 (đồng ý điều khoản, quyền vị trí); UC01; màn MĐ-03, MĐ-07
**Phụ thuộc:** 2.1, 1.8

**Acceptance Criteria:**

**Given** màn Đăng ký
**When** Khách nhập email Gmail
**Then** đăng ký bị từ chối (mã `EMAIL_NOT_UEH`), màn nhắc dùng email trường, không tạo tài khoản

**Given** Khách nhập `…@st.ueh.edu.vn` hoặc `…@ueh.edu.vn`, mật khẩu hợp lệ, tích đồng ý điều khoản và cho phép vị trí
**When** bấm đăng ký
**Then** tài khoản được tạo ở trạng thái chưa kích hoạt, loại Người thuê là Sinh viên (đuôi `st.ueh.edu.vn`) hoặc Giảng viên/Nhân viên (đuôi `ueh.edu.vn`)
**And** chưa tích đồng ý điều khoản hoặc từ chối quyền vị trí thì nút đăng ký không gửi được và màn nói lý do; email đã đăng ký thì báo riêng

**Given** liên kết "Điều khoản" trên màn đăng ký
**When** mở
**Then** màn Điều khoản hiện nội dung tạm có ghi chú minh họa và có lối quay lại

**Given** màn Đăng ký và Điều khoản đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, dựng theo `mockups/sitemap.html` và `mockups/landing-desktop.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 2.3: Kích hoạt tài khoản bằng mã OTP

Là Khách vừa đăng ký,
tôi muốn nhận mã OTP qua email và nhập để kích hoạt,
để chỉ người sở hữu hộp thư trường mới dùng được tài khoản.

**Giao diện:** `ui: true`
**Phủ:** FR-02; UC02; màn MĐ-04; AD-31 (cổng email, Mailpit); FR-55 (hạn OTP đọc từ cấu hình)
**Phụ thuộc:** 2.2

**Acceptance Criteria:**

**Given** `integrations/email` có adapter SMTP (Mailpit khi phát triển) và adapter giả cho kiểm thử, mẫu thư tiếng Việt
**When** Khách đăng ký xong
**Then** thư chứa mã OTP tới hộp thư (thấy trong Mailpit); mã lưu dạng băm, dùng một lần, hạn lấy từ `catalog.settings`

**Given** tài khoản chưa kích hoạt
**When** đăng nhập bằng đúng email và mật khẩu
**Then** bị từ chối với mã `ACCOUNT_NOT_ACTIVATED` và app dẫn sang màn Kích hoạt

**Given** màn Kích hoạt
**When** nhập mã sai hoặc mã hết hạn
**Then** báo lỗi riêng cho từng trường hợp; bấm "Gửi lại mã" thì mã cũ hết hiệu lực và thư mới tới
**And** nhập đúng mã thì tài khoản kích hoạt, màn hiện loại Người thuê

**Given** màn Kích hoạt đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 2.4: Đăng nhập, đăng xuất, rẽ theo vai trò, khóa đăng nhập tạm thời, quên và đặt lại mật khẩu

*Gộp từ story 2.4 (Đăng nhập, đăng xuất, rẽ theo vai trò và khóa đăng nhập tạm thời), 2.5 (Quên mật khẩu và đặt mật khẩu mới) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-03, NFR-06; UC03; màn MĐ-02; FR-55 (thời gian Khóa đăng nhập tạm thời) · FR-04; UC04; màn MĐ-05, MĐ-06
**Phụ thuộc (sau khi gộp):** 2.2

#### Phần 2.4: Đăng nhập, đăng xuất, rẽ theo vai trò và khóa đăng nhập tạm thời

Là người dùng có tài khoản (Người thuê, Nhân viên vận hành, Quản trị viên),
tôi muốn đăng nhập ở một màn chung và được đưa thẳng tới bề mặt của mình,
để không phải biết có mấy ứng dụng.

**Giao diện:** `ui: true`
**Phủ:** FR-03, NFR-06; UC03; màn MĐ-02; FR-55 (thời gian Khóa đăng nhập tạm thời)
**Phụ thuộc:** 2.3

**Acceptance Criteria:**

**Given** màn Đăng nhập
**When** nhập sai mật khẩu
**Then** báo lỗi, không lộ email có tồn tại hay không

**Given** một tài khoản nhập sai mật khẩu 5 lần liên tiếp
**When** thử lần thứ 6 kể cả với mật khẩu đúng
**Then** bị Khóa đăng nhập tạm thời 15 phút (mặc định cấu hình), màn nói còn bao lâu; hết hạn thì đăng nhập được, bộ đếm về 0 sau lần đúng

**Given** đăng nhập đúng
**When** vai trò là `renter`
**Then** vào `/app`; vai trò `operator` hoặc `admin` thì vào `/admin`

**Given** đã đăng nhập
**When** bấm đăng xuất rồi mở lại một trang cần đăng nhập
**Then** cookie bị xóa và trang chuyển về màn Đăng nhập

**Given** màn Đăng nhập đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 2.5: Quên mật khẩu và đặt mật khẩu mới

Là người dùng quên mật khẩu (kể cả Nhân viên vận hành),
tôi muốn nhận link đặt lại qua email,
để tự lấy lại tài khoản mà không cần nhờ Quản trị viên.

**Giao diện:** `ui: true`
**Phủ:** FR-04; UC04; màn MĐ-05, MĐ-06
**Phụ thuộc:** 2.4

**Acceptance Criteria:**

**Given** màn Quên mật khẩu
**When** nhập email đã đăng ký
**Then** thư có link đặt lại (dựng từ `PUBLIC_BASE_URL`) tới hộp thư; màn hiện trạng thái đã gửi thư; email chưa đăng ký thì báo riêng

**Given** link đặt lại còn hạn
**When** mở link và đặt mật khẩu mới ở màn Đặt mật khẩu mới
**Then** đăng nhập được bằng mật khẩu mới, mật khẩu cũ bị từ chối, `token_version` tăng, link không dùng lại được
**And** link hết hạn thì màn báo hết hạn và có lối gửi lại

**Given** một tài khoản Nhân viên vận hành tạo bằng CLI
**When** chạy cùng luồng
**Then** đăng nhập được bằng mật khẩu mới và vào `/admin`

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 2.6: Vỏ app người thuê, PWA, hồ sơ cá nhân và đổi mật khẩu

*Gộp từ story 2.6 (Vỏ app người thuê và PWA), 2.7 (Hồ sơ cá nhân và đổi mật khẩu) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** UX-DR27 (khổ 360), UX-DR28 (menu 7 mục, chuông), UX-DR29 (PWA, mất mạng), UX-DR25 (chữ menu); AD-25 · FR-05; UC05; màn NT-26, NT-27
**Phụ thuộc (sau khi gộp):** 2.4

#### Phần 2.6: Vỏ app người thuê và PWA

Là Người thuê,
tôi muốn một vỏ app có menu ảnh đại diện, chuông, và cài được lên màn hình chính,
để mọi màn ngoài luồng thuê xe đều mở từ cùng một chỗ trên điện thoại.

**Giao diện:** `ui: true`
**Phủ:** UX-DR27 (khổ 360), UX-DR28 (menu 7 mục, chuông), UX-DR29 (PWA, mất mạng), UX-DR25 (chữ menu); AD-25
**Phụ thuộc:** 2.4

**Acceptance Criteria:**

**Given** Người thuê đã đăng nhập trên điện thoại rộng 360 px
**When** mở `/app`
**Then** có vùng chính (bản đồ sẽ gắn ở Epic 4), ảnh đại diện mở menu "Lịch sử chuyến · Ví · Khiếu nại và báo hỏng · Bảng giá · Trợ giúp · Hồ sơ, đổi mật khẩu · Đăng xuất", chuông ở góc trên (số chưa đọc tạm là 0)
**And** không có thanh cuộn ngang; menu toàn màn có nút đóng; mục chưa có màn dẫn tới trạng thái rỗng có lối quay lại

**Given** manifest PWA `scope: /app/` và service worker (vite-plugin-pwa) chỉ lưu vỏ ứng dụng
**When** cài lên màn hình chính rồi tắt mạng
**Then** vỏ app vẫn mở, hiện dải báo mất mạng; dữ liệu API không được lưu đệm

**Given** vỏ app đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` phần menu) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 2.7: Hồ sơ cá nhân và đổi mật khẩu

Là Người thuê,
tôi muốn xem, sửa hồ sơ và đổi mật khẩu,
để thông tin của tôi đúng và tài khoản an toàn.

**Giao diện:** `ui: true`
**Phủ:** FR-05; UC05; màn NT-26, NT-27
**Phụ thuộc:** 2.6

**Acceptance Criteria:**

**Given** màn Hồ sơ cá nhân
**When** Người thuê sửa họ tên, số điện thoại rồi lưu
**Then** thông tin mới được lưu và hiện lại sau khi tải lại; email và loại Người thuê chỉ xem, không sửa

**Given** màn Đổi mật khẩu (dùng chung cho mọi vai trò qua `POST /api/v1/me/password`)
**When** nhập đúng mật khẩu cũ và mật khẩu mới hợp lệ
**Then** đăng nhập bằng mật khẩu cũ bị từ chối, bằng mật khẩu mới thì được; các phiên khác bị đăng xuất
**And** gọi cùng API bằng token Nhân viên vận hành cũng đổi được mật khẩu; `PATCH /me/profile` bằng token nhân viên trả 403

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 3: Xe giả lập kết nối với hệ thống

50 Xe ảo của Trình giả lập xác thực bằng Mã thiết bị, gửi bản tin qua MQTT đúng chu kỳ như xe thật, nhận Lệnh xe và xác nhận trong 30 giây; hệ thống suy ra Trạng thái xe và có kịch bản demo điều khiển qua backend. Sau epic này xe thật ESP32 + 4G chỉ cần tuân `docs/api/device-contract.md`. Story 3.7 (thêm 13/12/2026) đưa Bãi ký túc xá và ranh Cơ sở N mở rộng về phía nam vào dữ liệu, để trang mở đầu, app và web quản trị kể cùng một sự thật.

### Story 3.1: Danh mục nạp sẵn: Cơ sở, Bãi xe, Dock sạc, vùng và 50 Xe

Là người làm đồ án,
tôi muốn một lệnh nạp sẵn ba Cơ sở, các Bãi xe, Dock sạc, Vùng hoạt động mặc định và 50 Xe có Mã thiết bị,
để mọi story sau có dữ liệu thật để chạy và demo.

**Giao diện:** `ui: false`
**Phủ:** dữ liệu cho FR-07, FR-28, FR-29, FR-30; SM-3; UX-DR40; AD-2, AD-5, AD-6 (khóa bí mật), AD-29 (seed khi CSDL trống)
**Phụ thuộc:** 1.2, 1.3

**Acceptance Criteria:**

**Given** bảng `campus`, `station` (Point + `radius_m` + sức chứa), `charging_dock`, `zone` (kind `operating` theo Loại xe hoặc `no_parking`, Polygon), `vehicle` (Loại xe, mã xe, `qr_token`, Mã thiết bị `dev-` + 12 ký tự, bản băm khóa bí mật, `is_simulated`) tạo bằng migration
**When** chạy `uv run python -m app.cli seed-catalog` (hoặc `api` khởi động với CSDL trống)
**Then** có Cơ sở A, B, N; Cơ sở N có Bãi giảng đường, Bãi tòa N1, Bãi quảng trường; 50 Xe, trong đó Cơ sở N 37 Xe, đủ ba Loại xe; Dock sạc ở các bãi
**And** Vùng hoạt động scooter điện là khuôn viên từng Cơ sở; của xe đạp điện và xe đạp gồm cả tuyến giữa các Cơ sở

**Given** repo của `catalog` và `fleet`
**When** gọi hàm "bãi gần nhất của một điểm" và "điểm có nằm trong bán kính bãi" trên dữ liệu nạp sẵn
**Then** kết quả dùng `ST_DWithin`/`ST_Distance` của PostGIS và khớp tính tay trên ba điểm thử
**And** chạy lệnh nạp lần hai không tạo dữ liệu trùng

### Story 3.2: EMQX xác thực Mã thiết bị, nhận bản tin và suy ra Trạng thái xe

*Gộp từ story 3.2 (EMQX xác thực thiết bị bằng Mã thiết bị), 3.3 (Nhận bản tin thiết bị và suy ra Trạng thái xe) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: false`
**Phủ (cộng dồn):** NFR-14; AD-6; `docs/api/device-contract.md` · FR-39; AD-6, AD-7, AD-1 (MQTT consumer trong `lifespan`); FR-55 (mốc mất kết nối)
**Phụ thuộc (sau khi gộp):** 1.5, 3.1

#### Phần 3.2: EMQX xác thực thiết bị bằng Mã thiết bị

Là người làm đồ án,
tôi muốn broker chỉ nhận kết nối của Xe có Mã thiết bị và khóa đúng,
để dữ liệu gửi từ mã lạ bị từ chối ngay ở cửa.

**Giao diện:** `ui: false`
**Phủ:** NFR-14; AD-6; `docs/api/device-contract.md`
**Phụ thuộc:** 3.1

**Acceptance Criteria:**

**Given** EMQX cấu hình HTTP authn/authz gọi `POST /internal/mqtt/auth` và `/internal/mqtt/acl` trên cổng nội bộ 8001 của `api` (có header token bí mật, Caddy không proxy, không ra tunnel)
**When** một client kết nối bằng Mã thiết bị không có trong CSDL hoặc khóa sai
**Then** kết nối bị từ chối; client đúng thì được nhận

**Given** thiết bị `dev-A` đã kết nối
**When** publish vào `v1/dev/dev-B/telemetry` hoặc subscribe `v1/dev/dev-B/cmd`
**Then** EMQX từ chối; chỉ được publish `v1/dev/dev-A/telemetry`, `v1/dev/dev-A/ack` và subscribe `v1/dev/dev-A/cmd`
**And** tài khoản MQTT của backend và Trình giả lập nằm trong CSDL tích hợp của EMQX; `docs/api/device-contract.md` ghi đủ chủ đề, QoS, payload `"v": 1`, chu kỳ, cách tính khóa Xe ảo `HMAC(SIM_PROVISION_KEY, mã)`

#### Phần 3.3: Nhận bản tin thiết bị và suy ra Trạng thái xe

Là Nhân viên vận hành,
tôi muốn mọi bản tin Xe gửi lên được lưu và Trạng thái xe luôn suy ra bằng một hàm,
để vị trí, pin và trạng thái trên mọi màn khớp với thực tế.

**Giao diện:** `ui: false`
**Phủ:** FR-39; AD-6, AD-7, AD-1 (MQTT consumer trong `lifespan`); FR-55 (mốc mất kết nối)
**Phụ thuộc:** 3.2, 1.5

**Acceptance Criteria:**

**Given** MQTT consumer khởi động trong `lifespan` của `api`, nối lại có thử lại khi broker chưa sẵn
**When** một thiết bị gửi bản tin `telemetry` đúng hợp đồng (vị trí, tốc độ, khóa, gia tốc, góc nghiêng; Xe điện thêm `battery_pct`)
**Then** bản tin lưu vào `telemetry` (D4) đủ trường theo Loại xe; `vehicle.last_location`, `last_seen_at`, pin được cập nhật; sự kiện `fleet.telemetry_received` phát sau commit
**And** bản tin của xe đạp thường có `battery_pct` thì bỏ trường đó; payload sai định dạng hay `v` lạ bị bỏ qua và ghi log

**Given** `fleet.recompute_status(vehicle_id)` là nơi duy nhất ghi `vehicle.status`
**When** các sự kiện gốc đổi (bảo trì, có Chuyến hoặc lệnh mở chuyến đang chờ, quá mốc mất kết nối, có Đặt giữ còn hạn, Xe điện pin dưới 20%)
**Then** trạng thái chọn theo ưu tiên bảo trì > đang chạy > mất kết nối > đã đặt giữ > pin yếu > sẵn sàng; mỗi lần đổi ghi một dòng `vehicle_status_history` và phát `fleet.vehicle_status_changed`
**And** kiểm thử đơn vị phủ cả sáu trạng thái và các cặp chồng nhau

### Story 3.4: Trình giả lập 50 Xe gửi bản tin đúng chu kỳ

Là người làm đồ án,
tôi muốn một Trình giả lập đóng vai Thiết bị IoT cho cả ba Loại xe qua đúng giao thức của xe thật,
để mọi chức năng xe chạy được mà không cần phần cứng.

**Giao diện:** `ui: false`
**Phủ:** FR-39; AD-30; addendum (Trình giả lập)
**Phụ thuộc:** 3.2 *(số cũ trước khi gộp: 3.3)*

**Acceptance Criteria:**

**Given** `simulator/` là tiến trình Python riêng, không import mã backend, mỗi Xe ảo là một client MQTT với Mã thiết bị thật
**When** backend phát tin giữ lại `sim/control/fleet` (danh sách Xe ảo) lúc khởi động và mỗi khi danh mục Xe đổi
**Then** Trình giả lập tự tính khóa bằng HMAC và kết nối đủ 50 Xe; Xe mới thêm lúc chạy cũng được nhận

**Given** Xe ảo đang đỗ yên
**When** chờ chu kỳ
**Then** Xe gửi bản tin 5 phút một lần; Xe đang mở khóa hoặc chuyển động gửi 10 giây một lần (hồ sơ demo có thể rút ngắn); xe đạp thường không gửi `battery_pct`
**And** Xe ảo khởi động lại mặc định ở trạng thái khóa và gửi một bản tin ngay; kiểm thử tích hợp thấy dữ liệu của cả ba Loại xe trong CSDL đủ trường

**Given** tuyến chạy lưu sẵn trong `simulator/sim/routes/`
**When** Xe ảo đang mở khóa
**Then** Xe di chuyển dọc tuyến với tốc độ hợp lý theo Loại xe, Xe điện hao pin theo quãng đường; không gọi dịch vụ tìm đường

### Story 3.5: Lệnh xe có hạn 30 giây và kịch bản Trình giả lập điều khiển qua backend

*Gộp từ story 3.5 (Lệnh xe có hạn 30 giây do server giữ), 3.6 (Kịch bản Trình giả lập điều khiển qua backend) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: false`
**Phủ (cộng dồn):** FR-40; AD-8, AD-3 (`fleet.reconcile()`); UC28 · công cụ demo PRD §4.12 (không phải FR); AD-30; phục vụ kiểm chứng FR-27, FR-44, FR-52
**Phụ thuộc (sau khi gộp):** 2.1, 3.4

#### Phần 3.5: Lệnh xe có hạn 30 giây do server giữ

Là Nhân viên vận hành,
tôi muốn mỗi Lệnh xe (khóa, mở, còi) có kết quả chắc chắn trong tối đa 30 giây,
để biết xe đã làm theo hay phải ra tận nơi.

**Giao diện:** `ui: false`
**Phủ:** FR-40; AD-8, AD-3 (`fleet.reconcile()`); UC28
**Phụ thuộc:** 3.4

**Acceptance Criteria:**

**Given** bảng `vehicle_command` (D13: `kind`, `purpose`, `status` chờ/thành công/thất bại, `deadline_at = sent_at + 30 giây`, `late_ack_at`) và partial unique index "mỗi Xe tối đa một lệnh khóa/mở đang chờ"
**When** service `fleet.send_command()` tạo lệnh
**Then** dòng lệnh được ghi trước, rồi mới publish `cmd` QoS 1 có `cmd_id`, `expires_at`; gửi lệnh khóa/mở thứ hai khi đang có lệnh chờ trả 409; lệnh còi không bị giới hạn

**Given** Trình giả lập trả `ack` cùng `cmd_id`
**When** backend nhận ack
**Then** lệnh chuyển thành công bằng `UPDATE … WHERE status='pending' RETURNING`, phát `fleet.command_succeeded`; ack trùng bị bỏ qua

**Given** Trình giả lập của Xe đó đã tắt
**When** job `commands.expire` (mỗi giây) chạy sau 30 giây
**Then** lệnh thành thất bại và phát `fleet.command_failed`; ack tới muộn chỉ ghi `late_ack_at`; nếu đó là ack lệnh mở thì server gửi ngay lệnh khóa bù (`purpose` bù trừ)
**And** `api` khởi động lại thì `fleet.reconcile()` đóng lệnh quá hạn và gửi lệnh khóa bù cho Xe báo `unlocked` mà không có Chuyến; kiểm thử dùng đồng hồ giả, không chờ 30 giây thật

**Given** Nhân viên vận hành gọi `GET /api/v1/staff/commands/<id>`
**When** lệnh đang chờ, thành công hoặc thất bại
**Then** trả đúng trạng thái để giao diện hỏi lại mỗi giây khi mất SSE

#### Phần 3.6: Kịch bản Trình giả lập điều khiển qua backend

Là Quản trị viên,
tôi muốn ra lệnh cho Trình giả lập chạy kịch bản (chạy theo tuyến, tụt pin, phanh gấp, tăng tốc gấp, đổ xe, mất kết nối, di chuyển khi không có Chuyến),
để demo và kiểm thử được mọi tình huống mà không ghi thẳng vào CSDL.

**Giao diện:** `ui: false`
**Phủ:** công cụ demo PRD §4.12 (không phải FR); AD-30; phục vụ kiểm chứng FR-27, FR-44, FR-52
**Phụ thuộc:** 3.5, 2.1

**Acceptance Criteria:**

**Given** mô-đun `simcontrol` có `POST /api/v1/staff/sim/scenarios` và `GET /api/v1/staff/sim/status` (quyền Quản trị viên)
**When** Quản trị viên gửi kịch bản cho một Xe
**Then** backend publish lên `sim/control/<lệnh>`; chỉ tài khoản dịch vụ của backend được publish chủ đề này; token Nhân viên vận hành trả 403

**Given** từng kịch bản trong bảy kịch bản
**When** Trình giả lập nhận lệnh
**Then** Xe ảo đổi hành vi tương ứng và mọi thay đổi chỉ tới backend qua bản tin MQTT thường (kiểm bằng việc không có câu lệnh SQL nào từ `simulator/`)
**And** kịch bản phanh gấp, tăng tốc gấp, đổ xe đưa sự kiện vào mảng `events` của bản tin kế tiếp và gửi ngay, đúng hợp đồng

### Story 3.7: Bãi ký túc xá và ranh Cơ sở N mở rộng về phía nam

*Thêm ở correct course 13/12/2026.*

Là người làm đồ án,
tôi muốn hệ thống có Bãi ký túc xá và khuôn viên Cơ sở N gồm cả đường qua cầu,
để trang mở đầu, app và web quản trị kể cùng một sự thật và scooter đi ký túc xá → giảng đường không sinh cảnh báo ra khỏi vùng.

**Giao diện:** `ui: false`
**Phủ:** dữ liệu cho FR-07, FR-29, FR-30; SM-3; UX-DR40; AD-5, AD-27
**Phụ thuộc:** 3.1

**Acceptance Criteria:**

**Given** `CAMPUS_BOUNDARY["N"]` trong `backend/app/seed/osm_data.py` thêm phần phía nam (rạch, cầu, đường nội bộ, khu ký túc xá), có chú thích nguồn đo (`research/technical-ktx-green-living-hub-va-canh-lien-co-so-2026-12-13/imports/photos/ve-tinh-esri-ktx-z19.png`)
**When** chạy `seed-catalog` trên CSDL trống, rồi `export-seed-geo`
**Then** dữ liệu ra đúng như sau:
- Cơ sở N có 4 bãi; Bãi ký túc xá trước cửa bắc ký túc xá, bán kính 15 m, sức chứa 16, 2 Dock;
- tổng vẫn 50 Xe, Cơ sở N vẫn 37 Xe chia lại: Bãi ký túc xá 8 (5 scooter điện, 2 xe đạp điện, 1 xe đạp), Bãi giảng đường 10 (4, 3, 3), Bãi tòa N1 10 (3, 4, 3), Bãi quảng trường 9 (3, 3, 3);
- `tools/models/data/catalog-n.json` sinh lại, không sửa tay;
- `CAMPUS_CENTERS` và gốc `geoToScene` không đổi.

**And** Vùng hoạt động scooter điện của Cơ sở N chứa một điểm giữa cầu và không chứa một điểm ngoài ruộng phía nam ký túc xá (kiểm bằng `ST_Covers`)
**And** CSDL đã có dữ liệu thì một lệnh thêm Bãi ký túc xá và chia lại xe chạy được, chạy lần hai không tạo trùng


## Epic 4: Tìm xe, thuê và trả xe, trừ Ví

Khách xem bản đồ xe và Bảng giá; Người thuê giữ xe, quét QR mở khóa, theo dõi Chuyến, trả xe ở bãi và bị trừ đúng Cước một lần, xem Ví, lịch sử Chuyến, nhận thông báo, đánh giá Chuyến. Ở epic này Cước tính theo km thực tế (PRD §4.3 bước 1); Tuyến gợi ý, Ảnh đội mũ, Ảnh trả xe và Điểm lái được chèn vào cùng luồng ở Epic 9 và 10 mà không đổi luồng tiền. Sau epic này chạy được SM-2 với cả ba Loại xe (tiền vào Ví bằng lệnh CLI cho tới Epic 8). Correct course 13/12/2026: trang mở đầu bản tĩnh (4.3) chuyển vào story 14.16; phần Khách của bản đồ xe (4.4) đã xong ở đợt G, phần Người thuê và link QR gộp vào 4.5.

### Story 4.1: Bảng giá mẫu và một hàm Cước

Là Người thuê,
tôi muốn Cước luôn tính bằng một công thức theo Bảng giá đúng loại người và Loại xe,
để số ước tính, tạm tính và cước chốt không bao giờ lệch nhau.

**Giao diện:** `ui: false`
**Phủ:** FR-35 (dữ liệu và luật chọn giá), FR-06 (API giá công khai); AD-13
**Phụ thuộc:** 3.1

**Acceptance Criteria:**

**Given** bảng `tariff` (D5: loại Người thuê, Loại xe, phí mở khóa, đơn giá/phút, đơn giá/km, `effective_from`, số nguyên đồng) và Bảng giá mẫu nạp sẵn cho 2 loại Người thuê × 3 Loại xe
**When** gọi `catalog.pricing.select_tariff(renter_type, vehicle_type, at)`
**Then** trả dòng có `effective_from` gần nhất không sau `at`

**Given** hàm thuần `catalog.pricing.compute_fare(tariff, seconds, billed_m)`
**When** chạy với các bộ số mẫu
**Then** Cước = phí mở khóa + đơn giá/phút × số phút làm tròn lên + làm tròn tới đồng của (đơn giá/km × số mét ÷ 1000); ví dụ "2.000đ mở khóa + 1.000đ (2 phút) + 500đ (0,5 km)" ra 3.500đ; không làm tròn tổng
**And** hàm trả cả các khoản thành phần để giao diện hiện dòng cách tính; mọi số là `int`

**Given** Khách gọi `GET /api/v1/public/tariffs`
**When** không có token
**Then** trả Bảng giá đang hiệu lực theo loại Người thuê và Loại xe

### Story 4.2: Sổ cái Ví idempotent và Nợ cước

Là Người thuê,
tôi muốn số dư Ví không bao giờ âm và mỗi khoản chỉ bị trừ hoặc cộng đúng một lần,
để tin rằng tiền trong Ví luôn đúng.

**Giao diện:** `ui: false`
**Phủ:** NFR-04 (phần sổ cái), FR-17 (API); AD-12
**Phụ thuộc:** 2.1, 1.4

**Acceptance Criteria:**

**Given** bảng `wallet` (`balance`, `debt`, `CHECK (balance >= 0 AND debt >= 0)`) và `wallet_txn` (D7: `amount`, `balance_delta`, `debt_delta`, `balance_after`, `debt_after`, `idempotency_key` duy nhất, lý do)
**When** gọi `wallet.apply_txn()` hai lần với cùng `idempotency_key`
**Then** chỉ có một dòng giao dịch; lần thứ hai trả lại giao dịch cũ, không báo lỗi

**Given** Ví có 2.000đ
**When** trừ Cước 3.500đ
**Then** số dư về 0, Nợ cước 1.500đ, giao dịch ghi `amount` 3.500, `balance_delta` −2.000, `debt_delta` +1.500

**Given** Ví có Nợ cước 1.500đ
**When** cộng 10.000đ vào Ví
**Then** trả nợ trước: Nợ cước 0, số dư 8.500đ

**Given** Người thuê gọi `GET /api/v1/me/wallet` và `GET /api/v1/me/wallet/transactions`
**When** có nhiều giao dịch
**Then** trả số dư, Nợ cước và danh sách giao dịch mới nhất trước, phân trang tối đa 50; không có cách xem Ví người khác
**And** lệnh `uv run python -m app.cli wallet-credit <email> <số tiền> <lý do>` (chỉ dùng khi phát triển và demo trước Epic 8) đi qua `wallet.apply_txn` với khóa `manual:<uuid>` và ghi nhật ký thao tác

### Story 4.4: Bản đồ xe và thẻ xe cho Khách và Người thuê

*Trạng thái: đã xong phần Khách ở đợt G (chiếu ngày 2/12/2026), đóng ngày 13/12/2026. Phần Người thuê và link QR chuyển sang story 4.5.*

Là Khách hoặc Người thuê,
tôi muốn thấy Xe cho thuê được và Bãi xe trên bản đồ, lọc theo Loại xe và chạm vào Xe để xem thông tin,
để biết xe gần nhất còn đi được bao xa trước khi bước tới.

**Giao diện:** `ui: true`
**Phủ:** FR-06, FR-07; UC08; màn NT-01, NT-02; UX-DR11, UX-DR18 (`filter-chip`), UX-DR21, UX-DR28; NFR-01
**Phụ thuộc:** 4.3, 1.9, 3.3

**Acceptance Criteria:**

**Given** `GET /api/v1/public/map` không cần token
**When** gọi
**Then** chỉ trả Xe cho thuê được (trạng thái sẵn sàng, không có Báo hỏng nặng chưa xong) kèm Loại xe, mã xe, vị trí; Xe điện thêm % pin và quãng đường còn đi được; trả Bãi xe kèm số Xe sẵn sàng
**And** quãng đường còn đi được ở story này là ước lượng tạm theo % pin × quãng đường danh định của Loại xe, ghi rõ trong mã là sẽ thay bằng mô hình ở story 11.3

**Given** bản đồ xe ở `/app` trong chế độ ẩn danh
**When** Trình giả lập đổi vị trí Xe
**Then** chấm Xe hiện đúng vị trí Trình giả lập gửi (làm mới tối đa mỗi 10 giây), chấm theo Loại xe, ghim bãi "P" kèm số xe, bãi hết xe hiện "P 0"; Xe pin dưới 20%, đã giữ, bảo trì không có chấm

**Given** bộ lọc "Tất cả" và ba Loại xe kèm số xe
**When** chọn "Xe đạp"
**Then** chỉ còn chấm xe đạp thường

**Given** chạm một chấm Xe
**When** thẻ xe mở (bảng trượt trên điện thoại)
**Then** thẻ có mã xe, Loại xe, "Pin … · còn khoảng … km" (Xe điện), vị trí, giá trước nút; với Khách nút chính là "Đăng nhập để thuê xe" và bấm thì chuyển tới đăng nhập; mô hình 3D trong thẻ tạm dùng ảnh tĩnh

**Given** mở `PUBLIC_BASE_URL/app/x/<qr_token>` từ QR trên Xe
**When** trang tải
**Then** bản đồ mở với thẻ của đúng Xe đó

**Given** màn Bản đồ xe và Thẻ xe đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` bản đồ xe, thẻ xe) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 4.5: Bản đồ xe cho Người thuê, link QR trên Xe và màn Bảng giá

*Gộp từ phần Người thuê và link QR của story 4.4 (Bản đồ xe và thẻ xe cho Khách và Người thuê) và story 4.5 (Màn Bảng giá) theo cách 1 (correct course 13/12/2026). Phần Khách của 4.4 đã xong ở đợt G và đã chiếu ngày 2/12. AC là hợp AC của các phần gốc, giữ nguyên câu chữ. Trang mở đầu bản tĩnh (4.3 cũ, nay trong 14.16) không còn là điều kiện của đơn vị này.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-06, FR-07; UC08; màn NT-01, NT-02; UX-DR11, UX-DR18 (`filter-chip`), UX-DR21, UX-DR28; NFR-01 · FR-06, FR-35 (hiển thị); màn NT-04
**Phụ thuộc (sau khi gộp):** 1.9, 3.2, 4.4 (phần Khách, đã xong)

#### Phần chuyển từ story 4.4: bản đồ xe và thẻ xe cho Người thuê, link QR

Bản đồ, bộ lọc và thẻ xe đã dựng cho Khách ở đợt G (`/app`, thẻ xe dùng chung). Phần này thêm những gì Người thuê đã đăng nhập thấy theo dòng Phủ của 4.4 (UX-DR28: thẻ số dư có lối nạp, nút "Quét để mở khóa" lớn ở đáy; trên thẻ xe là lối thuê và giữ xe thay cho "Đăng nhập để thuê xe"), cùng các AC gốc chưa nghiệm thu:

**Given** mở `PUBLIC_BASE_URL/app/x/<qr_token>` từ QR trên Xe
**When** trang tải
**Then** bản đồ mở với thẻ của đúng Xe đó

Năm mục hoãn của 4.4 (deferred-work.md, đợt B và đợt G) làm trong đơn vị này:

- gom cụm chấm theo bãi ở khổ 360;
- chọn xe bằng bàn phím hoặc trình đọc màn hình (danh sách xe thay thế, Esc đóng thẻ, trả focus);
- lớp nhà, sân của Cơ sở N (gồm khu ký túc xá) trên bản đồ `/app`;
- báo lỗi nhỏ và nút thử lại khi API công khai lỗi, trên lớp bản đồ dùng chung với cú hạ cánh của trang mở đầu;
- bảng trượt khổ dọc thu gọn khi chạm bản đồ.

**Given** màn Bản đồ xe và Thẻ xe bản Người thuê đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` bản đồ xe, thẻ xe) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 4.5: Màn Bảng giá

Là Khách hoặc Người thuê,
tôi muốn xem Bảng giá đang áp dụng cho ba Loại xe,
để biết trước chi phí trước khi đăng ký hay mở khóa.

**Giao diện:** `ui: true`
**Phủ:** FR-06, FR-35 (hiển thị); màn NT-04
**Phụ thuộc:** 4.4

**Acceptance Criteria:**

**Given** màn Bảng giá mở từ menu hoặc từ bản đồ, kể cả ở chế độ ẩn danh
**When** tải màn
**Then** hiện phí mở khóa, đơn giá/phút, đơn giá/km của ba Loại xe theo loại Người thuê, viết tiền dạng "3.500đ"; Người thuê đã đăng nhập thấy dòng giá của loại mình nổi lên trước
**And** có câu nhắc "Ví cần có từ 10.000đ mới mở khóa được"

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 4.6: Đặt giữ Xe 10 phút và kiểm tra điều kiện mở khóa

*Gộp từ story 4.6 (Đặt giữ Xe 10 phút), 4.7 (Kiểm tra điều kiện mở khóa và hộp thoại từ chối) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-08; UC10; màn NT-03; FR-55 (thời gian Đặt giữ); AD-8 (một Đặt giữ còn hạn mỗi Xe), AD-18, AD-23 · FR-10 (năm lý do; lý do Báo hỏng nặng nối ở story 7.3); UC11; màn NT-07; UX-DR15, UX-DR24; AD-9, AD-26, AD-33
**Phụ thuộc (sau khi gộp):** 4.2, 4.5

#### Phần 4.6: Đặt giữ Xe 10 phút

Là Người thuê,
tôi muốn giữ một Xe trong 10 phút trước khi tới,
để không bị người khác lấy mất trên đường đi.

**Giao diện:** `ui: true`
**Phủ:** FR-08; UC10; màn NT-03; FR-55 (thời gian Đặt giữ); AD-8 (một Đặt giữ còn hạn mỗi Xe), AD-18, AD-23
**Phụ thuộc:** 4.4

**Acceptance Criteria:**

**Given** bảng `reservation` (D11) với partial unique index "mỗi Xe tối đa một Đặt giữ còn hạn" và `expires_at` chép từ cấu hình lúc tạo
**When** Người thuê bấm "Giữ xe 10 phút" trên thẻ xe
**Then** `POST /api/v1/me/reservations` tạo lượt giữ, Xe chuyển "đã đặt giữ" và biến mất khỏi bản đồ của người khác; panel Xe đang giữ hiện thời gian còn lại và lối hủy
**And** người thứ hai giữ cùng Xe nhận 409; một Người thuê chỉ giữ một Xe tại một thời điểm

**Given** lượt giữ quá hạn
**When** job `reservations.expire` (15 giây) chạy
**Then** lượt giữ tự hủy, Xe hiện lại trên bản đồ; kiểm thử dùng đồng hồ giả
**And** đổi cấu hình thời gian giữ sang 2 phút thì lượt giữ mới tự hủy sau 2 phút, lượt cũ giữ hạn cũ

**Given** Người thuê bấm hủy giữ
**When** `DELETE /api/v1/me/reservations/current`
**Then** Xe hiện lại ngay

**Given** panel Xe đang giữ đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html` và thẻ xe ở `mockups/app-flow.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 4.7: Kiểm tra điều kiện mở khóa và hộp thoại từ chối

Là Người thuê,
tôi muốn biết ngay vì sao chưa mở khóa được và cách gỡ,
để không phải đoán.

**Giao diện:** `ui: true`
**Phủ:** FR-10 (năm lý do; lý do Báo hỏng nặng nối ở story 7.3); UC11; màn NT-07; UX-DR15, UX-DR24; AD-9, AD-26, AD-33
**Phụ thuộc:** 4.2, 4.4

**Acceptance Criteria:**

**Given** `POST /api/v1/me/unlock-checks` nhận mã xe hoặc `qr_token`
**When** điều kiện trượt
**Then** trả `UNLOCK_REFUSED` với `details.reasons` gồm đúng các mã trượt trong `BALANCE_LOW` (số dư dưới 10.000đ), `HAS_DEBT`, `BATTERY_LOW` (Xe điện dưới 20%), `HAS_ACTIVE_TRIP`, `ACCOUNT_LOCKED`; mã `MAJOR_DAMAGE_OPEN` đã khai báo trong enum và được kiểm qua hàm `maintenance.has_open_major()` (story này trả `false` khi chưa có bảng Báo hỏng)
**And** đủ điều kiện thì trả Xe có cần Ảnh đội mũ không (theo Loại xe; bước chụp gắn ở story 9.4)

**Given** kiểm thử acceptance cho từng lý do
**When** dựng từng tình huống (ví 9.000đ; có Nợ cước; Xe điện 15%; đang có Chuyến; tài khoản bị khóa đặt qua service)
**Then** mỗi tình huống trả đúng một mã riêng

**Given** hộp thoại Từ chối mở khóa
**When** có lý do trượt
**Then** chỉ liệt kê điều kiện trượt, chia nhóm Xe và Người thuê, mỗi nhóm có nút gỡ (nạp tiền, chọn xe khác, xem nợ cước), có lối đóng; chữ lấy từ `copy/errors.ts`

**Given** hộp thoại đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` mục 3, ba hộp thoại) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 4.8: Quét QR hoặc nhập mã xe, mở khóa và bắt đầu Chuyến

*Gộp từ story 4.8 (Màn quét QR hoặc nhập mã xe), 4.9 (Mở khóa và bắt đầu Chuyến khi xe xác nhận) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-09 (phần quét); màn NT-06; NFR-02; Deferred "thư viện quét QR" · FR-09, FR-40 (giao diện thất bại phía người thuê), NFR-02, NFR-03; UC11; màn NT-09; UX-DR17, UX-DR24, UX-DR25; AD-3, AD-8, AD-9
**Phụ thuộc (sau khi gộp):** 1.11, 3.5, 4.6

#### Phần 4.8: Màn quét QR hoặc nhập mã xe

Là Người thuê,
tôi muốn quét QR trên xe bằng camera, có đèn pin và lối nhập mã,
để mở khóa được cả khi QR mờ hay trời tối.

**Giao diện:** `ui: true`
**Phủ:** FR-09 (phần quét); màn NT-06; NFR-02; Deferred "thư viện quét QR"
**Phụ thuộc:** 4.7, 1.11

**Acceptance Criteria:**

**Given** nút "Quét để mở khóa" lớn ở đáy bản đồ hoặc trên thẻ xe
**When** Người thuê mở màn quét qua HTTPS
**Then** camera sau bật, có nút đèn pin, ô nhập mã in trên xe và nút đóng; thư viện quét QR được chọn và ghi vào memlog kiến trúc sau khi thử trên Safari iOS và Chrome Android

**Given** QR in sẵn chứa `PUBLIC_BASE_URL/app/x/<qr_token>` hoặc mã xe nhập tay
**When** quét được hoặc nhập xong
**Then** app gọi `unlock-checks`; trượt thì mở hộp thoại của story 4.7, đạt thì sang bước mở khóa
**And** từ bản đồ tới lúc gửi lệnh mở khóa không quá 3 lần chạm với scooter điện và xe đạp (đếm trong kiểm thử Playwright)

**Given** màn mất mạng
**When** dải báo mất mạng hiện
**Then** nút quét bị khóa kèm lý do

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` quét QR) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 4.9: Mở khóa và bắt đầu Chuyến khi xe xác nhận

Là Người thuê,
tôi muốn Chuyến chỉ bắt đầu khi xe đã thật sự mở,
để không bị tính tiền thời gian chờ hay khi xe không mở được.

**Giao diện:** `ui: true`
**Phủ:** FR-09, FR-40 (giao diện thất bại phía người thuê), NFR-02, NFR-03; UC11; màn NT-09; UX-DR17, UX-DR24, UX-DR25; AD-3, AD-8, AD-9
**Phụ thuộc:** 4.8, 3.5

**Acceptance Criteria:**

**Given** Người thuê đủ điều kiện
**When** gọi `POST /api/v1/me/unlocks`
**Then** server kiểm lại FR-10, tạo lệnh mở chuyến và trả 202 kèm `command_id` trong ≤ 2 giây; màn Đang mở khóa hiện vòng chờ và câu "Xe mở xong mới tính tiền, có khi phải chờ tới 30 giây."; nút không bấm lại được

**Given** Trình giả lập xác nhận mở
**When** backend nhận ack
**Then** callback `trips.on_unlock_confirmed` tạo Chuyến (D6) trong cùng giao dịch với việc đổi trạng thái lệnh, `started_at` là lúc xác nhận, chép `tariff_id` lên Chuyến, hủy lượt giữ đã dùng; Xe chuyển "đang chạy"; app nhận `trips.trip_started` qua SSE và chuyển sang màn Chuyến
**And** partial unique index đảm bảo mỗi Xe và mỗi Người thuê tối đa một Chuyến đang mở; `trip.unlock_command_id` UNIQUE nên ack trùng không tạo hai Chuyến

**Given** Trình giả lập của Xe đã tắt
**When** quá 30 giây
**Then** màn chuyển sang "Chưa mở khóa được N-05 · Đã chờ 30 giây mà xe chưa mở. Chuyến chưa bắt đầu nên bạn không bị trừ tiền." với nút "Thử lại" và "Chọn xe khác"; không có Chuyến, không có giao dịch
**And** mất SSE thì app hỏi `GET /api/v1/me/unlocks/<command_id>` mỗi giây; app không tự đếm giờ để quyết thất bại

**Given** chạy cùng luồng với ba Loại xe
**When** quét QR in sẵn
**Then** Xe chuyển sang "đang chạy" với cả scooter điện, xe đạp điện (tạm chưa có bước Ảnh đội mũ) và xe đạp

**Given** màn Đang mở khóa (cả trạng thái thất bại) đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` đang mở khóa, cả thất bại) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 4.10: Thông báo trong app, chuông, màn Chuyến đang chạy và nhắc 80% số dư

*Gộp từ story 4.10 (Thông báo trong app và chuông), 4.11 (Màn Chuyến đang chạy và nhắc 80% số dư) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-20 (hạ tầng; các loại được phát ở story 4.11, 4.13, 7.2, 7.4, 8.5, kiểm chứng trọn ở 8.7); UC46; màn NT-25; UX-DR23; AD-33 · FR-12, FR-20 (loại `fare_80`); UC13; màn NT-10; UX-DR20, UX-DR28; AD-11, AD-13, AD-33
**Phụ thuộc (sau khi gộp):** 1.5, 2.6, 4.8

#### Phần 4.10: Thông báo trong app và chuông

Là Người thuê,
tôi muốn nhận thông báo trong app và thấy số chưa đọc trên chuông,
để không bỏ lỡ khi Chuyến kết thúc hay số dư sắp hết.

**Giao diện:** `ui: true`
**Phủ:** FR-20 (hạ tầng; các loại được phát ở story 4.11, 4.13, 7.2, 7.4, 8.5, kiểm chứng trọn ở 8.7); UC46; màn NT-25; UX-DR23; AD-33
**Phụ thuộc:** 2.6, 1.5

**Acceptance Criteria:**

**Given** bảng `notification` (D9) và `support.notify(kind, recipient, dedupe_key, payload)` là nơi duy nhất ghi thông báo
**When** gọi `notify` hai lần cùng `dedupe_key`
**Then** chỉ có một thông báo; mỗi thông báo mới phát sự kiện SSE cho đúng người nhận

**Given** Người thuê có 2 thông báo chưa đọc
**When** mở chuông
**Then** chuông hiện "2", danh sách mới nhất trước; mở một thông báo thì `POST /api/v1/me/notifications/<id>/read` và số giảm còn 1
**And** danh sách rỗng hiện một câu nói chưa có thông báo và một lối về bản đồ; không xem được thông báo của người khác (403)

**Given** màn Thông báo đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 4.11: Màn Chuyến đang chạy và nhắc 80% số dư

Là Người thuê đang đi,
tôi muốn liếc thấy Cước tạm tính, thời gian, quãng đường và vị trí Xe,
để biết mình đã tiêu bao nhiêu mà không phải thao tác.

**Giao diện:** `ui: true`
**Phủ:** FR-12, FR-20 (loại `fare_80`); UC13; màn NT-10; UX-DR20, UX-DR28; AD-11, AD-13, AD-33
**Phụ thuộc:** 4.9, 4.10

**Acceptance Criteria:**

**Given** Chuyến đang mở và Trình giả lập gửi bản tin 10 giây một lần
**When** `fleet` phát `fleet.telemetry_received`
**Then** `trips` cộng dồn `actual_m` giữa hai điểm liên tiếp, bỏ bước nhảy vượt tốc độ tối đa của Loại xe; `GET /api/v1/me/trips/current` trả thời gian, quãng đường, Cước tạm tính bằng `compute_fare`, vị trí Xe

**Given** màn Chuyến đang chạy
**When** các bản tin tới
**Then** số cước lớn, thời gian và quãng đường tăng dần, Xe di chuyển trên bản đồ thu gọn, nút "Kết thúc chuyến" to ở đáy; app chỉ hiện số server gửi
**And** số cước không được đọc lại bằng trình đọc màn hình mỗi 10 giây

**Given** Người thuê có ít tiền rồi đi lâu
**When** Cước tạm tính đạt 80% số dư
**Then** sinh đúng một thông báo `fare_80` (ghi `trip.fare_warned_at`) và màn hiện nhắc; các lần cập nhật sau không sinh thêm

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` chuyến đang chạy) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 4.12: Kiểm vị trí trả xe, khóa xe, tính Cước và trừ Ví đúng một lần

*Gộp từ story 4.12 (Kiểm vị trí trả xe trong bán kính Bãi xe), 4.13 (Khóa xe, tính Cước và trừ Ví đúng một lần) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-13 (kiểm vị trí, ngoài bán kính báo lỗi kèm bãi gần nhất); UC14; màn NT-11; UX-DR24, UX-DR25; AD-9 · FR-13, NFR-03, NFR-04, FR-40 (giao diện thất bại khi khóa), FR-20 (loại `trip_ended`, `balance_low`); UC14, UC15; màn NT-14; UX-DR17, UX-DR24, UX-DR25; AD-3, AD-8, AD-9, AD-12, AD-13
**Phụ thuộc (sau khi gộp):** 4.10

#### Phần 4.12: Kiểm vị trí trả xe trong bán kính Bãi xe

Là Người thuê,
tôi muốn được biết ngay khi đang đứng ngoài bãi và bãi gần nhất ở đâu,
để trả xe đúng chỗ mà không phải đoán.

**Giao diện:** `ui: true`
**Phủ:** FR-13 (kiểm vị trí, ngoài bán kính báo lỗi kèm bãi gần nhất); UC14; màn NT-11; UX-DR24, UX-DR25; AD-9
**Phụ thuộc:** 4.11

**Acceptance Criteria:**

**Given** Người thuê bấm "Kết thúc chuyến"
**When** server kiểm vị trí
**Then** vị trí dùng là `vehicle.last_location` từ bản tin của Xe, không bao giờ là tọa độ client gửi; bản tin cũ hơn 60 giây thì server gửi lệnh còi để nhận bản tin mới, quá 15 giây vẫn không có thì trả `LOCATION_STALE`

**Given** Xe ở ngoài bán kính mọi Bãi xe
**When** kiểm vị trí
**Then** trả `OUTSIDE_STATION` kèm bãi gần nhất và khoảng cách (tính bằng PostGIS); hộp thoại "Chưa trả xe ở đây được · Bãi gần nhất là Bãi tòa N1, cách đây 120 m. Cước vẫn tính cho tới khi bạn trả xe." với nút "Chỉ đường tới bãi" và "Tiếp tục chuyến"

**Given** Xe nằm trong bán kính một Bãi xe
**When** kiểm vị trí
**Then** cho đi tiếp sang bước khóa xe (story 4.13)

**Given** hộp thoại đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` hộp thoại ngoài bãi) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 4.13: Khóa xe, tính Cước và trừ Ví đúng một lần

Là Người thuê,
tôi muốn tiền chỉ bị trừ một lần khi xe đã khóa, kể cả khi tôi bấm kết thúc nhiều lần,
để tin rằng Ví bị trừ đúng số Cước.

**Giao diện:** `ui: true`
**Phủ:** FR-13, NFR-03, NFR-04, FR-40 (giao diện thất bại khi khóa), FR-20 (loại `trip_ended`, `balance_low`); UC14, UC15; màn NT-14; UX-DR17, UX-DR24, UX-DR25; AD-3, AD-8, AD-9, AD-12, AD-13
**Phụ thuộc:** 4.12

**Acceptance Criteria:**

**Given** Xe đã qua kiểm vị trí
**When** `POST /api/v1/me/trips/current/end`
**Then** server gửi lệnh khóa và trả 202 kèm `command_id` trong ≤ 2 giây; gọi lại khi lệnh khóa đang chờ thì trả lại đúng lệnh đó, không tạo lệnh mới

**Given** Trình giả lập xác nhận khóa
**When** callback `trips.on_lock_confirmed` chạy
**Then** trong cùng giao dịch: `ended_at` là lúc xác nhận, km tính cước là `actual_m`, Cước bằng `compute_fare`, `wallet.charge_trip(trip_id, fare)` với khóa `trip:<id>`; Xe chuyển sẵn sàng; thông báo `trip_ended` gửi người thuê; số dư sau trừ dưới Số dư tối thiểu thì gửi thêm `balance_low`
**And** số dư giảm đúng số Cước tính tay theo công thức ở story 4.1

**Given** bấm kết thúc 5 lần liên tiếp
**When** xem lịch sử Giao dịch
**Then** chỉ có một giao dịch trừ cước

**Given** Cước lớn hơn số dư
**When** Chuyến đóng
**Then** số dư về 0 và Nợ cước hiện đúng phần thiếu

**Given** Trình giả lập của Xe tắt
**When** quá 30 giây
**Then** màn Đang khóa xe chuyển sang "Chưa khóa được N-05 · Chuyến vẫn đang mở. Bấm khóa lại; tiền chỉ trừ một lần khi xe đã khóa." với "Khóa lại" và "Gọi trợ giúp"; Chuyến vẫn mở, Cước vẫn tính

**Given** màn Đang khóa xe (cả thất bại) đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` đang khóa, cả thất bại) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 4.14: Màn Kết thúc chuyến và đánh giá Chuyến

*Gộp từ story 4.14 (Màn Kết thúc chuyến), 4.15 (Đánh giá Chuyến) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-13 (hiển thị kết quả), NFR-04 (hiện Nợ cước); màn NT-15; UX-DR20, UX-DR24 · FR-15 (kiểm chứng phía quản trị ở story 5.10); UC17
**Phụ thuộc (sau khi gộp):** 4.12

#### Phần 4.14: Màn Kết thúc chuyến

Là Người thuê vừa trả xe,
tôi muốn thấy Cước chốt tách từng khoản và số dư mới,
để hiểu vì sao bị trừ số tiền đó.

**Giao diện:** `ui: true`
**Phủ:** FR-13 (hiển thị kết quả), NFR-04 (hiện Nợ cước); màn NT-15; UX-DR20, UX-DR24
**Phụ thuộc:** 4.13

**Acceptance Criteria:**

**Given** Chuyến vừa đóng
**When** app nhận `trips.trip_ended`
**Then** màn Kết thúc chuyến hiện Cước chốt cỡ lớn, dòng cách tính bằng tiền ("2.000đ mở khóa + 1.000đ (2 phút) + 500đ (0,5 km)"), thời gian, quãng đường, số dư mới; có Nợ cước thì hiện riêng kèm lối nạp tiền
**And** chỗ dành cho Điểm lái và đánh giá đã có trong bố cục (Điểm lái điền ở story 10.5)

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` kết thúc chuyến) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 4.15: Đánh giá Chuyến

Là Người thuê,
tôi muốn chấm 1–5 sao và ghi nhận xét cho Chuyến vừa đi,
để đội vận hành biết xe và dịch vụ thế nào.

**Giao diện:** `ui: true`
**Phủ:** FR-15 (kiểm chứng phía quản trị ở story 5.10); UC17
**Phụ thuộc:** 4.14

**Acceptance Criteria:**

**Given** màn Kết thúc chuyến
**When** Người thuê chọn số sao (vùng chạm mỗi sao ≥ 44×44) và nhập nhận xét tùy chọn rồi gửi
**Then** `POST /api/v1/me/trips/<id>/rating` lưu đánh giá vào Chuyến; gửi lại cho cùng Chuyến trả 409; đánh giá Chuyến của người khác trả 403
**And** bỏ qua đánh giá thì không lưu gì và vẫn về được bản đồ

**Given** phần đánh giá đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` kết thúc chuyến) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 4.16: Màn Ví, lịch sử Chuyến và xem lại lộ trình

*Gộp từ story 4.16 (Màn Ví của Người thuê), 4.17 (Lịch sử Chuyến và xem lại lộ trình) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-17; UC20; màn NT-19; thẻ số dư trên bản đồ (UX-DR28) · FR-18, NFR-05 (chỉ dữ liệu của mình); UC18; màn NT-16, NT-17
**Phụ thuộc (sau khi gộp):** 4.12, 4.14

#### Phần 4.16: Màn Ví của Người thuê

Là Người thuê,
tôi muốn xem số dư, Nợ cước và lịch sử Giao dịch,
để biết tiền của mình đi đâu.

**Giao diện:** `ui: true`
**Phủ:** FR-17; UC20; màn NT-19; thẻ số dư trên bản đồ (UX-DR28)
**Phụ thuộc:** 4.13

**Acceptance Criteria:**

**Given** Người thuê có giao dịch trừ cước vừa xong
**When** mở màn Ví
**Then** giao dịch mới hiện đầu danh sách, mỗi dòng có loại, số tiền, thời điểm, số dư sau; Nợ cước hiện riêng khi có
**And** bản đồ có thẻ số dư ngay trên nút quét với lối nạp tiền (nạp thật gắn ở Epic 8, tạm thời dẫn tới màn chờ có ghi chú)

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-desktop.html` ví và nạp tiền) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 4.17: Lịch sử Chuyến và xem lại lộ trình

Là Người thuê,
tôi muốn xem lại các Chuyến đã đi và lộ trình trên bản đồ,
để đối chiếu khi thấy Cước lạ.

**Giao diện:** `ui: true`
**Phủ:** FR-18, NFR-05 (chỉ dữ liệu của mình); UC18; màn NT-16, NT-17
**Phụ thuộc:** 4.14

**Acceptance Criteria:**

**Given** Người thuê đã có vài Chuyến
**When** mở Lịch sử chuyến
**Then** danh sách mới nhất trước (ngày giờ, Loại xe, mã xe, quãng đường, Cước); lịch sử trống thì một câu và lối về bản đồ xe

**Given** chọn một Chuyến
**When** mở Chi tiết chuyến
**Then** lộ trình dựng từ các bản tin của Chuyến vẽ trên bản đồ khớp đường đi của Trình giả lập; có Cước tách khoản, thời gian, quãng đường
**And** gọi `GET /api/v1/me/trips/<id>` với id Chuyến của người khác trả 403

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-desktop.html` lịch sử và chi tiết chuyến) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 4.18: App người thuê trên laptop

Là Người thuê ngồi ở laptop,
tôi muốn xem bản đồ, thẻ xe, Ví, lịch sử và mở khóa bằng nhập mã xe trên màn lớn,
để dùng được dịch vụ khi không cầm điện thoại.

**Giao diện:** `ui: true`
**Phủ:** UX-DR27 (bản laptop, điểm chuyển 1024px), UX-DR11 (thẻ xe cạnh bản đồ, ô nhập mã), UX-DR28 (thanh bên trái)
**Phụ thuộc:** 4.16 *(số cũ trước khi gộp: 4.17, 4.16)*

**Acceptance Criteria:**

**Given** cửa sổ rộng từ 1024px
**When** mở `/app`
**Then** menu ảnh đại diện thành thanh bên trái; chọn Xe thì thẻ xe đặt cạnh bản đồ và danh sách xe thu thành dải hẹp; nút chính của thẻ là "Mở khóa" bằng ô nhập mã xe

**Given** Người thuê đang có Chuyến trên laptop
**When** muốn kết thúc
**Then** màn nói rõ phải kết thúc trên điện thoại vì cần chụp ảnh xe trong bãi, có lối mở cùng tài khoản trên điện thoại

**Given** bản laptop đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-desktop.html` mọi khung) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 5: Web quản trị giám sát và điều khiển đội xe

Nhân viên vận hành theo dõi đội xe trên bản đồ 2D thời gian thực, nhận và xử lý Cảnh báo theo ngưỡng trong hàng việc, khóa, mở, bật còi, chuyển bảo trì từ xa, xem danh sách Xe, Chuyến và Người thuê; Quản trị viên khóa tài khoản và điều khiển Trình giả lập khi demo. Màn: QT-01 đến QT-05, QT-07, QT-11 đến QT-14, QT-30. Sau epic này demo được phần lớn hành trình của Hùng (UJ-4) trên bản đồ 2D.

### Story 5.1: Vỏ web quản trị theo vai trò và bản đồ đội xe 2D thời gian thực

*Gộp từ story 5.1 (Vỏ web quản trị theo vai trò), 5.2 (Bản đồ đội xe 2D thời gian thực) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** NFR-09 (ẩn menu theo cùng ma trận quyền), NFR-11 (khổ 1366), FR-05 (lối đổi mật khẩu cho nhân viên); UX-DR19, UX-DR23, UX-DR28 · FR-22, NFR-07; UC26; màn QT-01; UX-DR2, UX-DR18 (`filter-chip`), UX-DR21; AD-19
**Phụ thuộc (sau khi gộp):** 1.8, 2.6, 3.2

#### Phần 5.1: Vỏ web quản trị theo vai trò

Là Nhân viên vận hành hoặc Quản trị viên,
tôi muốn một web quản trị có thanh bên chỉ hiện mục tôi được dùng,
để không thấy và không bấm nhầm vào việc ngoài quyền.

**Giao diện:** `ui: true`
**Phủ:** NFR-09 (ẩn menu theo cùng ma trận quyền), NFR-11 (khổ 1366), FR-05 (lối đổi mật khẩu cho nhân viên); UX-DR19, UX-DR23, UX-DR28
**Phụ thuộc:** 2.7, 1.8

**Acceptance Criteria:**

**Given** người dùng `operator` đăng nhập trên laptop 1366 px
**When** mở `/admin`
**Then** thanh bên chia nhóm theo vai trò và ẩn hẳn mục chỉ Quản trị viên dùng (Tiền và khiếu nại; Bãi xe, vùng, giá; Tài khoản, nhật ký; Cấu hình; Trình giả lập); danh sách mục lấy từ `GET /me/permissions`
**And** `admin` thấy đủ mục; Người thuê mở `/admin` thì bị chuyển về `/app`

**Given** thanh công cụ trên cùng
**When** mở bất kỳ màn nào
**Then** có chỗ cho công tắc 2D/3D, chọn Cơ sở, lọc Loại xe, giờ làm mới, chuông; ô người dùng ở đáy thanh bên có lối "Đổi mật khẩu" (màn NT-27 dùng chung) và "Đăng xuất"
**And** màn đầu sau đăng nhập là bản đồ đội xe (khung trống cho tới story 5.2); không có thanh cuộn ngang ở 1366 px

**Given** vỏ web quản trị đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` thanh bên, thanh công cụ) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 5.2: Bản đồ đội xe 2D thời gian thực

Là Nhân viên vận hành,
tôi muốn thấy toàn đội xe trên bản đồ, màu theo Trạng thái xe và biểu tượng theo Loại xe,
để biết ngay xe nào đang có vấn đề.

**Giao diện:** `ui: true`
**Phủ:** FR-22, NFR-07; UC26; màn QT-01; UX-DR2, UX-DR18 (`filter-chip`), UX-DR21; AD-19
**Phụ thuộc:** 5.1, 3.3

**Acceptance Criteria:**

**Given** `GET /api/v1/staff/fleet` trả ảnh chụp toàn đội (mọi trạng thái) và SSE phát vị trí, trạng thái cho nhân viên
**When** mở bản đồ đội xe
**Then** mọi Xe hiện với màu và dấu hình của 6 trạng thái, hình chấm theo Loại xe; ghim bãi hiện đỗ trên sức chứa; có chú thích trạng thái góc dưới trái

**Given** Trình giả lập đổi trạng thái hoặc vị trí một Xe
**When** bản tin tới backend
**Then** chấm đổi màu hoặc di chuyển trong ≤ 10 giây (đo bằng bấm giờ; kiểm thử ghi độ trễ)
**And** SSE đứt quá 15 giây thì bản đồ tự hỏi lại mỗi 10 giây cho tới khi nối lại

**Given** bộ lọc Loại xe và chọn Cơ sở trên thanh công cụ
**When** chọn "Scooter điện" và Cơ sở N
**Then** chỉ còn scooter điện của Cơ sở N

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` màn 1) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 5.3: Panel xe, Lệnh xe từ xa và chuyển Xe vào, ra bảo trì

*Gộp từ story 5.3 (Panel xe và Lệnh xe từ xa), 5.4 (Chuyển Xe vào và ra bảo trì) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-24, FR-40 (giao diện thất bại phía nhân viên); UC27, UC28; màn QT-02; UX-DR16, UX-DR17, UX-DR25 (chữ bước hỏi lại); AD-8 · FR-25; UC29; màn QT-02 (nút bảo trì); AD-7
**Phụ thuộc (sau khi gộp):** 3.5, 5.1

#### Phần 5.3: Panel xe và Lệnh xe từ xa

Là Nhân viên vận hành,
tôi muốn bấm vào một Xe để khóa, mở hoặc bật còi từ xa, có bước hỏi lại khi khóa xe đang chạy,
để xử lý xe nghi bị trộm mà không phải ra tận nơi.

**Giao diện:** `ui: true`
**Phủ:** FR-24, FR-40 (giao diện thất bại phía nhân viên); UC27, UC28; màn QT-02; UX-DR16, UX-DR17, UX-DR25 (chữ bước hỏi lại); AD-8
**Phụ thuộc:** 5.2, 3.5

**Acceptance Criteria:**

**Given** bấm một Xe trên bản đồ
**When** panel xe mở bên phải
**Then** có trạng thái, Chuyến hiện tại, tốc độ, pin, bản tin gần nhất và các nút khóa, mở, bật còi

**Given** Xe không có Chuyến và đang đứng yên
**When** bấm khóa
**Then** `POST /api/v1/staff/vehicles/<id>/commands` gửi lệnh, panel hiện vòng chờ "tối đa 30 giây", trạng thái Xe đổi trong ≤ 10 giây khi Trình giả lập xác nhận

**Given** Xe đang di chuyển hoặc đang có Chuyến
**When** bấm khóa
**Then** bước hỏi lại mở ngay trong panel: "Khóa N-08 khi xe đang chạy 11 km/h? Động cơ ngắt ngay. …" với nút "Khóa N-08" và "Hủy"
**And** bấm "Hủy" thì không có Lệnh xe nào được gửi (kiểm thử Playwright đếm số dòng `vehicle_command`)

**Given** Trình giả lập của Xe tắt
**When** gửi lệnh
**Then** sau 30 giây panel báo xe chưa xác nhận để nhân viên biết phải ra tận nơi

**Given** panel đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` màn 1 panel xe, bước hỏi lại) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 5.4: Chuyển Xe vào và ra bảo trì

Là Nhân viên vận hành,
tôi muốn đưa một Xe vào hoặc ra khỏi bảo trì,
để Xe đang kiểm tra không bị người thuê lấy.

**Giao diện:** `ui: true`
**Phủ:** FR-25; UC29; màn QT-02 (nút bảo trì); AD-7
**Phụ thuộc:** 5.3

**Acceptance Criteria:**

**Given** Xe sẵn sàng
**When** bấm "Vào bảo trì" trong panel xe
**Then** `POST /api/v1/staff/vehicles/<id>/maintenance` ghi sự kiện gốc, `fleet.recompute_status` chuyển Xe sang bảo trì, Xe không còn trên bản đồ người thuê
**And** Xe đang có Chuyến thì nút bị chặn kèm lý do

**Given** Xe đang bảo trì
**When** bấm "Ra bảo trì"
**Then** Xe trở lại trạng thái suy ra (sẵn sàng hoặc pin yếu) và hiện lại trên bản đồ người thuê; điều kiện chặn khi còn Báo hỏng nặng được thêm ở story 7.3

**Given** nút bảo trì trong panel đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` panel xe) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 5.5: Cảnh báo tự động theo ngưỡng, danh sách Cảnh báo và thông báo nổi

*Gộp từ story 5.5 (Cảnh báo tự động theo ngưỡng), 5.6 (Danh sách Cảnh báo, nhận việc, đóng và thông báo nổi) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-27 (phát hiện bốn ngưỡng), FR-30 (Cảnh báo ra khỏi Vùng hoạt động theo Loại xe trên vùng nạp sẵn); UC30; AD-10, AD-23; FR-55 (mốc mất kết nối) · FR-27 (quy trình trạng thái, người nhận, thời điểm); UC30; màn QT-03, QT-04; UX-DR14, UX-DR23
**Phụ thuộc (sau khi gộp):** 3.5, 5.3

#### Phần 5.5: Cảnh báo tự động theo ngưỡng

Là Nhân viên vận hành,
tôi muốn hệ thống tự sinh Cảnh báo khi Xe điện pin yếu, mất kết nối, di chuyển khi không có Chuyến hoặc ra khỏi Vùng hoạt động,
để biết sự cố ngay khi nó xảy ra.

**Giao diện:** `ui: false`
**Phủ:** FR-27 (phát hiện bốn ngưỡng), FR-30 (Cảnh báo ra khỏi Vùng hoạt động theo Loại xe trên vùng nạp sẵn); UC30; AD-10, AD-23; FR-55 (mốc mất kết nối)
**Phụ thuộc:** 5.4, 3.6

**Acceptance Criteria:**

**Given** bảng `alert` (D14: loại, mức, `dedupe_key = <xe>:<loại>`, trạng thái mới/đang xử lý/đã xử lý, người nhận việc, thời điểm từng lần đổi, `last_seen_at`) và `fleet.open_alert()` là nơi duy nhất tạo Cảnh báo
**When** cùng một Xe mất kết nối qua nhiều chu kỳ
**Then** chỉ có một Cảnh báo chưa xử lý, các lần sau chỉ cập nhật `last_seen_at`

**Given** kịch bản Trình giả lập "di chuyển khi không có Chuyến" cho một Xe đang đỗ
**When** bản tin chuyển động tới
**Then** Cảnh báo `moving_without_trip` sinh ngay khi nhận bản tin

**Given** tắt Trình giả lập của một Xe đang có Chuyến
**When** quá 1 phút không có bản tin (mốc lấy từ cấu hình; Xe đang đỗ là 15 phút)
**Then** job `alerts.scan` sinh Cảnh báo `offline`

**Given** Xe điện có pin dưới 20%
**When** job chạy
**Then** sinh Cảnh báo `low_battery`

**Given** một scooter điện chạy ra ngoài khuôn viên Cơ sở và một xe đạp đi sang Cơ sở khác
**When** bản tin tới
**Then** scooter điện sinh Cảnh báo `out_of_zone` (kiểm bằng `ST_Covers` trên Vùng hoạt động của Loại xe), xe đạp thì không

#### Phần 5.6: Danh sách Cảnh báo, nhận việc, đóng và thông báo nổi

Là Nhân viên vận hành,
tôi muốn nhận việc và đóng Cảnh báo, và được báo nổi khi có Cảnh báo mới,
để mọi người biết ai đang xử lý xe nào.

**Giao diện:** `ui: true`
**Phủ:** FR-27 (quy trình trạng thái, người nhận, thời điểm); UC30; màn QT-03, QT-04; UX-DR14, UX-DR23
**Phụ thuộc:** 5.5

**Acceptance Criteria:**

**Given** màn Cảnh báo (`GET /api/v1/staff/alerts`, lọc theo trạng thái, loại, Xe)
**When** nhân viên bấm "Nhận việc" rồi "Đã xử lý"
**Then** `POST …/claim` và `…/resolve` đổi trạng thái; danh sách hiện đúng trạng thái, người nhận việc và thời điểm từng lần đổi; người khác không nhận lại được việc đã có người nhận

**Given** một Cảnh báo mới sinh ra
**When** nhân viên đang ở bản đồ đội xe
**Then** thông báo nổi hiện góc trên vùng bản đồ vài giây rồi tự ẩn, chuông tăng 1; bấm thông báo nổi thì mở panel của đúng Xe
**And** Cảnh báo vẫn nằm trong danh sách; thông báo nổi không bao giờ là nơi duy nhất chứa Cảnh báo

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` màn 1 thông báo nổi, cảnh báo) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 5.7: Hàng việc và dải số giám sát

Là Nhân viên vận hành,
tôi muốn một hàng việc có tuổi và hạn, cùng ba số luôn hiện trên màn giám sát,
để biết việc nào phải làm trước và đội xe có đủ dùng không.

**Giao diện:** `ui: true`
**Phủ:** UX-DR12, UX-DR13, UX-DR34 (dải 3 ô K1, K2, việc quá hạn), UX-DR24 (quá hạn, bãi hết xe); EXPERIENCE.md K1, K2, K3
**Phụ thuộc:** 5.5 *(số cũ trước khi gộp: 5.6)*

**Acceptance Criteria:**

**Given** `GET /api/v1/staff/work-queue` gộp Cảnh báo chưa xử lý (Báo hỏng và Cờ vi phạm được gộp vào khi có ở Epic 7, 9)
**When** mở màn giám sát
**Then** hàng việc ở góc phải, mỗi dòng có chấm trạng thái, mã xe, việc, vị trí, "tuổi / hạn" theo bảng hạn K3, người nhận và chip trạng thái; thứ tự: di chuyển khi không có Chuyến và ra khỏi vùng lên đầu, rồi việc quá hạn (chip "Quá hạn" đỏ), rồi theo tuổi; bấm dòng mở Xe tương ứng

**Given** dải số góc trên trái
**When** dữ liệu mẫu có 33/37 Xe dùng được ở Cơ sở N
**Then** ô K1 hiện "33/37 · cần ít nhất 34" chip đỏ khi dưới 85%; ô K2 hiện bãi hết xe lâu nhất và số phút (vàng từ 30, đỏ từ 60 phút trong cao điểm); ô thứ ba hiện số việc quá hạn và việc cũ nhất; mỗi ô bấm được tới danh sách cần xử lý
**And** số khớp tính tay trên dữ liệu mẫu theo định nghĩa ở EXPERIENCE.md

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` màn 1 dải số, hàng việc) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 5.8: Danh sách Xe, chi tiết Xe và thêm, sửa, xóa Xe với QR và Mã thiết bị tự sinh

*Gộp từ story 5.8 (Danh sách Xe và chi tiết Xe), 6.1 (Thêm, sửa, xóa Xe với QR và Mã thiết bị tự sinh) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-23, NFR-11 (phân trang); UC26; màn QT-05, QT-07 · FR-28; UC36; màn QT-06 (trên QT-05); AD-2 (Xe thuộc `fleet`), AD-6, AD-17, AD-29, AD-30
**Phụ thuộc (sau khi gộp):** 3.4, 5.3

#### Phần 5.8: Danh sách Xe và chi tiết Xe

Là Nhân viên vận hành,
tôi muốn lọc danh sách Xe theo Loại xe, trạng thái, mức pin, Bãi xe và xem chi tiết một Xe,
để tìm nhanh các xe cần sạc hay cần kiểm tra.

**Giao diện:** `ui: true`
**Phủ:** FR-23, NFR-11 (phân trang); UC26; màn QT-05, QT-07
**Phụ thuộc:** 5.4

**Acceptance Criteria:**

**Given** `GET /api/v1/staff/vehicles` có lọc Loại xe, trạng thái, khoảng pin, Bãi xe và phân trang 20, tối đa 50
**When** lọc "pin < 20%"
**Then** ra đúng danh sách Xe điện có pin dưới 20%; xe đạp thường không nằm trong kết quả

**Given** bấm một Xe
**When** mở Chi tiết xe
**Then** có thông tin Xe, trạng thái, bản tin gần nhất, lịch sử Chuyến của Xe (phân trang), mục Báo hỏng (rỗng cho tới Epic 7), các nút lệnh và bảo trì như panel xe
**And** Nhân viên vận hành không thấy nút thêm, sửa, xóa (những nút này gắn ở story 6.1 cho Quản trị viên)

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html` và bố cục danh sách, chi tiết của `mockups/admin-desktop.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 6.1: Thêm, sửa, xóa Xe với QR và Mã thiết bị tự sinh

Là Quản trị viên,
tôi muốn thêm Xe mới và nhận ngay mã QR in được cùng Mã thiết bị,
để đưa xe vào khai thác mà không phải cấu hình tay.

**Giao diện:** `ui: true`
**Phủ:** FR-28; UC36; màn QT-06 (trên QT-05); AD-2 (Xe thuộc `fleet`), AD-6, AD-17, AD-29, AD-30
**Phụ thuộc:** 5.8, 3.4

**Acceptance Criteria:**

**Given** hộp thoại Thêm xe
**When** Quản trị viên chọn Loại xe, mã xe, Bãi xe ban đầu rồi lưu
**Then** hệ thống sinh `qr_token`, Mã thiết bị `dev-` + 12 ký tự và khóa bí mật; Xe thật thấy khóa đúng một lần trên màn, Xe có cờ `is_simulated` dùng khóa suy ra HMAC; CSDL chỉ lưu bản băm
**And** màn hiện QR chứa `PUBLIC_BASE_URL/app/x/<qr_token>` tải về hoặc in được

**Given** Xe mới có cờ `is_simulated`
**When** lưu
**Then** backend phát lại tin giữ lại `sim/control/fleet`, Trình giả lập kết nối Xe mới; quét QR của Xe mới bằng app thì mở đúng thẻ xe

**Given** sửa hoặc xóa Xe
**When** Xe đang có Chuyến
**Then** xóa bị chặn kèm lý do; mọi thao tác thêm, sửa, xóa ghi nhật ký thao tác; token Nhân viên vận hành gọi `POST/PATCH/DELETE /api/v1/staff/vehicles` trả 403

**Given** hộp thoại đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 5.9: 1.000 Chuyến mẫu và danh sách, chi tiết Chuyến bên quản trị

*Gộp từ story 5.9 (Sinh 1.000 Chuyến mẫu qua service miền), 5.10 (Danh sách và chi tiết Chuyến bên quản trị) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** NFR-11 (dữ liệu 1.000 Chuyến), dữ liệu cho NFR-08, FR-36, FR-37; SM-3; AD-30 · FR-53, FR-15 (kiểm chứng: đánh giá hiện bên quản trị), NFR-11; UC47; màn QT-11, QT-12; AD-16 (`TripDetailStaff`, `TripDetailAdmin`)
**Phụ thuộc (sau khi gộp):** 4.12, 4.14

#### Phần 5.9: Sinh 1.000 Chuyến mẫu qua service miền

Là người làm đồ án,
tôi muốn sinh 1.000 Chuyến mẫu đi qua đúng hàm Cước và sổ cái Ví,
để kiểm phân trang, báo cáo và hiệu năng trên dữ liệu đáng tin.

**Giao diện:** `ui: false`
**Phủ:** NFR-11 (dữ liệu 1.000 Chuyến), dữ liệu cho NFR-08, FR-36, FR-37; SM-3; AD-30
**Phụ thuộc:** 4.13

**Acceptance Criteria:**

**Given** lệnh `uv run python -m app.cli seed-history --trips 1000`
**When** chạy khi job Cảnh báo, thông báo, SSE chưa bật (ngoài tiến trình `api`)
**Then** sinh 1.000 Chuyến kết thúc trước "bây giờ" với đồng hồ giả truyền vào từng lời gọi, trải trên nhiều ngày, giờ, ba Loại xe, hai loại Người thuê; Cước và giao dịch đi qua `compute_fare` và `wallet.apply_txn`, không có SQL thô
**And** bản ghi có cờ `is_seed`; không sinh Cảnh báo hay thông báo; chạy lại với cùng seed ra cùng dữ liệu

#### Phần 5.10: Danh sách và chi tiết Chuyến bên quản trị

Là Nhân viên vận hành hoặc Quản trị viên,
tôi muốn xem và lọc mọi Chuyến, mở chi tiết để xem lộ trình và đánh giá,
để xử lý vi phạm và khiếu nại có căn cứ; riêng Cước chỉ Quản trị viên được thấy.

**Giao diện:** `ui: true`
**Phủ:** FR-53, FR-15 (kiểm chứng: đánh giá hiện bên quản trị), NFR-11; UC47; màn QT-11, QT-12; AD-16 (`TripDetailStaff`, `TripDetailAdmin`)
**Phụ thuộc:** 5.9, 4.15

**Acceptance Criteria:**

**Given** `GET /api/v1/staff/trips` lọc theo khoảng thời gian, Loại xe, Người thuê và Cờ vi phạm (chưa xét, đã xác nhận, đã bỏ), phân trang
**When** mở danh sách với 1.000 Chuyến mẫu
**Then** danh sách phân trang 20 dòng, tối đa 50, tải không lag ở 1366 px

**Given** mở một Chuyến đã đánh giá
**When** xem chi tiết
**Then** thấy lộ trình trên bản đồ, thời gian, quãng đường, đúng số sao và nhận xét; các khối Sự kiện lái và Điểm lái, Ảnh trả xe kèm kết quả AI, Ảnh đội mũ, Cờ vi phạm đã có chỗ và hiện "chưa có" cho tới khi các story 9.5, 9.6, 10.6 điền
**And** màn chỉ để xem, không có thao tác sửa dữ liệu Chuyến

**Given** đăng nhập Nhân viên vận hành
**When** mở danh sách và gọi `GET /api/v1/staff/trips/<id>` bằng token nhân viên
**Then** không có cột Cước trên giao diện và body API không có trường `fare` hay tiền hoàn (trường bị bỏ, không phải `null`)
**And** đăng nhập Quản trị viên thì Cước khớp giao dịch trừ cước trong Ví của Người thuê

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html` và bố cục của `mockups/admin-desktop.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 5.11: Tra cứu Người thuê và Khóa tài khoản

Là Quản trị viên,
tôi muốn tìm một Người thuê, xem hồ sơ và lịch sử, và khóa hoặc mở tài khoản,
để chặn người vi phạm thuê tiếp mà vẫn cho họ trả xe đang đi.

**Giao diện:** `ui: true`
**Phủ:** FR-31, NFR-10 (ghi nhật ký Khóa tài khoản), FR-10 (`ACCOUNT_LOCKED`); UC06, UC07; màn QT-13, QT-14; AD-15, AD-17
**Phụ thuộc:** 5.9 *(số cũ trước khi gộp: 5.10)*

**Acceptance Criteria:**

**Given** màn Người thuê (`GET /api/v1/staff/renters`, tìm theo tên hoặc email, phân trang)
**When** tìm một người không tồn tại
**Then** báo không tìm thấy

**Given** mở Hồ sơ người thuê
**When** xem
**Then** có thông tin tài khoản, loại Người thuê, lịch sử Chuyến; khối vi phạm đã xác nhận và Điểm lái trung bình đã có chỗ (điền ở story 9.6, 10.6); khối Giao dịch và nút điều chỉnh số dư chỉ hiện với Quản trị viên (gắn ở story 8.1)

**Given** Quản trị viên bấm Khóa tài khoản
**When** `POST /api/v1/staff/renters/<id>/lock`
**Then** người đó không giữ xe, không mở khóa được (lý do `ACCOUNT_LOCKED`) nhưng vẫn đăng nhập, xem Ví và kết thúc được Chuyến đang chạy; mở khóa thì thuê lại được
**And** mỗi lần khóa, mở ghi nhật ký thao tác; Nhân viên vận hành chỉ xem, gọi API khóa trả 403

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 5.12: Màn điều khiển Trình giả lập

Là Quản trị viên khi demo,
tôi muốn bấm chạy kịch bản cho từng Xe ảo từ web quản trị,
để trình diễn Cảnh báo, Sự kiện lái và lệnh thất bại đúng lúc trước giảng viên.

**Giao diện:** `ui: true`
**Phủ:** công cụ demo PRD §4.12 (không phải FR); màn QT-30; AD-30
**Phụ thuộc:** 3.5, 5.1 *(số cũ trước khi gộp: 3.6, 5.1)*

**Acceptance Criteria:**

**Given** Quản trị viên mở màn Trình giả lập
**When** chọn một Xe và một kịch bản (chạy theo tuyến, tụt pin, phanh gấp, tăng tốc gấp, đổ xe, mất kết nối, di chuyển khi không có Chuyến)
**Then** màn gọi `POST /api/v1/staff/sim/scenarios`, hiện trạng thái từ `GET /api/v1/staff/sim/status`, Xe trên bản đồ đội xe đổi hành vi
**And** mục này không có trong thanh bên của Nhân viên vận hành; trên màn ghi rõ đây là công cụ demo

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 6: Danh mục, Bảng giá, nhân viên, nhật ký và cấu hình

Quản trị viên thêm Xe (QR và Mã thiết bị tự sinh), quản lý Bãi xe, đặt Bảng giá có ngày hiệu lực, tạo tài khoản nhân viên, xem nhật ký, sửa cấu hình hệ thống và vẽ vùng. Màn: QT-06, QT-19 đến QT-21, QT-27 đến QT-29. Story vẽ vùng (FR-30, Khó) gộp vào 6.2 cùng quản lý Bãi xe; thêm, sửa, xóa Xe (6.1 cũ) gộp vào 5.8 (correct course 13/12/2026). Sau epic này demo được phần danh mục và giá của hành trình Thảo (UJ-5).

### Story 6.2: Quản lý Bãi xe, vẽ Vùng hoạt động và Vùng cấm đỗ

*Gộp từ story 6.2 (Quản lý Bãi xe), 6.7 (Vẽ Vùng hoạt động và Vùng cấm đỗ) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-29; UC37; màn QT-19; AD-5, AD-17 · FR-30, FR-13 (từ chối kết thúc trong Vùng cấm đỗ), FR-27 (ra khỏi vùng dùng vùng đã vẽ); UC38; màn QT-20, NT-11; AD-5
**Phụ thuộc (sau khi gộp):** 1.9, 4.12, 5.1, 5.5

#### Phần 6.2: Quản lý Bãi xe

Là Quản trị viên,
tôi muốn thêm, sửa, xóa Bãi xe với tọa độ, bán kính và sức chứa trên bản đồ,
để người thuê thấy đúng chỗ được trả xe.

**Giao diện:** `ui: true`
**Phủ:** FR-29; UC37; màn QT-19; AD-5, AD-17
**Phụ thuộc:** 5.1, 1.9

**Acceptance Criteria:**

**Given** màn Bãi xe có bản đồ và danh sách
**When** Quản trị viên đặt điểm trên bản đồ, nhập bán kính, sức chứa, Cơ sở rồi lưu
**Then** Bãi mới hiện trên bản đồ app người thuê và dùng được ngay để kết thúc Chuyến trong bán kính của nó

**Given** Bãi đang có Xe đỗ
**When** bấm xóa
**Then** bị chặn kèm lý do; bán kính hoặc sức chứa ngoài miền hợp lệ thì báo tại ô sai
**And** mọi thay đổi ghi nhật ký; Nhân viên vận hành chỉ thấy Bãi xe trên bản đồ, API sửa trả 403

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 6.7: Vẽ Vùng hoạt động và Vùng cấm đỗ

Là Quản trị viên,
tôi muốn vẽ Vùng hoạt động theo Loại xe và Vùng cấm đỗ trên bản đồ,
để scooter điện chỉ chạy trong khuôn viên và không ai kết thúc Chuyến ở chỗ cấm.

**Giao diện:** `ui: true`
**Phủ:** FR-30, FR-13 (từ chối kết thúc trong Vùng cấm đỗ), FR-27 (ra khỏi vùng dùng vùng đã vẽ); UC38; màn QT-20, NT-11; AD-5
**Phụ thuộc:** 6.2, 5.5, 4.12

**Acceptance Criteria:**

**Given** màn Vùng hoạt động và cấm đỗ
**When** Quản trị viên chọn loại vùng (hoạt động cho một Loại xe, hoặc cấm đỗ) và vẽ đa giác trên bản đồ
**Then** đa giác không khép kín hoặc tự cắt thì báo vẽ lại; hợp lệ thì lưu `Polygon` geography và ghi nhật ký
**And** Nhân viên vận hành thấy vùng trên bản đồ, API sửa trả 403

**Given** một Vùng cấm đỗ nằm trong bán kính một Bãi xe
**When** Người thuê kết thúc Chuyến khi Xe ở trong Vùng cấm đỗ
**Then** bị từ chối với mã `IN_NO_PARKING_ZONE`; hộp thoại "Chưa trả xe ở đây được" chỉ bãi gần nhất ngoài vùng cấm

**Given** Vùng hoạt động vừa vẽ lại
**When** scooter điện chạy ra ngoài khuôn viên Cơ sở và xe đạp đi tới Cơ sở khác
**Then** scooter điện sinh Cảnh báo ra khỏi vùng, xe đạp thì không

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 6.3: Bảng giá có ngày hiệu lực

Là Quản trị viên,
tôi muốn tạo Bảng giá mới theo loại Người thuê và Loại xe có hiệu lực từ một ngày,
để đổi giá cho học kỳ mới mà không làm sai Cước của các Chuyến cũ.

**Giao diện:** `ui: true`
**Phủ:** FR-35, NFR-09, NFR-10; UC39; màn QT-21; AD-13, AD-16, AD-17
**Phụ thuộc:** 5.1, 4.1

**Acceptance Criteria:**

**Given** màn Bảng giá bên quản trị
**When** Quản trị viên thêm dòng giá cho Sinh viên × scooter điện có `effective_from` ở tương lai
**Then** `POST /api/v1/staff/tariffs` thêm dòng mới; ngày hiệu lực ở quá khứ hoặc giá âm bị từ chối tại ô sai

**Given** dòng giá đã tới ngày hiệu lực
**When** gọi `PATCH` hoặc `DELETE`
**Then** bị từ chối (dòng bất biến); dòng chưa hiệu lực thì sửa, xóa được

**Given** hai Chuyến: một mở khóa trước, một sau ngày hiệu lực
**When** kết thúc
**Then** Chuyến sau tính theo giá mới, Chuyến trước giữ giá cũ; cùng quãng đường và thời gian thì xe đạp thường và scooter điện ra Cước khác nhau

**Given** token Nhân viên vận hành
**When** gọi `POST /api/v1/staff/tariffs` bằng Postman
**Then** trả 403; Nhân viên vận hành chỉ xem Bảng giá
**And** mỗi lần đổi giá ghi nhật ký thao tác kèm giá trị cũ và mới

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 6.4: Tài khoản nhân viên

Là Quản trị viên,
tôi muốn tạo tài khoản nhân viên, gán vai trò và vô hiệu hóa khi cần,
để nhân viên mới tự đặt mật khẩu và chỉ thấy menu vận hành.

**Giao diện:** `ui: true`
**Phủ:** FR-32, NFR-10; UC07; màn QT-27 (dùng lại MĐ-06); AD-15, AD-17
**Phụ thuộc:** 2.4, 5.1 *(số cũ trước khi gộp: 5.1, 2.5)*

**Acceptance Criteria:**

**Given** màn Tài khoản nhân viên
**When** Quản trị viên tạo tài khoản với email và vai trò Nhân viên vận hành
**Then** hệ thống gửi email có link đặt mật khẩu (một lần, có hạn); nhân viên mở link, đặt mật khẩu ở màn Đặt mật khẩu mới, đăng nhập và chỉ thấy menu vận hành

**Given** vô hiệu hóa một nhân viên đang đăng nhập
**When** lưu
**Then** `token_version` tăng, phiên của nhân viên đó bị đăng xuất, đăng nhập lại bị từ chối
**And** tạo, gán vai trò, vô hiệu hóa đều ghi nhật ký; token Nhân viên vận hành gọi API này trả 403

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 6.5: Nhật ký thao tác và màn Cấu hình hệ thống

*Gộp từ story 6.5 (Nhật ký thao tác), 6.6 (Màn Cấu hình hệ thống) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-38, NFR-10, NFR-11; UC44; màn QT-28; AD-17 · FR-55, NFR-10; UC49; màn QT-29; AD-18
**Phụ thuộc (sau khi gộp):** 4.6, 6.3

#### Phần 6.5: Nhật ký thao tác

Là Quản trị viên,
tôi muốn lọc nhật ký theo người và thời gian, xem giá trị cũ và mới,
để chắc chắn chỉ người được phép đã đổi giá hay đổi tiền.

**Giao diện:** `ui: true`
**Phủ:** FR-38, NFR-10, NFR-11; UC44; màn QT-28; AD-17
**Phụ thuộc:** 6.3

**Acceptance Criteria:**

**Given** Quản trị viên vừa đổi giá
**When** mở Nhật ký thao tác và lọc theo người, khoảng thời gian
**Then** dòng nhật ký hiện ai đổi, đổi gì, giá trị cũ, giá trị mới, lúc nào; danh sách trên 50 dòng có phân trang

**Given** màn Nhật ký
**When** tìm nút sửa hoặc xóa
**Then** không có; gọi `PUT` hoặc `DELETE /api/v1/staff/audit-logs/<id>` trả 405; token Nhân viên vận hành gọi `GET` trả 403

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 6.6: Màn Cấu hình hệ thống

Là Quản trị viên,
tôi muốn sửa trên một màn các giá trị vận hành (hạn OTP, thời gian giữ xe, khóa đăng nhập, mốc mất kết nối, trọng số Điểm lái, tốc độ giới hạn),
để chỉnh hệ thống khi demo mà không phải sửa tệp cấu hình.

**Giao diện:** `ui: true`
**Phủ:** FR-55, NFR-10; UC49; màn QT-29; AD-18
**Phụ thuộc:** 6.5, 4.6

**Acceptance Criteria:**

**Given** màn Cấu hình (`GET/PUT /api/v1/staff/settings`)
**When** mở
**Then** hiện đủ 6 nhóm với giá trị hiện hành và miền hợp lệ; giá trị ngoài danh sách đóng (ngưỡng pin 20%, ngưỡng KPI) không có trên màn

**Given** đổi thời gian Đặt giữ từ 10 xuống 2 phút
**When** lưu rồi tạo một lượt giữ mới
**Then** lượt giữ mới tự hủy sau 2 phút; lượt đang có giữ hạn cũ

**Given** nhập trọng số âm hoặc giá trị ngoài miền
**When** lưu
**Then** không lưu và báo ngay tại ô sai
**And** mỗi lần sửa ghi nhật ký kèm giá trị cũ và mới; token Nhân viên vận hành gọi API cấu hình trả 403
**And** kiểm chứng trọng số Điểm lái (đổi 8 lên 10: Chuyến mới 90, Chuyến cũ giữ 92) được ghi là kiểm ở story 10.5

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 7: Báo hỏng và bảo trì

Người thuê báo hỏng kèm ảnh; Nhân viên vận hành nhận việc, phân loại, xử lý và đóng phiếu; Báo hỏng nặng chặn thuê và yêu cầu người đang đi trả xe, Báo hỏng nhẹ chỉ hiện ghi chú. Ở epic này loại lỗi và mức do người chọn; gợi ý của AI thêm ở story 9.3. Màn: NT-12, NT-22, QT-09, QT-10.

### Story 7.1: Gửi Báo hỏng kèm ảnh và xử lý phiếu bên quản trị

*Gộp từ story 7.1 (Gửi Báo hỏng kèm ảnh), 7.2 (Xử lý phiếu Báo hỏng bên quản trị) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-19, NFR-24 (quyền xem ảnh); UC31; màn NT-22; AD-21 (cột `ai_*` để trống), AD-24 · FR-19 (kiểm chứng: phiếu kèm ảnh hiện bên quản trị), FR-26 (nhận việc, trạng thái, ghi chú), FR-20 (loại `damage_resolved`), FR-23 (Báo hỏng trong chi tiết Xe), NFR-11; UC33; màn QT-09, QT-10
**Phụ thuộc (sau khi gộp):** 4.16, 5.7

#### Phần 7.1: Gửi Báo hỏng kèm ảnh

Là Người thuê,
tôi muốn báo hỏng một Xe với loại lỗi, mô tả và ảnh chụp,
để đội vận hành biết và sửa trước khi người sau gặp phải.

**Giao diện:** `ui: true`
**Phủ:** FR-19, NFR-24 (quyền xem ảnh); UC31; màn NT-22; AD-21 (cột `ai_*` để trống), AD-24
**Phụ thuộc:** 4.17

**Acceptance Criteria:**

**Given** `integrations/media` (port `MediaStore`, volume `media`, khóa UUID, thu nhỏ tối đa 1600 px) và `GET /api/v1/media/<khóa>` có kiểm quyền
**When** Người thuê gửi ảnh
**Then** ảnh lưu ở volume, Caddy không phục vụ thư mục này; người không phải chủ phiếu và không phải nhân viên mở ảnh thì 403

**Given** màn Báo hỏng xe mở từ Chuyến đang chạy, Chuyến vừa trả hoặc thẻ xe
**When** chọn loại lỗi (lốp, phanh, tay lái, xích/bàn đạp, gãy vỡ, khác), nhập mô tả, chụp ảnh rồi gửi
**Then** `POST /api/v1/me/damage-reports` tạo phiếu `damage_report` (D8) trạng thái mới, cột `ai_category`, `ai_severity` để trống ("chưa phân loại"); màn báo đã gửi
**And** màn chụp ảnh có lối quay lại; thiếu ảnh hoặc loại lỗi thì báo tại chỗ

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html` và màn chụp ảnh của `mockups/app-flow.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 7.2: Xử lý phiếu Báo hỏng bên quản trị

Là Nhân viên vận hành,
tôi muốn xem danh sách phiếu Báo hỏng, nhận việc, cập nhật trạng thái, ghi chú và đóng phiếu,
để người báo biết xe đã được sửa.

**Giao diện:** `ui: true`
**Phủ:** FR-19 (kiểm chứng: phiếu kèm ảnh hiện bên quản trị), FR-26 (nhận việc, trạng thái, ghi chú), FR-20 (loại `damage_resolved`), FR-23 (Báo hỏng trong chi tiết Xe), NFR-11; UC33; màn QT-09, QT-10
**Phụ thuộc:** 7.1, 5.7

**Acceptance Criteria:**

**Given** phiếu vừa gửi kèm ảnh
**When** mở Danh sách báo hỏng (`GET /api/v1/staff/damage-reports`, lọc trạng thái, mức, Xe, phân trang)
**Then** phiếu hiện kèm ảnh thu nhỏ; phiếu cũng có trong hàng việc của màn giám sát với hạn theo mức (nặng 48 giờ, nhẹ 7 ngày) và trong mục Báo hỏng của chi tiết Xe

**Given** mở Chi tiết phiếu
**When** nhân viên nhận việc, đặt loại lỗi, mức, chuyển "đang xử lý", ghi chú rồi "đã xong"
**Then** `PATCH /api/v1/staff/damage-reports/<id>` lưu từng thay đổi kèm người và thời điểm; người báo nhận đúng một thông báo `damage_resolved` khi phiếu xong

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` màn báo hỏng) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 7.3: Báo hỏng nặng chặn thuê, Báo hỏng nhẹ hiện ghi chú, và yêu cầu trả xe giữa Chuyến

*Gộp từ story 7.3 (Báo hỏng nặng chặn thuê, Báo hỏng nhẹ hiện ghi chú), 7.4 (Yêu cầu trả xe khi Báo hỏng nặng giữa Chuyến) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-26 (chặn thuê, ghi chú nhẹ), FR-10 (lý do `MAJOR_DAMAGE_OPEN`), FR-25 (ra bảo trì bị chặn khi còn phiếu nặng); màn NT-02 (ghi chú), QT-02; AD-7 · FR-26 (yêu cầu trả xe), FR-20 (loại `return_requested`); màn NT-12; UX-DR15 (hộp thoại chen ngang), UX-DR25; AD-9
**Phụ thuộc (sau khi gộp):** 4.6, 4.12, 7.1

#### Phần 7.3: Báo hỏng nặng chặn thuê, Báo hỏng nhẹ hiện ghi chú

Là người làm đồ án,
tôi muốn Xe có Báo hỏng nặng chưa xong không cho thuê và tự vào bảo trì, còn Báo hỏng nhẹ vẫn cho thuê kèm ghi chú,
để một người không thể chặn một Xe chỉ bằng một phiếu nhẹ.

**Giao diện:** `ui: true`
**Phủ:** FR-26 (chặn thuê, ghi chú nhẹ), FR-10 (lý do `MAJOR_DAMAGE_OPEN`), FR-25 (ra bảo trì bị chặn khi còn phiếu nặng); màn NT-02 (ghi chú), QT-02; AD-7
**Phụ thuộc:** 7.2, 4.7

**Acceptance Criteria:**

**Given** một phiếu được đặt mức nặng và chưa xong
**When** lưu
**Then** Xe tự chuyển sang bảo trì, biến khỏi bản đồ người thuê; `maintenance.has_open_major()` trả `true` và `unlock-checks` trả lý do `MAJOR_DAMAGE_OPEN`

**Given** Xe đang bảo trì vì phiếu nặng
**When** nhân viên bấm "Ra bảo trì" khi phiếu chưa xong
**Then** bị chặn kèm lý do; phiếu xong rồi thì ra được

**Given** Xe chỉ có Báo hỏng nhẹ chưa xong
**When** Người thuê chạm vào Xe
**Then** Xe vẫn thuê được và thẻ xe hiện ghi chú về lỗi

**Given** thẻ xe có ghi chú đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` thẻ xe) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 7.4: Yêu cầu trả xe khi Báo hỏng nặng giữa Chuyến

Là Người thuê đang đi một Xe vừa bị xếp hỏng nặng,
tôi muốn được báo ngay phải trả xe ở bãi gần nhất,
để không đi tiếp một xe không an toàn, và Cước chỉ tính tới lúc tôi trả.

**Giao diện:** `ui: true`
**Phủ:** FR-26 (yêu cầu trả xe), FR-20 (loại `return_requested`); màn NT-12; UX-DR15 (hộp thoại chen ngang), UX-DR25; AD-9
**Phụ thuộc:** 7.3, 4.13

**Acceptance Criteria:**

**Given** Xe đang có Chuyến
**When** một phiếu của Xe đó được nâng lên mức nặng
**Then** `trip.return_requested_at` được ghi đúng một lần, Người thuê nhận một thông báo `return_requested`; hộp thoại "Trả xe này ở bãi gần nhất · Xe vừa bị báo hỏng nặng nên cần kiểm tra. Cước chỉ tính tới lúc bạn trả xe." hiện đè lên màn chuyến, Cước mờ phía sau
**And** Chuyến vẫn tiếp tục, nâng mức lần nữa không sinh thêm thông báo

**Given** Người thuê trả xe ở bãi
**When** Chuyến đóng
**Then** Cước tính tới lúc trả; Xe vẫn ở bảo trì sau khi trả

**Given** hộp thoại đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` hộp thoại yêu cầu trả xe) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 8: Nạp tiền, khiếu nại và hoàn tiền

Người thuê nạp tiền qua VNPay sandbox (đường dự phòng nạp thủ công làm trước), gửi khiếu nại Cước và theo dõi kết quả cùng phiếu Báo hỏng; Quản trị viên duyệt và hoàn tiền; đủ sáu loại thông báo. Màn: NT-18, NT-20, NT-21, NT-23, NT-25, QT-15 đến QT-18. Sau epic này demo được hành trình của Minh (UJ-3) khi chưa có AI và trọn UJ-1.

### Story 8.1: Nạp và hoàn tiền thủ công, xem Giao dịch của Người thuê

Là Quản trị viên,
tôi muốn nạp hoặc hoàn tiền thủ công vào Ví của một Người thuê với lý do bắt buộc,
để có đường dự phòng khi VNPay không chạy và sửa được sai sót.

**Giao diện:** `ui: true`
**Phủ:** FR-33, NFR-10, NFR-04; UC24; màn QT-15, QT-16 (trong QT-14); AD-12, AD-17
**Phụ thuộc:** 5.11, 4.16

**Acceptance Criteria:**

**Given** Hồ sơ người thuê có khối Giao dịch (`GET /api/v1/staff/renters/<id>/transactions`) và nút điều chỉnh số dư, chỉ Quản trị viên thấy
**When** Quản trị viên nạp 50.000đ kèm lý do
**Then** `POST /api/v1/staff/renters/<id>/wallet-adjustments` (khóa `manual:<uuid>` do client sinh) ghi một giao dịch có lý do, trả Nợ cước trước; số dư trong app người thuê đổi ngay

**Given** thiếu lý do
**When** gửi
**Then** bị từ chối tại ô lý do

**Given** gửi lại cùng yêu cầu do mạng chập chờn
**When** cùng khóa `manual:<uuid>`
**Then** chỉ có một giao dịch
**And** mỗi lần nạp, hoàn thủ công ghi nhật ký thao tác; token Nhân viên vận hành gọi API trả 403

**Given** hộp thoại và khối Giao dịch đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 8.2: Nạp tiền VNPay sandbox trọn luồng: đơn nạp, IPN, màn nạp và kết quả

*Gộp từ story 8.2 (Đơn nạp VNPay và IPN cộng tiền đúng một lần), 8.3 (Màn nạp tiền và kết quả với VNPay sandbox) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-16 (phần server), NFR-04 (IPN idempotent); UC19; AD-14 · FR-16; UC19; màn NT-20, NT-21; UJ-1
**Phụ thuộc (sau khi gộp):** 1.11, 4.2

#### Phần 8.2: Đơn nạp VNPay và IPN cộng tiền đúng một lần

Là Người thuê,
tôi muốn tiền nạp qua VNPay chỉ được cộng một lần dù VNPay gọi lại nhiều lần,
để Ví luôn đúng.

**Giao diện:** `ui: false`
**Phủ:** FR-16 (phần server), NFR-04 (IPN idempotent); UC19; AD-14
**Phụ thuộc:** 4.2, 1.11

**Acceptance Criteria:**

**Given** `POST /api/v1/me/topups` nhận số tiền
**When** gọi
**Then** tạo `payment_order` (chờ) có `vnp_TxnRef` duy nhất, ký URL thanh toán HMAC-SHA512 ở server và trả URL; khóa bí mật chỉ ở `.env`

**Given** `GET /api/v1/payments/vnpay/ipn` nhận lời gọi có chữ ký đúng và số tiền khớp đơn
**When** VNPay gọi lại 3 lần cùng `vnp_TxnRef`
**Then** chỉ có một giao dịch nạp (khóa `vnp:<TxnRef>`), lần sau trả mã "đã xác nhận" theo tài liệu VNPay, JSON có `RspCode` và `Message`
**And** chữ ký sai hoặc số tiền lệch thì không cộng tiền và trả mã lỗi tương ứng

**Given** `GET /api/v1/payments/vnpay/return`
**When** người dùng tự gọi với tham số "thành công"
**Then** không cộng tiền; chỉ chuyển về màn kết quả, màn này hỏi trạng thái đơn qua `GET /api/v1/me/topups/<id>`
**And** có adapter VNPay giả cho kiểm thử và demo khi không có tunnel

#### Phần 8.3: Màn nạp tiền và kết quả với VNPay sandbox

Là Người thuê,
tôi muốn nạp tiền bằng thẻ test VNPay rồi quay lại app thấy số dư tăng,
để có tiền đi Chuyến đầu tiên.

**Giao diện:** `ui: true`
**Phủ:** FR-16; UC19; màn NT-20, NT-21; UJ-1
**Phụ thuộc:** 8.2

**Acceptance Criteria:**

**Given** màn Nạp tiền mở từ Ví hoặc thẻ số dư trên bản đồ
**When** Người thuê chọn hoặc nhập số tiền rồi xác nhận
**Then** app chuyển sang trang thanh toán VNPay sandbox; có Nợ cước thì màn nói rõ phần trả nợ trước

**Given** thanh toán bằng thẻ test trên cổng sandbox qua `PUBLIC_BASE_URL` (IPN URL đặt cố định ở trang merchant sandbox)
**When** VNPay gọi IPN và trả người dùng về return URL
**Then** màn Kết quả nạp tiền hiện thành công, số dư tăng, giao dịch nạp hiện đầu lịch sử
**And** thanh toán bị hủy hoặc thất bại thì màn nói rõ không có tiền nào bị cộng; `docs/demo/checklist.md` có dòng FR-16 kèm số thẻ test lấy từ trang merchant sandbox

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-desktop.html` ví và nạp tiền) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 8.4: Gửi khiếu nại Cước, duyệt khiếu nại và hoàn tiền

*Gộp từ story 8.4 (Gửi khiếu nại Cước), 8.5 (Duyệt khiếu nại và hoàn tiền) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-21; UC21; màn NT-18; AD-21 (cột `ai_*` để trống), AD-33 · FR-34, FR-20 (loại `complaint_result`), NFR-10; UC23; màn QT-17, QT-18; AD-12 (tổng hoàn ≤ Cước), AD-17
**Phụ thuộc (sau khi gộp):** 4.16, 8.1

#### Phần 8.4: Gửi khiếu nại Cước

Là Người thuê,
tôi muốn khiếu nại Cước của một Chuyến và yêu cầu hoàn tiền,
để được xem xét khi tôi nghĩ mình bị tính sai.

**Giao diện:** `ui: true`
**Phủ:** FR-21; UC21; màn NT-18; AD-21 (cột `ai_*` để trống), AD-33
**Phụ thuộc:** 4.17

**Acceptance Criteria:**

**Given** Chi tiết chuyến của chính Người thuê
**When** bấm khiếu nại, nhập nội dung và số tiền mong hoàn (không vượt Cước) rồi gửi
**Then** `POST /api/v1/me/complaints` tạo `complaint` (D12) trạng thái chờ xử lý, `ai_category = unclassified`; yêu cầu hiện trong danh sách chờ duyệt bên quản trị
**And** Chuyến đã có khiếu nại đang chờ thì không gửi thêm được; khiếu nại Chuyến của người khác trả 403

**Given** Chuyến có khiếu nại
**When** job `media.retention` chạy sau này
**Then** Ảnh trả xe của Chuyến đó được giữ (cờ "có khiếu nại" đặt trên Chuyến ngay khi gửi)

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 8.5: Duyệt khiếu nại và hoàn tiền

Là Quản trị viên,
tôi muốn đọc khiếu nại kèm lộ trình và chấp nhận hoàn toàn bộ, một phần hoặc từ chối,
để giải quyết nhanh và Ví người thuê tự được cộng đúng số.

**Giao diện:** `ui: true`
**Phủ:** FR-34, FR-20 (loại `complaint_result`), NFR-10; UC23; màn QT-17, QT-18; AD-12 (tổng hoàn ≤ Cước), AD-17
**Phụ thuộc:** 8.4, 8.1

**Acceptance Criteria:**

**Given** màn Khiếu nại chờ xử lý (chỉ Quản trị viên)
**When** mở một khiếu nại
**Then** thấy nội dung, Cước tách khoản, lộ trình Chuyến trên bản đồ; nút chính ghi số tiền ("Chấp nhận, hoàn 1.600đ"), không có bước hỏi lại

**Given** chấp nhận hoàn một phần 1.600đ
**When** `POST /api/v1/staff/complaints/<id>/decision`
**Then** Ví được cộng đúng 1.600đ (khóa `complaint:<id>`, trả Nợ cước trước), khiếu nại chuyển "đã chấp nhận", Người thuê nhận một thông báo `complaint_result`
**And** tổng hoàn vượt Cước của Chuyến thì trả 422

**Given** từ chối
**When** lưu
**Then** số dư giữ nguyên, Người thuê vẫn nhận thông báo kết quả
**And** mọi quyết định ghi nhật ký thao tác; token Nhân viên vận hành gọi API trả 403

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` màn xử lý khiếu nại) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 8.6: Người thuê theo dõi khiếu nại và Báo hỏng, đủ sáu loại thông báo

*Gộp từ story 8.6 (Người thuê theo dõi khiếu nại và Báo hỏng), 8.7 (Đủ sáu loại thông báo) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-54; UC48; màn NT-23; AD-16, AD-21 · FR-20 (kiểm chứng trọn); UC46; màn NT-25; AD-33
**Phụ thuộc (sau khi gộp):** 4.10, 7.1, 7.3, 8.4

#### Phần 8.6: Người thuê theo dõi khiếu nại và Báo hỏng

Là Người thuê,
tôi muốn một danh sách các khiếu nại và phiếu Báo hỏng tôi đã gửi kèm trạng thái và kết quả,
để biết việc của mình đã được xử lý tới đâu.

**Giao diện:** `ui: true`
**Phủ:** FR-54; UC48; màn NT-23; AD-16, AD-21
**Phụ thuộc:** 8.5, 7.2

**Acceptance Criteria:**

**Given** Người thuê vừa gửi một khiếu nại và một Báo hỏng
**When** mở "Khiếu nại và báo hỏng" (`GET /api/v1/me/cases`)
**Then** cả hai hiện ngay, mới nhất trước, trạng thái "chờ xử lý" và "mới"

**Given** Quản trị viên chấp nhận hoàn 1.600đ và Nhân viên vận hành đóng phiếu
**When** Người thuê mở lại danh sách
**Then** hai mục đổi thành "đã chấp nhận · hoàn 1.600đ" và "đã xong"; mở một mục xem lại nội dung đã gửi và kết quả
**And** không mục nào hiện loại, mức hay tóm tắt AI gợi ý, ghi chú nội bộ hay tên người xử lý (schema `/me/*` không có các trường này); gọi `GET /api/v1/me/cases/<loại>/<id>` với mục của người khác trả 403

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 8.7: Đủ sáu loại thông báo

Là Người thuê,
tôi muốn nhận đúng một thông báo cho mỗi việc quan trọng,
để không bị làm phiền mà cũng không bỏ lỡ.

**Giao diện:** `ui: true`
**Phủ:** FR-20 (kiểm chứng trọn); UC46; màn NT-25; AD-33
**Phụ thuộc:** 8.5, 7.4, 4.11

**Acceptance Criteria:**

**Given** kịch bản kiểm thử tạo lần lượt sáu tình huống: Chuyến kết thúc; số dư dưới Số dư tối thiểu; Báo hỏng đã xử lý; Cước tạm tính đạt 80% số dư; kết quả khiếu nại; yêu cầu trả xe giữa Chuyến
**When** chạy
**Then** mỗi tình huống sinh đúng một thông báo đúng loại, chữ tiếng Việt theo `copy-vi.md`; lặp tình huống cùng khóa gộp không sinh thêm

**Given** chuông hiện 6 chưa đọc
**When** mở một thông báo
**Then** số giảm còn 5; bấm thông báo dẫn tới đúng màn liên quan (Chuyến, Ví, phiếu, khiếu nại)

**Given** màn Thông báo với đủ sáu loại đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 9: Trợ lý AI cho chuyến đi, báo hỏng và khiếu nại

Năm tính năng mô hình ngôn ngữ đi qua một cổng `LlmPort`: phân loại ảnh Báo hỏng, Ảnh đội mũ trước khi mở khóa xe đạp điện, Ảnh trả xe và Cờ vi phạm, chatbot, phân loại và tóm tắt khiếu nại. Kết quả AI nằm ở cột riêng, người quyết cuối vẫn là nhân viên; ngoại lệ duy nhất là Ảnh đội mũ chặn mở khóa xe đạp điện. Màn: NT-08, NT-13, NT-24, QT-10, QT-12, QT-14, QT-17.

### Story 9.1: Cổng AI dùng chung, đo độ trễ thật và bộ đánh giá

*Gộp từ story 9.1 (Cổng AI dùng chung và đo độ trễ thật), 9.2 (Bộ mẫu và script đánh giá cho chấm ảnh và khiếu nại) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: false`
**Phủ (cộng dồn):** NFR-18 (đo), NFR-19 (khóa API ở server); AD-20; Câu hỏi mở 4 của spine (spike đo độ trễ chatbot 5 giây) · NFR-21 (phần chấm ảnh), FR-50 (bộ 30 khiếu nại); AD-22, AD-32; addendum (ảnh mẫu)
**Phụ thuộc (sau khi gộp):** 1.3

#### Phần 9.1: Cổng AI dùng chung và đo độ trễ thật

Là người làm đồ án,
tôi muốn mọi lời gọi mô hình ngôn ngữ đi qua một cổng có timeout, đầu ra có cấu trúc và bản giả, và biết độ trễ thật trước khi dựng tính năng,
để chatbot giữ được mốc 5 giây và demo vẫn chạy khi mất mạng.

**Giao diện:** `ui: false`
**Phủ:** NFR-18 (đo), NFR-19 (khóa API ở server); AD-20; Câu hỏi mở 4 của spine (spike đo độ trễ chatbot 5 giây)
**Phụ thuộc:** 1.3

**Acceptance Criteria:**

**Given** `backend/app/integrations/ai/port.py` định nghĩa `LlmPort` với `chat`, `classify_damage_photo`, `check_return_photo`, `check_helmet_photo`, `triage_complaint`
**When** dùng adapter mặc định (Anthropic Python SDK, model từ `AI_MODEL`, mặc định `claude-opus-5-5` với effort thấp)
**Then** mỗi hàm có timeout riêng theo bảng "Gọi mô hình ngôn ngữ" của spine, `max_retries = 0`, đầu ra theo JSON schema dùng đúng enum của `core/enums.py`; sai schema hoặc `stop_reason = "refusal"` coi như lỗi và trả kết quả dự phòng
**And** prompt lưu ở `backend/prompts/*.md` có số phiên bản và phiên bản được ghi vào kết quả; khóa API chỉ ở `.env` của server, không có trong bản build `web/`

**Given** `FakeLlm` trả kết quả theo tên tệp ảnh mẫu và nội dung mẫu
**When** đặt `AI_PROVIDER=fake`
**Then** cả năm hàm trả kết quả xác định, dùng được trong kiểm thử và khi demo mất mạng

**Given** script đo độ trễ chạy 20 câu hỏi chatbot mẫu và 10 ảnh mẫu qua adapter thật
**When** chạy với model mặc định
**Then** ghi trung vị và p95 của `chat` so với mốc 5 giây và của các hàm ảnh so với 10 giây vào `.memlog.md` kiến trúc; nếu p95 của `chat` vượt 5 giây thì ghi model thay thế đã đo và đề xuất đổi `AI_MODEL` (người làm đồ án quyết ở cổng 3)

#### Phần 9.2: Bộ mẫu và script đánh giá cho chấm ảnh và khiếu nại

Là người làm đồ án,
tôi muốn bộ 30 ảnh mẫu cho mỗi loại chấm ảnh và 30 khiếu nại gán nhãn tay, cùng script đo độ chính xác,
để có bảng kết quả trong báo cáo và có sẵn ảnh đạt, không đạt khi demo.

**Giao diện:** `ui: false`
**Phủ:** NFR-21 (phần chấm ảnh), FR-50 (bộ 30 khiếu nại); AD-22, AD-32; addendum (ảnh mẫu)
**Phụ thuộc:** 9.1

**Acceptance Criteria:**

**Given** `backend/tests/fixtures/` có 30 ảnh Báo hỏng gán nhãn loại lỗi và mức, 30 Ảnh trả xe gán nhãn đạt/không đạt, 30 Ảnh đội mũ gán nhãn có/không có mũ, 30 khiếu nại gán nhãn loại; mỗi ảnh có nguồn ghi ở tệp credits (ảnh tự chụp hoặc ảnh có giấy phép)
**When** chạy `uv run python -m app.ml.eval.llm --task <tên>`
**Then** script gọi adapter thật, in bảng đúng/sai từng mẫu và tỉ lệ đúng, ghi kết quả kèm phiên bản prompt và model vào `model_run`
**And** chạy với `AI_PROVIDER=fake` thì ra 100% (kiểm thử khung script)

### Story 9.3: AI phân loại ảnh Báo hỏng

Là Nhân viên vận hành,
tôi muốn phiếu Báo hỏng có sẵn gợi ý loại lỗi và mức độ từ ảnh,
để xử lý nhanh mà vẫn sửa được khi AI đoán sai.

**Giao diện:** `ui: true`
**Phủ:** FR-42, NFR-18 (≤ 10 giây), NFR-20 (sửa loại lỗi), NFR-21 (≥ 70% trên 30 ảnh); UC32; màn QT-10; AD-20, AD-21
**Phụ thuộc:** 7.3, 9.1 *(số cũ trước khi gộp: 9.2, 7.4)*

**Acceptance Criteria:**

**Given** Người thuê gửi phiếu Báo hỏng kèm ảnh
**When** phiếu được lưu
**Then** việc nền gọi `classify_damage_photo` (timeout 10 giây) và ghi `ai_category`, `ai_severity`; cột chính thức chép từ `ai_*` khi chưa có người sửa; quá hạn hoặc lỗi thì phiếu ghi "chưa phân loại" và Xe chưa bị chặn

**Given** ảnh lốp xẹp mẫu
**When** AI phân loại
**Then** phiếu hiện loại "Lốp"; ảnh gãy khung mẫu ra mức "nặng" và Xe tự chuyển sang bảo trì (đi qua luật của story 7.3, kể cả yêu cầu trả xe nếu Xe đang có Chuyến)

**Given** Chi tiết phiếu bên quản trị
**When** nhân viên xem
**Then** gợi ý AI nằm trong khối nền `{colors.mist}` ghi "chỉ để tham khảo"; nhân viên đổi loại lỗi hoặc mức thì cột chính thức đổi, `ai_*` giữ nguyên
**And** script đánh giá trên 30 ảnh mẫu đạt ≥ 70% và kết quả lưu vào `model_run`

**Given** khối gợi ý AI đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` màn báo hỏng) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 9.4: Ảnh đội mũ trước khi mở khóa xe đạp điện

Là Người thuê xe đạp điện,
tôi muốn chụp một ảnh đang đội mũ bảo hiểm để mở khóa,
để đi đúng luật; còn scooter điện thì không phải chụp.

**Giao diện:** `ui: true`
**Phủ:** FR-48, NFR-02 (≤ 4 thao tác), NFR-18, NFR-20 (ngoại lệ chặn), NFR-21, NFR-24 (lưu ảnh); UC12; màn NT-08; UX-DR24; AD-9, AD-24
**Phụ thuộc:** 4.8, 9.1 *(số cũ trước khi gộp: 9.2, 4.9)*

**Acceptance Criteria:**

**Given** `unlock-checks` báo Xe là xe đạp điện
**When** Người thuê sang bước mở khóa
**Then** màn Chụp ảnh đội mũ bắt buộc hiện, có nút đóng; `POST /api/v1/me/helmet-checks` lưu ảnh (`trip_photo` kind `helmet`) và tạo `helmet_check` (Người thuê, Xe, kết quả AI, hạn 5 phút) trong ≤ 10 giây

**Given** ảnh không đội mũ
**When** AI chấm
**Then** không mở khóa được, màn mời chụp lại hoặc hủy; AI lỗi hoặc quá hạn cũng chưa xác nhận và mời chụp lại

**Given** ảnh có đội mũ
**When** gọi `POST /api/v1/me/unlocks` kèm `helmet_check_id`
**Then** server bắt buộc `helmet_check_id` đạt, còn hạn, đúng Người thuê và Xe với xe đạp điện; mở khóa được
**And** với xe đạp thường bước chụp hiện nhưng bỏ qua được; với scooter điện không có bước chụp
**And** từ bản đồ tới lúc gửi lệnh mở khóa xe đạp điện không quá 4 lần chạm (Playwright đếm); script đánh giá 30 ảnh đội mũ đạt ≥ 70%

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` chụp ảnh đội mũ) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 9.5: Ảnh trả xe, Cờ vi phạm, xét cờ, hạn lưu và quyền xem ảnh

*Gộp từ story 9.5 (Ảnh trả xe và Cờ vi phạm), 9.6 (Xét Cờ vi phạm và hồ sơ vi phạm), 9.7 (Hạn lưu và quyền xem ảnh) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-47 (chụp, chấm, chụp lại, gắn cờ), NFR-18, NFR-21, NFR-24 (lưu ảnh); UC14; màn NT-13; UX-DR24; AD-9, AD-21 · FR-47 (xét cờ, hồ sơ vi phạm), FR-53 (xét cờ trong chi tiết, ảnh và kết quả AI), FR-31 (vi phạm đã xác nhận trong hồ sơ), NFR-20 (bỏ cờ); UC34; màn QT-11, QT-12, QT-14; AD-2 (`trips.review_violation()`) · NFR-24; AD-23, AD-24
**Phụ thuộc (sau khi gộp):** 4.12, 5.11, 8.4, 9.1, 9.4

#### Phần 9.5: Ảnh trả xe và Cờ vi phạm

Là Người thuê vừa tới bãi,
tôi muốn chụp ảnh xe đã dựng để kết thúc Chuyến, được chụp lại nếu chưa đạt,
để trả xe nhanh mà không bị chặn vì AI chấm nhầm.

**Giao diện:** `ui: true`
**Phủ:** FR-47 (chụp, chấm, chụp lại, gắn cờ), NFR-18, NFR-21, NFR-24 (lưu ảnh); UC14; màn NT-13; UX-DR24; AD-9, AD-21
**Phụ thuộc:** 9.2, 4.13

**Acceptance Criteria:**

**Given** Xe đã qua kiểm vị trí trong bán kính Bãi xe
**When** Người thuê sang bước Chụp ảnh trả xe
**Then** màn có khung chụp bốn góc, nhãn "Lần 1 / 3" và lối quay lại; `POST /api/v1/me/trips/current/return-photos` lưu ảnh (`trip_photo` kind `return`) và gọi `check_return_photo` đồng bộ (≤ 10 giây)

**Given** ảnh xe đổ nghiêng mẫu
**When** AI báo không đạt ở lần 1 và 2
**Then** màn cho chụp lại; lần 3 vẫn không đạt thì Chuyến vẫn đi tiếp tới bước khóa và kết thúc, `trip.violation_status = pending`
**And** AI lỗi hoặc quá hạn thì coi như đạt, không gắn cờ; thời gian chờ AI không tính vào mốc 2 giây của NFR-03

**Given** script đánh giá 30 Ảnh trả xe mẫu
**When** chạy
**Then** đạt ≥ 70%, lưu vào `model_run`

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` chụp ảnh trả xe) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 9.6: Xét Cờ vi phạm và hồ sơ vi phạm

Là Nhân viên vận hành,
tôi muốn lọc các Chuyến có Cờ vi phạm chưa xét, xem ảnh và xác nhận hoặc bỏ cờ,
để chỉ vi phạm thật mới vào hồ sơ người thuê.

**Giao diện:** `ui: true`
**Phủ:** FR-47 (xét cờ, hồ sơ vi phạm), FR-53 (xét cờ trong chi tiết, ảnh và kết quả AI), FR-31 (vi phạm đã xác nhận trong hồ sơ), NFR-20 (bỏ cờ); UC34; màn QT-11, QT-12, QT-14; AD-2 (`trips.review_violation()`)
**Phụ thuộc:** 9.5, 9.4, 5.11

**Acceptance Criteria:**

**Given** kịch bản ảnh xe đổ nghiêng đã tạo một Chuyến có cờ
**When** lọc danh sách Chuyến "Cờ vi phạm chưa xét"
**Then** ra đúng các Chuyến của kịch bản đó; Cờ vi phạm chờ xét cũng vào hàng việc với hạn 24 giờ

**Given** Chi tiết chuyến
**When** nhân viên xem
**Then** thấy Ảnh trả xe kèm kết quả AI ("chỉ để tham khảo"), Ảnh đội mũ (nếu có); bấm "Xác nhận vi phạm" hoặc "Bỏ cờ" gọi `POST /api/v1/staff/trips/<id>/violation-review` và lưu người xét, thời điểm
**And** vi phạm đã xác nhận hiện trong Hồ sơ người thuê; bỏ cờ thì không; Cờ vi phạm không tự dẫn tới phạt tiền hay Khóa tài khoản

**Given** các khối đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html` và khối gợi ý AI của `mockups/admin-desktop.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 9.7: Hạn lưu và quyền xem ảnh

Là Người thuê,
tôi muốn ảnh có mặt tôi chỉ người có quyền xem được và tự xóa sau 30 ngày,
để dữ liệu cá nhân không nằm mãi trong hệ thống.

**Giao diện:** `ui: false`
**Phủ:** NFR-24; AD-23, AD-24
**Phụ thuộc:** 9.6, 8.4

**Acceptance Criteria:**

**Given** Ảnh trả xe và Ảnh đội mũ của Người thuê A
**When** Người thuê B gọi `GET /api/v1/media/<khóa>` với khóa ảnh của A
**Then** trả 403; chủ ảnh, Nhân viên vận hành, Quản trị viên xem được

**Given** job `media.retention` hằng ngày và đồng hồ giả tiến 31 ngày
**When** job chạy
**Then** Ảnh đội mũ quá 30 ngày bị xóa khỏi kho; Ảnh trả xe quá 30 ngày bị xóa trừ Chuyến có Cờ vi phạm hoặc có khiếu nại; ảnh Báo hỏng giữ theo phiếu
**And** chạy job hai lần cùng ngày không đổi kết quả

### Story 9.8: Chatbot hỗ trợ người thuê

Là Người thuê,
tôi muốn hỏi chatbot về giá, cách thuê, trả xe, số dư và Chuyến gần đây của mình,
để được trả lời ngay mà không phải tìm trong app.

**Giao diện:** `ui: true`
**Phủ:** FR-41, NFR-18 (≤ 5 giây), NFR-19, NFR-20 (không tự thực hiện Giao dịch); UC45; màn NT-24; UX-DR24 (AI chậm)
**Phụ thuộc:** 9.1, 4.16

**Acceptance Criteria:**

**Given** màn Trợ giúp (chatbot) mở từ menu
**When** Người thuê hỏi "Số dư của tôi bao nhiêu?"
**Then** `POST /api/v1/me/chat` lấy sẵn ở server Bảng giá, số dư, Nợ cước và Chuyến gần đây của chính người hỏi rồi gọi `chat`; bot trả đúng số dư trong Ví trong ≤ 5 giây

**Given** câu hỏi về số dư hoặc Chuyến của người khác
**When** gửi
**Then** bot từ chối; dữ liệu gửi tới dịch vụ AI chỉ có của người đang chat (kiểm bằng bản ghi lời gọi của `FakeLlm`)

**Given** câu hỏi "báo hỏng thế nào", "trả xe ở đâu"
**When** gửi
**Then** bot hướng dẫn đúng và đưa lối mở màn Báo hỏng; chatbot không có công cụ ghi, không tạo giao dịch hay phiếu thay người dùng
**And** quá 5 giây hoặc lỗi thì hiện "chatbot tạm bận", không ghi gì; nội dung chat không vào log ứng dụng

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 9.9: AI phân loại và tóm tắt khiếu nại

Là Quản trị viên,
tôi muốn mỗi khiếu nại có sẵn loại gợi ý và tóm tắt 2–3 câu dựa trên dữ liệu đúng Chuyến đó,
để duyệt nhanh hơn mà vẫn tự quyết hoàn tiền.

**Giao diện:** `ui: true`
**Phủ:** FR-50, NFR-20; UC22; màn QT-17, QT-18; AD-20, AD-21
**Phụ thuộc:** 8.4, 9.1 *(số cũ trước khi gộp: 9.2, 8.5)*

**Acceptance Criteria:**

**Given** Người thuê gửi khiếu nại "xe hỏng phanh giữa đường nên phải dắt về" cho một Chuyến có Báo hỏng gửi trong lúc đi
**When** việc nền gọi `triage_complaint` chỉ với nội dung khiếu nại và dữ liệu của đúng Chuyến đó (thời gian, quãng đường, Cước, Báo hỏng trong Chuyến; thêm Lệch tuyến và Cước ước tính khi có)
**Then** trong ≤ 10 giây phiếu hiện loại "Xe hỏng giữa Chuyến" và tóm tắt nêu đúng Báo hỏng đó; lỗi hoặc sai schema thì loại "chưa phân loại", không có tóm tắt

**Given** danh sách chờ duyệt
**When** lọc theo loại "Xe hỏng giữa Chuyến"
**Then** phiếu hiện ra; Quản trị viên đổi loại bằng tay thì loại mới được lưu, `ai_category` giữ nguyên; nút quyết định hoàn tiền không đổi

**Given** 30 khiếu nại mẫu gán nhãn tay
**When** chạy script đánh giá
**Then** phân loại đúng ≥ 70% và không tóm tắt nào nêu dữ kiện trái với dữ liệu Chuyến (kiểm bằng so khớp số liệu trong tóm tắt với dữ liệu Chuyến); kết quả lưu `model_run`

**Given** khối loại và tóm tắt đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` màn xử lý khiếu nại) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 10: Tuyến gợi ý, Cước theo tuyến và Điểm lái

Người thuê chọn điểm đến để thấy tuyến, thời gian và Cước ước tính trước khi mở khóa; đi đúng tuyến thì km tính theo tuyến; mỗi Chuyến có Điểm lái kèm Sự kiện lái trên lộ trình. Màn: NT-05, NT-15, NT-17, QT-12, QT-14. Sau epic này hành trình của Lan (UJ-2) chạy trọn, gồm chặng giảng đường → tòa N1 với tuyến 0,5 km, Cước 3.500đ và Điểm lái 92.

### Story 10.1: Tìm đường có cache, chọn điểm đến, Tuyến gợi ý và Cước ước tính

*Gộp từ story 10.1 (Dịch vụ tìm đường có cache và bản giả), 10.2 (Chọn điểm đến, Tuyến gợi ý và Cước ước tính) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** AD-31 (routing); phục vụ FR-11, FR-14 · FR-11; UC09; màn NT-05; NFR-02 (bước tùy chọn, không tính thao tác); AD-13
**Phụ thuộc (sau khi gộp):** 1.3, 4.8

#### Phần 10.1: Dịch vụ tìm đường có cache và bản giả

Là người làm đồ án,
tôi muốn gọi OpenRouteService qua một cổng có cache, timeout và bản giả,
để không hết hạn mức tìm đường giữa buổi demo.

**Giao diện:** `ui: false`
**Phủ:** AD-31 (routing); phục vụ FR-11, FR-14
**Phụ thuộc:** 1.3

**Acceptance Criteria:**

**Given** `integrations/routing` gọi profile `cycling-regular` qua host đặt ở `.env` (mặc định `https://api.heigit.org/openrouteservice/v2/directions/...`)
**When** hỏi tuyến giữa hai điểm
**Then** trả `LineString`, độ dài mét, thời gian giây; kết quả lưu `route_cache` theo cặp điểm làm tròn 5 chữ số thập phân; lần hỏi thứ hai cùng cặp không gọi ra ngoài

**Given** dịch vụ ngoài quá 3 giây hoặc lỗi
**When** hỏi tuyến
**Then** trả "không có tuyến" và hệ thống sẽ tính km theo thực tế; có adapter giả trả tuyến cố định cho kiểm thử

#### Phần 10.2: Chọn điểm đến, Tuyến gợi ý và Cước ước tính

Là Người thuê,
tôi muốn chọn Bãi xe điểm đến và thấy tuyến, thời gian, Cước ước tính trước khi mở khóa,
để biết trước chi phí.

**Giao diện:** `ui: true`
**Phủ:** FR-11; UC09; màn NT-05; NFR-02 (bước tùy chọn, không tính thao tác); AD-13
**Phụ thuộc:** 10.1, 4.9

**Acceptance Criteria:**

**Given** thẻ xe có nút "Chọn điểm đến" (tùy chọn)
**When** Người thuê chọn Bãi tòa N1
**Then** `POST /api/v1/me/route-estimates` trả tuyến, thời gian và Cước ước tính bằng `compute_fare` với độ dài Tuyến gợi ý và thời gian dự kiến; màn vẽ tuyến trên bản đồ, thẻ "Ước tính tới Bãi tòa N1 · 3.500đ · 0,5 km · 2 phút" và nút "Bỏ qua, chọn sau"
**And** Cước ước tính khớp công thức tính tay với độ dài Tuyến gợi ý

**Given** điểm đến chọn trước hoặc ngay lúc mở khóa
**When** Chuyến bắt đầu
**Then** Tuyến gợi ý và điểm đến chép lên Chuyến; từ màn Chuyến đang chạy cũng chọn hoặc đổi được điểm đến qua `PUT /api/v1/me/trips/current/destination`, đổi giữa chừng thì Chuyến tính km thực tế

**Given** dịch vụ tìm đường lỗi
**When** chọn điểm đến
**Then** màn nói chưa vẽ được tuyến, vẫn cho mở khóa

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` chọn điểm đến) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 10.3: Lệch tuyến và Cước theo Tuyến gợi ý

Là Người thuê đi đúng tuyến app vẽ,
tôi muốn phần km được tính theo tuyến đó,
để GPS nhảy giữa chừng không làm tôi tốn thêm tiền.

**Giao diện:** `ui: false`
**Phủ:** FR-14; UC15; AD-11, AD-13
**Phụ thuộc:** 10.1 *(số cũ trước khi gộp: 10.2)*

**Acceptance Criteria:**

**Given** Chuyến có Tuyến gợi ý và bản tin Xe tới
**When** Xe cách Tuyến gợi ý hơn 100 m liên tục quá 60 giây (đo bằng `ST_Distance` tới tuyến)
**Then** `trip.off_route = true` và không đặt lại trong Chuyến đó

**Given** Chuyến kết thúc
**When** điểm đến chọn trước hoặc lúc mở khóa và không đổi, không Lệch tuyến, trả tại Bãi xe điểm đến
**Then** km tính cước là độ dài Tuyến gợi ý; mọi trường hợp khác (Lệch tuyến, không chọn điểm đến, trả ở bãi khác, đổi điểm đến) dùng `actual_m`

**Given** Trình giả lập chạy 2 Chuyến cùng điểm đi, điểm đến: một đúng tuyến, một Lệch tuyến
**When** cả hai kết thúc
**Then** Cước mỗi Chuyến khớp công thức tính tay; dòng cách tính ở màn Kết thúc chuyến ghi rõ km "theo đường app vẽ" hay "thực tế"

### Story 10.4: Sự kiện lái, Điểm lái và quyền xem

*Gộp từ story 10.4 (Sự kiện lái từ thiết bị và quá tốc độ), 10.5 (Điểm lái ở màn kết thúc Chuyến và lịch sử), 10.6 (Điểm lái trong hồ sơ người thuê và quyền xem) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-52 (thu Sự kiện lái), FR-55 (tốc độ giới hạn theo Loại xe); AD-11, AD-18 · FR-52 (tính điểm, hiển thị cho người thuê), FR-55 (kiểm chứng trọng số: Chuyến mới 90, cũ giữ 92); UC16, UC18; màn NT-15, NT-17; AD-18 · FR-52 (phía nhân viên, quyền xem), FR-53 (Sự kiện lái và Điểm lái trong chi tiết Chuyến), FR-31; màn QT-12, QT-14; AD-16
**Phụ thuộc (sau khi gộp):** 3.5, 4.10, 5.11, 6.5

#### Phần 10.4: Sự kiện lái từ thiết bị và quá tốc độ

Là người làm đồ án,
tôi muốn lưu đúng các Sự kiện lái thiết bị gửi lên và tự tính quá tốc độ ở server,
để có dữ liệu cho Điểm lái và bảo trì dự đoán.

**Giao diện:** `ui: false`
**Phủ:** FR-52 (thu Sự kiện lái), FR-55 (tốc độ giới hạn theo Loại xe); AD-11, AD-18
**Phụ thuộc:** 3.6, 4.11

**Acceptance Criteria:**

**Given** bản tin có mảng `events` (`hard_brake`, `hard_accel`, `fall`) kèm thời điểm và vị trí
**When** Xe đang có Chuyến
**Then** mỗi sự kiện lưu một dòng `driving_event` gắn Chuyến, đúng loại, thời điểm, vị trí; sự kiện trùng (cùng loại, cùng `ts`) không lưu hai lần; sự kiện đổ xe khi đang đỗ vẫn được lưu gắn Xe (phục vụ FR-44, FR-49)

**Given** tốc độ trong bản tin vượt giới hạn của Loại xe lấy từ cấu hình
**When** tốc độ vượt rồi xuống lại dưới giới hạn
**Then** tính đúng một Sự kiện lái `overspeed`, giới hạn đã dùng chép lên sự kiện

**Given** kịch bản Trình giả lập gài 2 lần phanh gấp và 1 lần tăng tốc gấp
**When** Chuyến chạy xong
**Then** CSDL có đúng 3 Sự kiện lái đúng loại và thời điểm

#### Phần 10.5: Điểm lái ở màn kết thúc Chuyến và lịch sử

Là Người thuê,
tôi muốn thấy Điểm lái kèm từng Sự kiện lái trên lộ trình,
để biết vì sao bị trừ điểm và tự điều chỉnh cách lái.

**Giao diện:** `ui: true`
**Phủ:** FR-52 (tính điểm, hiển thị cho người thuê), FR-55 (kiểm chứng trọng số: Chuyến mới 90, cũ giữ 92); UC16, UC18; màn NT-15, NT-17; AD-18
**Phụ thuộc:** 10.4, 6.6

**Acceptance Criteria:**

**Given** Chuyến kết thúc trong callback xác nhận khóa
**When** tính Điểm lái
**Then** Điểm lái = max(0, 100 − 8 × phanh gấp − 5 × tăng tốc gấp − 10 × quá tốc độ − 20 × đổ xe) với trọng số chép từ cấu hình lên `trip.score_weights`; Chuyến gài 2 phanh gấp và 1 tăng tốc gấp được 79 điểm, Chuyến không có Sự kiện lái được 100, Chuyến 1 phanh gấp được 92
**And** Điểm lái không làm đổi Cước

**Given** đổi trọng số phanh gấp từ 8 lên 10 ở màn Cấu hình
**When** một Chuyến mới có 1 lần phanh gấp kết thúc
**Then** Chuyến mới được 90 điểm, Chuyến cũ vẫn 92

**Given** màn Kết thúc chuyến và Chi tiết chuyến của Người thuê
**When** mở
**Then** hiện Điểm lái và danh sách Sự kiện lái (loại, thời điểm), mỗi sự kiện đánh dấu trên lộ trình; Chuyến 79 điểm liệt kê đúng 3 sự kiện

**Given** hai màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` kết thúc chuyến, `mockups/app-desktop.html` chi tiết chuyến) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 10.6: Điểm lái trong hồ sơ người thuê và quyền xem

Là Quản trị viên,
tôi muốn xem Điểm lái trung bình 10 Chuyến gần nhất của một Người thuê và Sự kiện lái trong chi tiết Chuyến,
để tham khảo khi cân nhắc Khóa tài khoản thủ công.

**Giao diện:** `ui: true`
**Phủ:** FR-52 (phía nhân viên, quyền xem), FR-53 (Sự kiện lái và Điểm lái trong chi tiết Chuyến), FR-31; màn QT-12, QT-14; AD-16
**Phụ thuộc:** 10.5, 5.11

**Acceptance Criteria:**

**Given** Hồ sơ người thuê
**When** Nhân viên vận hành hoặc Quản trị viên mở
**Then** hiện Điểm lái trung bình 10 Chuyến gần nhất khớp tính tay; Chi tiết chuyến bên quản trị hiện Điểm lái và Sự kiện lái trên lộ trình

**Given** Người thuê A gọi API xem Điểm lái hoặc Sự kiện lái của Chuyến thuộc Người thuê B
**When** đổi ID trong API
**Then** bị từ chối 403
**And** hệ thống không tự Khóa tài khoản theo Điểm lái

**Given** các khối đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 11: Học máy trên dữ liệu giả lập

Năm mô hình học máy chạy theo lịch trên dữ liệu Trình giả lập sinh ra: quãng đường còn đi được, phát hiện bất thường, Nguy cơ hỏng, dự báo lượt thuê, Nhóm hành vi. Mỗi mô hình có script đánh giá chạy một lệnh, seed cố định, thắng mốc đơn giản (SM-C2). Kết quả hiển thị là bảng; màn chỉ đọc lần chạy mới nhất. Màn: QT-08, NT-02, NT-05.

### Story 11.1: Dữ liệu lịch sử và khung học máy

*Gộp từ story 11.1 (Dữ liệu lịch sử cho học máy: hao mòn Xe và ba kiểu Người thuê), 11.2 (Khung học máy: lần chạy, lịch và script đánh giá) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: false`
**Phủ (cộng dồn):** dữ liệu cho FR-43, FR-44, FR-45, FR-49, FR-51, FR-52; PRD §6 (Dữ liệu); addendum (Trình giả lập); AD-30 · AD-22, AD-23 (job ML); NFR-21, NFR-22 (hạ tầng đo)
**Phụ thuộc (sau khi gộp):** 1.2, 5.9, 7.1, 10.4

#### Phần 11.1: Dữ liệu lịch sử cho học máy: hao mòn Xe và ba kiểu Người thuê

Là người làm đồ án,
tôi muốn sinh vài nghìn Chuyến lịch sử có hao mòn Xe, Sự kiện lái và ba kiểu Người thuê gài sẵn,
để các mô hình có dữ liệu học và kiểm chứng FR-49, FR-51.

**Giao diện:** `ui: false`
**Phủ:** dữ liệu cho FR-43, FR-44, FR-45, FR-49, FR-51, FR-52; PRD §6 (Dữ liệu); addendum (Trình giả lập); AD-30
**Phụ thuộc:** 5.9, 10.4, 7.2

**Acceptance Criteria:**

**Given** lệnh `seed-history` mở rộng từ story 5.9
**When** chạy với hồ sơ học máy
**Then** sinh vài nghìn Chuyến qua service miền với đồng hồ giả, có Sự kiện lái theo kịch bản, hao pin theo quãng đường cho Xe điện, và Báo hỏng phát sinh với khả năng tăng theo km và số Sự kiện lái (kể cả đổ xe) kể từ lần bảo trì gần nhất
**And** có 3 kiểu Người thuê gài sẵn (đi liên cơ sở giờ cao điểm, đi ngắn trong khuôn viên, dùng cuối tuần), mỗi kiểu ≥ 20 người, ai cũng có ≥ 3 Chuyến trong 30 ngày; có thêm một kiểu chỉ 3 người để kiểm nhóm "Khác"

**Given** seed cố định
**When** chạy lại
**Then** ra cùng dữ liệu; luật sinh dữ liệu ghi vào `docs/` để đưa vào báo cáo (rủi ro "mô hình học lại đúng luật gài sẵn")

#### Phần 11.2: Khung học máy: lần chạy, lịch và script đánh giá

Là người làm đồ án,
tôi muốn mọi lần huấn luyện và chấm ghi lại tham số, seed, chỉ số và tệp mô hình,
để số trên màn và số trong báo cáo lấy từ cùng một lần chạy.

**Giao diện:** `ui: false`
**Phủ:** AD-22, AD-23 (job ML); NFR-21, NFR-22 (hạ tầng đo)
**Phụ thuộc:** 11.1, 1.2

**Acceptance Criteria:**

**Given** bảng `model_run` (mô hình, thời điểm, tham số, seed, chỉ số, `run_id`) và volume `models/<mô hình>/<run_id>.joblib`
**When** một job huấn luyện chạy trong `ProcessPoolExecutor`
**Then** vòng asyncio của `api` không bị chặn (một request `/health` trong lúc huấn luyện trả trong 200 ms), lần chạy được ghi kèm chỉ số

**Given** `jobs/registry.py`
**When** đăng ký các job `ml.range.train`, `ml.anomaly.train`, `ml.risk.run`, `ml.forecast.run` (hằng ngày) và `ml.cluster.run` (hằng tuần)
**Then** job có `max_instances=1`, `coalesce=True`, chạy lại cùng chu kỳ không sinh dữ liệu đôi (upsert theo `run_id`)
**And** `uv run python -m app.ml.eval <mô hình>` in bảng kết quả kèm mốc đơn giản, seed cố định

### Story 11.3: Dự đoán quãng đường còn đi được và phát hiện bất thường

*Gộp từ story 11.3 (Dự đoán quãng đường còn đi được), 11.4 (Phát hiện bất thường bằng Isolation Forest) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-45, FR-07 (thay ước lượng tạm), FR-11 (nhắc pin), NFR-22 (sai số ≤ 20%); màn NT-02, NT-05 · FR-44, NFR-22 (≥ 8/10 tình huống); AD-10, AD-22
**Phụ thuộc (sau khi gộp):** 5.5, 10.1, 11.1

#### Phần 11.3: Dự đoán quãng đường còn đi được

Là Người thuê,
tôi muốn thấy quãng đường còn đi được của Xe điện và được nhắc khi pin không đủ tới điểm đến,
để không bị hết pin giữa đường.

**Giao diện:** `ui: true`
**Phủ:** FR-45, FR-07 (thay ước lượng tạm), FR-11 (nhắc pin), NFR-22 (sai số ≤ 20%); màn NT-02, NT-05
**Phụ thuộc:** 11.2, 10.2

**Acceptance Criteria:**

**Given** mô hình hồi quy học từ % pin và lịch sử hao pin của từng Xe điện (job `ml.range.train`)
**When** gọi bản đồ công khai và thẻ xe
**Then** quãng đường còn đi được lấy từ mô hình đã nạp sẵn trong bộ nhớ, thay ước lượng tạm của story 4.4; xe đạp thường không có số này

**Given** Người thuê chọn điểm đến xa hơn quãng đường còn đi được
**When** xem Cước ước tính
**Then** màn nhắc pin có thể không đủ tới điểm đến

**Given** script đánh giá so quãng đường dự đoán với quãng đường Xe giả lập đi được thực tế trên tập kiểm thử
**When** chạy
**Then** sai số trung bình ≤ 20%, bảng kết quả lưu `model_run`

**Given** thẻ xe và lời nhắc đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` thẻ xe, chọn điểm đến) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 11.4: Phát hiện bất thường bằng Isolation Forest

Là Nhân viên vận hành,
tôi muốn hệ thống tự phát hiện xe đổ, lộ trình lạ và hao pin bất thường,
để nhận Cảnh báo cả với sự cố mà ngưỡng cố định không bắt được.

**Giao diện:** `ui: false`
**Phủ:** FR-44, NFR-22 (≥ 8/10 tình huống); AD-10, AD-22
**Phụ thuộc:** 11.2, 5.6

**Acceptance Criteria:**

**Given** mô hình Isolation Forest huấn luyện hằng ngày trên dữ liệu Xe (góc nghiêng, lộ trình, hao pin với Xe điện)
**When** job `alerts.scan` chấm các Xe mỗi phút
**Then** bất thường sinh Cảnh báo kèm mức độ qua `fleet.open_alert()` với loại `fall`, `odd_route` hoặc `odd_battery_drain`, có khóa gộp như Cảnh báo theo ngưỡng và hiện trong cùng danh sách, cùng quy trình nhận việc

**Given** kịch bản Trình giả lập xe đổ (kể cả khi đang đỗ)
**When** chạy
**Then** Cảnh báo hiện trong ≤ 1 phút

**Given** bộ 10 tình huống bất thường giả lập (đổ xe, lộ trình lạ, hao pin bất thường)
**When** chạy script đánh giá
**Then** phát hiện đúng ≥ 8/10, bảng kết quả lưu `model_run`

### Story 11.5: Bảo trì dự đoán: danh sách Nguy cơ hỏng

Là Nhân viên vận hành đầu ca,
tôi muốn danh sách Xe xếp theo Nguy cơ hỏng trong 7 ngày kèm 1–3 yếu tố chính,
để kiểm tra trước những xe sắp hỏng.

**Giao diện:** `ui: true`
**Phủ:** FR-49, FR-25 (chuyển bảo trì từ danh sách); UC35; màn QT-08; AD-22; Deferred (cách tính yếu tố đóng góp)
**Phụ thuộc:** 5.3, 11.1 *(số cũ trước khi gộp: 11.2, 5.4)*

**Acceptance Criteria:**

**Given** mô hình phân loại "có Báo hỏng trong 7 ngày tới" với đặc trưng: km và số Chuyến từ lần ra bảo trì gần nhất, số phanh gấp, tăng tốc gấp, quá tốc độ, số lần đổ (gồm cả khi đỗ), lịch sử Báo hỏng, số ngày từ khi thêm Xe, tốc độ hao pin với Xe điện
**When** job `ml.risk.run` chạy hằng ngày hoặc Quản trị viên bấm "Chạy lại" (`POST /api/v1/staff/failure-risk/runs` trả `run_id` để theo dõi)
**Then** bảng `failure_risk` (D15) có đủ Xe, mỗi Xe có Nguy cơ hỏng và 1–3 yếu tố đóng góp (mã trùng tên đặc trưng); cách tính yếu tố được chọn và ghi vào memlog

**Given** màn Nguy cơ hỏng
**When** mở
**Then** danh sách xếp giảm dần, mỗi Xe có yếu tố đóng góp bằng chữ tiếng Việt; Xe giả lập chạy nhiều km và đổ nhiều nằm trong 10 Xe đầu và vẫn ở trạng thái sẵn sàng cho tới khi nhân viên bấm chuyển bảo trì; hệ thống không tự chuyển
**And** Nhân viên vận hành xem được, chỉ Quản trị viên bấm chạy lại được (token nhân viên gọi chạy lại trả 403)

**Given** tập kiểm thử giả lập
**When** chạy script đánh giá
**Then** trong 10 Xe Nguy cơ cao nhất có ≥ 5 Xe phát sinh Báo hỏng trong 7 ngày sau; kết quả cao hơn luật "kiểm tra sau mỗi N km" trên cùng tập; bảng ghi cả tỉ lệ nền

**Given** màn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (màn chỉ có spine, theo `mockups/sitemap.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 11.6: Dự báo lượt thuê theo Bãi xe và khung giờ

Là Quản trị viên,
tôi muốn dự báo lượt thuê 7 ngày tới theo Bãi xe và khung giờ kèm gợi ý thêm hoặc bớt Xe,
để chuẩn bị đủ xe trước cao điểm.

**Giao diện:** `ui: false`
**Phủ:** FR-43 (mô hình và gợi ý; hiển thị ở story 12.2), NFR-21 (MAPE ≤ 30%); AD-22; Deferred (thuật toán dự báo)
**Phụ thuộc:** 11.1 *(số cũ trước khi gộp: 11.2)*

**Acceptance Criteria:**

**Given** job `ml.forecast.run` hằng ngày
**When** chạy
**Then** bảng `demand_forecast` (D16) có lượt thuê dự báo theo Bãi xe và khung giờ cho 7 ngày tới; `GET /api/v1/staff/forecasts` trả dự báo và gợi ý: lượt dự báo lớn hơn số Xe đang đỗ thì "thêm xe", số Xe từ gấp đôi lượt dự báo trở lên thì "bớt xe"

**Given** tập kiểm thử giả lập
**When** chạy script đánh giá
**Then** MAPE ≤ 30% và tốt hơn mốc "cùng khung giờ tuần trước"; thuật toán chọn theo kết quả và ghi vào memlog

### Story 11.7: Phân cụm Nhóm hành vi Người thuê

Là Quản trị viên,
tôi muốn các Người thuê có cách đi giống nhau được gom thành nhóm có tên gợi ý,
để tham khảo khi đặt Bảng giá.

**Giao diện:** `ui: false`
**Phủ:** FR-51 (mô hình, tên, đổi tên, gộp "Khác"; biểu đồ ở story 12.5); UC43; AD-22
**Phụ thuộc:** 11.1 *(số cũ trước khi gộp: 11.2)*

**Acceptance Criteria:**

**Given** Người thuê có ≥ 3 Chuyến trong 30 ngày gần nhất
**When** job `ml.cluster.run` hằng tuần hoặc Quản trị viên bấm chạy lại (`POST /api/v1/staff/behavior-clusters/runs`)
**Then** K-means trên đặc trưng đã chuẩn hóa (tỉ lệ Chuyến giữa Cơ sở, quãng đường và thời gian trung bình, tỉ lệ giờ cao điểm, tỉ lệ cuối tuần, số ngày có Chuyến), số nhóm chọn theo silhouette; bảng `behavior_cluster`, `cluster_member` (D17) ghi tâm cụm và tên gợi ý từ luật trên tâm cụm

**Given** dữ liệu ba kiểu gài sẵn của story 11.1
**When** chạy lại
**Then** ba kiểu rơi vào ba nhóm khác nhau, mỗi nhóm chứa ≥ 80% Người thuê của kiểu tương ứng; tên gợi ý khớp đặc điểm kiểu đã gài
**And** `PATCH /api/v1/staff/behavior-clusters/<id>` đổi tên thì tên mới được lưu; API tổng hợp gộp nhóm dưới 5 người vào "Khác", không trả tên hay mã Người thuê; token Nhân viên vận hành gọi các API này trả 403

## Epic 12: Báo cáo thống kê

Nhân viên vận hành và Quản trị viên xem tab Vận hành có dự báo và khối "Trước cao điểm"; Quản trị viên xem tab Doanh thu, Nhóm hành vi và xuất Excel. Mỗi số có mốc so sánh hoặc ngưỡng và bấm được tới chỗ xử lý. Màn: QT-22 đến QT-26 và khối "Trước cao điểm" trên QT-01. Sau epic này demo được trọn hành trình của Thảo (UJ-5).

### Story 12.1: Tab Vận hành, dự báo và khối "Trước cao điểm"

*Gộp từ story 12.1 (Tab Vận hành), 12.2 (Dự báo trên tab Vận hành và khối "Trước cao điểm") theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-36 (phần vận hành), NFR-08, NFR-09 (API doanh thu 403 với nhân viên); UC40; màn QT-22, QT-23; UX-DR36, UX-DR39; EXPERIENCE.md K1, K8, K9, K10; AD-13 (định nghĩa ở `reports`) · FR-43 (hiển thị: biểu đồ dự báo cạnh dữ liệu thực, gợi ý), UX-DR34 (khối "Trước cao điểm"), UX-DR35 (dự báo trong panel bãi sẽ dùng lại); EXPERIENCE.md K4, K5, K6, K7
**Phụ thuộc (sau khi gộp):** 5.9, 7.1, 11.5, 11.6

#### Phần 12.1: Tab Vận hành

Là Nhân viên vận hành,
tôi muốn xem số Chuyến, giờ cao điểm, tỉ lệ sử dụng Xe, công suất Bãi xe và thời gian xử lý theo kỳ và Loại xe,
để biết đội xe chạy thế nào mà không thấy doanh thu.

**Giao diện:** `ui: true`
**Phủ:** FR-36 (phần vận hành), NFR-08, NFR-09 (API doanh thu 403 với nhân viên); UC40; màn QT-22, QT-23; UX-DR36, UX-DR39; EXPERIENCE.md K1, K8, K9, K10; AD-13 (định nghĩa ở `reports`)
**Phụ thuộc:** 5.9, 7.2

**Acceptance Criteria:**

**Given** `GET /api/v1/staff/reports/operations` lọc Cơ sở, Loại xe, kỳ
**When** chạy trên 1.000 Chuyến mẫu
**Then** số Chuyến, Chuyến theo giờ, giờ cao điểm, tỉ lệ sử dụng Xe (tổng phút có Chuyến ÷ tổng phút Xe không bảo trì, không mất kết nối), công suất Bãi xe (Xe đang đỗ ÷ sức chứa), K8, K9, K1 lúc cao điểm, K10 khớp số tính tay trên dữ liệu mẫu; lọc theo Loại xe thì số đổi đúng

**Given** màn Báo cáo thống kê với 1.000 Chuyến mẫu
**When** mở tab Vận hành
**Then** tải xong ≤ 3 giây (đo ở tab Network); biểu đồ Chuyến theo giờ có thực tế nét liền, cùng thứ tuần trước, dải cao điểm; bảng bãi; mọi biểu đồ có nhãn chuỗi và bảng số, không biểu đồ tròn hay đồng hồ kim
**And** Nhân viên vận hành chỉ thấy tab Vận hành; gọi `GET /api/v1/staff/reports/revenue` bằng token nhân viên trả 403

**Given** tab đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-reports.html` tab Vận hành) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 12.2: Dự báo trên tab Vận hành và khối "Trước cao điểm"

Là Nhân viên vận hành đầu ca,
tôi muốn thấy dự báo cao điểm kế tiếp và bãi nào cần thêm hay bớt xe ngay trên màn giám sát,
để điều xe trước khi bãi hết xe.

**Giao diện:** `ui: true`
**Phủ:** FR-43 (hiển thị: biểu đồ dự báo cạnh dữ liệu thực, gợi ý), UX-DR34 (khối "Trước cao điểm"), UX-DR35 (dự báo trong panel bãi sẽ dùng lại); EXPERIENCE.md K4, K5, K6, K7
**Phụ thuộc:** 12.1, 11.6, 11.5

**Acceptance Criteria:**

**Given** tab Vận hành
**When** mở
**Then** biểu đồ Chuyến theo giờ thêm đường dự báo nét đứt phủ cả giờ đã qua, đặt cạnh dữ liệu thực của tập kiểm thử; lưới dự báo 7 ngày theo bãi hiện gợi ý "thêm xe" hoặc "bớt xe" đúng luật của story 11.6

**Given** màn giám sát lúc đầu ca hoặc 30 phút trước một cao điểm
**When** mở
**Then** khối "Trước cao điểm" mở sẵn: giờ cao điểm kế tiếp và dự báo, các dòng K4 (dự báo so với xe sẵn sàng từng bãi), K5 (Xe điện dưới 20% và 20–30%), K7 (3 Xe đầu danh sách Nguy cơ hỏng chưa vào bảo trì), K6 (Xe nằm không ≥ 24 giờ); đã xem thì thu thành một dòng
**And** mỗi dòng bấm được tới danh sách cần xử lý

**Given** các khối đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-desktop.html` màn 1 khối "Trước cao điểm", `mockups/admin-reports.html` tab Vận hành) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 12.3: Tab Doanh thu và xuất Excel

*Gộp từ story 12.3 (Tab Doanh thu), 12.4 (Xuất báo cáo Chuyến và doanh thu ra Excel) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-36 (doanh thu theo ngày), NFR-08, NFR-09; UC41; màn QT-24; UX-DR37, UX-DR39; EXPERIENCE.md K11; AD-13 (doanh thu = Cước của Chuyến kết thúc trong kỳ trừ tiền hoàn ghi nhận trong kỳ) · FR-37; UC42; màn QT-26
**Phụ thuộc (sau khi gộp):** 8.4, 12.1

#### Phần 12.3: Tab Doanh thu

Là Quản trị viên,
tôi muốn xem doanh thu sau hoàn theo ngày và Loại xe, so với kỳ trước, cùng tỉ lệ hoàn tiền,
để kiểm soát dòng tiền.

**Giao diện:** `ui: true`
**Phủ:** FR-36 (doanh thu theo ngày), NFR-08, NFR-09; UC41; màn QT-24; UX-DR37, UX-DR39; EXPERIENCE.md K11; AD-13 (doanh thu = Cước của Chuyến kết thúc trong kỳ trừ tiền hoàn ghi nhận trong kỳ)
**Phụ thuộc:** 12.1, 8.5

**Acceptance Criteria:**

**Given** `GET /api/v1/staff/reports/revenue` (chỉ Quản trị viên)
**When** chọn kỳ và Loại xe
**Then** doanh thu sau hoàn theo ngày khớp số tính tay từ dữ liệu mẫu theo định nghĩa duy nhất ở `reports`; Nợ cước chưa trả vẫn tính là doanh thu

**Given** tab Doanh thu
**When** mở
**Then** có doanh thu sau hoàn so kỳ trước, K11 theo Loại xe, tỉ lệ hoàn tiền kèm số khiếu nại chờ, cột chồng theo ngày có đường tổng kỳ trước, bảng Loại xe; tải ≤ 3 giây với 1.000 Chuyến mẫu
**And** tab không hiện với Nhân viên vận hành

**Given** tab đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-reports.html` tab Doanh thu) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 12.4: Xuất báo cáo Chuyến và doanh thu ra Excel

Là Quản trị viên,
tôi muốn xuất Chuyến và doanh thu của một khoảng thời gian ra Excel,
để làm báo cáo cuối tháng.

**Giao diện:** `ui: true`
**Phủ:** FR-37; UC42; màn QT-26
**Phụ thuộc:** 12.3

**Acceptance Criteria:**

**Given** hộp thoại Xuất Excel trên tab Doanh thu
**When** chọn khoảng thời gian rồi bấm xuất
**Then** `GET /api/v1/staff/reports/revenue.xlsx` (openpyxl, chạy trong threadpool) trả tệp mở được bằng Excel, mỗi dòng một Chuyến, số dòng khớp số Chuyến trong khoảng đã chọn, có trang tổng doanh thu
**And** token Nhân viên vận hành gọi API trả 403

**Given** hộp thoại đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-reports.html` nút xuất Excel) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 12.5: Tab Nhóm hành vi

Là Quản trị viên,
tôi muốn biểu đồ số Người thuê, số Chuyến và doanh thu theo Nhóm hành vi,
để thấy nhóm nào ít người nhưng đi nhiều khi đặt giá cho học kỳ mới.

**Giao diện:** `ui: true`
**Phủ:** FR-51 (biểu đồ, lọc, đổi tên, ẩn với nhân viên, nhóm "Khác"); UC43; màn QT-25; UX-DR38, UX-DR39; EXPERIENCE.md K12
**Phụ thuộc:** 12.3, 11.7

**Acceptance Criteria:**

**Given** tab Nhóm hành vi (`GET /api/v1/staff/behavior-clusters`)
**When** mở
**Then** biểu đồ số Người thuê, số Chuyến, doanh thu theo nhóm, lọc theo loại Người thuê và Loại xe; số khớp tính tay; lọc theo Loại xe thì số đổi đúng; chỉ có số tổng hợp, không có tên hay mã Người thuê; nhóm dưới 5 người hiện là "Khác"
**And** nhóm có tỉ trọng Chuyến gấp đôi tỉ trọng người trở lên được đánh dấu; khối "Đọc nhanh" và nút "Mở bảng giá"; Quản trị viên đổi tên nhóm và bấm chạy lại ngay trên tab

**Given** đăng nhập Nhân viên vận hành
**When** mở Báo cáo thống kê
**Then** không thấy tab này

**Given** tab đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-reports.html` tab Nhóm hành vi) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 13: Giám sát 3D Cơ sở N và mô hình xe

Nhân viên vận hành bật cảnh 3D Cơ sở N, thấy Xe di chuyển theo thời gian thực, bấm Xe hoặc Bãi xe để thao tác; ba mô hình xe dựng bằng code, sinh lúc build ra GLB, dùng chung cho cảnh giám sát, app người thuê và trang mở đầu. Bản đồ 2D luôn là phương án chính (SM-C3): epic này không lấy thời gian của luồng chính. Từ 13/12/2026 cảnh gồm cả khu ký túc xá Green Living Hub, dùng chung mô hình ký túc xá (14.9) và xe nâng cấp (14.10) với trang mở đầu. Màn: 3D-01 đến 3D-04.

### Story 13.1: Đường ống sinh mô hình 3D lúc build

Là người làm đồ án,
tôi muốn mọi mô hình 3D sinh bằng script Node ra GLB nén, dùng cùng phép quy đổi tọa độ với bản đồ,
để trình duyệt chỉ tải tệp nhẹ và cảnh 3D khớp vị trí thật.

**Giao diện:** `ui: false`
**Phủ:** AD-27, AD-28 (mô hình sinh lúc build); NFR-23 (tải ≤ 5 giây)
**Phụ thuộc:** 1.9

**Acceptance Criteria:**

**Given** `tools/models/` (workspace npm) dùng LatheGeometry, ExtrudeGeometry có vát, TubeGeometry, manifold-3d và @gltf-transform (meshopt)
**When** chạy `npm run build:models`
**Then** sinh GLB vào `web/public/models/`, mỗi tệp có báo cáo số tam giác, kích thước; script import đúng `web/src/three/geo.ts`, không chép lại công thức
**And** `web/src/three/models.ts` nạp GLB có giải nén meshopt; kiểm thử nạp một GLB mẫu trong trình duyệt không lỗi

### Story 13.2: Mô hình scooter điện N-05

Là Người thuê và nhân viên,
tôi muốn chiếc scooter điện 3D trông như xe thật của dịch vụ,
để thẻ xe, cảnh giám sát và trang mở đầu có cùng một chiếc xe chất lượng cao.

**Giao diện:** `ui: true`
**Phủ:** UX-DR32 (scooter điện mức chi tiết cao + bản rút gọn), UX-DR33; DESIGN.md (sơn teal UEH)
**Phụ thuộc:** 13.1

**Acceptance Criteria:**

**Given** script mô hình scooter điện
**When** build
**Then** GLB có thân sơn `{colors.vehicle-teal}`, hộp pin có nhãn QR đọc được khi máy đẩy sát, chữ UEH, dải đèn đổi từ đỏ sang bạc hà, khóa bánh nhấc và hạ được (nút hoạt cảnh có tên), ghi đông đủ tay nắm, cần phanh, tay ga, giá kẹp điện thoại; vát cạnh, vật liệu có vân, không trông low-poly
**And** có bản rút gọn cho xe ở xa với số tam giác đủ nhỏ để cảnh 50 Xe đạt ≥ 30 FPS

**Given** trang xem mô hình trong studio ánh sáng có hướng, bóng mềm
**When** xoay quanh xe
**Then** phản chiếu sơn đúng, chữ và QR nét ở cự ly gần nhất mà máy quay chạm tới

**Given** mô hình đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/storyboard.html` bảng mô hình, `mockups/3d/scene-830.png`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 13.3: Mô hình xe đạp điện và xe đạp

Là nhân viên và Khách,
tôi muốn hai Loại xe còn lại có mô hình riêng nhận ra ngay,
để cảnh 3D và trang mở đầu cho thấy hệ thống có cả ba Loại xe.

**Giao diện:** `ui: true`
**Phủ:** UX-DR32 (xe đạp điện mức vừa, xe đạp mức vừa thấp, bản rút gọn), UX-DR33
**Phụ thuộc:** 13.2

**Acceptance Criteria:**

**Given** script mô hình xe đạp điện và xe đạp
**When** build
**Then** xe đạp điện có khung thấp, pin trên ống chéo, giỏ trước; xe đạp có khung kim cương, nan hoa và xích là texture; cả hai có bản rút gọn cho đàn xe
**And** mức chi tiết và vật liệu đồng đều với scooter điện khi đứng cạnh nhau

**Given** hai mô hình đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/storyboard.html` bảng mô hình) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 13.4: Mô hình Cơ sở N, bãi xe và Dock sạc

Là Nhân viên vận hành,
tôi muốn sân trường Cơ sở N dựng từ dữ liệu bản đồ thật với các bãi và Dock sạc,
để nhận ra ngay xe đang ở chỗ nào.

**Giao diện:** `ui: true`
**Phủ:** UX-DR32 (Cơ sở N dạng khối và dạng phẳng chung hình học; bãi xe, ô đỗ, khóa), UX-DR33; FR-46 (tòa nhà, Bãi xe, Dock sạc)
**Phụ thuộc:** 13.1, 3.1

**Acceptance Criteria:**

**Given** footprint OpenStreetMap của Cơ sở N và vị trí Bãi xe, Dock sạc từ CSDL nạp sẵn
**When** build mô hình campus
**Then** có mặt bắc giảng đường (băng cửa kính, lõi thang kính xanh), chữ UEH ở quảng trường, hai hồ, dải cây đại lộ Nguyễn Văn Linh, mái cam có pin mặt trời, cây cau, đèn đĩa, mái che bãi, vạch ô đỗ, Dock sạc; chi tiết cao dọc tuyến Giảng đường – Tòa N1, thấp phần còn lại
**And** có dạng phẳng và dạng khối cùng hình học (phục vụ nhịp 0 và 6 của trang mở đầu); vị trí Bãi xe trong cảnh lệch dưới 1 m so với `geoToScene` của tọa độ trong CSDL

**Given** mô hình đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-3d.html`, `mockups/storyboard.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 13.5: Cảnh 3D giám sát Cơ sở N gồm khu ký túc xá, panel xe, panel bãi và cảnh báo trong cảnh

*Gộp từ story 13.5 (Cảnh 3D giám sát với Xe thời gian thực), 13.6 (Panel xe, panel bãi và cảnh báo trong cảnh 3D) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** FR-46 (cảnh, Xe theo Loại xe, dữ liệu thời gian thực, chuyển qua lại 2D), NFR-23, NFR-07; UC26; màn 3D-01; UX-DR18 (`segmented-toggle`), UX-DR24 (không WebGL, đang tải), UX-DR26 (giảm chuyển động), UX-DR35 (thanh máy quay); AD-19, AD-28 · FR-46 (bấm Xe hoặc Bãi xe xem trạng thái và thao tác), FR-24, FR-25, FR-27 (cảnh báo trong cảnh); màn 3D-02, 3D-03, 3D-04; UX-DR14, UX-DR22, UX-DR26 (lối tương đương ngoài cảnh), UX-DR35
**Phụ thuộc (sau khi gộp):** 5.7, 12.1, 13.3, 13.4, 14.9, 14.10 (ngoại lệ thứ tự số: 14.9 và 14.10 dựng mô hình ký túc xá và xe dùng chung, nên làm trước 13.5 theo sprint-status)

**Bổ sung từ correct course 13/12/2026:**

- AC đầu của phần 13.5 áp lên cảnh gồm cả khu ký túc xá Green Living Hub và Bãi ký túc xá, dùng chung hình học của story 14.9 (không dựng bản thứ hai).
- Góc dựng sẵn của thanh máy quay là Toàn cảnh, Ký túc xá, Giảng đường, Tòa N1, Quảng trường.
- Xe đạp điện và xe đạp trong cảnh dùng mô hình nâng cấp của story 14.10; vẫn ≥ 30 FPS với 50 Xe.

#### Phần 13.5: Cảnh 3D giám sát với Xe thời gian thực

Là Nhân viên vận hành,
tôi muốn bật công tắc 3D trên màn giám sát và thấy 50 Xe di chuyển trong sân trường,
để theo dõi đội xe trực quan mà vẫn giữ bộ lọc và bảng nổi.

**Giao diện:** `ui: true`
**Phủ:** FR-46 (cảnh, Xe theo Loại xe, dữ liệu thời gian thực, chuyển qua lại 2D), NFR-23, NFR-07; UC26; màn 3D-01; UX-DR18 (`segmented-toggle`), UX-DR24 (không WebGL, đang tải), UX-DR26 (giảm chuyển động), UX-DR35 (thanh máy quay); AD-19, AD-28
**Phụ thuộc:** 13.3, 13.4, 5.7

**Acceptance Criteria:**

**Given** màn giám sát với công tắc 2D/3D
**When** chuyển sang 3D
**Then** cảnh Cơ sở N (R3F 9, `WebGLRenderer`, SMAA, N8AO, DPR tối đa 1,5) tải xong ≤ 5 giây; trong lúc tải bảng nổi đã có dữ liệu và vùng cảnh hiện nền tĩnh; bộ lọc, Xe đang chọn và bảng nổi giữ nguyên khi đổi qua lại

**Given** 50 Xe từ Trình giả lập
**When** bản tin tới
**Then** Xe vẽ bằng `InstancedMesh` theo Loại xe với màu và dấu trạng thái như bản đồ 2D, vị trí nội suy giữa hai bản tin, đọc chung store vị trí với bản đồ 2D; Xe trong cảnh trễ ≤ 10 giây so với dữ liệu
**And** bật bộ đếm FPS trên laptop demo thấy ≥ 30 FPS với 50 Xe

**Given** thanh máy quay
**When** chọn góc dựng sẵn Toàn cảnh, Ký túc xá, Giảng đường, Tòa N1, Quảng trường hoặc dùng nút xoay, phóng to, thu nhỏ
**Then** máy quay chuyển tới góc đó; bật giảm chuyển động thì chuyển tức thì

**Given** máy không chạy được WebGL
**When** mở màn giám sát
**Then** công tắc 3D bị tắt kèm một câu giải thích; bản đồ 2D đủ chức năng

**Given** cảnh đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-3d.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 13.6: Panel xe, panel bãi và cảnh báo trong cảnh 3D

Là Nhân viên vận hành,
tôi muốn bấm một Xe trong cảnh 3D để khóa, bật còi hay chuyển bảo trì, và bấm bãi để xem tình hình bãi,
để xử lý ngay trong cảnh như hành trình của Hùng.

**Giao diện:** `ui: true`
**Phủ:** FR-46 (bấm Xe hoặc Bãi xe xem trạng thái và thao tác), FR-24, FR-25, FR-27 (cảnh báo trong cảnh); màn 3D-02, 3D-03, 3D-04; UX-DR14, UX-DR22, UX-DR26 (lối tương đương ngoài cảnh), UX-DR35
**Phụ thuộc:** 13.5, 12.2

**Acceptance Criteria:**

**Given** cảnh 3D
**When** bấm một Xe
**Then** panel xe mở với cùng nội dung và lệnh như bản 2D (story 5.3, 5.4), kể cả bước hỏi lại khi khóa Xe đang chạy; khóa Xe từ panel thì Xe đổi trạng thái trong cảnh khi Trình giả lập xác nhận

**Given** bấm ghim một Bãi xe
**When** panel bãi mở
**Then** có số đỗ trên sức chứa, số sẵn sàng và thời gian hết xe, dự báo cao điểm kế tiếp, danh sách Xe ở bãi; lối duy nhất ra ngoài là "Xem bảng bãi ở tab Vận hành"

**Given** một Cảnh báo mới
**When** đang ở chế độ 3D
**Then** Xe có cột sáng đỏ, vòng quầng và nhãn khối mực mã xe và việc; thông báo nổi hiện, bấm vào thì máy quay bay tới Xe (tức thì khi giảm chuyển động)
**And** mọi thao tác trong cảnh có lối tương đương trong bảng nổi hoặc danh sách (kiểm bằng bàn phím)

**Given** các panel và cảnh báo đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/admin-3d.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 13.7: Điểm nhấn 3D trong app người thuê

Là Người thuê,
tôi muốn thấy chiếc xe 3D trong thẻ xe, lúc mở khóa và lúc kết thúc chuyến,
để app có cảm giác cao cấp mà vẫn nhẹ trên điện thoại.

**Giao diện:** `ui: true`
**Phủ:** UX-DR11 (mô hình xe xoay chậm trong thẻ), UX-DR26 (giảm chuyển động), UX-DR24 (không WebGL); addendum (ba điểm nhấn 3D); AD-28 (một GLB dùng chung)
**Phụ thuộc:** 13.3, 4.14

**Acceptance Criteria:**

**Given** thẻ xe, màn Đang mở khóa và màn Kết thúc chuyến
**When** mở trên điện thoại 360 px
**Then** dùng đúng GLB của Loại xe tương ứng, xoay chậm trong thẻ, khóa bánh hạ khi mở khóa thành công; không làm chậm màn quá 2 giây so với bản ảnh tĩnh
**And** bật giảm chuyển động thì xe đứng yên; không có WebGL thì dùng ảnh tĩnh của xe

**Given** ba điểm nhấn đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html` thẻ xe, đang mở khóa, kết thúc chuyến) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 14: Trang mở đầu điện ảnh

Khách mở trang và đi theo một buổi sáng của Lan, sinh viên ở ký túc xá Green Living Hub: lấy scooter ở Bãi ký túc xá, qua cầu tới lớp; buổi chiều lấy xe đạp điện ra đường lớn, biết trước số tiền sang Cơ sở B; cảnh đổi sang thang thành phố, nơi xe đạp điện và xe đạp nối Cơ sở N với B và A. Trang kết ở bản đồ xe thật, nơi Khách đăng nhập để thuê.

Hai thang đo kể bằng hai cách khác nhau:
- thang đi bộ là cảnh đời thường dày vật thể, theo ảnh thật;
- thang thành phố là sa bàn tự phục vụ dựng bằng script, chọn sau các bản thử ở bước UX.

Mọi lời hứa trên trang phải trỏ được tới FR hoặc dữ liệu seed. Mọi mô hình dựng bằng script theo ảnh thật, không tải hay mua mô hình, không Blender, không Google 3D; mỗi story giao diện qua audit thẩm mỹ khắt khe, chụp cùng góc với ảnh thật để so. Thứ tự build xen kẽ với luồng chính (một đơn vị trang mở đầu, rồi một đơn vị luồng chính).

**Lịch sử (làm lại lần năm, correct course 13/12/2026):**
- 14.1 (spike WebGPU): đóng, không làm; trang mở đầu dùng `WebGLRenderer` (AD-28).
- 14.2–14.6: đã xong ở đợt E, F; giữ dưới đây làm lịch sử, mã và GLB là asset dùng lại (điện thoại, studio, mặt nổi A–B–N, rig máy quay, điện thoại nổi HTML).
- 14.7: đóng do thay thế; asset hạ cánh MapLibre dùng lại ở 14.15.
- 14.8 cũ và 4.3 (trang mở đầu bản tĩnh): gộp vào 14.16, giữ nguyên AC.
- Kịch bản bảy nhịp trên chuyến Giảng đường → Tòa N1 thay bằng kịch bản theo chương ở các story 14.9–14.16.

### Story 14.2: Mô hình điện thoại và nền studio

*Trạng thái: đã xong (đợt E, F), giữ làm lịch sử. Mã và GLB là asset dùng lại cho kịch bản mới.*

Là Khách,
tôi muốn chiếc điện thoại mở đầu phim trông như vật thật và chữ trên màn hình của nó nét khi máy đẩy sát,
để ngay nhịp đầu đã thấy đây là sản phẩm làm kỹ.

**Giao diện:** `ui: true`
**Phủ:** UX-DR32 (điện thoại mức cao nhất, nền studio), UX-DR33; DESIGN.md `phone-device`
**Phụ thuộc:** 14.1

**Acceptance Criteria:**

**Given** script mô hình điện thoại
**When** build
**Then** vỏ kim loại bo và vát cạnh, kính phản chiếu, cụm camera, nút bên; màn hình là texture vẽ ở độ phân giải gấp đôi và đổi được theo nhịp (bản đồ, quét QR, chuyến, khung chụp)
**And** nền studio là mặt cong xám ấm, nắng có hướng, bóng mềm; chữ trên màn hình đọc được khi máy đẩy vào 24 mm

**Given** mô hình và nền đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/storyboard.html` nhịp 0, `mockups/landing-desktop.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.3: Mặt nổi A–B–N, dải tuyến và chấm loại xe

*Trạng thái: đã xong (đợt E, F), giữ làm lịch sử. Mã và GLB là asset dùng lại cho kịch bản mới.*

Là Khách,
tôi muốn thấy ba Cơ sở trên một mặt bản đồ nổi và dải tuyến vẽ dần theo cuộn,
để hiểu xe đi được giữa các Cơ sở.

**Giao diện:** `ui: true`
**Phủ:** UX-DR32 (mặt nổi A–B–N, dải tuyến, chấm loại xe), UX-DR33
**Phụ thuộc:** 13.4

**Acceptance Criteria:**

**Given** trích xuất OSM dùng chung với nền PMTiles
**When** build
**Then** mặt nổi có lưới đường nổi nhẹ, kênh, ba Cơ sở nổi khối, chung hình học với bản đồ 2D; dải tuyến vẽ dần theo một tham số tiến độ; chấm tròn, tam giác, vuông luôn quay về phía máy quay
**And** đổi mức chi tiết và có sương xa khi máy kéo từ vài trăm mét lên vài km

**Given** các thành phần đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/storyboard.html` nhịp 5, 6) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.4: Máy quay điều khiển bằng cuộn và khung bảy nhịp

*Trạng thái: đã xong (đợt E, F), giữ làm lịch sử. Mã và GLB là asset dùng lại cho kịch bản mới.*

Là Khách,
tôi muốn cuộn trang để máy quay đi một mạch qua bảy nhịp, chậm lại ở mỗi nhịp đủ để đọc,
để xem như một đoạn phim mà vẫn tự chủ tốc độ.

**Giao diện:** `ui: true`
**Phủ:** UX-DR30 (cuộn điều khiển máy quay, nút "Xem bản đồ xe" ở mọi nhịp), UX-DR26 (giảm chuyển động nhảy thẳng tới nhịp); AD-28 (cặp `CatmullRomCurve3`, HTML đè)
**Phụ thuộc:** 14.2, 14.3

**Acceptance Criteria:**

**Given** cặp spline vị trí và điểm nhìn theo đường máy của bảng phân cảnh, đọc tiến độ cuộn 0–1
**When** cuộn
**Then** giữa hai nhịp máy đi nhanh, tới nhịp thì chậm và đứng yên đủ lâu để đọc; hình dùng tiến độ làm mượt, điều hướng và trợ năng dùng tiến độ chính xác; trang không chiếm quyền cuộn của trình duyệt; cuộn ngược thì chạy ngược về nhịp 0
**And** bộ đếm nhịp ("04 / 07 · Đang đi") và chữ trên cảnh là HTML đè, có màn mờ từ mép và quầng sáng, không có khung hay kính mờ

**Given** ở bất kỳ nhịp nào
**When** bấm "Xem bản đồ xe" trên thanh trên
**Then** máy chạy cùng cú tới nhịp 6

**Given** bật giảm chuyển động
**When** cuộn
**Then** máy nhảy thẳng tới từng nhịp theo vị trí cuộn, không trượt

**Given** khung máy quay đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/storyboard.html` đường máy nhìn từ trên xuống, bản thử khối xám đã duyệt `.working/landing/v4.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.5: Nhịp 0 tới 2b: mở trang, tìm xe, mở khóa, điểm đến

*Trạng thái: đã xong (đợt E, F), giữ làm lịch sử. Mã và GLB là asset dùng lại cho kịch bản mới.*

Là Khách,
tôi muốn đoạn đầu phim cho thấy bản đồ trong điện thoại chính là sân trường thật, xe còn đi được bao xa và một lần quét là mở được xe,
để hiểu cách thuê mà không cần đọc hướng dẫn.

**Giao diện:** `ui: true`
**Phủ:** UX-DR31 (nhịp 0, 1, 2a, 2b và cú chuyển 0 → 1, 1 → 2, 2 → 3), UX-DR25 (chữ nhịp 0 đã chốt, chữ đợt 2), FR-06 (lối "Xem bản đồ xe", "Đăng nhập")
**Phụ thuộc:** 14.4, 13.2

**Acceptance Criteria:**

**Given** nhịp 0
**When** mở trang
**Then** máy đứng yên tới khi cuộn rồi đẩy thẳng vào chấm sáng trên màn điện thoại (50 → 24 mm) đi xuyên mặt kính; chữ "Mở khóa từ 500đ", câu phụ, nhãn "Còn 26 xe ở Cơ sở N", nút "Xem bản đồ xe" và nút viền "Đăng nhập" đúng chữ đã chốt

**Given** cú chuyển 0 → 1
**When** cuộn
**Then** mép điện thoại trượt khỏi khung, bản đồ phẳng dựng lên thành Cơ sở N, chấm sáng thành chiếc N-05; bản đồ phẳng và campus 3D dùng chung hình học, chữ trên màn hình vẫn nét khi máy đẩy sát

**Given** nhịp 1, 2a, 2b
**When** cuộn qua
**Then** máy cẩu xuống ngang mắt 1,6 m với thẻ "24 km còn đi được · pin 82%"; dolly vào hộp pin đứng yên khi khung quét khớp QR, điện thoại bay vào không có tay; lùi nửa bước với thẻ "Ước tính tới Bãi tòa N1 · 3.500đ · 0,5 km · 2 phút" và nút "Bỏ qua, chọn sau"; chữ theo đợt 2 đã duyệt ở cổng 1

**Given** bốn nhịp đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/storyboard.html` nhịp 0–2b, `mockups/landing-desktop.html` nhịp 0) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.6: Nhịp 3 và 4: đang đi và trả xe

*Trạng thái: đã xong (đợt E, F), giữ làm lịch sử. Mã và GLB là asset dùng lại cho kịch bản mới.*

Là Khách,
tôi muốn thấy từ ghi đông rằng tiền tăng theo quãng đường và dừng lại khi xe khóa ở bãi,
để tin rằng giá minh bạch.

**Giao diện:** `ui: true`
**Phủ:** UX-DR31 (nhịp 3, 4 và cú chuyển 3 → 4), UX-DR25 (chữ nhịp 3 đã chốt)
**Phụ thuộc:** 14.5

**Acceptance Criteria:**

**Given** nhịp 3
**When** cuộn qua
**Then** góc nhìn từ ghi đông 24 mm cao 1,1 m, lắc rất nhẹ; điện thoại trên giá kẹp hiện màn chuyến; số "2.900đ · 01:12 · 0,3 km" đếm theo cuộn; xe có trần tốc độ và giảm rung nên cuộn mạnh xe vẫn không nhanh hơn xe thật; chữ "Đi tới đâu biết tiền tới đó" và câu phụ về GPS

**Given** nhịp 4
**When** cuộn qua
**Then** máy nhấc khỏi ghi đông, vòng ra sau lưng xe, dừng ở góc cao khoảng 4 m (nhịp đứng yên lâu nhất); ô đỗ sáng bạc hà khi xe đỗ ngay ngắn, khung chụp bốn góc; chữ "Trả ở bãi nào cũng được" và thẻ "Cước chốt 3.500đ · 0,5 km theo đường app vẽ · 2 phút tính thật · Điểm lái 92"

**Given** hai nhịp đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/storyboard.html` nhịp 3, 4, `mockups/landing-desktop.html` nhịp 3) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.7: Nhịp 5a tới 6: toàn cảnh, ba loại xe và hạ cánh vào bản đồ thật

*Trạng thái: đóng do thay thế (correct course 13/12/2026). Kịch bản mới thay nhịp 5a, 5b, 6; lớp MapLibre hạ cánh (`landingView.ts` và test so điểm ảnh), `LandingMap.tsx`, thẻ xe dùng chung, `routes-abn.json`, `relief-abn.glb` giữ làm asset cho story 14.15.*

Là Khách,
tôi muốn phim kết ở bản đồ xe thật bấm được, thấy bãi nào còn xe và giá ba loại xe,
để đăng nhập thuê xe ngay tại đó.

**Giao diện:** `ui: true`
**Phủ:** UX-DR31 (nhịp 5a, 5b, 6 và cú chuyển 4 → 5, 5 → 6; khung cuối trùng lớp MapLibre), FR-06 (bản đồ xe và Bảng giá cho Khách ở nhịp 6); AD-27
**Phụ thuộc:** 14.6, 4.4

**Acceptance Criteria:**

**Given** nhịp 5a và 5b
**When** cuộn qua
**Then** máy cẩu thẳng lên trên Cơ sở N, quay dần về hướng bắc, một xe đạp điện rời bãi ra cổng với nhãn "Đi cơ sở B"; rồi bám dải tuyến xe đạp điện kéo lùi tới tầm thành phố với chữ "Đi xe sang tận cơ sở B" và nhãn ba Loại xe theo chữ đợt 2

**Given** nhịp 6
**When** cuộn tới 100%
**Then** máy chúc tới thẳng đứng, khối nhà lún thành mặt phẳng, chuyển sang chiếu song song rồi dừng; khung cuối trùng từng điểm với lớp MapLibre bấm được (sai lệch dưới vài pixel ở 1440); bảng "Bãi nào còn xe" lấy số thật từ `GET /api/v1/public/map`, bảng giá "giá ví dụ" ba Loại xe và nút "Đăng nhập để thuê xe"
**And** bấm chấm xe ở nhịp 6 mở thẻ xe như bản đồ của app

**Given** ba nhịp đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/storyboard.html` nhịp 5a–6, `mockups/landing-desktop.html` nhịp 6) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.9: Mô hình ký túc xá Green Living Hub, rạch, cầu và đường nội bộ

Là Khách và Nhân viên vận hành,
tôi muốn ký túc xá và đường qua cầu trong cảnh 3D giống khuôn viên thật,
để nhận ra ngay đây là ký túc xá của trường và chiếc xe đang ở đâu.

**Giao diện:** `ui: true`
**Phủ:** UX-DR32, UX-DR33; FR-46 (tòa nhà, Bãi xe trong khuôn viên mở rộng); AD-27, AD-28
**Phụ thuộc:** 3.7, 13.4

**Acceptance Criteria:**

**Given** ảnh mặt tiền (`ux-designs/ux-ueh-escooter-sharing-2026-11-04/imports/photos/ueh-n-ktx-mat-tien-01.jpg`, `ueh-n-ktx-hoang-hon-01.png`), ảnh UEH ngày 5/6/2026 và ảnh vệ tinh Esri z19 trong `research/technical-ktx-green-living-hub-va-canh-lien-co-so-2026-12-13/imports/photos`
**When** chuẩn bị dựng
**Then** cắt phóng to ảnh (gấp 3), liệt kê từng chi tiết thấy trong ảnh, và người làm đồ án xác nhận bản liệt kê trước khi viết mã mô hình

**Given** bản liệt kê đã xác nhận
**When** build mô hình bằng script trong `tools/models`
**Then** khối nhà đúng các số sau:
- 1 trệt 7 tầng, khối gấp bậc bao ngoài khoảng 85 × 85 m, cánh sâu 18–20 m;
- tầng trệt kính và đá tối; ô cửa vuông khung trắng xen mảng ốp xám nhạt; ban công hoa giấy; cánh có cửa kính liền dải và lan can kính;
- chữ UEH teal trên mái khối giữa; mái hồng đất phủ pin mặt trời có tum thang.

**And** quanh nhà có:
- gò cỏ với bảng tên "UEH University | hub Green Living", bậc ngồi gỗ, hàng đèn đường đôi;
- rạch có mặt nước, cầu nhỏ, đường nội bộ nối nút giao trước N1;
- Bãi ký túc xá lệch dưới 1 m so với `geoToScene` của tọa độ trong CSDL.

**And** chất lượng soát như sau:
- xem trong cảnh R3F có nắng, bóng và AO, không xem trong studio;
- chụp lại cùng góc với ảnh mẫu để so;
- mức chi tiết đều với Cơ sở N.

**And** dùng chung một hình học cho trang mở đầu và cảnh giám sát 3D, không dựng bản thứ hai; nằm trong ngân sách chương của story 14.11

**Given** mô hình đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md (kịch bản mới, bmad-ux tháng 12/2026), ảnh thật và bản thử đã chốt ở bước UX, chụp cùng góc với ảnh thật để so, và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.10: Nâng cấp mô hình xe đạp điện kiểu Việt Nam và xe đạp

Là Khách, Người thuê và nhân viên,
tôi muốn xe đạp điện và xe đạp trông như xe thật của đội xe, đứng cạnh scooter N-05 không bị thô,
để thấy hệ thống có đủ ba loại xe làm kỹ như nhau.

**Giao diện:** `ui: true`
**Phủ:** UX-DR32 (xe đạp điện, xe đạp, bản rút gọn), UX-DR33; AD-28 (một GLB dùng chung); NFR-23
**Phụ thuộc:** 13.3

**Acceptance Criteria:**

**Given** ảnh xe đạp điện kiểu Việt Nam và xe đạp thật (ảnh chụp hoặc ảnh sản phẩm, cắt phóng to, liệt kê chi tiết và người làm đồ án xác nhận trước khi viết mã)
**When** dựng bằng script trong `tools/models` (không tải, không mua mô hình)
**Then** hai mô hình có các chi tiết sau:
- xe đạp điện: gầm thấp như xe máy, có bàn đạp, ốp nhựa thân, giỏ trước, đèn pha, gương, yên và baga sau, motor ở moay-ơ sau;
- xe đạp: chắn bùn, giỏ, yên, màu đội xe;
- cả hai gắn phụ kiện chia sẻ (nhãn QR, khóa bánh có nút hoạt cảnh tên cố định, dải đèn trên xe đạp điện).

**And** đặt cạnh N-05 ở cự ly 2–8 m thì mức chi tiết và vật liệu đồng đều; có bản vừa và bản rút gọn; thay `ebike*.glb`, `bike*.glb` dùng chung cho trang mở đầu, thẻ xe và giám sát 3D
**And** audit thẩm mỹ chụp hai xe cùng góc với ảnh mẫu và đặt cạnh N-05 trong cảnh có ánh sáng; cảnh giám sát 50 xe vẫn ≥ 30 FPS trên laptop demo

**Given** hai mô hình đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md (kịch bản mới, bmad-ux tháng 12/2026), ảnh thật và bản thử đã chốt ở bước UX, chụp cùng góc với ảnh thật để so, và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.11: Nền kỹ thuật cho cảnh dày: ánh sáng, vật thể lặp, chuyển động nền và tải theo chương

Là Khách,
tôi muốn mỗi cảnh có nhiều vật thể và chuyển động mà trang vẫn mở nhanh,
để cảnh trông như nơi có người sống chứ không phải mô hình trưng bày.

**Giao diện:** `ui: true`
**Phủ:** UX-DR33; AD-28 (ánh sáng nướng bằng script, ngân sách theo chương); NFR-01 (trang chạy trên điện thoại)
**Phụ thuộc:** 13.1; kết quả bản thử ở bước `bmad-ux`

**Acceptance Criteria:**

**Given** kỹ thuật đã chọn ở bản thử (ánh sáng nướng lúc build hoặc ánh sáng thời gian thực có AO; vật thể lặp; hệ hạt lá; xe và xe buýt nội bộ chạy theo làn)
**When** chạy cảnh mẫu Cơ sở N cùng ký túc xá
**Then** bước nướng, nếu có, viết bằng script trong `tools/models` (không Blender), chạy bằng một lệnh và cho kết quả tất định; cây, ghế, đèn, xe đỗ dùng `InstancedMesh`; chuyển động nền tắt khi bật giảm chuyển động
**And** ngân sách theo chương: lượt tải đầu ≤ 4 MiB, chương sau tải nền trước khi máy quay tới; `verify` thoát 1 khi vượt
**And** đo và ghi thời gian tải, FPS trên laptop demo và một điện thoại tầm trung

**Given** cảnh mẫu đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md (kịch bản mới, bmad-ux tháng 12/2026), ảnh thật và bản thử đã chốt ở bước UX, chụp cùng góc với ảnh thật để so, và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.12: Máy quay theo chương và khung kịch bản mới

Là Khách,
tôi muốn cuộn trang để đi qua từng chương, mở link vào thẳng một chương, và cuộn ngược thì phim chạy ngược,
để tự chủ tốc độ mà không lạc.

**Giao diện:** `ui: true`
**Phủ:** UX-DR30 (sửa), UX-DR26; AD-28 (máy quay cặp spline)
**Phụ thuộc:** 14.11

**Acceptance Criteria:**

**Given** kịch bản phân cảnh mới trong EXPERIENCE.md (bmad-ux tháng 12/2026)
**When** cuộn
**Then** máy quay chạy theo đúng kịch bản:
- thanh cuộn gốc giữ chương hiện tại và URL theo chương; mở link có mốc chương thì vào thẳng chương đó;
- máy quay đọc một tiến độ làm mượt riêng; tới chương thì chậm lại và đứng đủ lâu để đọc;
- cuộn ngược thì chạy ngược;
- khổ dọc có điểm đặt máy riêng cho từng chương.

**And** "Xem bản đồ xe" ở mọi chương chạy tới chương cuối; bật giảm chuyển động thì nhảy thẳng tới chương
**And** cú chuyển từ thang đi bộ sang thang thành phố theo đúng cách bmad-ux đã chốt, không có khung trắng hay cảnh nhảy
**And** các mốc tiến độ gom về một chỗ (`story.ts` hoặc tương đương) có test, không rải ở nhiều tệp (deferred đợt F)

**Given** khung máy quay đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md (kịch bản mới, bmad-ux tháng 12/2026), ảnh thật và bản thử đã chốt ở bước UX, chụp cùng góc với ảnh thật để so, và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.13: Chương ký túc xá: buổi sáng ở Green Living Hub, tìm xe và mở khóa

Là Khách,
tôi muốn đoạn đầu phim cho thấy xe đứng ngay trước cửa ký túc xá và một lần quét là đi được,
để hiểu dịch vụ giải quyết đúng quãng đường tôi đi mỗi sáng.

**Giao diện:** `ui: true`
**Phủ:** UX-DR31 (viết lại), UX-DR25; FR-06 (lối "Xem bản đồ xe", "Đăng nhập"); minh họa FR-07, FR-09, FR-10
**Phụ thuộc:** 14.9, 14.10, 14.12

**Acceptance Criteria:**

**Given** các chương mở trang, Bãi ký túc xá và mở khóa theo kịch bản mới
**When** cuộn qua
**Then** nội dung từng chương như sau:
- cảnh có ký túc xá dựng theo ảnh thật, buổi sáng;
- Bãi ký túc xá mang số xe thật từ `GET /api/v1/public/map`, khớp bãi theo id; thẻ pin hiện trên từng xe; xe pin yếu mờ đi khi app ẩn nó;
- mở khóa bằng quét hoặc nhập mã, kèm điều kiện ví từ 10.000đ.

**And** chữ theo luật chữ trang mở đầu, qua `lint-copy.mjs`; người làm đồ án chọn chữ từ ít nhất 5 phương án cho mỗi tiêu đề
**And** không lời hứa nào thiếu chỗ dựa: Bãi ký túc xá có trong CSDL; giá lấy từ `/public/tariffs`, không viết cứng (deferred đợt F)

**Given** các chương đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md (kịch bản mới, bmad-ux tháng 12/2026), ảnh thật và bản thử đã chốt ở bước UX, chụp cùng góc với ảnh thật để so, và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.14: Chương qua cầu và tới lớp: đang đi, trả xe, tiền dừng

*Cổng a bmad-ux ngày 13/12/2026 bỏ chương giữa hai tiết (Bãi giảng đường → Bãi tòa N1): hai bãi thật chỉ cách nhau chừng 100 m, số 0,5 km cũ đo trên bản thử khối xám. Ý biết trước số tiền và Điểm lái chuyển sang chương 6 (story 14.15).*

Là Khách,
tôi muốn thấy tiền tăng theo đường suốt chuyến qua cầu và dừng khi xe khóa ở Bãi giảng đường,
để tin rằng giá minh bạch và đi xe thì kịp giờ.

**Giao diện:** `ui: true`
**Phủ:** UX-DR31 (viết lại), UX-DR25; minh họa FR-12, FR-13, FR-14, FR-47
**Phụ thuộc:** 14.13

**Acceptance Criteria:**

**Given** tuyến thật Bãi ký túc xá → Bãi giảng đường qua cầu (dữ liệu tuyến sinh trong `tools/models/data`)
**When** cuộn qua chương đang đi và chương tới lớp
**Then** chương đang đi diễn đúng chuyến thật:
- số tiền đếm theo hàm Cước của backend trên đúng quãng và thời gian của tuyến;
- máy nhìn từ ghi đông N-05 ở tầm mắt người lái, không thấy người lái (cổng b);
- xe có trần tốc độ, nên cuộn mạnh thì xe vẫn không nhanh hơn xe thật;
- dọc đường có vật thể và chuyển động theo story 14.11.

**And** chương tới lớp:
- trả xe ở Bãi giảng đường, khác bãi lấy xe; có ảnh trả xe; ô đỗ sáng khi xe dựng ngay ngắn; xe khóa thì tiền dừng;
- số chốt khớp chặng ký túc xá của UJ-2 (PRD bản 13/12/2026): 0,3 km, cước 2 phút, 3.300đ;
- không có câu so thời gian đi bộ (bỏ ở cổng b, audit giọng 13/12/2026).

**Given** các chương đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md (kịch bản mới, bmad-ux tháng 12/2026), ảnh thật và bản thử đã chốt ở bước UX, chụp cùng góc với ảnh thật để so, và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.15: Chương thành phố: ba loại xe, đường sang cơ sở B, A và hạ cánh vào bản đồ thật

Là Khách,
tôi muốn thấy scooter ở lại trong khuôn viên còn xe đạp điện và xe đạp đưa tôi sang cơ sở khác, rồi kết ở bản đồ xe bấm được,
để biết hệ thống phục vụ cả chuyến liên cơ sở và thuê được ngay.

**Giao diện:** `ui: true`
**Phủ:** UX-DR31 (viết lại; khung cuối trùng lớp MapLibre), UX-DR32; FR-06 (bản đồ xe và Bảng giá cho Khách); minh họa FR-11, FR-14, FR-30, FR-48, FR-52; AD-27 (tự phục vụ)
**Phụ thuộc:** 14.12, 14.14; phần Khách của 4.4 (đã xong)

**Acceptance Criteria:**

**Given** sa bàn bản C người làm đồ án chọn ở cổng b ngày 13/12/2026 (nền bản đồ in kín mặt bàn, ba cơ sở nhô thành bệ, dải phố dọc tuyến; tự phục vụ, dựng bằng script)
**When** cuộn qua chương đổi thang và chương sang cơ sở B, A
**Then** chương thành phố cho thấy đủ các ý sau:
- scooter điện ở lại trong khuôn viên (vạch Vùng hoạt động thấy được);
- xe đạp điện N-12 rời Bãi quảng trường ra đường lớn, kèm ảnh đội mũ trước khi mở khóa (mũ dựng bằng script, không có mặt người);
- chọn Bãi cổng chính B thì tuyến gợi ý vẽ trước khi xe chạy, thẻ ước tính khớp UJ-2: 8,1 km, chừng 35 phút, 13.800đ; tới B thẻ chốt trừ đúng 13.800đ, Điểm lái 92/100 với một dấu phanh gấp trên tuyến (FR-11, FR-14, FR-52);
- thời gian N → B và B → A lấy từ `routes-abn.json`;
- Cơ sở A và B nhận ra được bằng hình khối và nhãn, không còn hộp xám không tên.

**And** chạy không cần mạng ngoài (AD-27); nhà trong nội thành không còn là hộp xám đùn từ bản đồ vector

**Given** chương cuối
**When** cuộn tới 100%
**Then** hạ cánh vào lớp MapLibre bấm được, dùng lại `landingView.ts`, lệch dưới khoảng 8 px ở 1440; bảng "bãi nào còn xe" có đủ 4 bãi Cơ sở N với số thật, giá ví dụ ba Loại xe và nút "Đăng nhập để thuê xe"; bấm chấm xe mở thẻ xe như app
**And** bảng có dòng chờ và dòng báo không lấy được số khi API công khai chậm hoặc lỗi (deferred đợt F)

**Given** các chương đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md (kịch bản mới, bmad-ux tháng 12/2026), ảnh thật và bản thử đã chốt ở bước UX, chụp cùng góc với ảnh thật để so, và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 14.16: Khổ dọc 390, đường lùi không WebGL, hiệu năng và phần cuộn thường

*Gộp từ story 14.8 cũ (Khổ dọc 390, đường lùi, hiệu năng và phần cuộn thường) và 4.3 (Trang mở đầu bản tĩnh) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ, áp lên kịch bản mới: "bảy nhịp", "nhịp 6" trong các phần gốc đọc là các chương của kịch bản mới và chương cuối.*

Là Khách trên điện thoại hoặc máy yếu,
tôi muốn trang vẫn đẹp và dùng được ở khổ dọc, khi không có WebGL hay khi bật giảm chuyển động,
để không ai bị bỏ lại ngoài cửa.

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** UX-DR27 (khổ 390 dọc), UX-DR30 (phần cuộn thường sau nhịp 6), UX-DR33 (đường lùi), UX-DR26; NFR-01 (trang chạy trên điện thoại) · FR-06 (lối vào); màn MĐ-01 (bản tĩnh); UX-DR9, UX-DR25 (chữ đã chốt nhịp 0, 3), UX-DR33 (đường lùi không WebGL); NFR-01
**Phụ thuộc (sau khi gộp):** 14.15

**Thêm từ correct course 13/12/2026:**

- trang tĩnh dự phòng có bảng bãi (4 bãi Cơ sở N) và giá sinh viên như chương cuối (deferred đợt F, B5);
- khổ dọc không thu nhỏ điện thoại nổi: màn app thành thẻ đáy, chữ từ 13 px; mỗi chương có điểm đặt máy dọc riêng để thẻ đáy không che chủ thể (cổng b bmad-ux 13/12/2026, UX-DR30);
- ghi tổng MB mỗi lượt xem để đối chiếu hạn mức tunnel ngrok (câu hỏi mở 7 của kiến trúc).

#### Phần 14.8 cũ: Khổ dọc 390, đường lùi, hiệu năng và phần cuộn thường

Là Khách trên điện thoại hoặc máy yếu,
tôi muốn trang mở đầu vẫn đẹp và dùng được ở khổ dọc, khi không có WebGL hay khi bật giảm chuyển động,
để không ai bị bỏ lại ngoài cửa.

**Giao diện:** `ui: true`
**Phủ:** UX-DR27 (khổ 390 dọc), UX-DR30 (phần cuộn thường sau nhịp 6), UX-DR33 (đường lùi), UX-DR26; NFR-01 (trang chạy trên điện thoại)
**Phụ thuộc:** 14.7, 4.3

**Acceptance Criteria:**

**Given** khổ 390 dọc
**When** cuộn qua bảy nhịp
**Then** chữ lên mép trên, điện thoại và thẻ xuống dưới, máy lùi cho chủ thể vừa khung theo ghi chú "Khung dọc 390" của từng nhịp; nhịp 2b và 4 không chật chữ; nhịp 6 là bản đồ nửa trên, bảng trượt từ đáy giữ bộ lọc, một dòng bảng giá và nút đăng nhập

**Given** tắt WebGL bằng công cụ của trình duyệt
**When** mở trang ở 1440 và 390
**Then** hiện trang bản tĩnh của story 4.3 đủ tiêu đề, câu phụ, nút, không tràn ngang

**Given** sau nhịp 6
**When** cuộn tiếp
**Then** trang cuộn thường: bảng giá chi tiết, câu hỏi thường gặp, chân trang ghi số liệu và hình chỉ để minh họa kèm nguồn ảnh (`imports/photos/credits.json`)
**And** shader được làm nóng bằng `compileAsync`, đo và ghi thời gian tải, FPS trên laptop demo và điện thoại tầm trung; tệp GLB và PMTiles đủ nhỏ để tải qua tunnel

**Given** các khổ và đường lùi đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/storyboard.html` ghi chú khung dọc 390, `mockups/landing-desktop.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

#### Phần 4.3: Trang mở đầu bản tĩnh

Là Khách,
tôi muốn một trang mở đầu nhẹ nói rõ dịch vụ là gì, giá từ bao nhiêu và dẫn vào bản đồ xe,
để vào được app ngay cả trước khi có cảnh 3D, và có sẵn đường lùi cho máy không chạy được WebGL.

**Giao diện:** `ui: true`
**Phủ:** FR-06 (lối vào); màn MĐ-01 (bản tĩnh); UX-DR9, UX-DR25 (chữ đã chốt nhịp 0, 3), UX-DR33 (đường lùi không WebGL)
**Phụ thuộc:** 1.8, 4.1

**Acceptance Criteria:**

**Given** Khách mở `/` ở khổ 1440 và 390
**When** trang tải
**Then** có thanh điều hướng viên thuốc (Cách thuê, Bản đồ xe, Bảng giá, Trợ giúp, Đăng ký, Đăng nhập là nút viền), tiêu đề "Mở khóa từ 500đ", câu phụ và nhãn bạc hà theo chữ đã chốt, nút chính "Xem bản đồ xe"
**And** đủ tiêu đề, câu phụ, nút của bảy nhịp ở dạng chữ trên nền tĩnh, bảng giá ghi "giá ví dụ", chân trang ghi số liệu và hình chỉ để minh họa; không tràn ngang ở cả hai khổ

**Given** nút "Xem bản đồ xe"
**When** bấm
**Then** mở bản đồ xe của app (phần chưa đăng nhập); "Đăng nhập", "Đăng ký" mở đúng màn của Epic 2

**Given** trang đã dựng xong trên bản chạy thật
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/landing-desktop.html`, `mockups/storyboard.html` ghi chú khung dọc 390) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

## Epic 15: Sẵn sàng bảo vệ, đủ 79 kiểm chứng

Người làm đồ án có bảng truy vết 79/79 yêu cầu có kiểm tra, số đo hiệu năng, bảng kết quả AI và học máy, kịch bản demo chạy trọn trên máy mới và trên điện thoại thật. Epic này không thêm tính năng; nó đo lại và sửa chỗ trượt.

### Story 15.1: Đo hiệu năng, kiểm trên điện thoại thật 360 px và toàn tiếng Việt

*Gộp từ story 15.1 (Đo hiệu năng theo các NFR), 15.2 (Kiểm trên điện thoại thật 360 px và toàn tiếng Việt) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: true`
**Phủ (cộng dồn):** NFR-03, NFR-07, NFR-08, NFR-18, NFR-23 · NFR-01, NFR-02, NFR-13
**Phụ thuộc (sau khi gộp):** 9.9, 12.5, 13.5, 14.16

#### Phần 15.1: Đo hiệu năng theo các NFR

Là người làm đồ án,
tôi muốn đo lại mọi mốc hiệu năng trên laptop demo với dữ liệu mẫu đầy đủ,
để có số liệu thật đưa vào báo cáo và biết chỗ nào cần sửa trước buổi bảo vệ.

**Giao diện:** `ui: false`
**Phủ:** NFR-03, NFR-07, NFR-08, NFR-18, NFR-23
**Phụ thuộc:** 14.8, 13.6, 12.5, 9.9

**Acceptance Criteria:**

**Given** hệ thống chạy bằng `docker compose up` với 50 Xe giả lập và 1.000 Chuyến mẫu
**When** chạy script đo
**Then** ghi bảng: thuê, trả ≤ 2 giây (không tính chờ xe và chờ AI); vị trí Xe trên bản đồ quản trị trễ ≤ 10 giây; dashboard ≤ 3 giây; chatbot ≤ 5 giây; ba loại chấm ảnh ≤ 10 giây; cảnh 3D ≥ 30 FPS với 50 Xe và tải ≤ 5 giây
**And** mốc nào trượt thì mở việc sửa và đo lại cho tới khi đạt; bảng lưu ở `docs/demo/`

#### Phần 15.2: Kiểm trên điện thoại thật 360 px và toàn tiếng Việt

Là người làm đồ án,
tôi muốn chạy lại toàn bộ app người thuê trên một điện thoại thật rộng 360 px qua HTTPS,
để chắc chắn không còn cuộn ngang, nút khó bấm hay chữ tiếng Anh.

**Giao diện:** `ui: true`
**Phủ:** NFR-01, NFR-02, NFR-13
**Phụ thuộc:** 15.1

**Acceptance Criteria:**

**Given** điện thoại thật rộng 360 px mở `PUBLIC_BASE_URL`
**When** đi hết 22 màn và 3 hộp thoại của app người thuê
**Then** không có thanh cuộn ngang, mọi nút bấm được (vùng chạm ≥ 44×44), không còn chữ tiếng Anh; `lint-copy.mjs` qua 0 lỗi trên toàn bộ chuỗi
**And** đếm số lần chạm từ mở app tới mở khóa: ≤ 3 với scooter điện và xe đạp, ≤ 4 với xe đạp điện; kết quả ghi vào `docs/demo/checklist.md`

**Given** toàn bộ app người thuê sau khi sửa các chỗ trượt
**When** giám đốc thẩm mỹ review
**Then** qua review của giám đốc thẩm mỹ: đối chiếu DESIGN.md, EXPERIENCE.md, mockup tương ứng (`mockups/app-flow.html`, `mockups/app-desktop.html`) và chuẩn sản phẩm chuyên nghiệp; sửa xong mới đóng

### Story 15.3: Bảng truy vết 79/79, kịch bản demo và bảng kết quả AI, học máy

*Gộp từ story 15.3 (Bảng truy vết 79/79 và kịch bản demo trên máy mới), 15.4 (Bảng kết quả AI và học máy cho báo cáo) theo cách 1 (correct course 13/12/2026). AC là hợp AC của các story gốc, giữ nguyên câu chữ; mỗi phần giữ dòng Phủ và Phụ thuộc gốc để truy vết.*

**Giao diện:** `ui: false`
**Phủ (cộng dồn):** AD-32, SM-1, SM-2, NFR-16, NFR-17; mọi FR và NFR · NFR-21, NFR-22, FR-43, FR-44, FR-45, FR-49, FR-50, FR-51, SM-4, SM-C2
**Phụ thuộc (sau khi gộp):** 15.1

#### Phần 15.3: Bảng truy vết 79/79 và kịch bản demo trên máy mới

Là người làm đồ án,
tôi muốn bảng truy vết báo đủ 79 yêu cầu có kiểm tra và một kịch bản demo chạy trọn trên máy mới,
để không bị trừ điểm vì một yêu cầu bị quên.

**Giao diện:** `ui: false`
**Phủ:** AD-32, SM-1, SM-2, NFR-16, NFR-17; mọi FR và NFR
**Phụ thuộc:** 15.2

**Acceptance Criteria:**

**Given** `scripts/trace.py`
**When** chạy
**Then** cả 79 yêu cầu đều có ít nhất một kiểm tra (pytest, Playwright, kịch bản Trình giả lập, script đánh giá hoặc dòng trong `docs/demo/checklist.md`), mã thoát 0; bảng xuất ra kèm trạng thái lần chạy gần nhất

**Given** một máy mới chỉ có Docker
**When** clone repo, chép `.env.example`, chạy `docker compose up` và làm theo `docs/demo/checklist.md`
**Then** hệ thống lên đủ, `/docs` mở được, luồng SM-2 (đăng ký → nạp tiền → thuê → kết thúc Chuyến → Ví bị trừ đúng Cước tính tay) chạy trọn mỗi Loại xe một lần không lỗi
**And** năm hành trình UJ-1 tới UJ-5 có kịch bản demo từng bước kèm kịch bản Trình giả lập cần bấm

#### Phần 15.4: Bảng kết quả AI và học máy cho báo cáo

Là người làm đồ án,
tôi muốn một lệnh xuất mọi bảng đánh giá AI và học máy từ cùng các lần chạy hiện trên màn,
để báo cáo đồ án có số liệu khớp với demo.

**Giao diện:** `ui: false`
**Phủ:** NFR-21, NFR-22, FR-43, FR-44, FR-45, FR-49, FR-50, FR-51, SM-4, SM-C2
**Phụ thuộc:** 15.3

**Acceptance Criteria:**

**Given** các `model_run` mới nhất
**When** chạy `uv run python -m app.ml.eval report`
**Then** xuất một tệp gồm: MAPE dự báo so với mốc tuần trước; độ đúng ba loại chấm ảnh trên 30 mẫu; phát hiện bất thường x/10; sai số quãng đường; top 10 Nguy cơ hỏng so với luật N km và tỉ lệ nền; phân loại khiếu nại trên 30 mẫu; độ khớp ba kiểu Nhóm hành vi; kèm seed, phiên bản prompt, model và luật sinh dữ liệu
**And** mọi chỉ số đạt ngưỡng của PRD; chỉ số nào trượt thì ghi rõ và mở việc sửa trước khi đóng story
