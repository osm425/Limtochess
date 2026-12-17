import type { Random } from './random'
import { ego, enemy, identity, maxHp, names, starter, type SanityRule, type Skill } from './data'
import { current, equipped, level, type Game } from './game'

export type Fighter={
  key:string; profile?:number; owner:number; name:string; enemy:boolean; hp:number; max:number; sp:number
  level:number; sync:number; speed:number; slots:number; stagger:number
  speedRange:number[]; defense:number; resist:number[]; sins:number[]; breaks:number[]
  skills:Skill[]; guard?:Skill; pattern:number[]; rules:SanityRule[]
  mind:string; panic:string; panicTurn:number; tags:string; egos:number[]; label:string
}
export interface Move { unit:Fighter; skill:Skill }
export interface Cast {
  user:Fighter; id:number; mode:'각성'|'침식'|'안정 오버클록'|'불안정 오버클록'
  targets:Fighter[]; payment:number[]; spent:number; enemyOnly:boolean; priority:string
}
export interface Action { ally?:Move; foe?:Move; target:Fighter; guard:boolean; cast?:Cast }
export interface Battle {
  allies:Fighter[]; foes:Fighter[]; turn:number; step:'start'|'action'|'end'; queue:Action[]
  logs:string[]; energy:number[]; used:number[]; rng:Random; last?:{from:string; to:string; damage:Record<string,number>; clash:boolean; defending?:string}
}
export const living=(group:Fighter[])=>group.filter(u=>u.hp>0)
export const chance=(u:Fighter)=>0.5+u.sp/100
export const clamp=(n:number)=>Math.max(-45,Math.min(45,n))
export function adjust(u:Fighter,n:number){
  if(u.mind==='있음')u.sp=clamp(u.sp+n)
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
    if(applies)adjust(u,Math.trunc(r.value*(100+r.extra*(rounds-1))/100))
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
    allies.push({key:'a'+owner,profile:p.id,owner,name:names[owner]!,label:p.name,enemy:false,hp:max,max,sp:id.sp,
      level:level(g),sync:id.sync,speed:0,slots:1,stagger:0,panicTurn:0,pattern:[1],
      defense:p.defense,speedRange:p.speed[id.sync-1]!,resist:p.resist,sins:initial.resist,
      breaks:p.breaks,skills:skills.slice(0,3).filter((s):s is Skill=>!!s),guard:skills[3]??undefined,
      rules:p.sanity,mind:'있음',panic:'패닉',tags:p.tags,egos:m.selected.slice()})
  })
  return allies
}
export function opposition(g:Game):Fighter[]{
  const s=current(g)
  return s.foes.map((x,owner)=>{
    const p=enemy(x.id)
    return {key:'e'+owner,owner,name:x.name+' '+(owner+1),label:x.id,enemy:true,hp:x.hp,max:x.max,
      sp:p.mind==='있음'?x.sp:0,level:s.level,sync:0,speed:0,slots:1,stagger:0,panicTurn:0,
      defense:p.defense,speedRange:p.speed,resist:p.resist,sins:p.sins,breaks:p.breaks,
      skills:p.skills,pattern:p.slots,mind:p.mind,panic:p.panic,rules:[],tags:'',egos:[]}
  })
}
export function blocked(u:Fighter,turn:number){
  return u.hp<=0||u.stagger===turn||u.panicTurn===turn
}
