# Đối chiếu đầu vào: docs/yeu-cau-he-thong.md (HEAD) so với PRD + addendum

Đầu vào gốc: `docs/yeu-cau-he-thong.md` ở commit HEAD (46 FR, 23 NFR). Đối chiếu với `prd.md`, `addendum.md`, `.memlog.md`, và (mục D) bản working tree của `docs/yeu-cau-he-thong.md`.

Không báo là lỗ hổng các thay đổi cố ý: mở rộng 3 Loại xe (dấu ⟳), FR-47, FR-48, NFR-24, ghi chú cơ sở A/B/N, "gắn xe thật" vào ngoài phạm vi, đổi tên sản phẩm.

## Kết luận nhanh

- Độ phủ: cả 46 FR và 23 NFR gốc đều có mặt trong PRD, giữ nguyên số hiệu. PRD có đủ 48 FR và 24 NFR (đã đếm lại). Không rơi mất yêu cầu nào.
- Chữ nghĩa, độ khó và cách kiểm chứng của các yêu cầu không đánh dấu ⟳ được giữ đúng. Chỉ có vài khác biệt nhỏ ở mục B.
- Quy tắc chấm điểm ("trừ điểm mỗi yêu cầu không làm được, tối thiểu 20 yêu cầu"), ma trận quyền, nguyên tắc phân quyền, các giả định triển khai và phần ngoài phạm vi đều được giữ.
- Lỗ hổng đáng chú ý nhất không nằm ở chỗ yêu cầu bị rơi, mà ở chỗ các yêu cầu mới (FR-47/48) va chạm với yêu cầu cũ chưa được xử lý, cộng với vài chỗ PRD và working tree lệch nhau.

## A. Lỗ hổng và mâu thuẫn quan trọng (xếp theo mức độ)

**A1. NFR-03 mâu thuẫn với NFR-18 trên cùng một luồng (chưa xử lý).**
- Gốc: NFR-03 "Thao tác thuê, trả xe phản hồi ≤ 2 giây" (khi đó thuê và trả chỉ là thao tác CSDL).
- PRD §5: NFR-03 giữ nguyên ≤ 2 giây. Nhưng FR-48 (chấm Ảnh đội mũ trước khi mở khóa) và FR-47 (chấm Ảnh trả xe khi kết thúc Chuyến) đặt AI vào chính hai thao tác đó, và NFR-18 cho phép mỗi lần chấm ảnh ≤ 10 giây.
- Hệ quả: khi demo, thao tác thuê và trả có chấm ảnh không thể đạt NFR-03. Vì GV trừ điểm theo từng yêu cầu, đây là chỗ mất điểm có thể thấy trước.
- Cách xử lý gợi ý: ghi rõ NFR-03 đo phần thuê/trả không tính bước chấm ảnh, hoặc sửa chữ.

**A2. PRD và working tree của `docs/yeu-cau-he-thong.md` lệch nhau (mục D có chi tiết).** Lệch rõ nhất:
- FR-30 (cột kiểm chứng).
- Danh sách trạng thái xe ở FR-22.
- Mệnh đề "(theo luật)" ở FR-48.
- Ngoặc liệt kê tình huống ở NFR-22.
Số lượng thì khớp: cả hai đều 48 FR, 24 NFR, 7 tính năng AI.

**A3. NFR-24 tự mâu thuẫn về "Cờ vi phạm", và vòng đời Ảnh trả xe bị bỏ ngỏ.**
- PRD NFR-24 (và working tree): "Ảnh đội mũ không bị gắn Cờ vi phạm tự xóa sau 30 ngày".
- Nhưng glossary §3 định nghĩa Cờ vi phạm chỉ sinh từ Ảnh trả xe không đạt (FR-47). Ảnh đội mũ không đạt thì bị chặn mở khóa (FR-48), không gắn cờ. Vậy mệnh đề "ảnh đội mũ không bị gắn cờ" vô nghĩa hoặc chưa nói hết ý.
- Ảnh trả xe không có thời hạn lưu trữ nào. Cũng không rõ ảnh trả xe bị gắn cờ và đã xác nhận có lưu mãi hay không.
- Ghi chú: đây là yêu cầu mới (cố ý), nhưng chữ nghĩa cần làm rõ trước khi vào kiến trúc. §6 Quyền riêng tư chỉ nhắc Ảnh đội mũ, không nhắc Ảnh trả xe (cũng chụp ở bãi, có thể có người).

**A4. Giả định chi phí AI (§6) và addendum chưa tính hai tính năng chấm ảnh mới.**
- Gốc (Giả định triển khai): "Chatbot và phân loại ảnh gọi API mô hình ngôn ngữ".
- PRD §6 Chi phí: vẫn chỉ nhắc "Chatbot và phân loại ảnh". Addendum "AI": chỉ nhắc "chatbot (FR-41) và phân loại ảnh (FR-42)".
- Working tree đã mở rộng: "chatbot và các tính năng chấm ảnh (báo hỏng, ảnh trả xe, ảnh đội mũ) gọi API mô hình ngôn ngữ".
- Hệ quả:
  - Addendum thiếu ghi chú kỹ thuật cho FR-47/48 (gọi LLM đa phương thức, "phương án b" trong memlog).
  - Giả định "chi phí AI trong gói miễn phí hoặc vài chục nghìn đồng" yếu đi nhiều: mỗi Chuyến có thể tốn 1–3 lần chấm ảnh khi trả (chụp lại tối đa 2 lần) và ít nhất 1 lần khi mở khóa xe đạp điện, nhân với 1.000 Chuyến mẫu.

**A5. Quy tắc thu gọn phạm vi của đầu vào gốc không còn.**
- Gốc, đoạn mở đầu: "Muốn thu gọn phạm vi thì bỏ trước các yêu cầu có độ khó 'Khó'".
- PRD §8.1: "Không chia tầng... yêu cầu nào cũng là cam kết", thứ tự làm Dễ/Vừa → Khó. Lý do hợp lệ: quyết định của user ghi trong memlog.
- Phần còn thiếu: cách cắt nếu không kịp ("cắt Khó trước") không được ghi ở đâu trong PRD. Rủi ro §7 chỉ nói "rà lại danh sách nộp".
- Gợi ý: thêm một dòng vào §8.1 hoặc §7 để người làm đồ án có sẵn quy tắc khi gần hạn. Sáu yêu cầu Khó trong §8.1 khớp với bản gốc (FR-11, 14, 16, 30, 43, 46).

**A6. Mâu thuẫn có sẵn trong đầu vào gốc, PRD giữ nguyên chưa phát hiện.**
- Tần suất gửi dữ liệu: FR-39 "5 phút/lần khi xe đỗ", còn FR-27 cảnh báo "mất kết nối > 5 phút". Ngưỡng bằng đúng chu kỳ gửi, nên xe đỗ bình thường sẽ liên tục bị báo mất kết nối.
- Giả định gốc "script gửi... mỗi 10 giây" (addendum chép lại) lại khác FR-39 với xe đỗ.
- PRD không nêu lại mâu thuẫn này, chỉ chép nguyên văn. Nên xử lý ở giai đoạn kiến trúc (ví dụ ngưỡng mất kết nối > 2 chu kỳ đỗ, hoặc xe đỗ vẫn gửi nhịp sống thường xuyên hơn).

## B. Khác biệt nhỏ về chữ nghĩa giữa PRD và HEAD (không phải ⟳/mới)

Các thay đổi này không làm sai nghĩa nhưng nên biết:

| Vị trí PRD | Gốc (HEAD) | PRD | Nhận xét |
| --- | --- | --- | --- |
| FR-22 | Liệt kê 5 trạng thái: sẵn sàng / đang chạy / pin yếu / bảo trì / mất kết nối | Chỉ "màu theo Trạng thái xe" (⟳ chỉ thêm biểu tượng theo Loại xe); glossary §3 liệt kê 6 trạng thái, thêm "đã đặt giữ" | Danh sách tường minh bị rơi. "Đã đặt giữ" là trạng thái mới không đánh dấu, chưa nằm trong FR-22 gốc hay working tree. Nên chọn một trong hai: 5 hay 6 trạng thái. |
| NFR-22 | Có ngoặc "(đổ xe, lộ trình lạ, hao pin bất thường)" xác định 10 tình huống | Bỏ ngoặc | Mất định nghĩa tập tình huống phải phát hiện đúng ≥ 8/10. FR-44 đã nói tương đương, nhưng NFR-22 là chỗ kiểm chứng. |
| NFR-07 | "Vị trí xe trên bản đồ trễ ≤ 10 giây" | "Vị trí Xe trên bản đồ quản trị" | Thu hẹp sang bản đồ quản trị. Hợp lý vì gốc đặt nó trong nhóm "NFR – Web quản trị", nhưng bản đồ app người thuê (FR-07) không còn NFR độ trễ. |
| Nhóm NFR "Người thuê" / "Web quản trị" / "Chung" / "AI" | Gom theo giao diện | Gom theo thuộc tính chất lượng | Mất thông tin NFR nào áp dụng cho giao diện nào. Hầu hết đã suy ra được từ chữ nghĩa NFR (NFR-01 "App người thuê", NFR-11 "Web quản trị"). Còn NFR-09, NFR-10 gốc nằm ở nhóm Web quản trị, PRD đặt chung. |
| Ma trận, dòng danh mục | "Thêm/sửa/xóa xe, bãi, vùng hoạt động" | "Danh mục Xe, Bãi xe, vùng" | Mất động từ "thêm/sửa/xóa", FR-28/29/30 vẫn nêu đủ. |
| Ma trận, dòng điều khiển xe | "Khóa/mở xe từ xa, chuyển bảo trì" | "Lệnh xe, chuyển bảo trì" | Lệnh xe gồm cả bật còi, nghĩa rộng hơn một chút nhưng khớp FR-24. |
| Vai trò Nhân viên vận hành | "bảo trì xe tại campus" | "bảo trì xe" | Cố ý theo nhiều cơ sở, hợp lý. |
| Vai trò Quản trị viên | Nguyên tắc: "Mọi thao tác **của quản trị viên** liên quan đến tiền, giá, tài khoản đều ghi nhật ký" | "mọi thao tác về tiền, giá và tài khoản đều được ghi vào nhật ký" | Bỏ chủ ngữ, nghĩa rộng hơn, nhất quán với NFR-10. |
| FR-33 | "vào ví người thuê" | "Quản trị viên nạp hoặc hoàn tiền thủ công vào Ví" | Thêm chủ thể, bỏ "người thuê", không sai nghĩa. |
| Cột "Vai trò dùng" của bảng AI | Có trong FR-41..45 | Không có cột, chuyển vào ma trận quyền và các đoạn dẫn nhập | Mất vài chi tiết nhỏ, ví dụ FR-43 "Quản trị viên (nhân viên xem gợi ý)". Ma trận vẫn khớp. |
| Mệnh đề "Tìm đường dùng dịch vụ có sẵn... không tự viết thuật toán" | Có | Addendum chỉ ghi "OSRM hoặc OpenRouteService; cần profile xe đạp" | Mất ý định "không tự viết thuật toán". §6 Chi phí vẫn nhắc "tìm đường dùng dịch vụ có sẵn". |
| Glossary "Cảnh báo" | (gốc không định nghĩa, ma trận: NVVH và QTV đều nhận) | "gửi Nhân viên vận hành" | Glossary hẹp hơn ma trận (ma trận cho QTV cũng nhận/xử lý). |

Các chỗ khác (FR-04, FR-15, FR-19, FR-33…) chỉ đổi cách viết hoa thuật ngữ hoặc dấu chấm phẩy. Không làm đổi nghĩa.

## C. Ý định định tính và thuật ngữ

1. **"Giảng viên trừ điểm mỗi yêu cầu không làm được, tối thiểu 20":** giữ nguyên ở §0 và SM-1. Điểm này PRD làm tốt, và còn mở rộng thành nguyên tắc "mỗi yêu cầu là một cam kết phải demo được".
2. **"Dock sạc"** có trong FR-46 và glossary nhưng không FR nào quản lý Dock sạc (bản gốc cũng vậy; FR-29 chỉ có tọa độ, bán kính, sức chứa). PRD kế thừa nguyên, không tệ hơn gốc, nhưng nên làm rõ ở giai đoạn thiết kế dữ liệu (Dock sạc là dữ liệu cố định của cảnh 3D hay thực thể quản lý được).
3. **Lý do "đội mũ theo luật":** chỉ có trong working tree (FR-48 "(theo luật)") và memlog. PRD không nêu lý do pháp lý của việc bắt buộc đội mũ với xe đạp điện (§4.2 và FR-48 không nhắc). §6 Pháp lý chỉ nói về scooter điện. Mất lý do thì người đọc sau không biết ràng buộc này là bắt buộc hay chỉ là chính sách sản phẩm.
4. **Hành trình người dùng (UJ) chứa hành vi không thuộc FR nào:**
   - UJ-2: "chỉ đường tới bãi gần nhất" khi kết thúc sai chỗ.
   - UJ-3: "hoàn một phần tiền". FR-34 chỉ nói "duyệt thì tự cộng tiền", không nói số tiền hoàn có chỉnh được không.
   - Hai chỗ này không phải ý của user ở đầu vào; PRD đã gắn ASSUMPTION cho cả 5 UJ ở §2.3, nên chỉ cần nhớ khi chia epic: đừng coi đó là yêu cầu cam kết, trừ khi được thêm FR.
5. **Giọng và cảm giác sản phẩm:** đầu vào gốc không có phần nào về giọng hoặc cảm giác, nên không có gì để rơi mất. PRD chuyển Câu hỏi mở 3 và addendum xử lý đúng.
6. **Phần "Ngoài phạm vi" của gốc:** cả 4 hạng mục (FCM, giới hạn tốc độ/vùng giảm tốc, tạm dừng/khuyến mãi/điều chuyển, uptime/200 user/coverage) đều có trong PRD §8.2 với lý do giữ nguyên. PRD thêm "gắn xe thật" và "tự ngắt động cơ khi ra khỏi vùng" (cố ý).

## D. Working tree `docs/yeu-cau-he-thong.md` so với PRD

**Khớp:**
- Số lượng: 48 FR, 24 NFR, 7 tính năng AI. Tôi đã đếm lại từng phần của cả hai bản.
- Tất cả yêu cầu ⟳ (FR-07, 10, 22, 23, 27, 28, 30, 35, 36, 39, 42, 44, 45, 46; NFR-02, 04, 18, 20, 21): chữ nghĩa khớp, trừ các chỗ lệch ở bảng dưới.
- Ma trận quyền: dòng Ảnh trả xe/Ảnh đội mũ giống nhau.
- Giả định triển khai: mục vùng chạy theo Loại xe, 3D cơ sở N, và AI chấm ảnh có mặt ở cả hai.
- Ngoài phạm vi: cùng có "gắn xe thật".

**Lệch nhau cần sửa một trong hai bên (ưu tiên: PRD là nguồn đúng, sửa working tree):**

| Vị trí | Working tree | PRD | Hành động gợi ý |
| --- | --- | --- | --- |
| FR-30, cột kiểm chứng | "…scooter điện ra ngoài campus thì có cảnh báo" | "…scooter điện chạy ra ngoài campus thì sinh Cảnh báo, **còn xe đạp đi tới cơ sở khác thì không**" | Working tree thiếu vế phủ định, vế đó là phần kiểm chứng quan trọng cho Vùng hoạt động theo Loại xe. Sửa working tree. |
| FR-22 | Giữ danh sách 5 trạng thái | Không liệt kê; glossary có 6 (thêm "đã đặt giữ") | Thống nhất số trạng thái (A, bảng B). |
| NFR-22 | Giữ ngoặc 3 tình huống | Bỏ ngoặc | Khôi phục ngoặc ở PRD, hoặc bỏ ở working tree. |
| FR-48 | Có "(theo luật)" | Không có | Thêm vào PRD (xem C3). |
| FR-48, cột kiểm chứng | "…ảnh có đội mũ thì mở được" | Thêm "scooter điện không có bước chụp" | Working tree thiếu ca kiểm chứng scooter điện, nên thêm. |
| NFR-24, tên nhóm | "Quyền riêng tư" | Nằm trong nhóm "Bảo mật và quyền riêng tư" | Chỉ khác cách gom, không phải lỗi. |
| Giả định AI | Chatbot **và các tính năng chấm ảnh** gọi API mô hình ngôn ngữ | §6 Chi phí và addendum chỉ nhắc chatbot + phân loại ảnh | PRD/addendum cần bắt kịp working tree (xem A4). |
| FR-47 | Có cột "Vai trò dùng": "Người thuê gửi, nhân viên xác nhận cờ" | Trong thân bảng không có cột vai trò; phụ thuộc ma trận | Không lệch ý. |

Working tree còn giữ cách gom theo vai trò ("Phía người thuê có 21 FR và 6 NFR"…). Con số này vẫn đúng vì FR-47/48 nằm ở phần AI, không phải phần người thuê. Nhưng người đọc có thể thấy FR-48 (người thuê chụp mũ) không được đếm ở "Người thuê 21 FR". Nên ghi rõ ở working tree hoặc bỏ cách đếm theo vai trò.

## E. Việc nên làm tiếp (theo thứ tự)

1. Xử lý A1 (NFR-03 so với NFR-18) trước khi chốt PRD, vì nó là điểm GV có thể bắt.
2. Làm rõ NFR-24 (A3): ảnh nào được xóa sau 30 ngày, ảnh trả xe bị gắn cờ lưu bao lâu.
3. Cập nhật §6 Chi phí và addendum "AI" cho FR-47/48 (A4).
4. Đồng bộ lại working tree theo bảng D, và thống nhất số trạng thái xe ở FR-22.
5. Thêm quy tắc "cắt Khó trước" vào §8.1 hoặc §7 (A5), và ghi mâu thuẫn FR-27/FR-39 (A6) cho giai đoạn kiến trúc.
