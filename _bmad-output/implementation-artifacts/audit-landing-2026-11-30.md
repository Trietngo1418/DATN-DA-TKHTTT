# Audit trang mở đầu điện ảnh 3D, 30/11/2026

Người audit độc lập, không sửa mã. Phạm vi: bốn lời chê của người làm đồ án ngày 30/11 (nền nhịp 0 trống, chữ sáo rỗng, góc máy không diễn được ý, thiếu mockup điện thoại). Hạn trình: thứ Tư 2/12/2026.

**Cách đọc nhãn trong báo cáo**

- **[Ảnh]**: điều thấy trực tiếp trong ảnh chụp.
- **[Mã]**: điều đọc được trong mã nguồn hoặc dữ liệu.
- **[Nhận định]**: ý kiến của người audit.

**Ảnh chụp.** Chụp bằng `scripts/shoot.mjs` lúc 30/11, khổ 1440 × 900 và 390 × 844, API thật. Bản JPG nằm ở `_bmad-output/implementation-artifacts/audit-landing-2026-11-30/`. Tên ảnh theo mốc, ví dụ `landing-u0.27-1440.jpg`. `mobile-strip.jpg` ghép tám khung khổ dọc (u = 0; 0,16; 0,27; 0,33; 0,5; 0,72; 0,89; 1).

---

## 1. Tóm tắt

Xếp theo mức ảnh hưởng tới buổi trình:

1. **[Ảnh + Mã] Ba nhịp nói về tiền và mở khóa không có một con số hay màn app nào trong khung.**
   - Nhịp 3 "Đi tới đâu biết tiền tới đó" chiếu 22% độ dài cuộn mà không thấy đồng nào.
   - Nhịp 2a, 2b, 3 không có điện thoại. Kịch bản EXPERIENCE.md có ghi điện thoại cho các nhịp này.
   - Màn `scan`, `unlocked`, `trip` đã vẽ xong trong `screens.ts`, và `RealPhone` đã có, nhưng cảnh không dùng (chỉ trang dev `PhoneDemo` dùng). Đây là chỗ sửa được nhiều nhất với ít công nhất.
2. **[Ảnh] Nhịp 2a hỏng cả góc máy lẫn nội dung.**
   - Máy nhắm điểm cao 0,84 m (số của bản thử khối xám v4). Hộp mạch trên xe CAD thật thấp hơn nhiều, nên nhãn QR bị cắt ở mép dưới khung.
   - Cổ lái che nửa nhãn, và mã QR vẫn nét nguyên.
   - Không có điện thoại, không có hành động nhập mã. Khung đang chiếu một cái cột xanh trước con đường.
3. **[Ảnh] Nhịp 6 hỏi "Bãi nào còn xe" mà không trả lời.**
   - Không có danh sách bãi, không có số xe, không có bảng giá, dù màn mẫu đã duyệt `landing-desktop.html` khung 3/3 có đủ.
   - Nửa trái khung 1440 trống, có một đường ranh dọc lộ ra ở khoảng x ≈ 510.
   - API `/public/map` (trường `available` từng bãi) và `/public/tariffs` đã chạy được.
4. **[Ảnh] Nhịp 0: điện thoại đứng một mình trên nền xám trơn.** DESIGN.md dòng 404 ghi đúng điều này ở cột "Không làm". Ở khổ 390, điện thoại đè lên câu phụ và hai nút, còn 1/4 dưới khung trống.
5. **[Nhận định] Chữ đọc như điều khoản sử dụng, không như lời mời.**
   - Bốn tiêu đề là luật hoặc ca hiếm: pin dưới 20%, QR mờ, ví 10.000đ, ảnh đội mũ.
   - Bốn tiêu đề có dấu chấm cuối, trái `copy-vi.md` ("Tiêu đề 3 đến 8 tiếng, không chấm cuối"). Máy soát không bắt lỗi này.
   - "Trả ở bãi nào cũng được" hứa quá sự thật: phải trong bán kính bãi, và scooter chỉ trả được trong Cơ sở N.
6. **[Ảnh] Nhịp 1 và nhịp 4 không diễn câu tiêu đề.**
   - Nhịp 1 nói về pin nhưng khung chỉ có một hàng xe, không có dấu hiệu pin nào.
   - Nhịp 4 có điện thoại chụp ảnh (khung tốt nhất trang), nhưng không thấy "bãi khác bãi lấy xe", cũng không thấy xe khóa và tiền dừng.
7. **[Ảnh + Mã] Lỗi khổ dọc.** Điện thoại nhịp 4 nằm ngoài khung ở 390 (`landing-u0.72-390.jpg`), vì vị trí x = 0,15 m tính cho khổ ngang. Tiêu đề nhịp 4 chạm thanh trên.
8. **[Mã] Số liệu lệch dữ liệu thật.**
   - Seed đặt N-05 "pin yếu 14%", nên N-05 không có trên bản đồ thật (`/public/map` không trả N-05). Trang lại kể N-05 pin 82%. Bấm "Xem bản đồ xe" lúc trình sẽ không thấy xe vừa xem.
   - Ví dụ tạm tính "2.900đ lúc 01:12 · 0,3 km" không khớp công thức backend: phút làm tròn lên, nên ra 3.300đ.

---

## 2. Bảng theo từng nhịp

| Nhịp | Điều cần nói (EXPERIENCE/PRD) | Khung hiện tại có diễn được không | Vấn đề | Đề xuất ngắn |
| --- | --- | --- | --- | --- |
| 0 | App thuê xe của UEH; bản đồ trong máy là sân trường thật; mở khóa từ 500đ | **Một phần** (`u0-1440`, `u0-390`): màn bản đồ đẹp, chấm N-05 rõ | Nền studio trơn, điện thoại đứng một mình; chữ trên màn hơi nhỏ ("Xe gần bạn" khoảng 13px ở 1440); khổ 390 điện thoại đè chữ và nút | Ghim P dựng 3D từ màn kèm số xe thật, bóng lá cau rọi chéo sàn (mục 3); dời điện thoại khổ dọc xuống |
| 1 | Xe ở ngay cạnh giảng đường; chưa tới xe đã biết còn đi được bao xa; xe dưới 20% bị ẩn | **Không** (`u0.16-1440`): hàng scooter, không có dấu hiệu pin nào | Tiêu đề đè lên hàng xe; thẻ "24 km · pin 82%" trong kịch bản chưa làm | Thẻ pin nổi trên từng xe (số thật từ API), một xe pin yếu tắt dần; điện thoại hiện thẻ xe NT-02 |
| 2a | Một lần quét mở được xe; QR mờ thì nhập mã; ví tối thiểu 10.000đ | **Không** (`u0.27-1440`): nhãn QR bị cắt ở mép dưới, cổ lái che nửa nhãn, không có điện thoại | Máy nhắm sai độ cao, sai hướng; QR không mờ; không có hành động nhập mã | Máy nhìn chéo xuống nhãn từ phía trước bên phải; nhãn trầy; điện thoại quét không được, chuyển sang nhập mã "N-05", rồi "Đã mở khóa", đèn sàn đỏ sang bạc hà |
| 2b | Chọn điểm đến thì biết trước đường và cước | **Không** (`u0.33-1440`): bánh trước cận, tòa nhà hậu cảnh; dải tuyến gần như không thấy | Thẻ "Ước tính 3.500đ · 0,5 km · 2 phút" chưa có; mặt đường chiếm ít khung | Máy cao 1,2 m sau xe, nhìn dọc tuyến; điện thoại NT-05 vẽ tuyến cùng lúc với dải tuyến vẽ trên mặt đất |
| 3 | Đang đi vẫn thấy mình đã tiêu bao nhiêu; GPS nhảy không cộng km | **Một nửa** (`u0.45`, `u0.5`, `u0.56`, `u0.6-1440`): thấy "đi theo đường app vẽ", không thấy tiền | 22% độ dài cuộn một bố cục gần như đứng yên; không có số tiền; không có GPS nhảy; xe không người lái (chấp nhận được vì cấm vẽ người kém) | Điện thoại nổi góc phải với màn `trip` đếm tiền theo cuộn; vệt GPS đỏ lệch tuyến mà km không đổi; máy đổi bên giữa chuyến |
| 4 | Trả ở bãi khác bãi lấy cũng được; xe khóa thì thôi tính tiền | **Một phần** (`u0.72-1440`): điện thoại chụp ảnh, ô sáng bạc hà, dấu "Đúng vị trí" | Chưa thấy khóa xe và tiền dừng; chưa thấy "bãi khác"; chữ "Đúng vị trí" trên màn quá nhỏ; khổ dọc mất điện thoại | Sau "Đúng vị trí", màn chuyển NT-15 "Đã khóa · 3.500đ · Bãi giảng đường → Bãi tòa N1"; đèn sàn về đỏ, chốt khóa hạ |
| 5a | Cả Cơ sở N có xe ở các bãi; scooter chỉ chạy trong khuôn viên | **Có** (`u0.835-1440`): vùng scooter tô bạc hà, thẻ "Scooter điện: trong khuôn viên" | Mái đỏ phẳng trên tòa nhà thấp trông như khối chưa làm xong; chưa thấy bãi nào có xe | Ghim P kèm số xe thật ở ba bãi khi máy cẩu lên (tùy giờ) |
| 5b | Xe đạp điện, xe đạp đi giữa các cơ sở; xe đạp điện phải chụp ảnh đội mũ | **Một nửa** (`u0.89`, `u0.945-1440`): xe đạp điện chạy, thẻ "chừng 35 phút" | Ảnh đội mũ chỉ có trong chữ | Điện thoại NT-08 bay qua trong đoạn chuyển 5a → 5b: khung chụp có hình mũ bảo hiểm phẳng (không vẽ người), nhãn "ĐÃ THẤY MŨ" |
| 6 | Xe còn ở đâu, giá bao nhiêu, đăng nhập để thuê | **Không** (`u1-1440`): bản đồ tuyến và nhãn ba cơ sở, tiêu đề, một nút | Câu hỏi không có câu trả lời; nửa trái trống; lộ đường ranh dọc | Bảng nổi trái theo `landing-desktop.html` khung 3/3: danh sách bãi kèm số xe thật, bảng giá sinh viên ba loại xe |

### 2.1 Chi tiết góc máy và mockup từng nhịp

Hướng nhìn ghi theo khung của xe: "trước" là mũi xe; "phải" là mặt có chữ UEH (+Z của mô hình). Tiêu cự tính theo phim 35 mm như `rig.ts`.

#### Nhịp 0, mở trang

- **Máy (khổ ngang):** giữ nguyên `HOLD_KEYS["0"]`. Cái thiếu là bối cảnh, xem mục 3.
- **[Ảnh] Khổ dọc:** điện thoại đè câu phụ và hai nút, còn 1/4 dưới khung trống. Đề xuất đổi `pt.s` từ `[0, -0.13]` sang khoảng `[0, -0.36]` để điện thoại xuống nửa dưới, dưới hai nút. Nếu điện thoại chạm mép dưới thì tăng `pt.d` khoảng 10%. Phải chụp lại để chỉnh.
- **Chữ trên màn:** các chữ 12–13px của lớp `chrome` ("Xe gần bạn", chip lọc) nên lên 15–16px theo luật chữ trong cảnh 3D. Riêng "Pin 82% · 40 m" đã đủ to.

#### Nhịp 1, tìm xe

- **Máy:** giữ điểm nhìn, hướng (`sb(100)`) và chúc 11°.
  - Dịch ống kính `s` từ `[-0.08, -0.4]` sang khoảng `[0.2, -0.36]`, để hàng xe dời sang nửa phải, ra khỏi cột chữ (khung 1440: chữ ở x 54–520).
  - Tiêu cự 35 → 40 mm, khoảng lùi 5,1 → 5,6 m, để thấy đủ 5–6 xe.
- **Vật chuyển động trong 3D:**
  - Trên mỗi scooter của hàng có một thẻ nổi phẳng màu `card`, chỉ một con số pin, chữ mono khoảng 40px ở 1440, luôn quay về máy.
  - Số lấy từ `/public/map` lúc 30/11. Bãi giảng đường: N-01 54%, N-02 99%, N-03 65%, N-04 89%, N-06 75%. Chiếc chính hiện 82%.
  - Một xe mang số dưới 20% (seed có N-05 14%, N-17 17%): thẻ chuyển nền `danger-strong`, rồi thẻ và xe mờ đi trong hold. Đây là phần diễn câu "không hiện trên bản đồ".
- **Điện thoại:** đặt trong hệ máy quay như `ReturnPhoto`, góc dưới phải, chiếm khoảng 15% bề ngang. Màn là thẻ xe NT-02 của `app-flow.html`, chỉ ba dòng:
  - "N-05 · Scooter điện"
  - "Pin 82%" (chữ display 48px trong khung thiết kế 360)
  - "còn khoảng 24 km"
  - Chấm của xe pin yếu biến khỏi bản đồ nhỏ trên màn cùng lúc với xe trong cảnh.

#### Nhịp 2a, mở khóa

- **[Ảnh + Mã] Vì sao hỏng:**
  - `BOX` trong `rig.ts` đặt cao 0,84 m (số của hộp xám v4). Trên xe CAD, hộp mạch nằm sát sàn. Ước lượng từ `u0.33-1440`: tâm nhãn cao khoảng 0,3–0,4 m. Vì vậy nhãn rơi xuống mép dưới khung.
  - Nhãn dán ở mặt trước hộp, lệch 4,5 cm sang phải (`scooter.ts`: `bc.z + 0.045`). Nhìn thẳng từ trước thì cổ lái che nửa trái nhãn.
- **Máy:**
  - Điểm nhìn: tâm thế giới của nút `qr_label`, đọc lúc chạy bằng `getObjectByName("qr_label")` rồi lấy tâm hộp bao. Không gõ số tay. Trang `dev/ModelDemo.tsx` (preset "qr") đã làm đúng việc này.
  - Mắt máy ở phía trước, xoay khoảng 30–35° sang phải xe, để cổ lái lùi về bên trái nhãn.
  - Cách nhãn khoảng 0,7 m theo phương ngang, cao khoảng 1,05 m (tầm ngực người cầm điện thoại). Như vậy góc chúc khoảng 45°, khoảng lùi khoảng 1 m.
  - Tiêu cự 50 mm. Dịch ống kính khoảng `[0.18, 0]`, nhãn ở giữa phải, cột chữ trái thoáng.
  - Khổ dọc: nhãn ở giữa, cao 1/3 khung; điện thoại giữa đáy.
  - Sửa luôn điểm qua của đoạn chuyển 1 → 2a (`MOVE_KEYS[1]`, đang nhắm cao 0,8 m) cho cùng độ cao.
- **Vật chuyển động:**
  1. Nhãn QR trầy, ngả màu, có vệt nước: vẽ lại texture lúc chạy, ảnh gốc cộng lớp trầy. Riêng dòng chữ "N-05" bên dưới vẫn nét.
  2. Điện thoại bay lên từ đáy khung (cùng kiểu IN/OUT của `ReturnPhoto`). Màn `scan`: khung bốn góc ôm mã, vạch quét chạy hai lượt, các góc vẫn trắng (không khớp).
  3. Nút "Nhập mã xe" sáng lên, màn chuyển sang tấm nhập mã. "N-05" hiện từng ký tự, chữ mono 40px. Cùng lúc, chữ "N-05" trên nhãn 3D có viền bạc hà sáng lên.
  4. Màn `unlocked` "Đã mở khóa". Dải đèn `light_strip` đổi đỏ sang bạc hà, chốt `lock_shackle` của khóa bánh nhấc 3 cm. `ModelDemo.tsx` dòng 207–235 đã có đúng mã đổi đèn và nhấc chốt, chỉ cần chép sang `Hero`.
- **Nhịp thời gian:** hold 2a chỉ 0,25–0,29, không đủ cho ba trạng thái. Đề xuất giãn thành 0,235–0,30 bằng cách rút đoạn chuyển 1 → 2a, đồng thời cho màn `scan` hiện sẵn từ cuối đoạn chuyển. Phải sửa test `landing.test.ts`.
- **Mockup:** NT-06 "Quét QR hoặc nhập mã xe" của `app-flow.html`. Chữ trên màn chỉ còn "Đưa mã QR vào giữa khung", "Nhập mã xe" và "N-05".

#### Nhịp 2b, điểm đến

- **Máy:** bỏ góc sát bánh trước (mắt 0,45 m).
  - Mắt máy cao 1,2 m, sau bánh sau 1,5 m, lệch phải 0,6 m.
  - Điểm nhìn: mặt đất trên tuyến, cách xe 14 m (`N05_ROUTE.at(14)`), góc chúc khoảng 5°, tiêu cự 28 mm.
  - Xe nằm thấp ở 1/3 trái khung. 2b không có tiêu đề nên nửa trái dùng được.
  - Dải tuyến (`n05Draw`, đã vẽ dần ở u 0,313–0,345) chạy từ chân xe về phía tòa N1, chiếm đường chéo của khung.
- **Điện thoại:** cùng vị trí góc phải. Màn mới "estimate" theo NT-05:
  - bản đồ nhỏ có tuyến vẽ dần, cùng tiến độ với dải trên mặt đất
  - "Bãi tòa N1"
  - "3.500đ" chữ display 76px
  - "0,5 km · khoảng 2 phút"
- **[Nhận định]** Đây là cách nối "màn app → thế giới thật" rõ nhất của cả phim: tuyến vẽ trên màn thì cũng vẽ ra mặt đất.

#### Nhịp 3, đang đi

- **Máy:** giữ cú bám chéo sau (người làm đồ án chọn 29/11), nhưng cho tham số đổi theo quãng đã đi `tripS` để 22% độ dài cuộn không đứng một bố cục:

  | Quãng đã đi | Lệch | Góc chúc | Khoảng lùi | Tiêu cự |
  | --- | --- | --- | --- | --- |
  | 0–35% | phải 28° (như nay) | 22° | 6,3 m | 35 mm |
  | 35–60% | vòng ra sau, lệch trái khoảng 30° | 34° | 9 m | 30 mm |
  | 60–100% | về phải khoảng 20° | 26° | 7 m | 35 mm |

  Ở đoạn giữa (35–60%), máy cao chừng 5 m và thấy khúc cua quanh quảng trường. Ở đoạn cuối, tòa N1 vào khung và bãi hiện ra.
- **Vật chuyển động:**
  - Ở đoạn 40–60% quãng, một vệt GPS màu `danger` (#e5484d, DESIGN.md dòng 282 đã dành màu này cho "vệt GPS lệch") hiện thành chuỗi chấm nhỏ. Chấm lệch 3–8 m khỏi dải tuyến bạc hà, hiện dần khi xe đi qua.
  - Số km trên màn điện thoại vẫn tăng đều, nhãn "Đúng tuyến" giữ màu bạc hà. Câu phụ thứ hai thành hình.
- **Điện thoại:**
  - Đặt trong hệ máy quay, góc dưới phải, cách máy khoảng 0,42 m (to hơn nhịp 4 chừng 20%). Ở 1440 thân máy chiếm khoảng x 1090–1330, không che xe (xe ở khoảng x 560–700).
  - Màn `trip` đã có sẵn: "Đang đi · N-05", "Đúng tuyến", số tiền 76px, giờ và km.
  - Số đếm theo `tripS` bằng đúng công thức backend: 2.000đ + 500đ × số phút làm tròn lên + 1.000đ/km. Kết thúc ở 3.500đ, 02:00, 0,5 km.
  - Chỉ vẽ lại texture khi chuỗi số đổi. Tiền chỉ đổi vài lần cả nhịp; giờ và km đổi theo từng giây trên màn, nên giới hạn khoảng 10 lần mỗi giây.
- **Mockup:** NT-10 "Chuyến đang chạy". Không gắn giá kẹp (người làm đồ án đã bỏ vì CAD gốc không có); điện thoại nổi, không tay, đúng câu "điện thoại bay vào, không có tay" của EXPERIENCE.

#### Nhịp 4, trả xe

- **Máy:** giữ nguyên. Đây là khung đạt nhất.
- **Điện thoại:**
  - Sau "Đúng vị trí" (u 0,718), ở khoảng u 0,735 màn chuyển sang NT-15 rút gọn:
    - "Đã khóa"
    - "3.500đ" 76px
    - "Bãi giảng đường → Bãi tòa N1"
  - Dòng cuối là chỗ diễn "trả ở bãi khác". Nhãn "Đúng vị trí" hiện chỉ khoảng 9px ở 1440, nên lên 15px.
- **Vật chuyển động:** cùng lúc màn đổi, dải đèn sàn đổi bạc hà sang đỏ (khóa) và chốt khóa hạ xuống.
- **Khổ dọc:** điện thoại phải đặt theo khổ, ví dụ x = 0, y = −0,1, z = −0,6. Hiện nó nằm ngoài khung.
- **Tùy giờ:** trong đoạn cẩu 4 → 5a, ba bãi Cơ sở N cùng sáng ô bạc hà trong một nhịp ngắn, để thấy "ba bãi đều trả được".

#### Nhịp 5a, toàn cảnh

- Khung đạt. **[Ảnh]** Mái đỏ phẳng trên khối nhà thấp phía trước trông như vật liệu tạm; nên soát lại màu mái theo ảnh flycam.
- **Tùy giờ:** ghim P kèm số xe thật nổi trên ba bãi.

#### Nhịp 5b, ba loại xe

- **Máy:** giữ cú bay theo xe đạp điện.
- **Điện thoại:** hiện trong đoạn chuyển 5a → 5b (u 0,845–0,875), góc phải, rồi rời khung khi cú bám bắt đầu.
  - Màn mới theo NT-08 "Đội mũ bảo hiểm rồi chụp một ảnh": nền khung ngắm xám, một hình mũ bảo hiểm phẳng nét đơn trong vòng tròn khung chụp, không vẽ mặt người, nhãn bạc hà "ĐÃ THẤY MŨ".
  - Chọn mũ thay người vì luật "không vẽ người chất lượng thấp".
- **Thẻ thời gian:** có thể thêm giá, cần người làm đồ án duyệt vì là số suy ra (mục 4).

#### Nhịp 6, hạ cánh

- **Máy:** giữ nguyên.
- **Bảng nổi trái** (`floating-panel` trắng bo 24px, không bóng), chép bố cục `landing-desktop.html` khung 3/3:
  - tiêu đề
  - chip Cơ sở A / B / N
  - ba dòng bãi kèm số xe sẵn sàng thật. Lúc 30/11: Bãi giảng đường 13, Bãi quảng trường 12, Bãi tòa N1 9.
  - bảng "Giá ví dụ · sinh viên" ba dòng: scooter điện 2.000đ / 500đ / 1.000đ; xe đạp điện 1.000đ / 250đ / 500đ; xe đạp 500đ / 100đ / 200đ
  - nút "Đăng nhập để thuê xe"
- Nhãn ba cơ sở trên bản đồ có thể thêm số: "Cơ sở N · 34 xe".
- **[Ảnh]** Soát đường ranh dọc ở x ≈ 510 và dải sáng hơn ở x 355–510 của `u1-1440` (có thể là màn mờ hoặc mép mặt nổi).
- **Khổ dọc:** nút đè nhãn Cơ sở A, B. Dời bảng xuống đáy thành bảng trượt.

### 2.2 Một điện thoại dùng chung cho cả phim [Nhận định]

Nên tổng quát `ReturnPhoto.tsx` thành một thành phần điện thoại nổi trong hệ máy quay.

- Lịch hiện theo u: 1 → 2a → 2b → 3 → 4 → (5a → 5b).
- Mỗi đoạn một màn, có bay vào và bay ra ở các đoạn chuyển lớn.
- Màn của nhịp 4 vẫn dùng khung ngắm thật (máy quay thứ hai). Các nhịp khác vẽ canvas tĩnh, đỡ tốn một lần vẽ cảnh mỗi khung.
- Màn đã có: `scan`, `unlocked`, `trip`, `photoLive`.
- Màn phải vẽ thêm: thẻ xe (NT-02), nhập mã, ước tính (NT-05), kết thúc rút gọn (NT-15), đội mũ (NT-08).

Giữ một vị trí cố định (góc dưới phải ở khổ ngang, giữa đáy ở khổ dọc) giúp người xem quen mắt: chữ bên trái, app bên phải, thế giới 3D ở giữa.

---

## 3. Nền trống

| Chỗ | Quan sát | Đề xuất (giữ trang sáng, phẳng) | Công |
| --- | --- | --- | --- |
| Nhịp 0, quanh điện thoại (1440) | [Ảnh `u0-1440`] Nền `#e6e2da` trơn từ sàn tới phông; 1/3 phải trên và 1/4 dưới trống | **A. Ghim bãi dựng 3D từ màn (khuyên):** ba ghim "P 13 / P 12 / P 9" (số thật từ `/public/map`) nhấc lên khỏi mặt kính thành khối phẳng trắng ngà, dày, có bóng đổ xuống màn và sàn; ghim N-05 nổi cao hơn. Chữ chỉ là số, rất to, cho thấy dữ liệu sống | M |
| | | **B. Nắng có hướng:** bóng lá cau hoặc khung cửa rọi chéo qua sàn studio. Dùng vài mô hình cau có sẵn của campus đặt ngoài khung, vật liệu `colorWrite: false` và `castShadow` (chỉ đổ bóng, không hiện). Thành ảnh sản phẩm chụp nắng sân trường, vẫn sáng và phẳng | S–M |
| | | **C. Bản đồ tràn ra sàn:** in mặt bằng Cơ sở N (cùng hàm vẽ `drawPlanBase`, khổ gấp ba) lên mặt sàn quanh điện thoại, độ tương phản thấp, mờ dần theo bán kính. Khớp ý "bản đồ phẳng dựng lên thành sân trường" ở cú chuyển 0 → 1, nhưng đụng sàn dâng của `Studio.tsx` nên rủi ro hơn | M |
| | | Không khuyên: đặt N-05 cỡ khổng lồ cạnh điện thoại, vì lệch tỉ lệ với campus ở cú chuyển | |
| Nhịp 0, khổ 390 | [Ảnh `u0-390`] 1/4 dưới trống, điện thoại đè chữ | Dời điện thoại xuống (mục 2.1); ghim của phương án A lấp phần trên | S |
| Nhịp 3 | [Ảnh] Nửa phải là mặt đường xám suốt 22% độ dài cuộn | Điện thoại `trip` góc phải; vệt GPS đỏ; máy đổi bên giữa chuyến | M |
| Nhịp 4, khổ 390 | [Ảnh `u0.72-390`] Nửa dưới là mặt đường xám, không có điện thoại | Điện thoại giữa đáy | S |
| Nhịp 6 | [Ảnh `u1-1440`] Nửa trái trống dưới nút | Bảng bãi và bảng giá | M |

Khuyên làm **A + B** cho nhịp 0. Không đụng cú chuyển 0 → 1, và cả hai vẫn sáng, phẳng, không thêm chuyển màu hay bóng giao diện.

---

## 4. Chữ

### 4.1 Vì sao chữ hiện tại đọc sáo dù máy soát cho qua

**[Mã]** `lint-copy` trên `src/copy/landing.ts` và `areas.ts`: 0 lỗi, 1 cảnh báo ("Cuộn để" ở tên nhịp 0). Máy soát chỉ bắt từ mòn. Cái người làm đồ án thấy là lỗi cấu trúc **[Nhận định]**:

1. **Tiêu đề là luật, không phải lý do để thuê.** "Không thuê nhầm xe sắp hết pin", "Mã QR mờ vẫn mở được xe" đọc như mục hỏi đáp. Đặt "nhầm" lên người thuê nghe như lỗi của họ. PRD dòng 28 có câu lợi ích thật mà trang chưa dùng: "xe trên bản đồ là xe dùng được".
2. **Câu phụ nhồi hai điều kiện không liên quan.** 2a ghép "nhập mã" với "ví 10.000đ". 5b chỉ còn luật đội mũ.
3. **Bốn tiêu đề có dấu chấm cuối** (1, 2a, 4, 5b), trái `copy-vi.md`.
4. **Hứa quá sự thật.** "Trả ở bãi nào cũng được": phải trong bán kính bãi, scooter chỉ trong Cơ sở N.
5. **Chữ rỗng.** "tận" trong "Đi xe sang tận cơ sở B" là chữ đệm. Câu không nói đi bao lâu, tốn bao nhiêu.
6. **"Bãi nào còn xe" là câu hỏi không ai trả lời trong khung**, nên đọc như nhãn trống.
7. **Chữ và hình kể hai chuyện.** Tiêu đề nói pin, QR mờ, tiền, nhưng hình không có pin, không có QR mờ, không có tiền. Đây là gốc của cảm giác "sáo": chữ hứa điều phim không chứng minh.

Riêng "Mở khóa từ 500đ" (chọn 27/11) và "Đi tới đâu biết tiền tới đó" (chọn 28/11) là chữ người làm đồ án đã chốt. Hai câu này cụ thể; vấn đề của chúng nằm ở hình. "500đ" là giá mở khóa xe đạp, giá sinh viên, trong khi chiếc xe chính của phim mở khóa 2.000đ. Câu phụ nên nối hai con số này.

### 4.2 Số liệu dùng trong phương án

Tất cả lấy từ dữ liệu thật:

- **Bảng giá:** `backend/app/seed/catalog_data.py`, cùng số với `/public/tariffs`.
  - Sinh viên: scooter điện 2.000 / 500 / 1.000; xe đạp điện 1.000 / 250 / 500; xe đạp 500 / 100 / 200 (đồng: mở khóa / phút / km).
  - Giảng viên và nhân viên cao hơn 20%.
- **Công thức:** `pricing.py`, phút làm tròn lên.
- **Chuyến mẫu:** 0,5 km, 2 phút, 3.500đ (PRD UJ-2).
- **Xe chính:** N-05 pin 82%, chừng 24 km (PRD UJ-2).
- **Luật:** ngưỡng pin 20%, số dư tối thiểu 10.000đ (PRD §3, FR-10).
- **Thời gian và số xe:** xe đạp điện chừng 35 phút, xe đạp chừng 20 phút (chữ nhịp 5b đã áp); số xe từng bãi từ `/public/map`.
- **Số suy ra, cần người làm đồ án duyệt trước khi lên trang:**
  - Tuyến xe đạp điện N → B dài 8,17 km (`routes-abn.json`). Cước sinh viên ước tính 1.000 + 35 × 250 + 8,17 × 500 ≈ 13.800đ.
  - Tuyến xe đạp B → A dài 4,26 km, khoảng 3.400đ.

### 4.3 Phương án

Tiêu đề display in hoa, tối đa khoảng 6 tiếng, không chấm cuối. ★ là phương án khuyên.

**Nhịp 0.** Hiện tại: "Mở khóa từ 500đ" / "Thuê scooter điện, xe đạp điện hay xe đạp ngay trong trường. Quét QR trên xe để đi, trả ở bãi gần lớp."

- Tiêu đề:
  - ★ Mở khóa từ 500đ (giữ; đã chốt, có số)
  - Giảng đường tới N1, 3.500đ
  - Sang tòa N1 hết 3.500đ
  - Có xe ngay trong trường
  - Trễ tiết thì thuê xe
  - Hai phút sang tòa N1
- Câu phụ:
  - ★ Xe đạp mở khóa 500đ, scooter điện 2.000đ. Từ giảng đường sang tòa N1 đi scooter mất chừng 2 phút, hết 3.500đ.
  - Scooter điện, xe đạp điện và xe đạp đậu sẵn ở ba bãi của Cơ sở N. Quét QR trên xe để mở khóa, trả ở bãi gần lớp nhất.
  - Sắp trễ tiết ở tòa N1 thì lấy scooter điện ở bãi giảng đường: chừng 2 phút, 3.500đ giá sinh viên.

**Nhịp 1.** Hiện tại: "Không thuê nhầm xe sắp hết pin." / "Xe điện dưới 20% pin không hiện trên bản đồ, kể cả khi đang đứng ngay trong bãi."

- Tiêu đề:
  - ★ Xe nào hiện cũng đi được
  - Chưa tới xe đã biết pin
  - Pin 82%, còn chừng 24 km
  - Xe dưới 20% pin tự ẩn
  - Không gặp xe hết pin giữa đường (7 tiếng)
  - Thấy xe là biết đi được bao xa (8 tiếng, dài)
- Câu phụ:
  - ★ Xe điện dưới 20% pin không hiện trên bản đồ. Thẻ xe ghi sẵn pin và quãng còn đi được, như N-05: pin 82%, chừng 24 km.
  - Xe điện dưới 20% pin bị ẩn khỏi bản đồ, kể cả khi đang đứng ngay trong bãi, nên chiếc bạn thấy là chiếc đi được.

**Nhịp 2a.** Hiện tại: "Mã QR mờ vẫn mở được xe." / "Không quét được thì nhập mã in trên xe. Ví cần có từ 10.000đ mới mở khóa được."

- Tiêu đề:
  - ★ Không quét được thì nhập mã
  - Mã mờ thì gõ N-05
  - QR trầy vẫn mở được xe
  - Xe chưa mở thì chưa tính tiền (7 tiếng)
  - Quét một lần là mở
  - Mã xe in ngay dưới QR
- Câu phụ:
  - ★ Nhãn trầy hay dính nước thì gõ mã in ngay dưới QR, như N-05. Ví cần có từ 10.000đ mới mở khóa được.
  - Mã xe in ngay dưới QR trên mỗi xe. Xe mở xong mới bắt đầu tính tiền, có khi phải chờ tới 30 giây.
- Nếu chọn câu phụ thứ hai, câu "Ví cần có từ 10.000đ" phải dời sang chỗ khác. Luật EXPERIENCE: lời hứa "từ 500đ" phải đi kèm giới hạn, nên dời sang câu phụ nhịp 0 hoặc bảng nhịp 6.

**Nhịp 3.** Hiện tại: "Đi tới đâu biết tiền tới đó" / câu phụ về GPS (đã chốt).

- Tiêu đề:
  - ★ Đi tới đâu biết tiền tới đó (giữ; sửa hình)
  - GPS nhảy, cước không nhảy
  - 0,5 km thì tính 0,5 km
  - Lúc nào cũng thấy số tiền
  - Số tiền hiện suốt đường đi
- Câu phụ:
  - ★ Màn chuyến hiện số tiền cỡ lớn suốt đường đi. Đi đúng đường app vẽ tới bãi đã chọn thì GPS có nhảy cũng không cộng thêm km nào.
  - Giảng đường tới tòa N1 là 0,5 km theo đường app vẽ, và cước tính đúng 0,5 km đó dù GPS có nhảy giữa chừng.

**Nhịp 4.** Hiện tại: "Trả ở bãi nào cũng được." / "Ảnh trả xe cần thấy xe dựng ngay ngắn trong bãi. Số tiền ngừng tăng từ lúc xe khóa."

- Tiêu đề:
  - ★ Khỏi dắt xe về bãi cũ
  - Trả ở bãi gần lớp nhất
  - Khóa xe là ngừng tính tiền
  - Lấy một bãi, trả bãi khác
  - Trả xe ở tòa N1 cũng được (7 tiếng)
- Câu phụ:
  - ★ Ba bãi của Cơ sở N đều nhận trả xe. Số tiền ngừng tăng từ lúc xe khóa: chuyến này chốt 3.500đ, đúng số app ước tính lúc đầu.
  - Lấy xe ở Bãi giảng đường, trả ở Bãi tòa N1 hay Bãi quảng trường đều được. Chụp một ảnh xe dựng ngay ngắn trong vạch, xe khóa thì số tiền dừng.

**Nhịp 5b.** Hiện tại: "Đi xe sang tận cơ sở B." / "Quãng này đi xe đạp điện, mở khóa phải kèm một ảnh bạn đang đội mũ bảo hiểm."

- Tiêu đề:
  - ★ Sang cơ sở B chừng 35 phút
  - Từ N sang B bằng xe đạp điện (7 tiếng)
  - Xe đạp điện đi được đường lớn (7 tiếng)
  - Ra khỏi trường thì đi xe đạp điện (8 tiếng, dài)
  - Cơ sở B cách 35 phút đạp
- Câu phụ:
  - ★ Scooter điện chỉ chạy trong khuôn viên, nên quãng ra đường lớn dùng xe đạp điện. Trước khi mở khóa, bạn chụp một ảnh đang đội mũ bảo hiểm.
  - Xe đạp điện được đi đường lớn, mở khóa 1.000đ giá sinh viên. Luật bắt đội mũ bảo hiểm, nên app cần một ảnh bạn đang đội mũ trước khi mở khóa.
- Thẻ thời gian, tùy chọn, cần duyệt số suy ra: "Xe đạp điện: chừng 35 phút, khoảng 13.800đ" và "Xe đạp: chừng 20 phút, khoảng 3.400đ".

**Nhịp 6.** Hiện tại: "Bãi nào còn xe", không có câu phụ.

- Tiêu đề:
  - ★ Bãi nào còn xe (giữ, với điều kiện bảng bên dưới trả lời được)
  - Còn 34 xe ở ba bãi
  - Xem xe trước khi ra bãi
  - Giảng đường còn 13 xe
  - Chọn xe từ trên lớp
- Hai phương án "34" và "13" phải lấy số sống từ API, không gõ cứng.
- Câu phụ (mới):
  - ★ Số xe ở từng bãi lấy từ hệ thống lúc bạn mở trang. Đăng nhập bằng email trường để thuê.
  - Giảng viên và nhân viên trả cao hơn giá sinh viên 20%, như scooter điện mở khóa 2.400đ thay vì 2.000đ.

### 4.4 Kết quả máy soát

Lệnh: `node scripts/lint-copy.mjs <tệp>` trong `web`, chạy ngày 30/11. Tệp phương án: `copy-options.md` trong scratchpad của phiên audit; nội dung đã chép đủ ở mục 4.3.

- **Lần 1:** 1 lỗi, 1 cảnh báo.
  - Lỗi `tu-giai-thich` ở "bên dưới" (câu phụ 2a, bản đầu "gõ mã in ngay bên dưới"). Đã sửa thành "ngay dưới QR".
  - Cảnh báo `hai-ve` ở "GPS nhảy, cước không nhảy".
- **Lần 2:** 0 lỗi, 2 cảnh báo.
  - `hai-ve` như trên.
  - `tu-giai-thich` "đây là" ở một bản câu phụ nhịp 6. Đã viết lại.
- **Lần cuối:** 0 lỗi, 1 cảnh báo, là `hai-ve` ở "GPS nhảy, cước không nhảy".
  - Giữ lại có lý do: chỉ dùng nếu người làm đồ án bỏ câu nhịp 3 hiện tại, vì cả trang chỉ được một câu hai vế.
  - "Lấy một bãi, trả bãi khác" cũng là hai vế. Máy không bắt, nên tính chung vào hạn mức đó.
- **Soát tay bổ sung:** không phương án nào có dấu chấm cuối tiêu đề, "chúng tôi", từ mòn hay "là xong".

---

## 5. Việc ưu tiên cho 1,5 ngày

Công: S dưới 1 giờ, M 2–4 giờ, L trên 4 giờ. **Gói tối thiểu** là các việc 1–7, khoảng 10–12 giờ. Việc 8 trở đi làm nếu còn giờ.

| # | Việc | Công | Tệp chính | Cần người làm đồ án chọn trước? |
| --- | --- | --- | --- | --- |
| 0 | Chốt chữ (mục 4.3), chốt điện thoại dùng chung (mục 2.2), chốt phương án nền nhịp 0 (mục 3) | S (15–30 phút trao đổi) | — | **Có**, làm đầu tiên |
| 1 | Tổng quát `ReturnPhoto` thành điện thoại nổi dùng chung, lịch màn theo u, vị trí riêng cho khổ dọc (sửa luôn lỗi mất điện thoại nhịp 4 ở 390) | M | `three/landing/ReturnPhoto.tsx` (thành `PhoneHud.tsx`), `LandingScene.tsx`, `screens.ts` | Có (việc 0) |
| 2 | Nhịp 3: màn `trip` đếm theo `tripS` bằng công thức backend | S (sau việc 1) | `screens.ts`, `rig.ts` (xuất `tripS`), `copy/landing.ts` | Có: dùng 3.300đ lúc 01:12 hay giữ 2.900đ (việc 11) |
| 3 | Nhịp 2a: nhắm lại máy vào nút `qr_label` từ trước bên phải, cao 1,05 m, 50 mm; sửa điểm qua 1 → 2a; giãn hold 2a | S–M | `rig.ts` (`HOLD_KEYS["2a"]`, `MOVE_KEYS[1]`), `beats.ts`, `landing.test.ts` | Không |
| 4 | Nhịp 2a: nhãn QR trầy (texture lúc chạy); màn quét → nhập "N-05" → "Đã mở khóa"; đèn sàn đỏ → bạc hà, chốt khóa nhấc (chép từ `ModelDemo.tsx`) | M | `LandingScene.tsx` (`Hero`), `screens.ts` (màn nhập mã), `copy/landing.ts` | Không |
| 5 | Nhịp 6: bảng nổi trái gồm ba bãi kèm số xe thật và bảng giá sinh viên; soát đường ranh dọc; khổ dọc thành bảng trượt | M | `routes/landing/Overlay.tsx`, `landing.css`, `api/queries.ts` (thêm truy vấn `/public/tariffs`), `copy/landing.ts` | Không (bố cục đã duyệt ở `landing-desktop.html`) |
| 6 | Thay chữ đã chọn; bỏ dấu chấm cuối tiêu đề; cập nhật bảng "Chữ đã chốt" trong EXPERIENCE.md | S | `copy/landing.ts`, `copy/areas.ts`, `EXPERIENCE.md` | **Có** |
| 7 | Nhịp 4: sau "Đúng vị trí" màn chuyển "Đã khóa · 3.500đ · Bãi giảng đường → Bãi tòa N1"; đèn về đỏ, chốt hạ; chữ "Đúng vị trí" to lên | S–M | `screens.ts`, `PhoneHud.tsx`, `LandingScene.tsx` | Không |
| 8 | Nhịp 0: ghim P dựng 3D kèm số thật (A) và bóng lá cau rọi sàn (B); dời điện thoại khổ dọc xuống | M + S–M | `Phone.tsx` hoặc tệp mới `StudioPins.tsx`, `Studio.tsx`, `rig.ts` (`HOLD_KEYS["0"].pt`) | Có (chọn A/B/C) |
| 9 | Nhịp 1: thẻ pin nổi trên hàng xe, một xe pin yếu tắt dần; điện thoại thẻ xe NT-02; dịch khung sang phải | M | `LandingScene.tsx` hoặc tệp mới, `screens.ts`, `rig.ts` (`HOLD_KEYS["1"]`) | Có: xe pin yếu mang mã nào (việc 12) |
| 10 | Nhịp 3: vệt GPS đỏ lệch tuyến; máy đổi bên giữa chuyến | M | `RouteStrip.tsx` (thêm một dải), `rig.ts` (`chase3Vec`) | Không |
| 11 | Nhịp 2b: máy cao 1,2 m nhìn dọc tuyến; màn ước tính NT-05 vẽ tuyến đồng bộ với mặt đất | M | `rig.ts` (`HOLD_KEYS["2b"]`), `screens.ts` | Không |
| 12 | Nhịp 5b: màn NT-08 đội mũ (hình mũ phẳng, không người) trong đoạn 5a → 5b; tùy chọn thêm giá vào thẻ thời gian | S–M | `screens.ts`, `PhoneHud.tsx`, `copy/landing.ts` | Có: cách vẽ ảnh đội mũ; duyệt số suy ra |
| 13 | Số liệu: ví dụ tạm tính 2.900đ lệch công thức backend (ra 3.300đ ở 01:12 · 0,3 km) | S | `screens.ts` (`TRIP_EXAMPLE`), `EXPERIENCE.md`, `app-flow.html` | **Có**: sửa tài liệu theo backend (khuyên) hay ngược lại |
| 14 | Số liệu: seed đặt N-05 pin yếu 14%, nên N-05 không có trên bản đồ thật trong khi trang kể N-05 pin 82% | S | `backend/app/seed/catalog_data.py` (`STATUS_OVERRIDES`), nạp lại seed | **Có**: dời "pin yếu" sang mã khác, hay đổi xe chính của trang |

**Thứ tự gợi ý.**

- **Sáng 1/12:** việc 0, 1, 2, 3.
- **Chiều 1/12:** việc 4, 5, 6.
- **Sáng 2/12:** việc 7, rồi 8 hoặc 9 tùy giờ, chụp lại toàn bộ bằng `shoot.mjs` và soát khổ 390.

Việc 10–12 chỉ làm khi gói tối thiểu đã chụp lại và đạt.

**Rủi ro [Nhận định].**

- Thêm điện thoại trong hệ máy quay ở các nhịp có máy chạy nhanh (2b → 3) có thể làm máy rung theo máy quay. Nên cho bay ra trong các đoạn chuyển lớn.
- Mỗi lần vẽ lại texture canvas 1080 × 2346 tốn vài mili giây, nên chỉ vẽ khi chuỗi hiển thị đổi.
- Giãn hold 2a làm lệch các mốc u trong test e2e và trong bảng HOLDS của brief này.
