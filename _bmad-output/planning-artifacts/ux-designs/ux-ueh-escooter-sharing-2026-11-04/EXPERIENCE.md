---
name: Xe hai bánh UEH
title: "EXPERIENCE – Hệ thống chia sẻ xe hai bánh UEH"
status: final
created: 2026-11-04
updated: 2026-12-13
sources:
  - ../../prds/prd-ueh-escooter-sharing-2026-11-03/prd.md
  - ../../prds/prd-ueh-escooter-sharing-2026-11-03/addendum.md
  - .working/redo4/sitemap.md
  - ../../sprint-change-proposal-2026-12-13.md
  - ../../research/technical-ktx-green-living-hub-va-canh-lien-co-so-2026-12-13/research.md
---

# Xe hai bánh UEH: trải nghiệm

Tệp này ghi cách sản phẩm hoạt động: bề mặt, điều hướng, chữ, hành vi linh kiện, trạng thái, tương tác, trợ năng và các hành trình chính. Hình thức nằm ở `DESIGN.md`; token được gọi theo tên, ví dụ `{colors.mint}`. Chỉ ghi những gì còn hiệu lực sau lần làm lại thứ tư (từ 27/11/2026); riêng trang mở đầu theo lần làm lại thứ năm (từ 13/12/2026, thêm ký túc xá Green Living Hub). Lịch sử nằm ở `.memlog.md`. Mã FR, UC chỉ dùng trong tài liệu để truy vết, không bao giờ xuất hiện trên giao diện. Các điểm còn chờ người làm đồ án quyết định nằm ở `gate1-ux-open.md`.

## Foundation

**Một web app, bốn bề mặt.** Trang mở đầu là mặt ngoài của PWA: chưa đăng nhập thì người dùng thấy trang mở đầu, chạy được cả trên laptop lẫn điện thoại. Đăng nhập xong, hệ thống rẽ theo vai trò: Người thuê vào app người thuê, Nhân viên vận hành và Quản trị viên vào web quản trị. Mã QR in trên xe mở thẳng vào app. Bản đồ xe, thẻ xe và bảng giá của Khách là phần chưa đăng nhập của app người thuê (quyết định 27/11/2026).

| Bề mặt | Thiết bị chính | Ai dùng |
| --- | --- | --- |
| Trang mở đầu | Laptop 1440 và điện thoại 390 | Mọi người, chưa đăng nhập |
| App người thuê | Điện thoại từ 360px; có bản laptop | Khách (phần chưa đăng nhập), Người thuê |
| Web quản trị | Laptop từ 1366px | Nhân viên vận hành, Quản trị viên |
| Giám sát 3D Cơ sở N | Laptop, nằm trong web quản trị | Nhân viên vận hành, Quản trị viên |

**Stack đã chốt (05/11/2026).** Vite và React; Tailwind v4 và shadcn/ui cho linh kiện; CSS và thư viện Motion cho chuyển động; three.js với React Three Fiber cho cảnh 3D. shadcn/ui là hệ linh kiện nền: hai spine chỉ ghi phần khác với hành vi gốc của nó. Toàn bộ giao diện là tiếng Việt.

**Công nghệ 3D: mới ở mức đề xuất.** `.working/redo4/research-3d.md` đề xuất thử WebGPURenderer với R3F 9 trên một cảnh trước, hậu kỳ bằng RenderPipeline của three (TRAA, GTAO hoặc SSGI, DOF), đường lùi là WebGL với N8AO; mô hình sinh bằng script lúc build (lathe, extrude có vát cạnh, tube, phép cộng trừ khối bằng manifold-3d) rồi xuất GLB nén; máy quay chạy theo spline vị trí và spline điểm nhìn, có thể chỉnh bằng Theatre.js. Các lựa chọn này chốt ở bước kiến trúc, cùng với thư viện bản đồ 2D.

**Mô hình 3D tự dựng bằng code** với kỹ thuật mới của three.js và React, không dùng Fusion hay Blender. Cùng một mô hình xe dùng chung cho trang mở đầu, ba điểm nhấn 3D của app và cảnh giám sát.

## Information Architecture

52 màn, 7 panel, 6 hộp thoại, chia vào bốn bề mặt, đã được người làm đồ án duyệt ngày 27/11/2026. Danh sách đầy đủ kèm mã, vai trò và nguồn nằm ở `.working/redo4/sitemap.md`; bản xem được là **`mockups/sitemap.html`**. Phần dưới chỉ tóm cách tổ chức.

| Bề mặt | Nhóm màn | Số màn | Điều hướng |
| --- | --- | --- | --- |
| Trang mở đầu | Mở đầu; tài khoản (đăng nhập chung, đăng ký, kích hoạt bằng OTP, quên mật khẩu, đặt mật khẩu mới, điều khoản) | 7 | Thanh điều hướng viên thuốc: Cách thuê, Bản đồ xe, Bảng giá, Trợ giúp, Đăng ký, Đăng nhập |
| App người thuê | Tìm xe; thuê xe và chuyến đi; lịch sử chuyến; ví; hỗ trợ; tài khoản | 22 màn, 2 panel, 3 hộp thoại | Bản đồ là nhà. Ảnh đại diện mở menu: Lịch sử chuyến, Ví, Khiếu nại và báo hỏng, Bảng giá, Trợ giúp, Hồ sơ và đổi mật khẩu, Đăng xuất. Chuông ở góc trên. Trên laptop, menu thành thanh bên trái. |
| Web quản trị | Giám sát; đội xe; báo hỏng; chuyến; người thuê; tiền và khiếu nại; danh mục (bãi xe, vùng, bảng giá); báo cáo thống kê (3 tab); quản trị; công cụ demo | 22 màn, 2 panel, 3 hộp thoại | Thanh bên chia nhóm theo vai trò. Màn đầu sau đăng nhập là bản đồ đội xe. |
| Giám sát 3D | Cảnh 3D Cơ sở N với panel xe, panel bãi, cảnh báo trong cảnh | 1 màn, 3 panel | Cùng màn bản đồ đội xe, bật bằng công tắc 2D/3D |

**Quyền theo vai trò trên giao diện.** Một màn đăng nhập dùng chung cho mọi vai trò; quên mật khẩu, đặt mật khẩu mới và đổi mật khẩu cũng dùng chung. Nhân viên mới nhận email có link đặt mật khẩu và đặt ở màn "Đặt mật khẩu mới". Với Nhân viên vận hành, thanh bên ẩn hẳn các mục chỉ Quản trị viên dùng (Tiền và khiếu nại; Bãi xe, vùng, giá; Tài khoản, nhật ký; Cấu hình; Trình giả lập), và màn Báo cáo thống kê chỉ hiện tab Vận hành. Nhân viên vận hành thấy danh sách và chi tiết chuyến nhưng không thấy cước. Danh sách xe cũng là danh mục xe: Quản trị viên thêm, sửa, xóa; Nhân viên vận hành chỉ xem.

**Màn có hình mẫu và màn chỉ có spine.** Màn chỉ có spine được dựng từ bảng của sitemap và các mẫu linh kiện trong tệp này.

| Bề mặt | Có hình mẫu | Chỉ có spine |
| --- | --- | --- |
| Trang mở đầu | Kịch bản chương lần năm: bản thử từng chương ở `.working/redo5/` (cổng b). `mockups/storyboard.html` và `mockups/landing-desktop.html` là kịch bản bảy nhịp cũ, chỉ còn giá trị tham khảo cho điện thoại nổi và chương bản đồ xe | Đăng nhập, đăng ký, kích hoạt, quên mật khẩu, đặt mật khẩu mới, điều khoản |
| App người thuê, điện thoại | `mockups/app-flow.html`: bản đồ xe, thẻ xe, chọn điểm đến, quét QR, chụp ảnh đội mũ, đang mở khóa (cả thất bại), chuyến đang chạy, chụp ảnh trả xe, đang khóa (cả thất bại), kết thúc chuyến, ba hộp thoại, menu | Xe đang giữ, bảng giá, lịch sử, chi tiết chuyến, gửi khiếu nại, ví, nạp tiền, kết quả nạp, báo hỏng, khiếu nại và báo hỏng, trợ giúp (chatbot), thông báo, hồ sơ, đổi mật khẩu |
| App người thuê, laptop | `mockups/app-desktop.html`: bản đồ và thẻ xe, chuyến đang chạy, ví và nạp tiền, lịch sử và chi tiết chuyến | Các màn còn lại theo bản điện thoại |
| Web quản trị | `mockups/admin-desktop.html`: giám sát (bản đồ, panel xe, cảnh báo, hàng việc), báo hỏng, xử lý khiếu nại; `mockups/admin-reports.html`: ba tab báo cáo | Danh sách cảnh báo, danh sách xe, thêm và sửa xe, chi tiết xe, nguy cơ hỏng, danh sách và chi tiết chuyến, người thuê, hồ sơ người thuê, điều chỉnh số dư, giao dịch, bãi xe, vùng, bảng giá, xuất Excel, tài khoản nhân viên, nhật ký, cấu hình, trình giả lập |
| Giám sát 3D | `mockups/admin-3d.html` | Không còn |

→ Khi một màn mẫu và hai tệp spine nói khác nhau thì **spine thắng**. Ví dụ đã biết: màn mẫu báo cáo vẫn hiện tab Doanh thu và Nhóm hành vi với nhãn "QTV" khi Hùng đăng nhập, trong khi spine ẩn hai tab này với Nhân viên vận hành; vài màn mẫu để cao dòng chữ display 0,9, còn `DESIGN.md` đặt 0,95.

## Voice and Tone

Giọng thương hiệu và tư thế hình ảnh nằm ở `DESIGN.md`. Phần này là luật cho chữ trên màn. Nguồn luật: `.claude/skills/design-hybrid/references/copy-vi.md` (lấy chuẩn từ chữ thật của nhãn hàng Việt) và máy soát `lint-copy.mjs`; mọi chữ mới phải qua lint trước khi lên màn.

**Luật chung**

- Viết như người thật nói với sinh viên: câu đầy đủ, có hư từ (thì, còn, rồi, đã), không văn điện tín, không văn dịch. Không "chúng tôi", không nhân hóa hệ thống, không "là xong", không emoji.
- Gọi đúng vật và chỗ: "nhập mã in trên xe" (không viết "hộp pin", vì xe đạp không có pin); "trả ở bãi" (PRD không có "ô đỗ").
- Lời hứa đi kèm giới hạn ngay cạnh: "Mở khóa từ 500đ" đi cùng "Ví cần có từ 10.000đ mới mở khóa được"; con số ước lượng dùng "từ", "chừng", "khoảng".
- Không lộ từ nội bộ lên màn: không "máy quay", "panel", "use case", mã FR, "chuyến được tạo". Kết quả AI luôn ghi "chỉ để tham khảo" và người dùng sửa được.
- Nút nói việc sẽ xảy ra, có động từ và vật: "Giữ xe 10 phút", "Đăng nhập để thuê xe", "Chấp nhận, hoàn 1.600đ", "Khóa N-08". Một việc chỉ có một tên ở mọi nơi.
- Hộp thoại "chưa được" nói lý do bằng một câu và cách gỡ bằng nút; nút chính là việc người dùng làm được ngay.
- Số: tiền viết "3.500đ" (dấu chấm hàng nghìn, chữ đ thường); số lẻ dùng dấu phẩy ("0,5 km"); số lớn viết đủ ("9,2 triệu", không "9,2 TR" hay "900k"); thời gian chờ viết "chờ 2 giờ 10"; tỉ lệ đội xe viết dạng "33/37". Cách tính cước viết bằng tiền: "2.000đ mở khóa + 1.000đ (2 phút) + 300đ (0,3 km)".
- Giá trên trang mở đầu và trong màn mẫu là giá ví dụ và luôn ghi "giá ví dụ". Chân trang mở đầu ghi số liệu và hình chỉ để minh họa.

**Luật riêng của trang mở đầu** (từ `copy2.md`): tiêu đề nói lý do, không kể bước thao tác, vì phim đã chiếu thao tác; tiêu đề tối đa khoảng 7 tiếng; câu phụ chỉ một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số, gọi đúng một nỗi lo mà hình và tiêu đề chưa nói, không thuật lại thẻ hay màn đang hiện (audit giọng 13/12/2026); cả trang chỉ có một câu hai vế (tiêu đề chương qua cầu); mỗi chuyện tiền xuất hiện một lần, mỗi lần một khía cạnh. Mỗi tiêu đề của kịch bản chương lần năm có ít nhất 5 phương án, viết theo giọng người thật, qua `lint-copy.mjs`, người làm đồ án chọn ở cổng b.

**Chữ đã chốt**

Chữ trang mở đầu dưới đây chốt ở cổng b ngày 13/12/2026 cho kịch bản tám chương; phương án và lý do ở `.working/redo5/chu-cac-chuong.md`. Chữ các nhịp của kịch bản bảy nhịp (27/11–30/11) đã thay hẳn.

| Chỗ | Chữ | Trạng thái |
| --- | --- | --- |
| Chương 0, tiêu đề | Mở khóa từ 500đ | Chọn 27/11, giữ ở cổng b |
| Chương 0, câu phụ | Từ ký túc xá sang giảng đường bằng scooter điện hết 3.300đ. | Chốt 13/12 |
| Chương 0, nhãn bạc hà | Còn {n} xe ở Cơ sở N (số thật) | Chọn 28/11 |
| Chương 0, nhãn bãi | Bãi ký túc xá · {n} xe (số thật) | Chốt 13/12 |
| Chương 0, nút chính | Xem bản đồ xe | Chốt 27/11 |
| Chương 1 | Xe nào hiện cũng đi được · Bạn chỉ thấy xe điện còn từ 20% pin trở lên. | Tiêu đề chọn 29/11; câu phụ chốt 13/12 |
| Chương 2 | Không quét được thì nhập mã · Ví cần còn từ 10.000đ mới mở khóa được, tiền chỉ trừ lúc bạn khóa xe. | Tiêu đề chọn 29/11; câu phụ chốt 13/12 |
| Chương 3 | Đi tới đâu biết tiền tới đó · Chuyến đi tốn tới 80% số dư là app nhắc, để bạn tìm bãi trả xe sớm. | Tiêu đề chọn 28/11; câu phụ chốt 13/12 |
| Chương 4 | Khóa xe là tiền dừng · Đỗ ngoài bãi thì chưa khóa được, app sẽ báo bãi gần nhất. | Chốt 13/12 |
| Chương 5 | Ra khỏi trường thì đi xe đạp điện · Nhớ mang mũ bảo hiểm, app không thấy mũ trong ảnh thì không mở khóa. | Chốt 13/12 |
| Chương 5, nhãn cú cẩu | Scooter điện chỉ chạy trong vạch | Chốt 13/12 |
| Chương 6 | Biết giá trước khi mở khóa · Đi đúng đường app vẽ thì tiền km không đổi, đi lệch thì tính theo km thật. | Chốt 13/12 |
| Chương 6, nhãn tuyến | Xe đạp điện · chừng 35 phút · B → A · xe đạp chừng 20 phút · Phanh gấp (chỉ khổ ngang) | Chốt 13/12 |
| Chương 6, thẻ chốt | Đã khóa xe · 13.800đ · 35 phút · 8,1 km · Điểm lái 92/100 | Chốt 13/12 |
| Chương 7 | Bãi nào còn xe · Xem xe không cần đăng nhập, lúc thuê mới cần email trường. | Tiêu đề chọn 29/11; câu phụ chốt 13/12 |
| Sau chương 7, bảng giá | Giá ví dụ | Chốt 15/12 |
| Sau chương 7, hỏi đáp | Giữ xe trước được không? · Đang đi mà xe hỏng thì sao? · Thấy tính sai tiền thì sao? · Nạp tiền vào ví bằng cách nào? · Đi quá số tiền trong ví thì sao? · Điểm lái là gì? (câu trả lời ở `.working/redo5/chu-14-16.md`, phương án 1) | Chốt 15/12 |
| Sau chương 7, chân trang | Số liệu và hình trên trang chỉ để minh họa. · Ảnh tham khảo khi dựng mô hình | Chốt 15/12 |
| Tiêu đề trang mở đầu | Không có dấu chấm cuối | Chốt 30/11 |
| Tên loại xe | Scooter điện · Xe đạp điện · Xe đạp | Dùng mọi nơi |
| Tên bãi ở Cơ sở N | Bãi ký túc xá · Bãi giảng đường · Bãi tòa N1 · Bãi quảng trường | Chốt 28/11; thêm Bãi ký túc xá theo correct course 13/12 |
| Menu người thuê | Lịch sử chuyến · Ví · Khiếu nại và báo hỏng · Bảng giá · Trợ giúp · Hồ sơ · Đăng xuất | Đã áp, chờ duyệt ở cổng 1 |
| Chờ mở khóa | Xe mở xong mới tính tiền, có khi phải chờ tới 30 giây. | Đã áp, chờ duyệt ở cổng 1 |
| Mở khóa thất bại | Chưa mở khóa được N-05 · Chuyến chưa bắt đầu nên bạn không bị trừ tiền. · [Thử lại] [Chọn xe khác] | Đã áp; câu sửa theo C-19 ngày 21/12 |
| Khóa xe thất bại | Chưa khóa được N-05 · Chuyến vẫn mở. Khóa lại không làm trừ tiền hai lần. · [Khóa lại] [Gọi trợ giúp] | Đã áp; câu sửa theo C-24 ngày 21/12 |
| Ngoài bãi | Chưa trả xe ở đây được · Bãi gần nhất là Bãi tòa N1, cách đây 120 m. Cước vẫn tính cho tới khi bạn trả xe. · [Chỉ đường tới Bãi tòa N1] [Tiếp tục chuyến]. Chỉ đường chỉ vẽ đường (nét đứt màu mực, tuyến tới điểm đến mờ đi), không đổi điểm đến; nhãn trên bản đồ và dòng trạng thái bãi cùng ghi bãi đang chỉ đường, cùng số mét với hộp này. Bỏ chỉ đường: mở Đổi, giữ bãi điểm đến | Đã áp; nút sửa theo C-15 ngày 21/12 |
| Yêu cầu trả xe | Trả N-08 ở bãi gần nhất · Xe vừa bị báo hỏng nặng nên cần kiểm tra. Cước chỉ tính tới lúc bạn trả xe. (bỏ nhãn "Xe cần kiểm tra") | Đã áp; tiêu đề sửa theo C-18 ngày 21/12 |
| Khóa từ xa khi xe đang chạy | Khóa N-08 khi xe đang chạy 11 km/h? Động cơ ngắt ngay. Xe không có chuyến nào. Chờ xe xác nhận tối đa 30 giây, quá hạn thì báo thất bại. · [Khóa N-08] [Hủy] | Giữ theo quyết định 28/11 |

Tên của thao tác cuối chuyến ("Kết thúc chuyến" hay "Trả xe") còn chờ quyết định ở cổng 1; đến lúc đó nút trên màn chuyến giữ chữ "Kết thúc chuyến".

## Component Patterns

Phần này ghi hành vi. Hình thức của cùng linh kiện nằm ở `DESIGN.md`, mục Components. Hình tham chiếu: thẻ xe và hộp thoại ở `mockups/app-flow.html`; thẻ xe trên laptop ở `mockups/app-desktop.html` khung A; panel xe, hàng việc, thông báo nổi, bước hỏi lại ở `mockups/admin-desktop.html` màn 1; panel bãi và công tắc 2D/3D ở `mockups/admin-3d.html`.

| Linh kiện | Dùng ở | Luật hành vi |
| --- | --- | --- |
| Thẻ xe | App người thuê (bản đồ), chương bản đồ xe của trang mở đầu | Mở khi chạm một chấm xe; trên điện thoại là bảng trượt, trên laptop là thẻ cạnh bản đồ và danh sách xe thu thành dải hẹp. Giá hiện trước nút quét. Ba lối: giữ xe 10 phút, chọn điểm đến (tùy chọn), quét để mở khóa. Với Khách, nút chính là "Đăng nhập để thuê xe" và dẫn tới màn đăng nhập. Trên laptop, nút chính là "Mở khóa" bằng ô nhập mã xe [ASSUMPTION, xem cổng 1]. Mô hình xe 3D trong thẻ xoay chậm, dừng khi bật giảm chuyển động. |
| Panel xe | Bản đồ đội xe 2D và cảnh 3D | Cùng một nội dung ở cả hai chế độ: trạng thái, chuyến hiện tại, tốc độ và pin, bản tin gần nhất, các lệnh khóa, mở, bật còi, vào và ra bảo trì. Mỗi lệnh chờ xe xác nhận tối đa 30 giây, quá hạn thì báo thất bại ngay trong panel. Khóa xe đang chạy thì mở bước hỏi lại tại chỗ. Vào bảo trì bị chặn khi xe đang có chuyến; ra bảo trì bị chặn khi còn phiếu báo hỏng nặng. |
| Panel bãi | Cảnh 3D | Mở khi bấm ghim bãi: đang đỗ trên sức chứa, số sẵn sàng và thời gian hết xe, dự báo cao điểm kế tiếp, danh sách xe ở bãi. Lối duy nhất ra ngoài là "Xem bảng bãi ở tab Vận hành". |
| Bảng nổi số liệu | Bản đồ đội xe, cảnh 3D | Ba ô có ngưỡng (xem mục "Dashboard và KPI"). Mỗi ô bấm được tới đúng danh sách cần xử lý. Khối "Trước cao điểm" mở sẵn đầu ca và 30 phút trước mỗi cao điểm, thu thành một dòng khi đã xem. |
| Hàng việc | Bản đồ đội xe, cảnh 3D (bản thu gọn) | Gộp cảnh báo, báo hỏng và cờ vi phạm chờ xét vào một danh sách. Mỗi dòng có tuổi so với hạn, người nhận và trạng thái. Thứ tự: xe di chuyển khi không có chuyến và xe ra khỏi vùng lên đầu, rồi việc quá hạn, rồi theo tuổi. Bấm dòng thì mở xe hoặc phiếu tương ứng. Nhận việc và đóng việc đổi trạng thái cảnh báo: mới, đang xử lý, đã xử lý. |
| Thông báo nổi | Web quản trị | Hiện ở góc trên vùng bản đồ khi có cảnh báo mới, vài giây rồi tự ẩn; không chặn việc đang làm. Bấm vào thì mở panel xe (2D) hoặc bay tới xe (3D). Cảnh báo vẫn nằm lại trong danh sách có trạng thái và số trên chuông tăng một; thông báo nổi không bao giờ là nơi duy nhất chứa cảnh báo. |
| Hộp thoại lỗi | App người thuê | Mở ở đáy màn, có lý do từng dòng và nút gỡ. Từ chối mở khóa chỉ liệt kê điều kiện trượt, chia nhóm Xe và Người thuê, mỗi nhóm có nút gỡ (nạp tiền, chọn xe khác, xem nợ cước). Ngoài bãi có lối "Tiếp tục chuyến". Mọi hộp thoại có lối đóng. |
| Hộp thoại chen ngang | Chuyến đang chạy | "Yêu cầu trả xe" hiện đè lên màn chuyến khi xe bị xếp báo hỏng nặng giữa chuyến, đồng thời vào danh sách thông báo. Cước vẫn hiện mờ phía sau. |
| Bước hỏi lại tại chỗ | Panel xe | Chỉ dùng cho thao tác nguy hiểm: khóa xe khi xe đang chạy. Câu hỏi gọi tên xe và hậu quả; hai nút có nhãn cụ thể. Hoàn tiền khiếu nại không có bước này, vì nút đã ghi số tiền ("Chấp nhận, hoàn 1.600đ"). |
| Màn chờ lệnh xe | Đang mở khóa, đang khóa | Vòng chờ không xác định, không thanh phần trăm, kèm câu "tối đa 30 giây". Hết hạn thì chuyển sang trạng thái thất bại trong chính màn đó. |
| Công tắc 2D/3D | Thanh trên của màn giám sát | Đổi chế độ hiển thị, giữ nguyên bộ lọc, xe đang chọn và các bảng nổi. |
| Bộ lọc loại xe | Bản đồ người thuê, bản đồ đội xe, báo cáo | Chip "Tất cả" và ba loại xe kèm số xe; một lựa chọn tại một thời điểm. |
| Chuông | App người thuê, web quản trị | Số chưa đọc. Bấm mở danh sách thông báo (người thuê: 6 loại) hoặc danh sách cảnh báo (quản trị). |
| Số tiền lớn | Thẻ chọn điểm đến, chuyến đang chạy, kết thúc chuyến, chương qua cầu và tới lớp của trang mở đầu | Cước tạm tính làm mới mỗi 10 giây. Khi cước tạm tính đạt 80% số dư thì app nhắc. Kết thúc chuyến luôn hiện dòng cách tính và số dư mới. |
| Chấm xe và ghim bãi | Mọi bản đồ | Chấm theo loại xe (người thuê) hoặc theo trạng thái kèm dấu hình (quản trị). Xe điện dưới 20% pin, xe đã giữ và xe bảo trì không có chấm trên bản đồ người thuê. Ghim bãi hiện số xe sẵn sàng (người thuê) hoặc đỗ trên sức chứa (quản trị). |

## State Patterns

Hình tham chiếu: ba hộp thoại và hai màn thất bại ở `mockups/app-flow.html` mục 3; quá hạn, bãi hết xe và lệnh từ xa ở `mockups/admin-desktop.html` màn 1 và `mockups/admin-3d.html`.

| Trạng thái | Ở đâu | Cách xử lý |
| --- | --- | --- |
| Chờ xe xác nhận, tối đa 30 giây | Đang mở khóa, đang khóa, lệnh từ xa trong panel xe | Vòng chờ và câu "tối đa 30 giây". Chưa xác nhận thì chưa tính tiền (mở khóa) hoặc chuyến chưa đóng (khóa). Nút không bấm lại được trong lúc chờ. |
| Mở khóa thất bại | Đang mở khóa | Hết 30 giây: không tạo chuyến, không trừ tiền; nút "Thử lại" và "Chọn xe khác". |
| Khóa xe thất bại | Đang khóa | Hết 30 giây: chuyến vẫn mở; "Khóa lại" (bấm nhiều lần cũng chỉ trừ tiền một lần) và "Gọi trợ giúp". |
| Lệnh từ xa thất bại | Panel xe | Báo ngay trong panel rằng xe chưa xác nhận sau 30 giây, để nhân viên biết phải ra tận nơi. |
| Từ chối mở khóa | Quét QR | Hộp thoại liệt kê đúng điều kiện trượt: số dư dưới 10.000đ, còn nợ cước, pin dưới 20%, báo hỏng nặng chưa xong, đang có chuyến khác, tài khoản bị khóa. |
| Không thấy mũ bảo hiểm | Chụp ảnh đội mũ | AI chấm tối đa 10 giây; chưa thấy mũ, AI lỗi hoặc quá hạn thì mời chụp lại hoặc hủy. Chữ cho trạng thái này còn chờ cổng 1. |
| Ảnh trả xe chưa đạt | Chụp ảnh trả xe | Tối đa 3 lần chụp ("Lần 1 / 3"); lần thứ ba vẫn chưa đạt thì chuyến vẫn kết thúc nhưng bị gắn cờ vi phạm; AI lỗi thì coi như đạt. |
| Ngoài bãi hoặc trong vùng cấm đỗ | Chuyến đang chạy | Hộp thoại "Chưa trả xe ở đây được", chỉ bãi gần nhất và khoảng cách, nói rõ cước vẫn chạy. |
| Bãi hết xe | Bản đồ người thuê; bản đồ đội xe, cảnh 3D, tab Vận hành | Người thuê thấy ghim "P 0" và dòng "đang hết xe"; nhân viên thấy số phút hết xe tăng dần, vàng từ 30 phút, đỏ từ 60 phút trong cao điểm. |
| Quá hạn | Hàng việc, báo hỏng, khiếu nại | Chip "Quá hạn" màu đỏ, việc lên đầu danh sách; ô "Việc quá hạn" trên dải số hiện việc cũ nhất. |
| Rỗng | Lịch sử chuyến, thông báo, khiếu nại và báo hỏng, hàng việc, kết quả tìm người thuê | Một câu nói rõ chưa có gì và một lối đi tiếp, ví dụ lịch sử trống thì trỏ về bản đồ xe. Tìm người thuê không thấy thì báo không tìm thấy (theo sitemap). [ASSUMPTION: chưa có màn mẫu nào vẽ trạng thái rỗng; chữ cụ thể viết khi dựng và qua lint.] |
| Xe không cho thuê | Bản đồ người thuê | Xe pin dưới 20%, xe đã giữ, xe bảo trì không có chấm. Trên cảnh 3D của trang mở đầu, xe pin yếu vẫn đứng trong bãi nhưng không có chấm. |
| Nợ cước | Ví, kết thúc chuyến, nạp tiền | Số dư không âm; phần thiếu hiện riêng là nợ cước. Nạp tiền thì trả nợ trước. |
| Đăng nhập bị khóa | Đăng nhập | Sai mật khẩu 5 lần liên tiếp thì khóa đăng nhập 15 phút. Tài khoản chưa kích hoạt thì dẫn sang màn kích hoạt. |
| AI chậm hoặc lỗi | Chatbot, phân loại báo hỏng, khiếu nại | Chatbot quá 5 giây thì báo tạm bận. Phiếu báo hỏng hoặc khiếu nại chưa có kết quả AI thì ghi "chưa phân loại". |
| Không có quyền | Web quản trị | Mục không có quyền không hiện; cước ẩn với Nhân viên vận hành. Không có màn "bị chặn". |
| Máy không chạy được WebGL | Trang mở đầu, giám sát 3D, thẻ xe | Trang mở đầu hiện đủ tiêu đề, câu phụ và nút trên nền tĩnh. Bản đồ 2D của web quản trị vẫn đủ chức năng. [ASSUMPTION: công tắc 3D bị tắt kèm một câu giải thích; thẻ xe và các điểm nhấn 3D của app thay bằng ảnh tĩnh của xe.] |
| Đang tải cảnh 3D | Giám sát 3D | Cảnh phải tải xong trong 5 giây. [ASSUMPTION: trong lúc tải, các bảng nổi đã hiện dữ liệu và vùng cảnh hiện nền tĩnh.] |

## Interaction Primitives

**Cuộn điều khiển máy quay (trang mở đầu).** Thanh cuộn điều khiển máy quay, ánh sáng, chữ và số, qua một giá trị tiến độ từ 0 tới 1.
- Trang không chiếm quyền cuộn của trình duyệt. Thanh cuộn gốc giữ chương hiện tại.
- Mỗi chương có URL riêng dạng `/#<mã chương>`. Khi cuộn, địa chỉ đổi bằng `history.replaceState`; mở link có mã chương thì vào thẳng chương đó.
- Giữa hai chương máy đi nhanh; tới chương thì chậm lại và đứng yên đủ lâu để đọc.
- Hình dùng tiến độ đã làm mượt; điều hướng, đường dẫn và trợ năng dùng tiến độ chính xác.
- Ở chương qua cầu, xe có trần 15 km/h và giảm rung, nên cuộn mạnh thì xe vẫn không nhanh hơn xe thật.
- Cuộn ngược thì phim chạy ngược về chương mở trang.
- Ở mọi chương, thanh trên có nút "Xem bản đồ xe" để bỏ qua phim; nút này chạy cùng cú máy tới chương bản đồ xe.
- Danh sách chương và mã URL nằm ở mục "Trang mở đầu: kịch bản điện ảnh".

**Bản đồ là nhà (app người thuê).** Bản đồ phủ toàn màn là màn chủ. Chạm chấm xe thì mở thẻ xe; chạm ghim bãi thì xem bãi. Nút "Quét để mở khóa" lớn ở đáy, ngay trên đó là thẻ số dư có lối nạp tiền. Mọi màn ngoài luồng thuê xe vào từ menu ảnh đại diện. Từ bản đồ tới lúc mở khóa không quá 3 thao tác, riêng xe đạp điện không quá 4 vì có bước chụp ảnh đội mũ; bước chọn điểm đến là tùy chọn và không tính vào số thao tác. Màn chuyến đang chạy được thiết kế để liếc: vài khối chữ to, không có thao tác nhỏ.

**Công tắc 2D/3D (web quản trị).** Cùng dữ liệu, cùng bảng nổi, chỉ đổi cách hiển thị. Ở chế độ 3D có thanh máy quay với các góc dựng sẵn (Toàn cảnh, Ký túc xá, Giảng đường, Tòa N1, Quảng trường) và nút xoay, phóng to, thu nhỏ. Góc "Ký túc xá" nhìn từ đầu cầu về phía sân trong, thấy Bãi ký túc xá và đường qua cầu; cảnh giám sát dùng chung mô hình KTX với trang mở đầu. Bấm xe hoặc ghim bãi trong cảnh thì mở panel; bấm thông báo nổi thì máy quay bay tới xe. Vị trí xe trên bản đồ làm mới mỗi 10 giây.

**Chuẩn chung.** Chạm và bấm là thao tác chính. Danh sách quản trị trên 50 dòng thì phân trang, không cuộn vô tận. [ASSUMPTION: không có thao tác chỉ dùng được khi rê chuột; hộp thoại không chồng lên hộp thoại; Esc đóng hộp thoại hoặc panel trên cùng.]

**Âm thanh.** Lần làm lại thứ tư chưa có quyết định về âm thanh; xem cổng 1.

## Accessibility Floor

Tương phản chữ và màu nằm ở `DESIGN.md`. Phần này là luật hành vi.

- **Vùng chạm** tối thiểu 44×44px cho mọi nút, chip, liên kết chữ, ô sao đánh giá trên điện thoại (dùng `{spacing.touch-target}`); khi hình nhìn thấy nhỏ hơn thì mở rộng vùng chạm bằng đệm. Trên web quản trị dùng chuột, mục tiêu tối thiểu 24px và nên đạt 44px với nút chính.
- **Màu không là tín hiệu duy nhất.** Trạng thái xe có dấu hình; loại xe có hình chấm; chip trạng thái có chữ; biểu đồ có nhãn chuỗi và bảng số; ghim bãi có số.
- **Giảm chuyển động.** Người bật giảm chuyển động thì trang mở đầu nhảy thẳng tới từng chương theo vị trí cuộn, không có máy quay trượt (quyết định 27/11). Cùng tinh thần đó, mô hình xe trong thẻ xe đứng yên, máy quay giám sát 3D chuyển tức thì thay cho bay tới, và thông báo nổi hiện không trượt [ASSUMPTION: phần mở rộng sang app và web quản trị].
- **Đường lùi khi không có WebGL.** Cảnh 3D là lớp nâng lên. Mọi tiêu đề, câu phụ và nút của trang mở đầu phải đọc được và bấm được khi tắt WebGL, không tràn ngang ở 1440 và 390. Web quản trị vẫn dùng đủ chức năng với bản đồ 2D. Việc này phải kiểm lại trên bản dựng thật bằng công cụ tắt WebGL.
- **Đọc màn hình và bàn phím.** Hai mục này là đề xuất của lượt chốt spine, chưa có quyết định hay màn mẫu riêng [ASSUMPTION]. Trang khai báo tiếng Việt. Thông báo nổi đọc bằng `aria-live` mức lịch sự; cảnh báo nặng vẫn nằm trong danh sách để đọc lại. Số cước tạm tính không đọc lại mỗi 10 giây, chỉ đọc khi người dùng tới. Màn chờ đọc câu "tối đa 30 giây" một lần.
- **Bàn phím** (web quản trị và trang mở đầu trên laptop): thứ tự Tab theo thứ tự đọc; vòng sáng tập trung thấy rõ trên cả nền xám lẫn thẻ trắng; mọi thao tác trong cảnh 3D có lối tương đương trong bảng nổi hoặc danh sách.
- **Chữ** không nhỏ hơn 11px; câu ghi chú dùng chữ thường 12px. Ở 360px không có thanh cuộn ngang, mọi nút bấm được.
- **Không có lối thoát thì không được phép:** màn chụp ảnh đội mũ, chụp ảnh trả xe, menu toàn màn và mọi hộp thoại đều có nút đóng hoặc quay lại.

## Responsive & Platform

| Bề mặt | Khổ chuẩn | Hành vi |
| --- | --- | --- |
| Trang mở đầu | 1440 ngang và 390 dọc | Khổ dọc theo dòng "Khổ dọc 390" của từng chương ở mục kịch bản: chữ lên mép trên, điện thoại và thẻ xuống dưới, máy quay lùi hoặc đổi điểm đặt để chủ thể vừa khung. Chương bản đồ xe ở khổ dọc: bản đồ nửa trên, bảng trượt từ đáy giữ bộ lọc, một dòng bảng giá và nút đăng nhập. |
| App người thuê, điện thoại | Từ 360px | Bản đồ phủ màn, thẻ xe là bảng trượt, menu từ ảnh đại diện. |
| App người thuê, laptop | 1440 (màn mẫu) | Thanh bên trái thay menu; thẻ xe đặt cạnh bản đồ; mở khóa bằng nhập mã xe; kết thúc chuyến phải làm trên điện thoại vì cần chụp ảnh xe trong bãi [ASSUMPTION, xem cổng 1]. Điểm chuyển giữa bố cục điện thoại và laptop chưa chốt [ASSUMPTION: 1024px]. |
| Web quản trị và giám sát 3D | Từ 1366px | Chỉ dành cho laptop. Không làm bản điện thoại. |

Sản phẩm chỉ có chế độ sáng [ASSUMPTION, xem cổng 1]. PWA được cài lên màn hình chính điện thoại; trạng thái mất mạng của PWA chưa có quyết định và được đưa lên cổng 1.

## Trang mở đầu: kịch bản điện ảnh

Đây là lần làm lại thứ năm, theo correct course ngày 13/12/2026 (`../../sprint-change-proposal-2026-12-13.md`, mục 4.3). Bản này thay kịch bản bảy nhịp ngày 27/11; những gì của bản cũ còn dùng lại được ghi ở cuối mục. Người làm đồ án duyệt kịch bản tám chương ở cổng a ngày 13/12/2026. Cổng b cùng ngày duyệt bản thử từng chương: sa bàn bản C, mức đời sống 1, tám tiêu đề, và các chỗ kịch bản đổi sau soát (ghi thẳng vào từng chương dưới đây). Câu phụ viết lại sau khi người làm đồ án chê bản đầu dài dòng, qua hai lượt audit giọng, chốt cùng ngày; bản chốt ghi ở bảng "Chữ đã chốt" và dòng "Chữ" của từng chương.

**Câu chuyện.** Trang kể một ngày của Lan, sinh viên năm hai ở ký túc xá Green Living Hub:
- 7:52 sáng, Lan xuống sân, lấy scooter N-05 ở Bãi ký túc xá rồi qua cầu tới Bãi giảng đường cho kịp tiết;
- buổi chiều, Lan có tiết ở Cơ sở B. Lan lấy xe đạp điện ở Bãi quảng trường, chọn Cơ sở B làm điểm đến và biết trước số tiền, rồi đi sang đó. Cảnh đổi sang thang thành phố.

Trang kết ở bản đồ xe thật, nơi Khách đăng nhập để thuê. Các quãng đường khớp UJ-2 trong PRD.

**Luật chung.**
- **Mỗi chương nói một ý** và có nhiều nhất một con số lớn.
- **Lời hứa có chỗ dựa.** Mỗi lời hứa trên cảnh phải trỏ được tới một FR hoặc tới dữ liệu seed, ghi ở dòng "Lời hứa và chỗ dựa". Không có chỗ dựa thì bỏ lời hứa.
- **Số trên cảnh là số thật.**
  - Số tiền tính bằng đúng hàm Cước của backend (`backend/app/modules/catalog/pricing.py`), trên quãng đường và thời gian của tuyến dựng trong `tools/models/data`.
  - Số xe ở các bãi lấy từ `GET /api/v1/public/map`; giá lấy từ `/public/tariffs`.
  - Bản thử dùng số mẫu và ghi rõ "số tạm".
- **Mỗi chương có URL riêng** dạng `/#<mã chương>`.
  - Thanh cuộn gốc của trình duyệt giữ chương hiện tại.
  - Khi cuộn, địa chỉ đổi bằng `history.replaceState`, nên không thêm bước vào lịch sử trình duyệt.
  - Mở link có mã chương thì vào thẳng chương đó, máy đứng sẵn ở điểm đọc.
- **Máy quay** đọc một tiến độ làm mượt riêng, tới chương thì chậm lại và đứng đủ lâu để đọc. Cuộn ngược thì phim chạy ngược. Khổ dọc có điểm đặt máy riêng cho từng chương.
- **"Xem bản đồ xe"** nằm trên thanh trên ở mọi chương và chạy thẳng tới chương cuối. Người bật giảm chuyển động thì nhảy thẳng tới từng chương.
- **Điện thoại nổi** dựng bằng HTML đè lên cảnh (quyết định 30/11), không có tay, không có giá kẹp. Ở khổ ngang nó luôn đứng bên phải.
- **Khổ dọc dùng thẻ đáy, không thu nhỏ điện thoại** (cổng b). Điện thoại thu còn 0,38 lần thì chữ trên màn chỉ 5–8 px. Ở khổ dọc, màn app hiện thành thẻ đáy giống bảng trượt của app: một số lớn, tối đa hai dòng, chữ từ 13 px, chạm đáy màn hình. Thẻ ước tính và thẻ chốt ở chương 6 cũng neo ở đáy.

**Hai thang đo, hai cách kể.**

| | Thang đi bộ (chương 0–4 và đầu chương 5) | Thang thành phố (cuối chương 5 và chương 6) |
| --- | --- | --- |
| Cảm giác | Đứng trong khuôn viên một buổi sáng thật | Nhìn sa bàn thành phố từ trên cao |
| Dựng theo | Ảnh thật: ảnh Tuổi Trẻ, ảnh UEH, flycam, vệ tinh Esri; bản liệt kê `.working/redo5/ktx-chi-tiet.md` | Bản sa bàn người làm đồ án chọn ở cổng b |
| Máy quay | Từ ngang tầm mắt tới vài chục mét; 26–50 mm; độ sâu trường ảnh nhẹ | Từ vài trăm mét tới vài km; tiêu cự dài, từ 85 mm; tilt-shift |
| Ánh sáng | Nắng 7:52 sáng tháng 12 (chương 0–4), nắng chiều (đầu chương 5), nướng sẵn vào lightmap bằng script; bóng thời gian thực chỉ cho vật chuyển động | Nắng chiều chếch, nướng sẵn; AO; sương xa |
| Vật thể | Dày: xe đỗ, cây, đèn, ghế, bồn hoa, lá rơi, xe buýt nội bộ, xe đội ta đang chạy; không có người (mức đời sống 1) | Gọn: khối nhà, cây theo cụm, đường, kênh; xe chạy theo làn |

**Cú đổi thang ở chương 5.** Máy cẩu một cú liền từ Bãi quảng trường lên trên Cơ sở N, không cắt, không khung trắng. Trong lúc máy lên:
- tiêu cự dài dần từ 35 lên 85 mm, nên khuôn viên dẹt lại như sa bàn;
- tilt-shift tăng dần từ 0, hai mép ảnh nhòe trước;
- Cơ sở N giữ nguyên hình học, chỉ đổi mức chi tiết dưới lớp nhòe; vật nhỏ như xe đỗ, ghế, lá tắt dần theo khoảng cách;
- nền thành phố mọc dần từ mép khuôn viên ra ngoài, như từng mảnh sa bàn được ghép thêm;
- nắng đã là nắng chiều từ đầu chương; trong lúc máy lên chỉ có sương xa dày dần.

Nắng đổi từ sáng sang chiều trong cú chuyển 4 → 5, lúc máy lướt từ Bãi giảng đường sang Bãi quảng trường. Cách nối hai bộ ánh sáng nướng sẽ chốt qua bản thử. Có hai cách: trộn hai lightmap theo tiến độ, hoặc nướng sẵn khung giữa rồi trộn ba bộ.

### Chương 0 · Mở trang · `/#sang-nay`

- **Thông điệp:** UEH có xe hai bánh cho thuê ngay trong khuôn viên Cơ sở N, mở khóa từ 500đ. Sáng nay mọi thứ bắt đầu ở ký túc xá.
- **Lời hứa và chỗ dựa:**
  - "mở khóa từ 500đ": giá xe đạp cho sinh viên trong seed, lấy qua `/public/tariffs` (FR-06, FR-35);
  - số xe đang có ở Cơ sở N: `/public/map` (FR-06, FR-07);
  - nút "Xem bản đồ xe" và "Đăng nhập": FR-06.
- **Máy quay:** cùng hướng với ảnh Tuổi Trẻ. Máy đứng trên gò cỏ ở sân trong, cao 4,2 m, nhìn về đông nam, tiêu cự chừng 26 mm, đứng yên tới khi người xem cuộn. Bản thử ở 1,6 m bị gò cỏ che hết bãi; bốn phương án máy thấp hoặc gần hơn đều bị gò che, nên giữ 4,2 m (cổng b). Khung soát hình học vẫn chụp ở góc ảnh Tuổi Trẻ.
- **Vật thể và chuyển động:**
  - KTX đủ ba khối theo bản liệt kê, cùng gò cỏ, bậc ngồi gỗ, bảng tên chữ khối trên bệ đá (bản B), hàng đèn đường đôi, cây non có cọc chống và hoa giấy. Không dựng standee và poster tạm.
  - Bãi ký túc xá ở trung cảnh, trước sảnh trái, đúng chỗ xe máy sinh viên đang đỗ trong ảnh thật. Xe trong bãi chỉ cao chừng 15 px ở 1440, nên một nhãn nổi "Bãi ký túc xá · {n} xe" neo trên biển P nói thay (cổng b). Đây là nhãn chữ trên cột biển có thật, không phải ghim P nổi.
  - Ba cây non trước bãi dời khỏi đường ngắm từ máy tới hàng xe.
  - Nắng 7:52 chiếu ngược: sân trong nằm trong bóng mát, nắng rọi các tầng trên của khối tây nam, chữ UEH chỉ sáng viền. Giữ đúng nắng thật, không "ăn gian" (cổng a).
  - Lá rơi chậm qua khung.
  - Chương này chưa có điện thoại nổi.
- **Chữ:**
  - tiêu đề "Mở khóa từ 500đ";
  - câu phụ "Từ ký túc xá sang giảng đường bằng scooter điện hết 3.300đ." Câu phụ chương 4 không nhắc số, nên số này khớp đúng số chốt trên màn chương 4;
  - nhãn bạc hà "Còn {n} xe ở Cơ sở N", lấy số thật;
  - nhãn bãi "Bãi ký túc xá · {n} xe" trên biển P, số thật của bãi;
  - nút chính "Xem bản đồ xe" và nút viền "Đăng nhập", đã chốt.
- **Khổ dọc 390:** chữ đặt ở vùng trời phía trên, không đè chữ UEH trên mái. Máy lùi và ngẩng nhẹ để KTX chiếm nửa dưới. Hai nút xếp dọc ở đáy, trên vùng an toàn.

### Chương 1 · Bãi ký túc xá · `/#bai-ky-tuc-xa`

- **Thông điệp:** Xe đứng ngay trước sảnh ký túc xá, và app chỉ cho thuê xe còn đi được.
- **Lời hứa và chỗ dựa:**
  - Bãi ký túc xá có thật trong hệ thống và số xe ở bãi là số thật: seed của story 3.7, lấy qua `/public/map`;
  - xe điện dưới 20% pin không hiện trên bản đồ: FR-07, FR-10;
  - thẻ xe hiện pin và quãng còn đi được: FR-07, FR-45.
- **Máy quay:** từ góc chương 0, máy đi xuống dốc gò cỏ, hạ dần tới cao 1,4 m. Máy dừng cách hàng xe 4 m, nhìn chéo dọc hàng xe, tiêu cự 35 mm. Sảnh KTX ở hậu cảnh, hơi nhòe.
- **Vật thể và chuyển động:**
  - Hàng xe lúc 7:52 (số tạm), đủ ba loại xe đứng cạnh nhau:
    - N-05, scooter điện, pin 82%;
    - N-04, scooter điện, pin 57%;
    - N-03, scooter điện, pin 14%;
    - N-07, xe đạp điện, pin 76%;
    - N-08, xe đạp.
  - Mỗi xe điện có một thẻ pin nhỏ nổi phía trên. N-03 mờ dần khi app ẩn nó, và thẻ của nó đổi thành "Pin yếu, không cho thuê".
  - Đầu bãi có dock sạc; bãi có vạch sơn ô đỗ và biển bãi.
  - Điện thoại nổi đi vào khung. Màn đầu là bản đồ app có ghim Bãi ký túc xá; màn sau là thẻ xe N-05 "Pin 82% · còn khoảng 21 km", kèm giá. Quãng còn đi tính bằng `range_m` của backend: scooter điện đầy pin đi được 25 km, nên 82% là 20,5 km, thẻ xe làm tròn thành 21 km.
- **Chữ:** tiêu đề "Xe nào hiện cũng đi được". Câu phụ "Bạn chỉ thấy xe điện còn từ 20% pin trở lên." Thẻ xe đã ghi pin, quãng còn đi và giá, nên câu phụ không nhắc lại.
- **Khổ dọc 390:** chữ ở trên, hàng xe chạy ngang nửa dưới khung (cổng b), máy lùi thêm 1,5 m. Thẻ đáy hiện thẻ xe N-05: "Pin 82%", thanh pin, "Còn khoảng 21 km", dòng giá; không che N-05.

### Chương 2 · Mở khóa · `/#mo-khoa`

- **Thông điệp:** Quét một lần là xe mở; nhãn QR trầy thì nhập mã in trên xe.
- **Lời hứa và chỗ dựa:**
  - mở bằng quét QR hoặc nhập mã: FR-09;
  - ví cần từ 10.000đ mới mở khóa được: FR-10, Số dư tối thiểu;
  - mở khóa chưa phát sinh tiền, ví chỉ bị trừ khi kết thúc chuyến: FR-13, NFR-20;
  - xe xác nhận mở trong tối đa 30 giây, xe chưa mở thì chưa tính tiền: FR-40.
- **Máy quay:** dolly vào nhãn QR trên hộp điều khiển N-05, đúng chỗ CAD đặt nhãn (cổng b chọn theo CAD, không dời nhãn lên cổ lái). Máy nhìn chéo xuống từ phía trước bên phải, tiêu cự 50 mm, như bản 30/11, và đứng yên khi khung quét khớp mã.
- **Vật thể và chuyển động:**
  - N-05 dựng từ CAD, mức chi tiết cao nhất, có nhãn QR trầy;
  - chốt khóa bánh nhấc lên, dải đèn đổi từ đỏ sang bạc hà;
  - nền là tường trắng và kính sảnh KTX, nhòe;
  - một chiếc lá rơi qua tiền cảnh.
- **Chữ:** tiêu đề "Không quét được thì nhập mã". Câu phụ "Ví cần còn từ 10.000đ mới mở khóa được, tiền chỉ trừ lúc bạn khóa xe." Điện thoại lần lượt hiện: màn quét QR trầy, màn nhập mã N-05, "Đang mở khóa N-05", "Đã mở khóa".
- **Khổ dọc 390:** nhãn QR và chốt khóa ở nửa trên, thẻ đáy hiện màn nhập mã "N-05".

### Chương 3 · Qua cầu · `/#qua-cau`

- **Thông điệp:** Đang đi vẫn thấy tiền tăng theo từng đoạn đường.
- **Lời hứa và chỗ dựa:**
  - màn chuyến hiện cước tạm tính, thời gian và quãng đường: FR-12;
  - cước gồm 2.000đ mở khóa, 500đ mỗi phút (làm tròn lên) và 1.000đ mỗi km: FR-35 và hàm Cước;
  - app nhắc khi cước tạm tính chạm 80% số dư: FR-12.
- **Máy quay:** nhìn từ ghi đông N-05, ở tầm mắt người lái (chừng 1,6 m), không thấy người lái (cổng b). Góc này thay góc bám chéo sau xe cao 2,2 m chọn ngày 29/11, vì bám sau thì phải thấy người lái ở cự ly gần, trái luật đời sống. Khung đọc đặt ngay đầu cầu phía KTX: dốc cầu, lan can, mặt rạch hai bên, hàng cây, tháp N1 phía trước và xe buýt nội bộ đỗ trước N1; tiêu cự chừng 35 mm (khổ dọc chừng 24 mm). Máy đi theo tuyến mà không cắt:
  1. ra khỏi sân trong: KTX lùi khỏi hai mép khung;
  2. dọc đường bao về phía tây: rạch và hàng cây chạy bên trái;
  3. lên cầu: lan can hai bên, mặt nước dưới cầu;
  4. xuống cầu, rẽ về bắc: N1 lớn dần phía trước, xe buýt nội bộ đứng ở trạm cạnh N1.

  Xe có trần 15 km/h, nên cuộn mạnh thì xe vẫn không chạy nhanh hơn.
- **Vật thể và chuyển động:**
  - Đường bao; rạch có mặt nước gợn, phản chiếu cây; cầu nhỏ có lan can; cây hai bờ rạch; nhà mái tôn xanh cạnh đầu cầu.
  - Xe buýt nội bộ UEH đỗ rồi chạy ở trạm cạnh N1 (theo ảnh `ueh-n-toa-n1-xe-buyt-01.jpg`); một xe đạp của đội xe chạy ngược chiều; lá rơi trên mặt nước.
- **Chữ:** tiêu đề "Đi tới đâu biết tiền tới đó". Câu phụ "Chuyến đi tốn tới 80% số dư là app nhắc, để bạn tìm bãi trả xe sớm." Màn chuyến trên điện thoại đếm tiền theo hàm Cước, từ 2.000đ lúc mở khóa tới đúng 3.300đ khi vào bãi. Màn khổ ngang ghi "N-05 · Scooter điện", số tiền lớn và dòng cách tính; không có nhãn "Đang đi" và dòng đếm phút, km lặp lại (audit 13/12).
- **Khổ dọc 390:** cùng điểm đặt máy, tiêu cự ngắn hơn để ghi đông hiện trọn phía trên thẻ đáy. Chữ ở trên, thẻ đáy hiện màn chuyến "2.700đ · 1 phút · 0,2 km".

### Chương 4 · Tới lớp · `/#toi-lop`

- **Thông điệp:** Trả xe ở bãi khác bãi lấy xe cũng được. Xe khóa là tiền dừng, và Lan tới lớp kịp giờ.
- **Lời hứa và chỗ dựa:**
  - trả ở bãi nào cũng được, miễn xe nằm trong bán kính bãi; ngoài bãi chưa kết thúc được chuyến, app báo bãi gần nhất: FR-13;
  - ảnh trả xe cho thấy xe dựng ngay ngắn: FR-47;
  - tiền dừng khi xe khóa, ví bị trừ đúng số trên màn: FR-13, FR-35, FR-40;
- **Máy quay:** xe giảm tốc vào Bãi giảng đường. Máy nhả khỏi vị trí bám, vòng ra sau rồi lên cao chừng 4 m, nhìn xuống ô đỗ, tiêu cự 35 mm. Đây là chương máy đứng yên lâu nhất trang.
- **Vật thể và chuyển động:**
  - Bãi giảng đường có mái che xanh (thấy trên ảnh vệ tinh), dock sạc và chừng mười xe đỗ.
  - Mặt bắc giảng đường có băng cửa kính và lõi thang kính xanh.
  - Ô đỗ của N-05 sáng màu bạc hà khi xe dựng ngay ngắn.
  - Điện thoại dời tới phía trên xe; màn trong suốt làm khung chụp có bốn góc.
- **Chữ:**
  - tiêu đề "Khóa xe là tiền dừng";
  - câu phụ "Đỗ ngoài bãi thì chưa khóa được, app sẽ báo bãi gần nhất.";
  - thẻ chốt "Đã khóa xe · 3.300đ · Bãi ký túc xá → Bãi giảng đường", dưới là dòng cách tính "2.000đ mở khóa + 1.000đ (2 phút) + 300đ (0,3 km)";
  - bỏ câu so thời gian đi bộ (audit 13/12): app thật không có dòng này, và đặt 3.300đ cạnh 4 phút đi bộ dễ phản tác dụng.
- **Khổ dọc 390:** góc cao giữ ô đỗ và xe trong nửa trên khung. Thẻ đáy hiện thẻ chốt "Đã khóa xe · 3.300đ" và dòng tuyến.

### Chương 5 · Ra đường lớn · `/#ra-duong-lon`

- **Thông điệp:** Scooter điện chỉ chạy trong khuôn viên. Muốn sang cơ sở khác thì đi xe đạp điện hoặc xe đạp.
- **Lời hứa và chỗ dựa:**
  - Vùng hoạt động theo loại xe: scooter điện chỉ trong khuôn viên từng Cơ sở, còn xe đạp điện và xe đạp gồm cả tuyến giữa các Cơ sở (FR-30);
  - mở khóa xe đạp điện phải kèm ảnh đội mũ bảo hiểm, có AI chấm (FR-48).
- **Máy quay:**
  - Cảnh mở ở buổi chiều, máy ngang tầm mắt ở Bãi quảng trường, nhìn về sảnh N1. Xe đạp điện N-12 đứng trọn giữa khung, trước điện thoại (cổng b đổi mã N-07 cũ cho khớp bộ số); điện thoại hiện màn chụp ảnh đội mũ.
  - Máy cẩu một cú liền lên trên Cơ sở N, như đã tả ở mục "Cú đổi thang".
  - Ở độ cao chừng 150 m, vạch Vùng hoạt động của scooter điện hiện thành một đường sáng chạy theo ranh khuôn viên, kể cả nhánh qua cầu sang KTX. Xe đạp điện vượt qua vạch, đi ra đường Nguyễn Văn Linh.
- **Vật thể và chuyển động:** Bãi quảng trường và chữ UEH ở quảng trường; scooter đỗ lại trong bãi; xe đạp điện N-12; xe buýt nội bộ đỗ trước sảnh N1; ranh khuôn viên; nền thành phố mọc dần.
- **Chữ:**
  - tiêu đề "Ra khỏi trường thì đi xe đạp điện";
  - câu phụ "Nhớ mang mũ bảo hiểm, app không thấy mũ trong ảnh thì không mở khóa.";
  - trên cú cẩu chỉ một nhãn "Scooter điện chỉ chạy trong vạch", neo trên vạch; không gắn nhãn mã xe cho xe đạp điện;
  - điện thoại hiện màn chụp ảnh đội mũ, có khung hình chiếc mũ, không có mặt người. Đầu màn có dòng nhỏ "Đi tới: Bãi cổng chính B", vì Lan đã chọn điểm đến từ trước khi mở khóa; con số của chuyến để dành cho chương 6.
- **Khổ dọc 390:** chữ ở trên. Thẻ đáy hiện màn chụp ảnh đội mũ: vòng tròn có mũ, "Đi tới: Bãi cổng chính B", nhãn "Đã thấy mũ". Khi máy lên cao, Cơ sở N nằm giữa khung dọc; thẻ đáy rời khung lúc máy bắt đầu cẩu.

### Chương 6 · Sang cơ sở B, A · `/#sang-co-so-b-a`

- **Thông điệp:** Chọn điểm đến thì biết trước đường đi, thời gian và số tiền, trước cả khi mở khóa. Sang Cơ sở B là 8,1 km, chừng 35 phút, 13.800đ. Đi đúng đường app vẽ thì tiền km giữ như báo trước; tiền phút theo thời gian đi thật.
- **Lời hứa và chỗ dựa:**
  - tuyến gợi ý, thời gian và cước ước tính hiện trước khi mở khóa: FR-11;
  - đi đúng tuyến thì km tính theo tuyến gợi ý: FR-14;
  - tuyến lấy từ `routes-abn.json`: xe đạp điện N → B dài 8.099 m;
  - cước tính bằng hàm Cước với giá sinh viên của xe đạp điện: 1.000đ mở khóa + 8.750đ (35 phút × 250đ) + 4.050đ (8,1 km × 500đ) = 13.800đ;
  - 35 phút là ước tính với tốc độ trung bình chừng 14 km/h, nên ghi "chừng". Con số thật do cách ước tính thời gian của FR-11 quyết. Ví bị trừ đúng số ước tính vì chuyến trong truyện hết đúng 35 phút; trang không viết điều này thành cam kết, vì FR-14 chỉ giữ phần km;
  - điểm lái 92/100 vì một lần phanh gấp: FR-52;
  - xe đạp B → A dài 4,3 km, chừng 20 phút: `routes-abn.json`;
  - Bãi cổng chính B và Bãi cổng chính A có trong seed.
- **Máy quay:**
  - Mở ở cuối cú cẩu, máy đứng trên Cơ sở N. Tuyến gợi ý vẽ dần trên sa bàn từ N tới B trước khi xe chạy, cùng lúc thẻ ước tính hiện ở đầu tuyến.
  - Máy bay theo xe đạp điện trên sa bàn (chọn 29/11), ở tầm vài trăm mét, có tilt-shift. Xe đi đúng đường đã vẽ.
  - Tới B, máy vòng quanh cụm nhà B một phần tư vòng; thẻ chốt hiện. Sau đó xe đạp nối sang A.
- **Vật thể và chuyển động:** sa bàn bản C (lai), người làm đồ án chọn ngày 13/12/2026 trong ba bản thử:
  - nền bản đồ in phủ kín mặt bàn: đường trắng, sông kênh, mảng xanh, khối nhà trắng ngà kiểu mô hình kiến trúc, thấp dần khi xa tuyến; dải phố dọc tuyến N → B → A có màu và chi tiết hơn nền;
  - ba Cơ sở N, B, A nhô lên thành bệ có vách đất, đặt đúng vị trí thật; tuyến leo theo vách lên bệ;
  - nhà quanh B, A hạ thấp để tháp cơ sở nổi lên; chữ UEH trên nóc B phóng gần gấp đôi thật để đọc được từ máy bay;
  - OSM thiếu số tầng, nên chiều cao nhà gán theo diện tích; mái giảm bão hòa để tuyến nổi lên;
  - xe trên sa bàn phóng to so với thật để nhìn thấy được ở tầm vài trăm mét;
  - tuyến là nét mảnh có quầng cùng màu, không viền trắng;
  - dựng bằng script từ dữ liệu OSM trong `tools/models`, cùng hình học với lớp bản đồ ở chương 7.
  Bỏ bản A (đảo trên nền trống, nén quãng đường) và bản B (dải phố trên nền trống, nhìn từ cao bị trống trang). Phải có:
  - Cơ sở N, B, A nhận ra ngay nhờ hình khối và nhãn;
  - kênh và cầu;
  - đường lớn có xe chạy theo làn;
  - một dấu nhỏ trên tuyến ở chỗ phanh gấp, ngay trước B, không đặt giữa vòng xoay (dễ đọc thành đảo giao thông); khổ ngang có nhãn "Phanh gấp";
  - không còn hộp xám không tên.
- **Chữ:**
  - tiêu đề "Biết giá trước khi mở khóa";
  - câu phụ "Đi đúng đường app vẽ thì tiền km không đổi, đi lệch thì tính theo km thật.";
  - thẻ ước tính ở đầu tuyến (như khung đã duyệt ở cổng b): số tiền "13.800đ" làm tiêu đề, ba dòng dưới "Tới Bãi cổng chính B", "8,1 km · chừng 35 phút", "Tính trước khi mở khóa";
  - tới B, thẻ chốt "Đã khóa xe · 13.800đ", dòng dưới "35 phút · 8,1 km" như biên lai, rồi "Điểm lái 92/100"; không ghi "đúng số ước tính";
  - nhãn trên tuyến: "Xe đạp điện · chừng 35 phút", "B → A · xe đạp chừng 20 phút", và "Phanh gấp" ở dấu phanh (chỉ khổ ngang).
- **Khổ dọc 390:** máy xoay để tuyến N → B chạy dọc khung, mỗi khung có điểm đặt máy riêng để thẻ đáy không che N, B hay tháp B. Khung bay theo xe bám gần để xe cao chừng 75 px. Chữ ở trên, thẻ ước tính và thẻ chốt ở đáy.

### Chương 7 · Bản đồ xe · `/#ban-do-xe`

- **Thông điệp:** Xem ngay bãi nào còn xe, giá bao nhiêu, rồi đăng nhập để thuê.
- **Lời hứa và chỗ dựa:**
  - số xe từng bãi, lấy lúc mở trang: `/public/map`;
  - giá ví dụ của ba loại xe: `/public/tariffs`;
  - "Đăng nhập để thuê xe": FR-06;
  - bấm chấm xe thì mở thẻ xe như trong app: FR-07.
- **Máy quay:** máy chúc dần tới thẳng đứng, chuyển sang chiếu song song rồi dừng hẳn. Khung cuối trùng lớp MapLibre bấm được, lệch dưới 8 px ở 1440 (dùng lại `landingView.ts`).
- **Vật thể:** bốn ghim bãi của Cơ sở N (Bãi ký túc xá, Bãi giảng đường, Bãi tòa N1, Bãi quảng trường) và các bãi ở A, B, đều mang số thật; chấm xe theo loại. Theo cổng b:
  - không vẽ tuyến của chương 6 trên bản đồ;
  - chấm xe xếp thành lưới nhỏ quanh tâm bãi, vì ô đỗ thật cách nhau 0,78 m, chưa tới 2 px ở mức phóng này, nên vẽ đúng chỗ thì chấm chồng thành vệt;
  - ghim mỗi bãi đứng ngay trên cụm xe của chính bãi đó, nhấc lên theo bán kính cụm;
  - khổ dọc phóng xa hơn để cụm Cơ sở N không đè nút đăng nhập.
- **Chữ:**
  - tiêu đề "Bãi nào còn xe";
  - câu phụ "Xem xe không cần đăng nhập, lúc thuê mới cần email trường." (FR-06);
  - bảng bốn bãi;
  - giá ví dụ của ba loại xe;
  - nút "Đăng nhập để thuê xe".
- **Khổ dọc 390:** bản đồ ở nửa trên. Bảng trượt từ đáy giữ bộ lọc, một dòng giá và nút đăng nhập.

Sau chương 7, trang cuộn như trang thường: bảng giá chi tiết, câu hỏi thường gặp, chân trang.

**Mức đời sống: chốt mức 1 ở cổng b** (agent giám đốc thẩm mỹ cũng khuyên mức 1).
- **Mức 1, dùng:** chỉ có xe và đồ vật: xe đội ta chạy theo làn, xe buýt nội bộ, lá rơi, mặt nước gợn, bóng lá lay.
- **Mức 2, bỏ:** thêm người đi bộ. Bản thử mức 2 có người ma-nơ-canh ở chương 4 và người lái ở cự ly gần, đều bị soát đánh trượt. Luật dưới đây giữ lại cho lần sau nếu cần người:
  - Người phải dựng chất lượng cao, đứng cách máy từ 15 m trở lên.
  - Không thấy mặt: người quay lưng, đi nghiêng hoặc ngược sáng; mặc đồ sinh viên thường.
  - Dựng bằng script, có dáng đi bộ. Không có người lái xe ở cự ly gần.
- Ở cả hai mức, chuyển động nền tắt khi người xem bật giảm chuyển động.

**Bộ số trên trang (số tạm cho bản thử).**
- **Chương 1, lúc 7:52:** Bãi ký túc xá có 5 xe đỗ: N-03 pin yếu 14%, N-04 scooter điện 57%, N-05 scooter điện 82%, N-07 xe đạp điện 76%, N-08 xe đạp.
- **Chương 3–4:** N-05 chạy 0,3 km trong chừng 1 phút 15 giây; cước tính 2 phút, thành 3.300đ. Pin còn 81% khi tới Bãi giảng đường.
- **Chương 5–6:** buổi chiều, xe đạp điện N-12 ở Bãi quảng trường, pin 82%, còn khoảng 33 km (40 km khi đầy pin). Tuyến tới Bãi cổng chính B dài 8.099 m, chừng 35 phút, cước 13.800đ; điểm lái 92/100.
- **Chương 7:** số thật lúc mở trang. Bản thử dùng mục "Bộ số mẫu thống nhất".
- **Mã xe:** đánh theo seed của story 3.7. Bãi ký túc xá đứng đầu danh sách bãi, nên N-01 tới N-08 nằm ở KTX. Seed chưa sửa, nên các số trên ghi là "số tạm".

**Cú chuyển giữa các chương.**
- **0 → 1:** máy đi xuống gò cỏ; chữ chương 0 mờ đi trong lúc máy đi; điện thoại trượt vào từ mép.
- **1 → 2:** máy dolly vào hộp điều khiển N-05, nơi có nhãn QR, hậu cảnh nhòe dần, thẻ xe trên điện thoại đổi thành màn quét.
- **2 → 3:** máy lùi ra sau xe và nâng lên tầm bám; xe lăn bánh.
- **3 → 4:** xe giảm tốc vào bãi; máy nhả khỏi xe và lên cao.
- **4 → 5:** máy lướt từ Bãi giảng đường sang Bãi quảng trường, chừng 100 m dọc đường bắc; nắng xoay từ sáng sang chiều.
- **5 → 6:** cú cẩu đổi thang kết thúc trên Cơ sở N; tuyến gợi ý vẽ dần, rồi máy bắt đầu bám xe đạp điện.
- **6 → 7:** máy chúc thẳng đứng, sa bàn ép phẳng thành bản đồ, giao diện bản đồ trượt vào từ mép trái.

**Mô hình cần dựng.** Mức chi tiết tính theo cự ly gần nhất mà máy chạm tới. Mọi mô hình dựng bằng script trong `tools/models` theo ảnh thật; riêng scooter lấy từ CAD.

| Mô hình | Chương | Mức chi tiết | Ghi chú |
| --- | --- | --- | --- |
| KTX Green Living Hub | 0–3 | Cao ở mặt sân trong; giản lược mặt đông nam | Theo `.working/redo5/ktx-chi-tiet.md` (story 14.9) |
| Sân trong KTX: gò cỏ, bậc gỗ, bảng tên, đèn, cây, bồn hoa | 0, 1 | Cao | Vật lặp dùng instancing |
| Rạch, cầu, đường bao, đường nội bộ | 3, 5 | Vừa | Mặt nước có gợn và phản chiếu |
| Scooter điện N-05 | 1–4 | Cao nhất | Từ CAD STEP "#12 xe điện"; có bản rút gọn cho xe ở xa |
| Xe đạp điện kiểu Việt Nam | 1, 5, 6 | Cao | Theo `.working/redo5/xdd-chi-tiet.md` (story 14.10) |
| Xe đạp | 1, 6 | Vừa | Chắn bùn, giỏ, yên, màu đội xe |
| Xe buýt nội bộ UEH | 3, 5 | Vừa | Theo ảnh xe buýt ở N1 |
| Cơ sở N | 3–6 | Cao dọc tuyến; thấp ở phần còn lại | Mô hình đã có, dời về đúng vị trí (độ lệch 63 m, xem `deferred-work.md`) |
| Bãi xe, dock, ô đỗ | 1, 2, 4 | Vừa | Bãi giảng đường có mái che xanh |
| Sa bàn thành phố A–B–N, bản C | 5, 6, 7 | Bệ ba cơ sở và dải phố dọc tuyến cao; nền bản đồ in thấp | Script từ OSM (`saban-tuyen`, `saban-nen`); chung hình học với lớp bản đồ ở chương 7 |
| Điện thoại nổi | 1–5 | HTML | Đã có (PhoneHud) |

**Rủi ro cần soát khi dựng.**
- **Ngược sáng lúc 7:52:** mặt sân trong dễ thành phẳng và tối. Phải nướng đủ ánh sáng trời và nắng dội, rồi soát cùng góc với ảnh Tuổi Trẻ, kể cả dưới ánh sáng giống ảnh.
- **Cú đổi thang ở chương 5** là chỗ khó nhất trang. Hai bộ ánh sáng, việc đổi mức chi tiết và phần nền thành phố mọc thêm đều phải giấu dưới lớp tilt-shift.
- **Trần 4 MiB cho lượt tải đầu:** KTX, sân trong và N-05 đều rơi vào chương 0–2.
- **Khung dọc 390 chật** ở chương 1 (năm xe đứng cạnh nhau) và chương 4.
- **Khung cuối chương 7** phải trùng lớp MapLibre.

**Phần giữ lại từ bản 27/11–30/11:**
- điện thoại nổi HTML;
- rig máy quay;
- máy bay theo xe đạp điện;
- hạ cánh vào MapLibre và `landingView.ts`;
- mặt nổi và tuyến A–B–N;
- thanh điều hướng viên thuốc giữ suốt các cảnh;
- nhãn QR trầy, khóa bánh và dải đèn của N-05.

**Phần bỏ:**
- studio và bệ trưng bày ba loại xe ở nhịp 0 (ba loại xe nay đứng thật ở Bãi ký túc xá, chương 1);
- điện thoại khổng lồ ở nhịp 0;
- chương "Giữa hai tiết" và chuyến Bãi giảng đường → Bãi tòa N1 (0,5 km, 3.500đ), bỏ ở cổng a ngày 13/12/2026. Trên mặt bằng thật hai bãi chỉ cách nhau chừng 100 m, còn số 0,5 km đo trên bản thử khối xám, vốn to gấp 1,7 lần thật. Ý biết trước số tiền và điểm lái chuyển sang chương 6.

**Bản thử ở cổng b (13/12/2026).** Bản thử nằm ở `/dev/thu-chuong?c=<mã>` và `/dev/thu-ban-do` trong `web/`, không đụng trang `/`. Mỗi chương có một khung hình thật, đủ ánh sáng, bóng và vật thể, chụp ở 1440×900 và 390×844; ảnh và hai lượt soát nằm ở `.working/redo5/cong-b/`. Mọi khung qua ba lượt soát của agent giám đốc thẩm mỹ trước khi trình. Sáu lỗi chặn đã gỡ hết.

Điểm còn yếu, không chặn, chuyển vào story dựng cảnh:
- phố ở khung bay theo xe (chương 6) còn là hộp có ô cửa đóng dấu giống nhau;
- N1 ở chương 3 và chương 5 dùng hai vật liệu khác nhau, vì nằm trong `campus-n.glb` mà bản thử không được sửa;
- chương 0: lưới cửa và nắng 7:52 mới sửa được một phần so với ảnh thật;
- chương 2 chưa có tường trắng và kính sảnh phía sau, chưa có chốt khóa bánh;
- chương 3 chưa thấy rõ rạch, chưa có xe đạp chạy ngược chiều;
- bản thử dùng ánh sáng thời gian thực; bản dựng thật nướng ánh sáng bằng script theo luật trong DESIGN.md.

## Dashboard và KPI

Web quản trị theo dõi số hành động được, không phải số phù phiếm: mỗi số có mốc so sánh hoặc ngưỡng, và bấm được tới chỗ xử lý. Hình tham chiếu: dải số, khối "Trước cao điểm" và hàng việc ở `mockups/admin-desktop.html` màn 1; ba tab báo cáo ở `mockups/admin-reports.html`. Nguồn, định nghĩa và căn cứ của từng khối nằm ở `.working/redo4/dashboard-audit.md`; năm thay đổi của audit đã áp vào màn mẫu ngày 28/11/2026. Mọi khối dưới đây là phần hiển thị dựng trên dữ liệu FR sẵn có, không cần FR mới. Ngưỡng có ghi [giả định] là đề xuất của audit, chờ xác nhận ở cổng 1.

| Khối | Định nghĩa ngắn | Ngưỡng | Ở đâu |
| --- | --- | --- | --- |
| K1 Xe dùng được | Xe không ở trạng thái pin yếu, bảo trì, mất kết nối ÷ tổng xe của cơ sở | ≥ 90% (37 xe thì cần ít nhất 34); đỏ dưới 85% [giả định] | Dải số màn giám sát ("33/37 · cần ít nhất 34"); tab Vận hành lúc cao điểm |
| K2 Bãi hết xe | Thời gian liên tục một bãi không còn xe sẵn sàng; công suất bãi = đang đỗ ÷ sức chứa | Trong cao điểm: vàng từ 30 phút, đỏ từ 60 phút; ngoài cao điểm 120 phút | Dải số ("Bãi hết xe 25 phút · Tòa N1 · hạn 60 phút"); bảng bãi ở tab Vận hành; panel bãi 3D |
| K3 Hàng việc có tuổi và hạn | Cảnh báo, báo hỏng, cờ vi phạm gộp một danh sách | Xem bảng hạn bên dưới | Hàng việc; ô "Việc quá hạn" trên dải số |
| K4 Cao điểm kế tiếp | Lượt thuê dự báo so với xe sẵn sàng ở từng bãi | Dự báo lớn hơn số xe thì "thêm xe"; số xe từ gấp đôi dự báo thì "bớt xe" | Khối "Trước cao điểm"; bảng bãi tab Vận hành |
| K5 Xe điện cần sạc | Số xe dưới 20% và số xe 20–30% | Dưới 20% đỏ; 20–30% vàng [giả định] | Khối "Trước cao điểm" |
| K6 Xe nằm không | Thời gian từ chuyến gần nhất của xe sẵn sàng | ≥ 24 giờ trong ngày học [giả định] | Khối "Trước cao điểm"; cột trong danh sách xe |
| K7 Nguy cơ hỏng chưa kiểm tra | Xe đứng đầu danh sách nguy cơ hỏng chưa vào bảo trì | Hiện 3 xe đầu [giả định] | Khối "Trước cao điểm"; màn Nguy cơ hỏng |
| K8 Chuyến mỗi xe mỗi ngày | Chuyến ÷ xe dùng được ÷ ngày, theo loại xe, trung bình trượt 7 ngày | Dưới 1 đỏ; 2–6 bình thường [giả định]; trên 8 vàng | Tab Vận hành |
| K9 Tỉ lệ sử dụng xe | Phút có chuyến ÷ phút xe không bảo trì, không mất kết nối | Khung cao điểm trên 70% là thiếu xe, dưới 10% là thừa [giả định] | Tab Vận hành |
| K10 Thời gian xử lý | Trung vị tới lúc nhận việc và tới lúc xong, theo loại việc | Theo bảng hạn của K3 | Tab Vận hành ("Báo hỏng nặng · trung vị 20 giờ · hạn 48 giờ") |
| K11 Doanh thu mỗi xe mỗi ngày, tỉ lệ hoàn tiền | Doanh thu sau hoàn ÷ xe dùng được ÷ ngày, theo loại xe; tiền hoàn ÷ doanh thu | So kỳ trước; tỉ lệ hoàn trên 3% là cần xem [giả định] | Tab Doanh thu (chỉ Quản trị viên) |
| K12 Nhóm hành vi | Tỉ trọng người, chuyến, doanh thu của từng nhóm; lọc loại người thuê và loại xe | Đánh dấu nhóm có tỉ trọng chuyến gấp đôi tỉ trọng người trở lên [giả định] | Tab Nhóm hành vi (chỉ Quản trị viên) |

**Hạn xử lý trong hàng việc (K3).**

| Loại việc | Nhận việc trong | Xong trong |
| --- | --- | --- |
| Xe di chuyển khi không có chuyến | 5 phút [giả định] | — |
| Xe ra khỏi vùng hoạt động | 10 phút [giả định] | — |
| Xe đổ, mất kết nối, pin dưới 20% | 2 giờ | Trước cao điểm kế tiếp |
| Báo hỏng nặng | Trong ca, 4 giờ [giả định] | 48 giờ |
| Báo hỏng nhẹ | 1 ngày [giả định] | 7 ngày [giả định] |
| Cờ vi phạm chờ xét | — | 24 giờ [giả định] |

**Bố cục màn giám sát.** Dải ba số luôn hiện: K1, K2, và số việc quá hạn kèm việc cũ nhất. Khối "Trước cao điểm" ghi giờ cao điểm kế tiếp và dự báo, rồi các dòng K4, K5, K7, K6. Hàng việc chiếm góc phải. Tab Vận hành có bộ lọc cơ sở, loại xe và kỳ; hàng số K8, K9, K1 lúc cao điểm, K10; biểu đồ chuyến theo giờ (thực tế nét liền, dự báo nét đứt phủ cả giờ đã qua, đường cùng thứ tuần trước, dải cao điểm); bảng bãi; lưới dự báo 7 ngày theo bãi. Tab Doanh thu: doanh thu sau hoàn so kỳ trước, K11 theo loại xe, tỉ lệ hoàn tiền kèm số khiếu nại chờ, cột chồng theo ngày có đường tổng kỳ trước, bảng loại xe, nút xuất Excel. Tab Nhóm hành vi: K12 kèm "Đọc nhanh" gợi ý điều bảng giá làm được và nút "Mở bảng giá".

**Bộ số mẫu thống nhất** cho mọi màn mẫu, bảng phân cảnh và bản thử (bản 13/12/2026, thay bộ ba bãi cũ). Đây là số minh họa; seed thật do story 3.7 sửa.

Toàn hệ thống có 50 xe. Cơ sở N có 37 xe ở 4 bãi; theo loại xe vẫn là 15 scooter điện, 12 xe đạp điện, 10 xe đạp.

*Lúc nạp seed, đầu ngày:*

| Bãi | Sức chứa | Xe | Scooter điện | Xe đạp điện | Xe đạp |
| --- | --- | --- | --- | --- | --- |
| Bãi ký túc xá | 16 | 8 | 5 | 2 | 1 |
| Bãi giảng đường | 20 | 10 | 4 | 3 | 3 |
| Bãi tòa N1 | 16 | 10 | 3 | 4 | 3 |
| Bãi quảng trường | 16 | 9 | 3 | 3 | 3 |

*Lúc 8:10 sáng thứ Sáu 27/11, khi Hùng mở ca* (sau đợt sinh viên ký túc xá đi học):
- 26 xe sẵn sàng: 11 scooter điện, 8 xe đạp điện, 7 xe đạp;
- 2 đặt giữ, 5 đang chạy, 1 pin yếu, 2 bảo trì, 1 mất kết nối;
- K1 là 33/37.

Theo loại xe:
- scooter điện 15 = 11 sẵn sàng + 1 đặt giữ + 2 đang chạy + 1 pin yếu (N-03);
- xe đạp điện 12 = 8 sẵn sàng + 1 đặt giữ + 2 đang chạy + 1 bảo trì;
- xe đạp 10 = 7 sẵn sàng + 1 đang chạy + 1 bảo trì + 1 mất kết nối.

| Bãi | Đỗ / sức chứa | Sẵn sàng (scooter điện, xe đạp điện, xe đạp) | Còn lại |
| --- | --- | --- | --- |
| Bãi ký túc xá | 4/16 | 3 (1, 1, 1) | N-03 pin yếu |
| Bãi giảng đường | 16/20 | 14 (6, 4, 4), có N-05 Lan vừa trả | 1 đặt giữ, 1 bảo trì |
| Bãi tòa N1 | 3/16 | 0; hết xe sẵn sàng 25 phút | 1 đặt giữ, 1 bảo trì, 1 mất kết nối |
| Bãi quảng trường | 9/16 | 9 (4, 3, 2) | — |

## Inspiration & Anti-patterns

- **Lấy từ Lime, Dott:** giá hiện ngay trên thẻ xe trước nút quét; màn quét luôn có đèn pin và lối nhập mã; chỗ được đỗ hiện trên bản đồ bằng ghim có ký hiệu.
- **Lấy từ Bird, Dott:** không cho kết thúc chuyến thì nói vì sao và làm gì tiếp, có lối đi tiếp.
- **Lấy từ Lime:** kết thúc chuyến có cách tính tách từng khoản.
- **Lấy từ ATOM Mobility:** trạng thái xe đi kèm quy tắc cho thuê (xe không dùng được bị ẩn khỏi bản đồ người thuê); lệnh từ xa báo gửi được hay thất bại.
- **Lấy từ Wunder, Joyride:** báo hỏng từ mọi nguồn về một chỗ; màn hình chính của nhân viên chỉ vài số có ngưỡng.
- **Lấy từ Stephen Few, NN/g:** mỗi số có mốc so sánh; tránh đồng hồ kim và biểu đồ tròn; xác nhận chỉ dùng cho thao tác nguy hiểm.
- **Lấy từ WareTrack (hình tham khảo người làm đồ án gửi 05/11):** cảnh 3D phủ màn với các bảng nổi trắng cho màn giám sát.
- **Lấy từ Apple (chữ):** nhãn gọi tên bước, tiêu đề nói lý do; tiêu đề ngắn, con số và điều kiện xuống câu phụ.
- **Bỏ: bản v3 "Tín hiệu từ xe"** (chín nhịp, mỗi nhịp một khối sa bàn mới và vài thẻ số): người làm đồ án thấy chưa đủ wow, khó hiểu và rối.
- **Bỏ: hai bản thử đầu (`.working/story`, `.working/story-v2`):** đơn điệu, phẳng, cảnh không làm người xem muốn dùng dịch vụ.
- **Bỏ: Tjuvholmen 3D:** quá nhiều nút và nội dung trên một màn.
- **Bỏ: khuôn câu đối xứng và "không chỉ…":** đã thành thứ để nhại (Oryzo nhại đúng kiểu này).
- **Bỏ: các KPI của nhà vận hành lớn không hợp quy mô này:** lợi nhuận mỗi chuyến, năng suất điều chuyển, mức pin trung bình, bảng xếp hạng nhân viên (lý do ở `dashboard-audit.md` mục 2.4).

## Key Flows

Năm hành trình theo PRD §2.3, giữ đúng tên nhân vật. Bối cảnh và số liệu lấy theo màn mẫu để các bề mặt khớp nhau. Flow 2 có hình ở `mockups/app-flow.html` và `mockups/app-desktop.html`; Flow 3 và Flow 4 ở `mockups/admin-desktop.html` (màn 3 và màn 1, 2) và `mockups/admin-3d.html`; Flow 5 ở `mockups/admin-reports.html`. Flow 1 chỉ có spine.

### Flow 1: Khoa, tân sinh viên, đăng ký và nạp tiền lần đầu (UJ-1)

1. Khoa thấy mã QR trên một chiếc xe ở cổng trường và quét bằng camera điện thoại. Chưa đăng nhập nên Khoa vào phần dành cho Khách: bản đồ xe và thẻ xe.
2. Khoa chạm một chấm xe; thẻ xe hiện pin, quãng còn đi được và giá. Nút chính của thẻ là "Đăng nhập để thuê xe".
3. Khoa mở "Bảng giá" để xem giá ba loại xe theo loại người thuê.
4. Ở màn đăng nhập, Khoa chọn đăng ký, nhập email @st.ueh.edu.vn và mật khẩu, đồng ý điều khoản, cấp quyền vị trí.
5. Màn kích hoạt nhắc kiểm tra hộp thư. Khoa nhập mã OTP; nếu chưa nhận được thì bấm gửi lại mã.
6. Tài khoản hiện loại "Sinh viên". Khoa vào bản đồ xe, lúc này có số dư 0đ và nút Quét.
7. Khoa mở Ví, chọn nạp 50.000đ và được chuyển sang trang cổng thanh toán (VNPay sandbox).
8. **Cao trào:** Khoa quay về màn kết quả nạp tiền. Số dư hiện 50.000đ, giao dịch nạp nằm đầu danh sách, và thẻ số dư trên bản đồ ghi đủ điều kiện mở khóa.

Lỗi: đăng ký bằng Gmail thì bị từ chối kèm lời nhắc dùng email trường. Mã OTP sai hoặc hết hạn thì có lời báo và nút gửi lại. Nạp tiền thất bại thì giao dịch bị hủy, số dư giữ nguyên.

### Flow 2: Lan, sinh viên năm hai ở ký túc xá, đi học buổi sáng và sang Cơ sở B buổi chiều (UJ-2)

Lan đi hai chuyến. Chuyến 1 bằng scooter N-05, trang mở đầu kể ở chương 0–4. Chuyến 2 bằng xe đạp điện, trang mở đầu kể ở chương 5–6. Màn mẫu `mockups/app-flow.html` và `mockups/app-desktop.html` còn vẽ chuyến cũ Bãi giảng đường → Bãi tòa N1 (0,5 km, 3.500đ) lúc 7:52; spine thắng, màn mẫu chỉ để tham khảo bố cục. Số dư đầu ngày là 44.600đ.

**Chuyến 1, buổi sáng: Bãi ký túc xá → Bãi giảng đường, không chọn điểm đến**

1. 7:52, Lan xuống sảnh ký túc xá và mở app. Bản đồ xe hiện bốn bãi có ghim P và số xe. Ghim Bãi ký túc xá ghi 4: N-03 pin 14% không hiện.
2. Lan chạm chấm N-05, cách khoảng 30 m. Thẻ xe hiện "Pin 82% · còn khoảng 21 km" và giá "2.000đ mở khóa, 500đ/phút · 1.000đ/km".
3. Lan không chọn điểm đến mà bấm luôn "Quét để mở khóa". Nhãn QR bị trầy, nên Lan nhập mã N-05 in ngay dưới nhãn.
4. Màn "Đang mở khóa N-05" chờ xe xác nhận, tối đa 30 giây; đèn trên xe chuyển từ đỏ sang bạc hà.
5. Lan đi theo đường bao, qua cầu, lên đường bắc. Màn chuyến hiện cước tạm tính cỡ lớn, tăng theo thời gian và mét đã đi: 2.500đ ngay sau khi mở khóa, 3.300đ khi vào bãi (01:15, 0,3 km).
6. Tới Bãi giảng đường, Lan bấm "Kết thúc chuyến", chụp ảnh xe đã dựng ngay ngắn. Màn "Đang khóa xe" chờ xe xác nhận.
7. Màn kết thúc chuyến hiện:
   - "Đã khóa · đỗ ngay ngắn";
   - cước 3.300đ, cách tính "2.000đ mở khóa + 1.000đ (2 phút) + 300đ (0,3 km)";
   - "Đã trừ từ ví, còn 41.300đ".

   Lan vào lớp kịp giờ.

**Chuyến 2, buổi chiều: Bãi quảng trường → Bãi cổng chính B, có chọn điểm đến**

8. Buổi chiều, Lan có tiết ở Cơ sở B. Lan mở app ở quảng trường. Scooter điện chỉ chạy trong khuôn viên, nên Lan chạm vào một xe đạp điện ở Bãi quảng trường. Thẻ xe hiện "Pin 82% · còn khoảng 33 km" và giá "1.000đ mở khóa, 250đ/phút · 500đ/km".
9. Lan bấm "Chọn điểm đến", chọn Bãi cổng chính B. Bản đồ vẽ tuyến gợi ý. Cước ước tính 13.800đ hiện cỡ lớn, kèm "8,1 km · khoảng 35 phút" và câu "Đi đúng đường này và trả ở Bãi cổng chính B thì km tính theo đường gợi ý."
10. Lan bấm "Quét để mở khóa". Vì là xe đạp điện, app mở màn "Đội mũ bảo hiểm rồi chụp một ảnh". AI chấm trong tối đa 10 giây; chưa thấy mũ thì mời chụp lại hoặc hủy.
11. Ảnh qua, camera quét mở ra, Lan đưa mã QR vào khung. Màn "Đang mở khóa" chờ xe xác nhận, tối đa 30 giây.
12. Màn chuyến hiện cước tạm tính cỡ lớn, nhãn "Đúng tuyến" và bản đồ tuyến thu gọn tới Bãi cổng chính B. Lan ra đường Nguyễn Văn Linh, đi đúng đường app vẽ.
13. Tới bãi, Lan bấm "Kết thúc chuyến". GPS nằm trong bán kính bãi nên màn chụp ảnh trả xe mở ra; Lan chụp cả chiếc xe. Màn "Đang khóa xe" chờ xe xác nhận, tối đa 30 giây.
14. **Cao trào:** màn kết thúc chuyến hiện:
    - "Đã khóa · đỗ ngay ngắn";
    - cước chuyến 13.800đ, đúng bằng số ước tính, kèm cách tính "1.000đ mở khóa + 8.750đ (35 phút) + 4.050đ (8,1 km)";
    - "Đã trừ từ ví, còn 27.467đ";
    - điểm lái 92/100 vì một lần phanh gấp.

    Lan bấm "Xem chỗ phanh gấp trên lộ trình", rồi đánh giá chuyến hoặc bỏ qua.

Lỗi: dừng ngoài bán kính bãi hoặc trong vùng cấm đỗ thì hộp thoại "Chưa trả xe ở đây được" chỉ bãi gần nhất và cho tiếp tục chuyến. Số dư dưới 10.000đ thì hộp thoại từ chối mở khóa có nút nạp tiền. Xe không phản hồi sau 30 giây thì màn thất bại cho thử lại hoặc chọn xe khác, không trừ tiền. Xe bị xếp báo hỏng nặng giữa chuyến thì hộp thoại "Trả xe này ở bãi gần nhất" chen ngang màn chuyến.

### Flow 3: Giảng viên Minh khiếu nại một chuyến bị tính cước cao (UJ-3)

Bối cảnh của màn mẫu: chuyến E-05 bằng xe đạp điện từ Cơ sở N sang Cơ sở B ngày 25/11, 13,1 km, 52 phút, bị trừ 20.550đ; Minh tính theo bảng giá Giảng viên/Nhân viên.

1. Minh mở Lịch sử chuyến, chọn chuyến E-05.
2. Chi tiết chuyến hiện lộ trình trên bản đồ, cước và cách tính; Minh thấy mình bị tính km thực tế vì đi lệch tuyến.
3. Minh bấm "Gửi khiếu nại cước", ghi rằng hôm đó đường bị chặn nên phải đi vòng, và gửi. Màn báo đã gửi, chờ quản trị viên xử lý; khiếu nại hiện trong mục "Khiếu nại và báo hỏng" với trạng thái chờ xử lý.
4. Thảo (quản trị viên) mở "Khiếu nại cước", danh sách chờ xử lý. Khiếu nại của Minh đã được AI xếp loại "GPS nhiễu hoặc lộ trình sai" kèm tóm tắt hai đến ba câu.
5. Thảo mở khiếu nại: bản đồ đặt tuyến gợi ý 9,9 km cạnh tuyến đã đi 13,1 km; cước đã trừ "1.000đ mở khóa + 13.000đ (52 phút) + 6.550đ (13,1 km)"; nếu tính theo tuyến thì 18.950đ, chỉ đổi phần km.
6. Thảo chọn "Chấp nhận"; ô số tiền hoàn điền sẵn 1.600đ với gợi ý là chênh lệch giữa hai cách tính. Thảo bấm "Chấp nhận, hoàn 1.600đ".
7. **Cao trào:** Minh nhận thông báo kết quả khiếu nại; ví của Minh có giao dịch hoàn 1.600đ, và khiếu nại trong mục "Khiếu nại và báo hỏng" chuyển sang "đã chấp nhận".

Lỗi: chuyến đã có khiếu nại đang chờ thì không gửi thêm được và có lời báo. Thảo chọn "Từ chối" thì Minh cũng nhận thông báo kết quả. Thao tác hoàn tiền ghi nhật ký, không sửa xóa được.

### Flow 4: Hùng, nhân viên vận hành ca sáng (UJ-4)

1. Hùng đăng nhập web quản trị trên laptop; màn đầu là bản đồ đội xe Cơ sở N. Dải số cho thấy "Xe dùng được 33/37 · cần ít nhất 34", "Bãi hết xe 25 phút · Tòa N1" và một việc quá hạn.
2. Khối "Trước cao điểm" ghi Tòa N1 thiếu 7 xe, 2 xe cần sạc, 3 xe nguy cơ hỏng. Hùng mở màn Nguy cơ hỏng: chiếc xe đạp điện đứng đầu đã chạy hơn 150 km từ lần bảo trì trước và bị đổ ba lần. Hùng chuyển xe sang bảo trì.
3. Giữa ca, thông báo nổi "Xe chạy khi không có chuyến · N-08 · gần cổng Cơ sở N" hiện ở góc bản đồ; chuông tăng một, hàng việc có dòng mới "chờ 2 phút / nhận trong 5 phút".
4. Hùng bật công tắc sang Cảnh 3D; bấm thông báo nổi thì máy quay bay tới N-08, có cột sáng đỏ trên xe. Panel xe hiện N-08 đang chạy 11 km/h, không có chuyến nào.
5. Hùng bấm "Khóa xe". Vì xe đang chạy, panel mở bước hỏi lại: "Khóa N-08 khi xe đang chạy 11 km/h? Động cơ ngắt ngay." Hùng bấm "Khóa N-08".
6. **Cao trào:** Xe xác nhận lệnh; trong vòng 10 giây chấm N-08 đổi trạng thái trên cảnh 3D và bản đồ, dòng việc chuyển sang "Đang xử lý" với tên Hùng.
7. Hùng mở phiếu báo hỏng E-03 có ảnh lốp sau xẹp. Gợi ý AI ghi "Lốp · mức nặng · chỉ để tham khảo"; xe đã tự sang bảo trì. Hùng bấm "Xác nhận và nhận việc", sửa xong thì đóng phiếu và đưa xe ra khỏi bảo trì ở màn xe; người báo nhận được thông báo.
8. Cuối ca, Hùng mở dòng "Cờ vi phạm · chuyến N-05 · ảnh trả xe nghiêng", xem ảnh trong chi tiết chuyến và xác nhận vi phạm; vi phạm hiện trong hồ sơ người thuê.

Lỗi: sau 30 giây xe không xác nhận lệnh khóa thì panel báo thất bại, Hùng biết phải ra tận nơi. Đưa xe ra bảo trì khi còn phiếu nặng chưa xong thì bị chặn kèm lý do.

### Flow 5: Thảo, quản trị viên, chuẩn bị cho học kỳ mới (UJ-5)

1. Thảo mở Báo cáo thống kê, tab Nhóm hành vi, lọc loại người thuê "Sinh viên" và loại xe "Xe đạp điện". Dòng "Đọc nhanh" cho thấy nhóm đi liên cơ sở giờ cao điểm tuy ít người nhưng chiếm phần lớn số chuyến xe đạp điện.
2. Thảo bấm "Mở bảng giá", tạo bảng giá mới cho Sinh viên với ngày hiệu lực là ngày đầu học kỳ.
3. Thảo chuyển sang tab Vận hành, xem lưới dự báo 7 ngày theo bãi và khung giờ; các ô có dấu "+" cho biết bãi nên thêm xe. Dấu "+" dày nhất nằm ở Bãi ký túc xá trong khung 6:45–7:30 các ngày học, lúc sinh viên rời ký túc xá đi học; sau khung này bãi chỉ còn vài xe (8:10 sáng thứ Sáu còn 3 xe sẵn sàng, theo bộ số mẫu).
4. Thảo mở Danh sách xe, thêm 5 xe đạp để nhân viên đưa ra Bãi ký túc xá; mã QR và mã thiết bị được sinh tự động.
5. Cuối tháng, Thảo mở tab Doanh thu và bấm xuất Excel; tệp có mỗi dòng một chuyến.
6. **Cao trào:** Thảo mở Nhật ký thao tác, lọc theo thao tác đổi giá, và thấy chỉ có tên mình, kèm giá trị cũ, giá trị mới và thời điểm.

Lỗi: ngày hiệu lực ở quá khứ hoặc giá âm thì bảng giá không lưu và có lời báo ngay tại ô sai.
