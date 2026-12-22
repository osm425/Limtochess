"""Compile workbook lines to data-only battle rules. Unknown conditions must never run unconditionally."""
from collections import Counter
import re
from keyword_passives import contextual,effect
from passive_rules import PASSIVE_LINES
from compound_passives import COMPOUND
from traits import extra_skill,extra_passive,UNIQUE,AMMO

rules=[]
index={}
skipped=Counter()
origins={}
compiled_count=Counter()
TIER='ⅠⅡⅢⅣ'
SIN=['분노','색욕','나태','탐식','우울','오만','질투']
CORE='화상 출혈 진동 파열 침잠 호흡 충전'.split()
NAMES=['사색 차원','발각[發角]','검흔[잔상]','사랑/증오','재봉 대상','원호 방어','지식 단련','뇌진탕','약점 분석','악당 표식','강렬한 색채','크리티컬 피해량 증가']+UNIQUE+['효과수','약속된 못','위력 증가','위력 감소','진동 동화','찢긴 상처','작은 카르밀라','찢긴 색채 [루주]','버.표','얽혀온 저주 부적','지령의 가호','탐구한 지식','축제의 열기','딜리버리 캐리어 - 로쟈','딜리버리 캐리어 - 싱클레어']+CORE+('마비 신속 속박 보호 취약 마이너스코인강화 못 N사의못 부적 저주 도발치 침식 연기 주시 시선 관통상 경직 쇠약 분노 앙심 갈증 광전 탄환 맥동 보존 가시 중독 얽힘 결의 표식 홍매화 참회 적안 혈찬 상처 고양 진동폭발').split()
NAMES+='공격 위력 증가|공격 위력 감소|수비 위력 증가|수비 위력 감소|방어 위력 증가|방어 위력 감소|합 위력 증가|합 위력 감소|공격 레벨 증가|공격 레벨 감소|방어 레벨 증가|방어 레벨 감소|피해량 증가|피해량 감소|최종 위력 증가|최종 위력 감소|플러스 코인 강화|플러스 코인 약화|마이너스 코인 강화|마이너스 코인 약화|체력 회복 감소|정신력 회복 감소|체력 회복|정신력 회복|정신력 감소|체력 감소|보호막|흐트러짐 손상|흐트러짐 회복|흑염|어두운 불꽃|나비|차원 균열|장미 쐐기|침잠쇄도|저택의 메아리|핏빛 가위날|혈염|생체 재료|경화 혈액|깊은 눈물|창백한 소음|찢어진 추억|N사의 못|시간 유예|시간 대여|마탄|자기 충전|전장 파악|올가미|끈질김|진동 폭발|기본 위력|최종 위력|합 위력|코인값|피해량|크리티컬 피해량|추가 피해|공격 가중치|가중치'.split('|')
NAMES+=[a+' '+k for a in SIN+['참격','관통','타격'] for k in ['위력 증가','위력 감소','피해량 증가','피해량 감소','취약','보호']]
GOOD=('호흡','충전','보존','맥동','보호','신속','보호막','체력 회복','정신력 회복','도발치','탄환','경화 혈액','참회','적안','마탄','생체 재료')
NUMBERS=('기본 위력','최종 위력','합 위력','코인값','피해량','크리티컬 피해량','추가 피해','공격 가중치','가중치')
def tiers(s):
    values=[TIER.index(c)+1 for c in s if c in TIER]
    return range(min(values),max(values)+1) if values else range(1,5)

def key(s):
    return {'위력 증가':'최종 위력 증가','위력 감소':'최종 위력 감소','더하기 코인 강화':'플러스 코인 강화','더하기 코인 약화':'플러스 코인 약화','N사의 못':'못','N사의못':'못','방어 위력 증가':'수비 위력 증가','방어 위력 감소':'수비 위력 감소','진동폭발':'진동 폭발','어두운 불꽃':'흑염','가중치':'공격 가중치'}.get(s,s)

def number(s):
    return int(re.search(r'\d+',s).group())

TRIGGERS={
 '스킬 종료':'after','사용':'use','사용 시':'use','전투 시작':'start','코인 시작':'coin','공격 시작 전':'attack',
 '합 시작':'clash','합 진행':'clash','합 승리':'win','합 패배':'lose','합 종료':'afterClash',
 '적중':'hit','앞면 적중':'head','뒷면 적중':'tail','합 승리 후 적중':'winHit',
 '파괴되지 않고 적중':'hit','크리티컬 적중':'critical','크리티컬':'critical',
 '공격 종료':'after','이 코인 공격 종료':'hit','앞면 공격 종료':'head','뒷면 공격 종료':'tail',
 '피격':'hurt','적 처치':'kill','회피 성공':'evade','수비 시작':'use','턴 시작':'start','턴 종료':'end',
 '공격 전':'attack','공격 시작':'attack','앞면':'head','뒷면':'tail','방어 성공':'block'}
PASSIVE_EVENTS=[
 (r'다른 아군이 사망|아군이 사망|아군 사망','death'),(r'적 처치|적을 처치','kill'),
 (r'합 승리|합에서 승리','win'),(r'합 패배|합에서 패배','lose'),(r'합 진행|합 시작','clash'),
 (r'크리티컬 적중|크리티컬 발생','critical'),(r'앞면 적중','head'),(r'뒷면 적중','tail'),
 (r'진동 폭발 시','burst'),(r'피격|공격을 받','hurt'),(r'적중|타격 시','hit'),
 (r'턴 종료','end'),(r'공격 종료','after'),(r'스킬 사용','use'),(r'전투 시작|턴 시작|매 턴','start')]

def named(s):
    # Only literal names. Never promote the tail of a conditional sentence to a status.
    if s in ('체력의','추가','바늘이'):return False
    if re.fullmatch(r'[가-힣A-Za-z]+(?:【[가-힣一-龥]+】)?',s):
        return not re.search(r'마다|대신|추가로|본인|대상|획득|부여|적중|스킬|무작위|만큼|^공격$|^관통$|^타격$|^참격$|^최종$|^기본$|^합$|^피격$|했으면|때문',s)
    return bool(re.fullmatch(r'(?:[가-힣A-Za-z]+ - [가-힣A-Za-z ]+|[가-힣]+ 내성 약화|[가-힣]+ 취약|[가-힣]+ 보호|[가-힣]+ 피해량 증가|[가-힣]+ 피해량 감소)',s)) or s in (
        'K사 앰플','LCA 균열탄','T사의 시간 대여','검은 날개','경멸의 시선','경청 형벌','경청의 시간','경혈 갑주','고전압 외피',
        '과감한 터치','구름 장벽','깊은 들숨','끊임없는 허기','눈물로 벼려낸 검','다가오는 파탄','다시 붙여진 저주 부적','닳아버린 긍지','닳아버린 마음',
        '두 가위','라만차 퍼레이드','르누아르 개버딘 원단 코트','르누아르 우스티드 원단','마름질 표식','맞물리는 시간','매지컬 아르카나','목표 조준',
        '미끼 요정','방어 태세','방출 전류','뱀 독','보존 신역','분홍 리본','불꽃나비의 관','붉은 요람','붕괴 앰플','충전 역장','푸른 모래',
        '칼집 속 사람','태너리 규칙 위반','표류 관성','피로 물든 손','피어나는 가시','한 모금','황금 비법 소스','축제의 열기','깨어진 세계')

def keyword_skill(s,r):
    """Rules where the sentence has a shared object, or a non-literal amount."""
    def give(k,amount=1,to='self',**args):
        return dict(r,key=k,to=to,amount=amount,**args)
    m=re.fullmatch(r'이번 턴 동안 적에게 피격 시, 다음 턴 대상에게 진동 부여 \+(\d+) \(턴 당 (\d+)회\)',s)
    if m:return [dict(give('진동',int(m[1]),'target',next=True,turnLimit=int(m[2])),at='hurt',formula='이번 턴 피격')]
    m=re.fullmatch(r'시간 대여 상태가 아니면, 턴 종료 시 시간 대여 획득 \+(\d+) \(턴 당 1회\)',s)
    if m:return [give('T사의 시간 대여',int(m[1]),when='시간 대여 없음',formula='턴 끝에 지급',once='turn')]
    m=re.fullmatch(r'보호막이 있는 동안 피격 시, 피격 횟수만큼 대상에게 진동 부여 \+(\d+) \(턴 당 (\d+)회 발동\)',s)
    if m:return [dict(give('진동',int(m[1]),'target',when='보호막 피격',formula='피격 횟수',turnLimit=int(m[2])),at='hurt')]
    if s=='본인에게 새단장이 없으면, 본인 체력을 상한 체력의 20%만큼 소모하고 다음 턴 이 슬롯의 도발치 +10 (턴당 1회)':
        return [give('체력 감소',20,percent=True,cond='새단장',selfCond=True,threshold=0,once='turn'),
                give('도발치',10,next=True,cond='새단장',selfCond=True,threshold=0,once='turn')]
    if s=='우제트의 눈 [선봉]이 있으면, 보호 획득 +1 (턴당 1회)':
        return [give('보호',cond='우제트의 눈 [선봉]',selfCond=True,op='≥',threshold=1,once='turn')]
    if s=='램프를 8이 되도록 얻고, 얻은 수치 1당 상한 체력의 1%만큼 체력 피해 입음 (이 효과로 체력이 1 미만이 되지 않음)':
        return [give('램프',8,formula='램프 보충')]
    if s=='자신을 포함한 색욕 스킬을 장착한 모든 아군 인격에게 충전 횟수 부여 +2 (턴당 1회)':
        return [give('충전',2,'lust',count=True,once='turn')]
    if s=='아군 흑수 인격 (상한 공명 수)명에게 참격 위력 증가 부여 +1 (턴 당 1회)':
        return [give('참격 위력 증가',1,'heishou',once='turn')]
    if s=='대기 인원이 없으면, 현재 체력 비율이 가장 낮은 아군 흑수 1명에게 공격 위력 증가 부여 +2 (턴 당 1회)':
        return [give('공격 위력 증가',2,'heishou',once='turn',sort='hp',n=1)]
    if s=='이 스킬을 사용하는 동안 피격 시, 오트쿠튀르::르루주 붉은 신 싱클레어의 끊임없는 허기 +2':
        return [dict(give('끊임없는 허기',2,'rouge'),at='hurt')]
    if s=='전투 종료 이번 턴 스킬 효과로 전장 파악을 얻지 못했으면, 전장 파악 획득 +1 (턴당 1회)':
        return [dict(give('전장 파악',when='전장 파악 미획득',once='turn'),at='end')]
    if s=='다음 턴 처음으로 스킬로 부여하는 파열 +1 (턴 당 상한 증가량 : 3)':
        return [give('첫 파열 부여 강화',next=True,turnLimit=3)]
    m=re.fullmatch(r'자신을 제외한 속도가 가장 낮은 아군 \(본인 속박 / (\d+)\)명에게 다음 턴 신속 부여 \+1 \(턴당 1회\. 소수부 절사\)',s)
    if m:return [give('신속',1,'ally',other=True,sort='speed',formula='속박별 아군 수',divisor=int(m[1]),next=True,once='turn')]
    if s=='해금 - II 미만이면, 다음 효과 발동 (전투당 1회)':
        return [give('해금 - II',when='해금 II 미만',once='battle',formula='지령 해금')]
    if s=='해금이 < 3 다음 효과 발동 (턴당 1회)':
        return [give('해금 단계',when='강제 해금',once='turn',formula='지령 해금')]
    if s.startswith('본인에게 폭주가 없고 본인 맥동 횟수가 < 15 상한 체력의 (15 - 현재 맥동 횟수)%'):
        return [give('맥동',15,count=True,once='turn',formula='맥동 보충')]
    if s.startswith('본인 충전 횟수가 < 7 상한 체력의 (부족한 충전 횟수)%'):
        return [give('충전',7,count=True,formula='충전 보충')]
    if s.startswith('본인 충전 횟수가 15를 초과하면, 초과하는 충전 횟수를 상한 10 소모'):
        return [give('신속',1,next=True,formula='초과 충전')]
    m=re.fullmatch(r'\(충전 *\+ *(\d+)\)만큼 본인 충전 횟수 증가 \(상한 (\d+)\)',s)
    if m:return [give('충전',int(m[1]),count=True,cap=int(m[2]),formula='충전 비례 횟수')]
    m=re.fullmatch(r'\(대상 파열 / 5\) \+ (\d+) 만큼 호흡 획득 \(상한 6\. 소수부 절사\)',s)
    if m:return [give('호흡',int(m[1]),cap=6,formula='파열 비례 호흡')]
    m=re.fullmatch(r'본인 진동 횟수를 전부 소모하여, 소모한 값만큼 진동 부여\. \(상한 (\d+)\)',s)
    if m:return [give('진동',1,'target',cap=int(m[1]),formula='진동 횟수 이전')]
    m=re.fullmatch(r'\(본인 진동 횟수/2\)만큼 진동 부여 \(상한 (\d+)\)',s)
    if m:return [give('진동',1,'target',scale='진동',scaleField='횟수',selfScale=True,divisor=2,cap=int(m[1]))]
    m=re.fullmatch(r'충전 횟수가 5 이상 < 10 - 침잠 획득 \+(\d+), (충전 횟수 10으로 증가|본인 충전 횟수 \+5)',s)
    if m:
        condition={'when':'충전 횟수 5~9'}
        return [give('침잠',int(m[1]),**condition),give('충전',5,count=True,**condition)] if m[2].startswith('본인') else [
            give('침잠',int(m[1]),**condition),give('충전',10,count=True,formula='부족한 충전',**condition)]
    if s.startswith('충전 횟수가 5 이상 < 10 상한 체력의 2 x (10 - 현재 충전 횟수)%'):
        return [give('충전',10,count=True,formula='체력 소모 충전',when='충전 횟수 5~9')]
    m=re.fullmatch(r'(?:이 )?스킬 사용 *시 충전 횟수를 (\d+) 소모하였으면, (파열|차원 균열) 부여 \+(\d+)',s)
    if m:return [give(m[2],int(m[3]),'target',spent='충전',minSpent=int(m[1]))]
    m=re.fullmatch(r'자신과 자신을 제외한 충전 횟수가 가장 적은 르누아르 소속 아군 인격 1명의 충전 횟수 \+(\d+) \(턴당 1회\)',s)
    if m:return [give('충전',int(m[1]),'pair',count=True,sort='renoirCharge',other=True,once='turn')]
    if s=='본인 충전 횟수가 ≥ 5 다음 턴 충전 횟수 5 당 충전 역장 1을 획득 (상한 4)':
        return [give('충전 역장',next=True,scale='충전',scaleField='횟수',selfScale=True,divisor=5,cap=4)]
    if s.startswith('본인 충전 횟수가 ≥ 10 충전 횟수를 전부 소모하여 자신을 포함하여 현재 체력 비율이 낮은 아군 2명에게'):
        return [give('충전 역장',1,'pair',other=True,sort='hp',cond='충전',field='횟수',selfCond=True,op='≥',threshold=10,formula='충전 역장 변환')]
    if s.startswith('파열 1 부여대상에게 주살'):return [give('파열',1,'target')]
    if s=='대상에게 결투 고조가 있으면, 진동 횟수 +1':
        return [give('진동',1,'target',count=True,cond='결투 고조',op='≥',threshold=1)]
    if s=='중지식 강화 문신이 있으면, 출혈 횟수 +1':
        return [give('출혈',1,'target',count=True,cond='중지식 강화 문신',selfCond=True,op='≥',threshold=1)]
    if s=='대상 화상 횟수가 ≥ 6 화상이 없거나 화상 횟수가 가장 낮은 적 2명에게 화상 부여 +3':
        return [give('화상',3,'lowestBurn',n=2,sort='burnCount',cond='화상',field='횟수',op='≥',threshold=6,mainOnly=True)]
    m=re.fullmatch(r'대상에게 출혈 이 5 이상 있으면, 화상 부여 \+(\d+)',s)
    if m:return [give('화상',int(m[1]),'target',cond='출혈',op='≥',threshold=5)]
    m=re.fullmatch(r'대상에게 진동 - 작열이 10 이상 있으면, 대상 화상 횟수 \+(\d+)',s)
    if m:return [give('화상',int(m[1]),'target',count=True,when='작열 진동 10 이상')]
    m=re.fullmatch(r'출혈 (\d+) 부여- 첫번째 코인에서 아군을 처치했으면, 대신하여 출혈 부여 \+(\d+), 출혈 횟수 \+(\d+)',s)
    if m:return [give('출혈',int(m[1]),'target',when='첫 코인 아군 처치 없음'),
                 give('출혈',int(m[2]),'target',when='첫 코인 아군 처치'),give('출혈',int(m[3]),'target',count=True,when='첫 코인 아군 처치')]
    if s.startswith('본인 호흡 횟수 소모 -10. 소모한 호흡 횟수만큼 호흡을 획득'):
        return [give('호흡',10,formula='결투 호흡' if '결투 선포' in s else '횟수 소모 호흡')]
    if s.startswith('대상이 흐트러졌거나 사망했으면, 부정적인 효과를 가장 적게 보유한 적 '):
        return [give('무작위 상태',2,'fewestDebuffs',n=2 if '2명에게' in s else 1,when='흐트러짐 또는 사망',randomStatus=True)]
    if s.startswith('적이 흐트러짐 상태가 되거나 사망하면, 정신력이 가장 낮은 아군 1 +') and '호흡 2 호흡 횟수 부여 +4' in s:
        selection=dict(sort='sp',when='흐트러짐 또는 사망',formula='공명별 지원')
        return [give('호흡',2,'ally',**selection),give('호흡',4,'ally',count=True,**selection),give('정신력 회복',10,'ally',**selection)]
    m=re.fullmatch(r'12구산 연료를 15 소모하여, 화상 횟수 \+(\d+)',s)
    if m:return [give('화상',int(m[1]),'target',count=True,formula='연료 15 소모')]
    m=re.fullmatch(r'12구산 연료를 10 소모하여, 화상 (위력|횟수)[이가] 가장 낮은 적 (\d+)명에게 화상 (부여|횟수) \+(\d+)',s)
    if m:return [give('화상',int(m[4]),'lowestBurn',n=int(m[2]),count=m[3]=='횟수',
                     sort='burnCount' if m[1]=='횟수' else 'burnPower',formula='연료 10 소모')]
    m=re.fullmatch(r'12구산 연료를 소모했으면, 화상 부여 \+(\d+), 화상 횟수 \+1',s)
    if m:return [give('화상',int(m[1]),'target',spent='fuel'),give('화상',1,'target',count=True,spent='fuel')]
    if s.startswith('본인 검이 1단계 봉인 해제') and '기본으로 부여하는 출혈만큼 화상 부여' in s:
        return [give('출혈의 화상 전환',2 if '2단계' in s else 1,when='검 봉인 해제')]
    if s.startswith('본인에게 열선이 있으면,') and '출혈 만큼 화상 부여' in s:
        return [give('출혈의 화상 전환',4 if '2, 4 코인' in s else 2,cond='열선',selfCond=True,op='≥',threshold=1)]
    m=re.fullmatch(r'이 스킬에서 부여하는 파열 (위력|횟수) \+(\d+)',s)
    if m and r['at']=='lose':return [give('파열 '+m[1]+' 부여 강화',int(m[2]))]
    if s=='속도가 ≥ 7 이 스킬에서 증가시키는 출혈 횟수 +1':
        return [give('출혈 횟수 부여 강화',cond='속도',op='≥',threshold=7,selfCond=True)]
    if s=='대상에게 시선이 있으면, 이 스킬에서 부여하는 출혈, 진동 위력 +2':
        return [give(k+' 위력 부여 강화',2,cond='시선',op='≥',threshold=1) for k in ('출혈','진동')]
    if s=='이 스킬에서 부여하는 출혈, 마비 1 추가 부여':
        return [dict(give(k+' 위력 부여 강화'),at='use') for k in ('출혈','마비')]
    if s=='마지막 코인의 효과 부여 값 + 1':return [give('마지막 코인 부여 증가',1,'target')]
    if s=='자신이 보유한 실이 없으면, 욕망의 붉은 실 획득':return [give('욕망의 붉은 실',when='실 없음')]
    if s=='공격이 적중한 모든 대상에게 뱀 독 부여 +2':return [give('뱀 독',2,'landed')]
    if s=='충전 횟수를 소모했으면, 방어 레벨 감소 부여 +2':return [give('방어 레벨 감소',2,'target',spent='충전')]
    if s=='진동 2 부여연 : 쐐기 사무소 해결사 싱클레어':return [give('진동',2,'target')]
    if s=='시간 대여 상태면, 시간 유예 부여 +2' or s=='자신이 시간 대여 상태면, 시간 유예 부여 +2':
        return [give('시간 유예',2,'target',cond='T사의 시간 대여',selfCond=True,op='≥',threshold=1)]
    if s=='대상이 흐트러짐 상태면, 침잠 횟수 +3':return [give('침잠',3,'target',count=True,when='흐트러짐 대상')]
    if s=='본인에게 탐구한 지식만큼 지식 단련 부여':return [give('지식 단련',scale='탐구한 지식',selfScale=True,divisor=1)]
    if s=='불꽃나비의 관이 ≥ 10 - 화상 횟수 +1':return [give('화상',1,'target',count=True,cond='불꽃나비의 관',selfCond=True,op='≥',threshold=10)]
    if s=='적안이 ≥ 7 다음 턴 신속 획득 +1 (턴 당 2회)':
        return [give('신속',1,next=True,turnLimit=2,cond='적안',selfCond=True,op='≥',threshold=7)]
    m=re.fullmatch(r'대상 \(출혈/(\d+)\)만큼 적안 획득 \(상한 (\d+)\)',s)
    if m:return [give('적안',scale='출혈',divisor=int(m[1]),cap=int(m[2]))]
    if s=='보유 중인 적안과 참회를 전부 소모':return [give('적안',-99),give('참회',-99)]
    if s=='(소모한 적안-15)만큼 출혈 부여 (상한 5)':return [give('출혈',1,'target',formula='초과 적안')]
    if s=='정신력이 15 감소하고 다음 턴 하얗게 태워버렸군 획득':
        return [give('정신력 감소',15),give('하얗게 태워버렸군',next=True)]
    if s in ('듀라한이 있으면 제거함','듀라한 제거'):return [give('듀라한',-99)]
    if s=='본인 예지안 -4':return [give('예지안',-4)]
    if s=='본인 예지안 -2':return [give('예지안',-2)]
    if s=='본인 예지안 수치 2당, 코인값 +1 (상한 4)':
        return [give('코인값',scale='예지안',selfScale=True,divisor=2,cap=4)]
    if s=='10을 초과하는 예지안 수치 2당, 기본 위력 +1 (상한 4)':
        return [give('기본 위력',formula='초과 예지안')]
    if s=='해금이 없으면, 해금 - I 획득 (턴당 1회)':return [give('해금 - I',when='해금 없음',once='turn')]
    if s=='본인에게 저격 자세가 있고, 이번 턴 공격 스킬을 사용하지 않았으면, 다음 턴 목표 조준 획득 +1 (턴당 1회)':
        return [give('목표 조준',when='조준 유지',once='turn',next=True)]
    m=re.fullmatch(r'본인에게 저격 자세가 있으면, 해당 턴 동안 \((\d+) / 목표 조준 수치\)만큼 보호막을 획득 \(턴당 1회\)',s)
    if m:return [give('보호막',int(m[1]),cond='저격 자세',selfCond=True,op='≥',threshold=1,once='turn',formula='조준 보호막')]
    if s.startswith('본인에게 저격 자세가 없고, 화살 - 시가 ≥ 1'):
        return [give(k,when='저격 준비',once='turn',next=True) for k in ('저격 자세','목표 조준')]
    if s=='목표 조준 1당 호흡 획득 +5':return [give('호흡',5,scale='목표 조준',selfScale=True,divisor=1)]
    if s=='박힌 화살 부여 +1, 부여 성공 시 화살 - 시 -1':
        return [give('박힌 화살',1,'target',cond='화살 - 시',selfCond=True,op='≥',threshold=1),give('화살 - 시',-1,mainOnly=True)]
    m=re.fullmatch(r'출혈 (횟수|부여) \+1\. 대상이 보유한 부정적인 효과가 (\d+)개 이상이면, 추가 (?:부여 )?\+2',s)
    if m:return [give('출혈',1,'target',count=m[1]=='횟수',debuffBonus=int(m[2]))]
    m=re.fullmatch(r'대상 화상만큼 보호막을 획득 \(상한 (\d+), 턴 당 1회\)',s)
    if m:return [give('보호막',scale='화상',divisor=1,cap=int(m[1]),once='turn')]
    if s=='대상에게 주살이 없으면, 뇌진탕 부여 +1':return [give('뇌진탕',1,'target',when='주살 없음')]
    if s=='대상에게 주살이 있으면, 파열 부여 +3':return [give('파열',3,'target',when='주살 있음')]
    if s.startswith('차원 표류 1, 사색 차원 획득 +1'):
        return [give(k,**({'once':'turn'} if '턴당' in s else {})) for k in ['차원 표류','사색 차원']]
    m=re.fullmatch(r'원호 방어 획득 \+1 \(턴 ?당 (\d+)회\)',s)
    if m:return [give('원호 방어',turnLimit=int(m[1]))]
    if s=='본인에게 원호 방어가 없으면, 원호 방어 획득 +1':return [give('원호 방어',cond='원호 방어',selfCond=True,threshold=0)]
    m=re.fullmatch(r'(?:본인 )?상한 체력의 (\d+)%만큼 보호막을? 획득 \(턴당 1회\)',s)
    if m:return [give('보호막',int(m[1]),percent=True,once='turn')]
    m=re.fullmatch(r'잃은 체력의 (\d+)%만큼 보호막을 획득 \(턴당 1회\)',s)
    if m:return [give('보호막',int(m[1]),formula='잃은 체력 보호막',once='turn')]
    m=re.fullmatch(r'(본인|대상) 진동 횟수의 2배만큼 보호막 체력을 획득 \(상한 (\d+)\)',s)
    if m:return [give('보호막',2,scale='진동',selfScale=m[1]=='본인',scaleField='횟수',divisor=1,cap=int(m[2]))]
    m=re.fullmatch(r'이 스킬로 발동 예정이면 본인 상한 체력의 \((딜리버리 캐리어 - [가-힣]+)(/2)?\)% ?만큼 보호막을 획득 \(상한 (\d+)%, 턴 당 1회\)',s)
    if m:return [give('보호막',scale=m[1],selfScale=True,divisor=2 if m[2] else 1,percent=True,cap=int(m[3]),once='turn')]
    m=re.fullmatch(r'상한 체력의 \(정신력 / (\d+)\)%만큼 보호막 획득 \(턴당 1회\)',s)
    if m:return [give('보호막',percent=True,scale='정신력',selfScale=True,divisor=int(m[1]),once='turn')]
    m=re.fullmatch(r'자신과 자신을 제외한 현재 체력 비율이 가장 낮은 아군 2명에게 본인 상한 체력의 (\d+)%만큼 보호막 부여 \(최소 1\. 턴당 1회\)',s)
    if m:return [give('보호막',int(m[1]),'pair',formula='본인 체력 보호막',other=True,n=2,sort='hp',once='turn')]
    if s=='본인 월하청도 수치만큼 보호막 획득 (턴당 1회)':return [give('보호막',scale='월하청도',selfScale=True,divisor=1,once='turn')]
    if s=='(본인 방어 레벨 증가 X 2)만큼 보호막을 획득':return [give('보호막',2,scale='방어 레벨 증가',selfScale=True,divisor=1)]
    if s=='본인 보호 1당, 상한 체력의 5%만큼 보호막 획득 (상한 15%, 턴당 1회)':
        return [give('보호막',5,scale='보호',selfScale=True,divisor=1,cap=15,percent=True,once='turn')]
    if s=='이 스킬 사용 중 피격시, 대상의 출혈 횟수 +1 (턴 당 3회 발동)':
        return [dict(give('출혈',1,'target',count=True,turnLimit=3),at='hurt')]
    m=re.fullmatch(r'보호막이 있는동안 피격 시 충전 횟수 \+(\d+) \(턴 당 상한 10\)',s)
    if m:return [dict(give('충전',int(m[1]),count=True,turnLimit=10//int(m[1]),when='보호막 피격'),at='hurt')]
    if s.startswith('보호막이 있는 동안 피격 시 대상의 진동 횟수 +1'):
        return [dict(give('진동',1,'target',count=True,when='보호막 피격'),at='hurt')]
    if s=='보호막이 있는 동안 피격 시 대상에게 침잠 부여 +3 (턴당 3회)':
        return [dict(give('침잠',3,'target',turnLimit=3,when='보호막 피격'),at='hurt')]
    if s=='본인 체력이 상한 체력의 10% 이하면, 탈의실 2를 얻고 탈의실 상태가 됨 (전투당 1회)':
        return [give('탈의실',2,cond='체력',selfCond=True,op='≤',threshold=10,once='battle')]
    if s=='듀라한이 없으면, 다음 턴 듀라한을 획득 +1 (턴 당 1회 발동)':
        return [give('듀라한',cond='듀라한',selfCond=True,threshold=0,next=True,once='turn')]
    if s=='12구산 연료를 획득 +100':return [give('12구산 연료',100)]
    m=re.fullmatch(r'(결투 선포 - [가-힣]+) 부여',s)
    if m:return [give(m[1],1,'target')]
    m=re.fullmatch(r'본인 사랑/증오 횟수를 (\d+)씩? 소모하여, (합 위력|기본 위력|코인값) \+1(?: \(상한 (\d+)\))?',s)
    if m:return [give(m[2],pay='사랑/증오',payCount=True,price=int(m[1]),repeatCost=int(m[3] or 1))]
    m=re.fullmatch(r'본인 사랑/증오 횟수 \+(\d+) \(턴 당 (\d+)회\)',s)
    if m:return [give('사랑/증오',int(m[1]),count=True,turnLimit=int(m[2]))]
    m=re.fullmatch(r'본인 사랑/증오 2당, (기본 위력|코인값) \+1 \(상한 2\)',s)
    if m:return [give(m[1],scale='사랑/증오',selfScale=True,divisor=2,cap=2)]
    if s=='다음 턴 대상에게 악당 표식 부여':return [give('악당 표식',1,'target',mainOnly=True,next=True)]
    if s=='(탐구한 지식 x 2)만큼 침잠 부여':return [give('침잠',2,'target',scale='탐구한 지식',selfScale=True,divisor=1)]
    if s=='모든 대상 파열 횟수 +1':return [give('파열',1,'targets',count=True)]
    if s=='화상 부여 +1. 대상에게 화상이 있으면 1 추가 부여':return [give('화상',1,'target',formula='기존 화상 추가')]
    if s=='화상 횟수 +1. 본인 정신력이 ≥ 30 1, ≥ 45 2 추가 증가':return [give('화상',1,'target',count=True,formula='정신력별 화상')]
    if s=='화상 부여 +1. 대상에게 화상이 있으면 화상 횟수 +1':
        return [give('화상',1,'target',count=True,cond='화상',op='≥',threshold=1),give('화상',1,'target')]
    if s=='마비 부여 +1. 대상에게 출혈이 있으면 다음 턴 마비 부여 +1':
        return [give('마비',1,'target'),give('마비',1,'target',next=True,cond='출혈',op='≥',threshold=1)]
    if s=='본인 바늘이 수치만큼 바늘못 부여':return [give('바늘못',1,'target',scale='바늘이',selfScale=True,divisor=1)]
    m=re.fullmatch(r'지키는 검 수치만큼 침잠 부여 \(상한 (\d+)\)',s)
    if m:return [give('침잠',1,'target',scale='지키는 검',selfScale=True,divisor=1,cap=int(m[1]))]
    m=re.fullmatch(r'속도가 가장 낮은 아군에게 보호 부여 \+(\d+)',s)
    if m:return [give('보호',int(m[1]),'ally',sort='speed',n=1)]
    if s=='다음 턴 마탄만큼 흑염 부여':return [give('흑염',1,'target',scale='마탄',selfScale=True,divisor=1,next=True)]
    if s=='본인 핏빛 가위날 ≥ 10 대상에게 다음 턴 재봉 대상 부여 +1':
        return [give('재봉 대상',1,'target',next=True,cond='핏빛 가위날',selfCond=True,op='≥',threshold=10)]
    m=re.fullmatch(r'대상 침잠을 10 흡수하여 다음 턴 더하기 코인 강화 1, 피해량 증가 획득 \+(\d+)\. 50% 확률로 침잠을 흡수하지 않고 위 효과 발동',s)
    if m:return [give(k,n,next=True,absorbSinking=True) for k,n in [('플러스 코인 강화',1),('피해량 증가',int(m[1]))]]
    return None


def keyword_clause(source,line,coin):
    if source.startswith('10308 ') and '호흡이 없거나 호흡 횟수를 가장 적게 보유한' in line:
        return [effect('critical','호흡',2,'ally',sort='poiseCount',count=True,n=2,coin=coin,formula='검계 추가 호흡')]
    if source.startswith(('10309 ','11113 ')) and '소모한 진동' in line and '본인 진동 횟수 증가' in line:
        return [effect('hit','진동',2 if '2' in line else 1,count=True,coin=coin,formula='진동 위력 회수')]
    if source.startswith(('10311 ','10616 ')) and '점혈 - ' in line and '호흡 횟수 증가' in line:
        return [effect('win','호흡',count=True,scale='점혈 - '+('돈키호테' if '돈키호테' in line else '홍루'),divisor=1)]
    if source.startswith('10409 ') and '대상 진동 횟수' in line and '만큼 본인 진동 횟수 증가' in line:
        return [effect('hit','진동',count=True,coin=coin,scale='진동',scaleField='횟수',divisor=2 if '절반' in line else 1,cap=number(line))]
    if source.startswith(('10409 ','11010 ')) and '소모' in line and '만큼 대상 진동 횟수 증가' in line:
        return [effect('hit','진동',number(line),'target',count=True,coin=coin,formula='진동 횟수 양도')]
    if source.startswith('10511 ') and '속도 차이만큼 파열 부여' in line:
        return [effect('hit','파열',1,'target',coin=coin,cap=3,formula='속도 차이 파열')]
    if source.startswith('10511 ') and '집중 공격 - 뫼르소가 있으면 추가로 호흡' in line:
        return [effect('win','호흡',5,cond='집중 공격 - 뫼르소',op='≥',threshold=1)]
    if source.startswith('10516 ') and '<흑수 - 사>' in line and '호흡 횟수 +2' in line:
        return [effect('use','호흡',2,'ally',count=True,n=2,other=True,sort='snake',turnLimit=2)]
    if source.startswith('10707 '):
        if '체력이 상한 체력의 <' in line and '출혈 부여 +1' in line:
            return [effect('hit','출혈',1,'target',coin=coin,cond='체력',op='<',threshold=number(line),selfCond=True)]
        if '대상 출혈 위력의 1/' in line:
            return [effect('critical','출혈',1,'target',coin=coin,count=True,scale='출혈',divisor=int(line.split('1/')[1][0]),cap=10)]
    if source.startswith('10709 ') and '(충전 x 3)만큼 본인 충전 횟수 증가' in line:
        return [effect('hit','충전',3,count=True,coin=coin,scale='충전',selfScale=True,divisor=1,cap=9)]
    if source.startswith('10812 ') and '대상 파열 횟수만큼 호흡 횟수 증가' in line:
        return [effect('head','호흡',count=True,coin=coin,scale='파열',scaleField='횟수',divisor=1,cap=3)]
    if source.startswith(('10910 ','11011 ')) and '파열 횟수 1 추가로 증가' in line:
        rodya=source.startswith('10910 ')
        return [effect('hit','파열',1,'target',coin=coin,count=True,scale='딜리버리 캐리어 - '+('로쟈' if rodya else '싱클레어'),
                       divisor=10,selfScale=True,cap=int(line[-2]),**({'once':'turn'} if rodya else {}))]
    if source.startswith('11011 ') and '딜리버리 캐리어 - 싱클레어가 ≥ 15 → 파열 횟수' in line:
        return [effect('hit','파열',2 if '+2' in line else 1,'target',coin=coin,count=True,cond='딜리버리 캐리어 - 싱클레어',selfCond=True,threshold=15,op='≥')]
    if source.startswith('11110 ') and '(5 - 충전)만큼' in line:
        return [effect('hit','충전',5,count=True,coin=coin,formula='충전 위력 차감')]
    if source.startswith('11116 ') and '진동 횟수 3 증가연' in line:
        return [effect('hit','진동',3,'target',count=True,coin=coin)]
    if source.startswith('11205 ') and '소모한 충전 횟수만큼 파열 횟수 증가' in line:
        return [effect('hit','파열',4,'target',coin=coin,count=True,formula='진동 폭발 충전 전환')]
    if source.startswith('11209 ') and '대상이 사망했으면, 무작위 적' in line and '침잠 횟수' in line:
        return [effect('after','침잠',3,'randomEnemy',n=number(line),when='대상 사망',count=True)]
    if source.startswith('11215 ') and line=='적중 → 충전만큼 본인 충전 횟수 증가 (상한 3)':
        return [effect('hit','충전',count=True,coin=coin,scale='충전',divisor=1,selfScale=True,cap=3)]
    if source=='E123-03 기이긱기' and '진동 폭발이 적중했으면, 출혈, 진동, 파열' in line:
        return [effect('hit','진동 폭발',to='target',coin=coin,formula='폭발 후 무작위 부여')]
    if source.split(' ')[0] in ('10105','10108','10510','10608','10907','11018','11105'):
        if '버려지면' in line:
            if '진동 횟수' in line:return [effect('discard','진동',int(line[-1]),count=True)]
            if '공격 레벨 증가' in line:return [effect('discard','공격 레벨 증가')]
            if '탐구한 지식' in line and '보호막' in line:return [effect('discard','보호막',int(re.search(r'(\d+)%',line)[1]),percent=True,scale='탐구한 지식',selfScale=True,divisor=1)]
            if '왼쪽 슬롯' in line:
                result=[effect('discard','한 모금',int(re.search(r'한 모금\(眞\) (?:획득 \+)?(\d+)',line)[1]),once='turn',when='왼쪽 버림')]
                if '호흡' in line:result.insert(0,effect('discard','호흡',2,once='turn',when='왼쪽 버림'))
                if '신속' in line:result.append(effect('discard','신속',next=True,once='turn',when='왼쪽 버림'))
                if '위력 증가' in line:result.append(effect('discard','위력 증가',2,once='turn',when='왼쪽 버림'))
                return result
        if '버림' in line and '스킬 슬롯' in line and line.startswith(('사용','전투 시작')):
            order='현재' if '장착하지 않은' in line else '무작위' if '무작위' in line else '고등급' if '높' in line else '저등급'
            n=6 if '모든 스킬 슬롯의 스킬을' in line else 2 if '2개' in line else 1
            return [effect('start' if line.startswith('전투 시작') else 'use','스킬 버림',n,formula=order)]
    if source.startswith(('10714 ','11014 ')):
        blood=re.fullmatch(r'사용 → (다음 턴 )?혈염 \[血炎\] 획득 \+(\d+)',line)
        if blood:return [effect('use','혈염 [血炎]',int(blood[2]),next=bool(blood[1]))]
    if source.startswith('10310 ') and '대상 출혈을 1회 발동' in line:return [effect('hit','출혈 발동',to='target',coin=coin)]
    if source.startswith('11009 ') and '처치한 대상 화상 위력을' in line:return [effect('kill','화상 분배',10,coin=coin)]
    if source.startswith('10214 ') and '(지령의 가호/3)만큼 호흡' in line:return [effect('use','호흡',scale='지령의 가호',selfScale=True,divisor=3)]
    if source.startswith('10310 '):
        if '적중시 부여하는 출혈 +1' in line and '경혈' in line:return [effect('use','출혈 위력 부여 강화',formula='경혈 비례'),effect('after','경혈',-10)]
        if '대상이 사망했으면, 모든 적에게 출혈 부여 +5' in line:return [effect('after','출혈',5,'enemies',when='대상 사망'),effect('after','출혈',1,'enemies',when='대상 사망',count=True)]
    if source.startswith('10311 ') and '점혈 - 돈키호테가 있으면 추가로 호흡' in line:return [effect('win','호흡',3,cond='점혈 - 돈키호테',op='≥',threshold=1)]
    if source.startswith('10706 ') and '현재 파열 횟수가 가장 낮은 적' in line:return [effect('kill','파열',2,'lowRupture',count=True,coin=coin)]
    if source.startswith('11007 ') and '진동 횟수를 전부 소모하여 대상에게 동일한 값' in line:return [effect('hit','도박수 이전',to='target',coin=coin)]
    if source.startswith('11007 ') and '진동 폭발 발생' in line and '본인 진동 횟수' in line:return [effect('hit','도박수 반동',int(re.search(r'진동 (\d+)을',line)[1]),coin=coin)]
    if source.startswith('11009 ') and '화상이 10 이상 있으면, 무작위 적' in line:return [effect('hit','화상',2,'randomEnemy',coin=coin,cond='화상',threshold=10,op='≥',formula='공명 수만큼 적')]
    if source.startswith('11110 ') and '충전 횟수를 소모했다면, 자신과' in line:
        base=2 if '충전 + 2' in line else 1
        return [effect('use','충전 역장',base,'pair',other=True,n=2,sort='charge',spent='충전',formula='충전 비례 횟수',cap=6+base,turnLimit=base)]
    if source.startswith('11113 ') and '대상 진동을 4 소모하여' in line:return [effect('hit','진동',2,'both',count=True,coin=coin,cond='진동',threshold=10,op='≥',formula='대상 진동 소모')]
    if source.startswith('11207 ') and line.startswith('크리티컬 적중 → 출혈 2 부여크리'):return [effect('critical','출혈',2,'target',coin=coin)]
    if source.startswith('10106 ') and line.startswith('[공격 시작 전] 충전 횟수를 15 소모했다면'):return [effect('attack','파열',3,'target',count=True,spent='충전',minSpent=15)]
    if source.startswith('10710 ') and line.startswith('적 처치 → 처치한 대상 (침잠 /'):
        divisor,targets,cap=map(int,re.findall(r'\d+',line))
        return [effect('kill','침잠',to='randomEnemy',n=targets,coin=coin,scale='침잠',divisor=divisor,cap=cap)]
    if source.startswith('10115 ') and '적중한 모든 대상에게 다음 턴 화상' in line:return [effect('after',k,n,'landed',next=True) for k,n in [('화상',5),('속박',3),('취약',3)]]
    if source.startswith('10216 '):
        m=re.match(r'- 모든 타겟의 (화상|진동) 횟수 \+(\d+)',line)
        if m:return [effect('use',m[1],int(m[2]),'targets',count=True)]
        if line.startswith('- 진동 - 작열이 없으면'):return []
    if source.startswith('10313 ') and '추가로 대상 침잠 횟수 +3' in line:return [effect('hit','침잠',3,'target',count=True,coin=coin,when='패닉 타입 변경',once='turn')]
    if source.startswith('10510 ') and line.startswith('적중 → 침잠 위력과 침잠 횟수를 합하여'):return [effect('hit','지식 침잠 분배',to='target',coin=coin)]
    if source.startswith('10716 ') and '부여값 +1' in line:
        m=re.match(r'- ([1-4]) : (진동|화상) (위력|횟수) 부여값',line)
        if m:return [effect('use',m[2]+' '+m[3]+' 부여 강화',cond='결투 고조',op='≥',threshold=int(m[1]))]
    if source.startswith('11113 ') and '3 소모하여 진동 - 사슬로' in line:return [effect('hit','진동',0,'target',coin=coin,plain=True,pay='진동',payCount=True,price=3,variant='사슬',cond='진동',op='≥',threshold=1)]
    if source.startswith('11210 ') and '출혈 5 얻고 본인 출혈' in line:return [effect('start','출혈',5,cond='체력',op='≥',threshold=40,selfCond=True,once='turn',formula='출혈 3회 발동')]
    if source.startswith('11217 ') and '이어진 실을 보유한 아군의 충전 횟수 +4' in line:return [effect('start','충전',4,'linked',count=True,once='turn')]
    if source.startswith('10112 ') and '보호막이 있으면, 화상 1 추가' in line:return [effect('head','화상',1,'target',coin=coin,cond='보호막',selfCond=True,op='≥',threshold=1)]
    if source.startswith(('10115 ','10314 ')) and '해금 단계만큼 호흡' in line:return [effect('use','호흡',formula='해금 호흡')]
    if source.startswith('10208 ') and '호흡 횟수를 절반 감소' in line:return [effect('win','호흡',formula='호흡 절반 소모')]
    if source.startswith('10211 ') and '본인 화상이 ≥ 10 → 화상' in line and '추가 부여' in line:return [effect('hit','화상',int(re.search(r'화상 (\d+) 추가',line)[1]),'target',coin=coin,cond='화상',selfCond=True,threshold=10,op='≥')]
    if source.startswith('10212 ') and '호흡 횟수를 상한 4 까지' in line:
        cond=dict(cond='속도',selfCond=True,op='≥',threshold=10)
        return [effect('use','호흡',20,**cond),effect('use','호흡',4,count=True,formula='호흡 보충',**cond)]
    if source.startswith('10308 ') and '호흡이 없거나 호흡 위력을 가장 적게 보유한' in line:return [effect('critical','호흡',2,'ally',sort='poise',coin=coin,formula='검계 추가 호흡')]
    if source.startswith('11011 ') and '당 파열 1 추가로 부여' in line:
        divisor,_,cap=map(int,re.findall(r'\d+',line))
        return [effect('hit','파열',1,'target',coin=coin,scale='딜리버리 캐리어 - 싱클레어',selfScale=True,divisor=divisor,cap=cap)]
    if source.startswith('11106 ') and '합 횟수만큼 호흡' in line:return [effect('win','호흡',formula='합 횟수 호흡',cap=10)]
    if source.startswith('11210 ') and '체력이 ≥ 50% → 출혈 15' in line:return [effect('use','출혈',15,cond='체력',selfCond=True,op='≥',threshold=50)]
    return None


def compile_line(line,coin,passive):
    s=line.strip().strip('.').strip('•- ').replace('−','-').replace('–','-')
    s=re.sub(r'\s+',' ',s).replace('다음턴','다음 턴')
    if not s or s.startswith(('파괴 불가 코인','도감에 별도','합 불가','코인 색상','피아식별불가')):return []
    if passive:
        if s in COMPOUND:return COMPOUND[s]
        if s in PASSIVE_LINES:return PASSIVE_LINES[s]
        extra=extra_passive(s)
        if extra:return extra
    s=s.replace('이 슬롯이 도발치','도발치').replace('본인 현재 체력','본인 체력').replace('스킬 사용시','스킬 사용 시')
    s=s.replace('공격자에게','대상에게').replace('공격자의','대상의').replace('메인 타겟에게','대상에게')
    s=s.replace('이 스킬 슬롯의 도발치','도발치').replace('가장 왼쪽 슬롯이 도발치','도발치')
    s=re.sub(r'진동 폭발(?:\.| 후|시키고|하고) *','진동 폭발, ',s)
    s=re.sub(r'^(적중|사용|합 승리|합 패배|회피 성공|피격|합 종료) 시[, ]+',r'\1 → ',s)
    s=s.replace('적을 처치하면 다음 턴 시작 때','적 처치 시 다음 턴').replace('턴 종료 때','턴 종료 시')
    r={'coin':coin} if coin else {}
    s=re.sub(r'^\[(.+?)\] *',r'\1 → ',s)
    pieces=[p.strip() for p in s.split('→')]
    compound={
        '크리티컬 앞면 적중':('critical','앞면 판정'),
        '크리티컬 적 처치':('kill','치명타 처치'),
        '일방 공격':('attack','일방 공격'),
        '합 승리 후 앞면 적중':('head','합 승리 후'),
        '피격 직전':('beforeHurt','피격 직전'),
    }
    if pieces[0] in compound:
        event,r['when']=compound[pieces.pop(0)]
    elif pieces[0] in TRIGGERS:
        event=TRIGGERS[pieces.pop(0)]
    else:event='hit' if coin else 'use'
    if not pieces:return []
    target=''
    if passive:
        if s.startswith('대상이 마침표 사무소 인격이거나, 대상 호흡 횟수가 < 5'):return []
        s=s.replace('적에게 공격 스킬 적중','공격 적중')
        s=re.sub(r'^([가-힣]+)이 있는 대상에게 ',r'대상 \1 ≥ 1 ',s)
        s=re.sub(r'^([가-힣]+)이 있을 때, ',r'본인 \1 ≥ 1 ',s)
        s=re.sub(r'^본인에게 ([가-힣]+)이 없는 상태로 ',r'본인 \1 = 0 ',s)
        s=s.replace('대상 출혈만큼 정신력 회복','대상 출혈만큼 정신력 회복 +1')
        s=s.replace('대상이 보유한 효과 1개당','대상 효과수 1 당')
        if re.search(r'충전 횟수[를]? 10을? 소모할 때마다,? 충전 (?:위력 )?획득 \+1',s):
            return [dict(at='constant',key='누적 충전 소모',amount=10,to='self')]
        if s.endswith('충전 횟수 최대치 +5'):
            return [dict(at='constant',key='충전 횟수 최대치',amount=5,to='ally' if '아군' in s else 'self')]
        if s=='출혈이 부여된 대상을 우선적으로 공격':
            return [dict(at='constant',key='출혈 대상 우선',amount=1,to='self')]
        incoming=re.match(r'자신이 받는 (파열|진동 폭발|출혈)(?:에 의한)? (?:흐트러짐 손상|피해) ([+-]\d+)%',s)
        if incoming:return [dict(at='constant',key=incoming[1]+' 피해 보정',amount=int(incoming[2]),percent=True,to='self')]
        if s.startswith('화상 피해로 흐트러짐 상태가 되거나'):
            return [dict(at='constant',key='화상 사망 방지',amount=1,to='self')]
        ammo=re.fullmatch(r'탄환을 가장 적게 보유한 아군 1명이 탄환을 소모하는 스킬을 사용할 때, 호흡 (횟수|부여) \+(\d+).*',s)
        if ammo:
            out=dict(at='use',key='호흡',amount=int(ammo[2]),count=ammo[1]=='횟수',to='ally',n=1,sort='ammo')
            if ammo[1]=='횟수':out['spotter']=True
            if '턴 당 1회' in s:out['once']='turn'
            return [out]
        if s=='상시 적용 : 탄환 7개 보유':return [dict(at='entry',key='탄환',amount=7,to='self')]
        if s.startswith('상시 발동: 스테이지 시작 시 탄환'):return [dict(at='entry',key='탄환',amount=3,to='self')]
        if s.startswith('합 승리 후 공격 적중 시마다 '):
            return compile_line(s.replace('합 승리 후 공격 적중 시마다 ','합 승리 후 적중 → '),0,False)
        if s.startswith(('스테이지 시작시 ','스테이지 시작 시 ','이 캐릭터가 전투에 등장할 때, ')):
            r['once']='battle'
            s=re.sub(r'^(스테이지 시작 ?시|이 캐릭터가 전투에 등장할 때,) ','전투 시작 시 ',s)
        s=s.replace('아군이 사망하면 다음 턴 시작 때','아군이 사망하면 다음 턴')
        s=s.replace('전투 종료 시','턴 종료 시').replace('스킬에 피격 시','피격 시').replace('자신이 피격당할 때마다','피격 시')
        s=re.sub(r'(\d+) ([을를]) ',r'\1\2 ',s)
        if '전투에 처음으로 등장하면' in s:
            r['once']='battle'
            s=s.replace('전투에 처음으로 등장하면','전투 시작 시')
        if '첫번째 코인 적중시' in s:
            r.update(coin=1,once='turn')
            s=re.sub(r'(매 턴마다 )?첫번째 코인 적중시 (앞면|뒷면)이면',r'\2 적중 시',s)
        pieces=[s.replace('→',' ')]
        extra=re.fullmatch(r'공격 스킬이 ([가-힣]+)[을를] 부여할 때, 부여하는 \1 수치 \+(\d+)',s)
        if extra:return [dict(at='inflict',key=extra[1],amount=int(extra[2]),to='target')]
        event=next((ev for pattern,ev in PASSIVE_EVENTS if re.search(pattern,s)),'start')
        if '전투 시작' in s or '턴 시작' in s:event='start'
        if '전투 시작 시' in s and '첫' in s:r['once']='battle'
        s=' '.join(pieces)
        s=re.sub(r'(?:공격 )?(?:크리티컬 |앞면 |뒷면 )?(?:공격 적중|적중|합 승리|합 패배|피격|합 진행|합 시작|공격 종료|전투 시작|턴 시작|턴 종료|스킬 사용|적 처치|매 턴마다|매 턴) *(?:시|때)?[, ]*','',s)
        s=re.sub(r'(?:이번 턴 )?(?:다른 )?아군이 사망하면 *','',s)
        if event=='start' and '다음 턴 시작' in line:s=s.replace('다음 ','')
    else:s=' '.join(pieces)
    r['at']=event
    if not passive:
        specific=keyword_skill(s,r)
        if specific is not None:return specific
        check=re.fullmatch(r'대상에게 (저택의 메아리|재봉 대상|다가오는 파탄|찢긴 상처|강렬한 색채|악당 표식)[이가] 있으면, (.+)',s)
        if check:
            r.update(cond=check[1],op='≥',threshold=1)
            s=check[2]
        s=s.replace('이 슬롯 도발치','도발치')
        extra=extra_skill(s,coin)
        if extra:return extra
    shared=re.fullmatch(r'다음 턴 (모든 아군에게 )?(.+?), (.+?) (획득|부여) \+(\d+)( \(턴 당 1회\))?',s)
    if shared and all(k in NAMES for k in shared.group(2,3)):
        dest='all' if shared[1] else 'target' if shared[4]=='부여' else 'self'
        if shared[6]:r['once']='turn'
        return [dict(r,next=True,key=key(k),to=dest,amount=int(shared[5])) for k in shared.group(2,3)]
    if re.search(r'턴 *[당마]+ *(?:상한 )?1회|턴에 1회',s):r['once']='turn'
    if re.search(r'전투 *당 *(?:상한 )?1회',s):r['once']='battle'
    if '스킬당 1회' in s:r['once']='skill'
    chance=re.search(r'(\d+)% 확률로',s)
    if chance:
        r['chance']=number(chance[0])
        s=s.replace(chance[0],'')
    linked=re.match(r'자신과 상한 체력이 가장 (높은|낮은) 아군 1명에게 (공격 위력 증가 부여 \+1, )?혈찬을 상한 (\d+) 소모하여,? 혈찬 (\d+)당 (경혈 갑주|피어나는 가시) 부여 \+1',s)
    if linked:
        pair=dict(r,to='pair',amount=1,sort='max',other=True,high=linked[1]=='높은')
        out=[dict(pair,key='공격 위력 증가')] if linked[2] else []
        return out+[dict(pair,key=linked[5],blood=int(linked[3]),divisor=int(linked[4]),turnLimit=1 if linked[5]=='경혈 갑주' else 2)]
    total=re.fullmatch(r'본인 누적 소모 혈찬 (\d+) *당 피해량 \+(\d+)% \(상한 (\d+)%\)',s)
    if total:
        return [dict(r,key='피해량',amount=int(total[2]),scale='누적 소모 혈찬',scaleField='',selfScale=True,divisor=int(total[1]),cap=int(total[3]),percent=True,to='self')]
    if s=='혈찬을 소모하지 못했으면, 본인 출혈 횟수 +2':
        return [dict(r,key='출혈',count=True,to='self',amount=2,starving=True)]
    feast=re.fullmatch(r'혈찬을 상한 (\d+) 소모하여,? (?:소모한 )?혈찬 (\d+) *당,? (경혈|피로 물든 손|핏빛 가위날|경화 혈액) (?:획득 \+1|1얻음)',s)
    if feast:
        return [dict(r,key=feast[3],to='self',amount=1,blood=int(feast[1]),divisor=int(feast[2]))]
    starving=re.match(r'(?:이 스킬에서 )?혈찬을 소모하지 못했으면, 출혈 (?:획득 \+)?(\d+)',s)
    if starving:
        out=[dict(r,at='after' if event=='after' else 'use',key='출혈',to='self',amount=int(starving[1]),starving=True)]
        for k in ('피로 물든 손','경화 혈액'):
            if k in s:out.append(dict(out[0],key=k,amount=1))
        return out
    if coin and re.match(r'탄환 (?:상한 )?\d+ 소모',s):
        result=[dict(r,at='coin',key='탄환',amount=-number(s),to='self')]
        if '소모한 탄환 x 10' in s:
            result.append(dict(r,at='coin',key='피해량',amount=10,scale='탄환',scaleField='소모량',divisor=1,selfScale=True,percent=True,to='self'))
        return result
    rnd=re.fullmatch(r'(다음 턴 )?화상, 출혈, 진동, 파열, 침잠 중 무작위 1개 효과(?:의 (횟수|위력))?(?: 부여)? \+(\d+)',s)
    if rnd:return [dict(r,key='무작위 상태',randomStatus=True,amount=int(rnd[3]),to='target',count=rnd[2]=='횟수',next=bool(rnd[1]))]
    if s.startswith('얽혀버린 저주 부적을 '):
        return [dict(r,key='얽혀버린 저주 부적',to='target',amount=number(s),addRes=3,cap=10)]
    curse=re.match(r'파열( 횟수)?[을를] \(대상 얽혀버린 저주 부적 / (\d+)\)만큼',s)
    if curse:
        return [dict(r,key='파열',to='target',count=bool(curse[1]),scale='얽혀버린 저주 부적',scaleField='',divisor=int(curse[2]),amount=1,cap=2 if curse[1] else 4)]
    if s.startswith('대상 얽혀버린 저주 부적당 피해량'):
        return [dict(r,at='coin',key='피해량',to='self',scale='얽혀버린 저주 부적',scaleField='',divisor=1,amount=number(s),cap=number(s)*10,percent=True)]
    if s.startswith('(마탄 / 2)만큼 화상 횟수'):
        return [dict(r,key='화상',to='target',count=True,amount=1,scale='마탄',selfScale=True,scaleField='',divisor=2)]
    if s.startswith('상한 공명 수만큼 마탄을 획득'):
        return [dict(r,key='마탄',to='self',amount=1,maxRes=True,cap=4)]
    if s.startswith('메인 타겟이 사망했으면, 화상이 있는 모든 적에게 흑염'):
        return [dict(r,key='흑염',to='enemies',amount=4,burningOnKill=True)]
    if s.startswith('마탄이 0이면'):s='본인 마탄 = 0 마탄 획득 +1'
    s=re.sub(r'(본인|대상)에게 ([가-힣]+)[이가] (\d+) 이상 (?:있을 때|있으면)[, ]*',r'\1 \2 ≥ \3 ',s)
    s=s.replace('메인 공격 대상 속도가 자신보다 3 이상 느릴 때','대상보다 속도가 3 이상 빠르면').replace(' 수치 ',' 위력 ')
    cap=re.search(r'\((?:상한|최대) *(\d+)',s)
    if cap:r['cap']=number(cap[0])
    s=re.sub(r' *\([^()]*\) *',' ',s).strip(' ,.')
    s=re.sub(r'\s+',' ',s)
    random_enemy=re.search(r'무작위 적 *(\d+)명(?:에게|의)? *',s)
    if random_enemy:
        target='randomEnemy'
        r['n']=int(random_enemy[1])
        s=s.replace(random_enemy[0],'')
    elif re.search(r'모든 아군|아군 전체|아군 모두',s):target='all'
    elif re.search(r'모든 적|적 전체|적 모두',s):target='enemies'
    elif '대상과 본인' in s or '본인과 대상' in s:target='both'
    elif '아군' in s:
        target='ally'
        r['n']=number(re.search(r'아군 *\d+',s)[0]) if re.search(r'아군 *\d+',s) else 2 if '아군 둘' in s else 1
        r['sort']=('random' if '무작위 아군' in s else 'sp' if '정신력' in s.split('아군')[0] else 'speed' if '속도' in s else 'max' if '상한 체력' in s else 'hp' if '체력' in s else 'order')
        if re.search('높|빠른',s) and r['sort']!='order':r['high']=True
        if '자신을 제외' in s or '다른 아군' in s:r['other']=True
    s=re.sub(r'^.*?아군 *(?:\d+명|둘)(?:이|의|에게|에게는)? *','',s)
    s=re.sub(r'(?:모든 아군|아군 전체|아군 모두|모든 적|적 전체|적 모두|대상과 본인|본인과 대상)(?:에게|이)? *','',s)
    s=s.replace('해당 효과를 받는 대상','본인').replace('적중한 대상에게','대상에게')
    s=re.sub(r'^(?:이번 턴 |이 스킬의 |해당 스킬의 |이 스킬 |이 코인의 |해당 스킬 |추가로 |이 슬롯이 |이 슬롯 |이 스킬 슬롯의 )+','',s.strip())
    if '대상보다 속도가' in s or '대상 속도가 자신보다' in s:
        if re.search('빠르|빠른|높|낮다면',s):
            gap=re.search(r'(\d+) *이상',s)
            r['faster']=number(gap[0]) if gap else 1
            s=re.sub(r'^.*?(?:빠르면|빠른 경우|높다면|높으면|낮다면)[, ]*','',s)
    if '진폭 변환 상태가 아니면' in s:
        r['plain']=True
        s=s.split('아니면',1)[1].strip(' ,')
    paid=re.match(r'스킬 사용 시 ([가-힣]+) 횟수를 (?:(\d+) 이상 )?소모했(?:다면|으면)[, ]*',s)
    if paid:
        r.update(spent=paid[1],minSpent=int(paid[2] or 1))
        s=s[paid.end():]
    by_cost=re.match(r'스킬 사용 시 소모한 ([가-힣]+) 횟수 (\d+) 당 ',s)
    if by_cost:
        r.update(scale=by_cost[1],scaleField='소모량',selfScale=True,divisor=int(by_cost[2]))
        s=s[by_cost.end():]
    if '나태 공명이면' in s:
        r['resonance']=2
        s=s.split('공명이면',1)[1].strip(' ,')
    if '진동 - 작열이 없으면' in s:
        r['absent']='작열'
        s=s.split('없으면',1)[1].strip(' ,')
    # Numeric predicates from the normalized Korean descriptions.
    s=re.sub(r'^(대상|본인|자신)에게 ([가-힣]+)[이가] (?:있다면|있으면|부여되어 있으면|부여되어 있다면)[, ]*',r'\1 \2 ≥ 1 ',s)
    s=re.sub(r'^([가-힣]+)[이가] 있는 적에게 ',r'대상 \1 ≥ 1 ',s)
    s=re.sub(r'^(?:이 코인 )?(?:최종 )?피해량만큼 (?:본인 )?체력 회복$',r'피해량의 100%만큼 체력 회복',s)
    s=re.sub(r'체력 (\d+) 추가 회복',r'체력 회복 +\1',s)
    s=re.sub(r'^피해를 주지 못한 경우[, ]*','본인 가한피해 = 0 ',s)
    s=re.sub(r'^피해를 줬다면[, ]*','본인 가한피해 ≥ 1 ',s)
    s=re.sub(r'^대상에게 ([가-힣]+)[이가] 있을 때[, ]*',r'대상 \1 ≥ 1 ',s)
    s=re.sub(r'^(본인|대상) 체력이 (\d+)%라면[, ]*',r'\1 체력 = \2 ',s)
    s=re.sub(r'^대상이 보유한 효과가 ',r'대상 효과수 ',s)
    s=s.replace('상한 체력의 ','최대 체력의 ')
    combo=re.match(r'(본인|대상)? *([가-힣]+)(?: 위력)?[과와] (본인|대상)? *([가-힣]+)(?: 위력)?의 합이? (≥ )?(\d+)( 당)?[, ]*',s)
    if combo and combo[2] in CORE and combo[4] in CORE and (combo[5] or combo[7]):
        r.update(second=combo[4],selfSecond=(combo[3] or combo[1])=='본인')
        if combo[7]:r.update(scale=combo[2],selfScale=combo[1]=='본인',scaleField='',divisor=int(combo[6]))
        else:r.update(cond=combo[2],selfCond=combo[1]=='본인',field='',op='≥',threshold=int(combo[6]))
        s=s[combo.end():]
    stat='('+'|'.join(map(re.escape,sorted(UNIQUE,key=len,reverse=True)))+r'|[가-힣A-Za-z·]+)(?: (위력과 횟수의 합|위력과 횟수 합|횟수|위력|비율))?[이가을를의]? *'
    m=re.match(r'(본인|자신|대상|적)?[이가의]? *'+stat+r'(?:(≥|≤|>|<|=) *(\d+)%?|(\d+)%? *(이상|이하|미만|초과)(?:일 때|이면|이면,|인 경우|일 경우|이면|일 시|이면|이라면|이었으면|면|인 경우에는|일 때만)?)',s)
    if m and m[2] not in ('소모','아군','코인','상한'):
        side,name,mode,op,val,num,condition=m.groups()
        name=name.rstrip('이가을를') if name not in NAMES else name
        if name not in NAMES+['체력','정신력','속도','공명','가한피해','효과수']:return []
        r['cond']=name
        r['selfCond']=side in ('본인','자신') or (not side and name in (*GOOD,'체력','정신력','속도'))
        r['field']=mode or ''
        r['op']={'이상':'≥','미만':'<','초과':'>','이하':'≤'}.get(condition,op)
        r['threshold']=int(val or num)
        s=s[m.end():].strip(' ,')
    s=re.sub(r'^(본인 |대상 )?([가-힣]+(?: [가-힣]+)?)( 위력| 횟수)?당[, ]+',r'\1\2\3 1 당 ',s)
    m=re.match(r'(본인|자신|대상)?[의]? *'+stat+r'(\d+) *당 *',s)
    if m:
        side,name,mode,divisor=m.groups()
        if name not in NAMES+['속도','정신력','효과수']:return []
        r.update(scale=name,scaleField=mode or '',selfScale=side in ('본인','자신') or (not side and name in GOOD),divisor=int(divisor))
        s=s[m.end():].strip(' ,')
    m=re.match(r'(?:본인 |자신의 )?([가-힣]+)( 횟수| 위력)?[을를]? *(\d+)[을를]? *소모(?:하여|해|하고|하면|시|해도|할 때|함으로써)?',s)
    if m and not s[m.end():].startswith(('했','하였','한')):
        r.update(pay=m[1].rstrip('을를'),payCount=m[2]==' 횟수',price=int(m[3]))
        s=s[m.end():].strip(' ,')
    per=re.match(r'(본인|대상)? *(경화 혈액|탐구한 지식|마탄|화상|출혈|진동|파열|침잠|흑염|호흡|충전)(?: (위력|횟수))?만큼 ',s)
    if per:
        r.update(scale=per[2],scaleField=per[3] or '',selfScale=per[1]!='대상',divisor=1)
        s=s[per.end():]
    heal=re.fullmatch(r'(?:이 코인 )?(?:최종 )?피해량의 (\d+)%만큼 (?:본인 )?(체력 회복|추가 피해)',s)
    if heal:return [dict(r,key=heal[2],to='self' if heal[2]=='체력 회복' else 'target',amount=int(heal[1]),drain=True)]
    if re.search('경우|라면|하면|다면|상태면|일 때|이상|이하|미만|초과|당 |소모한|소모했|부여할 때|얻을 때|만큼|적용 시|없으면|있으면',s):return []
    if '다음 턴' in s:r['next']=True
    s=s.replace('다음 턴','').replace('이번 턴','').strip().removeprefix('이 스킬 슬롯의 ')
    if s.startswith(('자신','본인')):target='self'
    if s.startswith(('대상','적에게')):target='target'
    s=re.sub(r'^(?:(?:본인|자신|대상|적에게)(?:에게|의|이|가)? *)+','',s)
    tremor=re.fullmatch(r'(?:진동을 )?진동 *- *([가-힣]+?)(?:으로|로) 진폭 (변환|얽힘)',s)
    if tremor:
        return [dict(r,key='진동',amount=0,variant=tremor[1],mix=tremor[2]=='얽힘',to=target or 'target')]
    if re.fullmatch(r'(?:진동 폭발|침잠쇄도)(?: 발동| 발생|을 일으킴|을 일으킨다)?',s):
        return [dict(r,key=s.split(' 발')[0].split('을')[0],amount=1,to=target or 'target')]
    result=[]
    parts=re.split(r'[,，] *|\. +| 얻고 | 획득하고 | 부여하고 ',s)
    for j,part in enumerate(parts):
        part=part.strip(' .')
        if not part:continue
        dest=target
        if part.startswith(('본인 ','자신')):dest='self'
        if part.startswith('대상'):dest='target'
        part=re.sub(r'^(?:본인|자신|대상)(?:에게|의)? *','',part)
        part=re.sub(r'^(?:가하는 |스킬의 |주는 |공격 스킬의 )','',part)
        if part in ('진동 폭발','침잠쇄도'):
            result.append(dict(r,key=part,amount=1,to=dest or 'target'))
            continue
        part=re.sub(r'^(정신력|체력) ([+-])(\d+)$',lambda m:m[1]+(' 회복 +' if m[2]=='+' else ' 감소 +')+m[3],part)
        part=re.sub(r'^(정신력|체력) (\d+) 회복$',r'\1 회복 +\2',part)
        part=re.sub(r'^(.+?) (획득|부여)$',lambda m:m[1]+' '+m[2]+' 1' if not re.search(r'\d',m[1]) else m[0],part)
        m=re.fullmatch(r'(.+?)(?: (횟수|위력))? *(부여|획득|소모|증가|감소)? *([+\-]?) *(\d+)(%?)(?:[을를]? *(획득|얻음|얻고|얻는다|부여|증가|감소|소모|회복|추가|잃음|얻으며|부여함))?',part)
        if not m and j<len(parts)-1 and part in NAMES:
            shared=re.search(r' *(\d+)[을를]? *(획득|부여)',parts[-1])
            if shared:m=re.fullmatch(r'(.+?)()()()(\d+)()(획득|부여)',part+shared[1]+shared[2])
        if not m:
            if not j:return []
            continue
        name,mode,verb,sign,num,pct,end=m.groups()
        name=key(name.strip().rstrip('을를'))
        if mode=='위력' and name not in CORE and (name+' 위력' in NUMBERS or name+' 위력 '+str(verb) in NAMES):
            name+=' 위력'
            mode=None
        if verb in ('증가','감소') and (name+' '+verb) in NAMES and name not in CORE:
            name=key(name+' '+verb)
            verb=None
        if name.endswith(' 횟수'):name=name[:-3];mode='횟수'
        if name.endswith(' 위력') and name[:-3] in CORE:name=name[:-3];mode='위력'
        if name not in NAMES+['받는 피해량'] and (not named(name) or not (verb or mode or end)):continue
        if name in ('체력 감소','정신력 감소') and not dest and passive:dest='self'
        if not dest:
            dest='self' if (verb or end) in ('획득','얻음','얻고','소모','얻는다','잃음') else 'target' if (verb or end)=='부여' else (
                'self' if name in GOOD or name in NUMBERS or name.endswith(('증가','보호')) or passive or name=='받는 피해량' else 'target')
        amount=int(num)*(-1 if sign=='-' or (verb or end) in ('소모','감소','잃음') else 1)
        if not amount:continue
        effect=dict(r,key=name,to=dest,amount=amount)
        if coin and (name=='탄환' or name in AMMO.split('|')) and amount<0:effect['at']='coin'
        if pct:effect['percent']=True
        if mode=='횟수':effect['count']=True
        if name in (*NUMBERS,'받는 피해량') and passive and event=='start' and not any(x in line for x in ['턴 시작','전투 시작','매 턴']):
            effect['at']='clash' if name=='합 위력' else 'use'
        if name in NUMBERS and coin and effect['at']=='hit' and ('→' not in line or name in ('피해량','크리티컬 피해량','코인값')):effect['at']='coin'
        result.append(effect)
    return result

from coin_rules import COIN_RULES, marker

def register(items):
    for rule in items:
        k=tuple(sorted(rule.items()))
        if k not in index:
            index[k]=len(rules)
            rules.append(rule)
        yield index[k]

def compile_text(text,coin=0,passive=False,source=''):
    out=[]
    parent=''
    material=False
    for raw in str(text).splitlines():
        line=raw.strip()
        if not line or line in ('-','—','사용 →','적중 →'):continue
        if not passive and coin and line.startswith('파괴 불가 코인'):
            if 'red' not in [rules[i]['key'] for i in out]:
                out.extend(register([marker('red',coin,'파괴 불가 코인')]))
            if line=='파괴 불가 코인':continue
        if not passive and line in COIN_RULES:
            out.extend(register([marker(COIN_RULES[line],coin,line)]))
            compiled_count[line]+=1
            if line.startswith('적중 → 체력 회복 +15.'):line='적중 → 체력 회복 +15'
            elif line.startswith('적중 → 진동 폭발진동'):line='적중 → 진동 폭발'
            else:continue
        if not passive:
            specific=keyword_clause(source,line,coin)
            if specific is not None:
                out.extend(register(specific))
                compiled_count[line]+=1
                continue
        if source=='10115 4' and line=='- 해금 - II 획득':continue
        if source=='10917 1' and '두 가위 부여' in line:continue  # 아군 지원 분기
        if source=='재회[再会]' and line=='- 얽힘 획득 +1':continue  # 거미집 아군 사망 시 처리
        if source.startswith('11016 ') and ('상한 10 소모하고 가중치' in line or '끊임없는 허기 모두 소모' in line):continue
        if not passive and line.startswith('사용 → 본인 생체 재료 횟수가 ≥ 10 →'):
            material=True
        elif not line.startswith('- '):material=False
        if material and line.startswith('- '):line='생체 재료 소모 후 '+line[2:]
        if line.startswith('- ') and parent:line=parent+' '+line[2:]
        elif line in ('전투 시작 시','턴 시작 시','턴 종료 시','전투 시작시','턴 시작시'):
            parent=line
            continue
        elif not raw.strip().startswith('- '):parent=''
        if passive and line=='전투 중 누적으로 본인 보존 횟수를' and '우스티드 원단' in text:
            compiled=[dict(at='constant',key='누적 원단 소모',amount=5,to='self'),dict(at='constant',key='누적 보존 소모',amount=10,to='self')]
        elif not passive and line.startswith(('재사용 적중 → ','파괴되지 않고 적중 → ')):
            guard='reused' if line.startswith('재사용') else 'intact'
            compiled=[{**r,'coinState':guard} for r in compile_line('적중 → '+line.split('→ ',1)[1],coin,False)]
        else:compiled=compile_line(line,coin,passive)
        if not compiled:
            if '대상이 마침표 사무소 인격이거나, 대상 호흡 횟수가 < 5' in line and any(rules[i].get('spotter') for i in out):continue
            if not line.startswith(('도감에 별도','파괴 불가 코인','합 불가')):
                skipped[line]+=1
                origins.setdefault(line,source)
            continue
        compiled_count[line]+=1
        for rule in compiled:
            if rule.get('starving'):
                cost=next((rules[i] for i in reversed(out) if rules[i].get('blood')),None)
                if cost and cost['at']=='start':rule['at']='start'
            out.extend(register([rule]))
    if passive:return list(register(contextual(source,str(text),[rules[i] for i in out])))
    return out

def passive(name,text,cond='',sync='Ⅰ–Ⅳ',support=False):
    steps=tiers(sync)
    return dict(sourceText=text,name=name,condition=cond,low=min(steps),high=max(steps),support=support,
                effects=compile_text(text,passive=True,source=name))

def tracking_only():
    # A named stack may be checked or spent by a skill without having its own trigger.
    direct=set(CORE+list(NUMBERS)+('진동 폭발|혈찬|무작위 상태|침잠쇄도|침잠 취약|파열 보호|보존|마비|속박|신속|취약|보호|보호막|광신|도발치|주시|저주|못|구더기|홍매화|부적|나비|흑염|저택의 메아리|차원 균열|충전 역장|장미 쐐기|K사 앰플|뱀 독|주살【독】|경청 형벌|체력 회복|체력 감소|정신력 회복|정신력 감소|흐트러짐 손상|흐트러짐 회복|받는 피해량').split('|'))
    direct.update(['경멸 전파','교류 분배','불나방 분배','선장 처치 보상','이발사 출혈','화상 추격','지식 침잠 분배','도박수 이전','도박수 반동','스킬 버림','출혈 발동','화상 분배','출혈의 화상 전환','원호 방어','재봉 대상','차원 표류','저격 자세','화살 - 시','목표 조준','발각[發角]'])
    direct.update(UNIQUE+['꽃가위','햇살','정신력','승기'])
    direct.update(r['key'] for group in COMPOUND.values() for r in group)
    direct.update(r['key'] for group in PASSIVE_LINES.values() for r in group if r['key'] not in ('약자','지끈거리는 기억','햇살'))
    direct.update(['출혈 부여 강화','르누아르 우스티드 원단','고독','검흔[잔상]','공진','뇌진탕','무두질된 죄수','집중 사격','인력 충원'])
    # passiveEvents.specialEffect에서 바로 실행하는 스킬 명령
    direct.update(['블뢰 추가','색채 무작위','포박 개시','포박 추가','호령 전파'])
    direct.update(['패닉 회복','최후의 소음','응급 회복','저주 부적 소멸','강화 가위날','죄악 자원'])
    keys={rule['key'] for rule in rules if rule['at'] not in ('constant','coinPlan')}
    return sorted(k for k in keys-direct if not k.endswith((' 증가',' 감소',' 약화',' 강화',' 취약',' 보호')))
