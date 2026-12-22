"""Compile clauses that depend on an earlier line in the same passive cell."""

def effect(at, key, amount=1, to='self', **opts):
    return dict(at=at, key=key, amount=amount, to=to, **opts)


def contextual(name, text, rules):
    def keep(*keys):
        return [r for r in rules if r['key'] not in keys]

    def trait(key, n=1, **opts):
        return effect('constant', key, n, **opts)

    if name=='담요 덮어주기':
        return [trait('원호 첫 보호',to='all')]
    if name=='시동[始動]':
        return [effect('start','대[待]',when='복귀한 턴',once='turn')]
    if name=='여환[餘桓]':
        return [effect('start','원[援]',to='ally',sort='returned',when='복귀한 턴',once='turn')]
    if name=='딸램… 고맙다.':
        return [trait('중지 가족 처치')]
    if name=='흑수군주':
        return [trait('흑수 존명'),effect('entry','모든 흑수의 주인',formula='흑수 인원'),
                effect('death','사중구활[死中求活]',when='흑수 사망'),effect('death','정신력 회복',20,when='흑수 사망')]
    if name.startswith('망양지탄'):
        return [trait('존명 침잠'),effect('start','발각[發角]',3,when='복귀한 턴')]
    if name=='뱀과 같이 유연하고 늘어나며 급작스럽게':
        return [effect('start','호흡',2,'ally',sort='returned')]
    if name in ('반복 지식','성실한 배움'):
        repeated=name=='반복 지식'
        return [effect('discard','보호막',5 if '5 x' in text else 3,'ally',percent=True,sort='speed' if repeated else 'max',
                       high=True,turnLimit=2 if repeated else 1,formula='버린 등급')]
    if name=='자율 학습 지시':
        return [trait('자율 학습')]
    if name=='열쇠 들여다보기':
        return [trait('버림 피해량'),*([trait('동료 지식')] if '자신을 제외한' in text else [])]
    if name=='비워낸 생각':
        return keep('충전 역장')+[trait('충전 소모 역장', 3)]
    if name=='가라앉는 지식':
        return [effect('hurt','침잠',to='target',turnLimit=4,formula='보호막 추가' if '보호막' in text else '')]
    if name=='자가충전':
        return [effect('after','충전',count=True)]+([effect('after','충전',to='ally',sort='random',count=True)] if '무작위' in text else [])
    if name=='버틀러식 대응':
        return [effect('win','침잠',to='target',turnLimit=3,formula='저택의 메아리 추가' if '저택의 메아리' in text else '')]
    if name=='전류 해체':
        high='2 + 충전' in text
        return rules+[effect('kill','충전',to='pair',other=True,sort='chargePriority',n=2 if high else 1,
                             formula='처치 충전',cap=5 if high else 3,count=True)]
    if name=='해체 보조 전류':
        return [dict(r,sort='chargePriority') for r in rules]
    if name=='불나방':
        return keep('화상')+[effect('start','화상',30,formula='화상 보충',once='battle'),effect('ownDeath','불나방 분배',to='enemies')]
    if name=='시노유미':
        return [trait('시노유미 호흡',3 if '3회' in text else 2)]
    if name=='수행자의 검':
        return [trait('지령 대상 적중')]
    if name=='함께 쉬는 숨':
        return [trait('동료 호흡 나눔',5 if '5회' in text else 3)]
    if name=='말레우스 프로미시오니스':
        return keep('보존')+[trait('약속된 못 비용'),effect('entry','보존',10,count=True),effect('entry','충전',2,'renoir',other=True,count=True)]
    if name=='새벽에 등을 맞대고':
        return [trait('정오 연계',1 if '1코인' in text else 2)]
    if name=='차원 마검':
        return [dict(r,turnLimit=3) for r in rules]
    if name=='담.탐' and '회복 전' in text:
        return [effect('end','호흡',next=True,when='담탐 최대 정신력')]+rules
    if name=='화전' and '2회' in text:
        return [dict(r,once='',turnLimit=2) for r in rules]
    if name=='집안일 끝내기' and '호흡' in text:
        return [effect('hit',k,cond='버.표',op='≥',threshold=1,turnLimit=3,next=k=='신속',count=k=='호흡') for k in ['호흡','신속']]
    if name=='청소 지휘':
        return [effect('win','호흡',to='ally',sort='order',high=True,count=True,turnLimit=3)]+[dict(r,high=True) for r in keep('호흡')]
    if name=='쓰러질 수조차 없게 붙드는 손아귀':
        return [effect('ownDeath','경멸 전파',to='gaze',n=3),trait('시선 흐트러짐')]
    if name=='그건 흐르고 울린다':
        return [effect('hit','출혈',to='target',once='targetTurn',formula='기존 상태 횟수'),
                effect('hurt','진동',to='target',turnLimit=3,formula='기존 상태 횟수')]
    if name=='되먹임':
        return [effect('hurt','진동',2,'target',when='보호막 피격',turnLimit=2,perTarget=True)]
    if name=='견뎌내기':
        return [dict(r,turnLimit=6) for r in rules]
    if name in ('추모','돌아가야 할 곳') and '검계' in text:
        return keep('본국검술')+[trait('검계 추모')]
    if name in ('암림출아[暗林出牙]','투계[鬪鷄]') and '복귀' in text:
        result=[dict(r,when='복귀한 턴') if r['key'] in ('호흡','화상') else r for r in rules]
        if '화상 부여 +1' in text:result.append(trait('존명 화상'))
        if '혈염 [血炎]' in text:result.append(effect('start','혈염 [血炎]',3,when='복귀한 턴'))
        if '사완 3' in text:result.append(effect('start','사완',3,when='복귀한 턴'))
        return result
    if name=='유쾌한 사냥법':
        return keep('파열')+[effect('hit','파열',3,'target',when='사용 시 출혈',turnLimit=2 if '2회' in text else 1)]
    if name=='혈귀 공략 교본 - 지혈':
        return [effect('start','출혈',-2,'ally',sort='bleedTotal',count=True),
                effect('hit','방어 레벨 감소',1,'target',sort='speed',high=True,cond='파열',threshold=1,op='≥',turnLimit=2)]
    if name=='뇌파 충전 집속 뿔':
        return rules+[trait('충전 침잠 강화',2 if '충전 2당' in text else 1)]
    if name=='뛰어다니는 관객은 의자에 앉아 감상하시죠':
        return [effect('end',key,n,'fastestEnemy',count=key=='출혈',next=True) for key,n in [('출혈',1),('공격 레벨 감소',2)]]
    if name=='퇴로를 녹여둘게요':
        return rules+[effect('win','화상 추격',to='target',sort='speed',high=True,when='화상 계열',once='turn')]
    if name=='풀 뜯을 준비':
        return rules+[effect('start','충전',count=True,next=True,resScale=0)]
    if name=='본능적 간파' and '4명' in text:
        return rules+[trait('세븐 협회 연계')]
    if name=='울고 또 울어라':
        return rules+[trait('정신력 없는 적 침잠',to='ally',sort='sp',high=True)]
    if name=='정밀 조준':
        more=[effect('start','호흡',3,'ally',sort='poise',when='공격 미예정')] if '가장 낮은' in text else []
        return keep('호흡')+more+[effect('end',k,n,next=True,when='공격 미사용') for k,n in [('호흡',10),('관통 위력 증가',1)]]
    if name=='재회[再会] - 엄지':
        return [trait('엄지 재회')]
    if name=='크랲 파쇄':
        return [dict(r,to='target') for r in rules]
    if name=='피쿼드호의 선장':
        return [effect('after','선장 처치 보상',4 if '호흡' in text else 1,when='대상 사망')]
    if name.startswith('파흡자환'):
        return rules+[trait('공격 우위 파열')]
    if name=='성탄절 장식된 뿔':
        return rules+[trait('성탄절 침잠')]
    if name=='살수' and '50%' in text:
        return rules+[trait('동료 호흡 횟수')]
    if name=='사수의 파이프':
        return [dict(r,divisor=2 if '/2' in text else 1,formula='호흡 턴 상한') for r in rules]
    if name=='돈키호테류 경혈 8식 가위':
        return rules+[effect('after','이발사 출혈',to='ally',sort='speed',high=True,when='대상 사망')]
    if name=='흑운도' and '합 승리 시 출혈' in text:
        return [dict(r,turnLimit=3) for r in rules]
    if name=='나만 살아남아버렸어...':
        return rules+[effect('breakOrKill','화상',2,'lowestBurn',n=2,count=True,when='잔여 연료와 대상 화상',sort='burnCount',once='turn')]
    if name=='끈질긴 생명력':
        return rules+[trait(k) for term,k in [('고전압 외피','역장 외피 변환'),('자가 충전','치명상 자가 충전')] if term in text]
    if name=='앞으로 나서게. 지원하도록 하지.':
        return rules+[effect('end','교류 분배',2 if '올림' in text else 3)]
    if name=='스티그마 공방 의체':
        return [dict(r,to='target',sort='health',high=True) for r in rules]
    return rules
