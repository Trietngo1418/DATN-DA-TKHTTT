# -*- coding: utf-8 -*-
"""Kiểm tra cú pháp và cân bằng cho toàn bộ bộ DFD; xuất report.json."""
import json, re, sys
from model import ENT, STORES, CONTEXT, D, ORDER

def strip(ref): return ref.split('#')[0]
def kind(ref): return ref.split(':')[0]
def ident(ref): return strip(ref).split(':', 1)[1]

def norm_flows(dkey):
    out = []
    for i, f in enumerate(D[dkey]['flows']):
        key, s, t, lab, par = f
        out.append(dict(id=f'{dkey}/{i}', key=key, src=s, dst=t, label=lab, parents=par))
    return out

def context_flows():
    return [dict(id=f'ctx/{i}', key=k, src=s, dst=t, label=l, parents=[]) for i, (k, s, t, l) in enumerate(CONTEXT)]

def is_local(ref, dkey):
    """Nút nằm trong ranh giới tiến trình đang phân rã."""
    k = kind(ref)
    if k == 'P':
        return True
    if k == 'S':
        scope = STORES[ident(ref)][2]
        return (dkey == '0' and scope == 'global') or scope == dkey
    return False

def to_parent_ref(ref):
    """Đầu mút ngoài ở sơ đồ con -> tham chiếu tương ứng ở sơ đồ cha."""
    r = strip(ref)
    if kind(r) == 'X':
        return r  # so khớp với P:<số> hoặc X:<số> ở cha
    return r

def same_outside(child_ext, parent_ref):
    a, b = strip(child_ext), strip(parent_ref)
    if kind(a) == 'X':
        return kind(b) in ('P', 'X') and ident(a) == ident(b)
    return a == b

errors, warnings = [], []
report = {'diagrams': {}, 'balance': {}, 'stores': {}, 'fr': {}}
VAGUE = re.compile(r'(?i)\b(dữ liệu|thông tin)\b')

all_flows = {}
for dkey in ORDER:
    all_flows[dkey] = norm_flows(dkey)

for dkey in ORDER:
    d = D[dkey]
    flows = all_flows[dkey]
    procs = [p[0] for p in d['procs']]
    rep = {'n_procs': len(procs), 'issues': []}

    # số tiến trình
    if dkey == '0':
        if not (3 <= len(procs) <= 9):
            rep['issues'].append(f'Diagram 0 có {len(procs)} tiến trình (giới hạn 9)')
    elif not (3 <= len(procs) <= 7):
        rep['issues'].append(f'{d["title"]} có {len(procs)} tiến trình (khuyến nghị 3–7)')

    # mỗi luồng nối ít nhất một tiến trình; không nối E–E, E–S, S–S
    for f in flows:
        ks, kt = kind(f['src']), kind(f['dst'])
        if ks not in ('P',) and kt not in ('P',):
            rep['issues'].append(f'Luồng không nối với tiến trình nào của sơ đồ: {f["label"]} ({f["src"]} -> {f["dst"]})')
        if VAGUE.search(f['label']):
            rep['issues'].append(f'Nhãn chung chung: {f["label"]}')
        for r in (f['src'], f['dst']):
            if kind(r) == 'P' and ident(r) not in procs:
                rep['issues'].append(f'Tiến trình lạ {r} trong {d["title"]}')
            if kind(r) == 'E' and ident(r) not in ENT:
                rep['issues'].append(f'Tác nhân lạ {r}')
            if kind(r) == 'S' and ident(r) not in STORES:
                rep['issues'].append(f'Kho lạ {r}')

    # mỗi tiến trình có vào và ra
    for p in procs:
        ins = [f for f in flows if strip(f['dst']) == f'P:{p}']
        outs = [f for f in flows if strip(f['src']) == f'P:{p}']
        if not ins:
            rep['issues'].append(f'Tiến trình {p} không có luồng vào (miracle)')
        if not outs:
            rep['issues'].append(f'Tiến trình {p} không có luồng ra (black hole)')

    # phân rã: tiến trình chưa nguyên thủy phải có sơ đồ con và ngược lại
    for num, name, fr, why in d['procs']:
        if why is None and num not in D:
            rep['issues'].append(f'Tiến trình {num} đánh dấu còn phân rã nhưng chưa có sơ đồ con')
        if why is not None and num in D:
            rep['issues'].append(f'Tiến trình {num} vừa có lý do dừng vừa có sơ đồ con')

    # ---- cân bằng với cha
    if d['parent'] is None:
        parent_flows, pnum = context_flows(), '0'
    else:
        parent_flows, pnum = all_flows[d['parent']], dkey
    me = f'P:{pnum}'
    incident = [pf for pf in parent_flows if strip(pf['src']) == me or strip(pf['dst']) == me]
    matched = {pf['id']: [] for pf in incident}
    bal_rows = []
    for f in flows:
        sl, dl = is_local(f['src'], dkey), is_local(f['dst'], dkey)
        if sl and dl:
            continue
        if not sl and not dl:
            continue  # đã báo lỗi ở trên
        direction = 'out' if sl else 'in'
        ext = f['dst'] if sl else f['src']
        cands = []
        for pf in incident:
            if direction == 'out' and strip(pf['src']) == me and same_outside(ext, pf['dst']):
                cands.append(pf)
            if direction == 'in' and strip(pf['dst']) == me and same_outside(ext, pf['src']):
                cands.append(pf)
        if f['parents']:
            cands = [pf for pf in cands if pf['key'] in f['parents']]
        if len(cands) == 1:
            matched[cands[0]['id']].append(f)
        elif not cands:
            rep['issues'].append(f'Luồng ranh giới không có ở sơ đồ cha: "{f["label"]}" ({f["src"]} -> {f["dst"]})')
        else:
            rep['issues'].append(f'Luồng ranh giới khớp nhiều luồng cha, cần ghi rõ: "{f["label"]}" -> ' + ', '.join(pf['label'] for pf in cands))
    for pf in incident:
        kids = matched[pf['id']]
        if not kids:
            rep['issues'].append(f'Luồng của cha bị mất ở sơ đồ con: "{pf["label"]}" ({pf["src"]} -> {pf["dst"]})')
        bal_rows.append(dict(parent=pf['label'], psrc=pf['src'], pdst=pf['dst'],
                             children=[dict(label=k['label'], src=k['src'], dst=k['dst']) for k in kids]))
    report['balance'][dkey] = bal_rows
    report['diagrams'][dkey] = rep
    for i in rep['issues']:
        errors.append(f'[{d["title"]}] {i}')

# ---- kho: có ghi và có đọc ở đâu đó; kho cục bộ chỉ dùng trong cây con của nó
for sid, (name, inc, scope) in STORES.items():
    writers, readers, where = set(), set(), set()
    for dkey in ORDER:
        for f in all_flows[dkey]:
            if strip(f['dst']) == f'S:{sid}':
                writers.add(ident(f['src'])); where.add(dkey)
            if strip(f['src']) == f'S:{sid}':
                readers.add(ident(f['dst'])); where.add(dkey)
    report['stores'][sid] = dict(writers=sorted(writers), readers=sorted(readers), diagrams=sorted(where))
    if not writers:
        errors.append(f'Kho {sid} không có luồng ghi vào')
    if not readers:
        errors.append(f'Kho {sid} không có luồng đọc ra')
    if scope != 'global':
        for dk in where:
            if not (dk == scope or dk.startswith(scope + '.')):
                errors.append(f'Kho cục bộ {sid} (thuộc {scope}) xuất hiện ở {dk}')

# ---- phủ FR: lấy FR của các tiến trình nguyên thủy
fr_map = {}
for dkey in ORDER:
    for num, name, fr, why in D[dkey]['procs']:
        if why is None:
            continue
        nums = []
        for part in re.split(r',\s*', fr):
            part = part.strip()
            if part.startswith('NFR'):
                break
            m = re.findall(r'\d+(?:–\d+)?', part)
            for x in m:
                if '–' in x:
                    a, b = x.split('–'); nums += list(range(int(a), int(b) + 1))
                else:
                    nums.append(int(x))
        for n in nums:
            fr_map.setdefault(n, []).append(num)
missing = [n for n in range(1, 56) if n not in fr_map]
report['fr'] = {str(k): v for k, v in sorted(fr_map.items())}
if missing:
    errors.append('FR chưa có tiến trình nguyên thủy nào: ' + ', '.join(f'FR-{n:02d}' for n in missing))

# ---- tổng hợp
n_prim = sum(1 for dk in ORDER for p in D[dk]['procs'] if p[3] is not None)
report['summary'] = dict(diagrams=len(ORDER), primitives=n_prim,
                         processes=sum(len(D[dk]['procs']) for dk in ORDER),
                         flows=sum(len(D[dk]['flows']) for dk in ORDER), errors=errors)
json.dump(report, open('report.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps(report['summary'], ensure_ascii=False, indent=1))
print('stores:', {k: (len(v['writers']), len(v['readers'])) for k, v in report['stores'].items()})
sys.exit(1 if errors else 0)
