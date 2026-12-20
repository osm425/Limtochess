import {formationSupport,beforeUse} from './followUps'
import {heal,quota} from './unique'
import {specialEffect,infliction,grantPoise,gainThorns} from './passiveEvents'
import {meets,multiplierFor,charging} from './conditions'
import {applyImmediate,inflictBonus,initializeRounds,skillTriggers,specialFormation} from './skillTriggers'
import {effects,tracking,ego,sins,type Effect,type Passive,type Skill} from './data'
import {adjust,living,type Battle,type Fighter,} from './fighter'
import {burst,changeBlood,changeTremor,count,deluge,endStatuses,grant,hasForm,hurt,pay,passiveValue,power,side,spend,stagger} from './status'

export type Context={
  user:Fighter;target:Fighter;skill?:Skill;incoming?:Skill;prisoner?:number;dry?:boolean;hitShield?:boolean;mods:Record<string,number>;spent:Record<string,number>
  marked?:boolean;head?:boolean;newBreaks?:Fighter[];cracked?:boolean;reused?:boolean;red?:boolean;redCoins?:Set<number>;repeat?:string;plan?:Effect[]
  firstSlot?:boolean;lastSlot?:boolean;personalFirst?:boolean;advantage?:number;mainDamage?:number
  allHeads?:boolean;landed?:number;criticalHit?:boolean;rounds?:number;replaceRupture?:boolean;ego?:boolean;opposingEgo?:boolean
  seen:Set<number>;damage?:number;opponent?:Record<string,number>;won?:boolean;additional?:boolean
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
  if(r.to==='neighbors'){
    const line=living(side(b,u)),index=line.indexOf(u)
    return line.filter((_,i)=>Math.abs(i-index)===1)
  }
  if(r.to==='lowestBurn')return living(u.enemy?b.allies:b.foes).map(x=>({x,tie:b.rng()})).sort((a,z)=>power(a.x,'화상')-power(z.x,'화상')||a.tie-z.tie).slice(0,r.n??1).map(t=>t.x)
  if(r.to==='others')return living([...b.allies,...b.foes]).filter(x=>x!==u)
  if(r.to==='lastAttacker')return living([...b.allies,...b.foes]).filter(x=>x.key===u.state.lastAttacker)
  if(r.to==='enemies'||r.to==='randomEnemy'){
    const enemies=living(u.enemy?b.allies:b.foes)
    if(r.to==='enemies')return enemies
    return enemies.map(f=>({f,key:b.rng()})).sort((a,z)=>a.key-z.key).slice(0,r.n??1).map(x=>x.f)
  }
  const group=living(side(b,u)).filter(m=>!r.other||m!==u)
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
  if(r.sort==='bleed')return group.sort((x,y)=>power(y,'출혈')-power(x,'출혈')).slice(0,1)
  if(r.sort==='lowPoise')return group.filter(x=>power(x,'호흡')).sort((a,z)=>power(a,'호흡')-power(z,'호흡')).slice(0,1)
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
function run(b:Battle,ctx:Context,at:string,coin:number,ids:number[],passive?:Passive,fromSupport=false){
  const {user:u,target:v}=ctx
  const paid=new Set<string>()
  for(const id of ids){
    const r=effects[id]!
    if(!passive&&at==='use'&&r.at==='end')u.state.end.push({id,target:v.key})
    if(r.at!==at||r.coin&&r.coin!==coin||!u.hp&&at!=='ownDeath')continue
    if(r.coinState==='intact'&&ctx.cracked||r.coinState==='reused'&&!ctx.reused)continue
    if(ctx.additional&&(r.to!=='target'||r.mainOnly)&&!(at==='kill'&&r.formula==='흉통 처치'))continue
    if(!meets(b,ctx,r,coin)||!active(b,ctx,r))continue
    const name=r.randomStatus?['화상','출혈','진동','파열','침잠'][Math.floor(b.rng()*5)]!:r.key
    const limit=passive?.name+'#'+id+(r.perTarget||['target','targetTurn'].includes(r.once??'')?'#'+v.key:'')
    if(r.battleLimit&&(u.state.limit[limit]??0)>=r.battleLimit)continue
    const once=r.once==='battle'||r.once==='target'?-1:r.once==='turn'||r.once==='targetTurn'?b.turn:0
    if(once&&u.state.limit[limit]===once||r.once==='skill'&&ctx.seen.has(id))continue
    let n=r.amount*multiplierFor(b,u,r,ctx)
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
    if(r.chance!==undefined&&b.rng()>=r.chance/100)continue
    if(r.pay&&!paid.has(r.pay+'#'+r.price)){
      const price=Math.max(0,r.price!-(r.pay==='충전'&&r.payCount?passiveValue(u,'충전 소모 할인'):0))
      if((r.payCount?count:power)(u,r.pay)<price)continue
      pay(u,r.pay,price,r.payCount)
      paid.add(r.pay+'#'+r.price)
      ctx.spent[r.pay]=(ctx.spent[r.pay]??0)+price
    }
    if(r.turnLimit)u.state.round[limit]=(u.state.round[limit]??0)+1
    if(r.battleLimit)u.state.limit[limit]=(u.state.limit[limit]??0)+1
    if(once)u.state.limit[limit]=once
    if(r.once==='skill')ctx.seen.add(id)
    if(name==='추가 피해'&&r.drain)n=Math.floor((ctx.damage??0)*n/100)
    if(modKeys.includes(name)){
      const mods=name!=='추가 피해'&&r.to==='target'&&ctx.opponent?ctx.opponent:ctx.mods
      mods[name]=(mods[name]??0)+n
      continue
    }
    for(const dest of fromSupport&&['ally','all'].includes(r.to)?[u]:recipients(b,u,v,r)){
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
          burst(b,u,dest)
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
      if(!passive&&ctx.spent.ruptureCombo&&name==='파열'&&r.count&&n>0&&dest!==u)continue
      let amount=r.drain?Math.floor((ctx.damage??0)*n/100):n
      if(name==='진동'&&r.to==='target'&&u!==dest&&hasForm(u,'태엽감기')&&n>0){
        spend(u,'진동',1,true)
        amount++
      }
      if(name==='체력 회복'||name==='체력 감소'||name==='보호막'){
        if(r.percent)amount=Math.floor(dest.max*amount/100)
      }
      if(passive?.name==='즉흥 조리'&&name==='체력 회복')amount=Math.floor(amount*(1+spend(u,'갈증',99)*.1))
      if(specialEffect(b,ctx,dest,name,amount))continue
      switch(name){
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
            if(name==='파열'&&dest!==u&&power(dest,'진동'))amount+=passiveValue(u,'진동 대상 파열')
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
            grant(dest,name,amount,r.count,r.next,u)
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
}
export function fire(b:Battle,ctx:Context,at:string,coin=0){
  if(at==='use'){
    const u=ctx.user
    if(!u.enemy&&u.tags.includes('약지')&&quota(u,'조망 사용'))for(const x of living(b.allies))if(passiveValue(x,'조망 소모'))spend(x,'조망')
    if(!u.enemy&&quota(u,'승기 사용'))for(const x of living(b.allies))if(passiveValue(x,'승기 연계'))grant(x,'승기',1)
    if(ctx.skill&&ctx.skill.type>=0)u.state.round.inAttack=1
    if(ctx.skill&&u.skills.includes(ctx.skill))u.state.round.basicAttack=1
    beforeUse(b,ctx)
    u.state.limit.skills=(u.state.limit.skills??0)+1
    if(ctx.skill===u.guard)u.state.round.defended=1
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
  if(ctx.skill?.effects&&!skipHit)run(b,ctx,at,coin,ctx.skill.effects)
  for(const {id,passive} of ctx.user.support??[])run(b,ctx,at,coin,[id],passive,true)
  for(const p of ctx.user.live??[])run(b,ctx,at,coin,p.effects,p)
  if(ctx.user.hp)skillTriggers(b,ctx,at,coin)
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
        const skill=q.guard&&!u.enemy?u.guard:m.skill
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
        const group=recipients(b,u,u,{...r,to:r.to==='all'?'all':'ally'})
        for(const member of group)member.support!.push({passive:p,id})
      }
    }
  }
  for(const u of living([...b.allies,...b.foes])){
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
}
export function closeTurn(b:Battle){
  turnEvent(b,'end')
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
