import { ego, emptyStock, type Ego } from './data'
import { adjust, blocked, living, type Action, type Battle, type Cast, type Fighter } from './fighter'

export const canPay=(b:Battle,cost:number[])=>cost.length===7&&cost.every((n,i)=>n<=b.energy[i]!)
export const risk=(sp:number)=>sp<=-45?1:sp<=-34?.75:sp<=-23?.25:0
export const paymentFor=(u:Fighter,e:Ego)=>e.id===20611&&(u.state.now['닳아버린 긍지']?.power??0)>=999&&u.state.ego.includes(20611)?emptyStock():e.cost
export const available=(b:Battle,u:Fighter,e:Ego)=>
  !u.enemy&&!u.state.now['탈의실']&&u.egos.includes(e.id)&&!blocked(u,b.turn)&&!b.used.includes(e.id)&&
  canPay(b,paymentFor(u,e))&&living(b.foes).length>0

// 피아식별과 정렬은 예약할 때 결정한다. 모든 대상이 사라진 경우에만 재선정한다.
function targets(b:Battle,c:Cast,count:number,manual?:Fighter){
  const pool=living(c.enemyOnly?b.foes:[...b.allies,...b.foes]).filter(u=>u!==c.user)
  const key=c.priority
  function score(u:Fighter){
    if(key.includes('속도'))return -u.speed
    if(key.includes('정신력'))return -u.sp
    if(key.includes('체력'))return key.includes('낮은')?u.hp:-u.hp
    return 0
  }
  return pool.map(u=>({u,score:score(u),tie:b.rng()})).sort((a,z)=>{
    if(a.u===manual||z.u===manual)return a.u===manual?-1:1
    if(key.includes('아군 우선')&&a.u.enemy!==z.u.enemy)return a.u.enemy?1:-1
    return a.score-z.score||a.tie-z.tie
  }).slice(0,Math.max(1,count)).map(x=>x.u)
}
function enqueue(b:Battle,u:Fighter,e:Ego,mode:Cast['mode'],cost:number[],sp:number,manual?:Fighter){
  const skill=mode==='각성'?e.awake:e.corrode!
  const stable=mode==='안정 오버클록'
  const indiscriminate=skill.target.includes('피아식별불가')&&!skill.target.includes('표기 없음')
  const enemyOnly=stable||!indiscriminate||e.id===20303||e.id===20502
  const c:Cast={user:u,id:e.id,mode,payment:cost,spent:u.sp,enemyOnly,targets:[],priority:skill.target}
  c.targets=targets(b,c,skill.weight,enemyOnly&&mode!=='침식'?manual:undefined)
  const target=c.targets[0]
  if(!target)return false
  cost.forEach((n,i)=>b.energy[i]!-=n)
  adjust(u,-sp);c.spent-=u.sp
  b.used.push(e.id)
  const action:Action={ally:{unit:u,skill},target,guard:false,cast:c}
  const at=b.queue.findIndex(q=>!q.cast&&q.ally?.unit===u)
  if(at>=0){
    const prev=b.queue[at]!
    action.firstSlot=prev.firstSlot;action.personalFirst=prev.personalFirst;action.lastSlot=prev.lastSlot
    if(prev.foe){prev.ally=undefined;prev.guard=false}
    else b.queue.splice(at,1)
  }
  const opp=b.queue.find(q=>!q.cast&&q.foe?.unit===target)
  if(opp&&u.speed>target.speed&&!skill.free&&!opp.foe!.skill.free){
    action.foe=opp.foe
    if(opp.ally){opp.foe=undefined;opp.target=target;opp.guard=false}
    else b.queue.splice(b.queue.indexOf(opp),1)
  }
  // 이미 예약한 E.G.O를 다른 예약이 덮어쓰지 않는다.
  const pos=b.queue.findIndex(q=>!q.cast)
  b.queue.splice(pos<0?b.queue.length:pos,0,action)
  b.logs.unshift(`${u.name} · ${e.name} ${mode} 예약 → ${c.targets.map(t=>t.name).join(', ')}`)
  return true
}
export function reserve(b:Battle,owner:number,id:number,target:number,over=false){
  const u=b.allies.find(a=>a.owner===owner),e=ego(id),enemy=b.foes[target]
  if(!u||!available(b,u,e)||!enemy?.hp||over&&!e.corrode)return false
  if(over){
    if(!canPay(b,e.cost))return false
    const stable=canPay(b,e.overCost)
    return enqueue(b,u,e,stable?'안정 오버클록':'불안정 오버클록',stable?e.overCost:e.cost,stable?e.overSp:e.rage,enemy)
  }
  const corrode=e.corrode&&b.rng()<risk(u.sp-e.sp)
  return enqueue(b,u,e,corrode?'침식':'각성',paymentFor(u,e),corrode?e.rage:e.sp,enemy)
}
export function panicCast(b:Battle,u:Fighter,e:Ego){
  return enqueue(b,u,e,'침식',emptyStock(),0)
}
export function refund(b:Battle,c:Cast){
  c.payment.forEach((n,i)=>b.energy[i]!+=n)
  adjust(c.user,c.spent)
  b.logs.unshift(ego(c.id).name+' 취소 · 자원과 정신력 반환')
}
export function validTargets(b:Battle,c:Cast){
  if(!c.user.hp||!living(b.foes).length)return []
  const active=living(c.targets)
  if(active.length)return active
  c.targets=targets(b,c,c.targets.length)
  return c.targets
}
