import { buildFloor, floors, names, pick, rates, type Stage } from './content'
import { createRandom } from './random'

export type Phase='route'|'prep'|'battle'|'result'|'won'|'lost'
export interface Identity {cost:number; sync:number; sp:number}
export interface Member { active:number; bag:Identity[] }
export interface Offer { owner:number; cost:number; sold:boolean }
export interface Summary { outcome:'clear'|'retry'|'lost'; base:number; streak:number; intact:number; interest:number; xp:number; broken:string[]; note:string }
export interface Game {
  version:1; phase:Phase; floor:number; next:number; index:number; stages:Stage[]
  team:Member[]; coins:number; xp:number; streak:number; retreats:number
  offers:Offer[]; locked:boolean; seed:number; energy:number; summary?:Summary
}
export const level=(g:Game)=>Math.min(65,1+Math.floor(g.xp/4))
export const shopTier=(g:Game)=>Math.floor(level(g)/10)
export const current=(g:Game)=>g.stages[g.index]!
export const equipped=(m:Member)=>m.bag.find(id=>id.cost===m.active)
export const fee=(g:Game)=>3+2*g.retreats
export const deployed=(g:Game)=>g.team.filter(m=>equipped(m)).length
export const choices=(g:Game)=>g.stages.slice(g.next,g.next+4)
export const income=(r:Summary)=>r.base+r.streak+r.intact+r.interest
const identity=(cost:number)=>({cost,sync:1,sp:0})
export function newGame(seed:number):Game {
  const rng=createRandom(seed)
  const team=names.map(()=>({active:1,bag:[identity(1)]}))
  const pool=team.slice()
  for(let i=0;i<3;i++){
    const m=pool.splice(Math.floor(rng()*pool.length),1)[0]!
    m.active=2
    m.bag=[identity(2)]
  }
  return {version:1,phase:'route',floor:0,next:0,index:-1,stages:buildFloor(0,seed),
    team,coins:10,xp:0,streak:0,retreats:0,offers:[],locked:false,seed:seed+1,energy:0}
}
function refresh(g:Game){
  const rng=createRandom(g.seed++)
  const buckets=rates[shopTier(g)]!.map((weight,i)=>({
    weight,cost:i+1,owners:g.team.flatMap((m,j)=>m.bag.some(b=>b.cost===i+1&&b.sync===4)?[]:[j])
  })).filter(b=>b.weight&&b.owners.length)
  const total=buckets.reduce((v,b)=>v+b.weight,0)
  g.offers=total?Array.from({length:8},()=>{
    let roll=rng()*total
    const b=buckets.find(x=>(roll-=x.weight)<0)!
    return {owner:pick(b.owners,rng),cost:b.cost,sold:false}
  }):[]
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
  const m=g.team[o.owner]!, id=m.bag.find(x=>x.cost===o.cost)
  if(o.sold)return '구매 완료'
  if(id?.sync===4)return '최대 동기화'
  if(!id && m.active===0 && m.bag.length>=4)return '예비 가득 참'
  if(g.coins<o.cost)return '코인 부족'
  return ''
}
export function buy(g:Game,i:number){
  const o=g.offers[i]
  if(g.phase!=='prep'||!o||unavailable(g,o))return
  g.coins-=o.cost;o.sold=true
  const m=g.team[o.owner]!, id=m.bag.find(b=>b.cost===o.cost)
  if(id)id.sync++
  else {
    m.bag.push(identity(o.cost))
    if(!m.active)m.active=o.cost
  }
}
export function equip(g:Game,owner:number,cost:number){
  const m=g.team[owner]
  if(g.phase!=='prep'||!m||(!cost?m.bag.length>4:!m.bag.some(b=>b.cost===cost)))return
  m.active=cost
}
export function sell(g:Game,owner:number,cost:number){
  const m=g.team[owner],id=m?.bag.find(x=>x.cost===cost)
  if(g.phase!=='prep'||!m||!id||g.team.reduce((a,x)=>a+x.bag.length,0)<=1)return
  g.coins+=cost*id.sync
  m.bag=m.bag.filter(x=>x!==id)
  if(m.active===cost)m.active=m.bag[0]?.cost??0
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
  if(alt&&s.event)g.energy+=3
  g.coins+=base;g.xp+=xp
  g.summary={outcome:'clear',base,streak:0,intact:0,interest:0,xp,broken:[],note:alt&&s.event?'E.G.O 자원 +3':''}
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
