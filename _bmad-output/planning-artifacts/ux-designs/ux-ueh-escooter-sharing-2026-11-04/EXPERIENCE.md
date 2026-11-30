---
name: Xe hai bánh UEH
title: "EXPERIENCE – Hệ thống chia sẻ xe hai bánh UEH"
status: final
created: 2026-11-04
updated: 2026-11-28
sources:
  - ../../prds/prd-ueh-escooter-sharing-2026-11-03/prd.md
  - ../../prds/prd-ueh-escooter-sharing-2026-11-03/addendum.md
  - .working/redo4/sitemap.md
---

# Xe hai bánh UEH: trải nghiệm

Tệp này ghi cách sản phẩm hoạt động: bề mặt, điều hướng, chữ, hành vi linh kiện, trạng thái, tương tác, trợ năng và các hành trình chính. Hình thức nằm ở `DESIGN.md`; token được gọi theo tên, ví dụ `{colors.mint}`. Chỉ ghi những gì còn hiệu lực sau lần làm lại thứ tư (từ 27/11/2026); lịch sử nằm ở `.memlog.md`. Mã FR, UC chỉ dùng trong tài liệu để truy vết, không bao giờ xuất hiện trên giao diện. Các điểm còn chờ người làm đồ án quyết định nằm ở `gate1-ux-open.md`.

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
| Trang mở đầu | Trang mở đầu: `mockups/storyboard.html` (7 nhịp), `mockups/landing-desktop.html` (nhịp 0, 3, 6 ở khổ 1440) | Đăng nhập, đăng ký, kích hoạt, quên mật khẩu, đặt mật khẩu mới, điều khoản |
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
- Số: tiền viết "3.500đ" (dấu chấm hàng nghìn, chữ đ thường); số lẻ dùng dấu phẩy ("0,5 km"); số lớn viết đủ ("9,2 triệu", không "9,2 TR" hay "900k"); thời gian chờ viết "chờ 2 giờ 10"; tỉ lệ đội xe viết dạng "33/37". Cách tính cước viết bằng tiền: "2.000đ mở khóa + 1.000đ (2 phút) + 500đ (0,5 km)".
- Giá trên trang mở đầu và trong màn mẫu là giá ví dụ và luôn ghi "giá ví dụ". Chân trang mở đầu ghi số liệu và hình chỉ để minh họa.

**Luật riêng của trang mở đầu** (từ `copy2.md`): tiêu đề nói lý do, không kể bước thao tác, vì phim đã chiếu thao tác; tiêu đề tối đa khoảng 7 tiếng; câu phụ một đến hai câu và chỉ nói điều hình không nói được; cả trang chỉ có một câu hai vế (tiêu đề nhịp 3); mỗi chuyện tiền xuất hiện một lần, mỗi lần một khía cạnh.

**Chữ đã chốt**

| Chỗ | Chữ | Trạng thái |
| --- | --- | --- |
| Trang mở đầu, nhịp 0, tiêu đề | Mở khóa từ 500đ | Người làm đồ án chọn 27/11 |
| Nhịp 0, câu phụ | Xe đạp mở khóa 500đ, scooter điện 2.000đ. Từ giảng đường sang tòa N1 đi scooter mất chừng 2 phút, hết 3.500đ. | Chọn 30/11 (audit, phương án ★) |
| Nhịp 0, nhãn bạc hà | Còn 26 xe ở Cơ sở N | Chọn 28/11 |
| Nhịp 0, nút chính | Xem bản đồ xe | Chốt 27/11 |
| Nhịp 3, tiêu đề | Đi tới đâu biết tiền tới đó | Chọn 28/11 |
| Nhịp 3, câu phụ | Màn chuyến hiện số tiền cỡ lớn suốt đường đi. Đi đúng đường app vẽ tới bãi đã chọn thì GPS có nhảy cũng không cộng thêm km nào. | Chọn 30/11 |
| Nhịp 1 | Xe nào hiện cũng đi được · Xe điện dưới 20% pin không hiện trên bản đồ. Thẻ xe ghi sẵn pin và quãng còn đi được, như N-05: pin 82%, chừng 24 km. | Chọn 30/11 |
| Nhịp 2a | Không quét được thì nhập mã · Nhãn trầy hay dính nước thì gõ mã in ngay dưới QR, như N-05. Ví cần có từ 10.000đ mới mở khóa được. | Chọn 30/11 |
| Nhịp 4 | Khỏi dắt xe về bãi cũ · Ba bãi của Cơ sở N đều nhận trả xe. Số tiền ngừng tăng từ lúc xe khóa: chuyến này chốt 3.500đ, đúng số app ước tính lúc đầu. | Chọn 30/11 |
| Nhịp 5b | Sang cơ sở B chừng 35 phút · Scooter điện chỉ chạy trong khuôn viên, nên quãng ra đường lớn dùng xe đạp điện. Trước khi mở khóa, bạn chụp một ảnh đang đội mũ bảo hiểm. | Chọn 30/11 |
| Nhịp 6 | Bãi nào còn xe · Số xe ở từng bãi lấy từ hệ thống lúc bạn mở trang. Đăng nhập bằng email trường để thuê. | Chọn 30/11 |
| Tiêu đề trang mở đầu | Không có dấu chấm cuối | Chốt 30/11 |
| Tên loại xe | Scooter điện · Xe đạp điện · Xe đạp | Dùng mọi nơi |
| Tên bãi ở Cơ sở N | Bãi giảng đường · Bãi tòa N1 · Bãi quảng trường | Chốt 28/11 |
| Menu người thuê | Lịch sử chuyến · Ví · Khiếu nại và báo hỏng · Bảng giá · Trợ giúp · Hồ sơ, đổi mật khẩu · Đăng xuất | Đã áp, chờ duyệt ở cổng 1 |
| Chờ mở khóa | Xe mở xong mới tính tiền, có khi phải chờ tới 30 giây. | Đã áp, chờ duyệt ở cổng 1 |
| Mở khóa thất bại | Chưa mở khóa được N-05 · Đã chờ 30 giây mà xe chưa mở. Chuyến chưa bắt đầu nên bạn không bị trừ tiền. · [Thử lại] [Chọn xe khác] | Đã áp |
| Khóa xe thất bại | Chưa khóa được N-05 · Chuyến vẫn đang mở. Bấm khóa lại; tiền chỉ trừ một lần khi xe đã khóa. · [Khóa lại] [Gọi trợ giúp] | Đã áp |
| Ngoài bãi | Chưa trả xe ở đây được · Bãi gần nhất là Bãi tòa N1, cách đây 120 m. Cước vẫn tính cho tới khi bạn trả xe. · [Chỉ đường tới bãi] [Tiếp tục chuyến] | Đã áp |
| Yêu cầu trả xe | Trả xe này ở bãi gần nhất · Xe vừa bị báo hỏng nặng nên cần kiểm tra. Cước chỉ tính tới lúc bạn trả xe. | Đã áp |
| Khóa từ xa khi xe đang chạy | Khóa N-08 khi xe đang chạy 11 km/h? Động cơ ngắt ngay. Xe không có chuyến nào. Chờ xe xác nhận tối đa 30 giây, quá hạn thì báo thất bại. · [Khóa N-08] [Hủy] | Giữ theo quyết định 28/11 |

Tên của thao tác cuối chuyến ("Kết thúc chuyến" hay "Trả xe") còn chờ quyết định ở cổng 1; đến lúc đó nút trên màn chuyến giữ chữ "Kết thúc chuyến".

## Component Patterns

Phần này ghi hành vi. Hình thức của cùng linh kiện nằm ở `DESIGN.md`, mục Components. Hình tham chiếu: thẻ xe và hộp thoại ở `mockups/app-flow.html`; thẻ xe trên laptop ở `mockups/app-desktop.html` khung A; panel xe, hàng việc, thông báo nổi, bước hỏi lại ở `mockups/admin-desktop.html` màn 1; panel bãi và công tắc 2D/3D ở `mockups/admin-3d.html`.

| Linh kiện | Dùng ở | Luật hành vi |
| --- | --- | --- |
| Thẻ xe | App người thuê (bản đồ), nhịp 6 trang mở đầu | Mở khi chạm một chấm xe; trên điện thoại là bảng trượt, trên laptop là thẻ cạnh bản đồ và danh sách xe thu thành dải hẹp. Giá hiện trước nút quét. Ba lối: giữ xe 10 phút, chọn điểm đến (tùy chọn), quét để mở khóa. Với Khách, nút chính là "Đăng nhập để thuê xe" và dẫn tới màn đăng nhập. Trên laptop, nút chính là "Mở khóa" bằng ô nhập mã xe [ASSUMPTION, xem cổng 1]. Mô hình xe 3D trong thẻ xoay chậm, dừng khi bật giảm chuyển động. |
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
| Số tiền lớn | Thẻ chọn điểm đến, chuyến đang chạy, kết thúc chuyến, nhịp 2b, 3, 4 | Cước tạm tính làm mới mỗi 10 giây. Khi cước tạm tính đạt 80% số dư thì app nhắc. Kết thúc chuyến luôn hiện dòng cách tính và số dư mới. |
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

**Cuộn điều khiển máy quay (trang mở đầu).** Một giá trị tiến độ từ 0 tới 1 lấy từ thanh cuộn điều khiển máy quay, ánh sáng, chữ và số. Trang không chiếm quyền cuộn của trình duyệt. Giữa hai nhịp máy đi nhanh; tới nhịp thì chậm lại và đứng yên đủ lâu để đọc. Hình dùng tiến độ đã làm mượt; điều hướng, đường dẫn và trợ năng dùng tiến độ chính xác. Ở góc nhìn từ ghi đông (nhịp 3), xe có trần tốc độ và giảm rung, nên cuộn mạnh thì xe vẫn không nhanh hơn xe thật. Cuộn ngược thì chuyến đi chạy ngược về điện thoại ở nhịp 0. Ở mọi nhịp, thanh trên có nút "Xem bản đồ xe" để bỏ qua phim; nút này chạy cùng cú máy tới nhịp 6.

**Bản đồ là nhà (app người thuê).** Bản đồ phủ toàn màn là màn chủ. Chạm chấm xe thì mở thẻ xe; chạm ghim bãi thì xem bãi. Nút "Quét để mở khóa" lớn ở đáy, ngay trên đó là thẻ số dư có lối nạp tiền. Mọi màn ngoài luồng thuê xe vào từ menu ảnh đại diện. Từ bản đồ tới lúc mở khóa không quá 3 thao tác, riêng xe đạp điện không quá 4 vì có bước chụp ảnh đội mũ; bước chọn điểm đến là tùy chọn và không tính vào số thao tác. Màn chuyến đang chạy được thiết kế để liếc: vài khối chữ to, không có thao tác nhỏ.

**Công tắc 2D/3D (web quản trị).** Cùng dữ liệu, cùng bảng nổi, chỉ đổi cách hiển thị. Ở chế độ 3D có thanh máy quay với các góc dựng sẵn (Toàn cảnh, Giảng đường, Tòa N1, Quảng trường) và nút xoay, phóng to, thu nhỏ. Bấm xe hoặc ghim bãi trong cảnh thì mở panel; bấm thông báo nổi thì máy quay bay tới xe. Vị trí xe trên bản đồ làm mới mỗi 10 giây.

**Chuẩn chung.** Chạm và bấm là thao tác chính. Danh sách quản trị trên 50 dòng thì phân trang, không cuộn vô tận. [ASSUMPTION: không có thao tác chỉ dùng được khi rê chuột; hộp thoại không chồng lên hộp thoại; Esc đóng hộp thoại hoặc panel trên cùng.]

**Âm thanh.** Lần làm lại thứ tư chưa có quyết định về âm thanh; xem cổng 1.

## Accessibility Floor

Tương phản chữ và màu nằm ở `DESIGN.md`. Phần này là luật hành vi.

- **Vùng chạm** tối thiểu 44×44px cho mọi nút, chip, liên kết chữ, ô sao đánh giá trên điện thoại (dùng `{spacing.touch-target}`); khi hình nhìn thấy nhỏ hơn thì mở rộng vùng chạm bằng đệm. Trên web quản trị dùng chuột, mục tiêu tối thiểu 24px và nên đạt 44px với nút chính.
- **Màu không là tín hiệu duy nhất.** Trạng thái xe có dấu hình; loại xe có hình chấm; chip trạng thái có chữ; biểu đồ có nhãn chuỗi và bảng số; ghim bãi có số.
- **Giảm chuyển động.** Người bật giảm chuyển động thì trang mở đầu nhảy thẳng tới từng nhịp theo vị trí cuộn, không có máy quay trượt (quyết định 27/11). Cùng tinh thần đó, mô hình xe trong thẻ xe đứng yên, máy quay giám sát 3D chuyển tức thì thay cho bay tới, và thông báo nổi hiện không trượt [ASSUMPTION: phần mở rộng sang app và web quản trị].
- **Đường lùi khi không có WebGL.** Cảnh 3D là lớp nâng lên. Mọi tiêu đề, câu phụ và nút của trang mở đầu phải đọc được và bấm được khi tắt WebGL, không tràn ngang ở 1440 và 390. Web quản trị vẫn dùng đủ chức năng với bản đồ 2D. Việc này phải kiểm lại trên bản dựng thật bằng công cụ tắt WebGL.
- **Đọc màn hình và bàn phím.** Hai mục này là đề xuất của lượt chốt spine, chưa có quyết định hay màn mẫu riêng [ASSUMPTION]. Trang khai báo tiếng Việt. Thông báo nổi đọc bằng `aria-live` mức lịch sự; cảnh báo nặng vẫn nằm trong danh sách để đọc lại. Số cước tạm tính không đọc lại mỗi 10 giây, chỉ đọc khi người dùng tới. Màn chờ đọc câu "tối đa 30 giây" một lần.
- **Bàn phím** (web quản trị và trang mở đầu trên laptop): thứ tự Tab theo thứ tự đọc; vòng sáng tập trung thấy rõ trên cả nền xám lẫn thẻ trắng; mọi thao tác trong cảnh 3D có lối tương đương trong bảng nổi hoặc danh sách.
- **Chữ** không nhỏ hơn 11px; câu ghi chú dùng chữ thường 12px. Ở 360px không có thanh cuộn ngang, mọi nút bấm được.
- **Không có lối thoát thì không được phép:** màn chụp ảnh đội mũ, chụp ảnh trả xe, menu toàn màn và mọi hộp thoại đều có nút đóng hoặc quay lại.

## Responsive & Platform

| Bề mặt | Khổ chuẩn | Hành vi |
| --- | --- | --- |
| Trang mở đầu | 1440 ngang và 390 dọc | Khổ dọc theo ghi chú "Khung dọc 390" của từng nhịp trong `mockups/storyboard.html`: chữ lên mép trên, điện thoại và thẻ xuống dưới, máy quay lùi để chủ thể vừa khung. Nhịp 6 ở khổ dọc: bản đồ nửa trên, bảng trượt từ đáy giữ bộ lọc, một dòng bảng giá và nút đăng nhập. |
| App người thuê, điện thoại | Từ 360px | Bản đồ phủ màn, thẻ xe là bảng trượt, menu từ ảnh đại diện. |
| App người thuê, laptop | 1440 (màn mẫu) | Thanh bên trái thay menu; thẻ xe đặt cạnh bản đồ; mở khóa bằng nhập mã xe; kết thúc chuyến phải làm trên điện thoại vì cần chụp ảnh xe trong bãi [ASSUMPTION, xem cổng 1]. Điểm chuyển giữa bố cục điện thoại và laptop chưa chốt [ASSUMPTION: 1024px]. |
| Web quản trị và giám sát 3D | Từ 1366px | Chỉ dành cho laptop. Không làm bản điện thoại. |

Sản phẩm chỉ có chế độ sáng [ASSUMPTION, xem cổng 1]. PWA được cài lên màn hình chính điện thoại; trạng thái mất mạng của PWA chưa có quyết định và được đưa lên cổng 1.

## Trang mở đầu: kịch bản điện ảnh

Xương sống là hướng A "Một cú máy liền", người làm đồ án chọn ngày 27/11/2026 và duyệt bảng phân cảnh cùng ngày. Một chuyến đi trên cùng một chiếc scooter N-05, kể bằng một cú máy không cắt cảnh: mở trang là bản đồ trong điện thoại, kết trang là bản đồ xe thật, khép thành vòng. Máy đi từ ngôi ba sang ngôi nhất (nhịp 3, từ ghi đông) rồi về ngôi ba. Mỗi nhịp một ý và nhiều nhất một con số lớn. Trang mở đầu nói chủ yếu với người thuê và bắt buộc có cảnh cho thấy hệ thống có cả xe đạp điện và xe đạp (nhịp 5).

Tham chiếu: bảng phân cảnh `mockups/storyboard.html` (khung từng nhịp, đường máy nhìn từ trên xuống, bảng mô hình), giao diện khổ 1440 `mockups/landing-desktop.html`, bản thử khối xám đã duyệt `.working/landing/v4.html` (mã nguồn `src/v4/`, chạy bằng Vite).

**Tuyến của chuyến đi.** Từ Bãi giảng đường vòng quanh quảng trường chữ UEH tới Bãi tòa N1, khoảng 0,5 km, 2 phút. Cước ví dụ: ước tính 3.500đ, giữa đường 3.300đ (01:12, 0,3 km; phút làm tròn lên theo công thức backend), chốt 3.500đ. Cơ sở N được phép to hơn thực tế nhưng phải giống ảnh flycam: hai hồ, đại lộ Nguyễn Văn Linh có dải cây, mái cam lắp pin mặt trời, chữ UEH trên quảng trường, sân bóng, sân tennis, cây xanh dày.

| Nhịp | Cuộn | Máy quay | Ý của nhịp | Chữ trên cảnh |
| --- | --- | --- | --- | --- |
| 0 · Mở trang | 0% | Đứng yên tới khi cuộn, rồi đẩy thẳng vào chấm sáng trên màn điện thoại, 50 → 24 mm, đi xuyên mặt kính | App thuê xe của UEH; bản đồ trong máy chính là sân trường thật | **Mở khóa từ 500đ**; câu phụ và nhãn "Còn 26 xe ở Cơ sở N" như mục Voice and Tone; nút "Xem bản đồ xe", nút viền "Đăng nhập" (đã chốt) |
| 1 · Tìm xe | ~15% | Cẩu xuống từ độ cao bản đồ tới ngang tầm mắt 1,6 m, 35 mm, xoay nhẹ sang phải cho mặt bắc giảng đường vào hậu cảnh | Xe ở ngay cạnh giảng đường; chưa bước tới đã biết xe còn đi được bao xa | **Không thuê nhầm xe sắp hết pin.** Xe điện dưới 20% pin không hiện trên bản đồ, kể cả khi đang đứng ngay trong bãi. Thẻ "24 km còn đi được · pin 82%" (chờ cổng 1) |
| 2a · Mở khóa | ~30% | Dolly vào hộp pin, 65 mm, đứng yên khi khung quét khớp mã QR; điện thoại bay vào, không có tay | Một lần quét mở được xe | **Mã QR mờ vẫn mở được xe.** Không quét được thì nhập mã in trên xe. Ví cần có từ 10.000đ mới mở khóa được. (chờ cổng 1) |
| 2b · Điểm đến | ~30% | Lùi nửa bước, hạ thấp, kéo nét từ hộp pin ra mặt đường, 35 mm (bản thử dùng 26 mm) | Chọn điểm đến thì biết trước đường đi và cước | Không thêm chữ; thẻ "Ước tính tới Bãi tòa N1 · 3.500đ · 0,5 km · 2 phút" và nút "Bỏ qua, chọn sau" |
| 3 · Đang đi | ~45–60% | Góc nhìn từ ghi đông, 24 mm, cao 1,1 m, lắc rất nhẹ; điện thoại trên giá kẹp ghi đông hiện màn chuyến | Đang đi vẫn thấy mình đã tiêu bao nhiêu | **Đi tới đâu biết tiền tới đó** và câu phụ về GPS (đã chốt); số "2.900đ · 01:12 · 0,3 km" đếm theo cuộn |
| 4 · Trả xe | ~72% | Nhấc khỏi ghi đông, vòng ra sau lưng xe, dừng ở góc cao khoảng 4 m, 35 mm (bản thử nhìn từ đông nam); nhịp đứng yên lâu nhất trang | Trả ở bãi khác bãi lấy xe cũng được; xe khóa thì thôi tính tiền | **Trả ở bãi nào cũng được.** Ảnh trả xe cần thấy xe dựng ngay ngắn trong bãi. Số tiền ngừng tăng từ lúc xe khóa. Thẻ "Cước chốt 3.500đ · 0,5 km theo đường app vẽ · 2 phút tính thật · Điểm lái 92" (chờ cổng 1) |
| 5a · Toàn cảnh | ~86% | Cẩu thẳng lên trên Cơ sở N (bảng phân cảnh ghi khoảng 120 m, bản thử khoảng 200 m), quay dần về hướng bắc, đứng yên | Cả Cơ sở N có nhiều xe ở các bãi; một xe đạp điện rời bãi ra cổng | Nhãn "Đi cơ sở B" (chờ cổng 1) |
| 5b · Ba loại xe | ~86% | Bám dải tuyến xe đạp điện, kéo lùi tới tầm thành phố, 35 → 50 mm | Scooter điện chạy trong khuôn viên; xe đạp điện và xe đạp đi giữa các cơ sở | **Đi xe sang tận cơ sở B.** Quãng này đi xe đạp điện, mở khóa phải kèm một ảnh bạn đang đội mũ bảo hiểm. Nhãn "Scooter điện: trong khuôn viên · Xe đạp điện: chừng 35 phút · Xe đạp: chừng 20 phút" (chờ cổng 1) |
| 6 · Hạ cánh | 100% | Chúc dần tới thẳng đứng; khối nhà lún xuống thành mặt phẳng, chuyển sang chiếu song song (bản thử thu hẹp trường nhìn) rồi dừng hẳn | Trang kết ở việc người xem cần làm tiếp: xe còn ở đâu, giá bao nhiêu, đăng nhập để thuê | **Bãi nào còn xe**; bảng giá "giá ví dụ" cho ba loại xe; nút "Đăng nhập để thuê xe" (chờ cổng 1) |

**Bản dựng 30/11 (audit `audit-landing-2026-11-30.md`, người làm đồ án duyệt làm hết danh sách).** Chữ trong bảng trên là chữ cũ; chữ đang dùng nằm ở mục Voice and Tone. Khác bảng trên:
- Một điện thoại nổi dùng chung, dựng bằng HTML đè trên cảnh (chữ nét, màu đúng token; bản vẽ lên texture 3D bị bạc màu và giật, bỏ 30/11), cùng chỗ trên màn (bên phải khổ ngang, giữa đáy khổ dọc), không có tay, không giá kẹp. Lúc chụp ảnh trả xe, máy dời tới trên chiếc xe và màn trong suốt làm khung ngắm. Màn đổi theo cuộn: thẻ xe (nhịp 1), quét QR trầy rồi nhập mã N-05 rồi đã mở khóa (2a), ước tính 3.500đ (2b), chuyến đếm tiền theo công thức backend (3), chụp ảnh trả xe rồi "Đã khóa xe · 3.500đ · Bãi giảng đường → Bãi tòa N1" (4), chụp ảnh đội mũ (5a → 5b).
- Nhịp 0: bệ trưng bày giữa khối chữ và điện thoại (chọn 30/11): một xe 3D xoay chậm trên bệ tròn, công tắc ba Loại xe đổi mô hình và giá mở khóa sinh viên lấy từ API; điện thoại khổng lồ dạt phải. Thanh điều hướng viên thuốc giữ suốt các cảnh ở khổ ngang, liên kết của nhịp đang xem tô nền (khổ dọc vẫn đổi sang thanh gọn). Bóng lá cau trên sàn studio; ghim P phẳng trên màn mang số xe thật (ghim P nổi 3D đã thử và bị bác 30/11); màn điện thoại 3D được bù tone mapping để ra đúng màu giao diện.
- Nhịp 1: thẻ pin số thật trên các scooter; một chiếc pin yếu 14% cạnh N-05 mờ đi khi app ẩn nó.
- Nhịp 2a: máy nhìn chéo xuống nhãn QR từ trước bên phải, 50 mm; nhãn trầy; đèn sàn đỏ sang bạc hà, chốt khóa bánh nhấc.
- Nhịp 2b: máy sau xe nhìn dọc tuyến; dải tuyến vẽ trên mặt đất cùng lúc với tuyến trên màn ước tính.
- Nhịp 3: ngôi thứ ba chéo sau (người làm đồ án chọn 29/11), đổi góc theo phần chuyến (vệt GPS đỏ lệch quanh tuyến đã thử và bị bác 30/11).
- Nhịp 5b: máy bay theo xe đạp điện (chọn 29/11).
- Nhịp 6: bảng nổi gồm ba bãi kèm số xe thật và giá sinh viên, khổ dọc thành bảng trượt.
- Không có thanh tiến trình ở góc dưới (bỏ 29/11).

Ba nhịp 0, 3 và câu phụ nhịp 0 là chữ đã chốt. Chữ của các nhịp còn lại do agent giám đốc thẩm mỹ chọn ngày 28/11 và đã áp vào bảng phân cảnh, màn mẫu và bản thử, nhưng còn chờ duyệt ở cổng 1 (lý do và phương án ở `.working/redo4/copy2.md`). Nhịp máy và mạch 7 nhịp đã chốt khi người làm đồ án duyệt bản thử khối xám ngày 27/11; ở bốn chỗ bản thử khác bảng phân cảnh (tiêu cự 2b, hướng máy nhịp 4, độ cao 5a, cách ép phẳng nhịp 6), bản thử là bản đã duyệt.

**Cú chuyển giữa các nhịp.** 0 → 1: mép điện thoại trượt ra khỏi khung, bản đồ phẳng dựng lên thành Cơ sở N, chấm sáng thành chiếc N-05; bản đồ phẳng và campus 3D dùng chung hình học. 1 → 2: dolly vào hộp pin, hậu cảnh mờ dần, thẻ xe thu nhỏ bám vào cạnh hộp pin. 2 → 3: máy lướt dọc thân xe lên ghi đông rồi quay về phía trước; điện thoại bay vào giá trên ghi đông. 3 → 4: tới đầu Bãi tòa N1 xe giảm tốc, máy nhấc ra; điện thoại rời giá bay lên làm khung chụp. 4 → 5: máy cẩu thẳng lên, ô đỗ thu thành một chấm sáng. 5 → 6: máy chúc tới thẳng đứng, nét vẽ thành bản đồ thật, giao diện bản đồ trượt vào từ mép trái. Sau nhịp 6, trang cuộn như trang thường: bảng giá chi tiết, câu hỏi thường gặp, chân trang.

**Mô hình 3D cần dựng** (mức chi tiết theo cự ly gần nhất mà máy chạm tới):

| Mô hình | Nhịp | Mức chi tiết | Ghi chú |
| --- | --- | --- | --- |
| Điện thoại | 0, 2, 3, 4 | Cao nhất | Vỏ kim loại bo và vát cạnh, kính phản chiếu, cụm camera, nút bên; màn hình là texture vẽ gấp đôi, đổi theo nhịp (bản đồ, quét QR, chuyến, khung chụp) |
| Scooter điện N-05 | 1, 2, 3, 4 | Cao | Hộp pin có nhãn QR đọc được, chữ UEH, dải đèn đỏ sang bạc hà; khóa bánh nhấc và hạ; ghi đông đủ tay nắm, cần phanh, tay ga, giá kẹp điện thoại; kèm bản rút gọn cho xe ở xa |
| Xe đạp điện | 1, 5 | Vừa | Khung thấp, pin trên ống chéo, giỏ trước; bản rút gọn cho đàn xe |
| Xe đạp | 1, 5 | Vừa thấp | Khung kim cương; nan hoa và xích là texture |
| Cơ sở N | 0 tới 5 | Cao dọc tuyến, thấp phần còn lại | Mặt bắc giảng đường (băng cửa kính, lõi thang kính xanh), chữ UEH ở quảng trường, cây cau, đèn đĩa, mái che bãi, chân tòa N1; có dạng phẳng và dạng khối cùng hình học |
| Bãi xe, ô đỗ, khóa | 1, 2, 4 | Vừa | Mái che, vạch sơn, ô sáng bạc hà khi đỗ ngay ngắn, khung chụp bốn góc |
| Mặt nổi A–B–N | 5, 6 | Thấp | Lưới đường OSM nổi nhẹ, kênh, ba cơ sở nổi khối; chung hình học với bản đồ 2D của nhịp 6 |
| Dải tuyến, chấm loại xe | 0 tới 6 | Vừa | Dải tuyến vẽ dần theo cuộn; chấm tròn, tam giác, vuông luôn quay về phía máy quay |
| Nền studio | 0 | Thấp | Mặt cong xám ấm, nắng có hướng, bóng mềm |

**Rủi ro cần soát khi dựng:** nhịp 0 sang 1 khó nhất (hai dạng bản đồ phải chung hình học, chữ trên màn hình phải nét khi máy đẩy sát); góc ghi đông dễ gây chóng mặt; nhịp 5 nhảy cỡ từ vài trăm mét lên vài km nên phải đổi mức chi tiết và có sương xa; khung cuối của cảnh 3D ở nhịp 6 phải trùng từng điểm với lớp bản đồ bấm được (chốt ở bước kiến trúc); khung dọc 390 chật ở nhịp 2b và 4.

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

**Bộ số mẫu thống nhất** cho mọi màn mẫu và bảng phân cảnh: 50 xe toàn hệ thống, Cơ sở N có 37 xe; buổi sáng 27/11 (thứ Sáu) có 26 xe sẵn sàng (17 scooter điện, 5 xe đạp điện, 4 xe đạp), 2 đặt giữ, 5 đang chạy, 1 pin yếu, 2 bảo trì, 1 mất kết nối; ba bãi Giảng đường 16/16 (14 sẵn sàng), Tòa N1 3/12 (hết xe sẵn sàng 25 phút), Quảng trường 12/12 (12 sẵn sàng). Đây là số minh họa.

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

### Flow 2: Lan, sinh viên năm hai, sắp trễ giờ học ở tòa nhà khác (UJ-2)

Bối cảnh của màn mẫu: 7:52 sáng, Lan đang ở giảng đường và có tiết ở tòa N1; số dư 41.300đ. (PRD kể Lan đi xe đạp điện tới tòa B; màn mẫu dùng scooter N-05 để khớp với trang mở đầu. Nhánh xe đạp điện nằm ở bước 5a. Chỗ lệch này ghi ở cổng 1.)

1. Lan mở app; bản đồ xe hiện ba bãi với ghim P và số xe, các chấm xe theo loại.
2. Lan chạm chấm N-05 ở Bãi giảng đường, cách 40 m. Thẻ xe hiện "Pin 82% · còn khoảng 24 km", vị trí, và giá "2.000đ mở khóa, 500đ/phút · 1.000đ/km".
3. Lan bấm "Chọn điểm đến", chọn Bãi tòa N1. Bản đồ vẽ tuyến gợi ý; cước ước tính 3.500đ hiện cỡ lớn, kèm "0,5 km · khoảng 2 phút" và câu "Đi đúng đường này và trả ở Bãi tòa N1 thì km tính theo đường gợi ý."
4. Lan bấm "Quét để mở khóa"; camera mở ngay, Lan đưa mã QR trên xe vào khung.
5. Màn "Đang mở khóa N-05" hiện vòng chờ và câu "Xe mở xong mới tính tiền, có khi phải chờ tới 30 giây"; khóa bánh 3D nhấc lên, đèn chuyển từ đỏ sang bạc hà.
   - 5a. Nếu Lan thuê xe đạp điện như trong PRD, trước bước này có màn "Đội mũ bảo hiểm rồi chụp một ảnh"; AI chấm trong tối đa 10 giây, chưa thấy mũ thì mời chụp lại hoặc hủy.
6. Màn chuyến đang chạy hiện cước tạm tính cỡ lớn (3.300đ lúc 01:12, 0,3 km), nhãn "Đúng tuyến", và bản đồ tuyến thu gọn tới Bãi tòa N1.
7. Tới bãi, Lan bấm "Kết thúc chuyến". GPS nằm trong bán kính bãi nên màn chụp ảnh trả xe mở ra; Lan dựng xe ngay ngắn và chụp cả chiếc xe.
8. Màn "Đang khóa xe" chờ xe xác nhận, tối đa 30 giây.
9. **Cao trào:** Màn kết thúc chuyến hiện "Đã khóa · đỗ ngay ngắn", cước chuyến 3.500đ, đúng bằng số ước tính, kèm cách tính "2.000đ mở khóa + 1.000đ (2 phút) + 500đ (0,5 km)" và "Đã trừ từ ví, còn 37.800đ". Lan thấy điểm lái 92/100 vì một lần phanh gấp, bấm "Xem chỗ phanh gấp trên lộ trình", rồi đánh giá chuyến hoặc bỏ qua.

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
3. Thảo chuyển sang tab Vận hành, xem lưới dự báo 7 ngày theo bãi và khung giờ; các ô có dấu "+" cho biết bãi nên thêm xe.
4. Thảo mở Danh sách xe, thêm 5 xe đạp; mã QR và mã thiết bị được sinh tự động.
5. Cuối tháng, Thảo mở tab Doanh thu và bấm xuất Excel; tệp có mỗi dòng một chuyến.
6. **Cao trào:** Thảo mở Nhật ký thao tác, lọc theo thao tác đổi giá, và thấy chỉ có tên mình, kèm giá trị cũ, giá trị mới và thời điểm.

Lỗi: ngày hiệu lực ở quá khứ hoặc giá âm thì bảng giá không lưu và có lời báo ngay tại ô sai.
