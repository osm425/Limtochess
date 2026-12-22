"""Build a local, read-only snapshot for Vite from the game's Korean workbooks."""
import json
import math
from html import escape
import re
from collections import defaultdict
import keywords as kw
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
    extra=[{} for _ in range(4)]
    guards=[[] for _ in range(4)]
    # Some identities have both an attack and a counter with the same display name.
    variants={(v['C'],v['E']) for v in row.values() if v.get('B')=='추가' and 'M' in v}
    def variant_name(name, kind):
        if kind=='반격' and any(n==name and k!=kind for n,k in variants):
            return name+' (반격)'
        return name
    sanity=[]
    passives=[]
    lines=defaultdict(list)
    active=None
    for v in row.values():
        b=v.get('B','')
        if b in ('전투 패시브','서포트 패시브') and 'G'in v and 'D'in v:
            passives.append(kw.passive(v['C'],v['G'],v['E'],v['D'],b=='서포트 패시브'))
        if v.get('E')=='구성':
            active=int(b[3])-1 if b.startswith('스킬 ') else (
                (b,v['C'],v['F'].split()[0]) if b in ('수비','추가') else None)
        elif active is not None and str(v.get('E','')).startswith(('코인 ','공통')) and 'F'in v:
            coin=(digits(v['E']) or [0])[0]
            effect=kw.compile_text(v['F'],coin,source=str(key)+' '+str(active+1 if isinstance(active,int) else 4 if active[0]=='수비' else active[1]))
            for stage in kw.tiers(v['D']):
                lines[stage-1,active].extend(effect)
    for v in row.values():
        label=v.get('B','')
        if label=='정신력':
            note=v.get('F','')
            sanity.append(dict(event=v['C'],value=numeric(v['E']),extra=20 if '20%' in note else 10 if '10%' in note else 0))
        if label in ('추가','수비') and 'M' in v:
            name,kind=v['C'],v['E']
            free=label=='추가' and (kind=='반격' or name in ('심판!','포장을 뜯어볼까','쐐기 대형 전개','발길질','연계','메르체','황홀한 종말','패턴 따기','오려내기','필연쇄[必然殺]','퍼니싱 버니싱 피니싱','멈추지 않는 이야기'))
            sk=skill(name,v['D'],kind,v['F'],[v['G']]*v['H'],v['K']-65,v['L'],free)
            for step in kw.tiers(v['M']):
                variant={**sk,'effects':lines[step-1,(label,name,kind)]}
                if label=='수비':
                    guards[step-1].append(variant)
                    stages[step-1].setdefault(3,variant)
                else:
                    extra[step-1][variant_name(name,kind)]=variant
            continue
        if 'M' not in v or not label.startswith('스킬 '):
            continue
        ix=int(label[3])-1
        sk=skill(v['C'],v['D'],v['E'],v['F'],[v['G']]*v['H'],v['K']-65,v['L'])
        for step in range(TIER.index(v['M'][0]),TIER.index(v['M'][-1])+1):
            stages[step].setdefault(ix,{**sk,'effects':lines[step,ix]})
    # The workbook lists some lower-tier variants before the normal guard.
    # Use the IV list as a stable ordering for all unlocked versions.
    order={(s['name'],s['kind']):i for i,s in enumerate(guards[-1])}
    for ix,choices in enumerate(guards):
        choices.sort(key=lambda s:order.get((s['name'],s['kind']),len(order)))
        if choices:stages[ix][3]=choices[0]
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
                resist=vector(row[6],'IKM'),sanity=sanity,passives=passives,extra=extra,guards=guards,
                steps=[[s.get(i) for i in range(4)] for s in stages])

def ego(row,owner):
    passives=[]
    effects=defaultdict(list)
    current=None
    for v in row.values():
        label=v.get('B','')
        if label.startswith(('Ⅰ','Ⅱ','Ⅲ')) and 'Ⅳ' in label and len(label.split())>1 and isinstance(v.get('E'),str):
            passives.append(kw.passive(label.split(None,1)[1],v['E']))
        if label in ('각성','침식') and 'D'in v and 'L'not in v:
            current=label if 4 in kw.tiers(v['D']) else None
        elif current and label.startswith(('공통','코인 ')):
            effects[current].extend(kw.compile_text(v.get('E',''),(digits(label) or [0])[0],source=str(row[5]['M'])+' '+current))
    def mode(kind):
        v=next((v for v in row.values() if v.get('B')==kind and 'L' in v and 'Ⅳ'in v['D']),None)
        if v is None:return None
        target=next((v['C'] for v in row.values() if v.get('B')=='Ⅳ '+kind+' 대상'),'')
        return {**skill(v['C'],v['E'],v['F'],v['G'],[v['H']]*v['I'],v['L'],v['M'],'합 불가' in target),
                'target':target,'effects':effects[kind]}
    key=int(row[5]['M'])
    over=row[9].get('C')=='안정 오버클록 계산'
    return dict(id=key,owner=owner,name=row[3]['B'],tier=row[5]['C'],starter=row[5]['E']=='기본 지급',
                cost=vector(row[8],'DEFGHIJ'),sp=numeric(row[8]['L']),rage=row[8]['M'] if over else 0,
                overCost=vector(row[9],'DEFGHIJ') if over else [],overSp=row[9]['M'] if over else 0,
                resist=vector(next(v for v in row.values() if v.get('B')=='죄악 내성'),'DEFGHIJ'),passives=passives,awake=mode('각성'),corrode=mode('침식'))

def enemies(book):
    guards={}
    ss=defaultdict(list)
    fx=defaultdict(list)
    ps=defaultdict(list)
    for i,v in book['스킬 효과'].items():
        if i<6 or v.get('G')=='—':continue
        fx[v['D'],v['F'],v['E']].extend(kw.compile_text(v['H'],(digits(v['G']) or [0])[0],source=v['D']+' '+v['E']))
    for i,v in book['패시브'].items():
        if i>=6:ps[v['D']].append(kw.passive(v['E'],v['F']))
    for i,v in book['스킬'].items():
        if i>=6 and v.get('S')=='방어' and v.get('G') in ('방어','회피') and 'I'in v and all(isinstance(v.get(c),int) for c in ['H','I','R','P']):
            guards[v['D']]={**skill(v['E'],v['F'],v['G'],v['H'],[v[c] for c in 'IJKL' if isinstance(v.get(c),int)],v['R'],v['P']), 'effects':fx[v['D'],v['V'],v['E']]}
        if i<6 or v.get('S')!='공격' or v.get('G') not in HIT:continue
        ss[v['D']].append(skill(v['E'],v['F'],v['G'],v['H'],[v[c] for c in 'IJKL' if c in v],v['R'],v['P'],v['T']!='—'))
        ss[v['D']][-1]['effects']=fx[v['D'],v['V'],v['E']]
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
                resist=[r.get(c,1) for c in 'OPQ'],sins=[r.get(c,1) for c in 'RSTUVWX'],skills=ss[code],guard=guards.get(code),passives=ps[code],hp=[],origins=[])
        enemies[code]['hp'].append([r['B'],r['E']])
    # 체력이 미확인인 레벨도 출현처는 확정된 경우가 있다.
    for i,r in book['레벨별 스탯'].items():
        code=r.get('D')
        if i<6 or code not in enemies:continue
        # 거울 던전·채광 번호를 본편 장 번호로 해석하지 않는다.
        origin=r.get('Y','')
        chapters=re.findall(r'(?:본편|스토리 던전) (\d+)장',origin)
        if '튜토리얼' in origin:chapters.append('0')
        for chapter in dict.fromkeys(chapters):
            enemies[code]['origins'].append([r['B'],int(chapter)])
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
    import sys
    missing=[]
    for kind,items in [('인격',identities),('E.G.O',egos),('적',enemies_data)]:
        for obj in items:
            for p in obj['passives']:
                original=p.pop('sourceText')
                if not p['effects']:
                    missing.append([kind,obj['id'],obj['name'],'서포트' if p['support'] else '전투',p['name'],
                                    p['low'],p['high'],p['condition'],original])
    # 화면에 표시되는 엑셀 텍스트가 HTML로 해석되지 않게 한다.
    def safe(value):
        if isinstance(value, str):return escape(value, quote=False)
        if isinstance(value, list):return [safe(v) for v in value]
        if isinstance(value, dict):return {k:safe(v) for k,v in value.items()}
        return value
    print('tracking only:',len(kw.tracking_only()),'matched lines:',sum(kw.compiled_count.values()),'effect rules:',len(kw.rules),'unparsed lines:',len(kw.skipped))
    result=safe(dict(tracking=kw.tracking_only(),effects=kw.rules,names=names,identities=identities,egos=egos,enemies=enemies_data))
    output=ROOT/'src'/'core'/'catalog.json'
    content=json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n'
    if not output.exists() or output.read_text(encoding='utf8')!=content:
        temp=output.with_suffix('.json.tmp')
        temp.write_text(content,encoding='utf8')
        temp.replace(output)
    if '--audit' in sys.argv:
        audit=ROOT/'docs'/'effect-audit.tsv'
        audit.parent.mkdir(exist_ok=True)
        def cell(x):
            x=x.replace('\t',' ').replace('\n',' ')
            return "'"+x if x.startswith(('=','+','-','@')) else x
        (audit.parent/'passive-audit.tsv').write_text(
            '종류\tID\t이름\t구분\t패시브\t최저 단계\t최고 단계\t조건\t자동 규칙이 없는 패시브 원문\n'+
            ''.join('\t'.join(cell(str(x)) for x in row)+'\n' for row in missing),encoding='utf-8-sig')
        (audit.parent/'effect-stacks.txt').write_text('별도 고유 효과 없이 수치 부여·확인·소모만 처리하는 항목\n'+'\n'.join(kw.tracking_only())+'\n',encoding='utf-8')
        audit.write_text('건수\t예시 출처\t자동 판정 미연결 문장\n'+''.join(f'{count}\t{cell(kw.origins[k])}\t{cell(k)}\n' for k,count in kw.skipped.most_common()),encoding='utf-8-sig')
    print('catalog:',len(identities),'identities,',len(egos),'E.G.O,',len(enemies_data),'enemy profiles')

if __name__=='__main__':
    build()
