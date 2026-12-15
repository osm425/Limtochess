import { createRandom } from './random'

export const names = ['나린','이안','라온','시온','로아','유진','가람','태오','제나','해온','미르','노을']
export const jobs = ['감시원','수색대','회수반','철도대','집행관']
export const attacks = ['참격','관통','타격']
export const types = { normal:'일반 전투', elite:'정예 전투', event:'이벤트', cache:'보물', boss:'보스 전투' }
export type Kind = keyof typeof types
export const floors = [
  { name:'잿빛 정거장', size:8, min:1, max:6, elite:0, events:1 },
  { name:'유리 수로', size:9, min:7, max:14, elite:2, events:1 },
  { name:'소각 지대', size:10, min:15, max:30, elite:2, events:2 },
  { name:'녹슨 성채', size:11, min:31, max:37, elite:3, events:2 },
  { name:'무명의 첨탑', size:12, min:38, max:49, elite:4, events:2 },
  { name:'해가 지지 않는 밤', size:12, min:50, max:65, elite:5, events:2 },
]
// 층별 적 후보와 사전 구성된 조합. 각 숫자는 해당 층의 적 목록 인덱스.
const foes = [
  ['선로 부랑자','폐철 수집가','안개 사냥꾼','검표관','파수꾼','철로의 주인','종착역장'],
  ['수로 인부','잠수부','회수꾼','수문지기','가면 잠수부','심연의 눈','침수된 사제'],
  ['재의 순례자','잿빛 광대','불씨지기','화로병','그을린 자','검은 화부','소각로의 심장'],
  ['철갑병','성곽 순찰자','황동 인형','문지기','백철 기사','산화한 군주','마지막 기사'],
  ['탑의 신도','침묵 수도사','별 감시자','검은 주교','유리 성가대','첨탑의 망령','무명의 사도'],
  ['잔광의 그림자','밤의 전령','금빛 허상','일식의 사제','여명의 기사','태양을 삼킨 자','백야의 왕'],
]
const formations = {
  normal:[[0,0,1,1,2],[1,1,2,2,0,0],[0,1,2,0,1,2,2]],
  elite:[[3,3,4,1,1,2],[4,4,3,0,1,2,0],[3,4,0,0,1,1,2,2]],
  boss:[[5,0,1,2,2],[6,1,1,0,0]],
}
export interface Enemy {
  name:string; rank:number; type:number; slots:number; max:number; hp:number; sp:number
}
export interface Stage {
  kind:Kind; level:number; foes:Enemy[]; reward:number; xp:number; event:number; turns:number
}
export function pick<T>(a:readonly T[], rng:()=>number):T { return a[Math.floor(rng()*a.length)]! }
export function buildFloor(floor:number, seed:number):Stage[] {
  const rng=createRandom(seed), f=floors[floor]!
  const kinds:Kind[]=['cache', ...Array(f.events).fill('event'), ...Array(f.elite).fill('elite')]
  while(kinds.length<f.size-1) kinds.push('normal')
  for(let n=kinds.length-1;n>0;n--){
    const j=Math.floor(rng()*(n+1))
    ;[kinds[n],kinds[j]]=[kinds[j]!,kinds[n]!]
  }
  kinds.push('boss')
  return kinds.map((kind,i)=>{
    const level=kind==='boss' && floor===5 ? 75 : f.min+Math.floor(i*(f.max-f.min)/(f.size-1))
    const event=Math.floor(rng()*2)
    const reward={normal:5,elite:8,boss:15,cache:5+Math.floor(rng()*8),event:4}[kind]
    const xp={normal:4,elite:6,boss:10,cache:0,event:0}[kind]
    const group = kind==='event'||kind==='cache' ? [] : pick(formations[kind],rng)
    const units=group.map(k=>{
      const rank=k>=5?2:k>=3?1:0
      const max=Math.round((30+level*2.1)*[1,1.65,4.8][rank]!)
      return {name:foes[floor]![k]!,rank,type:(k+floor)%3,slots:[1,2,4][rank]!,max,hp:max,sp:rank===2?floor*5:0}
    })
    return {kind,level,foes:units,reward,xp,event,turns:0}
  })
}
export const rates = [
  [75,25,0,0,0],[60,30,10,0,0],[45,35,18,2,0],[30,35,27,8,0],
  [20,30,35,13,2],[15,22,33,24,6],[10,15,30,30,15],
]
// 참격·관통·타격 순서. 공격 특성의 다음 속성에 취약하다.
export function resistance(type:number, attack:number) {
  return [0.75,1.5,1][(attack-type+3)%3]!
}
export const idType=(owner:number,cost:number)=>(owner+cost-1)%3
export const title=(owner:number,cost:number)=>['궤도','청동','황혼','유리'][owner%4]+' '+jobs[cost-1]
export const maxHp=(level:number,cost:number,sync:number)=>Math.round((47+level*2.6)*(1+0.08*(cost-1)+0.1*(sync-1)))
