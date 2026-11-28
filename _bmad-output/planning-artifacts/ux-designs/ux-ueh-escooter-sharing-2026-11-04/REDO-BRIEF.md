# Làm lại phần UX: ghi chú bàn giao

Ngày 13/11/2026. Người làm đồ án chưa hài lòng với phần UX đã làm và quyết định bỏ hướng hiện tại, làm lại từ đầu ở phiên sau. Tệp này ghi lại những gì phiên sau cần biết để không lặp lại đường cũ.

## Tình trạng lúc dừng

- **PRD:** bản final, 48 FR và 24 NFR. Không đổi.
- **`DESIGN.md` và `EXPERIENCE.md`:** vẫn là khung trống, trạng thái draft. Chưa có quyết định thiết kế nào được ghi vào hai tệp này.
- **Toàn bộ công sức UX đã dồn vào một trang kể chuyện chạy theo cuộn.** Trang này không có trong PRD.
  - `.working/story/`: bản 1, đã qua hai agent audit độc lập (chữ; PRD, logic và hình) và sửa theo.
  - `.working/story-v2/`: bản "đậm hơn" (đồng hồ khổ lớn sau xe, mỗi cảnh một góc máy, hàng 10 xe ở cảnh dự báo). Chưa audit. Người làm đồ án xem xong vẫn chưa hài lòng.
- **Không xóa gì.** Hai bản trên và các thư mục cũ trong `.working/` giữ lại làm tư liệu và nguồn asset, không phải điểm xuất phát của lần làm lại.

## Phản hồi của người làm đồ án, theo thứ tự thời gian

| Phản hồi | Về cái gì |
|---|---|
| "hơi giới thiệu, quá tập trung vào chiếc scooter, không kể một câu chuyện gì" | Bản nháp đầu |
| "cách hành văn hơi slop", "không đúng ngôn ngữ marketing commercial", "rất rất slop" | Chữ tiếng Việt, bị bác ba lần |
| "vẽ nhân vật quá xấu" | Nhân vật người do AI vẽ |
| "dựng bằng các object quá đơn hình nên hơi xấu" | Cảnh 3D low-poly (cây, tòa nhà) |
| "thôi chỉ cần cái 2D xe chạy, góc nhìn sideway", rồi "yeah much cleaner" | Cảnh xe chạy 2D nhìn ngang trên nền nét mảnh: thứ duy nhất được khen rõ |
| "phần bản đồ này chưa thể hiện một cái gì cả", "vẫn chưa hiểu ý bạn làm" | Bản đồ trừu tượng, biểu đồ cột dự báo |
| "màu trắng hơi plain" | Nền trang |
| "tại sao lại viết hành trình Thảo, rốt cuộc đây là web cho ai" | Trang lẫn chuyện nhân viên vào trang cho người thuê |
| "chưa đủ wow dưới góc nhìn landing page", "cứ trống và đơn điệu kiểu gì" | Bản 1 sau audit |
| "đập và làm lại phần UX đi vì chưa thấy hài lòng lắm" | Sau khi xem bản 2. Lý do cụ thể chưa được nói ra |

## Vì sao đi sai, nhìn từ cách làm

- **Dựng trước, chốt hướng sau.** Chưa có hướng nào được người làm đồ án duyệt trên giấy mà đã viết code, rồi vá gần 40 vòng trên cùng một bản thử. Mỗi vòng sửa một lời chê, không vòng nào hỏi lại "thế nào là đạt".
- **Chưa từng có trang mẫu do chính người làm đồ án chọn là "wow".** Tham chiếu chỉ có style Refero "Apple iPhone Duo", một prompt mẫu về trang cuộn, và ảnh WareTrack cho cảnh 3D.
- **Đối tượng của trang được hỏi quá muộn.** PRD không có landing page; vai gần nhất là Khách (chưa đăng nhập, FR-06).
- **Bộ quy tắc tiết chế của `design-hybrid` kéo trang về phía "sạch", trong khi mong muốn là "wow".** Hai thứ này chưa được phân xử với người làm đồ án.
- **Hai tệp UX chính thức bị bỏ trống** trong lúc làm một trang nằm ngoài yêu cầu chấm điểm.

## Câu hỏi phải trả lời trước khi dựng lại

1. Làm lại cái gì: chỉ trang kể chuyện, hay UX của cả sản phẩm (app người thuê, web quản trị, màn giám sát 3D)?
2. Chưa hài lòng ở đâu cụ thể với bản 2? Nhờ chỉ vào từng cảnh.
3. Hai hoặc ba trang web mà người làm đồ án thấy "wow" là trang nào, và thích điểm gì ở mỗi trang?
4. Trang kể chuyện có đưa vào PRD không, hay là phần thêm ngoài yêu cầu?
5. Dành bao nhiêu thời gian cho phần này? Môn HTTT trừ điểm theo yêu cầu không làm được, và trang này không phải yêu cầu.
6. Còn mở từ trước: ảnh campus bản lớn hơn (ảnh hiện có rộng 798px) và quyền dùng ảnh; mẫu xe đạp cụ thể; giá thật.

## Ràng buộc còn hiệu lực

- Không vẽ nhân vật người. Không dựng thế giới 3D low-poly. Không lưới thẻ "tiêu đề + một câu".
- Chữ cho người dùng cuối theo `.claude/skills/design-hybrid/references/copy-vi.md`: lấy chuẩn từ copy thật của nhãn hàng Việt, không tự chế giọng.
- Trang cho người thuê không kể chuyện nhân viên; phần vận hành chỉ nói lợi ích người thuê nhận được (PRD §1).
- Bám nhận diện UEH: xe màu xanh `#005f69`, logo UEH trên hộp pin. Logo thật chỉ dùng ở bản cục bộ, không đưa lên artifact.
- Tài liệu Fusion của mô hình xe chưa được lưu: không sửa, không lưu. Chỉ xuất bằng script chỉ đọc.
- Không tự đăng lại artifact đã bị xóa. Không chạy `live` hay `hooks on` của Impeccable khi chưa được yêu cầu. Không xóa tệp.

## Thứ dùng lại được

- **Asset** trong `.working/story-v2/assets/`: `scooter.glb` (xuất từ mô hình Fusion thật), `ueh-logo.png`, `scooter-line.png`, `scooter-line-deep.png`, `scooter-side.png`, `campus.jpg`; phông Be Vietnam Pro trong `fonts/`; three 0.187 trong `vendor/`.
- **Công cụ kiểm tra** trong `.working/proto-tools/`: `walk.mjs` (chụp các mốc và điểm giữa), `barcheck.mjs` (chữ đè lên hình), `lines.mjs` (xuống dòng tiêu đề), `check2.mjs` (khoảng hở dọc), `stills.mjs` và `still2.mjs` (ảnh tĩnh từ mô hình). Cần `npm i` trong thư mục đó để có `playwright-core`; các script trỏ tới Chrome cài sẵn trên máy.
- **Kỹ thuật đã chạy được:** cảnh dính điều khiển bằng cuộn, quét mặt cắt để tô màu xe, chế độ nét vẽ che nét khuất, canvas trong suốt để đặt chữ lớn sau xe, vẽ lại khi có thay đổi.
- **Sự thật PRD đã đối chiếu:** cước tính theo phút thực tế; đi đúng tuyến thì km tính theo tuyến gợi ý (FR-14); trả xe phải trong bãi (FR-13); Khách xem được bản đồ và bảng giá, bấm thuê thì sang đăng nhập (FR-06); chatbot cần đăng nhập và không biết vị trí; dự báo chỉ gợi ý thêm bớt xe, không điều chuyển xe (FR-43, §8.2); nạp ví qua VNPay sandbox; số dư tối thiểu 10.000đ.
- **Stack đã chốt:** Vite + React 19, Tailwind v4 + shadcn/ui, CSS + gói `motion`, three + react-three-fiber cho FR-46. Máy đang có Node 20.18, cần từ 22.12.
- **Skill `design-hybrid`** vẫn là skill thiết kế của repo. Nếu hướng mới cần "wow" hơn mức skill cho phép, sửa skill sau khi người làm đồ án đồng ý, đừng lặng lẽ làm trái.
