import { ego, egos, egoPrice, emptyStock, identity, profiles, starter, sins } from './data'
import { buildFloor, floors, names, pick, rates, type Stage } from './content'
import { createRandom } from './random'

export type Phase='route'|'prep'|'battle'|'result'|'won'|'lost'
export interface Identity {id:number; sync:number; sp:number}
export interface Member { active:number; bag:Identity[]; owned:number[]; selected:number[] }
export interface Offer { id:number; kind:"identity"|"ego"; owner:number; cost:number; sold:boolean }
export interface Summary { outcome:'clear'|'retry'|'lost'; base:number; streak:number; intact:number; interest:number; xp:number; broken:string[]; note:string }
export interface Game {
  version:2; phase:Phase; floor:number; next:number; index:number; stages:Stage[]
  team:Member[]; coins:number; xp:number; streak:number; retreats:number
  offers:Offer[]; locked:boolean; seed:number; energy:number[]; summary?:Summary
}
export const level=(g:Game)=>Math.min(65,1+Math.floor(g.xp/4))
export const shopTier=(g:Game)=>Math.floor(level(g)/10)
export const current=(g:Game)=>g.stages[g.index]!
export const equipped=(m:Member)=>m.bag.find(id=>id.id===m.active)
export const reserveLimit=4
export const reserveCount=(m:Member)=>m.bag.length-(equipped(m)?1:0)
export const fee=(g:Game)=>3+2*g.retreats
export const deployed=(g:Game)=>g.team.filter(m=>equipped(m)).length
export const choices=(g:Game)=>g.stages.slice(g.next,g.next+4)
export const income=(r:Summary)=>r.base+r.streak+r.intact+r.interest
const card=(id:number)=>({id,sync:1,sp:0})
export function newGame(seed:number):Game {
  const rng=createRandom(seed)
  const team=names.map((_,owner)=>{
    const id=profiles.find(x=>x.owner===owner&&x.name==='LCB 수감자')!.id
    const basic=starter(owner).id
    return {active:id,bag:[card(id)],owned:[basic],selected:[basic]}
  })
  const pool=team.slice()
  for(let i=0;i<3;i++){
    const m=pool.splice(Math.floor(rng()*pool.length),1)[0]!
    m.active=pick(profiles.filter(x=>x.owner===team.indexOf(m)&&x.cost===2),rng).id
    m.bag=[card(m.active)]
  }
  return {version:2,phase:'route',floor:0,next:0,index:-1,stages:buildFloor(0,seed),
    team,coins:10,xp:0,streak:0,retreats:0,offers:[],locked:false,seed:seed+1,energy:emptyStock()}
}
function refresh(g:Game){
  const rng=createRandom(g.seed++)
  const available=profiles.filter(x=>!g.team[x.owner]!.bag.some(b=>b.id===x.id&&b.sync===4))
  const extra=egos.filter(e=>!g.team[e.owner]!.owned.includes(e.id))
  const buckets=rates[shopTier(g)]!.map((weight,i)=>({
    weight,items:available.filter(p=>p.cost===i+1)
  })).filter(b=>b.weight&&b.items.length)
  const total=buckets.reduce((n,b)=>n+b.weight,0)
  g.offers=[]
  for(let i=0;i<8;i++){
    if(extra.length&&(!total||rng()<0.15)){
      const e=extra.splice(Math.floor(rng()*extra.length),1)[0]!
      g.offers.push({kind:'ego',id:e.id,owner:e.owner,cost:egoPrice(e),sold:false})
    }else if(total){
      let roll=rng()*total
      const p=pick(buckets.find(x=>(roll-=x.weight)<0)!.items,rng)
      g.offers.push({kind:'identity',id:p.id,owner:p.owner,cost:p.cost,sold:false})
    }
  }
}
export function setEgo(g:Game,id:number){
  if(g.phase!=='prep')return
  const e=ego(id),m=g.team[e.owner]!
  if(m.owned.includes(id))m.selected=[...m.selected.filter(k=>ego(k).tier!==e.tier),id]
}
export function enter(g:Game,i:number){
  if(g.phase!=='route'||i<g.next||i>=g.next+4||!g.stages[i])return
  g.phase='prep';g.index=i;g.retreats=0;g.summary=undefined
  if(!g.locked)refresh(g)
}
export function reroll(g:Game){
  if(g.phase!=='prep'||g.locked||g.coins<2)return
  g.coins-=2;refresh(g)
}
export function train(g:Game){
  if(g.phase!=='prep'||g.coins<4||level(g)>=65)return
  g.coins-=4;g.xp+=4
}
export function unavailable(g:Game,o:Offer){
  const m=g.team[o.owner]!, id=m.bag.find(x=>x.id===o.id)
  if(o.sold)return '구매 완료'
  if(o.kind==="ego")return m.owned.includes(o.id)?"보유 중":g.coins<o.cost?"코인 부족":""
  if(id?.sync===4)return '최대 동기화'
  if(!id && reserveCount(m)>=reserveLimit)return '예비 가득 참'
  if(g.coins<o.cost)return '코인 부족'
  return ''
}
export function buy(g:Game,i:number){
  const o=g.offers[i]
  if(g.phase!=='prep'||!o||unavailable(g,o))return
  g.coins-=o.cost;o.sold=true
  const m=g.team[o.owner]!, id=m.bag.find(b=>b.id===o.id)
  if(o.kind==='ego'){
    m.owned.push(o.id)
    setEgo(g,o.id)
    return
  }
  if(id)id.sync++
  else {
    m.bag.push(card(o.id))
    if(!m.active)m.active=o.id
  }
}
export function equip(g:Game,owner:number,key:number){
  const m=g.team[owner]
  if(g.phase!=='prep'||!m||(!key?m.bag.length>reserveLimit:!m.bag.some(b=>b.id===key)))return
  m.active=key
}
export function sell(g:Game,owner:number,key:number){
  const m=g.team[owner],id=m?.bag.find(x=>x.id===key)
  if(g.phase!=='prep'||!m||!id||g.team.reduce((a,x)=>a+x.bag.length,0)<=1)return
  g.coins+=identity(key).cost*id.sync
  m.bag=m.bag.filter(x=>x!==id)
  if(m.active===key)m.active=m.bag[0]?.id??0
}
export function launch(g:Game){
  if(g.phase==='prep'&&current(g).foes.length&&deployed(g))g.phase='battle'
}
// 전투 중 본체를 수정하지 않아 철수와 새로고침은 전투 직전 상태를 그대로 사용한다.
export function retreat(g:Game){
  if(g.phase!=='battle'||g.coins<fee(g))return
  g.coins-=fee(g);g.retreats++;g.phase='prep'
}
export function resolveVisit(g:Game,alternative=false){
  if(g.phase!=='prep'||current(g).foes.length)return
  const s=current(g)
  const alt=alternative&&s.kind==='event'
  const base=alt?0:s.reward, xp=alt&&!s.event?6:0
  const gift=Math.abs(g.seed)%sins.length
  if(alt&&s.event)g.energy[gift]!+=3
  g.coins+=base;g.xp+=xp
  g.summary={outcome:'clear',base,streak:0,intact:0,interest:0,xp,broken:[],note:alt&&s.event?sins[gift]+' +3':''}
  g.phase='result'
}
export function settle(g:Game,win:boolean,broken:string[]){
  if(g.phase!=='battle')return
  const s=current(g)
  g.streak=win?g.streak+1:0
  const r:Summary={
    outcome:win?'clear':g.team.some(m=>m.bag.length)?'retry':'lost',
    base:win?s.reward:0,streak:Math.min(3,Math.floor(g.streak/2)),
    intact:win&&!broken.length?1:0,
    interest:win&&s.kind!=='boss'?Math.min(5,Math.floor(g.coins/10)):0,
    xp:win?s.xp:0,broken,note:''
  }
  g.coins+=income(r);g.xp+=r.xp;g.summary=r;g.phase='result'
}
export function advance(g:Game){
  if(g.phase!=='result'||!g.summary)return
  if(g.summary.outcome==='lost'){g.phase='lost';return}
  if(g.summary.outcome==='retry'){g.phase='prep';return}
  if(current(g).kind==='boss'){
    if(g.floor===floors.length-1){g.phase='won';return}
    g.stages=buildFloor(++g.floor,g.seed++);g.next=0
  }else g.next=g.index+1
  g.index=-1;g.phase='route'
}
