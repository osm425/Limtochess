import sheet from './catalog.json'

export const sins=['분노','색욕','나태','탐식','우울','오만','질투']
export const emptyStock=()=>sins.map(()=>0)
export const tiers=['ZAYIN','TETH','HE','WAW']
export const egoPrice=(e:Ego)=>[2,3,4,5][tiers.indexOf(e.tier)]!
export interface Effect {
  absorbSinking?:boolean;repeatCost?:number;debuffBonus?:number
  coinState?:string;description?:string
  at:string;key:string;to:string;amount:number;coin?:number;count?:boolean;next?:boolean
  when?:string;formula?:string;resScale?:number;absolute?:boolean;kindId?:number;sinId?:number
  mainOnly?:boolean;perTarget?:boolean;battleLimit?:number;unique?:boolean;turnLimit?:number;blood?:number;starving?:boolean;spotter?:boolean;randomStatus?:boolean;addRes?:number;maxRes?:boolean;burningOnKill?:boolean
  second?:string;selfSecond?:boolean;minSpent?:number;drain?:boolean;once?:string;chance?:number;cap?:number;percent?:boolean;variant?:string;mix?:boolean
  cond?:string;selfCond?:boolean;field?:string;op?:string;threshold?:number
  scale?:string;scaleField?:string;divisor?:number;selfScale?:boolean
  pay?:string;payCount?:boolean;price?:number;spent?:string;plain?:boolean;absent?:string
  faster?:number;resonance?:number;sort?:string;n?:number;high?:boolean;other?:boolean
}
export interface Passive {name:string;condition:string;low:number;high:number;support:boolean;effects:number[]}
export const tracking=new Set<string>(sheet.tracking)
export const effects:Effect[]=sheet.effects
export type Skill={
  effects?:number[]
  name:string;sin:number;type:number;kind:string;base:number;coins:number[]
  mod:number;weight:number;free:boolean
}
export type SanityRule={event:string;value:number;extra:number}
export type Profile={
  passives:Passive[]
  id:number;owner:number;name:string;cost:number;tags:string;hp:number[];defense:number
  guards:Skill[][];extra:Record<string,Skill>[];breaks:number[];speed:number[][];resist:number[];sanity:SanityRule[];steps:(Skill|null)[][]
}
export type EgoSkill=Skill & {target:string}
export type Ego={
  passives:Passive[]
  id:number;owner:number;name:string;tier:string;starter:boolean;cost:number[]
  sp:number;rage:number;overCost:number[];overSp:number;resist:number[]
  awake:EgoSkill;corrode:EgoSkill|null
}
export type EnemyProfile={
  origins:number[][] // [원작 레벨, 장 번호]
  passives:Passive[]
  id:string;name:string;defense:number;speed:number[];mind:string;panic:string;breaks:number[]
  slots:number[];resist:number[];sins:number[];skills:Skill[];guard?:Skill|null;hp:number[][]
}
export const names=sheet.names
export const profiles:Profile[]=sheet.identities
// Preserve skill identity for callers using the original four-slot view.
for(const p of profiles)for(const [i,choices] of p.guards.entries())if(choices[0])p.steps[i]![3]=choices[0]
export const egos:Ego[]=sheet.egos
export const enemies:EnemyProfile[]=sheet.enemies
function lookup<K,T extends {id:K}>(rows:T[]){
  const index=new Map(rows.map(x=>[x.id,x]))
  return (id:K):T=>{
    const row=index.get(id)
    if(!row)throw Error('데이터 ID 누락 '+id)
    return row
  }
}
export const identity=lookup<number,Profile>(profiles)
export const ego=lookup<number,Ego>(egos)
export const enemy=lookup<string,EnemyProfile>(enemies)
export const starter=(owner:number)=>egos.find(e=>e.owner===owner&&e.starter)!
export function maxHp(level:number,id:number){
  const [base,growth]=identity(id).hp
  return Math.round(base!+level*growth!+1e-8)
}
export function enemyHp(row:EnemyProfile,level:number){
  const sample=row.hp.reduce((a,b)=>Math.abs(b[0]!-level)<Math.abs(a[0]!-level)?b:a)
  // 표본이 없는 레벨은 가장 가까운 실측값을 기준으로 완만하게 보정한다.
  return Math.max(1,Math.round(sample[1]!*(30+level)/(30+sample[0]!)))
}
export function range(s:Skill){
  return [s.base+s.coins.reduce((a,b)=>a+Math.min(0,b),0),s.base+s.coins.reduce((a,b)=>a+Math.max(0,b),0)]
}
