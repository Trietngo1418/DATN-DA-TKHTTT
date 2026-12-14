# Chữ các chương, phương án cho cổng b

Lập 13/12/2026. Mỗi tiêu đề có từ 5 phương án; dấu ★ là phương án đề xuất. Tiêu đề 3 đến 8 tiếng, không chấm cuối. Câu phụ viết cho "bạn". Số tiền tính bằng hàm Cước với giá sinh viên trong seed. Soát bằng `lint-copy.mjs`.

## Chương 0 · Mở trang

Tiêu đề:

- ★ Mở khóa từ 500đ (đã chọn 27/11)
- Xuống sảnh là có xe
- Xe đậu ngay dưới ký túc xá
- Từ ký túc xá tới lớp, 3.300đ
- Thuê xe ngay trong Cơ sở N
- Có xe trước sảnh ký túc xá

Câu phụ (viết lại 13/12 sau hai lượt audit giọng; một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số):

- ★ Từ ký túc xá sang giảng đường bằng scooter điện hết 3.300đ.
- Giá sinh viên: từ ký túc xá sang giảng đường bằng scooter điện hết 3.300đ.
- Giá sinh viên, cộng thêm theo phút và km bạn đi.
- Tiền đi xe trừ thẳng vào ví, không cần tiền mặt.
- Ở ký túc xá thì xe đỗ ngay trước sảnh, xuống tới nơi là quét được.

Bản cũ, bị chê dài dòng: "Xe đạp mở khóa 500đ, scooter điện 2.000đ. Từ ký túc xá đi scooter tới giảng đường hết 3.300đ."

(Bỏ "chừng 2 phút" sau soát lượt hai: xe chạy chừng 1 phút 15 giây, cước tính tròn 2 phút, nên ghi 2 phút là lệch. Câu phụ chương 4 không nhắc số, nên 3.300đ ở chương 0 khớp đúng số chốt trên màn chương 4.)

## Chương 1 · Bãi ký túc xá

Tiêu đề:

- ★ Xe nào hiện cũng đi được (đã chọn 29/11)
- Pin dưới 20% thì app ẩn xe
- Thẻ xe ghi sẵn còn bao nhiêu km
- Xe yếu pin không lên bản đồ
- Biết xe còn đi bao xa
- Xuống sảnh thấy xe, thấy pin

Câu phụ (viết lại 13/12 sau hai lượt audit giọng; một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số):

- ★ Bạn chỉ thấy xe điện còn từ 20% pin trở lên.
- Khỏi canh pin, xe điện nào dưới 20% đã bị ẩn khỏi bản đồ.
- Xe điện dưới 20% pin bị ẩn khỏi bản đồ, nên bạn không thuê trúng xe sắp cạn.
- Không có chuyện thuê trúng xe sắp cạn pin, dưới 20% là app ẩn đi.
- Xe điện sắp cạn pin không hiện trên bản đồ, dưới 20% là bị ẩn.

Bản cũ, bị chê dài dòng: "Xe điện dưới 20% pin không hiện trên bản đồ. Thẻ xe ghi sẵn pin và quãng còn đi được, như N-05: pin 82%, chừng 21 km."

## Chương 2 · Mở khóa

Tiêu đề:

- ★ Không quét được thì nhập mã (đã chọn 29/11)
- QR trầy vẫn mở được xe
- Mã xe in ngay dưới QR
- Xe chưa mở thì chưa tính tiền
- Quét một lần, xe mở
- Nhãn mờ thì gõ mã N-05

Câu phụ (viết lại 13/12 sau hai lượt audit giọng; một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số):

- ★ Ví cần còn từ 10.000đ mới mở khóa được, tiền chỉ trừ lúc bạn khóa xe.
- Mở khóa chưa mất đồng nào, nhưng ví phải còn từ 10.000đ.
- Ví còn dưới 10.000đ thì chưa mở khóa được, nạp trước cho chắc.
- Nạp sẵn từ 10.000đ vào ví, tới xe là mở khóa được.
- Ví cần còn ít nhất 10.000đ lúc mở khóa, bước này chưa trừ tiền.

Bản cũ, bị chê dài dòng: "Nhãn trầy hay dính nước thì gõ mã in ngay dưới QR, như N-05. Ví cần có từ 10.000đ mới mở khóa được."

## Chương 3 · Qua cầu

Tiêu đề:

- ★ Đi tới đâu biết tiền tới đó (đã chọn 28/11)
- Tiền hiện to suốt đường đi
- Qua cầu vẫn thấy tiền tăng
- Tiền chạy theo phút và theo mét
- Màn chuyến đếm tiền cho bạn
- Nhìn màn là biết đã tốn bao nhiêu

Câu phụ (viết lại 13/12 sau hai lượt audit giọng; một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số):

- ★ Chuyến đi tốn tới 80% số dư là app nhắc, để bạn tìm bãi trả xe sớm.
- Tiêu tới 80% số dư là app nhắc, đủ sớm để tìm bãi trả xe.
- Ví sắp cạn thì app nhắc trước, lúc chuyến đi đã ngốn 80% số dư.
- Đi tốn tới 80% số dư thì app nhắc, bạn còn thời gian tìm bãi trả xe.
- Nạp ít mà đi lâu thì app nhắc, lúc chuyến đi tốn tới 80% số dư.
- Số dư sắp cạn thì app nhắc sớm, để bạn tìm bãi trả xe.
- (Để trống câu phụ: tiêu đề và màn chuyến đã đủ ý.)

Bỏ sau góp ý 13/12 ("tiền chuyến" nghe gượng): "Tiền chuyến chạm 80% số dư là app báo, để bạn tìm bãi trả xe sớm."

Bản cũ, bị chê dài dòng: "Màn chuyến hiện số tiền cỡ lớn suốt đường đi. Không chọn điểm đến thì km tính theo đường bạn đi thật."

## Chương 4 · Tới lớp

Tiêu đề:

- ★ Khóa xe là tiền dừng (chốt ở cổng b 13/12)
- Khỏi dắt xe về bãi cũ (chọn 29/11, cổng b thay)
- Trả ở bãi gần lớp nhất
- Bãi nào trong trường cũng nhận xe
- Tới lớp hết 3.300đ
- Đỗ ngay ngắn, chụp một tấm, khóa xe

Câu phụ (viết lại 13/12 sau hai lượt audit giọng; một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số):

- ★ Đỗ ngoài bãi thì chưa khóa được, app sẽ báo bãi gần nhất.
- Xe phải nằm trong bãi mới khóa được, đứng ngoài thì app báo bãi gần nhất.
- Tiền chỉ dừng khi xe khóa trong bãi, nên cứ đỗ vào bãi gần lớp nhất.
- Lỡ dừng ngoài bãi thì app báo bãi gần nhất để bạn đưa xe vào.
- Chỉ khóa xe được trong bãi, ngoài bãi app báo ngay bãi gần nhất.

Bản cũ, bị chê dài dòng: "Bốn bãi của Cơ sở N đều nhận trả xe. Số tiền ngừng tăng từ lúc xe khóa: chuyến này chốt 3.300đ, đúng số trên màn."

Câu so thời gian đi bộ cạnh thẻ chốt: đề xuất bỏ (xem mục chữ nhỏ cuối tệp).

## Chương 5 · Ra đường lớn

Tiêu đề:

- ★ Ra khỏi trường thì đi xe đạp điện
- Scooter ở lại trong trường
- Đi xa thì lấy xe đạp điện
- Đội mũ rồi mới mở khóa
- Sang cơ sở khác bằng xe đạp điện
- Qua cổng trường thì đổi xe

Câu phụ (viết lại 13/12 sau hai lượt audit giọng; một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số):

- ★ Nhớ mang mũ bảo hiểm, app không thấy mũ trong ảnh thì không mở khóa.
- Quên mũ bảo hiểm thì chưa đi được xe đạp điện, vì app phải thấy bạn đội mũ.
- Luật bắt đội mũ khi đi xe đạp điện, nên app phải thấy mũ mới mở khóa.
- Đội mũ vào rồi chụp một tấm, app thấy mũ mới mở khóa xe.
- Không có mũ bảo hiểm thì xe đạp điện không mở khóa, nhớ mang theo.

Bản cũ, bị chê dài dòng: "Scooter điện chỉ chạy trong khuôn viên. Sang Cơ sở B hay A thì thuê xe đạp điện hoặc xe đạp. Xe đạp điện cần một ảnh bạn đang đội mũ bảo hiểm trước khi mở khóa."

## Chương 6 · Sang cơ sở B, A

Tiêu đề:

- ★ Biết giá trước khi mở khóa (chốt ở cổng b 13/12)
- Sang Cơ sở B hết 13.833đ
- 8,2 km, chừng 35 phút, 13.833đ
- Ví trừ đúng số app báo trước
- Sang cơ sở B chừng 35 phút (chọn 29/11, cổng b thay)
- Chọn bãi đến, thấy giá liền

Câu phụ (viết lại 13/12 sau hai lượt audit giọng; một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số):

- ★ Đi đúng đường app vẽ thì tiền km không đổi, đi lệch thì tính theo km thật.
- Tiền km tính theo đường app vẽ, còn tiền phút tính theo thời gian bạn đi thật.
- Thấy giá rồi mới quyết có đi hay không, chưa mở khóa thì chưa mất đồng nào.
- Giá báo trước tính theo đường app vẽ, đi lệch thì km tính lại theo đường thật.
- Chọn điểm đến là thấy bao lâu, bao nhiêu tiền, rồi mới quyết có đi không.

Bản cũ, bị chê dài dòng: "Chọn Bãi cổng chính B thì app vẽ đường, báo chừng 35 phút và 13.833đ trước khi mở khóa. Tới nơi, ví bị trừ đúng số đó."

## Chương 7 · Bản đồ xe

Tiêu đề:

- ★ Bãi nào còn xe (đã chọn 29/11)
- Xem bãi nào còn xe
- Còn bao nhiêu xe ở mỗi bãi
- Bốn bãi ở Cơ sở N, xe ở cả A, B
- Giá và số xe của từng bãi

Câu phụ (viết lại 13/12 sau hai lượt audit giọng; một câu, một ý, tối đa 18 tiếng, nhiều nhất một con số):

- ★ Xem xe không cần đăng nhập, lúc thuê mới cần email trường.
- Ai cũng xem được bản đồ, thuê thì đăng nhập bằng email trường.
- Xem pin từng xe ngay trên bản đồ, thuê thì đăng nhập bằng email trường.
- Chưa cần tài khoản để xem xe, muốn thuê thì đăng nhập bằng email trường.
- Xem bản đồ thì ai cũng xem được, thuê mới cần email trường.

Bản cũ, bị chê dài dòng: "Số xe ở từng bãi lấy từ hệ thống lúc bạn mở trang. Đăng nhập bằng email trường để thuê."

## Chữ nhỏ trên thẻ và nhãn: đề xuất sửa sau audit 13/12

Agent soát giọng không viết các dòng này. Agent chỉ ra chỗ lặp tiêu đề, lặp nhau trong cùng khung, hoặc hứa quá PRD.

- **Chương 3, màn chuyến khổ ngang.** Đang có nhãn "Đang đi" và dòng "Đang đi · N-05". Đề xuất bỏ nhãn, dòng trên ghi "N-05 · Scooter điện". "Đang đi" đang lặp hai lần trên một màn. Bỏ luôn dòng đếm "1 phút · 0,2 km", vì dòng cách tính ngay trên đã có hai số này.
- **Chương 4, thẻ chốt.** Đề xuất bỏ dòng "Đi bộ quãng này chừng 4 phút (ước tính)". App thật không có dòng này. Chữ "(ước tính)" là giọng tài liệu. Đặt 3.300đ cạnh 4 phút đi bộ còn dễ phản tác dụng.
- **Chương 5, cú cẩu.** Đề xuất bỏ nhãn "N-12 · xe đạp điện ra đường lớn". Nhãn này lặp tiêu đề. Mã xe cũng vô nghĩa ở độ cao 150 m.
- **Chương 5, cú cẩu.** Đổi "Scooter điện chạy trong vạch" thành "Scooter điện chỉ chạy trong vạch". Thiếu chữ "chỉ" thì đọc như mô tả, không như giới hạn.
- **Chương 6, nhãn tuyến B → A.** Đổi "Xe đạp · chừng 20 phút" thành "B → A · xe đạp chừng 20 phút". Đặt cạnh "Xe đạp điện · chừng 35 phút", nhãn cũ đọc thành xe đạp nhanh hơn.
- **Chương 6, thẻ chốt.** Đổi "Đúng số ước tính" thành "35 phút · 8,2 km", như biên lai thật. Luật tính cước chỉ giữ phần km theo đường app vẽ. Phần phút tính theo thời gian đi thật, nên "đúng số ước tính" đọc như một cam kết.
- **Chương 6, điểm lái.** Dòng "Điểm lái 92/100 · một lần phanh gấp" đứng cạnh số tiền nên dễ đọc thành bị phạt. PRD không phạt tiền theo điểm lái. Hai cách: giữ "Điểm lái 92/100" và nhãn "Phanh gấp" trên tuyến; hoặc bỏ cả hai cho chương 6 chỉ nói chuyện giá.

Giữ nguyên:
- thẻ xe chương 1, vì đó đúng là thẻ app thật; câu phụ vì vậy không nhắc lại giá và km;
- màn nhập mã chương 2 và màn chụp ảnh đội mũ chương 5;
- nhãn "Bãi ký túc xá · 4 xe" chương 0.

Ghi chú số học: thẻ ước tính chương 6 ghi "8,2 km" và 13.833đ. Hàm Cước tính trên 8.166 m nên ra 13.833đ, còn cộng tay theo 8,2 km thì ra 13.850đ. Chương 6 không in cách tính, nên giữ như app thật: km làm tròn một chữ số, tiền tính trên mét.

Rủi ro phạm vi: câu phụ chương 6 dựa vào luật tính km theo đường app vẽ. Luật này là việc khó, PRD xếp làm sau. Nếu cắt luật này thì chỉ còn phương án "Thấy giá rồi mới quyết có đi hay không" là đúng.
