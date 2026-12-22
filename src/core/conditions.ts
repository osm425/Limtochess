import {isGuard} from './fighter'
import type {Context} from './effects'
import {effects,type Effect,type Skill} from './data'
const charge=['충전','맥동','표류 관성','생체 재료','보존','깊은 눈물']
import {living,type Battle,type Fighter} from './fighter'
import {power,side,count,hasForm} from './status'
import {uses} from './unique'

export function charging(s:Skill){
  return s.effects?.some(i=>{const r=effects[i]!;return r.to==='self'&&r.amount>0&&charge.includes(r.key)})
}
export function vulnerable(c:Context,v:Fighter){
  const s=c.skill
  return !!s&&((v.resist[s.type]??1)>1.5||(v.sins[s.sin]??1)>1.5)
}
export function meets(b:Battle,c:Context,r:Effect,coin:number){
  const {user:u,target:v,skill:s}=c
  if(r.kindId!==undefined&&s?.type!==r.kindId||r.sinId!==undefined&&s?.sin!==r.sinId)return false
  switch(r.when){
    case '일방 공격':return c.won===undefined
    case '합 승리 후':return !!c.won
    case '앞면 판정':return !!c.head
    case '치명타 처치':return !!c.criticalHit
    case '피격 직전':return true
    case '담탐 최대 정신력':return u.sp===45&&power(u,'호흡')>=7
    case '사용 시 출혈':return !!c.spent.startedBleeding
    case '패닉 타입 변경':return ['파쇄흔','고독','다가오는 파탄','저택의 메아리','푸른 모래'].some(k=>power(v,k))
    case '왼쪽 버림':return !!c.personalFirst
    case '흑수 사망':return v.tags.includes('흑수')
    case '복귀한 턴':return u.state.limit.returnTurn===b.turn
    case '공격 미예정':return !b.queue.some(q=>q.ally?.unit===u&&!q.guard&&q.ally.skill.type>=0)
    case '공격 미사용':return !u.state.round.attackUsed
    case '잔여 연료와 대상 화상':return !!power(v,'화상')&&!!(power(u,'12구산 연료')||power(u,'과열 연료'))
    case '보호막 피격':return !!c.hitShield
    case '검 봉인 해제':return !!power(u,'1단계 봉인 해제')||r.amount===2&&!!power(u,'2단계 봉인 해제')
    case '충전 횟수 5~9':return count(u,'충전')>=5&&count(u,'충전')<10
    case '작열 진동 10 이상':return hasForm(v,'작열')&&power(v,'진동')>=10
    case '첫 코인 아군 처치 없음':return !c.spent.allyKill
    case '첫 코인 아군 처치':return !!c.spent.allyKill
    case '전장 파악 미획득':return !u.state.round.scouted
    case '해금 II 미만':return !power(u,'해금 - II')&&!power(u,'해금 - III')
    case '강제 해금':return !!(power(u,'해금 - I')||power(u,'해금 - II'))&&!power(u,'해금 - III')
    case '실 없음':return !['욕망의 붉은 실','원망의 황금 실','안락의 푸른 실'].some(k=>power(u,k))
    case '해금 없음':return !['해금 - I','해금 - II','해금 - III'].some(k=>power(u,k))
    case '조준 유지':return !!power(u,'저격 자세')&&!u.state.round.attackedWithSkill
    case '저격 준비':return !power(u,'저격 자세')&&power(u,'화살 - 시')>0
    case '주살 있음':case '주살 없음':return Object.keys(v.state.now).some(k=>k==='주살'||k.startsWith('주살【'))===(r.when==='주살 있음')
    case '음수 코인':return !!s&&s.coins.some(n=>n<0)
    case '기본 파열':return !!s&&u.skills.includes(s)&&uses(s,['파열'])
    case '충전 소모 침잠':return !!s&&!c.ego&&uses(s,['침잠'])&&!!s.effects?.some(id=>effects[id]!.amount<0&&charge.includes(effects[id]!.key))
    case '아군 처치':return u.enemy===v.enemy&&u!==v
    case '자신을 조준':return !!u.state.round['targeted:'+v.key]
    case '20% 미만':return u.hp*5<u.max
    case '수비 사용':return !!s&&isGuard(u,s)
    case undefined:return true
    case '정신력 20 이상':return u.sp>=20
    case '정신력 -10 이하':return u.sp<=-10
    case '정신력 음수':return u.sp<0
    case '체력 손실':return u.hp<u.max
    case '체력 절반 이하':return u.hp*2<=u.max
    case '체력 12~24%':return u.hp*100>=u.max*12&&u.hp*100<=u.max*24
    case '체력 10~20%':return u.hp*10>=u.max&&u.hp*5<=u.max
    case '체력 16~20%':return u.hp*100>=u.max*16&&u.hp*5<=u.max
    case '황금 시간 이후':return !!u.state.limit.golden
    case '이번 턴 흐트러짐':return u.state.limit.broken===b.turn||u.stagger===b.turn+1
    case '충전 획득 피격':return !!c.incoming?.effects?.some(id=>{const fx=effects[id]!;return charge.includes(fx.key)&&fx.amount>0&&fx.to==='self'})
    case '수적 열세':return living(side(b,u)).length<living(u.enemy?b.allies:b.foes).length
    case '혈귀 또는 피주머니':return /혈귀|피주머니/.test(v.tags+v.name)||v.passives.some(t=>t.name==='피주머니')
    case '파열 대체':return c.replaceRupture=power(v,'파열')>=10
    case '침잠과 정신력 -15 이하':return !!power(v,'침잠')&&v.sp<=-15
    case '모두 앞면':return !!c.allHeads
    case '모두 앞면 적중':return !!c.allHeads&&c.landed===s?.coins.length
    case '5합 이상':return (c.rounds??0)>=5
    case '적중 성공':return !!u.state.round.hit
    case '홍루 적중':return !!u.state.round.hongLu
    case '미적중':return !u.state.round.hit
    case '공격자 2명 이상':return (u.state.round.attackers??0)>=2
    case '전원 공격 대상':return !!u.state.round.attackers&&u.state.round.attackers===living(u.enemy?b.allies:b.foes).length
    case '자해 사망':return !!u.state.round.selfDeath
    case '체력 우위 합 강화':return !!c.spent.healthClash
    case '참격 에고 합':return !!c.opposingEgo&&c.incoming?.type===0
    case '체력 또는 보호막 피해':return !!(c.damage||c.hitShield)
    case '기본 공격':return !!s&&u.skills.includes(s)
    case '직전 턴 패닉 해제':return b.turn>1&&u.panicTurn===b.turn-1
    case '홍루 미적중 및 체력 70% 이상':return !u.state.round.hongLu&&u.hp*10>=7*u.max
    case '홍루 미적중 및 체력 70% 미만':return !u.state.round.hongLu&&u.hp*10<7*u.max
    case '체력 손실 및 대상 출혈':return u.hp<u.max&&power(v,'출혈')>0
    case '직전 턴 진동 폭발':return u.state.limit.lastBurst===b.turn-1
    case '직전 턴 흐트러짐 유발':return u.state.limit.lastBreak===b.turn-1||u.state.limit.priorBreak===b.turn-1
    case '이전 턴까지 아군 사망':return side(b,u).some(x=>x.state.dead>0&&x.state.dead<b.turn)
    case '체력 30% 이하':return u.hp*10<=3*u.max
    case '침잠 스킬':return uses(s,['침잠','고독','잔향','나비'])
    case '맥동 10 미만 기본 공격':return !!s&&u.skills.includes(s)&&count(u,'맥동')<10
    case '새단장 기본 공격':return !!s&&u.skills.includes(s)&&!!power(u,'새단장')
    case '충전 스킬':return uses(s,charge)
    case '세븐 약점':return u.tags.includes('세븐')&&!!s&&((v.resist[s.type]??1)>1||(v.sins[s.sin]??1)>1)
    case '취약 속성':return vulnerable(c,v)
    case '화상 계열':return !!(power(v,'화상')||power(v,'흑염')||power(v,'새벽불'))
    case '기본 공격과 파열 또는 침잠 2회':return !!s&&u.skills.includes(s)&&Math.max(count(v,'파열'),count(v,'침잠'))>=2
    case '탄환 스킬':return !!s?.effects?.some(i=>effects[i]?.key==='탄환'&&effects[i]!.amount<0)&&!!(power(u,'탄환')||u.profile===10611)
    case '수비 또는 최대 체력':return v.hp===v.max||!!v.state.round.defended
    case '수비한 대상':return !!v.state.round.defended
    case '르루주 기본 공격':return !!s&&u.skills.includes(s)&&u.tags.includes('르루주')
    case '허기 100 이상':return !power(u,'고귀한 품격')&&power(u,'끊임없는 허기')>=100
    case '모든 적보다 빠름':return living(u.enemy?b.allies:b.foes).every(m=>u.speed>m.speed)
    case '에고':return !!c.ego
    case '나비 보유 대상':return !!v.state.now['나비']
    case '침잠과 나비 15 이상':return power(v,'침잠')+power(v,'나비')+count(v,'나비')>=15
    case '엄숙한 애도 기본 공격':return u.profile===10110&&!!s&&u.skills.includes(s)
    case '질투 완전 공명':return (b.resonance?.[6]??0)>=3
    case '참격 또는 질투 처치':return !v.hp&&(s?.type===0||s?.sin===6)
    case '파열 15 이상 또는 치명타':return !!c.criticalHit||power(v,'파열')>=15
    case '네 번째 스킬':return u.state.limit.skills===4
    case '10% 초과 회복':return (u.state.round.healed??0)>u.max*.1
    case '공명 4 이상':return Math.max(...b.resonance??[],0)>=4
    case '질투 공명 4 이상':return (b.resonance?.[6]??0)>=4
    case '피격 예정 2회 이상':return (u.state.round.focus??0)>=2
    case '검계 사망':return v.tags.includes('검계')
    case '홀수 턴':return b.turn%2===1
    case '짝수 턴':return b.turn%2===0
    case '기사의 수호 사망':return !!power(v,'기사의 수호')
    case '화상 또는 질투':return s?.sin===6||uses(s,['화상','흑염','새벽불'])
    case '호흡 진동 단일 기본 공격':return !!s&&u.skills.includes(s)&&s.weight===1&&u.skills.some(t=>uses(t,['호흡','진동']))
    case '보호막과 울음 방울':return !!power(u,'보호막')&&!!power(u,'울음 방울')
    case '둘 중 체력 33% 미만':return Math.min(u.hp/u.max,v.hp/v.max)<.33
    case '흐트러짐 또는 사망':return !v.hp||v.stagger>=b.turn
    case '탐식 완전 공명 확률':return (b.resonance?.[3]??0)>=3&&b.rng()<(b.resonance?.[3]??0)*.08
    case '대상 사망':return !v.hp
    case '충전 3과 충전 화상 기본 공격':return !!s&&u.skills.includes(s)&&power(u,'충전')>=3&&uses(s,[...charge,'화상'])
    case '패닉 또는 침식':return v.panicTurn===b.turn||!!v.state.round.corroded
    case '흐트러짐과 칼집 40':return u.stagger===b.turn&&power(u,'칼집 속 사람')>=40
    case '정신력 감소':return !!u.state.round.spLoss
    case '정신력 감소와 화상 스킬':return !!u.state.round.spLoss&&u.skills.some(t=>uses(t,['화상']))
    case '저체력 속도 변동':return u.hp*2<u.max&&Math.abs(u.speed-(u.state.limit.prevSpeed??u.speedRange[0]!))>=3
    case '혼자 생존':return living(side(b,u)).length===1
    case '충전 획득 기본 공격':return !!s&&u.skills.includes(s)&&!!charging(s)
    case '같은 소속 아군':return living(side(b,u)).some(t=>t!==u&&u.tags.split(' / ').some(tag=>tag&&t.tags.split(' / ').includes(tag)))
    case '마지막 슬롯 마지막 코인':return !!c.lastSlot&&s?.coins.length===coin
    case '충전 기본 공격 마지막 코인':return !!s&&s.coins.length===coin&&u.skills.includes(s)&&!!charging(s)
    case '피해 없음':return !c.damage
    case '해당 에고 사용':return !!u.state.round['ego:20208']
    case '마지막 슬롯':return !!c.lastSlot
    case '첫 슬롯':return !!c.firstSlot
    case '저체력 나사빠진 일격':return !!c.ego&&u.state.limit.lastEgo===20502&&u.hp<u.max*.25
    case '절반 미만':return u.hp*2<u.max
    case '대상 체력 피해':return v.state.damage>0
    case '단독 적 첫 슬롯':return !!c.personalFirst&&living(u.enemy?b.allies:b.foes).length===1
    case '분노 색욕 첫 기본 공격':return !!c.personalFirst&&!!s&&u.skills.includes(s)&&[0,1].includes(s.sin)
    case '나를 노린 적':return !!u.state.round['targeted:'+v.key]
    case '피해 또는 부정 효과':return !!(u.state.round.spLoss||u.state.damage||u.state.round.hadDebuff||Object.keys(u.state.now).some(k=>/화상|출혈|파열|침잠|속박|마비|감소|약화|취약/.test(k)))
    case '료슈 흉통':return !!c.ego&&u.state.limit.lastEgo===20408
    case '적 대상':return v.enemy!==u.enemy
    case '빈사':return u.hp*10<=u.max
    case '패닉':return u.panicTurn===b.turn
    case '최저 체력':return living(side(b,u)).every(m=>m.hp>=u.hp)
    case '사망자 존재':return [...b.allies,...b.foes].some(m=>m.state.dead===b.turn)
    case '홍루':return !v.enemy&&v.owner===5
    case '정신력 20 이상 적':return true
    case '시간 대여 없음':return !power(u,'T사의 시간 대여')
    case '체력 25% 미만':return u.hp*4<u.max
    case '방어 레벨 감소 4 이상':return power(v,'방어 레벨 감소')>=4
    case '광신 보유':return !!power(u,'광신')
    case '3회 이상 대상':return b.queue.filter(q=>q.target===u||q.ally?.unit===u&&q.foe||q.foe?.unit===u&&q.ally).length>=3
    case '최대 공명 3 이상':return Math.max(0,...b.resonance??[])>=3
    case '3코인부터':return coin>=3
    case '이전 턴 무피해':return b.turn>1&&!u.state.previousDamage
    case '대상 화상':return !!power(v,'화상')
    case '대상 출혈':return !!power(v,'출혈')
    case '더 높은 최대 체력':return v.max>u.max
    case '약점':return !!s&&((v.resist[s.type]??1)>1||(v.sins[s.sin]??1)>1)
    case '광역':return !!s&&s.weight+(c.mods['공격 가중치']??0)>1
    case '수비':return isGuard(u,s)
    case '가드':return s?.kind==='방어'
    case '회피':case '반격':return s?.kind===r.when
    case '첫 스킬':return s===u.skills[0]
    case '마지막 스킬':return s===u.skills.at(-1)
    case '대상 체력 25% 미만':return v.hp*4<v.max
    case '대상 정신력 음수':return v.sp<0
    case '더 낮은 정신력':return v.sp<u.sp
    case '흐트러짐 대상':return v.stagger>=b.turn
    case '진동 스킬':return uses(s,['진동'])
    case '파열 스킬':return uses(s,['파열'])
    case '흑운회 2명 이상':return living(side(b,u)).filter(m=>m.tags.includes('흑운회')).length>=2
    default:return false
  }
}
export function multiplierFor(b:Battle,u:Fighter,r:Effect,c:Context){
  if(r.resScale!==undefined){
    const n=b.resonance?.[r.resScale]??0
    return r.absolute&&n<3?0:Math.min(r.cap??Infinity,Math.floor(n/(r.divisor??1)))
  }
  switch(r.formula){
    case '파열 체력 손실':return Math.min(20,Math.floor((u.max-u.hp)*50/u.max))
    case '부정 3개당 2':return Math.min(2,Math.floor(Object.keys(c.target.state.now).filter(k=>/화상|출혈|파열|침잠|진동|속박|약화|마비|취약|감소|저주|못/.test(k)).length/3))
    case '체력 손실 15당':return Math.min(3,Math.floor((u.max-u.hp)*100/(15*u.max)))
    case '체력 손실 20당':return Math.min(3,Math.floor((u.max-u.hp)*5/u.max))
    case '사랑 최대 5':return Math.min(5,power(u,'사랑/증오'))
    case '음수 정신력':return Math.min(15,Math.max(0,Math.floor(-c.target.sp/3)))
    case '파열 침잠':return Math.min(15,Math.floor((power(c.target,'파열')+power(c.target,'침잠'))/2))*(c.target.mind==='있음'?1:2)
    case '호흡 초과 20':return Math.min(10,Math.max(0,power(u,'호흡')-20))
    case '호흡 3당':return Math.min(2,Math.floor(power(u,'호흡')/3))
    case '보존 최대 5':return Math.min(5,power(u,'보존'))
    case '충전 최대 5':return Math.min(5,power(u,'충전'))
    case '검계 아군':return Math.min(3,living(side(b,u)).filter(x=>x!==u&&x.tags.includes('검계')).length)
    case '오만 호흡':return Math.min(4,1+Math.floor((b.resonance?.[5]??0)/2))
    case '사완 최대 3':return Math.min(3,power(u,'사완'))
    case '에고 장비':return Math.min(3,living(side(b,u)).filter(x=>x.label.includes('E.G.O')).length)
    case '약지 아군 최대 5명':return Math.min(5,living(side(b,u)).filter(x=>x.tags.includes('약지')).length)
    case '다른 아군 최대 3명':return Math.min(3,living(side(b,u)).length-1)
    case '이번 턴 사망 아군':return side(b,u).filter(x=>x.state.dead===b.turn).length
    case '속도차 충전':return Math.min(20,Math.max(0,u.speed-c.target.speed)*power(u,'충전'))
    case '속도차 최대 5':return Math.min(5,Math.max(0,u.speed-c.target.speed))
    case '전원 속도 우위':{
      const speeds=living(u.enemy?b.allies:b.foes).map(x=>x.speed)
      return speeds.length&&living(side(b,u)).every(x=>x.speed>Math.max(...speeds))?Math.min(5,u.speed-Math.min(...speeds)):0
    }
    case '대상 주살 종류':return Math.min(5,Object.keys(c.target.state.now).filter(k=>k.startsWith('주살【')).length)
    case '다른 르루주 아군':return living(side(b,u)).filter(x=>x!==u&&x.tags.includes('르루주')).length
    case '질투 공명 최대 7':return Math.min(7,b.resonance?.[6]??0)
    case '누적 피해 20당':return Math.min(3,Math.floor((u.state.limit.damage??0)/20))
    case '사망 아군 2명당':return Math.min(5,Math.floor(side(b,u).filter(x=>!x.hp).length/2))
    case '코인 절반':return Math.ceil((c.skill?.coins.length??0)/2)
    case '속도 변동 두 배':return Math.min(5,Math.abs(u.speed-(u.state.limit.prevSpeed??u.speedRange[0]!))*2)
    case '부상 단계':return Math.min(3,Math.floor((u.max-u.hp)*100/u.max/(u.tags.includes('혈귀')?15:20)))
    case '진동 폭발 수':return Math.min(3,u.state.round.bursts??0)
    case '본인 완전 공명':{
      const n=Math.max(0,...b.queue.filter(q=>q.ally?.unit===u).map(q=>b.resonance?.[q.ally!.skill.sin]??0))
      return n>=3?n:0
    }
    case '합 우세':return c.advantage??0
    case '탐식 완전 공명 더하기 3':return 3+((b.resonance?.[3]??0)>=3?b.resonance![3]!:0)
    case '흉통 처치':return c.target.enemy===u.enemy?2:1
    case '생존 적':return living(u.enemy?b.allies:b.foes).length
    case '흑수 인원':return side(b,u).filter(x=>x.tags.includes('흑수')).length
    case '사망 아군':return side(b,u).filter(m=>!m.hp).length
    case '공격자 최대 5명':return Math.min(5,u.state.round.attackers??0)
    case '다른 아군':return living(side(b,u)).length-1
    case '백화 아군':return living(side(b,u)).filter(x=>x!==u&&x.passives.some(t=>t.name==='백화')).length
    case '청소부':return living(side(b,u)).filter(x=>x.name.includes('청소부')||x.passives.some(t=>t.name==='가족을 위하여')).length
    case '추억 공명':{
      const n=Math.max(0,...b.resonance??[])
      return Math.min(7,n&&b.resonance?.[5]===n?n*2:n+1)
    }
    default:return 1
  }
}
