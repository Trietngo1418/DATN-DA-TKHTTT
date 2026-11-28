# Hướng dẫn vẽ sơ đồ hoạt động (tệp .act)

Thư mục làm việc: `C:\Users\ngotr\AppData\Local\Temp\claude\44150528d09748d3\1759f4cd-c31d-497a-b907-78b01d7991b8\scratchpad\uml`
Chạy: `cd` vào thư mục đó rồi `node act.mjs act out/act` (vẽ cả thư mục) hoặc `node act.mjs act/ucNN-ten.act out/act` (một tệp). Script in kích thước, số chỗ cắt và mọi lỗi. Mục tiêu: **0 lỗi, 0 chỗ cắt** cho mọi tệp. Xem ảnh `out/act/ucNN-ten.png` bằng công cụ Read để soát bằng mắt.

Mẫu đã vẽ: `act/uc11-mo-khoa-xe.act` (đọc trước khi viết).

## 1. Cú pháp

```
title: Mở khóa xe
lanes: Người thuê | Hệ thống | Dịch vụ AI
rowgap: 24            # tùy chọn, khe giữa hai hàng (mặc định 24)
lanew: 0 | 360 | 0    # tùy chọn, bề rộng tối thiểu từng làn (0 = tự tính)

[nodes]
id  loại  làn  hàng  [c=số] [w=số] [minw=số] [dx=số]  chữ
[edges]
nguồn > đích [: điều kiện] [| p=cổngnguồn-cổngđích ch=số gs=l|u gx=số gy=số]
```

- `làn`: chỉ số làn, đếm từ 0 theo dòng `lanes`. `hàng`: số thứ tự hàng (cho phép số lẻ như 2.5). Nút cùng hàng nằm cùng độ cao.
- `c=`: cột con trong làn (mặc định 0). Cột con xếp trái→phải theo giá trị (−1, 0, 1). Dùng `c=1` cho nhánh lỗi đặt bên phải luồng chính.
- `w=`: bề rộng tối đa một dòng chữ của hành động (mặc định 232 px). `minw=`: bề rộng tối thiểu của hộp.
- `dx=`: dịch ngang nút bao nhiêu px so với tâm cột con (âm là sang trái). Chỉ dùng khi bản slide đặt nút lệch cột, hoặc để nhãn điều kiện khỏi đè hộp bên cạnh. Bề rộng làn không đổi theo `dx`.
- Chữ: `~` là dấu cách không ngắt (giữ "mở~khóa" trên một dòng), `//` là xuống dòng bắt buộc. Script tự cân hai dòng.
- Điều kiện trên cạnh cũng nhận `//` để xuống dòng, ví dụ `d2 > a10 : Mức nặng, xe // chưa bảo trì`. Nhãn đặt trên đoạn ngang thì các dòng xếp lên trên.

Loại nút:

| loại | ký hiệu UML | ghi chú |
|---|---|---|
| `start` | nút khởi đầu ● | đúng 1 nút mỗi sơ đồ |
| `end` | nút kết thúc ◉ | kết thúc bình thường của use case |
| `flowend` | kết thúc luồng ⊗ | nhánh bị hủy/từ chối dừng tại đó (như slide thầy dùng cho [Out of Stock]) |
| `act` | hành động (hộp bo góc) | |
| `call` | hành động gọi, có ký hiệu cái cào | gọi use case «include» hoặc «extend»; chữ = đúng tên use case được gọi |
| `dec` | nút quyết định ◇ | 1 vào, ≥2 ra, mọi nhánh ra có điều kiện |
| `merge` | nút hợp ◇ | ≥2 vào, 1 ra; dùng để đóng nhánh và nhận vòng lặp |
| `fork` / `join` | thanh phân nhánh / hợp nhất | thanh tự dài ra phủ các nút nối với nó; fork phải có join |
| `obj` | nút đối tượng (hộp vuông) | chữ dạng "Phiếu báo hỏng // [mới]"; chỉ dùng khi thật cần |
| `send` / `recv` | gửi / nhận tín hiệu (ngũ giác) | ví dụ gửi thông báo, nhận kết quả VNPay |
| `time` | sự kiện thời gian (đồng hồ cát) | chữ đặt bên phải, ví dụ "Sau 10 phút", "Mỗi 1 phút" |

Cạnh: cổng `t b l r` (trên, dưới, trái, phải); `*` = tự chọn. Tự chọn: cùng cột → đi thẳng dưới lên trên; cùng hàng → đi ngang; lệch cả hai → ra cạnh bên rồi gập xuống đỉnh nút đích (một lần gập). Vòng lặp đi lên: dùng `p=l-l` hoặc `p=r-r` để vòng bên trái/phải, `ch=` dịch kênh vòng ra xa thêm (px). `gs=l` đặt nhãn điều kiện bên trái đoạn dọc, `gs=u` đặt dưới đoạn ngang; `gx= gy=` dịch nhãn.

## 2. Luật UML (theo `research/uml-rules.md`, mục A1–A14)

1. Đúng 1 nút khởi đầu. Có ít nhất 1 nút kết thúc; mọi nút tới được từ nút đầu và đi tới được nút kết thúc (script kiểm).
2. Nút quyết định chỉ rẽ nhánh, không làm việc: đặt hành động kiểm tra **trước** ◇ ("Kiểm tra số dư"), điều kiện viết trên nhánh ra. Điều kiện loại trừ nhau và phủ đủ, ngắn, bù nhau: [Đạt] / [Không đạt], [Còn hạn] / [Hết hạn], [Có mũ] / [Không thấy mũ]. Không viết "Nếu". `[else]` tối đa 1 nhánh (hạn chế dùng).
3. Đóng nhánh quyết định bằng **nút hợp**, không bằng thanh hợp nhất. Fork đóng bằng join.
4. Vòng lặp (nhập lại, chụp lại) quay về một **nút hợp** đặt trước bước được lặp, không đi thẳng vào hành động. Hành động chỉ có 1 đường vào và 1 đường ra (script báo nếu sai).
5. Hành động đặt trong làn của bên thực hiện: người bấm/nhập/chụp ở làn tác nhân; kiểm tra, ghi, tính, gửi ở làn "Hệ thống"; dịch vụ ngoài xử lý ở làn của nó. Tác nhân chính ở làn trái nhất, "Hệ thống" ở giữa, tác nhân phụ bên phải. Tối đa 4 làn.
6. Use case được include → nút `call` tại đúng vị trí trong luồng. Use case mở rộng (extend) → nút `dec` ngay trước, nhánh điều kiện extend đi vào nút `call`, nhánh kia đi vòng qua rồi gặp lại ở nút hợp.
7. Use case được include (UC15, 16, 22, 28, 32) và use case mở rộng (UC12, 17, 42) cũng có sơ đồ riêng. Sơ đồ đó không có làn tác nhân chính nếu không có ai bấm; bắt đầu bằng nút khởi đầu trong làn "Hệ thống" ("Nhận yêu cầu…"), kết thúc bằng trả kết quả về use case gọi.
8. Trigger thời gian (UC10 hết hạn giữ, UC28 quá 30 giây, UC30 mỗi 1 phút): dùng nút `time`. Không thêm tác nhân "Bộ hẹn giờ". Với UC30: `start` → `time` "Mỗi 1 phút" → …
9. Song song thật (UC30: kiểm tra ngưỡng song song với chấm điểm bất thường) mới dùng fork/join. Không dùng fork cho việc tuần tự.
10. Tối đa khoảng 15 hành động và 4 quyết định mỗi sơ đồ. Bỏ bước hiển nhiên, gộp hai bước nhỏ liền nhau trong cùng làn.

## 3. Luật chữ (theo `research/vi-presentation-voice.md`)

- Tên hành động: động từ + vật, viết hoa kiểu câu, ngắn (2–7 tiếng), không chấm cuối. Ví dụ: "Quét mã QR hoặc nhập mã xe", "Ghi giao dịch trừ cước", "Gửi ảnh cho AI chấm". Không viết "Hệ thống kiểm tra…" (làn đã nói ai làm).
- Không tiếng Anh trong sơ đồ (trừ QR, OTP, VNPay, AI, Excel, IoT, km). Không "được… bởi", không "việc + động từ", không "thực hiện".
- Số: "10.000đ", "30 giây", "15 phút", "20%", "5 lần".
- Thuật ngữ đúng PRD §3: Chuyến, Cước, Ví, Nợ cước, Số dư tối thiểu, Bãi xe, Vùng cấm đỗ, Cờ vi phạm, Ảnh trả xe, Ảnh đội mũ, Lệnh xe, Mã thiết bị, Báo hỏng, Điểm lái, Sự kiện lái (viết thường giữa câu trong sơ đồ: "ghi nợ cước").
- Tên làn đúng tên tác nhân trong `uc-model.md`.

## 4. Kích thước (để chữ đủ to trên slide 1920×1080)

Ảnh ở tỉ lệ 1 phải: **rộng ≤ 1150 px, cao ≤ 800 px** (script in `W×H`). Ưu tiên cao ≤ 760. Quá cao thì: gộp bước, đặt nhánh lỗi sang cột phải cùng hàng với nút quyết định (như mẫu), giảm `rowgap` xuống 20. Quá rộng thì giảm `w=` hoặc bớt làn. Sơ đồ nhỏ (≤ 8 nút) không cần lấp đầy, slide sẽ ghép hai sơ đồ.

## 5. Bố cục gọn, không cắt

- Luồng chính đi thẳng xuống trong một cột (thường cột c=0 của làn "Hệ thống"). Nhánh lỗi rẽ phải sang `c=1` cùng hàng, rồi xuống `flowend` ở hàng dưới.
- Chuyển làn: đặt nút đích cùng hàng với nút nguồn để mũi tên nằm ngang thẳng, hoặc hàng dưới để mũi tên gập một lần.
- Đường ngang đi qua một làn ở giữa thì hàng đó của làn giữa phải trống.
- Vòng lặp: nút hợp đặt ngay trên bước được lặp; cạnh quay về đi `p=l-l` (vòng trái) hoặc `p=r-r`, tránh đi qua nút khác; tăng `ch` nếu đè.
- Hai nhánh không dùng chung một đoạn thẳng (script báo "chồng lên").

## 6. Ghi chú cho slide: `notes/ucNN.json`

Mỗi use case một tệp JSON (UTF-8), dùng để dựng slide:

```json
{
  "id": "UC11",
  "title": "Mở khóa xe",
  "dfd": "3.2",
  "fr": "FR-09, FR-10, FR-48",
  "actors": "Người thuê",
  "trigger": "Người thuê quét mã QR trên xe",
  "end": "Chuyến bắt đầu, xe sang đang chạy",
  "points": ["Sáu điều kiện kiểm tra cùng lúc, trượt điều kiện nào thì báo đúng lý do đó", "Ảnh đội mũ chỉ hỏi với xe đạp điện (bắt buộc) và xe đạp thường (tùy chọn)"],
  "notes": "Dạ, sơ đồ này là use case mở khóa xe..."
}
```

- `points`: 2–3 dòng, mỗi dòng ≤ 16 tiếng, nói điều hình không tự nói được (ngưỡng, lý do của một nhánh), không tả lại hình.
- `notes`: lời nói của sinh viên trình bày với thầy, xưng "em", gọi "thầy", 60–110 tiếng, câu ngắn, có hư từ, chỉ vào đúng chỗ trên hình ("nhánh bên phải", "hộp có ký hiệu cái cào"). Không mở bằng "Đây là". Không sáo ngữ (hành trình, trải nghiệm, tối ưu, đảm bảo, một cách hiệu quả, không chỉ… mà còn), không gạch ngang dài, không emoji.
