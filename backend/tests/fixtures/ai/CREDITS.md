# Bộ mẫu đánh giá AI (story 9.1, phần 9.2)

| Tệp | Nội dung | Nhãn |
| --- | --- | --- |
| `complaints.json` | 30 khiếu nại Cước viết tay, mỗi mẫu kèm dữ liệu Chuyến (Cước tính bằng hàm Cước thật, Bảng giá sinh viên) | `label`: 6 loại khiếu nại, 5 mẫu mỗi loại |
| `chat_questions.json` | 20 câu hỏi chatbot mẫu và dữ liệu một Người thuê mẫu, dùng cho script đo độ trễ | không gán nhãn |
| `damage.csv` | 30 ảnh Báo hỏng: 5 ảnh mỗi loại lỗi (có 22; thiếu d06, d07, d09, d10, d22, d24, d29, d30) | `category`, `severity` |
| `return.csv` | 30 Ảnh trả xe: 15 đạt, 15 không đạt | `label` pass/fail |
| `helmet.csv` | 30 Ảnh đội mũ: 15 có mũ, 15 không | `label` pass/fail |

Khiếu nại và câu hỏi do người làm đồ án soạn, không lấy từ nguồn ngoài.

## Ảnh tổng hợp (khi chưa có ảnh chụp)

`app/ml/eval/synth_photos.py` vẽ 30 Ảnh đội mũ và 30 Ảnh trả xe bằng Pillow theo cột `mo_ta`,
đúng tên tệp trong CSV, không tải ảnh nào từ mạng. Script đánh giá dùng bộ này khi chạy với
`--synthetic`, ghi `params.dataset = "synthetic"` vào `model_run`. Đây là hình vẽ phẳng: số đo trên
bộ này chỉ kiểm khung, chưa thay được ảnh chụp thật trong khuôn viên.

## Ảnh

Ảnh đặt ở `images/<damage|return|helmet>/` đúng tên tệp trong tệp CSV. Tên tệp mang nhãn
(`d01-tire-minor.jpg`, `r16-fail.jpg`, `h16-no.jpg`) để `FakeLlm` chấm theo tên khi demo mất
mạng; đổi tên thì sửa cả CSV. Cột `mo_ta` là cảnh cần chụp. Ảnh có người phải được người đó đồng ý.

Ưu tiên ảnh tự chụp xe thật trong khuôn viên. Ảnh lấy từ nguồn ngoài chỉ dùng ảnh có giấy phép cho
phép dùng lại (CC BY, CC BY-SA, CC0, phạm vi công cộng) và ghi đủ vào bảng dưới: tác giả, nguồn,
giấy phép, đã sửa gì (cắt, thu nhỏ).

| Tệp | Nguồn | Tác giả | Giấy phép | Chỉnh sửa |
| --- | --- | --- | --- | --- |
| `d01-tire-minor.jpg` | https://commons.wikimedia.org/wiki/File:Portishead_MMB_15_Marina.jpg | mattbuck | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | thu nhỏ 1280 px, nén lại JPEG, xóa EXIF |
| `d02-tire-major.jpg` | https://www.flickr.com/photos/50642338@N00/1326490541 | Simon Law (sfllaw) | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | nén lại JPEG, xóa EXIF |
| `d03-tire-minor.jpg` | https://commons.wikimedia.org/wiki/File:Cykeld%C3%A4ck_-_Bike_tyres_-_2025.jpg | Foto: Jonn Leffmann / Wikipedia | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | cắt, thu nhỏ 1280 px, nén lại JPEG, xóa EXIF |
| `d04-tire-major.jpg` | https://commons.wikimedia.org/wiki/File:%E8%87%AA%E8%BB%A2%E8%BB%8A_(1711135008).jpg | ketou-daisuki (Kyoto) | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | cắt, thu nhỏ 1280 px, nén lại JPEG, xóa EXIF |
| `d05-tire-minor.jpg` | https://commons.wikimedia.org/wiki/File:Achter_im_Fahrrad.jpg | Immanuel Giel | Phạm vi công cộng (tác giả tự công bố) | thu nhỏ 1280 px, nén lại JPEG, xóa EXIF |
| `d08-brake-major.jpg` | https://commons.wikimedia.org/wiki/File:Wornout_brake_pad.jpg | Sarang | Phạm vi công cộng (tác giả tự công bố) | nén lại JPEG, xóa EXIF |
| `d11-handlebar-major.jpg` | https://www.flickr.com/photos/71861129@N00/2250035997 | David B. Gleason (mindfrieze) | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | nén lại JPEG, xóa EXIF |
| `d12-handlebar-minor.jpg` | https://commons.wikimedia.org/wiki/File:14-02-02-v%C3%A9lo-%C3%A0-Strasbourg-RalfR-26.jpg | Ralf Roletschek | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | cắt, thu nhỏ 1280 px, nén lại JPEG, xóa EXIF |
| `d13-handlebar-major.jpg` | https://www.flickr.com/photos/78343135@N00/7667545088 | Harry Wood | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | nén lại JPEG, xóa EXIF |
| `d14-handlebar-minor.jpg` | https://commons.wikimedia.org/wiki/File:Bicycle_without_saddle_and_tires.jpg | Tiia Monto | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | cắt, thu nhỏ 1190 px, nén lại JPEG, xóa EXIF |
| `d15-handlebar-minor.jpg` | https://www.flickr.com/photos/12583853@N00/6455117 | Dave Gingrich (ndanger) | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | nén lại JPEG, xóa EXIF |
| `d16-chain_pedal-minor.jpg` | https://www.flickr.com/photos/13542896@N00/2915350690 | Tanel Teemusk | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | cắt, nén lại JPEG, xóa EXIF |
| `d17-chain_pedal-major.jpg` | https://commons.wikimedia.org/wiki/File:2018-08_Kettenbruch_am_Quicklink_nach_3800_km.jpg | Joachim Schwender | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | thu nhỏ 1280 px, nén lại JPEG, xóa EXIF |
| `d18-chain_pedal-minor.jpg` | https://www.flickr.com/photos/99247795@N00/8982358375 | Richard Masoner / Cyclelicious | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | cắt, nén lại JPEG, xóa EXIF |
| `d19-chain_pedal-major.jpg` | https://www.flickr.com/photos/74163253@N00/2580694362 | Thirteen Of Clubs | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | nén lại JPEG, xóa EXIF |
| `d20-chain_pedal-minor.jpg` | https://commons.wikimedia.org/wiki/File:Rusty_bike_chain_02.jpg | Ixtlilto | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | thu nhỏ 1280 px, nén lại JPEG, xóa EXIF |
| `d21-broken-major.jpg` | https://www.flickr.com/photos/99247795@N00/3045407072 | Richard Masoner / Cyclelicious | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | nén lại JPEG, xóa EXIF |
| `d23-broken-major.jpg` | https://commons.wikimedia.org/wiki/File:Destroyed_electric_kick_scooter.jpg | Tarre10 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | cắt, thu nhỏ 1056 px, nén lại JPEG, xóa EXIF |
| `d25-broken-major.jpg` | https://commons.wikimedia.org/wiki/File:Crushed_Bike.JPG | Chris G | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | cắt, nén lại JPEG, xóa EXIF |
| `d26-other-minor.jpg` | https://commons.wikimedia.org/wiki/File:Hamburg,_Fahrrad_am_Holl%C3%A4ndischen_Brookfleet_--_2016_--_2977.jpg | Dietmar Rabich | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | thu nhỏ 1280 px, nén lại JPEG, xóa EXIF |
| `d27-other-minor.jpg` | https://www.flickr.com/photos/30264437@N02/3658200595 | Ivy Dawned | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | nén lại JPEG, xóa EXIF |
| `d28-other-minor.jpg` | https://commons.wikimedia.org/wiki/File:Old_bicycle_bell.jpg | Peachyeung316 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | thu nhỏ 1280 px, nén lại JPEG, xóa EXIF |
