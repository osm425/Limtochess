import type {Context} from './effects'
import type {Effect} from './data'
import {living,type Battle,type Fighter} from './fighter'
import {power,side} from './status'
import {uses} from './unique'

export function meets(b:Battle,c:Context,r:Effect,coin:number){
  const {user:u,target:v,skill:s}=c
  if(r.kindId!==undefined&&s?.type!==r.kindId||r.sinId!==undefined&&s?.sin!==r.sinId)return false
  switch(r.when){
    case undefined:return true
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
    case '수비':return s===u.guard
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
export function multiplierFor(b:Battle,u:Fighter,r:Effect){
  if(r.resScale!==undefined){
    const n=b.resonance?.[r.resScale]??0
    return r.absolute&&n<3?0:Math.floor(n/(r.divisor??1))
  }
  switch(r.formula){
    case '약지 아군 최대 5명':return Math.min(5,living(side(b,u)).filter(x=>x.tags.includes('약지')).length)
    case '다른 아군 최대 3명':return Math.min(3,living(side(b,u)).length-1)
    case '이번 턴 사망 아군':return side(b,u).filter(x=>x.state.dead===b.turn).length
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
