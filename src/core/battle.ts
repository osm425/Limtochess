import {publishKeywords} from './keywords'
import {selectDefense} from './guards'
import {coinHit,prepareCoins,queueRepeat,reuseBonus,rulesAt,sequence,shouldRepeat,type Roll} from './coins'
import {charging} from './conditions'
import {afterAttack} from './followUps'
import {needsTeam,teamHit,grantPair} from './passiveEvents'
import {beforeDamage,speedBonus,quota,heal} from './unique'
import {costBeforeCoin,sanctuary} from './skillTriggers'
import { pick } from './content'
import { ego, sins } from './data'
import { current, equipped, settle, type Game } from './game'
import { createRandom } from './random'
import { draw, adjust, blocked, chance, living, morale, opposition, party, type Action, type Battle, type Cast, type Fighter, type Move } from './fighter'
import { panicCast, refund, validTargets } from './ego'

import {activateEgo,enterCombat,closeTurn,context,fire,openTurn,type Context} from './effects'
import {beginStatuses,bleed,clashPower,coinPower,critical,defense,offense,passiveValue,hasForm,grant,hurt,multiplier,onHit,power,skillPower} from './status'

export { living, type Battle, type Fighter } from './fighter'
export { reserve } from './ego'

export function start(g:Game):Battle {
  const b:Battle={allies:party(g),foes:opposition(g),turn:current(g).turns,
    step:'start',queue:[],logs:[],energy:g.energy.slice(),used:[],rng:createRandom(g.seed)}
  enterCombat(b)
  plan(b)
  publishKeywords(b)
  return b
}
export function distribute(units:Fighter[],target:number,turn:number,rng:()=>number){
  units.forEach(u=>u.slots=1)
  const ready=units.filter(u=>!blocked(u,turn))
  const order=(ready.length?ready:units).map(u=>({u,tie:rng()})).sort((a,b)=>b.u.speed-a.u.speed||a.tie-b.tie)
  for(let i=0;i<Math.min(order.length*5,target-units.length);i++)order[i%order.length]!.u.slots++
}
export {draw}

const bonus=(m:Move,other:Fighter)=>Math.floor(Math.max(0,m.unit.level+m.skill.mod+offense(m.unit)-other.level)/3)
const expected=(m:Move,other:Fighter)=>m.skill.base+skillPower(m.unit,m.skill)+clashPower(m.unit)+m.skill.coins.reduce((sum,v)=>sum+v*chance(m.unit),0)+bonus(m,other)
function enemySkill(u:Fighter,b:Battle){
  const selected=pick(u.skills,b.rng)
  const tier=passiveValue(u,'강화 가위날')
  if(!tier)return selected
  const active=power(u,'핏빛 가위날')>=tier
  const other=u.skills.find(s=>s.name===selected.name.replace('강화 ',''))
  if(!active&&selected.name.includes('강화 '))return other??selected
  return active?u.skills.find(s=>s.name.includes('강화 ')&&s.name.replace('강화 ','')===selected.name)??selected:selected
}
function moves(units:Fighter[],b:Battle){
  return units.flatMap(unit=>blocked(unit,b.turn)||unit.state.round.rest?[]:Array.from({length:unit.slots},(_,slot)=>{
    let skill=unit.enemy?enemySkill(unit,b):unit.skills[draw(unit.sync,b.rng())]!
    if(!slot&&passiveValue(unit,'연참 장착')&&power(unit,'호흡')>=20)skill=unit.skills.find(s=>s.name==='연참')??skill
    if(!slot&&unit.profile===11016&&(unit.state.limit.voracity||power(unit,'고귀한 품격')&&skill===unit.skills[2])){
      const form=power(unit,'끊임없는 허기')>=150?'라 카스트라시옹(la castration)':'라 보라시테(la voracité)'
      if(unit.extra?.[form]){
        skill=unit.extra[form]
        if(unit.state.limit.voracity){
          delete unit.state.limit.voracity
          grant(unit,'고귀한 품격',1);grant(unit,'절박한 허기',1)
          unit.breaks=[]
        }
      }
    }
    return {unit,skill}
  })).sort((a,z)=>z.unit.speed-a.unit.speed||z.skill.base-a.skill.base)
}
function plan(b:Battle){
  b.turn++;b.step='start';b.used=[];b.last=undefined
  for(const u of living([...b.allies,...b.foes]))beginStatuses(b,u)
  sanctuary(b)
  const a=living(b.allies),e=living(b.foes)
  if(!a.length||!e.length){b.queue=[];b.step='end';return}
  const panic:Fighter[]=[]
  for(const u of [...a,...e]){
    if(u.panicTurn===b.turn-1&&u.panicTurn!==0)u.sp=0
    if(u.sp<=-45){
      u.panicTurn=b.turn
      if(!power(u,'탈의실'))panic.push(u)
      b.logs.unshift(u.name+' · '+u.panic)
    }
    const [lo,hi]=u.speedRange
    const minSpeed=Math.min(hi!,lo!+Math.floor(power(u,'관')/4))
    u.speed=power(u,'탈의실')?1:power(u,'방어 태세')?minSpeed:Math.max(1,minSpeed+speedBonus(u)+Math.floor(b.rng()*(hi!-minSpeed+1+power(u,'속도 상한 증가')+(hasForm(u,'태엽감기')?2:0)))+power(u,'신속')-power(u,'속박'))
    if(u.enemy){
      const slots=Math.max(1,u.pattern[Math.min(u.pattern.length,b.turn)-1]!)
      u.slots=Math.max(slots,Math.min(u.state.limit.slotCap??slots,slots+(u.state.limit.slots??0)))
      if(u.guard&&power(u,'취기')>=5&&passiveValue(u,'숙취 수비')){
        u.state.round.rest=1
        const guard=context(u,u,u.guard)
        fire(b,guard,'use')
        const shield=baseForce({unit:u,skill:u.guard},guard)+u.guard.coins.reduce((n,c)=>n+(b.rng()<chance(u)?coinPower(u,c):0),0)
        grant(u,'보호막',Math.max(1,shield))
        fire(b,guard,'block',1);fire(b,guard,'after')
        b.logs.unshift(u.name+' · '+u.guard.name+' · 보호막 +'+shield)
        delete u.state.now['취기']
      }
    }
  }
  const wedge=a.filter(x=>passiveValue(x,'쐐기 보조')&&x.sp> -45&&!power(x,'탈의실')&&!power(x,'방어 태세'))
  if(wedge.length===2&&wedge[0]!.profile!==wedge[1]!.profile){
    const speed=Math.max(...wedge.map(x=>x.speed))
    for(const x of wedge)x.speed=speed
  }
  distribute(a,e.reduce((n,u)=>n+u.slots,0),b.turn,b.rng)
  const friends=moves(a,b),enemies=moves(e,b)
  b.queue=enemies.map(foe=>{
    const prefer=passiveValue(foe.unit,'홍루 우선')?a.find(x=>x.owner===5):
      passiveValue(foe.unit,'단독 보복')&&e.length===1?a.find(x=>x.key===foe.unit.state.lastAttacker):undefined
    const score=(m:Move)=>(m.unit===prefer?10000:0)+(passiveValue(foe.unit,'약자 우선')&&power(m.unit,'약자')?5000:0)+expected(m,foe.unit)+Math.min(m.unit.speed,foe.unit.speed)*0.4+foe.unit.resist[m.skill.type]!
    const ally=foe.skill.free?undefined:friends.sort((x,y)=>score(y)-score(x)).shift()
    const taunts=a.filter(u=>power(u,'도발치')>0).sort((x,y)=>power(y,'도발치')-power(x,'도발치'))
    const bleeding=passiveValue(foe.unit,'출혈 대상 우선')?a.filter(x=>power(x,'출혈')):[]
    const target=ally?.unit??prefer??taunts[0]??pick(bleeding.length?bleeding:a,b.rng)
    const guard=!!(ally&&target.guard&&(power(target,'탈의실')||expected(ally,foe.unit)+3<expected(foe,target)&&target.hp<target.max*.55))
    return {ally,foe,target,guard}
  })
  for(const ally of friends){
    const score=(u:Fighter)=>u.hp/(1+power(u,'도발치'))/u.resist[ally.skill.type]!
    const target=e.slice().sort((x,y)=>score(x)-score(y))[0]!
    b.queue.push({ally,target,guard:false})
  }
  const speed=(q:Action)=>Math.max(q.ally?.unit.speed??0,q.foe?.unit.speed??0)
  b.queue.sort((x,y)=>speed(y)-speed(x))
  for(const u of panic){
    const options=u.egos.map(ego).filter(x=>x.corrode)
    if(options.length)panicCast(b,u,pick(options,b.rng))
  }
  openTurn(b)
  b.logs.unshift(`제${b.turn}턴 · 행동 ${b.queue.length}개 준비`)
}
export const waitMs=(b:Battle)=>b.step==='start'?2000:b.step==='end'?1500:0

export type Exchange={
  left:Fighter; right:Fighter; ally?:Move; foe?:Move; guard:boolean; ego?:string; preload?:Move
}
export type CoinState=boolean|'pending'|'skipped'
export type CoinHit=Roll & {
  faces:readonly CoinState[]
  slot:number; total:number; power:number; critical:boolean; red:boolean
  repeat:boolean; final:boolean; reply:boolean
}
type EgoCast=Pick<Cast,'id'|'mode'>
export type Beat=Exchange & (
  {phase:'rush'; cast?:EgoCast} |
  {phase:'clash'; round:number; av:number; ev:number; leftCoins:number; rightCoins:number;
    leftFaces:readonly CoinState[]; rightFaces:readonly CoinState[]; waiting?:boolean} |
  {phase:'windup'; winner:Move; total:number; faces:readonly CoinState[]; egoWin?:EgoCast} |
  {phase:'strike'; winner:Move; coin:CoinHit; waiting?:boolean}
)

// 일방 공격은 발동 즉시, 합은 최종 승리 후에만 일러스트부터 공격까지 한 번 재생한다.
export function egoPresentation(beat?:Beat):EgoCast|undefined{
  if(beat?.phase==='rush'&&(!beat.foe||beat.guard))return beat.cast
  if(beat?.phase==='windup')return beat.egoWin
}

// 서로 코인이 남아 있는 동안 합을 반복한다. 동률이 계속되는 데이터에도 상한을 둔다.
const mod=(ctx:Context,k:string)=>ctx.mods[k]??0
function baseForce(m:Move,ctx:Context){
  return m.skill.base+skillPower(m.unit,m.skill)+mod(ctx,'기본 위력')+mod(ctx,'최종 위력')
}
function clashRoll(m:Move,n:number,b:Battle,ctx:Context){
  let value=baseForce(m,ctx)+(power(ctx.target,'못')?power(m.unit,'광신'):0)+clashPower(m.unit)+mod(ctx,'합 위력')
  const faces:CoinState[]=m.skill.coins.map(()=>'skipped')
  for(let i=0;i<n;i++){
    bleed(b,m.unit)
    if(!m.unit.hp)break
    const plus=coinPower(m.unit,m.skill.coins[i]!+mod(ctx,'코인값'))
    const head=b.rng()<chance(m.unit)
    faces[i]=head
    if(head)value+=plus
  }
  return {value,faces}
}
function* duel(a:Move,e:Move,b:Battle,pair:Exchange,ac:Context,ec:Context){
  ac.advantage=Math.sign(expected(a,e.unit)-expected(e,a.unit))
  ec.advantage=-ac.advantage
  fire(b,ac,'clash');fire(b,ec,'clash')
  let left=ac.spent.coinCount??a.skill.coins.length,right=ec.spent.coinCount??e.skill.coins.length,rounds=0,av=0,ev=0
  while(left&&right&&rounds<50){
    const allyRoll=clashRoll(a,left,b,ac)
    av=allyRoll.value+bonus(a,e.unit)
    if(!a.unit.hp)return
    const foeRoll=clashRoll(e,right,b,ec)
    ev=foeRoll.value+bonus(e,a.unit)
    if(!e.unit.hp)return
    rounds++
    for(const unit of [a.unit,e.unit])if(passiveValue(unit,'예지안 합')&&power(unit,'예지안')){
      grant(unit,'예지안',-1)
      if(rounds<=5)grant(unit,'가속하는 미래',1)
      if(!power(unit,'예지안')){grant(unit,'예지안 과열',1);unit.state.round.heat=1}
    }
    if(av>ev)right--
    else if(av<ev)left--
    yield {...pair,phase:'clash' as const,round:rounds,av,ev,leftCoins:left,rightCoins:right,
      leftFaces:allyRoll.faces,rightFaces:foeRoll.faces}
  }
  const win=!!left&&(!right||av>ev||(av===ev&&b.rng()<.5))
  const winner=win?a:e,loser=win?e:a
  morale(winner.unit,'합 승리',loser.unit,rounds)
  morale(loser.unit,'합 패배',winner.unit,rounds)
  ac.rounds=ec.rounds=rounds
  ac.won=win;ec.won=!win
  const victor=win?ac:ec
  if(power(victor.target,'출혈')>=5&&victor.plan?.some(r=>r.key==='skillBleedWin'))victor.repeat='skillBleedWin'
  fire(b,win?ac:ec,'win');fire(b,win?ec:ac,'lose')
  fire(b,ac,'afterClash');fire(b,ec,'afterClash')
  return {winner,count:win?left:right,label:`합 ${rounds}회 · ${av} ↔ ${ev}`}
}
function damage(m:Move,v:Fighter,force:number,guard:boolean,b:Battle){
  const u=m.unit,s=m.skill
  const diff=u.level+s.mod+offense(u)-v.level-defense(v)
  const weak=power(v,['참격','관통','타격'][s.type]+' 내성 약화')+power(v,sins[s.sin]+' 내성 약화')
  const fixed=v.state.round.fixedResistance
  const physical=fixed?2:Math.min(v.stagger>=b.turn?Infinity:passiveValue(v,'물리 내성 상한')||Infinity,v.resist[s.type]??1)
  const scalar=Math.max(.22,physical+(fixed?2:v.sins[s.sin]??1)-1+weak*.1)
  return force*scalar*(1+diff/(Math.abs(diff)+25))*(guard?.35:1)*
    (v.stagger===b.turn?1.4+v.state.staggerPlus*.3:1)*(1+Math.max(0,b.turn-8)*.15)*multiplier(u,v,s)
}

// 합에서 깨진 코인도 원래 자리를 남긴다. 재사용은 같은 번호의 결과만 교체한다.
function attackPlan(winner:Move,ctx:Context,count:number){
  const order=sequence(ctx,count)
  const faces:CoinState[]=winner.skill.coins.slice(0,ctx.spent.coinCount).map(()=>'skipped')
  for(const step of order)faces[step.index-1]='pending'
  return {order,faces}
}

// 한 타가 끝날 때마다 진행을 멈춘다. 마지막 타격은 스킬 종료 효과를 처리한 후 표시한다.
function* attack(b:Battle,m:Move,ctx:Context,plan:ReturnType<typeof attackPlan>,victims:Fighter[],
  guard:boolean,opposing:Context,pair:Exchange,reply=false,evaded=false){
  const u=m.unit
  const targets=victims.map(target=>({target,before:target.hp,defender:target===opposing.user?opposing:context(target,u)}))
  ctx.newBreaks=[]
  const base=ctx.mods
  const faces=plan.faces.slice()
  const rolls=plan.order.map((x,slot)=>({...x,slot,reuse:0}))
  const size=rolls.length
  if(rolls.some(r=>r.cracked))b.logs.unshift(u.name+' · 파괴 불가 코인 '+rolls.filter(r=>r.cracked).map(r=>r.index).join(', '))
  let allHeads=size===faces.length,bonus=0
  let final:CoinHit|undefined
  ctx.allHeads=false
  ctx.landed=0
  ctx.landedTargets=new Set()
  for(const [i,step] of rolls.entries()){
    if(!u.hp||!targets.some(x=>x.target.hp))break
    const coin=step.index
    ctx.red=!!ctx.redCoins?.has(coin)
    ctx.cracked=step.cracked;ctx.reused=step.reuse>0
    const rules=rulesAt(ctx,coin)
    let primary=false,staggered=false
    if(!costBeforeCoin(b,ctx,coin)){faces[coin-1]='skipped';allHeads=false;continue}
    if(step.reuse)b.logs.unshift(u.name+' · '+m.skill.name+' · '+coin+'코인 재사용 '+step.reuse+'회')
    bleed(b,u)
    if(!u.hp)break
    const previous=targets.map(row=>row.target.hp)
    ctx.mods={...base}
    if(u.profile===10913&&power(u,'눈물 벼리기')>=3&&coin===m.skill.coins.length&&!step.reuse&&passiveValue(u,'꿰뚫는 검 적중')&&!ctx.ego){
      grant(u,'눈물 벼리기',-3);ctx.spent['눈물 벼리기']=3;u.state.round.tears=1
      grantPair(ctx.target,'침잠',3,3,u)
      ctx.mods['피해량']=mod(ctx,'피해량')+50
    }
    const ammo=power(u,'탄환')
    fire(b,ctx,'coin',coin)
    const finalBullet=ammo>0&&!power(u,'탄환')?passiveValue(u,'마지막 탄환 피해'):0
    if(!u.hp)break
    // 이전 적중으로 변한 정신력, 마비와 이번 코인 자체의 보정을 반영한다.
    const head=b.rng()<chance(u)
    if(coin===m.skill.coins.length&&ctx.spent.lastCoinBonus)ctx.mods['코인값']=mod(ctx,'코인값')+ctx.spent.lastCoinBonus
    const plus=coinPower(u,(step.cracked?1:m.skill.coins[coin-1]!)+mod(ctx,'코인값'))
    const roll:Roll={...step,head,coin:head?plus:0}
    bonus+=roll.coin
    allHeads=allHeads&&head
    ctx.allHeads=allHeads&&step.slot===size-1
    const deep=power(u,'깊은 들숨')&&power(u,'호흡')>=15&&(u.state.now['호흡']?.count??0)>=5
    const crit=critical(b,u,victims[0])
    if(crit&&deep){
      const n=Math.floor(power(u,'호흡')/5)
      const breath=u.state.now['호흡']!
      breath.power-=n
      ctx.mods['크리티컬 피해량']=mod(ctx,'크리티컬 피해량')+4*n
      if(!--u.state.now['깊은 들숨']!.power)delete u.state.now['깊은 들숨']
    }
    // 기존 전투의 레벨 보정과 스킬당 피해 규모를 유지하되 아직 굴리지 않은 코인은 제외한다.
    const strength=Math.max(0,baseForce(m,ctx)+bonus)
    const force=Math.max(1,strength+u.level*.38)/size
    const judge=passiveValue(u,'르누아르 심판')&&u.skills.includes(m.skill)&&coin===m.skill.coins.length?Math.min(5,power(u,'보존')+Math.floor(power(ctx.target,'약속된 못')/2)):0
    for(const [j,row] of targets.entries()){
      const v=row.target
      if(!v.hp||evaded&&v===opposing.user)continue
      if(j&&u.profile===10514&&m.skill===u.skills[2]&&coin<=3)continue
      ctx.landedTargets.add(v)
      if(!j){ctx.landed++;primary=true}
      if(!row.defender.spent.attacked){
        row.defender.spent.attacked=1
        v.state.round.attacks=(v.state.round.attacks??0)+1
        v.state.round['from:'+u.key]=1
      }
      u.state.lastTarget=v.key;u.state.round.hit=1
      if(!v.enemy&&v.owner===5)u.state.round.hongLu=1
      if(u.skills.includes(m.skill)&&power(u,'꿰뚫는 검')&&passiveValue(u,'꿰뚫는 검 적중')){
        const last=coin===m.skill.coins.length&&!b.queue.some(q=>q.ally?.unit===u&&!q.guard&&u.skills.includes(q.ally.skill))
        const n=last?power(u,'꿰뚫는 검'):1
        grant(u,'꿰뚫는 검',-n);grant(v,'침잠',n,false,false,u)
      }
      beforeDamage(v)
      row.defender.incoming=m.skill
      const hit={...ctx,target:v,head:roll.head,criticalHit:crit,additional:j!==0,mods:{...ctx.mods}}
      const firstHit=u.state.limit.firstHit?0:passiveValue(u,'첫 적중 피해량')
      u.state.limit.firstHit=1
      const weakness=m.skill.type===0?(ctx.ego?2:1)*passiveValue(v,'참격 약점')+(ctx.ego?passiveValue(v,'참격 에고 약점')/m.skill.coins.length:0):0
      const formation=v.state.round.chargedTeam?Math.min(10,living(b.allies).filter(x=>x.skills.some(charging)).length*2):0
      const grace=power(v,'가호')&&passiveValue(v,'가호 경감')?Math.min(20,Math.max(0,Math.floor(v.sp/2))):0
      const fencing=passiveValue(v,'팔레르모')?3*Math.min(5,power(v,'완성되어가는 교본')+power(u,'결투 고조')):0
      const reduced=fencing+(v.state.round.cover&&ctx.won===undefined?20:0)+formation+grace+(v.state.limit.steel?20:0)+(v.stagger>=b.turn?passiveValue(v,'흐트러짐 피해 경감'):0)+(power(v,'탈의실')?50:power(v,'새단장')?10:0)+passiveValue(v,'색욕 수비')
      const damp=power(u,'진동')?passiveValue(v,'진동 공격 경감'):0
      const appetite=j===0&&ctx.spent.appetite&&u.hp===u.max?5+Math.floor(b.rng()*6):0
      const conserve=!j&&u.skills.includes(m.skill)?Math.min(5,power(u,'보존'))*passiveValue(u,'보존 주 대상'):0
      const boost=conserve+reuseBonus(hit,roll,rules)+appetite+weakness-reduced-damp+firstHit+(roll.head?passiveValue(u,'앞면 피해량'):0)+(coin>=3?passiveValue(u,'후반 코인 피해량'):0)+mod(hit,'피해량')+mod(row.defender,'받는 피해량')+(crit?20+3*power(v,'홍매화')+10*power(u,'크리티컬 피해량 증가')+mod(hit,'크리티컬 피해량'):0)
      const normal=damage(m,v,Math.max(0,force+judge),guard&&v===opposing.user,b)*Math.max(.1,1+boost/100)
      const scatter=j&&u.profile===10514&&(m.skill===u.skills[1]||m.skill===u.skills[2])
      const rounded=Math.max(normal>0?1:0,Math.round(normal*(scatter?.5:1)))
      const beforeStagger=v.stagger
      const saved=power(v,'맞물리는 시간')?Math.floor(rounded*.3):0
      v.state.stored+=saved
      if(guard&&row.defender===opposing)fire(b,row.defender,'beforeHurt',coin)
      row.defender.hitShield=rounded>saved&&power(v,'보호막')>0
      if(row.defender.hitShield)ctx.hitShield=true
      hit.damage=hurt(b,v,rounded-saved,u)
      if(!j){
        ctx.mainDamage=(ctx.mainDamage??0)+hit.damage
        if(ctx.spent.appetite&&u.hp<u.max&&quota(u,'식탐',1,7))heal(u,2+Math.floor(b.rng()*4))
      }
      if(finalBullet)hurt(b,v,Math.round(hit.damage*finalBullet/100),u,'마지막 탄환')
      row.defender.damage=hit.damage
      ctx.damage=(ctx.damage??0)+hit.damage
      if(crit)b.logs.unshift(u.name+' · 크리티컬')
      if(v.hp)onHit(b,u,v,crit,!!ctx.spent.keepRupture)
      if(v.hp)teamHit(b,u,v,hit)
      // 처치한 코인도 적중했다. 대상의 생존 여부와 공격자의 획득 조건을 분리한다.
      fire(b,hit,'hit',coin)
      if(v.hp)coinHit(b,hit,roll,rules)
      fire(b,hit,roll.head?'head':'tail',coin)
      if(crit)fire(b,hit,'critical',coin)
      if(ctx.won)fire(b,hit,'winHit',coin)
      if(v.hp&&mod(hit,'추가 피해'))hurt(b,v,mod(hit,'추가 피해'),u,'추가 피해')
      if(v.hp)fire(b,row.defender,'hurt',coin)
      const broken=v.stagger===b.turn+1&&beforeStagger!==v.stagger
      if(broken)ctx.newBreaks.push(v)
      if(!j)staggered=broken
      if(broken)fire(b,hit,'breakHit',coin)
      if(broken||!v.hp)fire(b,hit,'breakOrKill',coin)
      if(!v.hp){
        if(coin===1&&v.enemy===u.enemy)ctx.spent.allyKill=1
        u.state.round.kills=(u.state.round.kills??0)+1
        fire(b,hit,'kill',coin)
      }
    }
    const repeat=primary&&rules.length>0&&shouldRepeat(b,ctx,roll,rules,crit,staggered)
    if(repeat)rolls.splice(i+1,0,{...step,reuse:step.reuse+1})
    const losses:Record<string,number>={}
    for(const [j,{target}] of targets.entries()){
      if(!previous[j]||j&&u.profile===10514&&m.skill===u.skills[2]&&coin<=3)continue
      losses[target.key]=Math.max(0,previous[j]!-target.hp)
    }
    const done=i===rolls.length-1||!u.hp||!targets.some(x=>x.target.hp)
    faces[coin-1]=head
    // 동시 합은 여러 타격을 미리 계산하므로 매 타격 시점의 결과만 보관한다.
    const snapshot:CoinState[]=done?faces.map(x=>x==='pending'?'skipped':x):faces.slice()
    const result:CoinHit={...roll,faces:snapshot,slot:step.slot,total:size,power:strength,critical:crit,red:ctx.red,repeat,final:done,reply}
    b.last={from:u.key,to:ctx.target.key,damage:losses,clash:!reply&&ctx.won!==undefined,defending:guard?opposing.user.key:undefined}
    if(done){final=result;break}
    yield {...pair,phase:'strike' as const,winner:m,coin:result}
  }
  ctx.cracked=false;ctx.reused=false;ctx.red=false
  ctx.mods=base
  fire(b,ctx,'after')
  return {damageByTarget:Object.fromEntries(targets.map(({target,before})=>[target.key,Math.max(0,before-target.hp)])),final}
}
function foresee(b:Battle,u:Fighter,incoming:Context,lost:boolean){
  const skill=u.guards?.[1],attacker=incoming.user,s=incoming.skill
  if(u.profile!==10916||!s||!skill||!passiveValue(u,'예지안 합')||!power(u,'예지안')||
    blocked(u,b.turn)||u.stagger>=b.turn||!quota(u,'예지'))return false
  if(b.predicting)b.shared=true
  const c=context(u,attacker,skill)
  c.incoming=s
  fire(b,c,'use')
  const roll=baseForce({unit:u,skill},c)+skill.coins.reduce((n,k)=>n+(b.rng()<chance(u)?coinPower(u,k)+mod(c,'코인값'):0),0)
  const success=roll>=baseForce({unit:attacker,skill:s},incoming)+s.coins.reduce((n,k)=>n+k*chance(attacker),0)
  grant(u,'예지안',lost?-5:-3)
  if(success){
    fire(b,c,'evade',1)
    const counter=u.extra?.['세치오나투라 디 코닐리오']
    if(counter)b.queue.unshift({ally:{unit:u,skill:counter},target:attacker,guard:false,follow:true})
  }
  fire(b,c,'after')
  if(!power(u,'예지안'))grant(u,'예지안 과열',1)
  b.logs.unshift(u.name+' · 예지 · 회피 '+(success?'성공':'실패'))
  return success
}
function* act(b:Battle,action:Action):Generator<Beat>{
  const {cast}=action
  const targets=cast?validTargets(b,cast):[]
  if(cast&&!targets.length)refund(b,cast)
  let ally=cast?targets.length?action.ally:undefined:
    action.ally&&!blocked(action.ally.unit,b.turn)?action.ally:undefined
  const foe=action.foe&&!blocked(action.foe.unit,b.turn)?action.foe:undefined
  if(!ally&&!foe)return
  if(ally&&action.follow&&ally.skill.name==='군주의 길을 열겠다'){
    const mate=b.allies.find(x=>x.owner+1===ally!.unit.state.round.command)
    if(!mate||blocked(mate,b.turn)||mate.stagger>=b.turn){
      const alone=Object.values(ally.unit.extra??{}).find(s=>s.name.startsWith('혈혈단신'))
      delete ally.unit.state.round.command
      if(alone)ally={unit:ally.unit,skill:alone}
    }
  }
  if(ally&&!cast&&!action.guard&&ally.unit.profile===10913&&power(ally.unit,'절망')&&ally.unit.skills.includes(ally.skill)){
    const index=ally.unit.skills.indexOf(ally.skill)
    const alternate=ally.unit.extra?.[['빛바랜 믿음','눈물로 벼려낸 검으로','아르카나 티어 앤 피어스'][index]!]
    if(alternate)ally={unit:ally.unit,skill:alternate}
  }
  if(ally&&!cast&&!action.guard&&!action.follow){
    const {unit:x,skill}=ally
    const i=x.skills.indexOf(skill)
    let name:string|undefined
    if(i>=0&&x.profile===10312&&power(x,'역변-리버스드'))
      name=['악당은... 어디있어....?','내 머릿속에서 나가줘...','리버스드 비트 / 리버스드 아르카나 슬레이브'][i]
    if(i===2){
      if(x.profile===10114&&power(x,'적진 주파')>=5)name='흑풍마각월참 [黑風馬脚月斬]'
      if(x.profile===10216&&power(x,'불꽃나비의 관')>=30)name='사출-정오'
      if(x.profile===10416&&power(x,'아르뮈르 에비이예')>=60)name='원 킥 - 쿠튀르 뮐티플'
      if(x.profile===11009&&power(x,'불안정 E.G.O'))name='타오르는 일격'
      if(x.profile===11216&&power(x,'새벽불')>=30)name='새벽녘'
    }
    if(name&&x.extra?.[name]&&([10312,11009].includes(x.profile!)||quota(x,'강화 '+name))){
      if(b.predicting)b.shared=true
      if(x.profile===10114)grant(x,'적진 주파',-5)
      ally={unit:x,skill:x.extra[name]!}
    }
  }
  const guard=!!(action.guard&&ally&&foe)
  if(guard&&ally){
    selectDefense(b,action)
    const skill=action.defense??ally.unit.guard
    if(skill)ally={unit:ally.unit,skill}
    if(ally.unit.profile===10617&&skill===ally.unit.guards?.[2])ally.unit.state.limit.replay=1
    if(action.protectedUnit&&passiveValue(ally.unit,'원호 첫 보호')){
      if(b.predicting)b.shared=true
      if(!b.allies.some(x=>x.state.round.firstCover)){
        ally.unit.state.round.firstCover=1
        grant(ally.unit,'보호',1,false,false,ally.unit,'담요 덮어주기')
      }
    }
    if(action.protectedUnit&&[10716,10815,11116].includes(ally.unit.profile??0)){
      adjust(action.protectedUnit,5)
      if(ally.unit.profile===11116)adjust(ally.unit,5)
    }
  }
  if(ally&&!cast&&!guard&&ally.unit.profile===10711&&ally.skill===ally.unit.skills[2]&&power(ally.unit,'탄환 - 로직 아틀리에')){
    const replacement=ally.unit.extra?.['로직 아틀리에제 고속분쇄탄']
    if(replacement)ally={unit:ally.unit,skill:replacement}
  }
  const clash=!!(ally&&foe&&!guard)
  const gain=ally&&!cast&&!action.follow?ally.skill.sin:undefined
  if(gain!==undefined&&gain>=0)b.energy[gain]!++
  if(cast&&ally){ally.unit.sins=ego(cast.id).resist;activateEgo(ally.unit,cast.id)}
  const single=foe??ally!
  // 미리 결정한 실제 공격 대상과 화면에서 접근하는 인물이 같아야 한다.
  const pool=living(single.unit.enemy?b.allies:b.foes)
  const intended=single.unit.enemy?action.ally?.unit:action.foe?.unit
  const firstTarget=intended??action.target
  const defender=targets[0]??(pool.includes(firstTarget)?firstTarget:pool[0])
  if(!defender)return
  const pair:Exchange={left:ally?.unit??defender,right:foe?.unit??defender,ally,foe,guard,
    ego:cast&&ally?ego(cast.id).name:undefined}
  const ac=context(pair.left,pair.right,ally?.skill)
  const ec=context(pair.right,pair.left,foe?.skill)
  ac.marked=action.marked;ac.firstSlot=action.firstSlot;ac.lastSlot=action.lastSlot;ac.personalFirst=action.personalFirst
  if(cast&&ally){
    ac.user.state.limit.lastEgo=cast.id
    ac.user.state.round['ego:'+cast.id]=1
  }
  ac.ego=ec.opposingEgo=!!cast
  if(cast?.mode==='침식')ac.user.state.round.corroded=1
  ac.incoming=ec.skill;ec.incoming=ac.skill
  ac.opponent=ec.mods;ec.opponent=ac.mods
  if(pair.left.enemy===pair.right.enemy&&ally){
    for(const observer of living(ally.unit.enemy?b.allies:b.foes))adjust(ally.unit,-passiveValue(observer,'아군 공격 정신력 피해'))
  }
  const counter=guard&&ac.user.profile===10902&&ac.skill===ac.user.guards?.[1]?ac.skill:undefined
  for(const ctx of [ac,ec])if(ctx.skill&&!(counter&&ctx===ac))fire(b,ctx,'use')
  prepareCoins(ac);prepareCoins(ec)
  const activation=cast&&ally?{id:cast.id,mode:cast.mode}:undefined
  yield {...pair,phase:'rush',cast:activation}
  if(!pair.left.hp||!pair.right.hp)return
  const result=ally&&foe&&clash?yield* duel(ally,foe,b,pair,ac,ec):
    {winner:single,count:(single===ally?ac:ec).spent.coinCount??single.skill.coins.length,label:guard?'수비':'일방'}
  if(!result||!pair.left.hp||!pair.right.hp)return
  if(clash){
    const loser=(result.winner===ally?ec:ac).user
    delete loser.state.round.inAttack;delete loser.state.round.basicAttack;delete loser.state.round.rushSkill
  }
  const {winner,count,label}=result
  const u=winner.unit,s=winner.skill
  const ctx=winner===ally?ac:ec
  fire(b,ctx,'attack')
  if(b.predicting&&s.weight+mod(ctx,'공격 가중치')>1)b.shared=true
  let victims:Fighter[]
  if(cast&&winner===ally)victims=targets
  else{
    const pool=living(u.enemy?b.allies:b.foes)
    const first=u.enemy?pair.left:pair.right
    victims=[...new Set([...(pool.includes(first)?[first]:[]),...pool])].slice(0,Math.max(1,s.weight+mod(ctx,'공격 가중치')))
  }
  // 일반 공격의 준비 자세가 끝나기 전에는 피해와 사망 효과를 적용하지 않는다.
  const plan=attackPlan(winner,ctx,count)
  // 합을 이긴 E.G.O만 타격 직전에 영상을 재생한다. 패자의 파괴 불가 코인은 별도 처리한다.
  if(activation&&clash&&winner===ally){
    yield {...pair,phase:'windup',winner,total:plan.order.length,faces:plan.faces,egoWin:activation}
  }else if(winner===foe||!cast)yield {...pair,phase:'windup',winner,total:plan.order.length,faces:plan.faces}
  const vision=winner===foe&&!guard?foresee(b,ac.user,ctx,clash):undefined
  const defending=guard?ac.skill:undefined
  if(defending?.kind==='방어')fire(b,ac,'block',1)
  let evaded=!!vision
  if(defending?.kind==='회피'){
    const move={unit:ac.user,skill:defending}
    const roll=baseForce(move,ac)+defending.coins.reduce((n,c)=>n+(b.rng()<chance(ac.user)?coinPower(ac.user,c):0),0)
    if(roll>=baseForce(winner,ctx)+s.coins.reduce((n,c)=>n+c*chance(u),0)){
      ac.spent.evade=roll
      fire(b,ac,'evade',1)
      b.logs.unshift(ac.user.name+' · 회피 성공')
      evaded=true
    }
  }
  const {damageByTarget,final}=yield* attack(b,winner,ctx,plan,victims,guard,winner===ally?ec:ac,pair,false,evaded)
  if(clash&&winner===foe&&ac.user.profile===10508&&ac.skill===ac.user.skills[2]&&ac.user.hp&&u.hp&&ctx.landed){
    const bone=ac.user.guards?.find(s=>s.name==='골단')
    if(bone){
      if(b.predicting)b.shared=true
      b.queue.unshift({ally:{unit:ac.user,skill:bone},target:u,guard:false,follow:true})
    }
  }
  // 기존 반격 연출에는 별도 기본 타격 피해를 추가하지 않는다.
  if(counter&&ac.user.hp&&u.hp){
    if(b.predicting)b.shared=true
    b.queue.unshift({ally:{unit:ac.user,skill:counter},target:u,guard:false,follow:true})
  }else if(defending?.kind==='반격'&&ac.user.hp&&u.hp){
    fire(b,ac,'attack')
    for(let i=1;i<=defending.coins.length&&u.hp;i++){
      fire(b,ac,'coin',i)
      fire(b,ac,'hit',i)
      fire(b,ac,b.rng()<chance(ac.user)?'head':'tail',i)
    }
    fire(b,ac,'after')
  }else if(defending&&ac.user.hp)fire(b,ac,'after')
  if(u.enemy&&!action.follow&&u.hp)for(const x of living(b.allies)){
    if(x.extra?.['발길질']&&passiveValue(x,'중지 수비')&&!blocked(x,b.turn)&&x.stagger<b.turn&&victims.some(y=>y.tags.includes('중지'))&&quota(x,'발길질')){
      if(b.predicting)b.shared=true
      b.queue.unshift({ally:{unit:x,skill:x.extra['발길질']},target:u,guard:false,follow:true})
    }
    if(!passiveValue(x,'협객')||blocked(x,b.turn)||x.stagger>=b.turn||!x.skills[2])continue
    const saved=victims.find(v=>v.hp<v.max*.25&&damageByTarget[v.key])
    if(!saved)continue
    const key=x.state.limit.rescue&&saved.profile===10613?'lordRescue':'rescue'
    if(x.state.limit[key])continue
    x.state.limit[key]=1
    if(b.predicting)b.shared=true
    b.queue.unshift({ally:{unit:x,skill:x.skills[2]},target:u,guard:false,follow:true})
  }
  queueRepeat(b,ctx,!!action.follow)
  if(!u.enemy&&u.hp)afterAttack(b,winner,ctx,!!action.follow)
  if(!u.enemy&&u.hp&&u.skills.includes(s)&&(!action.follow||u.profile===10414)){
    const penalty=!action.follow&&power(u,'규칙위반에의하는벌칙')>=3&&u.state.limit.punish!==b.turn
    const empty=u.profile===10414&&!power(u,'탄환 - 고독')
    const follow=penalty?u.extra?.['퍼니싱 버니싱 피니싱']:empty?u.extra?.['멈추지 않는 이야기']:undefined
    if(follow){
      if(b.predicting)b.shared=true
      const next=living(b.foes).sort((a,z)=>power(z,'태너리 규칙 위반')-power(a,'태너리 규칙 위반'))[0]
      if(next){
        b.queue.unshift({ally:{unit:u,skill:follow},guard:false,follow:true,target:penalty||!ctx.target.hp?next:ctx.target})
        if(penalty)u.state.limit.punish=b.turn
      }
    }
  }
  if(s.name==='멈추지 않는 이야기'&&u.profile===10414){adjust(u,-10);grant(u,'탄환 - 고독',6)}
  const effects=victims.map(v=>{
    const amount=damageByTarget[v.key]!
    return `${v.name} −${amount}${!v.hp?' 전투 불능':v.stagger===b.turn+1?' 흐트러짐':''}`
  })
  b.logs.unshift(`${label} · ${u.name} ${s.name} → ${effects.join(', ')}${gain!==undefined&&gain>=0?' · '+sins[gain]+' +1':''}`)
  b.logs.length=Math.min(100,b.logs.length)
  if(final)yield {...pair,phase:'strike',winner,coin:final}
  // 패배한 쪽은 한 번 더 합을 열거나 자원을 얻지 않고, 깨진 코인으로만 공격한다.
  if(!clash||!ally||!foe)return
  const reply=winner===ally?foe:ally
  const rc=winner===ally?ec:ac
  const actor=reply.unit
  if(!rc.redCoins?.size||!u.hp||blocked(actor,b.turn)||actor.stagger>=b.turn)return
  if(b.predicting)b.shared=true
  const others=living(actor.enemy?b.allies:b.foes)
  const chosen=reply===ally&&cast?targets.filter(x=>x.hp):[u,...others.filter(x=>x!==u)].slice(0,Math.max(1,reply.skill.weight+mod(rc,'공격 가중치')))
  if(!chosen.length)return
  actor.state.round.inAttack=1
  fire(b,rc,'attack')
  const response=attackPlan(reply,rc,0)
  b.last=undefined
  yield {...pair,phase:'windup',winner:reply,total:response.order.length,faces:response.faces}
  const dodged=reply===foe&&foresee(b,u,rc,false)
  const {damageByTarget:returned,final:last}=yield* attack(b,reply,rc,response,chosen,false,ctx,pair,true,dodged)
  b.logs.unshift(actor.name+' · 합 패배 후 파괴 불가 코인 · '+reply.skill.name+' → '+chosen.map(x=>x.name+' −'+returned[x.key]).join(', '))
  queueRepeat(b,rc,!!action.follow)
  if(!actor.enemy&&actor.hp)afterAttack(b,reply,rc,!!action.follow)
  if(last)yield {...pair,phase:'strike',winner:reply,coin:last}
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
    if(living(b.foes).length&&living(b.allies).length)closeTurn(b)
    if(!living(b.foes).length||!living(b.allies).length)finish(g,b)
    else plan(b)
    publishKeywords(b)
    return
  }
  b.step='action'
  b.last=undefined
  if(living(b.foes).length&&living(b.allies).length){
    const q=b.queue.shift()
    if(q)for(const beat of act(b,q)){
      publishKeywords(b)
      yield beat
    }
  }
  if(!living(b.foes).length||!living(b.allies).length){
    for(const q of b.queue)if(q.cast)refund(b,q.cast)
    b.queue=[]
  }
  if(!b.queue.length)b.step='end'
}

// 단일 대상끼리의 합을 기존 행동 순으로 판정한다. 실제 체력과 자원은 연출에 맞춰 반영한다.
function predictClash(b:Battle,ally:Move,foe:Move,rng:Battle['rng'],slots:Pick<Action,'firstSlot'|'lastSlot'|'personalFirst'|'marked'>){
  const copy=(u:Fighter)=>({...u,state:structuredClone(u.state)})
  const left=copy(ally.unit),right=copy(foe.unit)
  const trial:Battle={...b,predicting:true,queue:[],shared:false,allies:[left],foes:[right],rng,energy:b.energy.slice(),logs:[],last:undefined}
  const action={...slots,ally:{...ally,unit:left},foe:{...foe,unit:right},guard:false,target:left}
  const pair={ally,foe,left:ally.unit,right:foe.unit,guard:false}
  const rounds:Extract<Beat,{phase:'clash'}>[]=[]
  // 연출 중 E.G.O로 지불한 정신력은 남기고 각 판정의 변화만 반영한다.
  const frames:(()=>void)[]=[]
  let lsp=left.sp,rsp=right.sp
  let winner:Move|undefined
  let initialFaces:readonly CoinState[]|undefined
  const strikes:{coin:CoinHit;last:NonNullable<Battle['last']>;frame:()=>void}[]=[]
  for(const beat of act(trial,action)){
    if(trial.shared||!left.hp||!right.hp)return
    const snapshot=(x:Fighter,real:Fighter,prior:number)=>{
      const {hp,max,stagger,sp}=x,state=structuredClone(x.state)
      x.state.pendingKeywords=[]
      return ()=>{real.hp=hp;real.max=max;real.stagger=stagger;real.state=state;adjust(real,sp-prior)}
    }
    const a=snapshot(left,pair.left,lsp),e=snapshot(right,pair.right,rsp)
    lsp=left.sp;rsp=right.sp
    const frame=()=>{a();e()}
    if(beat.phase==='windup')initialFaces=beat.faces
    if(beat.phase==='clash')rounds.push({...beat,...pair})
    if(beat.phase==='strike'){
      winner=beat.winner===action.ally?ally:foe
      strikes.push({coin:beat.coin,last:trial.last!,frame})
    }else frames.push(frame)
  }
  // 처치와 사망은 다른 전투원의 정신력에도 영향을 줄 수 있다.
  if(!left.hp||!right.hp||!winner||!initialFaces||!strikes.at(-1)?.coin.final||!rounds.length)return
  return {pair,rounds,winner,rng,strikes,initialFaces,logs:trial.logs,frames}
}

function independentClashes(b:Battle){
  const group:NonNullable<ReturnType<typeof predictClash>>[]=[]
  if(needsTeam(b))return group
  const busy=new Set<Fighter>()
  let rng=b.rng
  for(const {ally,foe,cast,guard,firstSlot,lastSlot,personalFirst,marked} of b.queue){
    if(!ally||!foe||cast||guard||(ally.unit.profile===10711&&power(ally.unit,'탄환 - 로직 아틀리에')||ally.unit.profile===10913&&power(ally.unit,'절망')))break
    if([ally,foe].some(({unit,skill})=>busy.has(unit)||blocked(unit,b.turn)||skill.weight>1||skill.free))break
    const plan=predictClash(b,ally,foe,rng.clone(),{firstSlot,lastSlot,personalFirst,marked})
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
  for(const {pair,frames} of group){
    frames[0]!()
    const sin=pair.ally.skill.sin
    if(sin>=0)b.energy[sin]!++
  }
  publishKeywords(b)
  yield group.map(({pair,winner})=>({...pair,phase:'rush',preload:winner}))
  const longest=Math.max(...group.map(p=>p.rounds.length))
  for(let i=0;i<longest;i++){
    for(const p of group)if(i<p.rounds.length)p.frames[i+1]!()
    publishKeywords(b)
    yield group.map(({rounds,winner})=>({
      ...rounds[Math.min(i,rounds.length-1)]!,waiting:i>=rounds.length,preload:winner
    }))
  }
  for(const p of group)p.frames.at(-1)!()
  publishKeywords(b)
  yield group.map(({pair,winner,strikes,initialFaces})=>({...pair,phase:'windup',winner,total:strikes[0]!.coin.total,faces:initialFaces}))
  // 각 레인의 해당 코인만 적용한다. 짧은 스킬은 제자리에서 기다리며 피해를 반복하지 않는다.
  const most=Math.max(...group.map(p=>p.strikes.length))
  for(let i=0;i<most;i++){
    const damage:Record<string,number>={}
    const beats:Beat[]=group.map(({pair,winner,strikes})=>{
      const waiting=i>=strikes.length
      const {frame,coin,last}=strikes[Math.min(i,strikes.length-1)]!
      if(!waiting){
        frame()
        Object.assign(damage,last.damage)
        b.last={...last,damage}
      }
      return {...pair,phase:'strike',winner,coin,waiting}
    })
    if(i===most-1){
      for(const p of group)b.logs.unshift(...p.logs)
      b.logs.length=Math.min(100,b.logs.length)
    }
    publishKeywords(b)
    yield beats
  }
  if(!b.queue.length)b.step='end'
}

export function tick(g:Game,b:Battle){
  const action=playAction(g,b)
  while(!action.next().done){ /* 다음 판정까지 진행 */ }
}
