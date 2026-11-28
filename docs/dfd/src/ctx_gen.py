# -*- coding: utf-8 -*-
"""Sinh lại sơ đồ ngữ cảnh (SVG cho trang và PNG cho slide) từ CONTEXT trong model.py.

Bố cục giữ đúng bản đã duyệt (trang https://claude.ai/artifact/GeZRZq9bsGXoWjE8qWcjYD):
tiến trình 0 ở giữa, Người thuê bên trái, Nhân viên vận hành và Quản trị viên bên phải,
Khách, Dịch vụ tìm đường, Dịch vụ AI ở trên, VNPay, Dịch vụ email, Thiết bị IoT ở dưới.

python ctx_gen.py <trang_cũ.html> <thư_mục_ra>
  -> so-do-ngu-canh.html (trang đã cập nhật), so-do-ngu-canh.svg (SVG tự chứa), cần render PNG riêng.
"""
import re, sys, os, html
from model import CONTEXT, ENT

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
E = lambda s: html.escape(s, quote=False)

by = {}
for key, s, t, lab in CONTEXT:
    ent = s[2:] if s.startswith('E:') else t[2:]
    by.setdefault(ent, []).append((key, s, t, lab))

# thứ tự trong khối bên phải: đăng nhập đầu tiên, hồ sơ người thuê cuối
def order(ent):
    fl = by[ent]
    if ent == 'ops':
        first = [f for f in fl if f[0] == 'c42']
        last = [f for f in fl if f[0] == 'c43']
        mid = [f for f in fl if f[0] not in ('c42', 'c43')]
        return first + mid + last
    return fl

DY = 100                     # phần dưới dời xuống để khối bên phải đủ chỗ (28/11/2026: 48 luồng)
P_TOP, P_BOT = 280, 920 + DY
W, H = 1720, 1160 + DY
STEP = 28.5

parts = []
def flow(ent, pts, lab_x, lab_y, lines, anchor='middle'):
    pts_s = ' '.join(f'{x},{y}' for x, y in pts)
    t = ''.join(f'<tspan x="{lab_x}" dy="{0 if i == 0 else 18}">{E(l)}</tspan>' for i, l in enumerate(lines))
    parts.append(f'<g class="flow" data-ent="{ent}"><polyline class="wire" points="{pts_s}" marker-end="url(#ah)"/>'
                 f'<text class="lbl" x="{lab_x}" y="{lab_y}" text-anchor="{anchor}">{t}</text></g>')

# Người thuê: bên trái, bước 42
for i, (k, s, t, lab) in enumerate(order('renter')):
    y = 369 + 42 * i
    pts = [(270, y), (560, y)] if s.startswith('E:') else [(560, y), (270, y)]
    flow('renter', pts, 415, y - 8, [lab])

# bên phải: Nhân viên vận hành rồi Quản trị viên
def right_block(ent, top):
    fl = order(ent)
    y0 = top + (20 if ent == 'ops' else 18)
    ys = []
    for i, (k, s, t, lab) in enumerate(fl):
        y = y0 + STEP * i
        y = int(y) if float(y).is_integer() else y
        ys.append(y)
        pts = [(1450, y), (1160, y)] if s.startswith('E:') else [(1160, y), (1450, y)]
        flow(ent, pts, 1305, f'{y - 8:.1f}', [lab])
    bottom = ys[-1] + 20
    return top, bottom
ops_top, ops_bot = right_block('ops', 330)
adm_top, adm_bot = right_block('admin', int(ops_bot) + 16)

# phía trên: giữ nguyên
flow('guest', [(270, 70), (710, 70), (710, 280)], '475.0', 62, ['Yêu cầu tra cứu xe'])
flow('guest', [(680, 280), (680, 110), (270, 110)], '475.0', 102, ['Bản đồ xe và bảng giá'])
flow('ai', [(1010, 280), (1010, 70), (1450, 70)], '1245.0', 62, ['Ảnh, câu hỏi và khiếu nại cần phân tích'])
flow('ai', [(1450, 110), (1040, 110), (1040, 280)], '1245.0', 102, ['Kết quả phân tích và câu trả lời'])
flow('route', [(830, 280), (830, 140)], 820, 192, ['Điểm đi và', ' điểm đến'], 'end')
flow('route', [(890, 140), (890, 280)], 900, 192, ['Tuyến đường ', 'và thời gian'], 'start')
# phía dưới: dời DY
b = P_BOT
flow('vnpay', [(680, b), (680, 1050 + DY), (270, 1050 + DY)], '475.0', 1042 + DY, ['Yêu cầu thanh toán'])
flow('vnpay', [(270, 1090 + DY), (710, 1090 + DY), (710, b)], '475.0', 1082 + DY, ['Kết quả thanh toán'])
flow('email', [(860, b), (860, 1020 + DY)], 850, 962 + DY, ['Thư mã OTP,', ' đặt lại và', ' đặt mật khẩu'], 'end')
flow('iot', [(1450, 1040 + DY), (1040, 1040 + DY), (1040, b)], '1245.0', 1032 + DY, ['Bản tin trạng thái và sự kiện lái'])
flow('iot', [(1010, b), (1010, 1075 + DY), (1450, 1075 + DY)], '1245.0', 1067 + DY, ['Lệnh xe'])
flow('iot', [(1450, 1110 + DY), (980, 1110 + DY), (980, b)], '1245.0', 1102 + DY, ['Xác nhận lệnh xe'])

cy = (P_TOP + P_BOT) / 2
proc = (f'<g class="proc-g"><rect class="proc" x="560" y="{P_TOP}" width="600" height="{P_BOT - P_TOP}" rx="26"/>'
        f'<line class="proc-rule" x1="560" y1="344" x2="1160" y2="344"/><text class="pid" x="860" y="322" text-anchor="middle">0</text>'
        f'<text class="pname" x="860" y="{cy + 4:.0f}" text-anchor="middle"><tspan x="860" dy="0">HỆ THỐNG</tspan>'
        f'<tspan x="860" dy="38">CHIA SẺ XE HAI BÁNH</tspan><tspan x="860" dy="38">UEH</tspan></text></g>')

def ent_box(ent, x, y, w, h, names, sub=None):
    n = len(by[ent])
    label = ENT[ent][0].capitalize() if False else None
    full = {'renter': 'Người thuê', 'guest': 'Khách', 'ops': 'Nhân viên vận hành', 'admin': 'Quản trị viên', 'iot': 'Thiết bị IoT trên xe',
            'vnpay': 'Cổng thanh toán VNPay', 'route': 'Dịch vụ tìm đường', 'ai': 'Dịch vụ AI', 'email': 'Dịch vụ email'}[ent]
    c = y + h / 2
    lines = names + (sub or [])
    # căn giữa theo dòng như bản cũ
    k = len(names); m = len(sub or [])
    top = c - (k * 23 + m * 18) / 2 + 17
    t = []
    yy = top
    for nm in names:
        t.append(f'<text class="ename" x="{x + w / 2:.1f}" y="{yy:.1f}" text-anchor="middle">{E(nm)}</text>'); yy += 23
    for s in (sub or []):
        t.append(f'<text class="esub" x="{x + w / 2:.1f}" y="{yy:.1f}" text-anchor="middle">{E(s)}</text>'); yy += 18
    return (f'<g class="ent" data-ent="{ent}" tabindex="0" role="button" aria-pressed="false" aria-label="{full}: {n} luồng dữ liệu">'
            f'<rect class="paper" x="{x}" y="{y}" width="{w}" height="{h}"/>' + ''.join(t) + '</g>')

ents = [
    ent_box('guest', 40, 40, 230, 100, ['KHÁCH'], ['(chưa đăng nhập)']),
    ent_box('route', 770, 40, 180, 100, ['DỊCH VỤ', 'TÌM ĐƯỜNG']),
    ent_box('ai', 1450, 40, 230, 100, ['DỊCH VỤ AI'], ['(chatbot, ảnh, khiếu nại)']),
    ent_box('renter', 40, 340, 230, 560, ['NGƯỜI THUÊ'], ['sinh viên, giảng viên,', 'nhân viên UEH']),
    ent_box('ops', 1450, ops_top, 230, int(ops_bot - ops_top), ['NHÂN VIÊN', 'VẬN HÀNH']),
    ent_box('admin', 1450, adm_top, 230, int(adm_bot - adm_top), ['QUẢN TRỊ VIÊN']),
    ent_box('vnpay', 40, 1020 + DY, 230, 100, ['CỔNG THANH TOÁN', 'VNPAY']),
    ent_box('email', 770, 1020 + DY, 180, 100, ['DỊCH VỤ EMAIL']),
    ent_box('iot', 1450, 1010 + DY, 230, 130, ['THIẾT BỊ IoT', 'TRÊN XE']),
]
nflows = len(CONTEXT)
nin = sum(1 for f in CONTEXT if f[2] == 'P:0'); nout = nflows - nin
aria = f'Context diagram của hệ thống chia sẻ xe hai bánh UEH, ký hiệu Gane &amp; Sarson: một tiến trình 0 ở giữa, 9 tác nhân ngoài, {nflows} luồng dữ liệu, không có kho dữ liệu.'
svg_inner = ('<defs><marker id="ah" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto">'
             '<path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>\n'
             f'<rect class="hit" x="0" y="0" width="{W}" height="{H}"/>\n' + '\n'.join(parts) + '\n' + proc + '\n' + '\n'.join(ents) + '\n')
svg_page = f'<svg class="cd-svg" viewBox="0 0 {W} {H}" role="img" aria-label="{aria}" xmlns="http://www.w3.org/2000/svg">\n{svg_inner}</svg>'

# ---------------------------------------------------------------- trang
page = open(src, encoding='utf-8').read()
i0 = page.index('<title>'); i1 = page.rfind('</body>')
i1 = len(page) if i1 < 0 else i1   # trang do chính script này sinh ra không có </body>
page = page[i0:i1].rstrip() + '\n'
page = re.sub(r'<svg class="cd-svg".*?</svg>', lambda m: svg_page, page, flags=re.S)
page = re.sub(r'<li><b>\d+</b> luồng dữ liệu</li>', f'<li><b>{nflows}</b> luồng dữ liệu</li>', page)
cnt = {e: len(v) for e, v in by.items()}
for ent, n in cnt.items():
    page = re.sub(rf'(data-ent="{ent}" aria-pressed="false">[^<]*<span class="n">)\d+(</span>)', rf'\g<1>{n}\g<2>', page)
    page = re.sub(rf'(<tbody data-ent="{ent}"><tr class="grp"><th colspan="4" scope="colgroup">[^<]*<span class="grp-n">)\d+( luồng</span>)', rf'\g<1>{n}\g<2>', page)
ROW = '<tr><td class="c-lab">{}</td><td class="c-dir"><span class="dir {}">{}</span></td><td class="c-con">{}</td><td class="c-fr">{}</td></tr>\n'
new_rows = {
    'c42': ROW.format('Email và mật khẩu đăng nhập', 'in', 'vào 0', 'Email và mật khẩu tài khoản nhân viên do quản trị viên cấp; quản trị viên đăng nhập qua cùng luồng này', 'FR-03, 32, NFR-06'),
    'c43': ROW.format('Hồ sơ người thuê', 'out', 'ra từ 0', 'Kết quả tìm kiếm, lịch sử chuyến, vi phạm đã xác nhận, điểm lái trung bình 10 chuyến gần nhất; quản trị viên xem qua cùng luồng này', 'FR-31, 52'),
    'c44': ROW.format('Lệnh chạy lại mô hình, tên nhóm mới', 'in', 'vào 0', 'Bấm chạy lại mô hình nguy cơ hỏng và phân cụm người thuê ngay, không chờ lịch; tên mới cho nhóm hành vi', 'FR-49, 51'),
}
if 'Email và mật khẩu tài khoản nhân viên' not in page:
    # đầu khối Nhân viên vận hành
    page = page.replace('<span class="grp-n">10 luồng</span></th></tr>\n<tr><td class="c-lab">Trạng thái đội xe</td>',
                        '<span class="grp-n">10 luồng</span></th></tr>\n' + new_rows['c42'] + '<tr><td class="c-lab">Trạng thái đội xe</td>', 1)
    # cuối khối Nhân viên vận hành
    page = page.replace('gợi ý bãi cần thêm hoặc bớt xe</td><td class="c-fr">FR-36, 43</td></tr>\n</tbody>',
                        'gợi ý bãi cần thêm hoặc bớt xe</td><td class="c-fr">FR-36, 43</td></tr>\n' + new_rows['c43'] + '</tbody>', 1)
    # cuối khối Quản trị viên
    page = page.replace('<td class="c-con">Ai đổi giá, đổi tiền, khóa tài khoản, vào lúc nào</td><td class="c-fr">FR-38, NFR-10</td></tr>\n</tbody>',
                        '<td class="c-con">Ai đổi giá, đổi tiền, khóa tài khoản, vào lúc nào</td><td class="c-fr">FR-38, NFR-10</td></tr>\n' + new_rows['c44'] + '</tbody>', 1)
page = re.sub(r'Tiến trình 0 có \d+ luồng vào và \d+ luồng ra', f'Tiến trình 0 có {nin} luồng vào và {nout} luồng ra', page)
page = page.replace('<span class="rule-q">Luồng giám sát xe của Quản trị viên</span><span class="rule-a">Quản trị viên có toàn bộ quyền của Nhân viên vận hành (PRD §2.4). Sơ đồ vẽ luồng giám sát một lần ở Nhân viên vận hành, còn Quản trị viên chỉ mang các luồng riêng về giá, tiền, tài khoản và danh mục.</span>',
                    '<span class="rule-q">Luồng giám sát xe và đăng nhập của Quản trị viên</span><span class="rule-a">Quản trị viên có toàn bộ quyền của Nhân viên vận hành (PRD §2.4). Sơ đồ vẽ luồng giám sát và luồng đăng nhập một lần ở Nhân viên vận hành, còn Quản trị viên chỉ mang các luồng riêng về giá, tiền, tài khoản, danh mục và lệnh chạy lại mô hình.</span>')
# 22/11/2026: hồ sơ người thuê chỉ vẽ một lần ở Nhân viên vận hành (quản trị viên kế thừa)
page = page.replace('nhân viên chỉ xem, không khóa được tài khoản</td>', 'quản trị viên xem qua cùng luồng này</td>')
if not any(f[0] == 'c26' for f in CONTEXT):
    page = re.sub(r'(<tbody data-ent="admin">.*?)<tr><td class="c-lab">Hồ sơ người thuê</td>.*?</tr>\n', r'\1', page, count=1, flags=re.S)
page = page.replace('<span class="rule-q">Luồng giám sát xe và đăng nhập của Quản trị viên</span>', '<span class="rule-q">Luồng chung của Quản trị viên và Nhân viên vận hành</span>')
page = page.replace('Sơ đồ vẽ luồng giám sát và luồng đăng nhập một lần ở Nhân viên vận hành,', 'Sơ đồ vẽ luồng giám sát, luồng đăng nhập và luồng hồ sơ người thuê một lần ở Nhân viên vận hành,')
open(os.path.join(out, 'so-do-ngu-canh.html'), 'w', encoding='utf-8').write(page)

# ---------------------------------------------------------------- SVG tự chứa để render PNG (không dùng CSS biến)
css = ('text{fill:#14181c;font-family:"Be Vietnam Pro"} .lbl{font-size:15px;font-weight:500} .wire{fill:none;stroke:#14181c;stroke-width:1.5}'
       ' .paper{fill:#ffffff;stroke:#14181c;stroke-width:1.8} .ename{font-size:19px;font-weight:700;letter-spacing:.38px}'
       ' .esub{font-size:13.5px;fill:#59626c} .proc{fill:#ffffff;stroke:#14181c;stroke-width:2.4} .proc-rule{stroke:#14181c;stroke-width:1.8}'
       ' .pid{font-size:26px;font-weight:700;font-family:"IBM Plex Mono"} .pname{font-size:30px;font-weight:700;letter-spacing:.6px} .hit{fill:#ffffff}')
svg_png = (f'<svg viewBox="0 0 {W} {H}" width="{W}" height="{H}" xmlns="http://www.w3.org/2000/svg" color="#14181c"><style>{css}</style>\n'
           + svg_inner.replace('fill="currentColor"', 'fill="#14181c"') + '</svg>')
open(os.path.join(out, 'so-do-ngu-canh.svg'), 'w', encoding='utf-8').write(svg_png)
print('flows', nflows, 'in', nin, 'out', nout, 'ops', cnt['ops'], 'admin', cnt['admin'], 'size', W, H, 'ops box', ops_top, ops_bot, 'admin box', adm_top, adm_bot)
