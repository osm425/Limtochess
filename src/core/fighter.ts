import type {KeywordEvent} from './keywords'
import type { Random } from './random'
import { ego, enemy, identity, maxHp, names, starter, type Passive, type SanityRule, type Skill } from './data'
import { current, equipped, level, type Game } from './game'

export function draw(sync:number,r:number){
  return sync<3?(r<0.6?0:1):r<4/9?0:r<7/9?1:2
}

export type Stack={power:number;count:number;source?:string;forms?:string[];mixed?:boolean}
export function freshState(){
  return {pendingKeywords:[] as KeywordEvent[],lastTarget:"",lastAttacker:"",previousDamage:0,round:{} as Record<string,number>,stored:0,baseMax:0,now:{} as Record<string,Stack>,next:{} as Record<string,Stack>,limit:{} as Record<string,number>,
    bloodSpent:0,chargeSpent:0,damage:0,dealt:0,roseDamage:0,roseHits:0,venomHits:0,end:[] as {id:number;target:string}[],dead:0,staggerDamage:0,staggerPlus:0,ego:[] as number[]}
}
export type Fighter={
  constants?:{live?:Passive[];size:number;support?:Fighter['support'];supportSize:number;values:Record<string,number>}
  live?:Passive[];support?:{passive:Passive;id:number}[]
  state:ReturnType<typeof freshState>; passives:Passive[]
  key:string; profile?:number; owner:number; name:string; enemy:boolean; hp:number; max:number; sp:number
  level:number; sync:number; speed:number; slots:number; stagger:number
  speedRange:number[]; defense:number; resist:number[]; sins:number[]; breaks:number[]
  extra?:Record<string,Skill>;skills:Skill[]; guards?:Skill[]; guard?:Skill; pattern:number[]; rules:SanityRule[]
  mind:string; panic:string; panicTurn:number; tags:string; egos:number[]; label:string
}
export interface Move { unit:Fighter; skill:Skill }
export interface Cast {
  user:Fighter; id:number; mode:'각성'|'침식'|'안정 오버클록'|'불안정 오버클록'
  targets:Fighter[]; payment:number[]; spent:number; enemyOnly:boolean; priority:string
}
export const isGuard=(u:Fighter,s?:Skill)=>!!s&&(s===u.guard||!!u.guards?.includes(s))
export interface Action { defense?:Skill;protectedUnit?:Fighter; marked?:boolean;firstSlot?:boolean;lastSlot?:boolean;personalFirst?:boolean;follow?:boolean; ally?:Move; foe?:Move; target:Fighter; guard:boolean; cast?:Cast }
export interface Battle {
  keywordLog?:KeywordEvent[];keywordFrame?:KeywordEvent[]
  allies:Fighter[]; foes:Fighter[]; turn:number; step:'start'|'action'|'end'; queue:Action[]
  blood?:number;resonance?:number[]; shared?:boolean; predicting?:boolean
  logs:string[]; energy:number[]; used:number[]; rng:Random; last?:{from:string; to:string; damage:Record<string,number>; clash:boolean; defending?:string}
}
export const living=(group:Fighter[])=>group.filter(u=>u.hp>0)
export const chance=(u:Fighter)=>Math.min(.95,0.5+(u.sp+(u.state.round.headBonus??0))/100-(u.mind!=='있음'&&u.state.now['다가오는 파탄'] ? .1 : 0))
export const clamp=(n:number)=>Math.max(-45,Math.min(45,n))
export function adjust(u:Fighter,n:number){
  if(u.mind!=='있음'||!n)return
  if(u.live?.some(x=>x.name==='기계 정신')){u.sp=0;return}
  if(u.live?.some(x=>x.name==='단절'))n+=1
  if(n>0)n+=u.state.now['정신력 회복 효율']?.power??0
  if(n<0&&u.sp>-45)u.state.round.spLoss=1
  u.sp=clamp(u.sp+n-(n<0&&u.state.now['창백한 소음']?2:0))
  if(u.label==='E203-01')u.sp=Math.max(-15,u.sp)
}
export function morale(u:Fighter,event:'합 승리'|'합 패배'|'처치'|'아군 처치'|'사망',other:Fighter,rounds=1){
  if(u.mind!=='있음'||!u.hp)return
  const equal=other.level>=u.level
  if(u.enemy){
    // 적 시트에는 패닉 유형만 있어 변동량은 공통값을 사용한다.
    adjust(u,event==='합 승리'?10+2*(rounds-1):!equal?0:event==='처치'?10:event==='아군 처치'?5:event==='사망'?-10:0)
    return
  }
  const sp=u.sp
  for(const r of u.rules){
    let applies=false
    switch(r.event){
      case '합 승리': case '합 패배':applies=event===r.event;break
      case '정신력 0 이상에서 합 승리':applies=sp>=0&&event==='합 승리';break
      case '본인보다 정신력이 낮은 적에게 합 승리':applies=event==='합 승리'&&other.sp<sp;break
      case '본인보다 정신력이 낮은 적에게 합 패배':applies=event==='합 패배'&&other.sp<sp;break
      case '레벨이 같거나 높은 적 처치':applies=event==='처치'&&equal;break
      case '적 처치 (레벨 무관)':applies=event==='처치';break
      case '아군이 레벨이 같거나 높은 적 처치':
      case '아군이 본인 이상 레벨의 적 처치':applies=event==='아군 처치'&&equal;break
      case '아군이 적 처치 (레벨 무관)':applies=event==='아군 처치';break
      case '레벨이 같거나 높은 아군 사망':applies=event==='사망'&&equal;break
      case '아군 사망':applies=event==='사망';break
      case '검계 아군 사망':applies=event==='사망'&&other.tags.includes('검계');break
    }
    if(applies){
      const factor=(event==='합 승리'||event==='처치')&&u.live?.some(x=>x.name==='광염')?.5:1
      adjust(u,Math.trunc(r.value*(100+r.extra*(rounds-1))*factor/100))
    }
  }
}

export function party(g:Game):Fighter[]{
  const allies:Fighter[]=[]
  g.team.forEach((m,owner)=>{
    const id=equipped(m)
    if(!id)return
    const p=identity(id.id),skills=p.steps[id.sync-1]!
    const max=maxHp(level(g),p.id)
    const initial=m.selected.map(ego).find(e=>e.tier==='ZAYIN')??starter(owner)
    allies.push({state:freshState(),passives:p.passives.filter(x=>id.sync>=x.low&&id.sync<=x.high),key:'a'+owner,profile:p.id,owner,name:names[owner]!,label:p.name,enemy:false,hp:max,max,sp:id.sp,
      level:level(g),sync:id.sync,speed:0,slots:1,stagger:0,panicTurn:0,pattern:[1],
      defense:p.defense,speedRange:p.speed[id.sync-1]!,resist:p.resist,sins:initial.resist,
      breaks:p.breaks,extra:p.extra[id.sync-1],skills:skills.slice(0,3).filter((s):s is Skill=>!!s),guards:p.guards[id.sync-1],guard:p.guards[id.sync-1]?.[0]??skills[3]??undefined,
      rules:p.sanity,mind:'있음',panic:'패닉',tags:p.tags,egos:m.selected.slice()})
  })
  return allies
}
export function opposition(g:Game):Fighter[]{
  const s=current(g)
  return s.foes.map((x,owner)=>{
    const p=enemy(x.id)
    return {state:freshState(),passives:p.passives,key:'e'+owner,owner,name:x.name+' '+(owner+1),label:x.id,enemy:true,hp:x.hp,max:x.max,
      sp:p.mind==='있음'?x.sp:0,level:s.level,sync:0,speed:0,slots:1,stagger:0,panicTurn:0,
      defense:p.defense,speedRange:p.speed,resist:p.resist,sins:p.sins,breaks:p.breaks,
      skills:p.skills,guard:p.guard??undefined,pattern:p.slots,mind:p.mind,panic:p.panic,rules:[],tags:'',egos:[]}
  })
}
export function blocked(u:Fighter,turn:number){
  return u.hp<=0||!!u.state.now['과충전']||u.stagger===turn||u.panicTurn===turn
}
