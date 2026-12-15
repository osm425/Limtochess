import { attacks, idType, maxHp, names, resistance, title } from './content'
import { current, equipped, level, settle, type Game } from './game'
import { createRandom } from './random'

export interface Fighter {
  key:string; owner:number; name:string; enemy:boolean; type:number; max:number; hp:number; sp:number
  power:number; level:number; sync:number; speed:number; slots:number; stagger:number; shaken:boolean
}
interface Move { unit:Fighter; skill:number; speed:number }
interface Action { ally?:Move; foe?:Move; target:Fighter; guard:boolean; ego?:boolean }
export interface Battle {
  allies:Fighter[]; foes:Fighter[]; turn:number; step:'start'|'action'|'end'; queue:Action[]
  logs:string[]; energy:number; used:number[]; rng:()=>number; last?:{from:string; to:string; amount:number; clash:boolean}
}
export const living=(group:Fighter[])=>group.filter(u=>u.hp>0)
export const skillNames=['탐색','쇄도','돌파','잔광']
export function start(g:Game):Battle {
  const allies=g.team.flatMap((m,owner)=>{
    const id=equipped(m)
    if(!id)return []
    const max=maxHp(level(g),id.cost,id.sync)
    return [{key:'a'+owner,owner,name:names[owner]!,enemy:false,type:idType(owner,id.cost),hp:max,max,sp:id.sp,
      power:(id.cost-1)*0.65+(id.sync-1)*0.9,level:level(g),sync:id.sync,speed:0,slots:1,stagger:0,shaken:false}]
  })
  const stage=current(g)
  const foes=stage.foes.map((x,owner)=>({...x,key:'e'+owner,owner,name:x.name+' '+(owner+1),enemy:true,
    power:x.rank*1.4+g.floor*0.38,level:stage.level,sync:x.rank?3:1,speed:0,stagger:0,shaken:x.hp<=x.max*0.35}))
  const b:Battle={allies,foes,turn:stage.turns,step:'start',queue:[],logs:[],energy:g.energy,used:[],rng:createRandom(g.seed)}
  plan(b)
  return b
}
export function distribute(units:Fighter[],target:number,turn:number,rng:()=>number){
  units.forEach(u=>u.slots=1)
  const ready=units.filter(u=>u.stagger!==turn)
  const order=(ready.length?ready:units).map(u=>({u,tie:rng()})).sort((a,b)=>b.u.speed-a.u.speed||a.tie-b.tie)
  for(let i=0;i<Math.min(order.length*5,target-units.length);i++)order[i%order.length]!.u.slots++
}
export function draw(sync:number,r:number){
  return sync<3?(r<0.6?0:1):r<4/9?0:r<7/9?1:2
}
const chance=(u:Fighter)=>0.5+u.sp/100
const bonus=(m:Move,other:Fighter)=>Math.floor(Math.max(0,m.unit.level-other.level)/3)
const base=(m:Move)=>4+m.skill+Math.floor(m.unit.power)
const count=(m:Move)=>m.skill+1
const expected=(m:Move,other:Fighter)=>base(m)+3*count(m)*chance(m.unit)+bonus(m,other)
function roll(m:Move,target:Fighter,b:Battle){
  let sum=base(m)+bonus(m,target)
  for(let i=0;i<count(m);i++)if(b.rng()<chance(m.unit))sum+=3
  return sum
}
function moves(units:Fighter[],b:Battle){
  return units.flatMap(unit=>unit.stagger===b.turn?[]:Array.from({length:unit.slots},()=>({
    unit,skill:draw(unit.sync,b.rng()),speed:unit.speed
  }))).sort((a,z)=>z.speed-a.speed||z.skill-a.skill)
}
function plan(b:Battle){
  b.turn++;b.step='start';b.used=[];b.last=undefined
  const a=living(b.allies),e=living(b.foes)
  for(const u of [...a,...e])u.speed=2+Math.floor(b.rng()*6)
  distribute(a,e.reduce((n,u)=>n+u.slots,0),b.turn,b.rng)
  const friends=moves(a,b),enemies=moves(e,b)
  // 빠른 적부터 대응할 슬롯을 배정하고 남은 공격은 취약한 적을 우선한다.
  b.queue=enemies.map(foe=>{
    const score=(m:Move)=>expected(m,foe.unit)+Math.min(m.speed,foe.speed)*0.4+resistance(foe.unit.type,m.unit.type)
    const best=friends.sort((x,y)=>score(y)-score(x))[0]
    const ally=best?friends.shift():undefined
    const target=ally?.unit??a[Math.floor(b.rng()*a.length)]!
    const guard=!!ally && expected(ally,foe.unit)+3<expected(foe,target) && target.hp<target.max*0.55
    return {ally,foe,target,guard}
  })
  for(const ally of friends){
    const target=e.slice().sort((x,y)=>x.hp/resistance(x.type,ally.unit.type)-y.hp/resistance(y.type,ally.unit.type))[0]!
    b.queue.push({ally,target,guard:false})
  }
  b.queue.sort((x,y)=>Math.max(y.ally?.speed??0,y.foe?.speed??0)-Math.max(x.ally?.speed??0,x.foe?.speed??0))
  b.logs.unshift(`제${b.turn}턴 · 행동 ${b.queue.length}개 준비`)
}
export const waitMs=(b:Battle)=>b.step==='start'?2000:b.step==='end'?1500:410
export function reserve(b:Battle,owner:number,target:number){
  const unit=b.allies.find(u=>u.owner===owner),enemy=b.foes[target]
  if(!unit?.hp||!enemy?.hp||b.used.includes(owner)||unit.stagger===b.turn||b.energy<3)return false
  const at=b.queue.findIndex(q=>q.ally?.unit===unit)
  const action:Action={ally:{unit,skill:3,speed:unit.speed},target:enemy,guard:false,ego:true}
  // 대체한 슬롯의 적 행동은 남겨 둔다. 더 빠르면 지정 대상의 행동에 합을 건다.
  if(at>=0){
    const prev=b.queue[at]!
    if(prev.foe){prev.ally=undefined;prev.guard=false}
    else b.queue.splice(at,1)
  }
  const opponent=b.queue.find(q=>q.foe?.unit===enemy)
  if(opponent&&unit.speed>enemy.speed){
    action.foe=opponent.foe;action.target=unit
    if(opponent.ally){opponent.foe=undefined;opponent.target=enemy;opponent.guard=false}
    else b.queue.splice(b.queue.indexOf(opponent),1)
  }
  b.queue.unshift(action);b.energy-=3;b.used.push(owner)
  b.logs.unshift(`${unit.name} · 잔광 예약 → ${enemy.name}`)
  return true
}
function morale(u:Fighter,n:number){u.sp=Math.max(-45,Math.min(45,u.sp+n))}
function act(b:Battle,action:Action){
  const usable=(m?:Move)=>m?.unit.hp&&m.unit.stagger!==b.turn?m:undefined
  const ally=usable(action.ally),foe=usable(action.foe)
  if(action.ego&&!ally)b.energy+=3
  if(!ally&&!foe)return
  const left=ally?.unit??(action.target.enemy?undefined:action.target)
  const right=foe?.unit??(action.target.enemy?action.target:action.foe?.unit)
  const a=left?.hp?left:living(b.allies)[0]!
  const e=right?.hp?right:living(b.foes)[0]!
  const av=ally?roll(ally,e,b):0,ev=foe?roll(foe,a,b):0
  const guard=action.guard&&ally&&foe
  const win=!!ally&&(!foe||(!guard&&(av>ev||(av===ev&&b.rng()<0.5))))
  const hit=win?ally!:foe!,u=hit.unit,v=win?e:a
  const clash=!!(ally&&foe&&!guard)
  if(clash){morale(u,5);morale(v,-4)}
  if(win&&!action.ego)b.energy++
  const force=(win?av:ev)+u.level*(u.enemy?0.55:0.38)
  const raw=force*resistance(v.type,u.type)*(guard?0.35:1)*(hit.skill===3?2.1:1)*
    (v.stagger===b.turn?1.4:1)*(1+Math.max(0,b.turn-8)*0.15)
  const amount=Math.min(v.hp,Math.max(1,Math.round(raw)))
  v.hp-=amount
  if(!v.shaken&&v.hp<=v.max*0.35){v.shaken=true;v.stagger=b.turn+1}
  b.last={from:u.key,to:v.key,amount,clash}
  const kind=clash?`합 ${av} ↔ ${ev}`:guard?'방어':'일방'
  b.logs.unshift(`${kind}  ·  ${u.name} ${skillNames[hit.skill]} ( ${attacks[u.type]} ) → ${v.name} −${amount}${!v.hp?' 전투 불능':v.stagger===b.turn+1?' 흐트러짐':''}`)
  b.logs.length=Math.min(100,b.logs.length)
}
function finish(g:Game,b:Battle){
  const win=!living(b.foes).length, broken:string[]=[]
  for(const u of b.allies){
    const member=g.team[u.owner]!,id=equipped(member)!
    if(!u.hp){
      broken.push(u.name+' · '+title(u.owner,id.cost))
      member.bag=member.bag.filter(x=>x!==id)
      member.active=member.bag[0]?.cost??0
    }else id.sp=Math.max(0,u.sp)
  }
  if(win)g.energy=b.energy
  else{
    current(g).turns=b.turn
    b.foes.forEach((u,i)=>Object.assign(current(g).foes[i]!,{hp:u.hp,sp:u.sp}))
  }
  settle(g,win,broken)
}
export function tick(g:Game,b:Battle){
  if(g.phase!=='battle')return
  if(b.step==='end'&&!b.queue.length){
    if(!living(b.foes).length||!living(b.allies).length)finish(g,b)
    else plan(b)
    return
  }
  b.step='action'
  if(living(b.foes).length&&living(b.allies).length){
    const q=b.queue.shift()
    if(q)act(b,q)
  }
  if(!living(b.foes).length||!living(b.allies).length)b.queue=[]
  if(!b.queue.length)b.step='end'
}
