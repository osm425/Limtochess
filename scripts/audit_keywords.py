"""Compare workbook keyword statements to the shipped catalog and controlled engine probes."""
import csv
import json
import re
import subprocess
from collections import Counter, defaultdict
from html import unescape

from workbook import ROOT, DOCS, files, sheets
import keywords as kw

DATA = json.loads((ROOT/'src/core/catalog.json').read_text(encoding='utf-8'))
PROFILES = {p['id']:p for p in DATA['identities']}
EFFECTS = DATA['effects']
T = 'ⅠⅡⅢⅣ'
STATUS = ['일치','상태 관측','규칙 연결','대조 필요','직접 규칙 없음','문맥 검토']
KEYS = set(kw.NAMES) - set(kw.NUMBERS) - {'정신력 회복','정신력 감소','체력 회복','체력 감소','흐트러짐 손상','진동 폭발','진동폭발','침잠쇄도'}
KEYS.update(e['key'] for e in EFFECTS if e['at'] not in ('constant','coinPlan') and e['key'] not in kw.NUMBERS)
KEYS.difference_update(['정신력 회복','정신력 감소','체력 회복','체력 감소','흐트러짐 손상','흐트러짐 회복','진동 폭발','진동폭발','침잠쇄도'])
KEYS.update(['재봉 대상','악당 표식','원호 방어','뇌진탕','더하기 코인 강화','더하기 코인 약화'])
# The expected direction and quantities below come from the text, not from effect.to or effect.amount.
PATTERN = re.compile(r'(?<![가-힣])(?P<key>'+ '|'.join(map(re.escape,sorted(KEYS,key=lambda s:(-len(s),s)))) +
                     r')(?: (?P<count>횟수|위력))? *(?:(?P<verb>부여|획득|얻음) *\+? *(?P<a>\d+)?|'
                     r'(?P<b>\d+)(?:을|를)? *(?P<after>부여|획득|얻음|얻고|얻는다)|\+ *(?P<c>\d+))(?![\d%])')
CANDIDATE = re.compile(r'부여|획득|얻|진폭 (?:변환|얽힘)|횟수 *\+')
TRIGGERS = {'사용':'use','사용 시':'use','전투 시작':'start','합 승리':'win','합 패배':'lose','합 시작':'clash',
            '적중':'hit','앞면 적중':'head','뒷면 적중':'tail','합 승리 후 적중':'winHit','크리티컬 적중':'critical',
            '파괴되지 않고 적중':'hit','재사용 적중':'hit','회피 성공':'evade','피격':'hurt','공격 종료':'after',
            '적 처치':'kill','턴 시작':'start','턴 종료':'end','방어 성공':'block','공격 전':'attack','코인 시작':'coin'}
DIRECT = re.compile(r'^(?:(?:이번 턴|다음 턴|본인|자신|자신에게|대상|대상에게|적에게) *)*$')
DIRECTION = {'self':'본인','target':'대상','ally':'아군','all':'아군 전체','both':'양쪽'}
def display(r):
    return '{} {} {}{}{} {:+}{}'.format(r['at'],DIRECTION.get(r['to'],r['to']),'다음 턴 ' if r.get('next') else '',
        r['key'],' 횟수' if r.get('count') else '',r['amount'],'%' if r.get('percent') else '')

def cell_rules(text,coin,passive,src):
    return [kw.rules[i] for i in kw.compile_text(text,coin,passive,src)]

def clean(r):
    return {k:unescape(v) if isinstance(v,str) else v for k,v in r.items()}

def walk():
    seen=set()
    for file in files('identities/skills'):
        for sheet,rows in sheets(file):
            if 'M' not in rows.get(5,{}):continue
            key=int(rows[5]['M'])
            assert key not in seen
            seen.add(key)
            profile=PROFILES[key]
            idx=-1
            slot=None
            for row,v in rows.items():
                b=v.get('B','')
                where=str(v.get('E',''))
                if where=='구성':
                    slot=int(b[3])-1 if b.startswith('스킬 ') else 3 if b=='수비' else v.get('C')
                    kind=v['F'].split()[0]
                    category=b.split(' ×')[0]
                    name=v.get('C','')
                    continue
                passive=b in ('전투 패시브','서포트 패시브') and 'G' in v and 'D' in v
                if passive:
                    idx+=1
                    name=v['C']
                    text=v['G']
                    coin=0
                    src=name
                    label=b
                    assert unescape(profile['passives'][idx]['name'])==name
                elif where.startswith(('코인 ','공통')) and 'F' in v:
                    text=v['F']
                    coin=int((re.findall(r'\d+',where)or[0])[0])
                    label=category
                    src=str(key)+' '+str(slot+1 if isinstance(slot,int) else slot)
                else:continue
                compiled=cell_rules(text,coin,passive,src)
                for tier in kw.tiers(v['D']):
                    if passive:
                        item=profile['passives'][idx]
                        if not item['low']<=tier<=item['high']:item=None
                        owner='p'+str(idx)
                    elif slot==3:
                        owner,item=next((('sg'+str(i),s) for i,s in enumerate(profile['guards'][tier-1])
                                         if unescape(s['name'])==name and s['kind']==kind),('sg?',None))
                    elif not isinstance(slot,int):
                        owner,item=next((('s'+n,s) for n,s in profile['extra'][tier-1].items()
                                         if unescape(s['name'])==name and s['kind']==kind),('s?',None))
                    else:
                        item=profile['steps'][tier-1][slot]
                        owner='s'+str(slot)
                    ids=item.get('effects',[]) if item else []
                    matches=[i for i in ids if clean(EFFECTS[i]) in compiled]
                    for line_no,raw in enumerate(str(text).splitlines(),1):
                        textline=' '.join(raw.strip().split())
                        hits=list(PATTERN.finditer(textline))
                        if not hits and not CANDIDATE.search(textline):continue
                        address=[key,DATA['names'][profile['owner']],unescape(profile['name']),T[tier-1],label,name,
                                 '패시브' if passive else where,sheet,('G' if passive else 'F')+str(row),line_no,textline]
                        yield address,owner,tier,coin,passive,hits,matches,item
    assert seen==set(PROFILES) and len(seen)==199

def observed(stacks,key):
    return ' / '.join(f"{DIRECTION[who]} {'다음 턴' if when=='next' else '즉시'} {key} {p}×{c}" for who,when,p,c in stacks)

def assess(row,owner,tier,coin,passive,hits,ids,item,probes,events,changes):
    line=row[-1]
    if not item:
        yield ['직접 규칙 없음','해당 단계 스킬 또는 패시브 미등록','','','']
        return
    if not passive and (unescape(item['name'])!=row[5] or coin>len(item['coins'])):
        reason='스킬명 불일치' if unescape(item['name'])!=row[5] else '코인 범위 초과'
        if reason=='스킬명 불일치' and coin>len(item['coins']):reason+=' 및 코인 범위 초과'
        yield ['대조 필요',reason,'',f"연결 스킬 {item['name']} ({len(item['coins'])}코인)",'']
        return
    if not hits:
        yield ['문맥 검토' if ids else '직접 규칙 없음','복합 문장·간접 효과 또는 조건 참조','',
               ' / '.join(display(EFFECTS[i]) for i in dict.fromkeys(ids)),'']
        return
    for m in hits:
        key=kw.key(m['key'])
        count=m['count']=='횟수'
        amount=int(m['a'] or m['b'] or m['c'] or 1)
        verb=m['verb'] or m['after']
        prefix=line[:m.start()]
        part=re.split(r'→|\. |, ',prefix)[-1].strip()
        explicit=bool(DIRECT.fullmatch(part)) and ',' not in prefix
        dest='self' if re.search('본인|자신',part) else 'target' if re.search('대상|적에게',part) else (
            'self' if verb and verb!='부여' else 'target' if verb else 'self' if key in ('호흡','충전') else 'target' if key in kw.CORE else '')
        event=TRIGGERS.get(line.split('→')[0].strip()) if '→' in line else None
        simple=not passive and explicit and bool(event) and line.count('→')==1 and not line.startswith('-') and (
            not line[m.end():].strip(' .') or line[m.end():].startswith('. ')) and not re.search(r'당 |만큼|경우|아군|무작위|이상|소모|조건|추가로|있으면|없으면|하면|흡수',prefix) and bool(m['a'] or m['b'] or m['c'])
        later='다음 턴' in part
        want=f"{DIRECTION.get(dest,'') if simple else ''} {'다음 턴 ' if later else ''}{key}{' 횟수' if count else ''} +{amount}".strip()
        token='|'.join(map(str,[row[0],tier,owner,event,coin,key]))
        eventstacks=events.get(token,[])
        actual=observed(eventstacks,key)
        candidates=[i for i in ids if EFFECTS[i]['key']==key and EFFECTS[i]['amount']>0]
        if not candidates:
            if actual:
                yield ['상태 관측','전용 처리 또는 같은 이벤트의 다른 효과',want,'','',actual]
                continue
            yield ['직접 규칙 없음' if not ids else '대조 필요','같은 이름의 양수 규칙 없음' if simple else '별칭·조건·간접 처리 확인',
                   want,' / '.join(display(EFFECTS[i]) for i in dict.fromkeys(ids)),'']
            continue
        def diffs(i):
            r=EFFECTS[i]
            return [k for k,bad in [('수치',r['amount']!=amount),('위력/횟수',bool(r.get('count'))!=count),
               ('대상',dest and r['to']!=dest),('시점',bool(r.get('next'))!=later),('발동',event and r['at']!=event),
               ('코인',coin!=(r.get('coin')or 0))] if bad]
        i=min(candidates,key=lambda n:len(diffs(n)))
        r=EFFECTS[i]
        stacks=probes.get('|'.join(map(str,[row[0],tier,owner,i])))
        obs=observed(stacks or [],key)
        if simple and diffs(i):
            state,reason='대조 필요','원문과 규칙 차이 · '+', '.join(diffs(i))
        elif not simple or not dest or set(r)-{'at','to','coin','key','amount','count','next'}:
            state,reason=('상태 관측' if obs else '규칙 연결'),'조건·복합 문맥 별도 확인'
        elif stacks is None:
            state,reason='규칙 연결','분리 실행 대상 밖'
        elif len(stacks)==1 and stacks[0][:2]==[dest,'next' if later else 'now'] and stacks[0][3 if count else 2]==amount:
            if stacks==eventstacks:
                state,reason='일치','분리 규칙과 전체 스킬 이벤트 일치'
            elif any(st[:2]==stacks[0][:2] and all(a>=b for a,b in zip(st[2:],stacks[0][2:])) for st in eventstacks):
                state,reason='상태 관측','동일 키워드 복수 효과·추가 획득 확인'
            elif key in ('진동','출혈') and dest=='target' and not later and (
                    grant_line:=f"{key} {'횟수 ' if count else ''}+{amount}") in (trace:=changes.get(token,[])) and (
                    any(s.startswith((key+' 횟수 -',key+' -')) for s in trace[trace.index(grant_line)+1:])):
                state,reason='상태 관측',f'부여 뒤 같은 이벤트에서 {key} 소모'
                actual=(actual or '대상 잔량 없음')+' ('+' → '.join(trace)+')'
            else:
                state,reason='대조 필요','개별 규칙과 전체 스킬 이벤트 차이'
        else:
            state,reason='대조 필요','상태 미관측' if not obs else '실측 차이 · 상한/전환 등 확인'
        yield [state,reason,want,display(r),obs,actual]

def save(file,rows):
    def safe(x):
        if isinstance(x,(int,float)):return str(x)
        s=str(x).replace('\t',' ').replace('\n',' ')
        return "'"+s if s.startswith(('=','+','-','@')) else s
    with (DOCS/file).open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f,delimiter='\t',lineterminator='\n')
        writer.writerows([safe(x) for x in row] for row in rows)

def main():
    report=json.loads(subprocess.check_output(['node','scripts/keyword-probes.mjs'],cwd=ROOT))
    runs=report['runs']
    assert {(r['id'],r['tier']) for r in runs}=={(i,t) for i in PROFILES for t in range(1,5)}
    rows=[row+result for row,*args in walk() for result in assess(row,*args,report['probes'],report['events'],report['changes'])]
    by=defaultdict(Counter)
    for row in rows:by[row[0]][row[11]]+=1
    stats=Counter(r[11] for r in rows)
    print(stats,len(rows),len(by),len(report['probes']),len(report['failures']))
    for reason,n in Counter(row[12] for row in rows).most_common():print(reason,n)
    header=['ID','수감자','인격','동기화','종류','이름','위치','시트','셀','줄','원문','판정','사유','대조 후보','셀 연결 규칙','분리 규칙 관측 (위력×횟수)','전체 스킬 이벤트 관측 (위력×횟수)']
    save('keyword-check.tsv',[header,*(r+['']*(len(header)-len(r)) for r in rows)])
    examples=[['ID','동기화','스킬 번호','스킬','타격 코인','키워드','적용 시점','시작 정신력','본인 위력','본인 횟수','대상 위력','대상 횟수']]
    for i,t,slot,skill,coin,key,when,sp,a,v in report['examples']:
        examples.append([i,T[t-1],slot,skill,coin,key,'즉시' if when=='now' else '다음 턴',sp,*a,*v])
    save('keyword-check-examples.tsv',examples)
    summary=[['ID','수감자','인격','동기화 단계 수','스킬·단계 수','실행','타격','전투 패시브 단계 합','전투 패시브 활성 합','서포트 단계 합','서포트 연결 합',*STATUS]]
    for i,p in sorted(PROFILES.items()):
        subset=[r for r in runs if r['id']==i]
        summary.append([i,DATA['names'][p['owner']],unescape(p['name']),len(subset),
           *(sum(r[k] for r in subset) for k in ('skills','actions','hits','battleTotal','live','supportTotal','support')),*(by[i][s] for s in STATUS)])
    save('keyword-check-summary.tsv',summary)
    print('engine:', {k:sum(r[k] for r in runs) for k in ('skills','actions','hits','battleTotal','live','supportTotal','support')})
    if report['failures']:raise RuntimeError(report['failures'][:10])

if __name__=='__main__':main()
