"""Rules for conditional lines whose target or trigger is not encoded in the coin header."""
import re

KINDS=['참격','관통','타격']
SINS=['분노','색욕','나태','탐식','우울','오만','질투']
AMMO='탄환 - 죄수|탄환 - 고독|탄환 - 로직 아틀리에|호표탄|가속탄|LCA 균열탄'
UNIQUE=(
'LCA 균열탄|T사의 시간 대여|가속탄|가호|각력【묘】|각력【오】|갈증|검은 날개|경멸의 시선|경청의 시간|경혈|경혈 갑주|경화 혈액|경화막|고양|고전압 외피|과감한 터치|과충전|관|광【光】|광전|구름 장벽|규칙위반에의하는벌칙|깊은 눈물|깊은 들숨|꽃잎|끈질김|끊임없는 허기|노쇠|눈물로 벼려낸 검|다가오는 파탄|다시 붙여진 저주 부적|닳아버린 긍지|닳아버린 마음|두 가위|딜리버리 캐리어 - 로쟈|딜리버리 캐리어 - 싱클레어|라만차 퍼레이드|라브젝트|램프|르누아르 개버딘 원단 코트|리듬|마름질 표식|마탄|맞물리는 시간|매지컬 아르카나|맥동|미끼 요정|바늘|바늘못|방어 태세|방출 전류|버.표|보존 신역|본국검술|부하|분홍 리본|불꽃나비의 관|붉은 요람|붕괴 앰플|사완|상처|새벽맞이|새벽불|생체 재료|스티치|시선|시술|시엔징|쐐기 - 돈키호테|쐐기 - 싱클레어|약속된 못|얽혀버린 저주 부적|얽혀온 저주 부적|얽힘|연기|오혈루|올가미|욕망|일렁임【혈귀】|작은 카르밀라|잔영|잔향|적안|전장 파악|전하침|절망|주살【신속】|주살【파】|지령의 가호|진동 동화|집중【저격】|찢긴 상처|찢긴 색채 [루주]|찢어진 추억|참회|창백한 소음|천구성도|추모주|축제의 열기|카르마|칼집 속 사람|타오름|탄환|탄환 - 고독|탄환 - 로직 아틀리에|탄환 - 죄수|태너리 규칙 위반|파쇄흔|파주|표류 관성|푸른 모래|피로 물든 손|피어나는 가시|핏빛 가위날|한 모금|해금 - II|호위태세|호표탄|황금 비법 소스|흑운도'
).split('|')

def rule(at,key,amount=1,to='self',**kw):
    return dict(at=at,key=key,amount=amount,to=to,**kw)

def extra_skill(s,coin):
    if s=='다음 턴 자신을 제외한 모든 아군에게 호령 부여 +1 (턴 당 1회)':
        return [rule('use','호령 전파')]
    if s=='대상에게 포박 [홍루]가 있으면, 최종 위력 +1':
        return [rule('use','최종 위력',cond='포박 [홍루]',op='≥',threshold=1)]
    if s.startswith('찢긴 색채 [블뢰] 부여 +') and s.split('+')[-1].isdigit():
        return [rule('hit','찢긴 색채 [블뢰]',int(s.split('+')[-1]),'target',coin=coin)]
    cases={
        '대상에게 포박 [홍루]가 있으면, 포박 [홍루] 수치 +1':'포박 추가',
        '대상에게 포박 [홍루]가 없으면, 포박 [홍루] 부여':'포박 개시',
        '포박 [홍루] 부여':'포박 [홍루]',
        '찢긴 색채 [루주]와 찢긴 색채 [블뢰] 중 무작위로 부여 +1':'색채 무작위',
        '찢긴 색채 [블뢰] 1 부여- 대상에게 이 효과가 없으면, 1 추가 부여':'블뢰 추가',
    }
    if s in cases:return [rule('hit',cases[s],1,'target',coin=coin)]
    if s.startswith('본인 생체 재료 횟수가 ≥ 10 생체 재료 횟수를'):
        return [rule('use','생체 재료',-20 if '상한 20' in s else -5,count=True,cond='생체 재료',field='횟수',selfCond=True,op='≥',threshold=10)]
    if s.startswith('생체 재료 소모 후 '):
        def bonus(key,n,**kw):return rule('use',key,n,spent='생체 재료',**kw)
        if s.endswith('합 위력 +1'):return [bonus('합 위력',1)]
        if s.endswith('최종 위력 +2'):return [bonus('최종 위력',2)]
        if '소모한 수치 1당' in s:return [bonus('피해량',3 if '+3%' in s else 1,percent=True,scale='생체 재료',scaleField='소모량',divisor=1)]
        if '공격 가중치 +1/+2' in s:return [bonus('공격 가중치',1,cond='생체 재료',selfCond=True,op='≥',threshold=t) for t in (3,5)]
    if s=='본인 표류 관성 횟수를 5 소모하여, 최종 위력 +2':
        return [rule('use','최종 위력',2,pay='표류 관성',price=5,payCount=True)]
    if s.startswith('본인 표류 관성 횟수가 ≥ 5 5를 소모하여 진동 폭발'):
        return [rule('hit',key,n,'target',coin=coin,pay='표류 관성',price=5,payCount=True,**opts)
                for key,n,opts in [('진동 폭발',1,{}),('진동',-1,dict(count=True))]]
    if s=='대상 부정적인 효과 종류 당 합 위력 +2 (상한 6)':return [rule('use','합 위력',2,scale='부정 효과',divisor=1,cap=6)]
    if s=='전체 체력 5%만큼 체력 회복':return [rule('start','체력 회복',5,percent=True)]
    if s.startswith('규칙위반에의하는벌칙 -3'):return [rule('after','규칙위반에의하는벌칙',-3)]
    if s.startswith('대상 진동 위력과 무두질된 죄수의 합'):return [rule('use','최종 위력',scale='진동',second='무두질된 죄수',divisor=4,cap=3)]
    if s.startswith('집중【저격】을 전부 소모'):return [rule('use','집중 사격')]
    if coin:
        m=re.match(r'('+AMMO+r') (\d+) 소모',s)
        if m:
            out=[rule('coin',m[1],-int(m[2]),coin=coin)]
            if '크리티컬 피해량 +130%' in s:out.append(rule('coin','크리티컬 피해량',130,coin=coin,percent=True))
            if '피해량 +50%' in s:out.append(rule('coin','피해량',50,coin=coin,spent=m[1],percent=True))
            if 'x 30' in s:out.append(rule('coin','피해량',30,coin=coin,scale=m[1],selfScale=True,scaleField='소모량',divisor=1,percent=True))
            return out
    if s.startswith('본인 찢어진 추억 3당'):return [rule('use','공격 가중치',scale='찢어진 추억',divisor=3,selfScale=True,cap=2)]
    if s.startswith('찢어진 추억 전부 소모'):return [rule('after','찢어진 추억',-7)]
    if s.startswith('(상한 공명 수 + 1)만큼 찢어진 추억'):return [rule('attack','찢어진 추억',formula='추억 공명')]
    if s.startswith('본인 (찢어진 추억 X 2)'):return [rule('after','정신력 감소',2,scale='찢어진 추억',selfScale=True,divisor=1)]
    if s.startswith('전투 시작 시 본인 찢어진 추억이 7이면, 전부 소모'):return [rule('after','찢어진 추억',-7,cond='찢어진 추억',selfCond=True,field='',op='=',threshold=7)]
    if s.startswith('본인 얽힘만큼 검흔'):return [rule('hit','검흔[잔상]',to='target',coin=coin,scale='얽힘',selfScale=True,divisor=1,cap=4)]
    if '깊은 눈물이 ≥ 15' in s and '5 소모하여 피해량 +15%' in s:
        return [rule('use','피해량',15,pay='깊은 눈물',price=5,cond='깊은 눈물',selfCond=True,field='',op='≥',threshold=15,percent=True)]
    return []

# One-shot direct effects. Keys are literal phrases, not substrings of arbitrary instructions.
FIXED={
'본인 체력이 70% 이상일 때, 턴 종료 때, 홍루에게 스킬이 적중하지 못했다면 다음 턴 공격 위력 감소 획득 +1':[rule('end','공격 위력 감소',when='홍루 미적중 및 체력 70% 이상',next=True)],
'본인 체력이 70% 미만일 때, 턴 종료 때, 홍루에게 스킬이 적중하지 못했다면, 다음 턴동안 부여하는 출혈, 출혈 횟수 +1':[rule('end','출혈 부여 강화',when='홍루 미적중 및 체력 70% 미만',next=True)],
'턴 종료 때 패닉 상태에서 벗어났다면, 다음 턴 공격 위력 증가 획득 +1':[rule('start','공격 위력 증가',when='직전 턴 패닉 해제')],
'본인 체력이 최대가 아닐 때, 본인 스킬이 적중한 대상이 출혈을 보유 중이면, 상한 체력의 회복 +2% (턴당 2회, 소수점 내림)':[rule('hit','체력 회복',2,percent=True,turnLimit=2,when='체력 손실 및 대상 출혈')],
'전투에 첫 등장 시, 르누아르 우스티드 원단 획득 +5':[rule('entry','르누아르 우스티드 원단',5)],
'턴 시작 때, 10 + 본인 상한 체력의 (르누아르 우스티드 원단 수치)%만큼 보호막 획득':[rule('start','보호막',10),rule('start','보호막',percent=True,scale='르누아르 우스티드 원단',divisor=1,selfScale=True)],
'본인에게 있는 연기의 효과로 받는 피해량이 증가하지 않고 대신 가하는 피해량이 증가함':[rule('constant','연기 피해 전환')],
'연기를 얻을 때, 추가로 획득 +1':[rule('constant','추가 연기')],
'전투 중 가장 먼저 적중하는 코인의 피해량 +10%':[rule('constant','첫 적중 피해량',10)],
'스킬 사용 시 본인 속도가 대상보다 빠르면, 합 위력 +1':[rule('use','합 위력',faster=1)],
'스킬 사용시 대상 체력이 50%미만일 때, 스킬 위력 +1':[rule('use','최종 위력',cond='체력',op='<',threshold=50)],
'턴 시작 때, 자신을 제외한 다른 아군의 수만큼 축제의 열기를 획득 (상한 3)':[rule('start','축제의 열기',formula='다른 아군 최대 3명')],
'턴 종료 때, 이번 턴 사망한 아군의 수만큼 축제의 열기를 잃음':[rule('end','축제의 열기',-1,formula='이번 턴 사망 아군')],
'전 턴에 진동 폭발을 시켰다면, 다음 턴 공격 위력 증가 1, 피해량 증가 획득 +1':[rule('start',k,when='직전 턴 진동 폭발') for k in ('공격 위력 증가','피해량 증가')],
'흐트러진 적에게 피해량 +10%':[rule('use','피해량',10,percent=True,when='흐트러짐 대상')],
'전 턴에 적을 흐트러뜨렸다면, 다음 턴 합 승리 후 스킬 적중시 진동 부여 +2 (턴 당 2회)':[rule('winHit','진동',2,'target',when='직전 턴 흐트러짐 유발',turnLimit=2)],
'죽은 아군이 1명 이상이라면, 다음 턴부터 합 위력 증가 획득 +1':[rule('start','합 위력 증가',when='이전 턴까지 아군 사망')],
'참격 스킬의 최종 위력 +1':[rule('use','최종 위력',kindId=0)],
'대상보다 속도가 높다면, 합 위력 (속도 / 3)만큼 추가':[rule('use','합 위력',faster=1,scale='속도',selfScale=True,divisor=3)],
'체력이 30%이하일 때, 공격 종료 시 대상에게 다시 붙여진 저주 부적이 5이상이라면 다음 턴 마비 부여 +2':[rule('after','마비',2,'target',when='체력 30% 이하',cond='다시 붙여진 저주 부적',op='≥',threshold=5,next=True)],
'탄환을 소모하는 코인을 굴릴 때, 탄환이 없는 경우에도 해당 코인의 적중시 효과를 부여하지 않는 대신 공격이 취소되지 않음':[rule('constant','탄환 없이 공격')],
'스테이지 첫 등장 시 본인 생체 재료 횟수가 (전장에 있는 약지 소속 아군 수 x 2)만큼 증가 (상한 10)':[rule('entry','생체 재료',2,count=True,formula='약지 아군 최대 5명')],
'스킬 종료 시 해당 스킬로 체력 또는 보호막 피해를 입혔으면, 본인 생체 재료 횟수 +5':[rule('after','생체 재료',5,count=True,when='체력 또는 보호막 피해')],
'전투 중 누적으로 본인 생체 재료 횟수 10을 소모할 때마다 생체 재료를 획득 +1':[rule('constant','누적 생체 재료 소모',10)],
'전투 중 누적으로 본인 표류 관성 횟수를 10 소모할 때마다 표류 관성 위력 획득 +1':[rule('constant','누적 표류 관성 소모',10)],
'턴 종료시 본인 표류 관성 횟수만큼 다음 턴 보호막 획득':[rule('end','보호막',next=True,scale='표류 관성',scaleField='횟수',selfScale=True,divisor=1)],
'본인 표류 관성 위력이 2/3/≥ 5 → 기본 스킬 최종 위력 +1/+2/+3':[rule('use','최종 위력',cond='표류 관성',selfCond=True,op='≥',threshold=t,when='기본 공격') for t in (2,3,5)],
'정신력이 0에 고정됨':[rule('constant','정신력 고정')],
'턴 종료 때 패닉 상태라면 정신력이 0이됨':[rule('end','패닉 회복',when='패닉')],
'패닉 상태라면, 턴 종료 때 정신력이 0이 됨':[rule('end','패닉 회복',when='패닉')],
'이 캐릭터가 사망하면 모든 아군 정신력 -45':[rule('ownDeath','정신력 감소',45,'all')],
'이 캐릭터가 살아있는동안 모든 아군이 턴 시작 때 정신력 회복 +10':[rule('start','정신력 회복',10,'all')],
'아군이 사망할 때마다 이 캐릭터의 정신력 -15':[rule('death','정신력 감소',15)],
'아군이 죽었다면, 다음 턴 공격 위력 감소 획득 +1':[rule('death','공격 위력 감소',next=True,once='turn')],
'아군이 죽었다면, 다음 턴 취약 획득 +1':[rule('death','취약',next=True,once='turn')],
'전투 중 아군이 죽었다면, 다음 턴 속박 1, 공격 위력 증가 1, 피해량 증가 3을 획득':[rule('death',k,n,next=True) for k,n in [('속박',1),('공격 위력 증가',1),('피해량 증가',3)]],
'턴 시작 때 모든 아군의 정신력 회복 +3':[rule('start','정신력 회복',3,'all')],
'공격 스킬로 적 처치 시, 모든 적에게 정신력 10 피해':[rule('kill','정신력 감소',10,'enemies')],
'전체 체력의 10%만큼 남았을 경우 → 적중 시 정신력 피해 20을 입히고 다음 턴 창백한 소음 1을 부여한 뒤, 사망함':[rule('hit','최후의 소음',20,'target',when='빈사')],
'매 턴마다 자신을 제외한 살아있는 백화인 아군당 본인 공격 레벨과 방어 레벨이 2씩 증가한다':[rule('start',k,2,formula='백화 아군') for k in ('공격 레벨 증가','방어 레벨 증가')],
'아군이 아군에게 공격할 때, 정신력 3 피해':[rule('constant','아군 공격 정신력 피해',3)],
'전투 시작 시 체력이 가장 낮은 적이라면, 피해량 +10%':[rule('start','피해량 증가',when='최저 체력')],
'턴 종료 때 이번 턴 사망한 캐릭터가 있으면, 상한 체력의 회복 +5%':[rule('end','체력 회복',5,percent=True,when='사망자 존재')],
'턴 종료 때 백화 상태의 아군이 있을 때, 자신을 제외한 백화 상태 아군 수만큼 정신력 20이상의 모든 적 정신력 감소':[rule('end','정신력 감소',1,'enemies',formula='백화 아군',when='정신력 20 이상 적')],
'턴 시작 때, 무작위 적 1명의 상한 체력 5%만큼 고정 피해를 입힘':[rule('start','체력 감소',5,'randomEnemy',percent=True)],
'전투 중 피격당했을 때, 해당 턴동안 가하는 피해량 +10%':[rule('hurt','피해량 증가',once='turn')],
'대상이 홍루라면, 피해량 +10%':[rule('use','피해량',10,percent=True,when='홍루')],
'턴 종료시 생존한 청소부의 수만큼 정신력 회복':[rule('end','정신력 회복',formula='청소부')],
'턴동안 진행한 합만큼 얽혀온 저주 부적을 획득':[rule('afterClash','얽혀온 저주 부적')],
'옭아매인 저주 부적이 10이라면, 10만큼 흐트러짐 손상. 전부 소멸':[rule('end','저주 부적 소멸',10)],
'얽혀온 저주 부적이 10이라면, 10만큼 흐트러짐 손상. 전부 소멸':[rule('end','저주 부적 소멸',10)],
'턴 시작 때 T사의 시간 대여가 없을 때, 본인 진동 횟수 +5':[rule('start','진동',5,count=True,when='시간 대여 없음')],
'스테이지 시작 시, T사의 시간 대여 횟수 +4':[rule('entry','T사의 시간 대여',4,count=True)],
'자신을 제외한 살아있는 아군당 본인 공격 레벨이 +1':[rule('start','공격 레벨 증가',formula='다른 아군')],
'자신을 제외한 살아있는 아군당 본인 방어 레벨이 +1':[rule('start','방어 레벨 증가',formula='다른 아군')],
'턴 시작 때 (자신을 제외한 살아있는 아군 수 x 3) 만큼 정신력을 회복한다':[rule('start','정신력 회복',3,formula='다른 아군')],
'합 패배시, 대상 정신력 3 피해':[rule('lose','정신력 감소',3,'target')],
'공격 스킬로 적을 흐트러짐 혹은 처치 시, 본인 체력 회복 +50 (본체, 부위 둘 다 회복)':[rule('breakOrKill','체력 회복',50)],
'본인 공격으로 흐트러짐 상태를 만들었다면, 다음 턴 피해량 증가 획득 +3':[rule('breakHit','피해량 증가',3,next=True)],
'체력이 < 25% → 전체 체력의 40%까지 회복 (상한 1회)':[rule('hurt','응급 회복',40,percent=True,when='체력 25% 미만',once='battle')],
'턴 시작 때 본인 잃은 체력 10%당, 정신력 회복 +3 (상한 15)':[rule('start','정신력 회복',3,scale='잃은 체력',selfScale=True,divisor=10,cap=15)],
'턴동안 앞면 적중한 코인 수만큼 공진을 획득. (상한 10)':[rule('head','공진',turnLimit=10)],
'본인 잃은 체력 1%당 스킬 피해량 +1%':[rule('use','피해량',scale='잃은 체력',selfScale=True,divisor=1,percent=True)],
'본인 공격 적중시, 대상 잃은 체력 1%당 가하는 피해량 -1%':[rule('use','피해량',-1,scale='잃은 체력',divisor=1,percent=True)],
'본인에게 광신이 있을 때 피해량 +50%':[rule('use','피해량',50,when='광신 보유',percent=True)],
'전투 시작 시 자신이 3개 이상의 스킬의 타겟이 되었다면, 보호 3을 획득':[rule('start','보호',3,when='3회 이상 대상')],
'전투 시작 시 상한 공명이 ≥ 3 → 호흡 획득 +3':[rule('start','호흡',3,when='최대 공명 3 이상')],
'전투 시작 시 호흡 횟수 1 마다 보호막을 획득 +2 (상한 20)':[rule('start','보호막',2,scale='호흡',scaleField='횟수',selfScale=True,divisor=1,cap=20)],
'스킬의 3번째 코인부터 적중 시 화상 부여 +1':[rule('hit','화상',1,'target',when='3코인부터')],
'자신보다 속도가 느린 적에게 공격 적중 시 대상 파열 횟수 +1':[rule('hit','파열',1,'target',faster=1,count=True)],
'전투 시작 시 이번 턴 충전 횟수 (우울 공명 수/3)만큼 증가':[rule('start','충전',count=True,resScale=4,divisor=3)],
'다음 턴 신속을 (분노 공명 수/3)만큼 획득':[rule('end','신속',next=True,resScale=0,divisor=3)],
'공격 종료 시 대상이 사망했으면 호흡 횟수 +2 (턴 당 상한 2회)':[rule('kill','호흡',2,count=True,turnLimit=2)],
'턴 시작 때 이전 턴에 피해를 받지 않았으면, 본인 충전 횟수 +4':[rule('start','충전',4,count=True,when='이전 턴 무피해')],
'스킬의 효과로 소모하는 충전 횟수의 값 -2':[rule('constant','충전 소모 할인',2)],
'본인에게 충전이 있을 때 충전 횟수 1 당 피해량 +2%':[rule('use','피해량',2,scale='충전',scaleField='횟수',selfScale=True,divisor=1,percent=True)],
'적 처치 시 해당 턴의 (질투 완전 공명 수/2)만큼 충전 횟수 증가':[rule('kill','충전',count=True,resScale=6,divisor=2,absolute=True)],
'합 승리 시 대상에게 (분노 완전 공명 수/2)만큼 화상 부여 (스킬당 1회)':[rule('win','화상',1,'target',resScale=0,divisor=2,absolute=True)],
'자신이 적에게 스킬을 사용하여 진동 폭발 부여 시, 다음 턴 신속 획득 +1 (턴 당 상한 4회, E.G.O 스킬 포함)':[rule('burst','신속',next=True,turnLimit=4)],
'화상이 부여된 적에게 공격 적중 시 무작위 적 3 명에게 화상 부여 +1':[rule('hit','화상',1,'randomEnemy',n=3,when='대상 화상')],
'공격, 반격 스킬로 적 처치 시 처치한 스킬의 E.G.O 자원을 5개 획득':[rule('kill','죄악 자원',5)],
'뒷면 적중 시 대상이 적이면 → 화상 부여 +1':[rule('tail','화상',1,'target',when='적 대상')],
'본인에게 부여된 부정적 효과 1개당 피해량 +10% (상한 50%)':[rule('use','피해량',10,scale='부정 효과',selfScale=True,divisor=1,cap=50,percent=True)],
'정신력 회복 효율 +1, 정신력 감소 효율 -1':[rule('constant','정신력 보정')],
'이번 턴 참격 피해량 +10%':[rule('start','참격 피해량 증가')],
'출혈이 부여된 적 공격 시 피해량 +10 %':[rule('use','피해량',10,when='대상 출혈',percent=True)],
'대상이 자신보다 상한 체력이 높으면 피해량 +10%':[rule('use','피해량',10,when='더 높은 최대 체력',percent=True)],
'상대의 약점이나 취약 속성으로 공격할 때 피해량 +10%':[rule('use','피해량',10,when='약점',percent=True)],
'이번 턴 공격으로 피해를 받으면 피해량 +10%':[rule('hurt','피해량 증가',once='turn')],
'본인 체력이 50%미만일 때 스킬 효과로 얻는 호흡 +1':[rule('constant','저체력 호흡')],
'전투 시작시 편성 순서가 가장 빠른 아군 인격 1명의 호흡 횟수 +2':[rule('start','호흡',2,'ally',n=1,count=True)],
'진동이 있는 대상에게 부여하는 파열 +1':[rule('constant','진동 대상 파열')],
'체력이 < 25% → 합 승리 시 5%만큼 체력 회복':[rule('win','체력 회복',5,percent=True,when='체력 25% 미만')],
'공격 스킬이 출혈을 부여할 때, 부여하는 출혈 수치 +1':[rule('inflict','출혈',1,'target')],
'전투 중 누적으로 본인 보존 횟수를 10 소모할 때마다 보존 위력 획득 +1':[rule('constant','누적 보존 소모',10)],
'전투 중 누적으로 본인 맥동 횟수를 10 소모할 때마다 맥동 획득 +1':[rule('constant','누적 맥동 소모',10)],
}

def extra_passive(raw):
    line=re.sub(r'\s+',' ',raw.strip(' \n.-•')).replace('−','-')
    if line in FIXED:return FIXED[line]
    if line.startswith('턴 시작 때 태너리 규칙 위반이 3인'):return [rule('constant','태너리 규칙')]
    if line.startswith('턴 종료 때 탄환 - 죄수가 6개 미만'):return [rule('end','인력 충원')]
    if line.startswith('인력 충원으로 얻은 탄환 - 죄수'):return [rule('constant','충원 회복',int(re.search(r'상한 체력의 (\d+)',line)[1]),percent=True)]
    if line.startswith('충전 횟수를 획득할 때, 대신 깊은 눈물'):return [rule('constant','충전 전환')]
    if line.startswith('전투에 첫 등장 시') and '얽힘' in line:return [rule('constant','거미집 얽힘')]
    if line.startswith('보유한 가속탄이 ≥ 1'):return [rule('constant','가속탄 강화')]
    if line.startswith('사수의 파이프') or line.startswith('메인 공격 대상 방어 레벨이 4 이상 감소된'):return [rule('attack','호흡',scale='화상',divisor=1,cap=20,when='방어 레벨 감소 4 이상')]
    if '모든 캐릭터가 받은 출혈 피해만큼 혈찬이 증가' in line:return [rule('constant','혈찬 축적')]
    if line.startswith('아군 또는 적에 혈귀가 있는 경우') and '혈찬이 30만큼 증가' in line:return [rule('constant','사망 시 혈찬',30)]
    if line.startswith('상시 적용') and any(k in line for k in ['탄환 - 죄수','탄환 - 고독','호표탄']):
        k=next(k for k in ['탄환 - 죄수','탄환 - 고독','호표탄'] if k in line)
        return [rule('entry',k,12 if k=='호표탄' else 6)]
    if '자신을 포함해 전투에 참여한 아군 흑운회' in line:return [rule('start','흑운도',when='흑운회 2명 이상')]
    if line.startswith('갈증 이 있는 경우 전부 소모'):return [rule('constant','갈증 회복량',10,percent=True)]
    if line.startswith('합 승리 시 호흡 횟수 +1'):return [rule('win','호흡',count=True)]
    if line.startswith('핏빛 가위날이 ≥') and '가위의 날이 강화' in line:
        return [rule('constant','강화 가위날',int(re.search(r'\d+',line)[0]))]
    m=re.fullmatch(r'(색욕|오만|관통|타격|참격) 속성(?:인)? 스킬로 (크리티컬|앞면) 적중 시 (?:대상에게 )?([가-힣]+) (부여 |횟수 )?\+(\d+) \(턴 당 상한 (\d+)회\)',line)
    if m:
        a,face,key,what,n,limit=m.groups()
        props={'kindId':KINDS.index(a)}if a in KINDS else {'sinId':SINS.index(a)}
        return [rule('head' if face=='앞면' else 'critical',key,int(n),'target' if what=='부여 ' else 'self',count=what=='횟수 ',turnLimit=int(limit),**props)]
    m=re.match(r'(상한 체력|정신력|속도|현재 체력|체력|진동 횟수)(?:이|가) 가장 (높은|빠른|느린|낮은) 아군 1명[의이]? ',line)
    dst={}
    if m:
        line=line[m.end():]
        dst=dict(sort={'상한 체력':'max','속도':'speed','정신력':'sp','현재 체력':'health','체력':'hp','진동 횟수':'tremor'}[m[1]],high=m[2] in ('높은','빠른'),n=1)
    def give(at,k,n,**kw):return [rule(at,k,n,'ally' if dst else 'self',**dst,**kw)]
    if line=='2명 이상을 공격할 때 피해량 +30%' or line=='2명 이상을 공격할 때 피해량 +10%':
        return give('use','피해량',30 if '30%' in line else 10,percent=True,when='광역')
    if not dst:return []
    m=re.fullmatch(r'(참격|타격|관통) (?:기본 )?스킬의? 피해량 \+(\d+)%',line)
    if m:return give('use','피해량',int(m[2]),percent=True,kindId=KINDS.index(m[1]))
    m=re.fullmatch(r'(?:스킬(?:의)? 효과로 )?(화상|출혈|파열|진동|못|호흡|충전)( 횟수)? (?:부여 값 |얻는 값 )?\+1',line.replace('얻는 호흡','호흡').replace('얻는 진동','진동'))
    if m:return give('constant',('획득 보너스 ' if m[2] else '부여 보너스 ')+m[1],1)
    if line=='합 진행 시 합 위력 +1':return give('clash','합 위력',1)
    if line=='진동이 있는 대상에게 부여하는 파열 +1':return give('constant','진동 대상 파열',1)
    if line=='진동 폭발 발동 시 파열 부여 +2':return [rule('burst','파열',2,'target',**dst)]
    if line=='진동 폭발로 입히는 흐트러짐 피해량 +20%':return give('constant','진동 폭발 강화',20,percent=True)
    if line=='회피 성공 시 다음 턴 신속 1을 획득 (상한 5회)':return give('evade','신속',1,turnLimit=5,next=True)
    if line=='공격 스킬로 받는 피해량 -10%':return give('start','보호',1)
    if line=='앞면이 나온 코인의 피해량 +20%':return give('constant','앞면 피해량',20,percent=True)
    if line=='3번째 코인 이후부터 피해량 +30%':return give('constant','후반 코인 피해량',30,percent=True)
    m=re.fullmatch(r'(수비|반격|가드|회피) 스킬의 최종 위력 \+(\d+)',line)
    if m:return give('use','최종 위력',int(m[2]),when=m[1])
    for prefix,when in [('첫번째 스킬의','첫 스킬'),('마지막 스킬의','마지막 스킬')]:
        if line.startswith(prefix):return give('use','최종 위력',1,when=when)
    for phrase,when in [('체력이 25% 미만인','대상 체력 25% 미만'),('정신력이 0 미만인','대상 정신력 음수'),('자신보다 정신력이 낮은','더 낮은 정신력'),('흐트러짐 상태인','흐트러짐 대상')]:
        if line.startswith(phrase):return give('use','피해량',30 if '30%'in line else 10,percent=True,when=when)
    m=re.match(r'(진동|파열) 위력, 횟수를 부여하는 스킬의 합 위력 \+1',line)
    if m:return give('use','합 위력',1,when=m[1]+' 스킬')
    return []
