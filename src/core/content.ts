import { createRandom } from './random'

import { enemies, enemyHp } from './data'
export { names } from './data'
export const attacks = ['참격','관통','타격']
export const types = { normal:'일반 전투', elite:'정예 전투', event:'이벤트', cache:'보물', boss:'보스 전투' }
export type Kind = keyof typeof types
export const floors = [
  { size:8, min:1, max:6, elite:0, events:1 },
  { size:9, min:7, max:14, elite:2, events:1 },
  { size:10, min:15, max:30, elite:2, events:2 },
  { size:11, min:31, max:37, elite:3, events:2 },
  { size:12, min:38, max:49, elite:4, events:2 },
  { size:12, min:50, max:65, elite:5, events:2 },
]
// 층별 적 후보와 사전 구성된 조합. 각 숫자는 해당 층의 적 목록 인덱스.
const rosters=[
  [112,134,191,57,10,135,30],
  [110,8,15,184,146,186,122],
  [74,75,2,114,148,166,54],
  [119,32,78,139,118,80,157],
  [88,55,18,43,5,202,163],
  [7,59,37,144,198,203,85],
]
const formations = {
  normal:[[0,0,1,1,2],[1,1,2,2,0,0],[0,1,2,0,1,2,2]],
  elite:[[3,3,4,1,1,2],[4,4,3,0,1,2,0],[3,4,0,0,1,1,2,2]],
  boss:[[5,0,1,2,2],[6,1,1,0,0]],
}
export interface Enemy {
  id:string; name:string; rank:number; max:number; hp:number; sp:number
}
export interface Stage {
  scenerySeed?:number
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
      const code=rosters[floor]![k]!
      const options=enemies.filter(x=>Number(x.id.slice(1,4))===code)
      const distance=(x:typeof options[number])=>Math.min(...x.hp.map(h=>Math.abs(level-h[0]!)))
      const row=options.sort((a,b)=>distance(a)-distance(b))[0]!
      const max=enemyHp(row,level)
      return {id:row.id,name:row.name,rank,max,hp:max,sp:0}
    })
    // 배경 추첨은 편성·상점·전투 난수를 소비하지 않는다.
    const scenerySeed=(seed^Math.imul(floor*256+i+1,0x9e3779b1))>>>0
    return {kind,level,foes:units,reward,xp,event,turns:0,scenerySeed}
  })
}
export const rates = [
  [75,25,0,0,0],[60,30,10,0,0],[45,35,18,2,0],[30,35,27,8,0],
  [20,30,35,13,2],[15,22,33,24,6],[10,15,30,30,15],
]
