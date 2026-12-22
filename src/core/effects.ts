import {startKeywordEvent,finishKeywordEvent,poiseBonus,afterSkillGrant} from './keywordTriggers'
import {selectDefense,assignCover} from './guards'
import {draw,isGuard} from './fighter'
import {formationSupport,beforeUse} from './followUps'
import {heal,quota} from './unique'
import {specialEffect,infliction,grantPoise,gainThorns} from './passiveEvents'
import {meets,multiplierFor,charging} from './conditions'
import {fuel,applyImmediate,inflictBonus,initializeRounds,skillTriggers,specialFormation} from './skillTriggers'
import {effects,tracking,ego,sins,type Effect,type Passive,type Skill} from './data'
import {adjust,living,type Battle,type Fighter,} from './fighter'
import {bleed,burst,changeBlood,changeTremor,count,deluge,endStatuses,grant,hasForm,hurt,pay,passiveValue,power,side,spend,stagger} from './status'

export type Context={
  user:Fighter;target:Fighter;skill?:Skill;incoming?:Skill;prisoner?:number;dry?:boolean;hitShield?:boolean;mods:Record<string,number>;spent:Record<string,number>
  marked?:boolean;head?:boolean;newBreaks?:Fighter[];cracked?:boolean;reused?:boolean;red?:boolean;redCoins?:Set<number>;repeat?:string;plan?:Effect[]
  firstSlot?:boolean;lastSlot?:boolean;personalFirst?:boolean;advantage?:number;mainDamage?:number
  allHeads?:boolean;landed?:number;criticalHit?:boolean;rounds?:number;replaceRupture?:boolean;ego?:boolean;opposingEgo?:boolean
  landedTargets?:Set<Fighter>;seen:Set<number>;damage?:number;opponent?:Record<string,number>;won?:boolean;additional?:boolean
}
export const context=(user:Fighter,target:Fighter,skill?:Skill):Context=>({user,target,skill,mods:{},spent:{},seen:new Set()})
export function resourceReady(b:Battle,p:Passive){
  if(!p.condition||p.condition==='자원 조건 없음')return true
  const conditions=[...p.condition.matchAll(/(분노|색욕|나태|탐식|우울|오만|질투) ×(\d+)/g)]
  if(!conditions.length)return false
  const stock=p.condition.includes('공명')?b.resonance:b.energy
  return conditions.every(([,sin,n])=>(stock?.[sins.indexOf(sin!)]??0)>=Number(n))
}
function value(u:Fighter,k:string,f=''){
  if(k==='잃은 체력')return 100*(1-u.hp/u.max)
  if(k==='부정 효과')return Object.keys(u.state.now).filter(k=>/화상|출혈|파열|진동|침잠|취약|마비|속박|감소|약화|저주|못/.test(k)).length
  if(k==='누적 소모 혈찬')return u.state.bloodSpent
  if(k==='효과수')return Object.keys(u.state.now).length
  if(k==='가한피해')return u.state.dealt
  if(k==='정신력')return u.sp
  if(k==='체력')return 100*u.hp/u.max
  if(k==='속도')return u.speed
  if(f==='횟수')return count(u,k)
  return power(u,k)+(f.includes('합')?count(u,k):0)
}
function active(b:Battle,ctx:Context,r:Effect){
  const {user:u,target:v}=ctx
  if(r.burningOnKill&&v.hp)return false
  if(r.sort==='ammo'&&(!power(u,'탄환')||!ctx.skill?.effects?.some(i=>effects[i]?.key==='탄환'&&effects[i]!.amount<0)))return false
  if(r.faster&&u.speed-v.speed<r.faster)return false
  if(r.plain&&v.state.now['진동']?.forms?.length)return false
  if(r.absent&&hasForm(v,r.absent))return false
  if(r.spent&&(ctx.spent[r.spent]??0)<(r.minSpent??1))return false
  if(r.resonance!==undefined&&(b.resonance?.[r.resonance]??0)<2)return false
  if(!r.cond)return true
  const n=value(r.selfCond?u:v,r.cond,r.field)+(r.second?power(r.selfSecond?u:v,r.second):0),t=r.threshold!
  switch(r.op){
    case '≥':return n>=t
    case '≤':return n<=t
    case '&gt;':case '>':return n>t
    case '&lt;':case '<':return n<t
    default:return n===t
  }
}

function recipients(b:Battle,u:Fighter,v:Fighter,r:Effect){
  if(r.to==='self')return [u]
  if(r.to==='target')return [v]
  if(r.to==='both')return u===v?[u]:[u,v]
  if(b.predicting)b.shared=true
  if(r.to==='linked')return living(side(b,u)).filter(x=>x!==u&&power(x,'이어진 실'))
  if(r.to==='renoir')return living(side(b,u)).filter(x=>x!==u&&(x.tags+x.label).includes('르누아르'))
  if(r.to==='lowRupture')return living(u.enemy?b.allies:b.foes).sort((a,z)=>count(a,'파열')-count(z,'파열')).slice(0,1)
  if(r.to==='fastestEnemy')return living(u.enemy?b.allies:b.foes).sort((a,z)=>z.speed-a.speed).slice(0,1)
  if(r.to==='gaze'){
    const gaze=(x:Fighter)=>x.state.round.deathGaze??(power(x,'시선')+power(x,'경멸의 시선'))
    return living(u.enemy?b.allies:b.foes).sort((a,z)=>gaze(z)-gaze(a)).slice(0,r.n)
  }
  if(r.to==='rouge')return living(side(b,u)).filter(x=>x.profile===11016)
  if(r.to==='lust')return living(side(b,u)).filter(x=>x===u||b.queue.some(q=>q.ally?.unit===x&&(q.guard?q.defense:q.ally.skill)?.sin===1))
  if(r.to==='heishou'){
    const team=living(side(b,u)).filter(x=>x.tags.includes('흑수'))
    if(r.sort==='hp')team.sort((a,z)=>a.hp/a.max-z.hp/z.max)
    return team.slice(0,r.n??Math.max(0,...(b.resonance??[])))
  }
  if(r.to==='targets')return [v,...living(u.enemy?b.allies:b.foes).filter(x=>x!==v)].slice(0,r.n??1)
  if(r.to==='neighbors'){
    const line=living(side(b,u)),index=line.indexOf(u)
    return line.filter((_,i)=>Math.abs(i-index)===1)
  }
  if(r.to==='fewestDebuffs')return living(u.enemy?b.allies:b.foes).sort((a,z)=>value(a,'부정 효과')-value(z,'부정 효과')).slice(0,r.n)
  if(r.to==='lowestBurn'&&r.sort==='burnCount')return living(u.enemy?b.allies:b.foes).map(x=>({x,tie:b.rng()})).sort((a,z)=>count(a.x,'화상')-count(z.x,'화상')||a.tie-z.tie).slice(0,r.n).map(t=>t.x)
  if(r.to==='lowestBurn')return living(u.enemy?b.allies:b.foes).map(x=>({x,tie:b.rng()})).sort((a,z)=>power(a.x,'화상')-power(z.x,'화상')||a.tie-z.tie).slice(0,r.n??1).map(t=>t.x)
  if(r.to==='others')return living([...b.allies,...b.foes]).filter(x=>x!==u)
  if(r.to==='lastAttacker')return living([...b.allies,...b.foes]).filter(x=>x.key===u.state.lastAttacker)
  if(r.to==='enemies'||r.to==='randomEnemy'){
    const enemies=living(u.enemy?b.allies:b.foes)
    if(r.to==='enemies')return enemies
    return enemies.map(f=>({f,key:b.rng()})).sort((a,z)=>a.key-z.key).slice(0,r.n??1).map(x=>x.f)
  }
  const group=living(side(b,u)).filter(m=>!r.other||m!==u)
  if(r.sort==='renoirCharge')return [u,...group.filter(x=>(x.label+x.tags).includes('르누아르')).sort((a,z)=>count(a,'충전')-count(z,'충전')).slice(0,1)]
  if(r.to==='charged'){
    const row=group.filter(x=>power(x,'충전'))
    return row.length?[row[Math.floor(b.rng()*row.length)]!]:[]
  }
  if(r.sort==='firstCharged')return group.filter(x=>['충전','보존','맥동','표류 관성','생체 재료'].some(k=>power(x,k)||count(x,k))).slice(0,1)
  if(r.sort==='firstAmmo')return group.filter(x=>x.state.limit.initialAmmo).slice(0,1)
  if(r.sort==='taunt')return group.filter(x=>power(x,'도발치')).sort((x,y)=>power(y,'도발치')-power(x,'도발치')).slice(0,1)
  if(r.sort==='loss')return group.filter(x=>x.state.round.hpLoss).sort((x,y)=>y.state.round.hpLoss!-x.state.round.hpLoss!).slice(0,1)
  if(r.sort==='overPanic')return group.filter(x=>x.sp> -40).sort((x,y)=>x.sp-y.sp).slice(0,1)
  if(r.sort==='fixer')return group.sort((x,y)=>Number(y.label.includes('해결사'))-Number(x.label.includes('해결사'))||x.speed-y.speed).slice(0,1)
  if(r.sort==='thumb')return group.sort((x,y)=>Number(y.tags.includes('엄지'))-Number(x.tags.includes('엄지'))||y.speed-x.speed).slice(0,1)
  if(r.sort==='bleedTotal')return group.sort((a,z)=>power(z,'출혈')+count(z,'출혈')-power(a,'출혈')-count(a,'출혈')).slice(0,1)
  if(r.sort==='chargePriority'){
    const priority=(a:Fighter)=>Number(a.skills.some(s=>charging(s)||s.effects?.some(i=>effects[i]?.key==='충전'&&effects[i]!.amount<0)))
    const row=group.sort((a,z)=>priority(z)-priority(a)||count(a,'충전')-count(z,'충전')).slice(0,r.n??1)
    return r.to==='pair'?[u,...row]:row
  }
  if(r.sort==='bleed')return group.sort((x,y)=>power(y,'출혈')-power(x,'출혈')).slice(0,1)
  if(r.sort==='snake')return group.filter(x=>x.tags.includes('흑수 - 사')).sort((a,z)=>a.owner-z.owner).slice(0,r.n)
  if(r.sort==='poiseCount')return group.sort((a,z)=>count(a,'호흡')-count(z,'호흡')).slice(0,r.n)
  if(r.sort==='lowPoise')return group.filter(x=>power(x,'호흡')).sort((a,z)=>power(a,'호흡')-power(z,'호흡')).slice(0,1)
  if(r.sort==='returned')return group.filter(x=>(x.state.limit.returnTurn??0)>u.state.dead&&(r.when!=='복귀한 턴'||x.state.limit.returnTurn===b.turn)).sort((a,z)=>a.owner-z.owner).slice(0,1)
  if(r.sort==='guard')return group.filter(x=>b.queue.some(q=>q.ally?.unit===x&&q.guard))
  if(r.sort==='sane')return group.filter(x=>x.panicTurn!==b.turn).sort((a,z)=>a.sp-z.sp).slice(0,1)
  if(r.sort==='chargeProfile')return group.filter(x=>x.skills.some(charging)).sort((a,z)=>count(a,'충전')-count(z,'충전')).slice(0,1)
  if(r.sort==='mostAmmo')return group.filter(x=>power(x,'탄환')).sort((a,z)=>power(z,'탄환')-power(a,'탄환')).slice(0,1)
  if(r.sort==='fanatic')return group.filter(x=>power(x,'광신')).sort((a,z)=>a.sp-z.sp).slice(0,1)
  if(r.to==='white')return group.filter(x=>x.passives.some(p=>p.name==='백화'))
  if(r.to==='mermaids')return group.filter(x=>x.passives.some(p=>p.name==='고래와의 연결'))
  if(r.to==='blade')return group.filter(x=>x.name.includes('검계')||x.tags.includes('검계'))
  if(r.to==='kuro')return group.filter(x=>x.name.includes('흑운회')||x.tags.includes('흑운회')||x===u)
  if(r.to==='all')return group
  if(r.sort==='ammo')return group.filter(x=>power(x,'탄환')>0).sort((a,z)=>power(a,'탄환')-power(z,'탄환')).slice(0,1)
  if(r.sort==='random')return group.map(f=>({f,key:b.rng()})).sort((a,z)=>a.key-z.key).slice(0,r.n??1).map(x=>x.f)
  const score=(x:Fighter)=>r.sort==='charge'?count(x,'충전'):r.sort==='poise'?power(x,'호흡'):r.sort==='health'?x.hp:r.sort==='tremor'?count(x,'진동'):r.sort==='sp'?x.sp:r.sort==='speed'?x.speed:r.sort==='max'?x.max:r.sort==='hp'?x.hp/x.max:x.owner
  const selected=group.sort((a,z)=>(score(a)-score(z))*(r.high?-1:1)).slice(0,r.n??1)
  return r.to==='pair'?[u,...selected]:selected
}
const modKeys=['기본 위력','최종 위력','합 위력','코인값','피해량','받는 피해량','추가 피해','공격 가중치','크리티컬 피해량']
// Auto-battle commits one attack per slot. For discard skills only, draw one
// unselected alternative per slot. Never cancel or replace a committed move.
function discard(b:Battle,c:Context,r:Effect){
  const u=c.user,round=u.state.round
  if(b.predicting){b.shared=true;return}
  const pool=[]
  for(let i=0;i<Math.max(1,u.slots);i++){
    const key='unused:'+i
    const rank=round[key]??=draw(u.sync,b.rng())
    if(rank>=0&&u.skills[rank])pool.push({i,rank,key,tie:r.formula==='무작위'?b.rng():0})
  }
  if(r.formula==='무작위')pool.sort((a,z)=>a.tie-z.tie)
  else if(r.formula!=='현재')pool.sort((a,z)=>(a.rank-z.rank)*(r.formula==='고등급'?-1:1))
  const chosen=pool.slice(0,r.amount)
  if(r.formula==='무작위')chosen.sort((a,z)=>a.rank-z.rank)
  for(const {i,key,rank} of chosen){
    round[key]=-1
    const skill=u.skills[rank]!
    const ctx=context(u,c.target,skill)
    ctx.personalFirst=i===0;ctx.spent.rank=rank+1
    fire(b,ctx,'discard')
    b.logs.unshift(u.name+' · '+skill.name+' 버림')
    if(passiveValue(u,'버림 피해량'))grant(u,'피해량 증가',quota(u,'버림 피해량',rank+1,3))
    for(const a of living(side(b,u))){
      if(a===u)continue
      if(passiveValue(a,'자율 학습')&&quota(a,'자율 학습',1,3)){
        grant(a,'지식 단련',1);grant(u,'지식 단련',1,false,false,a)
        a.state.round['학습:'+u.key]=1
      }
      if(passiveValue(a,'동료 지식')&&rank+1>power(a,'탐구한 지식'))grant(a,'탐구한 지식',1)
    }
  }
}

function run(b:Battle,ctx:Context,at:string,coin:number,ids:number[],passive?:Passive,fromSupport=false){
  const {user:u,target:v}=ctx
  const paid=new Set<string>()
  const priorPaid=u.state.round.chargePaid??0
  let absorbed:boolean|undefined
  for(const id of ids){
    const rule=effects[id]!
    if(!passive&&at==='use'&&rule.formula==='이번 턴 피격')u.state.round.tremorOnHit=id
    const r=rule.formula==='공명 수만큼 적'?{...rule,n:Math.max(0,...b.resonance??[])}:rule.formula==='공명별 지원'?{...rule,n:Math.min(4,1+Math.floor(Math.max(0,...(b.resonance??[]))/2))}:rule.formula==='속박별 아군 수'?{...rule,n:Math.floor(power(u,'속박')/rule.divisor!)}:rule.to==='targets'?{...rule,n:Math.max(1,(ctx.skill?.weight??1)+(ctx.mods['공격 가중치']??0))}:rule
    if(!passive&&at==='use'&&r.at==='end')u.state.end.push({id,target:v.key})
    if(r.at!==at||r.coin&&r.coin!==coin||!u.hp&&at!=='ownDeath')continue
    if(u.profile===11211&&r.key==='12구산 연료'&&r.amount===100&&isGuard(u,ctx.skill))delete u.state.now['과열 연료']
    if(r.coinState==='intact'&&ctx.cracked||r.coinState==='reused'&&!ctx.reused)continue
    if(ctx.additional&&(r.to!=='target'||r.mainOnly)&&!(at==='kill'&&r.formula==='흉통 처치'))continue
    if(!v.hp&&r.to==='target'&&['hit','winHit','head','tail','critical'].includes(at))continue
    if(!meets(b,ctx,r,coin)||!active(b,ctx,r))continue
    const name=r.randomStatus?['화상','출혈','진동','파열','침잠'][Math.floor(b.rng()*5)]!:r.key
    const limit=passive?.name+'#'+id+(r.perTarget||['target','targetTurn'].includes(r.once??'')?'#'+v.key:'')
    if(r.battleLimit&&(u.state.limit[limit]??0)>=r.battleLimit)continue
    const once=r.once==='battle'||r.once==='target'?-1:r.once==='turn'||r.once==='targetTurn'?b.turn:0
    if(once&&u.state.limit[limit]===once||r.once==='skill'&&ctx.seen.has(id))continue
    let n=r.amount*multiplierFor(b,u,r,ctx)
    if(name==='스킬 버림'){discard(b,ctx,r);continue}
    if(r.formula==='버린 등급'){
      n*=ctx.spent.rank??0
      if(passive?.name==='성실한 배움'&&power(u,'탐구한 지식'))n*=1.5
    }
    if(r.formula==='경혈 비례')n=Math.min(2,Math.floor(power(u,'경혈')/10))
    if(r.formula==='대상 진동 소모')spend(v,'진동',4)
    if(!passive&&(/(위력|횟수) 부여 강화$/.test(name)||name==='출혈의 화상 전환')){
      ctx.spent[name]=n
      continue
    }
    if(!passive&&r.to==='target'&&r.coin&&n>0)n+=ctx.spent[name+(r.count?' 횟수':' 위력')+' 부여 강화']??0
    if(!passive&&name==='화상'&&ctx.spent['rocket:'+coin]===0)continue
    if(!passive&&name==='고독'&&ctx.skill?.name==='멈추지 않는 이야기'&&(power(v,'고독')||v.state.next['고독']?.power)){
      if(power(v,'진동')){burst(b,u,v);fire(b,ctx,'burst',coin);spend(v,'진동',1,true)}
      continue
    }
    if(r.formula==='연료 15 소모'&&!fuel(u,15)||r.formula==='연료 10 소모'&&!fuel(u,10))continue
    if(r.formula==='보호막 추가'&&ctx.hitShield)n++
    if(r.formula==='저택의 메아리 추가'&&power(v,'저택의 메아리'))n=3
    if(r.formula==='처치 충전')n=Math.min(r.cap!,power(u,'충전')+(r.n===2?2:0))
    if(r.formula==='화상 보충')n=u.hp*5<=u.max?Math.max(0,30-power(u,'화상')):0
    if(r.formula==='피격 횟수')n*=(u.state.round[limit]??0)+1
    if(r.formula==='지령 해금'){
      const stage=power(u,'해금 - II')?3:2
      const diff=Math.max(0,3*stage-power(u,'지령의 가호'))
      delete u.state.now['해금 - I'];delete u.state.now['해금 - II']
      grant(u,stage===3?'해금 - III':'해금 - II',1)
      grant(u,'지령의 가호',diff)
      grant(u,'카르마',diff*5,false,true)
      if(once)u.state.limit[limit]=once
      continue
    }
    if(r.formula==='램프 보충'||r.formula==='충전 보충'||r.formula==='맥동 보충'){
      if(name==='맥동'&&power(u,'폭주'))continue
      n=Math.max(0,n-(r.count?count:power)(u,name))
      u.hp=Math.max(1,u.hp-Math.floor(u.max*n/100))
    }
    if(r.formula==='초과 충전'){
      const amount=Math.min(10,Math.max(0,count(u,'충전')-15))
      if(amount){pay(u,'충전',amount,true);heal(u,Math.floor(u.max*amount/100))}
      n=Math.floor(amount/3)
    }
    if(name==='마지막 코인 부여 증가'){
      const key='lastBonus:'+v.key
      ctx.spent[key]=(ctx.spent[key]??0)+n
      continue
    }
    if(!passive&&r.coin&&r.coin===ctx.skill?.coins.length&&r.to==='target'&&n>0)n+=ctx.spent['lastBonus:'+v.key]??0
    if(r.formula==='초과 적안')n=Math.max(0,Math.min(5,(ctx.spent['적안']??0)-15))
    if(r.formula==='충전 비례 횟수')n=Math.min(r.cap!,n+power(u,'충전'))
    if(r.formula==='파열 비례 호흡')n=Math.min(r.cap!,n+Math.floor(power(v,'파열')/5))
    if(r.formula==='부족한 충전'||r.formula==='체력 소모 충전'){
      n=Math.max(0,n-count(u,'충전'))
      if(r.formula==='체력 소모 충전')hurt(b,u,Math.floor(u.max*.02*n),u,'충전')
      if(!u.hp)continue
    }
    if(r.formula==='충전 역장 변환'){
      const paid=pay(u,'충전',count(u,'충전'),true)
      ctx.spent['충전']=(ctx.spent['충전']??0)+paid
      n=Math.floor(paid/2)
    }
    if(r.formula==='진동 위력 회수'){
      const used=spend(v,'진동',3)
      if(n===2&&used>1)grant(v,'속박',used-1,false,true,u,ctx.skill?.name)
      n*=used
    }
    if(r.formula==='진동 횟수 양도'){
      if(!ctx.additional)ctx.spent.tremorGift=pay(u,'진동',n,true)
      n=ctx.spent.tremorGift??0
    }
    if(r.formula==='진동 폭발 충전 전환'){
      if(!ctx.spent['burst:'+v.key+':'+coin])continue
      spend(v,'진동',2,true)
      n=pay(u,'충전',n,true)
      ctx.spent['충전']=(ctx.spent['충전']??0)+n
    }
    if(r.formula==='속도 차이 파열')n=Math.max(0,Math.min(r.cap!,u.speed-v.speed))
    if(r.formula==='충전 위력 차감')n=Math.max(0,n-power(u,'충전'))
    if(r.formula==='진동 횟수 이전'){
      if(!ctx.additional)ctx.spent.tremorTransfer=pay(u,'진동',count(u,'진동'),true)
      n=Math.min(r.cap!,ctx.spent.tremorTransfer??0)
    }
    if(r.formula==='결투 호흡'||r.formula==='횟수 소모 호흡'){
      n=pay(u,'호흡',n,true)
      if(r.formula==='결투 호흡'&&power(v,'결투 선포 - 싱클레어'))n*=2
    }
    if(r.formula==='초과 예지안')n=Math.max(0,Math.min(4,Math.floor((power(u,'예지안')-10)/2)))
    if(r.formula==='조준 보호막')n=Math.floor(n/Math.max(1,power(u,'목표 조준')))
    if(r.formula==='잃은 체력 보호막')n=Math.floor((u.max-u.hp)*n/100)
    if(r.formula==='본인 체력 보호막')n=Math.max(1,Math.floor(u.max*n/100))
    if(r.absorbSinking){
      if(absorbed===undefined){
        absorbed=b.rng()<.5
        if(!absorbed&&power(v,'침잠')>=10){spend(v,'침잠',10);absorbed=true}
      }
      if(!absorbed)continue
    }
    if(r.debuffBonus&&value(v,'부정 효과')>=r.debuffBonus)n+=2
    if(r.formula==='기존 화상 추가'&&power(v,'화상'))n++
    if(r.formula==='정신력별 화상')n+=u.sp>=45?2:u.sp>=30?1:0
    if(r.formula==='해금 호흡')n=power(u,'해금 - III')?3:power(u,'해금 - II')?2:power(u,'해금 - I')?1:0
    if(r.formula==='호흡 보충')n=Math.max(0,n-count(u,'호흡'))
    if(r.formula==='합 횟수 호흡')n=Math.min(r.cap!,ctx.rounds??0)
    if(r.formula==='호흡 절반 소모')n=pay(u,'호흡',Math.min(10,Math.floor(count(u,'호흡')/2)),true)
    if((passive?.name==='의문'||passive?.name==='생명')&&passiveValue(u,'무책임')&&living(side(b,u)).every(x=>x===u||x.name===u.name))n*=2
    if(r.formula==='체력 우위 50당'){
      n=Math.max(0,Math.min(3,Math.floor((u.hp-v.hp)/50)))
      if(n)ctx.spent.healthClash=1
    }
    if(!n&&!r.variant)continue
    if(r.starving&&ctx.spent['혈찬'])continue
    if(r.turnLimit&&(u.state.round[limit]??0)>=r.turnLimit){
      if(r.blood)ctx.spent['혈찬']=-1
      continue
    }
    if(r.blood){
      const used=-changeBlood(b,-r.blood)
      u.state.bloodSpent+=used
      if(used)gainThorns(b,u)
      ctx.spent['혈찬']=(ctx.spent['혈찬']??0)+used
      n=Math.floor(used/r.divisor!)
      if(used)b.logs.unshift(u.name+' · 혈찬 −'+used)
      if(!n)continue
    }
    if(name==='혈찬'){
      const diff=changeBlood(b,n)
      if(diff<0)ctx.spent[name]=(ctx.spent[name]??0)-diff
      continue
    }
    if(r.spotter&&u.state.limit[limit]!==b.turn&&(u.label.includes('마침표 사무소')||count(u,'호흡')<5)){
      n=4
      u.state.limit[limit]=b.turn
    }
    if(r.addRes!==undefined)n=Math.min(r.cap!,n+(b.resonance?.[r.addRes]??0))
    if(r.maxRes)n=Math.min(r.cap!,Math.max(n,...(b.resonance??[])))
    if(r.scale){
      const raw=r.scaleField==='소모량'?ctx.spent[r.scale]??0:value(r.selfScale?u:v,r.scale,r.scaleField)
      const total=raw+(r.second?power(r.selfSecond?u:v,r.second):0)
      const multiplier=Math.max(0,Math.floor(total/Math.max(1,r.divisor!)))
      n*=multiplier
      if(r.cap)n=Math.sign(n)*Math.min(Math.abs(n),r.cap)
      if(!n)continue
    }
    if(r.formula==='호흡 턴 상한'){
      n=quota(u,'사수의 파이프',n,20)
      if(!n)continue
    }
    if(r.chance!==undefined&&b.rng()>=r.chance/100)continue
    if(r.pay&&!paid.has(r.pay+'#'+r.price)){
      let price=Math.max(0,r.price!-(r.pay==='충전'&&r.payCount?passiveValue(u,'충전 소모 할인'):0))
      if(r.repeatCost&&price){
        const times=Math.min(r.repeatCost,Math.floor((r.payCount?count:power)(u,r.pay)/price))
        if(!times)continue
        n*=times
        price*=times
      }
      if((r.payCount?count:power)(u,r.pay)<price)continue
      pay(u,r.pay,price,r.payCount)
      paid.add(r.pay+'#'+r.price)
      ctx.spent[r.pay]=(ctx.spent[r.pay]??0)+price
    }
    if(r.turnLimit)u.state.round[limit]=(u.state.round[limit]??0)+1
    if(r.battleLimit)u.state.limit[limit]=(u.state.limit[limit]??0)+1
    if(once)u.state.limit[limit]=once
    if(r.once==='skill')ctx.seen.add(id)
    if(r.formula==='턴 끝에 지급'){
      u.state.round.timeLoan=n
      continue
    }
    if(name==='추가 피해'&&r.drain)n=Math.floor((ctx.damage??0)*n/100)
    if(modKeys.includes(name)){
      const mods=name!=='추가 피해'&&r.to==='target'&&ctx.opponent?ctx.opponent:ctx.mods
      mods[name]=(mods[name]??0)+n
      continue
    }
    for(const dest of r.to==='landed'?[...(ctx.landedTargets??[])]:fromSupport&&['ally','all'].includes(r.to)?[u]:recipients(b,u,v,r)){
      if(r.when==='정신력 20 이상 적'&&dest.sp<20)continue
      if(r.unique&&dest.state.next[name])continue
      if(!dest.hp&&name!=='최소 자원 2종'&&name!=='외형 사망'||r.burningOnKill&&!power(dest,'화상'))continue
      const label=(passive?passive.name+' · ':'')+dest.name+' · '
      if(r.variant){
        if(power(dest,'진동')){
          changeTremor(dest,r.variant,r.mix)
          b.logs.unshift(label+(r.mix?'진폭 얽힘':'진폭 변환')+' · '+r.variant)
        }
        continue
      }
      if(name==='진동 폭발'){
        if(power(dest,'진동')){
          ctx.spent['burst:'+dest.key+':'+coin]=1
          burst(b,u,dest)
          if(!passive&&ctx.skill?.name==='추력 집중'&&coin===3&&ctx.spent['rocket:'+coin]){
            const times=u.sync===4&&ctx.spent.rocket===3?2:1
            for(let i=0;i<times&&dest.hp&&count(dest,'진동')>1;i++){
              spend(dest,'진동',1,true)
              burst(b,u,dest)
              fire(b,ctx,'burst',coin)
            }
          }
          if(r.formula==='폭발 후 무작위 부여'){
            spend(dest,'진동',1,true)
            if(dest.hp)grant(dest,['출혈','진동','파열'][Math.floor(b.rng()*3)]!,10,false,false,u,ctx.skill?.name)
          }
          if(at!=='burst')fire(b,ctx,'burst',coin)
        }
        continue
      }
      if(name==='침잠쇄도'){deluge(b,u,dest);continue}
      if(!passive&&name==='충전'&&r.count&&dest===u&&n>0&&passiveValue(u,'초과 충전 역장')){
        const excess=Math.max(0,count(u,name)+n-20-passiveValue(u,'충전 횟수 최대치'))
        grant(u,'충전 역장',quota(u,'초과 충전 역장',excess,3),false,true)
      }
      if(!passive&&name==='경혈'&&dest===u&&ctx.skill&&u.skills.includes(ctx.skill)&&n>0&&passiveValue(u,'라만차 사망')){
        const dead=side(b,u).filter(x=>!x.hp&&x.tags.includes('라만차랜드')).length
        n+=dead>=3?3:dead?1:0
      }
      if(!passive&&name==='파열'&&dest!==u&&n>0&&(ctx.spent.skipRupture===1||ctx.spent.skipRupture===2&&r.count)){
        if(ctx.spent.defenseInstead&&!ctx.spent['defense:'+coin]){
          ctx.spent['defense:'+coin]=1
          grant(dest,'방어 레벨 감소',2,false,false,u)
        }
        continue
      }
      if(!passive&&ctx.spent.ruptureCombo&&name==='파열'&&r.count&&n>0&&dest!==u)continue
      let amount=r.drain?Math.floor((ctx.damage??0)*n/100):n
      if(r.formula==='검계 추가 호흡'&&u.sync===4&&dest.tags.includes('검계'))amount+=2
      if(!passive&&u.profile===10406&&ctx.skill===u.skills[2]&&coin===3&&ctx.criticalHit&&['진동','파열'].includes(name)&&amount>0)amount*=2
      if(name==='진동'&&r.to==='target'&&u!==dest&&hasForm(u,'태엽감기')&&n>0){
        spend(u,'진동',1,true)
        amount++
      }
      if(name==='체력 회복'||name==='체력 감소'||name==='보호막'){
        if(r.percent)amount=Math.floor(dest.max*amount/100)
      }
      if(passive?.name==='즉흥 조리'&&name==='체력 회복')amount=Math.floor(amount*(1+spend(u,'갈증',99)*.1))
      if(r.formula==='기존 상태 횟수'&&power(dest,name))grant(dest,name,1,true,false,u,passive?.name)
      if(specialEffect(b,ctx,dest,name,amount))continue
      switch(name){
        case '출혈 발동':bleed(b,dest);break
        case '화상 분배':{
          if(b.predicting)b.shared=true
          const rest=living(u.enemy?b.allies:b.foes)
          for(let i=0;i<Math.min(amount,power(v,'화상'))&&rest.length;i++)
            grant(rest[Math.floor(b.rng()*rest.length)]!,'화상',1,false,false,u,ctx.skill?.name)
          break
        }
        case '죄악 자원':
          if(b.predicting)b.shared=true
          if(ctx.skill&&ctx.skill.sin>=0)b.energy[ctx.skill.sin]!+=amount
          break
        case '집중 사격':{
          const focus=spend(u,'집중【저격】',4)
          grant(u,'호흡',focus*2)
          ctx.mods['피해량']=(ctx.mods['피해량']??0)+25*focus
          break
        }
        case '인력 충원':{
          const gained=Math.min(6-power(u,'탄환 - 죄수'),Math.floor(count(u,'보존')/2))
          if(!gained)continue
          pay(u,'보존',2*gained,true)
          grant(u,'탄환 - 죄수',gained)
          const recovery=Math.floor(u.max*passiveValue(u,'충원 회복')*Math.min(5,gained)/100)
          grant(u,'보호막',Math.max(0,u.hp+recovery-u.max),false,true)
          u.hp=Math.min(u.max,u.hp+recovery)
          amount=gained
          break
        }
        case '최후의 소음':
          adjust(dest,-amount);grant(dest,'창백한 소음',1,false,true,u)
          hurt(b,u,u.hp+power(u,'보호막'),undefined,name)
          break
        case '패닉 회복':dest.sp=0;break
        case '응급 회복':dest.hp=Math.max(dest.hp,Math.floor(dest.max*amount/100));break
        case '저주 부적 소멸':
          if(power(dest,'얽혀온 저주 부적')>=10){spend(dest,'얽혀온 저주 부적',10);stagger(b,dest,10)}
          break
        case '정신력':adjust(dest,amount);break
        case '정신력 회복':adjust(dest,Math.max(0,amount-power(dest,'정신력 회복 감소')));break
        case '정신력 감소':{
          const prior=dest.sp
          adjust(dest,-amount)
          if(passiveValue(dest,'정신력 하한')&&(fromSupport||!passive&&ctx.skill&&u===dest&&u.skills.includes(ctx.skill)))dest.sp=Math.max(dest.sp,Math.min(prior,-40))
          else if(u.enemy!==dest.enemy&&dest.sp<=-45&&passiveValue(dest,'정신 피해 생존')&&(dest.state.round.mindSaved||!dest.state.limit.mindSaved)){
            dest.state.round.mindSaved=dest.state.limit.mindSaved=1;dest.sp=-44
          }
          break
        }
        case '체력 회복':{
          const prior=dest.hp
          heal(dest,amount)
          if(!passive&&dest!==u&&ctx.skill&&u.skills.includes(ctx.skill)&&passiveValue(u,'회복 허기'))grant(u,'끊임없는 허기',dest.hp-prior)
          break
        }
        case '체력 감소':hurt(b,dest,amount,u);break
        case '흐트러짐 손상':stagger(b,dest,Math.floor(amount*(1+.03*power(u,'공진'))));hurt(b,dest,3*power(u,'공진'),u,'공진');break
        case '흐트러짐 회복':stagger(b,dest,-amount);break
        default:
          if(ctx.skill&&!passive&&amount>0){
            if(dest===u&&name==='호흡')amount+=poiseBonus(b,ctx,!!r.count)
            if(dest===v&&name==='출혈'&&!r.count)amount+=ctx.spent.tattoo??0
            if(dest!==u&&name==='파열'&&!r.count)amount+=spend(u,'첫 파열 부여 강화',3)
            if(name==='약속된 못'&&passiveValue(u,'약속된 못 비용')){
              const cost=count(u,'보존')>=12?4:2
              if(count(u,'보존')<cost)continue
              pay(u,'보존',cost,true)
              if(cost===4)amount++
            }
            if(passiveValue(u,'무한한 증오')&&u.enemy!==v.enemy&&
              Object.keys(u.state.now).some(k=>/화상|출혈|진동|침잠|파열|속박|마비|감소|약화|취약|저주|못/.test(k))&&
              Object.keys(v.state.now).some(k=>/위력 증가|레벨 증가|신속|보호|호흡|충전|맥동|피해량 증가|강화/.test(k))&&
              (r.count?dest===u&&['호흡','충전'].includes(name):(dest===u||dest===v)&&['화상','출혈','진동','파열','침잠'].includes(name)))amount++
            if(dest===u&&name==='호흡'&&!r.count&&passiveValue(u,'호흡 위력 보너스'))amount+=passiveValue(u,'호흡 위력 보너스')*quota(u,'호흡 보너스',1,2)
            if(dest===u&&name==='진동'&&r.count)for(const ally of living(side(b,u))){
              if(passiveValue(ally,'동료 진동 보너스')&&quota(ally,'동료 진동 보너스',1,2))amount+=v.sp<=-25||v.stagger>=b.turn?2:1
            }
            if(dest!==u&&name==='출혈')amount+=power(u,'출혈 부여 강화')
            if(dest!==u&&!r.count)amount+=passiveValue(u,'부여 보너스 '+name)
            if(dest===u&&r.count)amount+=passiveValue(u,'획득 보너스 '+name)
            if(dest===u&&r.count&&name==='진동'&&passiveValue(u,'진동 획득 보너스'))amount+=quota(u,'진동 획득 보너스',1,2)
            if(name==='호흡'&&dest===u&&u.hp<u.max/2&&!r.count)amount+=passiveValue(u,'저체력 호흡')
            if(name==='파열'&&!r.count&&dest!==u&&power(dest,'진동'))amount+=passiveValue(u,'진동 대상 파열')
          }
          if(ctx.skill&&!passive&&amount>0&&dest!==u){
            amount=infliction(b,ctx,dest,name,amount,!!r.count)
            if(amount<=0)continue
          }
          if(ctx.skill&&amount>0&&dest!==u&&!r.count){
            for(const p of u.live??[])for(const idx of p.effects){
              const extra=effects[idx]!
              if(extra.at==='inflict'&&extra.key===name)amount+=extra.amount
            }
          }
          if(ctx.skill&&u.skills.includes(ctx.skill)&&r.coin&&dest!==u&&amount>0)amount+=inflictBonus(u,name,r.count)
          if(amount<0&&dest===u){
            const used=pay(u,name,-amount,r.count)
            ctx.spent[name]=(ctx.spent[name]??0)+used
            if(name==='가속탄'&&used&&passiveValue(u,'가속탄 호흡'))grantPoise(u,2*used,2*used)
            if(name==='화살 - 시'&&power(u,name)===3)u.state.limit.yumi=0
            amount=-used
          }else{
            if(dest!==u&&dest.enemy===u.enemy&&amount>0&&/증가|신속|보호|강화|호흡|충전/.test(name)&&passiveValue(u,'선물 보답')&&quota(u,'선물 보답',1,5)){
              const pool=living(u.enemy?b.allies:b.foes)
              if(pool.length)grant(pool[Math.floor(b.rng()*pool.length)]!,['화상','출혈','진동','파열','침잠'][Math.floor(b.rng()*5)]!,1,false,false,u)
            }
            if(name==='호흡'&&dest===u&&!passive&&ctx.skill&&amount>0&&passiveValue(u,'검계 호흡 나눔')){
              const blade=side(b,u).filter(x=>x.tags.includes('검계'))
              const n=blade.length>=6?2:1
              for(const x of living(blade).filter(x=>x!==u).sort((a,z)=>power(a,'호흡')-power(z,'호흡')).slice(0,2))
                grant(x,'호흡',n,!!r.count,r.next,u)
            }
            const prior=name==='잔향'?power(dest,name):0
            const cause=passive?.name??(ctx.skill?ctx.skill.name+(coin?' '+coin+'코인':''):undefined)
            grant(dest,name,amount,r.count,r.next,u,cause)
            if(r.formula==='출혈 3회 발동')for(let i=0;i<3&&dest.hp&&count(dest,'출혈');i++)bleed(b,dest)
            if(!passive&&ctx.skill&&amount>0)afterSkillGrant(b,ctx,dest,name,!!r.count,!!r.next)
            if(r.formula==='공명 수만큼 적'&&u.sync===4&&r.n&&r.n===b.resonance?.[0])grant(dest,'화상',1,true,false,u,cause)
            const ignite=ctx.spent['출혈의 화상 전환']
            if(!passive&&ignite&&name==='출혈'&&r.coin&&!r.count&&amount>0&&dest===v&&(u.profile===11115||coin<=2||coin===4&&ignite===4)){
              const burn=infliction(b,ctx,dest,'화상',r.amount,false)
              if(burn>0)grant(dest,'화상',burn,false,r.next,u,cause)
            }
            if(name==='잔향'&&dest.enemy&&!r.next)for(const x of living(b.allies))if(passiveValue(x,'잔향 꽃잎'))grant(x,'꽃잎',power(dest,name)-prior)
          }
          if(amount>0&&!r.next)applyImmediate(b,dest,name,amount)
          if(name==='참회'&&r.coin&&amount>0&&ctx.skill&&u.skills.includes(ctx.skill))adjust(u,2+2*Math.floor(power(u,'참회')/8))
          if(at==='hit'&&['출혈','못','홍매화'].includes(name)&&power(dest,'장미 쐐기')&&dest.state.roseHits<5&&amount>0){
            dest.state.roseHits++
            grant(dest,'출혈',2,false,false,u)
            grant(u,'출혈',1,false,false,dest)
            if(power(dest,'장미 쐐기')>=10)grant(dest,'출혈',1,true,false,u)
          }
          if(name==='침잠'&&amount>0&&power(dest,'저택의 메아리')&&b.rng()<.5)grant(dest,'침잠',1,true,r.next,u)
      }
      b.logs.unshift(label+(r.next?'다음 턴 ':'')+name+(r.count?' 횟수':'')+(amount>0?' +':' ')+amount)
    }
  }
  if(!passive&&ctx.skill&&(u.state.round.chargePaid??0)>priorPaid&&passiveValue(u,'충전 소모 역장')){
    const ally=living(side(b,u)).sort((a,z)=>a.hp/a.max-z.hp/z.max)[0]
    if(ally)grant(ally,'충전 역장',3,false,false,u)
  }
}
export function fire(b:Battle,ctx:Context,at:string,coin=0){
  startKeywordEvent(b,ctx,at)
  if(at==='use'){
    const u=ctx.user
    if(!u.enemy&&u.tags.includes('약지')&&quota(u,'조망 사용'))for(const x of living(b.allies))if(passiveValue(x,'조망 소모'))spend(x,'조망')
    if(!u.enemy&&quota(u,'승기 사용'))for(const x of living(b.allies))if(passiveValue(x,'승기 연계'))grant(x,'승기',1)
    if(ctx.skill&&ctx.skill.type>=0){
      u.state.round.inAttack=1
      if(ctx.skill.name!=='타겟 포착')u.state.round.attackUsed=1
    }
    if(ctx.skill&&u.skills.includes(ctx.skill))u.state.round.basicAttack=1
    beforeUse(b,ctx)
    u.state.limit.skills=(u.state.limit.skills??0)+1
    if(isGuard(u,ctx.skill))u.state.round.defended=1
  }
  if(at==='win'&&!ctx.user.enemy&&/쐐기 사무소|새벽 사무소/.test(ctx.user.tags)&&quota(ctx.user,'승기 승리'))
    for(const x of living(b.allies))if(passiveValue(x,'승기 연계'))grant(x,'승기',2)
  if(at==='hit'||at==='kill'){
    ctx.user.state.round.hit=1
    ctx.user.state.lastTarget=ctx.target.key
  }
  if(at==='hit'&&!ctx.target.enemy&&ctx.target.owner===5)ctx.user.state.round.hongLu=1
  const marks=ctx.user.state.limit
  if(at==='breakHit'&&marks.lastBreak!==b.turn){
    marks.priorBreak=marks.lastBreak??-1
    marks.lastBreak=b.turn
  }
  const skipHit=ctx.dry&&['hit','head','tail','winHit','critical'].includes(at)
  const reaction=ctx.user.state.round.tremorOnHit
  if(at==='hurt'&&reaction!==undefined&&!ctx.skill?.effects?.includes(reaction))run(b,ctx,at,coin,[reaction])
  if(ctx.skill?.effects&&!skipHit)run(b,ctx,at,coin,ctx.skill.effects)
  for(const {id,passive} of ctx.user.support??[])run(b,ctx,at,coin,[id],passive,true)
  for(const p of ctx.user.live??[])run(b,ctx,at,coin,p.effects,p)
  if(ctx.user.hp)skillTriggers(b,ctx,at,coin)
  finishKeywordEvent(b,ctx,at,coin)
  if(at==='after'){delete ctx.user.state.round.inAttack;delete ctx.user.state.round.basicAttack;delete ctx.user.state.round.rushSkill}
}
export function activateEgo(u:Fighter,id:number){
  if(u.state.ego.includes(id))return
  u.state.ego.push(id)
  u.live?.push(...ego(id).passives)
}
function turnEvent(b:Battle,at:string){
  for(const u of living([...b.allies,...b.foes])){
    const target=living(u.enemy?b.allies:b.foes)[0]
    if(!target)continue
    const ctx=context(u,target)
    fire(b,ctx,at)
    if(at==='end'){
      if(u.state.round.timeLoan)grant(u,'T사의 시간 대여',u.state.round.timeLoan,false,true)
      if(passiveValue(u,'자율 학습')){
        const students=Math.min(3,Object.keys(u.state.round).filter(k=>k.startsWith('학습:')).length)
        for(const k of ['관통 피해량 증가','타격 피해량 증가'])grant(u,k,students,false,true)
      }
      for(const item of u.state.end.splice(0)){
        const other=[...b.allies,...b.foes].find(x=>x.key===item.target)
        if(other)run(b,context(u,other),at,effects[item.id]!.coin??0,[item.id])
      }
    }
    if(at==='start'){
      for(const q of b.queue){
        const m=u.enemy?q.foe:q.ally
        if(m?.unit!==u)continue
        const other=u.enemy?q.ally?.unit??q.target:q.foe?.unit??q.target
        const skill=q.guard&&!u.enemy?q.defense??u.guard:m.skill
        run(b,context(u,other,skill),at,0,skill?.effects??[])
      }
    }
  }
}
// 시트에 별도 상시 지급량이 없는 인격의 시작 탄환.
const initialAmmo:Record<number,number>={10611:18,10703:13,10711:10,10804:13}
export function enterCombat(b:Battle){
  if([...b.allies,...b.foes].some(u=>u.tags.includes('혈귀')||u.passives.some(p=>p.name==='혈찬')))b.blood=0
  for(const u of [...b.allies,...b.foes]){
    u.state.limit.initialMax=u.max
    u.live=u.passives.filter(p=>!p.support&&resourceReady(b,p))
    if(passiveValue(u,'검 봉인 해제'))grant(u,'달아오르는 재미',1)
    if(u.profile===10415){
      const min=Math.min(3,Math.floor(living(b.allies).filter(a=>a.tags.includes('거미집')).length/3))
      u.state.limit.webMin=min
      grant(u,'얽힘',min)
    }
    initializeRounds(u)
    if(u.profile)grant(u,'탄환',initialAmmo[u.profile]??0)
    for(const p of u.passives)if(!p.support)run(b,context(u,u),'entry',0,p.effects,p)
    u.state.limit.initialAmmo=power(u,'탄환')
  }
}
export function openTurn(b:Battle){
  const res=sins.map(()=>0)
  for(const q of b.queue){
    const sin=q.ally&&(q.guard?q.ally.unit.guard:q.ally.skill)?.sin
    if(sin!==undefined&&sin>=0)res[sin]!++
  }
  b.resonance=res
  for(const q of b.queue)selectDefense(b,q)
  res.fill(0)
  for(const q of b.queue){
    const sin=q.ally&&(q.guard?q.defense:q.ally.skill)?.sin
    if(sin!==undefined&&sin>=0)res[sin]!++
  }
  for(const q of b.queue){
    const m=q.ally
    if(!m||q.guard||![10316,11017].includes(m.unit.profile??0))continue
    const partner=m.unit.profile===10316?11017:10316
    if(b.queue.some(t=>!t.guard&&t.ally?.unit.profile===partner&&t.ally.skill.sin===m.skill.sin))m.unit.state.round.wedge=1
  }
  // 편성 순으로 슬롯을 정하고, 같은 인격 안에서는 행동 예약 순서를 유지한다.
  const panel=b.queue.filter(q=>q.ally&&!q.follow).sort((x,y)=>x.ally!.unit.owner-y.ally!.unit.owner)
  for(const [i,q] of panel.entries()){
    q.firstSlot=i===0;q.lastSlot=i===panel.length-1
    q.personalFirst=panel[i-1]?.ally?.unit!==q.ally?.unit
  }
  for(const u of [...b.allies,...b.foes]){
    const targets=b.queue.filter(q=>u.enemy?q.ally&&!q.guard&&(q.foe?.unit??q.target)===u:q.foe&&(q.ally?.unit??q.target)===u)
    for(const q of targets){
      const attacker=u.enemy?q.ally?.unit:q.foe?.unit
      if(attacker)u.state.round['targeted:'+attacker.key]=1
    }
    u.state.round.focus=targets.length
    u.state.round.attackers=new Set(targets.map(q=>u.enemy?q.ally?.unit:q.foe?.unit)).size
    const ratio=u.hp/u.max
    u.state.round.hpLoss=Math.max(0,(u.state.limit.turnHp??ratio)-ratio)
    u.state.limit.turnHp=ratio
    u.state.round.startHp=u.hp
    u.support=[]
    if(u.profile===10913){delete u.state.now['가호'];delete u.state.now['절망']}
    u.live=u.passives.filter(p=>!p.support&&resourceReady(b,p))
    if(u.live.some(p=>p.name==='기계 정신'))u.sp=0
    for(const id of u.state.ego)u.live.push(...ego(id).passives)
  }
  const dawn=b.allies.find(x=>passiveValue(x,'정오 동료'))
  const partner=b.allies.find(x=>x.hp&&x.profile===11009)
  if(dawn&&partner){
    const key=dawn.hp?'정오':'고독한 정오'
    delete partner.state.now[dawn.hp?'고독한 정오':'정오']
    if(!power(partner,key))grant(partner,key,1)
  }
  // 사망한 인격의 서포트만 다음 턴부터 원래 아군에게 연결한다.
  for(const u of b.allies){
    if(!u.state.dead||u.state.dead>=b.turn)continue
    for(const p of u.passives){
      if(!p.support||!resourceReady(b,p))continue
      if(p.name==='일벌'){
        if((u.state.limit.worker??0)>=2)continue
        u.state.limit.worker=(u.state.limit.worker??0)+1
      }
      for(const id of p.effects){
        const r=effects[id]!
        const group=recipients(b,u,u,{...r,to:r.to==='all'?'all':'ally',n:['ally','all'].includes(r.to)?r.n:1})
        for(const member of group)member.support!.push({passive:p,id})
      }
    }
  }
  for(const u of living([...b.allies,...b.foes])){
    if(passiveValue(u,'세븐 협회 연계')&&living(side(b,u)).filter(a=>a.tags.includes('세븐')).length>=4)u.state.round.seven=1
    u.state.round.singleEnemy=Number(living(u.enemy?b.allies:b.foes).length===1)
    if(passiveValue(u,'흑운회 사망 강화')){
      const dead=side(b,u).filter(x=>!x.hp&&x.tags.includes('흑운회')).length
      grant(u,'참격 위력 증가',dead)
      if(dead>=3&&!power(u,'임전'))grant(u,'임전',1)
    }
    if(passiveValue(u,'일벌 정신력')){
      const slots=b.queue.filter(q=>q.ally&&!q.guard&&!q.cast&&!q.follow)
      if(slots.length&&slots.every(q=>q.ally!.skill.type===1))u.state.round.workerMorale=1
    }
    if(u.skills.some(charging)&&living(side(b,u)).some(x=>passiveValue(x,'충전 진형')))u.state.round.chargedTeam=1
    if(u.state.limit.ampWeak)grant(u,'취약',1)
    if(u.state.limit.undying===b.turn-1&&passiveValue(u,'불사전 회복')){
      heal(u,u.max*Math.min(49,20+power(u,'화상'))/100)
      delete u.state.now['화상']
    }
    if(passiveValue(u,'밀랍날개 각성')&&u.sp>=40&&!power(u,'불안정 E.G.O')){
      adjust(u,-20);grant(u,'불안정 E.G.O',1);grant(u,'불안정한 격정',1);u.stagger=0
    }
    if(u.state.limit.rework){
      if(b.turn>=u.state.limit.rework)hurt(b,u,u.hp+power(u,'보호막'),u,'마지막 개조')
      else for(const k of ['공격 위력 증가','수비 위력 증가','신속'])grant(u,k,3)
    }
    if(u.state.limit.pendingSP){adjust(u,u.state.limit.pendingSP);delete u.state.limit.pendingSP}
  }
  if(living(b.allies).some(x=>passiveValue(x,'중지 수비')))for(const q of b.queue){
    if(q.guard&&q.ally?.unit.tags.includes('중지'))q.ally.unit.state.round.cover=1
  }
  for(const u of living(b.allies)){
    if(u.state.limit.ridden&&!u.state.limit.mounted&&power(u,'듀라한')){
      u.state.limit.mounted=1;adjust(u,-5);u.stagger=0
    }
    if(passiveValue(u,'검 봉인 해제')&&(res[6]??0)>=6)u.state.round.unseal=1
    if(passiveValue(u,'조망 소모')&&!power(u,'조망')&&!u.state.limit.closed){
      const first=panel.find(q=>q.ally?.unit===u&&!q.guard&&!q.cast)
      const close=Object.values(u.extra??{}).find(s=>s.name.startsWith('폐장'))
      if(first&&close){first.ally={unit:u,skill:close};u.state.limit.closed=1}
    }
    const terminal=passiveValue(u,'단말기 지령')
    if(!terminal&&!passiveValue(u,'쪽지 지령'))continue
    if(u.stagger===b.turn||u.panicTurn===b.turn)continue
    const pool=living(b.foes)
    if(!pool.length)continue
    grant(pool[Math.floor(b.rng()*pool.length)]!,'지령 대상',1,false,false,u)
    const stage=terminal?(power(u,'해금 - III')?3:power(u,'해금 - II')?2:power(u,'해금 - I')?1:0):Math.floor(power(u,'지령의 가호')/3)
    grant(u,(terminal?'지령[단말기] ':'지령[쪽지] ')+['I','II','III','IV'][stage],1)
    const own=panel.filter(q=>q.ally?.unit===u&&!q.guard&&!q.cast)
    if(stage>=2)own.sort((a,z)=>Number(z.ally!.skill===u.skills[2])-Number(a.ally!.skill===u.skills[2]))
    for(const q of own.slice(0,2))q.marked=true
  }
  turnEvent(b,'start')
  specialFormation(b)
  formationSupport(b)
  assignCover(b)
  for(const u of living(b.allies)){
    const first=u.extra?.['적격 - 시[始]']
    const targets=living(b.foes)
    if(first&&u.state.limit.returnTurn===b.turn&&power(u,'대[待]')&&targets.length&&quota(u,'시동 복귀'))
      b.queue.unshift({ally:{unit:u,skill:first},target:targets[Math.floor(b.rng()*targets.length)]!,guard:false,follow:true})
  }
  for(const q of b.queue)if(q.protectedUnit&&q.defense&&q.ally&&q.foe)run(b,context(q.ally.unit,q.foe.unit,q.defense),'start',0,q.defense.effects??[])
}
export function closeTurn(b:Battle){
  turnEvent(b,'end')
  for(const x of [...b.allies,...b.foes])x.state.round.deathGaze=power(x,'시선')+power(x,'경멸의 시선')
  endStatuses(b)
  const units=[...b.allies,...b.foes]
  for(const victim of units.filter(x=>x.state.dead===b.turn)){
    fire(b,context(victim,victim),'ownDeath')
    for(const mate of living(side(b,victim))){
      if(mate.profile===10415&&victim.tags.includes('거미집'))grant(mate,'얽힘',1)
      fire(b,context(mate,victim),'death')
    }
  }
  b.logs.length=Math.min(100,b.logs.length)
}
export function ruleText(r:Effect){
  if(r.at==='coinPlan')return (r.coin?'코인 '+r.coin+' · ':'')+r.description
  const trigger:Record<string,string>={ownDeath:'사망',breakOrKill:'흐트러짐 또는 처치',breakHit:'흐트러짐 유발',constant:'상시',entry:'전투 진입',inflict:'부여 시 추가',use:'사용',start:'전투 시작',end:'턴 종료',hit:'적중',head:'앞면 적중',tail:'뒷면 적중',critical:'크리티컬',coin:'코인 시작',win:'합 승리',lose:'합 패배',attack:'공격 전',clash:'합 시작',after:'공격 종료',hurt:'피격',kill:'처치',death:'아군 사망',burst:'진동 폭발',evade:'회피',block:'방어',winHit:'합 승리 후 적중'}
  const to:Record<string,string>={pair:'본인과 아군 1명',target:'대상',self:'본인',all:'아군 전체',enemies:'적 전체',both:'양측',ally:'아군',randomEnemy:'무작위 적',mermaids:'연결된 인어',blade:'검계 아군',white:'백화 아군',kuro:'흑운회 아군',charged:'충전 아군',neighbors:'양 옆 아군',lowestBurn:'화상이 적은 적',others:'본인 외 전원',lastAttacker:'마지막 공격자'}
  const second=r.second?' + '+(r.selfSecond?'본인 ':'대상 ')+r.second:''
  const cond=r.cond?(r.selfCond?'본인 ':'대상 ')+r.cond+second+' '+(r.field??'')+' '+(r.op??'=')+' '+r.threshold+' · ':''
  const pay=r.pay?r.pay+(r.payCount?' 횟수':'')+' '+r.price+' 소모 · ':''
  const state=r.coinState==='intact'?'파괴되지 않고 ':r.coinState==='reused'?'재사용 ':''
  const effect=r.variant?'진동 - '+r.variant+(r.mix?' 얽힘':' 변환'):r.key+(r.count?' 횟수':'')+(['진동 폭발','침잠쇄도'].includes(r.key)?'':(r.amount>0?' +':' ')+r.amount+(r.percent?'%':''))
  const scale=r.scale?(r.selfScale?'본인 ':'대상 ')+r.scale+second+' '+(r.scaleField??'')+' '+r.divisor+'당 '+(r.cap?'(최대 '+r.cap+') ':''):''
  const note=[r.battleLimit?'전투당 '+r.battleLimit+'회':'',r.turnLimit?'턴당 '+r.turnLimit+'회':'',r.when,r.formula,r.kindId!==undefined?['참격','관통','타격'][r.kindId]:'',r.sinId!==undefined?sins[r.sinId]:'',r.resScale!==undefined?sins[r.resScale]+' 공명 '+r.divisor+'당':'',r.blood?'혈찬 최대 '+r.blood+' 소모 · '+r.divisor+'당':'',r.starving?'혈찬 미소모 시':'',r.sort==='ammo'?'탄환이 가장 적은 아군의 탄환 소모 스킬':'',r.spotter?'마침표 사무소 또는 호흡 횟수 5 미만이면 턴당 1회 +4':'',r.burningOnKill?'주 대상 처치 시 화상 보유 적':'',r.maxRes?'최대 공명 수에 비례':'',r.addRes!==undefined?sins[r.addRes]+' 공명 수 추가':'',r.faster?'속도 차이 ≥ '+r.faster:'',r.spent?r.spent+' 소모 시':'',r.plain?'일반 진동':'',r.absent?r.absent+' 없음':'',r.resonance!==undefined?sins[r.resonance]+' 공명':'',r.once?({turn:'턴당 1회',skill:'스킬당 1회',target:'대상당 1회',targetTurn:'대상당 턴당 1회',battle:'전투당 1회'} as Record<string,string>)[r.once]:''].filter(Boolean).join(' · ')
  return (note?note+' · ':'')+(r.coin?'코인 '+r.coin+' · ':'')+state+(trigger[r.at]??r.at)+' · '+cond+pay+scale+(r.next?'다음 턴 ':'')+to[r.to]+(r.n?' '+r.n+'명':'')+' '+(r.drain?'피해량의 '+r.amount+'% '+r.key:effect)+(r.chance?' ('+r.chance+'%)':'')+(tracking.has(r.key)?' · 수치만 적용':'')
}
