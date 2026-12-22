---
name: Xe hai bánh UEH
description: Hệ thiết kế cho dịch vụ chia sẻ xe hai bánh của UEH, gồm trang mở đầu điện ảnh, app người thuê (PWA) và web quản trị có cảnh 3D. Nền là style Refero "AI for Business" đã chỉnh cho tiếng Việt; bộ linh kiện gốc là shadcn/ui, tệp này ghi phần đè lên.
title: "DESIGN – Hệ thống chia sẻ xe hai bánh UEH"
status: final
created: 2026-11-04
updated: 2026-12-21
sources:
  - ../../prds/prd-ueh-escooter-sharing-2026-11-03/prd.md
  - imports/refero-ai-for-business.md
colors:
  # Bề mặt và chữ (lấy từ các màn mẫu đã duyệt 28/11/2026)
  canvas: '#e5e5e5'
  card: '#fdfdfc'
  mist: '#f3f3f2'
  ink: '#0d0d0c'
  ink-secondary: '#444444'
  ink-tertiary: '#5e5e5e'
  line: '#c6c6c6'
  map-base: '#dedcd6'
  # Điểm nhấn
  mint: '#d1ffca'
  yellow: '#fff100'
  vehicle-teal: '#005f69'
  # Cảnh báo và chú ý
  danger: '#e5484d'
  danger-strong: '#b42328'
  danger-surface: '#fdf1f1'
  warning: '#d99a1e'
  # Sáu trạng thái xe (luôn đi kèm dấu hình, xem mục Colors)
  status-available: '#1f8a5b'
  status-reserved: '#2f6fde'
  status-in-use: '#0d0d0c'
  status-low-battery: '#e5484d'
  status-maintenance: '#d99a1e'
  status-offline: '#8a8a88'
  # Biểu đồ (bảng mặc định của skill dataviz, đã qua validate_palette cho 3 và 4 chuỗi)
  chart-1: '#257de0'
  chart-2: '#f47230'
  chart-3: '#00b894'
  chart-4: '#f2a600'
  chart-grid: '#ecece9'
typography:
  display-xl:
    fontFamily: Barlow Condensed
    fontSize: 150px
    fontWeight: '700'
    lineHeight: '0.95'
    letterSpacing: -0.03em
  display-lg:
    fontFamily: Barlow Condensed
    fontSize: 108px
    fontWeight: '700'
    lineHeight: '0.95'
    letterSpacing: -0.03em
  display-md:
    fontFamily: Barlow Condensed
    fontSize: 76px
    fontWeight: '700'
    lineHeight: '0.95'
    letterSpacing: -0.02em
  display-sm:
    fontFamily: Barlow Condensed
    fontSize: 56px
    fontWeight: '700'
    lineHeight: '0.95'
    letterSpacing: -0.02em
  display-xs:
    fontFamily: Barlow Condensed
    fontSize: 44px
    fontWeight: '700'
    lineHeight: '1.0'
    letterSpacing: -0.01em
  title-page:
    fontFamily: Be Vietnam Pro
    fontSize: 22px
    fontWeight: '600'
    lineHeight: '1.25'
  title-dialog:
    fontFamily: Be Vietnam Pro
    fontSize: 20px
    fontWeight: '600'
    lineHeight: '1.3'
  body-lg:
    fontFamily: Be Vietnam Pro
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.4'
  body-md:
    fontFamily: Be Vietnam Pro
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.4'
  body-sm:
    fontFamily: Be Vietnam Pro
    fontSize: 13px
    fontWeight: '400'
    lineHeight: '1.4'
  help:
    fontFamily: Be Vietnam Pro
    fontSize: 13px
    fontWeight: '400'
    lineHeight: '1.4'
  button-lg:
    fontFamily: Be Vietnam Pro
    fontSize: 16px
    fontWeight: '500'
    lineHeight: '1.2'
  button-md:
    fontFamily: Be Vietnam Pro
    fontSize: 14px
    fontWeight: '500'
    lineHeight: '1.2'
  # Hai cỡ mono dưới chỉ còn cho trang mở đầu và cho mã (mã xe, mã phiếu, tọa độ). App thuê và
  # quản trị không dùng mono làm nhãn (audit 21/12/2026).
  label-mono:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '400'
    lineHeight: '1.3'
    letterSpacing: -0.02em
  label-mono-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '400'
    lineHeight: '1.3'
    letterSpacing: -0.02em
rounded:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 28px
  3xl: 32px
  pill: 40px
  nav: 48px
  tag: 64px
  full: 9999px
spacing:
  '1': 4px
  '2': 8px
  '3': 12px
  '4': 16px
  '5': 24px
  '6': 40px
  '7': 64px
  '8': 80px
  gutter-mobile: 16px
  gutter-desktop: 32px
  panel-padding: 16px
  card-padding: 24px
  section-gap: 80px
  touch-target: 44px
components:
  button-primary:
    background: '{colors.ink}'
    foreground: '{colors.card}'
    radius: '{rounded.sm}'
    typography: '{typography.button-lg}'
    minHeight: '{spacing.touch-target}'
  button-ghost:
    background: transparent
    border: '1.5px solid {colors.ink-secondary}'
    foreground: '{colors.ink-secondary}'
    radius: '{rounded.xs}'
    typography: '{typography.button-lg}'
    minHeight: '{spacing.touch-target}'
  button-text:
    foreground: '{colors.ink}'
    typography: '{typography.button-lg}'
    fontWeight: 600
    decoration: none
    decorationHover: underline
  button-danger:
    background: '{colors.danger-strong}'
    foreground: '{colors.card}'
    radius: '{rounded.xs}'
    typography: '{typography.button-md}'
  nav-pill:
    background: '{colors.card}'
    radius: '{rounded.nav}'
  tag-mint:
    background: '{colors.mint}'
    foreground: '{colors.ink}'
    radius: '{rounded.tag}'
    typography: '{typography.label-mono}'
  badge:
    dot: 8px
    typography: '{typography.body-sm}'
    weight: '500'
    radius: '{rounded.tag}'
    tones: neutral, info, warning, danger, ok
    warning-background: '{colors.warning} 15%'
    danger-background: '{colors.danger-surface}'
    ok-background: '{colors.mint}'
  badge-count:
    background: '{colors.danger-strong}'
    foreground: '{colors.card}'
    radius: '{rounded.full}'
    typography: '{typography.body-sm}'
  card:
    background: '{colors.card}'
    radius: '{rounded.xl}'
    padding: '{spacing.card-padding}'
    shadow: none
    border: none
    nesting: none
    height: fit-content
  floating-panel:
    background: '{colors.card}'
    radius: '{rounded.xl}'
    padding: '{spacing.panel-padding}'
    shadow: none
  vehicle-card:
    background: '{colors.card}'
    radius: '{rounded.xl}'
    padding: '{spacing.panel-padding}'
  kpi-tile:
    value: '{typography.display-xs}'
    label: '{typography.body-sm}'
    threshold-chip: '{components.badge}'
  task-row:
    typography: '{typography.body-sm}'
    divider: '{colors.line}'
    state-chip: '{components.badge}'
  toast:
    background: '{colors.ink}'
    foreground: '{colors.card}'
    radius: 18px
    width: 380px
  dialog:
    background: '{colors.card}'
    radius: 22px
    title: '{typography.title-dialog}'
  inline-confirm:
    background: '{colors.danger-surface}'
    radius: '{rounded.lg}'
    confirm: '{components.button-danger}'
  bottom-sheet:
    background: '{colors.card}'
    radius: 24px 24px 0 0
  segmented-toggle:
    background: '{colors.card}'
    radius: '{rounded.pill}'
    active-background: '{colors.mist}'
    active-foreground: '{colors.ink}'
    active-border: '1px inset {colors.ink}'
    active-weight: '600'
  filter-chip:
    background: '{colors.mist}'
    radius: '{rounded.pill}'
    active-background: '{colors.card}'
    active-foreground: '{colors.ink}'
    active-border: '1px inset {colors.ink}'
    active-weight: '600'
  admin-rail:
    background: '{colors.card}'
    radius: '{rounded.2xl}'
    item-radius: '{rounded.md}'
    group-label: '{typography.body-sm}'
    active-background: '{colors.mist}'
    active-weight: '600'
  map-frame:
    background: '{colors.map-base}'
    radius: '{rounded.2xl}'
  money-figure:
    typography: '{typography.display-md}'
    numeric: tabular-nums
    currency-case: lowercase
  phone-device:
    body-radius: 54px
    screen-radius: 43px
---

# Xe hai bánh UEH: hệ thiết kế

Tệp này ghi cách sản phẩm trông như thế nào. Cách sản phẩm hoạt động nằm ở `EXPERIENCE.md`. Nhật ký quyết định đầy đủ nằm ở `.memlog.md`; tệp này chỉ giữ những gì còn hiệu lực sau lần làm lại thứ tư (bắt đầu 27/11/2026). Các màn mẫu trong `mockups/` là hình tham chiếu; **khi màn mẫu và hai tệp spine nói khác nhau thì spine thắng.**

## Brand & Style

Đây là dịch vụ thuê xe của trường, nên trước hết nó phải trông như một dịch vụ chính thức của UEH: chững chạc, rõ ràng, đáng tin khi động tới tiền. Cảm giác người làm đồ án muốn là cao cấp và tinh tế, đồng thời trẻ và vui. Phần "vui" đến từ chuyển động máy quay và chiếc xe 3D làm kỹ, không đến từ màu mè hay hình trang trí.

Style giao diện là Refero "AI for Business" (`imports/refero-ai-for-business.md`), một kiểu "phòng trưng bày biên tập" trên nền xám ấm. Người làm đồ án giữ style này khi đập bản v3 ngày 27/11/2026, và nó là thứ duy nhất được giữ lại từ v3. Bản chất của style gồm ba điều. Thứ nhất, nền xám ấm gần như đơn sắc, thẻ trắng phẳng, khối đen tương phản. Thứ hai, chữ display nén in hoa cỡ rất lớn đứng cạnh chữ thân cỡ thường, tạo độ chênh cỡ mạnh. Thứ ba, màu chỉ xuất hiện ở phần tử nhỏ: bạc hà cho nhãn, vàng cho chấm nhấn. Dự án đã chỉnh style gốc ở ba chỗ để hợp tiếng Việt và hợp sản phẩm: chữ display chỉ dùng cho câu ngắn, có đủ chỗ cho dấu; chữ phụ đậm hơn để đạt tương phản; và có thêm màu trạng thái cho xe.

Hình ảnh chủ đạo là vật thể 3D tự dựng bằng code, đặt trong ánh sáng làm kỹ: chiếc scooter, điện thoại, sân trường Cơ sở N, ký túc xá Green Living Hub. Cảnh 3D phải có chất lượng cao ở bản hoàn thiện, độ chi tiết đều giữa các cảnh, không trông low-poly hay phẳng. Mô hình người hạn chế tối đa; cảnh vật, xe và thiết bị là chủ thể. Người chỉ xuất hiện khi dựng được chất lượng cao, đứng xa và không thấy mặt (mức đời sống thứ hai ở trang mở đầu, chờ bản thử).

Hai luật dựng cảnh, áp từ lần làm lại thứ năm (13/12/2026):
- **Ánh sáng nướng bằng script.**
  - Ánh sáng tĩnh của cảnh (nắng, ánh sáng trời, AO) được nướng thành lightmap bằng script trong `tools/models`.
  - Script chạy bằng một lệnh và cho kết quả tất định. Không nướng bằng Blender hay bằng công cụ có giao diện.
  - Ánh sáng thời gian thực chỉ dành cho vật chuyển động và bóng của chúng.
- **Soát mô hình bằng cách chụp cùng góc với ảnh thật.**
  - Mỗi mô hình dựng theo ảnh (tòa nhà, xe, cầu, cây) được chụp lại trong cảnh R3F có nắng, bóng và AO, ở đúng góc máy và tiêu cự của ảnh mẫu.
  - Hai ảnh đặt cạnh nhau để so; không soát trong studio trống.
  - Mô hình dựng theo ảnh mặt đất được so cả dưới ánh sáng giống ảnh mẫu, rồi mới so dưới ánh sáng của kịch bản. Sơn thân scooter là teal UEH vì đó là màu sản phẩm. Trang mở đầu là trang sáng; người làm đồ án đã nói rõ không dùng nền tối.

Bộ linh kiện gốc là shadcn/ui trên Tailwind v4. Những linh kiện shadcn không nhắc ở mục Components thì giữ nguyên hành vi gốc và chỉ nhận token màu, phông, bo góc của tệp này.

Logo UEH thật chỉ dùng trong bản chạy trên máy của người làm đồ án; mọi bản đăng ra ngoài dùng chữ thay logo.

## Colors

Bảng màu gần đơn sắc. Màu là tín hiệu, không phải trang trí, nên mỗi màu có một việc riêng.

- **Nền `{colors.canvas}` (#e5e5e5)** là nền của mọi màn. Không dùng trắng thuần làm nền trang.
- **Thẻ `{colors.card}` (#fdfdfc)** cho thẻ, bảng nổi, hộp thoại, thanh điều hướng. Không dùng #fff thuần. **`{colors.mist}` (#f3f3f2)** là lớp nhạt hơn nền một bậc, dùng cho ô chọn, chip lọc, khối gợi ý AI.
- **Chữ `{colors.ink}` (#0d0d0c)** cho chữ chính, nút chính tô đầy, khối đảo màu và thông báo nổi. Không dùng #000 thuần.
- **Chữ phụ `{colors.ink-secondary}` (#444444) và `{colors.ink-tertiary}` (#5e5e5e).** Style gốc dùng #979797 cho chữ phụ, nhưng màu đó chỉ đạt khoảng 2,3:1 trên nền nên bị thay. #444444 đạt 7,7:1 và #5e5e5e đạt 5,2:1 trên nền xám.
- **Kẻ `{colors.line}` (#c6c6c6)** cho đường chia hàng trong bảng và danh sách. Thẻ không có viền; thẻ tách khỏi nền bằng độ sáng.
- **Bạc hà `{colors.mint}` (#d1ffca)** cho nhãn trạng thái tốt và nhãn số ngắn, ví dụ "Còn 26 xe ở Cơ sở N", và cho trạng thái đã mở khóa trên cảnh 3D. Không tô mảng lớn bằng bạc hà.
- **Vàng `{colors.yellow}` (#fff100)** chỉ cho chấm nhấn rất nhỏ. Vàng không mang nghĩa cảnh báo.
- **Teal `{colors.vehicle-teal}` (#005f69)** là màu sơn thân scooter và là màu chấm scooter trên bản đồ của người thuê. Không dùng teal cho nút hay chữ giao diện.
- **Đỏ.** `{colors.danger}` (#e5484d) dùng cho chấm cảnh báo, cột sáng cảnh báo trong cảnh 3D và vệt GPS lệch. Chữ trắng trên #e5484d chỉ đạt 3,9:1, nên huy hiệu số và nút nguy hiểm dùng `{colors.danger-strong}` (#b42328, chữ trắng đạt 6,4:1). Nền của bước hỏi lại dùng `{colors.danger-surface}`.
- **`{colors.warning}` (#d99a1e)** cho chú ý mức vàng: xe đang sửa, số gần chạm ngưỡng.
- **Nền bản đồ `{colors.map-base}` (#dedcd6)** cho bản đồ 2D phẳng, màu dịu theo ảnh flycam Cơ sở N.

**Sáu trạng thái xe.** Bản đồ đội xe, cảnh 3D và chú thích dùng cùng một bộ. Mỗi trạng thái có màu và một dấu hình chồng lên chấm, vì màu không được là tín hiệu duy nhất. Hình của chấm (tròn, tam giác, vuông) mã hóa loại xe, còn dấu bên trong mã hóa trạng thái.

| Trạng thái | Token | Dấu hình |
| --- | --- | --- |
| Sẵn sàng | `{colors.status-available}` #1f8a5b | Chấm đặc, không dấu |
| Đã đặt giữ | `{colors.status-reserved}` #2f6fde | Chấm trắng nhỏ ở giữa |
| Đang chạy | `{colors.status-in-use}` #0d0d0c | Chấm đặc màu mực |
| Pin yếu | `{colors.status-low-battery}` #e5484d | Vạch trắng nằm ngang |
| Bảo trì | `{colors.status-maintenance}` #d99a1e | Gạch chéo trắng |
| Mất kết nối | `{colors.status-offline}` #8a8a88 | Chấm rỗng, viền xám nét đứt |

**Một màu một nghĩa (chốt 22/12).** Mọi màn quản trị dùng chung: vàng là đang sửa, đỏ nhạt là pin yếu, đỏ đậm nền đặc là việc gấp (quá lâu chưa trả, hỏng mà vẫn cho thuê), bạc hà là đang sạc, xám là mất kết nối.

Chấm bảo trì (#d99a1e) chỉ đạt 2,4:1 trên thẻ trắng và chấm pin yếu (#e5484d) đạt 3,9:1. Khi hai chấm này nằm trên `{colors.card}`, chúng phải có viền mảnh màu mực để đạt mức 3:1 cho đồ họa. [ASSUMPTION: cách vá viền là đề xuất của lượt chốt spine, chưa có trên màn mẫu; xem `gate1-ux-open.md`.]

**Loại xe trên bản đồ người thuê.** Scooter điện là chấm tròn teal, xe đạp điện là tam giác màu mực, xe đạp là ô vuông xám. Bãi xe là ghim chữ P kèm số xe.

**Bảng màu biểu đồ.** Báo cáo dùng bảng mặc định của skill `dataviz`: `{colors.chart-1}` xanh dương cho scooter điện, `{colors.chart-2}` cam cho xe đạp điện, `{colors.chart-3}` xanh ngọc cho xe đạp, `{colors.chart-4}` vàng cho chuỗi thứ tư (nhóm hành vi). Bảng này đã qua `validate_palette` cho ba và bốn chuỗi (mù màu), và người làm đồ án chốt giữ nó ngày 28/11/2026 dù khác mã màu loại xe ở bản đồ. Tương phản của các màu này với nền trắng thấp (2,0 tới 4,1:1), nên biểu đồ luôn có nhãn tên loại xe và bảng số đi kèm. Đường lưới dùng `{colors.chart-grid}`.

## Typography

Ba phông, mỗi phông một vai. Cả ba đều có đủ dấu tiếng Việt và được tự lưu trữ (`mockups/fonts/`).

- **Barlow Condensed 700** là chữ display: tiêu đề lớn của trang mở đầu, nhãn ngắn trên cảnh 3D. Trong app thuê và web quản trị, display **chỉ** dùng cho con số kết luận (số tiền cước, số dư, số KPI, "10 việc trễ") hoặc danh tính đối tượng (mã xe ở chi tiết xe, panel xe). Mỗi màn tối đa một khối display. Barlow Condensed được chọn sau khi so bốn phông nén có dấu; Anton và Oswald để dấu đè lên dòng trên.
- **Be Vietnam Pro 400, 500, 600** là chữ thân: tiêu đề màn, câu phụ, nút, bảng, hộp thoại, nhãn. **Tiêu đề màn** của app thuê và quản trị là `{typography.title-page}` (22px, 600), chữ thường viết hoa chữ đầu, không in hoa (chốt 21/12/2026).
- **JetBrains Mono 400** chỉ dùng cho mã: mã xe, mã phiếu, tọa độ; và cho bộ đếm chương của trang mở đầu. Mọi nhãn khác (đầu cột bảng, nhãn nhóm thanh bên, chip trạng thái, nhãn cạnh số) dùng Be Vietnam Pro 13px chữ thường màu `{colors.ink-secondary}`, không in hoa, không giãn chữ (chốt 21/12/2026).

**Luật in hoa.** Chữ display in hoa chỉ dùng cho tiêu đề ngắn, tối đa khoảng 6 tiếng (quyết định 27/11/2026). Từ 21/12/2026, ngoài trang mở đầu, chỉ khối display (con số kết luận, danh tính đối tượng) được in hoa; tên màn, nhãn và chip đều viết thường. Câu dài, tiêu đề hộp thoại và chữ thân luôn viết thường; tiêu đề hộp thoại dùng `{typography.title-dialog}`. Khi tiêu đề in hoa phải xuống dòng, chỗ ngắt nằm giữa hai cụm từ, không tách một cụm như "hết bao nhiêu".

**Luật chữ "đ".** Trong số tiền, chữ đ luôn viết thường: 2.900đ, không viết 2.900Đ. Vì chữ display mặc định in hoa, số tiền đặt trong lớp display phải để ký hiệu đ ngoài lớp in hoa (ví dụ một thẻ con có `text-transform: none`).

**Cao dòng của chữ display** là 0,95 cho tiêu đề nhiều dòng, và 1,0 cho số KPI và nhãn một dòng. Style gốc dùng 0,9; con số đó làm dấu của dòng dưới (Ữ, Ỗ, Ẫ) chạm chân chữ dòng trên. Bản thử khối xám đã duyệt dùng 0,93 tới 0,98. Không đặt dưới 0,93; khi tiêu đề có dấu chồng ở dòng hai thì kiểm bằng ảnh chụp và tăng tới 1,0 nếu cần. **Ngoại lệ đã chốt (29/11/2026):** tiêu đề các nhịp của trang mở đầu dùng 1,04 (tiêu đề nhịp 0 dùng 1,02), vì ảnh chụp bản dựng thật cho thấy ở 1,0 dấu dòng dưới vẫn chạm dòng trên ("KHÔNG" đọc thành "KHỘNG"). Một số màn mẫu còn để 0,9; khi dựng thật thì theo con số ở đây.

**Thang cỡ.**

| Token | Cỡ | Dùng cho |
| --- | --- | --- |
| `display-xl` | 150px | Tiêu đề chương 0 của trang mở đầu ở khổ 1440 |
| `display-lg` | 108px | Tiêu đề các chương khác của trang mở đầu (104–112px tùy độ dài) |
| `display-md` | 76px | Số tiền lớn: cước tạm tính, cước chốt, cước ước tính |
| `display-sm` | 56px | Tiêu đề bảng lớn (bảng "Bãi nào còn xe"), số lớn trên thẻ |
| `display-xs` | 44px | Số KPI trên web quản trị |
| `display-2xs` | 32px | Số trong danh sách số của trang báo cáo (thêm 14/12/2026 để có bậc giữa 20px và 44px) |
| `title-page` | 22px, 600 | Tiêu đề màn app thuê và quản trị, chữ thường (thêm 21/12/2026) |
| `title-dialog` | 20px, 600 | Tiêu đề hộp thoại. Tiêu đề thẻ trong quản trị dùng `body-lg` 16px, 600 để thấp hơn tên màn một bậc rõ |
| `body-lg` | 16px | Câu phụ trang mở đầu, chữ thân app |
| `body-md` | 14px | Chữ thân web quản trị, bảng |
| `body-sm` | 13px | Hàng việc, chú thích bản đồ |
| `help` | 13px | Câu ghi chú dưới nút, chữ thường (nâng từ 12px ngày 21/12/2026) |
| `label-mono` | 12px | Chỉ trang mở đầu: nhãn in hoa, bộ đếm chương |
| `label-mono-sm` | 11px | Chỉ trang mở đầu. App thuê và quản trị không dùng |

Ở khổ điện thoại, cỡ display co theo bề ngang màn hình nhưng tiêu đề vẫn chiếm ít nhất hai dòng chữ lớn. Chữ nhỏ nhất của app thuê và web quản trị là 13px, kể cả nhãn, đầu bảng, huy hiệu số (chốt 21/12/2026); trang mở đầu giữ mức 11px cũ. Số luôn dùng chữ số đều bề (`tabular-nums`) ở chỗ số thay đổi theo thời gian.

## Layout & Spacing

Thang khoảng cách lấy bước 8px của style gốc, thêm 4px và 12px cho chỗ chật: 4, 8, 12, 16, 24, 40, 64, 80. Thẻ đệm `{spacing.card-padding}` (24px); bảng nổi trên bản đồ đệm `{spacing.panel-padding}` (16px). Khoảng giữa các khối lớn của trang thường là `{spacing.section-gap}` (80px).

**Trang mở đầu** là một sân khấu 3D phủ toàn màn hình, chữ và nút là HTML đè lên. Chữ đứng ở vùng trống mà máy quay chừa sẵn cho từng chương, thường là nửa trái ở khổ ngang và mép trên ở khổ dọc. Thanh điều hướng là một viên thuốc trắng nổi ở trên, cách mép `{spacing.gutter-desktop}`. Ở chương cuối, bảng "Bãi nào còn xe" nằm bên trái và bản đồ chiếm phần còn lại.

**App người thuê** theo kiểu "bản đồ là nhà": bản đồ phủ toàn màn hình, các lớp khác (thẻ xe, bảng trượt, hộp thoại) nổi trên bản đồ. Mép trái phải trên điện thoại là `{spacing.gutter-mobile}`. Màn chuyến đang chạy xếp dọc theo thứ tự: số cước lớn, thời gian và quãng đường, bản đồ tuyến thu gọn, nút kết thúc to ở đáy. Trên laptop, menu ảnh đại diện đổi thành thanh bên trái; khi mở thẻ xe thì danh sách xe thu thành dải hẹp để bản đồ vẫn chiếm phần lớn màn.

**Web quản trị** (laptop từ 1366px) có thanh bên trái dạng thẻ bo lớn, thanh công cụ ở trên (công tắc 2D/3D, chọn cơ sở, lọc loại xe, giờ làm mới, chuông), và vùng chính. Ở màn giám sát, vùng chính là bản đồ trong khung bo `{rounded.2xl}` với các bảng nổi: dải số KPI góc trên trái, hàng việc góc trên phải, chú thích trạng thái góc dưới trái, panel xe hoặc panel bãi bên phải. Các màn danh sách dùng thẻ lớn chứa bảng; màn chi tiết chia hai cột (danh sách và chi tiết).

## Elevation & Depth

Giao diện phẳng: thẻ, nút và bảng nổi không đổ bóng, không chuyển màu. Độ sâu đến từ ba bậc sáng tối: nền xám, thẻ trắng, khối đen. Thông báo nổi dùng khối đen để tách khỏi các bảng trắng. Bảng trượt trên điện thoại chỉ có một đường kẻ mảnh ở mép trên.

Chiều sâu thật nằm ở cảnh 3D: nắng có hướng, bóng mềm, phản chiếu trên sơn xe và kính điện thoại, tiền cảnh và hậu cảnh mờ nhẹ khi máy ở cận cảnh. Chữ đặt trên cảnh 3D không có khung hay kính mờ bọc quanh. Để chữ đọc được trên cảnh, dùng một màn mờ màu nền phủ từ một mép (mép trái ở khổ ngang, mép trên ở khổ dọc) và một quầng sáng màu nền quanh nét chữ phụ.

Khung điện thoại 3D và điện thoại trong màn mẫu là vật thể, nên được phép có ánh kim loại và phản chiếu kính.

## Shapes

Góc bo lớn và có chủ ý, theo style gốc: phần tử càng lớn thì bo càng lớn, còn nút bấm bo nhỏ để trông như công cụ.

- **Nút:** `{rounded.sm}` (8px) cho nút tô đầy, `{rounded.xs}` (4px) cho nút viền (theo Ghost Border Button của style gốc, chốt 30/11/2026).
- **Mục trong thanh bên, ô nhập:** `{rounded.md}` (12px) và `{rounded.sm}`.
- **Ảnh, khối gợi ý AI, bước hỏi lại:** `{rounded.lg}` (16px).
- **Thẻ, bảng nổi, thẻ xe:** `{rounded.xl}` (24px). Hộp thoại trên điện thoại 22px; thông báo nổi 18px.
- **Thanh bên quản trị, khung bản đồ:** `{rounded.2xl}` (28px). Bảng lớn của trang mở đầu: `{rounded.3xl}` (32px).
- **Công tắc nhiều lựa chọn, chip lọc:** `{rounded.pill}` (40px). Thanh điều hướng viên thuốc: `{rounded.nav}` (48px). Nhãn và chip trạng thái: `{rounded.tag}` (64px, thành viên thuốc).
- **Chấm xe và nút tròn** (chuông, ảnh đại diện): tròn hẳn.

## Components

Phần này ghi hình thức. Hành vi của cùng các linh kiện nằm ở `EXPERIENCE.md`, mục Component Patterns.

- **Nút chính** (`button-primary`): nền mực, chữ trắng ngà, `{typography.button-lg}`, cao tối thiểu 44px. Mỗi màn hoặc mỗi khung chỉ có một nút tô đầy. **Màu mực đặc chỉ dành cho nút chính** (chốt 21/12/2026): trạng thái đang chọn (công tắc, chip lọc, tab, mục menu đang ở, bước hiện tại) dùng nền `{colors.mist}` hoặc viền mực 1px kèm chữ 600, không tô đen; nút trong hàng bảng là nút viền. Ngoại lệ được giữ: tối đa một khối mực đảo màu cho kết luận chính của màn, và thông báo nổi. **Nút phụ** (`button-ghost`) có viền 1,5px màu `{colors.ink-secondary}`. **Nút chữ** (`button-text`) và mọi link là chữ màu mực đậm 500 tới 600, không gạch chân thường trực; gạch chân chỉ hiện khi rê chuột và khi tập trung bằng bàn phím (theo Text Link Button của style gốc, chốt 21/12/2026), dùng cho lối nhỏ như "Quên mật khẩu?". Lối phụ ngang hàng nút chính (như "Tạo tài khoản" dưới "Đăng nhập") là nút viền hoặc mục trong menu ba chấm, không phải chữ link. Không đặt link giữa câu: tách thành nút riêng. **Nút nguy hiểm** (`button-danger`) nền `{colors.danger-strong}`, chỉ xuất hiện trong bước hỏi lại.
- **Thanh điều hướng viên thuốc** (`nav-pill`): thẻ trắng bo 48px chứa các liên kết 16px/500 màu `{colors.ink-secondary}`; nút "Đăng nhập" ở bên phải là nút đen đặc bo 8px như "Schedule a Demo" của style gốc (người làm đồ án chốt 30/11/2026, thay quy định nút viền cũ). Tên dịch vụ nằm trên viên thuốc trắng 48px. Không lồng nút vào thẻ bo góc khác. Ở các nhịp giữa của trang mở đầu, thanh gọn gồm viên thuốc trắng 48px chứa bảy chấm tiến độ và nút đen đặc "Xem bản đồ xe" (chốt 30/11/2026). Trang mở đầu không có thanh tiến trình ở góc dưới.
- **Nhãn bạc hà** (`tag-mint`): chữ mono in hoa trên nền bạc hà, bo tròn hẳn. Từ 21/12/2026 chỉ còn dùng ở trang mở đầu.
- **Nhãn trạng thái** (`badge`, thay `status-chip` từ 21/12/2026): một linh kiện chung cho app thuê và quản trị, gồm chấm màu và tính từ 13px chữ thường, độ đậm 500. Bốn tông: trung tính và thông tin không có nền; cảnh báo có nền vàng nhạt; nguy hiểm có nền `{colors.danger-surface}` và chữ `{colors.danger-strong}`. Bạc hà chỉ cho "đạt", tối đa một chỗ mỗi màn. Mọi tông cùng đệm ngang để chấm thẳng một cột trong bảng. Chỉ nhãn trạng thái xe lấy màu chấm theo bảng sáu trạng thái; tông thông tin dùng chấm xám đậm `{colors.ink-secondary}`, không mượn màu Đã đặt giữ. **Trạng thái bình thường không gắn nhãn**: xe Sẵn sàng, tài khoản Hoạt động, dòng giá Đang áp dụng, chuyến Đúng tuyến để trống hoặc chữ thường nhạt, để điều bất thường nổi lên.
- **Huy hiệu số** (`badge-count`): số chưa đọc trên chuông và trong thanh bên, nền `{colors.danger-strong}`.
- **Thẻ xe** (`vehicle-card`): thẻ trắng, không lồng thẻ. Thẻ của Người thuê cao vừa nội dung, khoảng 40% màn điện thoại: đầu thẻ là ô 3D 80px cạnh mã xe (khối display duy nhất, 48px), nút đóng nằm ở góc phải; dưới mã là "Loại xe · Tên bãi". Pin và giá mỗi thứ một dòng, không kiểu bảng nhãn và giá trị, không link bảng giá. Báo hỏng là dòng điều hướng cuối phần cuộn (cả dòng bấm được, dấu › bên phải). Đáy thẻ dính dưới: hai nút viền (giữ xe, chọn điểm đến) rồi nút tô đầy "Quét để mở khóa", mở màn quét chỉ nhận đúng xe này. Điện thoại không có mở khóa một chạm, kể cả xe đang giữ: phải quét ở cạnh xe. Laptop không quét được nên nút chính là ô gõ mã chỉ nhận mã của xe đang xem; xe đang giữ thì là nút "Mở khóa N-05", không bắt gõ lại mã. Xe chưa thuê được thì ảnh xám, số nhạt, lý do trong ô mist và nút "Chọn xe khác". Thẻ của Khách giữ bố cục cũ: mã và loại xe ở trên, mô hình 3D xoay chậm, ba dòng "Pin … · còn khoảng … km", "Ở đâu", "Giá", nút chính "Đăng nhập để thuê xe".
- **Thẻ** (`card`): một công thức duy nhất, bo `{rounded.xl}`, đệm `{spacing.card-padding}`, không viền, không bóng, **không lồng thẻ** và cao vừa nội dung (chốt 21/12/2026). Khối phụ bên trong thẻ tách bằng đường kẻ `{colors.line}` hoặc khoảng trống, không bằng một thẻ nền mist hay mực thứ hai. Thẻ danh sách của quản trị cao theo số hàng; dài hơn màn thì bảng cuộn bên trong. Trên điện thoại, nút chính của màn dính đáy.
- **Bảng nổi** (`floating-panel`): thẻ trắng bo 24px đặt trên bản đồ hoặc cảnh 3D, đệm 16px, không bóng. Tiêu đề là chữ thân 14px đậm, không nhãn mono.
- **Ô KPI** (`kpi-tile`): nhãn chữ thường 13px ở trên, số `{typography.display-xs}` ở giữa (phần mẫu số như "/37" nhỏ hơn), nhãn ngưỡng (`badge`) ở dưới. Nhãn ngưỡng chuyển vàng khi gần ngưỡng và đỏ khi vượt.
- **Nhãn trên số**: không đặt nhãn phía trên số lớn ("SỐ DƯ", "CƯỚC TẠM TÍNH", "THỜI GIAN"). Số tự mang nghĩa nhờ đơn vị ("0:20", "120 m", "40.674đ"); số cần ngữ cảnh thì nhãn là chữ thường 13px đặt sau hoặc cạnh số (chốt 21/12/2026).
- **Đang tải và lỗi**: đang tải dùng khung xương đúng hình danh sách (bảng giữ đầu cột và cao hàng), không dùng chữ "Đang tải..." trơn; lỗi tải là một câu kèm nút viền "Thử lại".
- **Dòng danh sách điều hướng** (`nav-row`): cả dòng là vùng bấm cao tối thiểu 44px, tên dòng chữ thân màu mực không gạch chân, dấu › màu `{colors.ink-tertiary}` ở bên phải (giá trị phụ nếu có đứng sát trước dấu ›). Dòng cách nhau bằng đường kẻ `{colors.line}`. Dùng cho menu tài khoản và lối sang màn con như "Đổi mật khẩu" (chốt 21/12/2026).
- **Hàng việc** (`task-row`): chấm trạng thái, mã xe đậm và việc, vị trí cùng "tuổi / hạn" ở dòng phụ, nhãn trạng thái (`badge`) bên phải. Hàng cách nhau bằng đường kẻ `{colors.line}`.
- **Thông báo nổi** (`toast`): khối mực, chữ trắng ngà, chấm đỏ bên trái, rộng 380px, đặt ở góc trên vùng bản đồ.
- **Hộp thoại** (`dialog`): thẻ trắng nổi ở đáy màn điện thoại, tiêu đề chữ thường `{typography.title-dialog}`, mỗi lý do một dòng có biểu tượng, nút chính và một lối phụ.
- **Bước hỏi lại tại chỗ** (`inline-confirm`): khối `{colors.danger-surface}` mở ngay trong panel xe, câu hỏi gọi tên xe và hậu quả, hai nút "Khóa N-08" (nguy hiểm) và "Hủy" (viền).
- **Bảng trượt** (`bottom-sheet`): thẻ trắng bo hai góc trên, dùng cho bảng của trang mở đầu ở khổ dọc và cho thẻ xe trên điện thoại.
- **Công tắc 2D/3D, chip lọc, tab** (`segmented-toggle`, `filter-chip`): viên thuốc trắng hoặc xám nhạt; mục đang chọn có viền mực 1px, chữ 600, nền `{colors.mist}` (trên nền trắng) hoặc nền trắng (trên nền mist). Không tô mực (chốt 21/12/2026; chip lọc của trang mở đầu giữ kiểu tô mực cũ).
- **Thanh bên quản trị** (`admin-rail`): thẻ trắng bo 28px, nhãn nhóm chữ thường 13px màu phụ, mục đang ở nền `{colors.mist}` chữ 600, ô người dùng ở đáy. Thanh bên app thuê trên laptop theo cùng luật.
- **Số tiền lớn** (`money-figure`): chữ display, số đều bề, chữ đ thường. Dưới số luôn có một dòng cách tính viết bằng tiền, ví dụ "2.000đ mở khóa + 1.000đ (2 phút) + 300đ (0,3 km)".
- **Ghim bãi xe**: viên thuốc trắng gồm số đỗ trên sức chứa và tên bãi; bãi hết xe hoặc thiếu xe có số trên nền vàng. Trong cảnh 3D quản trị cả hai là chữ sans 13px chữ thường (số đậm 600, tên bãi 600). Ghim trên bản đồ 2D dùng chung với trang mở đầu còn mono và chưa đổi. Trên bản đồ người thuê, ghim là chữ P kèm số xe sẵn sàng.
- **Cảnh báo trong cảnh 3D**: cột sáng đỏ đứng trên xe, vòng quầng dưới chân, nhãn khối mực ghi mã xe và việc.
- **Biểu tượng:** một bộ 15 biểu tượng nét mảnh kiểu Lucide (chuông, đèn pin, đóng, quay lại, mũi tên phải, mũi tên xuống, sao, dấu kiểm, định vị, cộng, trừ, xoay, cảnh báo, khóa, tìm), vẽ inline. Không dùng emoji hay ký tự thay biểu tượng.
- **Điện thoại** (`phone-device`): vỏ kim loại bo, kính phản chiếu, đảo camera; màn hình vẽ ở độ phân giải gấp đôi để chữ nét khi máy quay đẩy sát.

Tham chiếu hình: trang mở đầu ở bản thử lần năm trong `.working/redo5/` (hai tệp `mockups/landing-desktop.html` và `mockups/storyboard.html` là kịch bản bảy nhịp cũ); app người thuê ở `mockups/app-flow.html` (điện thoại) và `mockups/app-desktop.html` (laptop); web quản trị ở `mockups/admin-desktop.html`, `mockups/admin-reports.html`, `mockups/admin-3d.html`.

## Do's and Don'ts

| Nên | Không nên |
| --- | --- |
| Để nền xám ấm làm nền mọi màn, thẻ trắng phẳng nổi lên bằng độ sáng | Đổ bóng cho thẻ, nút, bảng nổi; dùng chuyển màu; viền xám mảnh quanh thẻ |
| Mỗi màn hoặc mỗi khung chỉ một nút tô đầy | Đặt hai nút đen cạnh nhau tranh mắt; tô mực cho mục đang chọn, tab, chip lọc |
| Tiêu đề màn app thuê và quản trị bằng chữ thân 22px/600 chữ thường; display chỉ cho số kết luận và mã đối tượng | Đặt tên màn bằng chữ display in hoa to hơn chính dữ liệu |
| Mono chỉ cho mã xe, mã phiếu, tọa độ; nhãn là chữ thường 13px | Nhãn mono in hoa 11px làm trang phục khắp hệ; nhãn đặt trên số |
| Trạng thái bình thường để trống, chỉ gắn nhãn điều bất thường | Gắn chip "Sẵn sàng" cho mọi hàng |
| Một kiểu thẻ, cao vừa nội dung; khối phụ tách bằng đường kẻ | Lồng thẻ trong thẻ; thẻ kéo trống tới đáy màn |
| Chữ display in hoa cho tiêu đề tối đa khoảng 6 tiếng, cao dòng từ 0,93 trở lên (trang mở đầu 1,04) | In hoa câu dài, tiêu đề hộp thoại, chữ thân; cao dòng 0,9 với chữ có dấu |
| Viết số tiền là 2.900đ, chữ đ thường, kèm dòng cách tính bằng tiền | Viết 2.900Đ, "12k", "9,2 TR"; trộn tiền với đơn vị như "2.000đ + 2 phút" |
| Mã trạng thái xe bằng cả màu lẫn dấu hình; loại xe bằng hình chấm | Phân biệt trạng thái chỉ bằng màu |
| Dùng bạc hà và vàng cho phần tử nhỏ, mỗi khung một hai chỗ | Tô mảng lớn bằng bạc hà, vàng hay teal |
| Đặt chữ trên cảnh 3D ở vùng máy chừa sẵn, có màn mờ từ mép và quầng sáng | Bọc chữ trên cảnh bằng khung hay kính mờ |
| Dựng cảnh 3D đủ chi tiết: bo và vát cạnh, vật liệu có vân, ánh sáng có hướng | Để vật thể đứng một mình trên nền sáng trống; để bản hoàn thiện trông low-poly |
| Nướng ánh sáng tĩnh bằng script trong `tools/models`: một lệnh, kết quả tất định | Nướng bằng Blender hay công cụ có giao diện; tải, mua mô hình hay dùng Google 3D |
| Soát mô hình bằng ảnh chụp trong cảnh có nắng, bóng, AO, cùng góc và tiêu cự với ảnh thật, đặt cạnh nhau | Soát mô hình trong studio trống hay bằng khối xám; soát bằng mắt mà không có ảnh mẫu cùng góc |
| Dùng bộ biểu tượng nét mảnh vẽ inline | Dùng emoji hoặc ký tự thay biểu tượng |
| Dùng ảnh thật chất lượng cao khi cần, luôn ghi nguồn (`imports/photos/credits.json`) | Bịa số liệu, lời khen, ảnh; đưa ảnh không rõ nguồn |
| Biểu đồ luôn có nhãn tên chuỗi và bảng số | Dựa vào màu biểu đồ để người xem tự đoán chuỗi |
