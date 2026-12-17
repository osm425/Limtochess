import { pick } from './content'
import { ego, sins } from './data'
import { current, equipped, settle, type Game } from './game'
import { createRandom } from './random'
import { blocked, chance, living, morale, opposition, party, type Action, type Battle, type Fighter, type Move } from './fighter'
import { panicCast, refund, validTargets } from './ego'

export { living, type Battle, type Fighter } from './fighter'
export { reserve } from './ego'

export function start(g:Game):Battle {
  const b:Battle={allies:party(g),foes:opposition(g),turn:current(g).turns,
    step:'start',queue:[],logs:[],energy:g.energy.slice(),used:[],rng:createRandom(g.seed)}
  plan(b)
  return b
}
export function distribute(units:Fighter[],target:number,turn:number,rng:()=>number){
  units.forEach(u=>u.slots=1)
  const ready=units.filter(u=>!blocked(u,turn))
  const order=(ready.length?ready:units).map(u=>({u,tie:rng()})).sort((a,b)=>b.u.speed-a.u.speed||a.tie-b.tie)
  for(let i=0;i<Math.min(order.length*5,target-units.length);i++)order[i%order.length]!.u.slots++
}
export function draw(sync:number,r:number){
  return sync<3?(r<0.6?0:1):r<4/9?0:r<7/9?1:2
}

const bonus=(m:Move,other:Fighter)=>Math.floor(Math.max(0,m.unit.level+m.skill.mod-other.level)/3)
const expected=(m:Move,other:Fighter)=>m.skill.base+m.skill.coins.reduce((sum,v)=>sum+v*chance(m.unit),0)+bonus(m,other)
function roll(m:Move,n:number,b:Battle){
  return m.skill.base+m.skill.coins.slice(0,n).reduce((v,c)=>v+(b.rng()<chance(m.unit)?c:0),0)
}
function moves(units:Fighter[],b:Battle){
  return units.flatMap(unit=>blocked(unit,b.turn)?[]:Array.from({length:unit.slots},()=>({
    unit,skill:unit.enemy?pick(unit.skills,b.rng):unit.skills[draw(unit.sync,b.rng())]!
  }))).sort((a,z)=>z.unit.speed-a.unit.speed||z.skill.base-a.skill.base)
}
function plan(b:Battle){
  b.turn++;b.step='start';b.used=[];b.last=undefined
  const a=living(b.allies),e=living(b.foes)
  const panic:Fighter[]=[]
  for(const u of [...a,...e]){
    if(u.panicTurn===b.turn-1&&u.panicTurn!==0)u.sp=0
    if(u.sp<=-45){
      u.panicTurn=b.turn
      panic.push(u)
      b.logs.unshift(u.name+' · '+u.panic)
    }
    const [lo,hi]=u.speedRange
    u.speed=lo!+Math.floor(b.rng()*(hi!-lo!+1))
    if(u.enemy)u.slots=Math.max(1,u.pattern[Math.min(u.pattern.length,b.turn)-1]!)
  }
  distribute(a,e.reduce((n,u)=>n+u.slots,0),b.turn,b.rng)
  const friends=moves(a,b),enemies=moves(e,b)
  b.queue=enemies.map(foe=>{
    const score=(m:Move)=>expected(m,foe.unit)+Math.min(m.unit.speed,foe.unit.speed)*0.4+foe.unit.resist[m.skill.type]!
    const ally=foe.skill.free?undefined:friends.sort((x,y)=>score(y)-score(x)).shift()
    const target=ally?.unit??pick(a,b.rng)
    const guard=!!(ally&&target.guard&&expected(ally,foe.unit)+3<expected(foe,target)&&target.hp<target.max*.55)
    return {ally,foe,target,guard}
  })
  for(const ally of friends){
    const score=(u:Fighter)=>u.hp/u.resist[ally.skill.type]!
    const target=e.slice().sort((x,y)=>score(x)-score(y))[0]!
    b.queue.push({ally,target,guard:false})
  }
  const speed=(q:Action)=>Math.max(q.ally?.unit.speed??0,q.foe?.unit.speed??0)
  b.queue.sort((x,y)=>speed(y)-speed(x))
  for(const u of panic){
    const options=u.egos.map(ego).filter(x=>x.corrode)
    if(options.length)panicCast(b,u,pick(options,b.rng))
  }
  b.logs.unshift(`제${b.turn}턴 · 행동 ${b.queue.length}개 준비`)
}
export const waitMs=(b:Battle)=>b.step==='start'?2000:b.step==='end'?1500:0

export type Exchange={
  left:Fighter; right:Fighter; ally?:Move; foe?:Move; guard:boolean; ego?:string; preload?:Move
}
export type Beat=Exchange & (
  {phase:'rush'} |
  {phase:'clash'; round:number; av:number; ev:number; leftCoins:number; rightCoins:number; waiting?:boolean} |
  {phase:'windup'|'strike'; winner:Move}
)

// 서로 코인이 남아 있는 동안 합을 반복한다. 동률이 계속되는 데이터에도 상한을 둔다.
function* duel(a:Move,e:Move,b:Battle,pair:Exchange){
  let left=a.skill.coins.length,right=e.skill.coins.length,rounds=0,av=0,ev=0
  while(left&&right&&rounds<50){
    av=roll(a,left,b)+bonus(a,e.unit)
    ev=roll(e,right,b)+bonus(e,a.unit)
    rounds++
    if(av>ev)right--
    else if(av<ev)left--
    yield {...pair,phase:'clash' as const,round:rounds,av,ev,leftCoins:left,rightCoins:right}
  }
  const win=!!left&&(!right||av>ev||(av===ev&&b.rng()<.5))
  const winner=win?a:e,loser=win?e:a
  resolveMorale(winner,loser,rounds)
  return {winner,count:win?left:right,label:`합 ${rounds}회 · ${av} ↔ ${ev}`}
}
function resolveMorale(winner:Move,loser:Move,rounds:number){
  morale(winner.unit,'합 승리',loser.unit,rounds)
  morale(loser.unit,'합 패배',winner.unit,rounds)
}
function damage(b:Battle,m:Move,v:Fighter,force:number,guard:boolean){
  const u=m.unit,s=m.skill
  const diff=u.level+s.mod-v.level-v.defense
  const scalar=Math.max(.22,(v.resist[s.type]??1)+(v.sins[s.sin]??1)-1)
  const raw=force*scalar*(1+diff/(Math.abs(diff)+25))*(guard?.35:1)*
    (v.stagger===b.turn?1.4:1)*(1+Math.max(0,b.turn-8)*.15)
  const amount=Math.min(v.hp,Math.max(1,Math.round(raw)))
  const before=v.hp
  v.hp-=amount
  if(v.hp&&v.breaks.some(p=>before>v.max*p/100&&v.hp<=v.max*p/100))v.stagger=b.turn+1
  if(!v.hp){
    if(u.enemy!==v.enemy){
      morale(u,'처치',v)
      for(const mate of living(u.enemy?b.foes:b.allies))if(mate!==u)morale(mate,'아군 처치',v)
    }
    for(const mate of living(v.enemy?b.foes:b.allies))morale(mate,'사망',v)
  }
  return amount
}
function* act(b:Battle,action:Action):Generator<Beat>{
  const {cast}=action
  const targets=cast?validTargets(b,cast):[]
  if(cast&&!targets.length)refund(b,cast)
  const ally=cast?targets.length?action.ally:undefined:
    action.ally&&!blocked(action.ally.unit,b.turn)?action.ally:undefined
  const foe=action.foe&&!blocked(action.foe.unit,b.turn)?action.foe:undefined
  if(!ally&&!foe)return
  const guard=!!(action.guard&&ally&&foe)
  const clash=!!(ally&&foe&&!guard)
  const gain=ally&&!cast?(guard?ally.unit.guard:ally.skill)?.sin:undefined
  if(gain!==undefined&&gain>=0)b.energy[gain]!++
  if(cast&&ally)ally.unit.sins=ego(cast.id).resist
  const single=foe??ally!
  // 미리 결정한 실제 공격 대상과 화면에서 접근하는 인물이 같아야 한다.
  const pool=living(single.unit.enemy?b.allies:b.foes)
  const intended=single.unit.enemy?action.ally?.unit:action.foe?.unit
  const firstTarget=intended??action.target
  const defender=targets[0]??(pool.includes(firstTarget)?firstTarget:pool[0])
  if(!defender)return
  const pair:Exchange={left:ally?.unit??defender,right:foe?.unit??defender,ally,foe,guard,
    ego:cast&&ally?ego(cast.id).name:undefined}
  yield {...pair,phase:'rush'}
  const {winner,count,label}=ally&&foe&&clash?yield* duel(ally,foe,b,pair):
    {winner:single,count:single.skill.coins.length,label:guard?'수비':'일방'}
  const u=winner.unit,s=winner.skill
  let victims:Fighter[]
  if(cast&&winner===ally)victims=targets
  else{
    const pool=living(u.enemy?b.allies:b.foes)
    const first=u.enemy?pair.left:pair.right
    victims=[...new Set([...(pool.includes(first)?[first]:[]),...pool])].slice(0,Math.max(1,s.weight))
  }
  // 일반 공격의 준비 자세가 끝나기 전에는 피해와 사망 효과를 적용하지 않는다.
  if(winner===foe||!cast)yield {...pair,phase:'windup',winner}
  const force=roll(winner,count,b)+u.level*.38
  const damageByTarget:Record<string,number>={}
  const effects=victims.map(v=>{
    const amount=damage(b,winner,v,force,guard)
    damageByTarget[v.key]=amount
    return `${v.name} −${amount}${!v.hp?' 전투 불능':v.stagger===b.turn+1?' 흐트러짐':''}`
  })
  if(victims[0])b.last={from:u.key,to:victims[0].key,damage:damageByTarget,clash,
    defending:guard?ally?.unit.key:undefined}
  b.logs.unshift(`${label} · ${u.name} ${s.name} → ${effects.join(', ')}${gain!==undefined&&gain>=0?' · '+sins[gain]+' +1':''}`)
  b.logs.length=Math.min(100,b.logs.length)
  yield {...pair,phase:'strike',winner}
}
function finish(g:Game,b:Battle){
  const win=!living(b.foes).length, broken:string[]=[]
  for(const u of b.allies){
    const member=g.team[u.owner]!,id=equipped(member)!
    if(!u.hp){
      broken.push(u.name+' · '+u.label)
      member.bag=member.bag.filter(x=>x!==id)
      member.active=member.bag[0]?.id??0
    }else id.sp=Math.max(0,u.sp)
  }
  if(win)g.energy=b.energy.slice()
  else{
    current(g).turns=b.turn
    b.foes.forEach((u,i)=>Object.assign(current(g).foes[i]!,{hp:u.hp,sp:u.sp}))
  }
  settle(g,win,broken)
}
// 게임 화면은 다음 판정 시점에만 재개하고 시뮬레이션은 같은 절차를 한 번에 소진한다.
export function* playAction(g:Game,b:Battle):Generator<Beat>{
  if(g.phase!=='battle')return
  if(b.step==='end'&&!b.queue.length){
    if(!living(b.foes).length||!living(b.allies).length)finish(g,b)
    else plan(b)
    return
  }
  b.step='action'
  b.last=undefined
  if(living(b.foes).length&&living(b.allies).length){
    const q=b.queue.shift()
    if(q)yield* act(b,q)
  }
  if(!living(b.foes).length||!living(b.allies).length){
    for(const q of b.queue)if(q.cast)refund(b,q.cast)
    b.queue=[]
  }
  if(!b.queue.length)b.step='end'
}

// 단일 대상끼리의 합을 기존 행동 순으로 판정한다. 실제 체력과 자원은 연출에 맞춰 반영한다.
function predictClash(b:Battle,ally:Move,foe:Move,rng:Battle['rng']){
  const left={...ally.unit},right={...foe.unit}
  const trial:Battle={...b,allies:[left],foes:[right],rng,energy:b.energy.slice(),logs:[],last:undefined}
  const action={ally:{...ally,unit:left},foe:{...foe,unit:right},guard:false,target:left}
  const pair={ally,foe,left:ally.unit,right:foe.unit,guard:false}
  const rounds:Extract<Beat,{phase:'clash'}>[]=[]
  let winner:Move|undefined
  for(const beat of act(trial,action)){
    if(beat.phase==='clash')rounds.push({...beat,...pair})
    if(beat.phase==='strike')winner=beat.winner===action.ally?ally:foe
  }
  // 처치와 사망은 다른 전투원의 정신력에도 영향을 줄 수 있다.
  if(!left.hp||!right.hp||!winner||!trial.last||!rounds.length)return
  return {pair,rounds,winner,rng,last:trial.last,log:trial.logs[0]!,left,right}
}

function independentClashes(b:Battle){
  const group:NonNullable<ReturnType<typeof predictClash>>[]=[]
  const busy=new Set<Fighter>()
  let rng=b.rng
  for(const {ally,foe,cast,guard} of b.queue){
    if(!ally||!foe||cast||guard)break
    if([ally,foe].some(({unit,skill})=>busy.has(unit)||blocked(unit,b.turn)||skill.weight>1||skill.free))break
    const plan=predictClash(b,ally,foe,rng.clone())
    if(!plan)break
    group.push(plan)
    rng=plan.rng
    busy.add(ally.unit)
    busy.add(foe.unit)
  }
  return group
}

export function* playGroup(g:Game,b:Battle):Generator<Beat[]>{
  const group=g.phase==='battle'&&b.queue.length>1?independentClashes(b):[]
  if(group.length<2){
    for(const beat of playAction(g,b))yield [beat]
    return
  }
  b.step='action'
  b.last=undefined
  b.queue.splice(0,group.length)
  b.rng=group[group.length-1]!.rng
  for(const {pair} of group){
    const sin=pair.ally.skill.sin
    if(sin>=0)b.energy[sin]!++
  }
  yield group.map(({pair,winner})=>({...pair,phase:'rush',preload:winner}))
  const longest=Math.max(...group.map(p=>p.rounds.length))
  for(let i=0;i<longest;i++){
    yield group.map(({rounds,winner})=>({
      ...rounds[Math.min(i,rounds.length-1)]!,waiting:i>=rounds.length,preload:winner
    }))
  }
  for(const {pair,winner,rounds} of group){
    const loser=winner===pair.ally?pair.foe:pair.ally
    // 합 도중 예약한 E.G.O의 정신력 지출은 그대로 유지한다.
    resolveMorale(winner,loser,rounds.length)
  }
  yield group.map(({pair,winner})=>({...pair,phase:'windup',winner}))
  const damage:Record<string,number>={}
  for(const {pair,left,right,last,log} of group){
    pair.left.hp=left.hp
    pair.right.hp=right.hp
    pair.left.stagger=left.stagger
    pair.right.stagger=right.stagger
    Object.assign(damage,last.damage)
    b.last={...last,damage}
    b.logs.unshift(log)
  }
  b.logs.length=Math.min(100,b.logs.length)
  yield group.map(({pair,winner})=>({...pair,phase:'strike',winner}))
  if(!b.queue.length)b.step='end'
}

export function tick(g:Game,b:Battle){
  const action=playAction(g,b)
  while(!action.next().done){ /* 다음 판정까지 진행 */ }
}
