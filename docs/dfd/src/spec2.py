# -*- coding: utf-8 -*-
"""Xuất spec JSON cho bộ vẽ bậc thang (ladder.mjs).
Mỗi sơ đồ gồm một hoặc nhiều cột tiến trình (ladder). Trong mỗi cột, luồng vào nằm bên trái,
luồng ra nằm bên phải, mỗi luồng là một đường ngang. Thứ tự tiến trình và bản sao kho cục bộ
lấy từ layout2.json; không có thì xếp theo số hiệu."""
import json, os
from model import ENT, STORES, D, ORDER

def strip(r): return r.split('#')[0]
def kind(r): return r.split(':')[0]
def ident(r): return strip(r).split(':', 1)[1]

def pname(num):
    for dk in ORDER:
        for p in D[dk]['procs']:
            if p[0] == num: return p[1]
    return '?'

def node_info(ref):
    k = kind(ref)
    if k == 'P': return dict(kind='proc', num=ident(ref), name=pname(ident(ref)))
    if k == 'X': return dict(kind='xproc', num=ident(ref), name=pname(ident(ref)))
    if k == 'E': return dict(kind='ent', name=ENT[ident(ref)][0])
    if k == 'S': return dict(kind='store', sid=ident(ref), name=STORES[ident(ref)][0])
    raise ValueError(ref)

LAY = json.load(open('layout2.json', encoding='utf-8')) if os.path.exists('layout2.json') else {}

def spec(dkey):
    d = D[dkey]
    cfg = LAY.get(dkey, {})
    pnum = lambda n: tuple(int(x) for x in n.split('.'))
    if 'ladders' in cfg:
        ladders = cfg['ladders']
    else:
        procs = sorted((p[0] for p in d['procs']), key=pnum)
        items = []
        local = [s for s, v in STORES.items() if v[2] == dkey]
        placed = set()
        for p in procs:
            items.append('P:' + p)
            for s in local:
                if s in placed: continue
                users = [f for f in d['flows'] if strip(f[1]) == 'S:' + s or strip(f[2]) == 'S:' + s]
                if any(strip(f[1]) == 'P:' + p or strip(f[2]) == 'P:' + p for f in users):
                    items.append('S:' + s); placed.add(s)
        ladders = [items]
    flows = [dict(src=strip(s), dst=strip(t), label=lab) for (key, s, t, lab, par) in d['flows']]
    refs = set()
    for f in flows: refs.add(f['src']); refs.add(f['dst'])
    for lad in ladders:
        for r in lad: refs.add(strip(r))
    nodes = {r: node_info(r) for r in sorted(refs)}
    title = None if dkey == '0' else f'Ranh giới tiến trình {dkey} · {pname(dkey)}'
    return dict(id=dkey, title=title, ladders=ladders, nodes=nodes, flows=flows,
                opts=cfg.get('opts', {}))

os.makedirs('spec2', exist_ok=True)
for k in ORDER:
    json.dump(spec(k), open(f'spec2/{k}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok', len(ORDER))
