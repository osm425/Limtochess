"""Build a local, read-only snapshot for Vite from the game's Korean workbooks."""
import json
import math
from html import escape
import re
from collections import defaultdict
from workbook import ROOT, files, sheets

SIN = ['분노','색욕','나태','탐식','우울','오만','질투']
HIT = ['참격','관통','타격']
TIER = 'ⅠⅡⅢⅣ'

def numeric(x):
    if not isinstance(x, (int, float)):
        raise ValueError(f'숫자가 필요한 셀 {x!r}')
    return x

def vector(row, cols):
    return [numeric(row[c]) for c in cols]

def digits(v):
    return [int(i) for i in re.findall(r'\d+', str(v))]

def skill(name, element, kind, base, coins, mod, weight, free=False):
    return dict(name=name, sin=SIN.index(element) if element in SIN else -1,
                type=HIT.index(kind) if kind in HIT else -1, kind=kind,
                base=numeric(base), coins=[numeric(x) for x in coins],
                mod=numeric(mod), weight=numeric(weight), free=free)

def ident(row, price, owner):
    key=int(row[5]['M'])
    stages=[{} for _ in range(4)]
    sanity=[]
    for v in row.values():
        label=v.get('B','')
        if label=='정신력':
            note=v.get('F','')
            sanity.append(dict(event=v['C'],value=numeric(v['E']),extra=20 if '20%' in note else 10 if '10%' in note else 0))
        if 'M' not in v or not (label.startswith('스킬 ') or label=='수비'):
            continue
        ix=int(label[3])-1 if label!='수비' else 3
        sk=skill(v['C'],v['D'],v['E'],v['F'],[v['G']]*v['H'],v['K']-65,v['L'])
        for step in range(TIER.index(v['M'][0]),TIER.index(v['M'][-1])+1):
            stages[step].setdefault(ix,sk)
    for ix,t in enumerate(stages):
        if not all(i in t for i in ([0,1] if ix<2 else [0,1,2])):
            raise ValueError((key,ix,t.keys()))
    hp=[float(n) for n in re.findall(r'[\d.]+',row[7]['C'])]
    if len(hp)!=2:raise ValueError((key,hp))
    if math.floor(hp[0]+hp[1]*65+0.50000001)!=row[5]['G']:
        raise ValueError(f'{key} 65레벨 체력과 산식 불일치')
    return dict(id=key,owner=owner,name=row[3]['B'],cost=price[key],tags=row[6]['C'],
                hp=hp,defense=row[5]['I']-65,breaks=digits(row[7]['E']),
                speed=[digits(v) for v in [*map(row[8].get,'EGI'),row[5]['K']]],
                resist=vector(row[6],'IKM'),sanity=sanity,
                steps=[[s.get(i) for i in range(4)] for s in stages])

def ego(row,owner):
    def mode(kind):
        v=next((v for v in row.values() if v.get('B')==kind and 'L' in v and 'Ⅳ'in v['D']),None)
        if v is None:return None
        target=next((v['C'] for v in row.values() if v.get('B')=='Ⅳ '+kind+' 대상'),'')
        return {**skill(v['C'],v['E'],v['F'],v['G'],[v['H']]*v['I'],v['L'],v['M'],'합 불가' in target),
                'target':target}
    key=int(row[5]['M'])
    over=row[9].get('C')=='안정 오버클록 계산'
    return dict(id=key,owner=owner,name=row[3]['B'],tier=row[5]['C'],starter=row[5]['E']=='기본 지급',
                cost=vector(row[8],'DEFGHIJ'),sp=numeric(row[8]['L']),rage=row[8]['M'] if over else 0,
                overCost=vector(row[9],'DEFGHIJ') if over else [],overSp=row[9]['M'] if over else 0,
                resist=vector(next(v for v in row.values() if v.get('B')=='죄악 내성'),'DEFGHIJ'),awake=mode('각성'),corrode=mode('침식'))

def enemies(book):
    ss=defaultdict(list)
    for i,v in book['스킬'].items():
        if i<6 or v.get('S')!='공격' or v.get('G') not in HIT:continue
        ss[v['D']].append(skill(v['E'],v['F'],v['G'],v['H'],[v[c] for c in 'IJKL' if c in v],v['R'],v['P'],v['T']!='—'))
    profiles={}
    for i,v in book['정신력 검증'].items():
        if i>=6:profiles[v['D']]=(v['E'],v['F'])
    enemies={}
    for i,r in book['레벨별 스탯'].items():
        if i<6 or 'E' not in r:continue
        code=r['D']
        if not ss[code]:continue
        if code not in enemies:
            mind,panic=profiles[code]
            if (r['K'],r['L'])!=(mind,panic):
                raise ValueError(f'{code} 정신력 검증 시트와 스탯 불일치')
            enemies[code]=dict(id=code,name=r['C'],defense=r['H'],speed=digits(r['F']),
                mind=mind,panic=panic,breaks=digits(r.get('J','')),slots=digits(r.get('N','')) or [1],
                resist=[r.get(c,1) for c in 'OPQ'],sins=[r.get(c,1) for c in 'RSTUVWX'],skills=ss[code],hp=[])
        enemies[code]['hp'].append([r['B'],r['E']])
    return list(enemies.values())

def build():
    ids=files('identities/skills')
    eg=files('egos')
    if len(ids)!=12 or len(eg)!=12:raise ValueError('수감자별 엑셀 파일 수를 확인하세요')
    names=[f.name.split('_')[1]for f in ids]
    price={int(v['X']):numeric(v['C'])for n,r in sheets(files('identities')[0]) if n in names
           for j,v in r.items() if j>=6 and 'X'in v}
    identities=[ident(r,price,o)for o,f in enumerate(ids) for n,r in sheets(f) if 'M'in r.get(5,{})]
    egos=[ego(r,o)for o,f in enumerate(eg) for n,r in sheets(f) if 'M'in r.get(5,{})]
    enemies_data=enemies(dict(sheets(files('enemies')[0])))
    for items in [identities,egos,enemies_data]:
        if not items or len(set(x['id']for x in items))!=len(items):
            raise ValueError('항목 누락 또는 중복 ID')
    if set(price)!={x['id'] for x in identities}:raise ValueError('인격 코스트 목록 불일치')
    for o,name in enumerate(names):
        if eg[o].name.split('_')[1]!=name or sum(e['starter']for e in egos if e['owner']==o)!=1:
            raise ValueError(name)
    # 화면에 표시되는 엑셀 텍스트가 HTML로 해석되지 않게 한다.
    def safe(value):
        if isinstance(value, str):return escape(value, quote=False)
        if isinstance(value, list):return [safe(v) for v in value]
        if isinstance(value, dict):return {k:safe(v) for k,v in value.items()}
        return value
    result=safe(dict(names=names,identities=identities,egos=egos,enemies=enemies_data))
    output=ROOT/'src'/'core'/'catalog.json'
    content=json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n'
    if not output.exists() or output.read_text(encoding='utf8')!=content:
        temp=output.with_suffix('.json.tmp')
        temp.write_text(content,encoding='utf8')
        temp.replace(output)
    print('catalog:',len(identities),'identities,',len(egos),'E.G.O,',len(enemies_data),'enemy profiles')

if __name__=='__main__':
    build()
