import {charging} from './conditions'
import {recordKeyword} from './keywords'
import {recordBreak,observeDamage,preventDeath,recover} from './passiveEvents'
import {caps,perRound,quota,startUnique,endUnique,offenseBonus,defenseBonus,clashPenalty,extraPercent,heal,onRupture,onDeath,onEcho} from './unique'
import {adjust,living,morale,type Battle,type Fighter,type Stack} from './fighter'
import {effects,sins,type Skill} from './data'

const stacked=new Set(['화상','출혈','진동','파열','침잠','호흡','충전','맥동','보존','생체 재료','표류 관성','연기','T사의 시간 대여'])
const perTurn=/^(속도 상한 증가|정신력 회복 효율)$|위력 (증가|감소)$|레벨 (증가|감소)$|피해량 (증가|감소)$|취약$|보호$|내성 약화$|코인 (강화|약화)$|^(호위|보좌|첫 파열 부여 강화|재봉 대상|원호 방어|출혈 부여 강화|마비|속박|신속|보호막|도발치|광신|주시|시선|흑염|체력 회복 감소|정신력 회복 감소)$/
// 턴 시작 시 활성 목록이 바뀌거나 E.G.O가 붙을 때만 상시 효과를 다시 합산한다.
export function passiveValue(u:Fighter,key:string){
  const old=u.constants
  const size=u.live?.length??0,supportSize=u.support?.length??0
  if(old&&old.live===u.live&&old.size===size&&old.support===u.support&&old.supportSize===supportSize)return old.values[key]??0
  const values:Record<string,number>=Object.create(null)
  const add=(id:number)=>{
    const r=effects[id]!
    if(r.at==='constant')values[r.key]=(values[r.key]??0)+r.amount
  }
  for(const p of u.live??[])p.effects.forEach(add)
  for(const e of u.support??[])add(e.id)
  u.constants={live:u.live,size,support:u.support,supportSize,values}
  return values[key]??0
}
export function pay(u:Fighter,k:string,n:number,asCount=false){
  const used=spend(u,k,n,asCount)
  if(k==='사랑/증오'&&asCount&&used&&passiveValue(u,'사랑 축적')){
    const l=u.state.limit
    const total=(l.love??0)+used
    l.love=total%10
    grant(u,k,Math.floor(total/10))
  }
  if(asCount&&used&&['충전','맥동','보존','생체 재료','표류 관성'].includes(k)&&u.state.round.inAttack)
    u.state.round.attackCharge=(u.state.round.attackCharge??0)+used
  if(k==='맥동'&&asCount&&used&&passiveValue(u,'맥동 허기'))grant(u,'끊임없는 허기',used)
  if(k==='보존'&&asCount&&used){
    if(passiveValue(u,'보존 가호'))grant(u,'검은 신의 가호',quota(u,'보존 가호',5*used,30))
    const step=passiveValue(u,'누적 원단 소모')
    if(step){
      const total=(u.state.limit.fabric??0)+used
      u.state.limit.fabric=total%step
      grant(u,'르누아르 우스티드 원단',Math.floor(total/step))
    }
  }
  if(k==='보존'&&used&&power(u,'르누아르 개버딘 원단 코트'))grant(u,'르누아르 개버딘 원단 코트',quota(u,'원단',2*used,30))
  if(['보존','맥동','생체 재료','표류 관성'].includes(k)&&asCount&&used){
    const step=passiveValue(u,'누적 '+k+' 소모')
    if(step){
      const total=(u.state.limit[k]??0)+used
      u.state.limit[k]=total%step
      if(total>=step){
        const s=u.state.now[k]??={power:1,count:0}
        s.power+=Math.floor(total/step)
      }
    }
  }
  if(k==='충전'&&asCount&&used){
    u.state.round.chargePaid=(u.state.round.chargePaid??0)+used
    const step=passiveValue(u,'누적 충전 소모')
    if(step){
      u.state.chargeSpent+=used
      const bonus=Math.floor(u.state.chargeSpent/step)
      u.state.chargeSpent%=step
      if(bonus){
        const active=u.state.now[k]??={power:1,count:0}
        active.power+=bonus
        recordKeyword(u,k,bonus,false,false,undefined,'누적 충전 소모')
      }
    }
  }
  return used
}
export const power=(u:Fighter,k:string)=>u.state.now[k]?.power??0
export const count=(u:Fighter,k:string)=>u.state.now[k]?.count??0
export const hasForm=(u:Fighter,form:string)=>!!u.state.now['진동']?.forms?.includes(form)
export const delta=(u:Fighter,k:string)=>power(u,k+' 증가')-power(u,k+' 감소')
export const side=(b:Battle,u:Fighter)=>u.enemy?b.foes:b.allies
export function spend(u:Fighter,k:string,n=1,asCount=false){
  const s=u.state.now[k]
  if(!s)return 0
  if(k==='호흡'&&asCount&&s.count===1&&n>0&&u.hp&&passiveValue(u,'호흡 유지')){
    u.hp=Math.max(1,u.hp-10)
    return 0
  }
  const field=asCount?'count':'power'
  const floor=k==='얽힘'?(u.state.limit.webMin??0):!asCount&&(k==='경혈'||k==='핏빛 가위날')?1:0
  const used=Math.max(0,Math.min(n,s[field]-floor))
  s[field]-=used
  recordKeyword(u,k,-used,asCount)
  if(!s[field]&&k==='사랑/증오'&&asCount)return used
  if(!s[field]&&!(['충전','맥동','보존','생체 재료','표류 관성'].includes(k)&&asCount&&s.power>1))delete u.state.now[k]
  return used
}
export function grant(u:Fighter,k:string,n:number,asCount=false,next=false,source?:Fighter,cause?:string){
  if(!u.hp||!n||!Number.isFinite(n))return
  if(n<0){spend(u,k,-n,asCount);return}
  if(k==='사랑/증오'&&asCount){
    const bag=next?u.state.next:u.state.now
    const stack=bag[k]??={power:next?0:1,count:0}
    stack.count=Math.min(20,stack.count+n);return
  }
  if(k==='충전 역장'&&passiveValue(u,'역장 외피 변환'))k='고전압 외피'
  if(k==='충전'&&asCount&&passiveValue(u,'적안 참회 전환')){
    const red=power(u,'적안')<=power(u,'참회')
    grant(u,'적안',red?Math.ceil(n/2):Math.floor(n/2),false,next,source)
    grant(u,'참회',red?Math.floor(n/2):Math.ceil(n/2),false,next,source)
    return
  }
  if(!next&&/화상|출혈|파열|침잠|속박|마비|감소|약화|취약/.test(k))u.state.round.hadDebuff=1
  if(k==='충전'&&asCount&&[10717,10816,11016].includes(u.profile??0))k='맥동'
  if(k==='충전'&&asCount&&n>0&&u.profile===10913){k='깊은 눈물';asCount=false}
  if(k==='상처'&&power(u,'깊은 상처')||k==='잔향'&&u.state.round.echoLocked||k==='경멸의 시선'&&power(u,'시선의 경멸'))return
  if(!next&&k==='보호'&&u.speed===1)n+=passiveValue(u,'저속 보호')
  if(k==='연기'&&!next&&!asCount)n+=passiveValue(u,'추가 연기')
  if(!next&&perRound[k])n=quota(u,'획득 '+k,n,perRound[k])
  if(!n)return
  const bag=next?u.state.next:u.state.now
  const s=bag[k]??={power:0,count:0}
  if(!next&&(k==='가호'||k==='절망'))delete bag[k==='가호'?'절망':'가호']
  const prior=s.power,priorCount=s.count
  if((k.startsWith('주살【')||k==='얽혀버린 저주 부적')&&s.power)return
  if(['주살【파】','주살【신속】'].includes(k))n=3
  if(['고독','다가오는 파탄','방어 태세','파쇄흔','푸른 모래','저택의 메아리'].includes(k))s.power=0
  if(k==='주살【독】')n=5
  const capped=k==='맥동'&&power(u,'붉은 요람')&&u.profile===11217?25:k==='연기'?5:k==='광【光】'?3:['맥동','표류 관성','생체 재료'].includes(k)?20:k==='장미 쐐기'?4:k==='나비'?15:k==='충전'?20+passiveValue(u,'충전 횟수 최대치'):k==='보존'?20:99
  if(k==='보존'&&!next&&asCount&&s.count+n>capped&&passiveValue(u,'보존 가호'))
    grant(u,'검은 신의 가호',quota(u,'보존 가호',5*(s.count+n-capped),30))
  if(asCount)s.count=Math.min(capped,s.count+n)
  else s.power=Math.min(k==='보호막'?u.max:k==='장미 쐐기'?10:k==='뱀 독'||k==='경청 형벌'?2:k==='흑염'?7:k==='홍매화'?10:k==='나비'?15:k==='피어나는 가시'&&u.profile!==10911?10:caps[k]??99,s.power+n)
  if(k==='얽힘')s.power=Math.min(4+(u.state.limit.webMin??0),prior+n)
  if(!next&&s.power>prior){
    if(k==='탈의실'&&!prior){
      u.state.limit.dressingShield=u.max
      u.breaks=[];recover(u);u.speed=1
      grant(u,'보호막',u.max)
    }
    if(k==='새단장'&&!prior&&!u.state.limit.renewed){
      u.state.limit.renewed=1
      const gain=Math.floor(u.max/4)
      u.max+=gain;u.hp+=gain
    }
    if(k==='한 모금'||k==='전장 파악')grant(u,'호흡',1,true)
    if(k==='작은 카르밀라')grant(u,'출혈',2)
    if(k==='광【光】'&&!prior)s.count=3
    if(k==='고전압 외피')grant(u,'보호막',5*(s.power-prior))
    if(k==='일렁임【혈귀】')grant(u,'보호막',s.power-prior)
  }
  if(!next&&u.profile===10913&&(k==='가호'||k==='절망')){
    const sword=k==='가호'?'지키는 검':'꿰뚫는 검'
    delete bag[k==='가호'?'꿰뚫는 검':'지키는 검']
    delete bag[sword];grant(u,sword,Math.min(5,Math.floor(Math.abs(u.sp)/8)))
  }
  if(k==='보존'&&asCount&&!next&&power(u,'르누아르 개버딘 원단 코트'))grant(u,'르누아르 개버딘 원단 코트',quota(u,'원단',n,30))
  if(k==='충전 역장'&&!next)grant(u,'보호막',barrierSize(u)*n)
  // 다음 턴 예약 시에는 암묵적인 1을 붙이지 않는다. 현재 효과와 합쳐진 뒤에만 보충한다.
  if(!next&&k!=='나비'&&(asCount||stacked.has(k))){
    s.count||=1
    s.power||=1
  }
  if(source)s.source=source.key
  recordKeyword(u,k,asCount?s.count-priorCount:s.power-prior,asCount,next,source,cause)
  if(k==='호흡'&&!next&&passiveValue(u,'호흡 획득 추가'))s.count=Math.min(99,s.count+quota(u,'추가 호흡',1,2))
}
export function changeTremor(u:Fighter,form:string,mix=false){
  const s=u.state.now['진동']
  if(!s)return
  if(mix||s.mixed){
    s.forms=[...new Set([...(s.forms??[]),form])]
    s.mixed=true
  }else s.forms=[form]
}
export function statusName(k:string,s:Stack){
  const form=s.forms?.length?' - '+(s.mixed?'중첩('+s.forms.join('·')+')':s.forms[0]):''
  return k+form
}
export function stacks(s:Stack){
  return s.count?(s.power?s.power+' × '+s.count:'횟수 '+s.count):String(s.power)
}
const barrierSize=(u:Fighter)=>u.tags.includes('W사')||u.label.includes('W사')?5:3
export function defense(u:Fighter){
  return u.defense+defenseBonus(u)-Number(!!power(u,'뱀 독'))-power(u,'흑염')+delta(u,'방어 레벨')-(hasForm(u,'붕괴')?Math.floor(power(u,'진동')/4):0)
}
export function offense(u:Fighter){
  return offenseBonus(u)+delta(u,'공격 레벨')-Number(!!power(u,'뱀 독'))-power(u,'경청 형벌')
}
export function clashPower(u:Fighter){
  return 2*power(u,'황금 비법 소스')-clashPenalty(u)+delta(u,'합 위력')-Number(!!power(u,'뱀 독'))-(hasForm(u,'사슬')?Math.min(3,Math.floor(power(u,'진동')/10)):0)
}
const kinds=['참격','관통','타격']
export function skillPower(u:Fighter,s:Skill){
  return -Number(!!power(u,'박제 상태'))+Number(power(u,'연기')>=9)+(s.type===0?power(u,'흑운도'):s.type<0?power(u,'구름 장벽'):0)+delta(u,'기본 위력')+delta(u,'최종 위력')+delta(u,s.type<0?'수비 위력':'공격 위력')+
    delta(u,kinds[s.type]+' 위력')+delta(u,sins[s.sin]+' 위력')
}
export function coinPower(u:Fighter,c:number){
  if(power(u,'마비')){spend(u,'마비');return 0}
  const k=c<0?'마이너스 코인':'플러스 코인'
  return c+power(u,k+' 강화')-power(u,k+' 약화')
}
export function multiplier(u:Fighter,v:Fighter,s:Skill){
  let bonus=(u.state.limit.friendly??0)+delta(u,'피해량')+power(v,'취약')-power(v,'보호')
  for(const type of [kinds[s.type],sins[s.sin]])if(type){
    bonus+=delta(u,type+' 피해량')+power(v,type+' 취약')-power(v,type+' 보호')
  }
  return Math.max(.1,1+extraPercent(u,v,s)/100+bonus*.1+power(v,'주시')*(s.type===1||s.type===2?.2:0))
}
export function stagger(b:Battle,v:Fighter,n:number){
  const old=v.state.staggerDamage
  v.state.staggerDamage=Math.max(0,old+n)
  if(!power(v,'폭주')&&v.breaks.some(p=>v.hp>v.max*p/100+old&&v.hp<=v.max*p/100+v.state.staggerDamage)){
    v.stagger=b.turn+1
  }
  if(v.stagger===b.turn+1)recordBreak(b,v)
  if(v.stagger===b.turn+1&&hasForm(v,'균열')&&power(v,'진동')+count(v,'진동')>=20)v.state.staggerPlus=1
}
// 일반 타격, 상태 피해, 자해 모두 같은 사망 판정을 한 번만 거친다.
export function hurt(b:Battle,v:Fighter,n:number,attacker?:Fighter,reason?:string){
  if(!v.hp||n<=0)return 0
  const before=v.hp
  const safe=reason==='출혈'&&!!power(v,'폭주')||attacker===v&&!!passiveValue(v,'자해 사망 방지')||reason==='화상'&&passiveValue(v,'화상 사망 방지')>0
  if(reason==='출혈'&&power(v,'폭주'))n=Math.floor(n/2)
  const absorbed=spend(v,'보호막',Math.round(n))
  if(absorbed&&reason==='출혈'&&power(v,'일렁임【혈귀】'))changeBlood(b,absorbed)
  if(absorbed&&power(v,'고전압 외피'))spend(v,'고전압 외피',Math.max(0,power(v,'고전압 외피')-Math.ceil(power(v,'보호막')/5)))
  if(absorbed&&attacker&&power(v,'르누아르 개버딘 원단 코트'))grant(v,'르누아르 개버딘 원단 코트',quota(v,'코트 피격',5,10))
  const shieldLeft=Math.ceil(power(v,'보호막')/barrierSize(v))
  if(absorbed&&power(v,'충전 역장')>shieldLeft)spend(v,'충전 역장',power(v,'충전 역장')-shieldLeft)
  let incoming=Math.min(safe?before-1:before,Math.max(0,Math.round(n)-absorbed))
  if(reason==='출혈'&&incoming>=before){
    const l=v.state.limit
    if(!l.bleedSaved&&side(b,v).some(x=>x.hp&&passiveValue(x,'출혈 구조')))l.bleedSaved=b.turn
    if(l.bleedSaved===b.turn)incoming=before-1
  }
  if(incoming===before&&passiveValue(v,'치명상 자가 충전')&&!v.state.limit.selfCharge){
    v.state.limit.selfCharge=1
    grant(v,'자가 충전',Math.min(20,5+power(v,'충전')*3),false,false,v,'끈질긴 생명력')
  }
  const amount=preventDeath(b,v,incoming)
  if(amount===before&&power(v,'끈질김')&&!power(v,'체력 회복 감소')&&(reason||n<=v.max)&&b.rng()<.8){
    spend(v,'끈질김',4);v.stagger=0;heal(v,60)
    b.logs.unshift(v.name+' · 끈질김 발동')
    return 0
  }
  v.hp-=amount
  if(v.state.round.rougeRecovery){
    heal(v,v.state.round.rougeRecovery)
    delete v.state.round.rougeRecovery
  }
  v.state.damage+=amount
  if(amount||absorbed)observeDamage(b,v,amount,absorbed,attacker,reason)
  if(attacker&&attacker.enemy!==v.enemy)attacker.state.dealt+=amount
  if(reason&&amount)b.logs.unshift(`${v.name} · ${reason} −${amount}${v.hp?'':' 전투 불능'}`)
  if(v.hp){
    if(!safe&&!power(v,'폭주')&&v.breaks.some(p=>before>v.max*p/100+v.state.staggerDamage&&v.hp<=v.max*p/100+v.state.staggerDamage)){
      v.stagger=b.turn+1
      stagger(b,v,0)
    }
  }else{
    if(attacker===v)v.state.round.selfDeath=1
    v.state.dead=b.turn
    onDeath(b,v)
    if(attacker?.hp&&attacker.enemy!==v.enemy&&passiveValue(attacker,'처단의 기쁨')&&quota(attacker,'처치 광신'))grant(attacker,'광신',1)
    if(reason==='화상'||reason==='출혈'||reason==='파열'){
      for(const a of living([...b.allies,...b.foes])){
        if(reason==='화상'){
          if(a.enemy!==v.enemy&&passiveValue(a,'화상 사망 보너스')&&quota(a,'화상 처치',1,3))
            grant(a,['참격','관통','타격'][Math.floor(b.rng()*3)]+' 피해량 증가',1,false,true)
        }else if(passiveValue(a,'상태 사망 사냥')&&quota(a,'사냥의 시간')){
          const pool=living(a.enemy?b.allies:b.foes)
          if(pool.length)grant(pool[Math.floor(b.rng()*pool.length)]!,'올가미',2,false,false,a)
          grant(a,'신속',1,false,true)
        }
      }
    }
    changeBlood(b,passiveValue(v,'사망 시 혈찬'))
    if(attacker&&attacker.enemy!==v.enemy){
      morale(attacker,'처치',v)
      for(const mate of living(side(b,attacker)))if(mate!==attacker)morale(mate,'아군 처치',v)
    }
    for(const mate of living(side(b,v)))morale(mate,'사망',v)
  }
  if(amount&&v.hp&&spend(v,'스티치'))heal(v,v.max*.06)
  return amount
}
export function elemental(b:Battle,v:Fighter,n:number,sin:number,source:Fighter|undefined,k:string){
  return hurt(b,v,Math.floor(n*(v.sins[sin]??1)*(k.startsWith('주살【')&&power(v,'붕괴 표식')?1.1:1)),source,k)
}
function source(b:Battle,v:Fighter,k:string){
  const id=v.state.now[k]?.source
  return id&&(b.allies.find(m=>m.key===id)??b.foes.find(m=>m.key===id))||undefined
}
export function changeBlood(b:Battle,n:number){
  if(b.blood===undefined||!n)return 0
  if(b.predicting)b.shared=true
  if(n>0&&living([...b.allies,...b.foes]).some(x=>x.state.round.extraBlood))n=Math.floor(n*1.5)
  const before=b.blood
  b.blood=Math.min(999,Math.max(0,b.blood+n))
  return b.blood-before
}
export function bleed(b:Battle,u:Fighter){
  if(power(u,'분홍 리본'))grant(u,'분홍 리본',1)
  if(!power(u,'출혈'))return
  const amount=hurt(b,u,Math.floor(power(u,'출혈')*(100+10*power(u,'과감한 터치')+passiveValue(u,'출혈 피해 보정'))/100),source(b,u,'출혈'),'출혈')
  changeBlood(b,amount)
  if(passiveValue(u,'출혈 맥동'))grant(u,'맥동',quota(u,'출혈 맥동',1,10),true)
  if(power(u,'장미 쐐기')){
    u.state.roseDamage+=amount
    grant(u,'장미 쐐기',Math.floor(u.state.roseDamage/10))
    u.state.roseDamage%=10
  }
  spend(u,'출혈',1,true)
}
export function critical(b:Battle,u:Fighter,target?:Fighter){
  const p=power(u,'호흡')+(target&&power(target,'홍매화')?2:0)
  if(!p||b.rng()>=p*.05)return false
  spend(u,'호흡',1,true)
  return true
}
export function onHit(b:Battle,u:Fighter,v:Fighter,crit=false,keepRupture=false){
  if(power(v,'홍매화')){
    if(crit)grant(v,'출혈',Math.floor(power(v,'홍매화')/2),false,false,u)
    spend(v,'홍매화')
  }
  if(v.state.now['나비']){
    adjust(u,Math.max(1,Math.floor(power(v,'나비')/4)))
    if(v.sp<0||v.mind!=='있음'){
      const raw=Math.min(30,count(v,'나비')*Math.floor(power(v,'침잠')/5))
      elemental(b,v,v.mind==='있음'?raw:raw/2,4,u,'나비')
    }
  }
  if(power(v,'파열')){
    const raw=power(v,'파열')
    if(passiveValue(u,'파열 발동 공격 레벨'))grant(u,'공격 레벨 증가',quota(u,'파열 발동',1,3),false,true)
    hurt(b,v,Math.max(0,Math.floor(raw*(power(v,'뇌진탕')?1.2:1)*(100+(power(v,'파주')?10:0)+passiveValue(v,'파열 피해 보정'))/100)-power(v,'파열 보호')),u,'파열')
    if(v.hp)onRupture(b,u,v,raw)
    const venom=v.state.now['주살【독】']
    if(crit&&venom?.source===u.key){
      spend(v,'주살【독】')
      if(v.state.venomHits++<3)grant(v,b.rng()<.5?'공격 레벨 감소':'방어 레벨 감소',1)
      if(!power(v,'주살【독】')&&passiveValue(u,'주살 소진 보상'))grant(u,'관통 피해량 증가',quota(u,'주살 소진',1,2),false,true)
      if(!power(v,'주살【독】'))elemental(b,v,raw,3,u,'주살【독】')
    }
    if(!keepRupture)spend(v,'파열',1,true)
  }
  if(v.hp&&power(v,'침잠')){
    const amount=Math.floor((power(v,'침잠')+power(v,'침잠 취약'))*(1+power(v,'과감한 터치')*.1))
    if(power(v,'잔향')){
      grant(v,'잔향',1)
      if(power(v,'잔향')>=30){
        delete v.state.now['잔향'];v.state.round.echoLocked=1
        grant(v,'진동',2);burst(b,u,v)
        elemental(b,v,power(v,'침잠'),4,u,'잔향')
      }
    }
    if(amount&&v.enemy)for(const x of living(b.allies))if(passiveValue(x,'침잠 꽃잎'))grant(x,'꽃잎',1)
    if(v.mind==='있음'&&!(v.sp===-15&&passiveValue(v,'정신력 하한')))adjust(v,-amount)
    else elemental(b,v,amount,4,u,'침잠')
    spend(v,'침잠',1,true)
  }
  if(!v.hp)return
  if(power(u,'부적'))grant(v,'파열',power(u,'부적'),false,false,u)
  if(power(v,'부적'))grant(v,'파열',power(v,'부적'),false,false,u)
}
export function deluge(b:Battle,u:Fighter,v:Fighter){
  const amount=power(v,'침잠')*count(v,'침잠')
  if(!amount)return
  const mental=v.mind==='있음'?Math.min(v.sp+45,amount):0
  adjust(v,-mental)
  elemental(b,v,amount-mental,4,u,'침잠쇄도')
  delete v.state.now['침잠']
}
export function burst(b:Battle,u:Fighter,v:Fighter){
  const p=power(v,'진동'),c=count(v,'진동')
  if(!p)return
  u.state.limit.lastBurst=b.turn
  const extra=passiveValue(u,'추가 폭발')&&b.rng()<.25?1:0
  const times=extra+(hasForm(v,'영속')?1+Number(b.rng()<Math.min(.5,p/100))+Number(b.rng()<Math.min(.5,c/100)):1)
  for(let i=0;i<times&&v.hp&&power(v,'진동');i++){
    if(power(v,'약속된 못'))for(const a of living(side(b,u))){
      if(!passiveValue(a,'르누아르 심판')||!quota(a,'약속된 못 충전',1,2))continue
      const other=living(side(b,a)).filter(x=>x!==a&&x.skills.some(charging)).sort((x,y)=>count(x,'충전')-count(y,'충전'))[0]
      grant(a,'충전',2,true)
      if(other)grant(other,'충전',2,true,false,a)
    }
    if(passiveValue(u,'진동 폭발 약화')&&quota(u,'진동 폭발 약화',1,3)){
      grant(v,'공격 레벨 감소',1,false,true);grant(v,'방어 레벨 감소',2,false,true)
    }
    if(passiveValue(u,'폭발 신속')&&quota(u,'폭발 신속')){
      grant(u,'공격 레벨 증가',2,false,true)
      if(u.tags.includes('엄지'))grant(u,'신속',1,false,true)
    }
    if(passiveValue(u,'적진 주파 발동')&&!u.state.round.rushSkill){
      const r=u.state.round
      r.rushBurst=(r.rushBurst??0)+1
      if(!(r.rushBurst%2))grant(u,'적진 주파',quota(u,'주파 획득',1,3))
    }
    for(const a of living(side(b,u)))if(passiveValue(a,'폭발 후회'))
      grant(v,'방어 레벨 감소',2*quota(a,'후회'+v.key,1,passiveValue(a,'폭발 후회')))
    for(const a of living(side(b,u)))if(passiveValue(a,'폭발 취약')&&quota(a,'폭발 취약'+v.key))grant(v,'취약',1)
    for(const x of living(b.allies))if(passiveValue(x,'폭발 꽃잎'))grant(x,'꽃잎',2)
    onEcho(b,u,v)
    if(power(v,'깊은 상처')&&quota(v,'깊은 상처',1,2))grant(v,'출혈',1,true)
    const amount=Math.floor(p*(power(v,'뇌진탕')?1.2:1)*(100+(u.state.round.basicAttack&&passiveValue(u,'원단 폭발')?12.5:0)+3*power(u,'공진')+(power(v,'신역 약화')?10:0)+passiveValue(v,'진동 폭발 피해 보정')+passiveValue(u,'진동 폭발 강화'))/100)
    u.state.round.bursts=(u.state.round.bursts??0)+1
    for(const [key,next] of [['폭발 방어 감소',false],['폭발 예약 방어 감소',true]] as const){
      const cap=passiveValue(u,key)
      if(cap)grant(v,'방어 레벨 감소',quota(u,key+v.key,Math.floor(amount/4),cap),false,next)
    }
    if(passiveValue(u,'폭발 나태 피해'))elemental(b,v,Math.min(20,Math.floor(amount*.3)),2,u,'폭발 나태 피해')
    stagger(b,v,amount)
    hurt(b,v,3*power(u,'공진'),u,'공진')
    b.logs.unshift(v.name+' · 진동 폭발 · 흐트러짐 손상 +'+amount)
    if(hasForm(v,'반향'))elemental(b,v,p,2,u,'반향')
    if(hasForm(v,'작열')){
      elemental(b,v,(p+power(v,'화상'))/2,0,u,'작열')
      spend(v,'화상',1,true)
    }
    if(hasForm(v,'과다출혈')){
      elemental(b,v,(p+power(v,'출혈'))/2,1,u,'과다출혈')
      spend(v,'출혈',1,true)
    }
    if(hasForm(v,'보존')){
      elemental(b,v,p*Math.min(1.2,.6+.08*(power(u,'충전')+power(u,'보존'))),2,u,'보존')
      if(!u.tags.includes('르누아르')&&!u.label.includes('르누아르'))spend(v,'진동',1,true)
    }
  }
}

export function beginStatuses(b:Battle,u:Fighter){
  if(u.speed)u.state.limit.prevSpeed=u.speed
  u.state.previousDamage=u.state.damage
  const art=passiveValue(u,'처치 피해 증폭')?u.state.round.kills??0:0
  u.state.round={turn:b.turn,art,commandBoost:Number(u.state.limit.commandBoost===b.turn)}
  if((u.state.limit.bloom??-1)>=b.turn)u.state.round.bloom=1
  if(u.state.limit.awaitRecovery&&u.stagger<b.turn)recover(u)
  u.state.damage=0;u.state.dealt=0;u.state.roseHits=0;u.state.venomHits=0
  if(u.stagger!==b.turn)u.state.staggerPlus=0
  const {next}=u.state
  u.state.next={}
  for(const [k,s] of Object.entries(next)){
    const hadCount=count(u,k)
    if(s.power)grant(u,k,s.power,false,false,undefined,'예약 적용')
    if(s.count){
      const current=u.state.now[k]
      if(s.power&&current&&!hadCount)current.count=0
      grant(u,k,s.count,true,false,undefined,'예약 적용')
    }
    if(s.source&&u.state.now[k])u.state.now[k]!.source=s.source
  }
  startUnique(b,u)
  const nails=power(u,'못')
  if(nails){
    grant(u,'출혈',1)
    grant(u,'출혈',nails,true)
  }
  const amp=power(u,'K사 앰플')
  if(amp>=4)hurt(b,u,u.hp+power(u,'보호막'),undefined,'K사 앰플')
  else if(amp)u.hp=Math.min(u.max,u.hp+Math.floor(u.max*.05*amp))
}
export function endStatuses(b:Battle){
  const units=living([...b.allies,...b.foes])
  for(const u of units)if(hasForm(u,'분배')){
    const allies=living(side(b,u))
    grant(u,'공격 레벨 증가',Math.min(5,Math.floor(allies.reduce((n,x)=>n+count(x,'진동'),0)/allies.length)),false,true)
  }
  for(const u of units){
    if(u.state.limit.undying===b.turn&&u.state.limit.steel)heal(u,u.max*.5)
    if(u.state.round.workerMorale)adjust(u,10)
    if(u.state.round.unseal&&quota(u,'검 봉인 감소'))spend(u,'달아오르는 재미')
    if(u.state.round.heat&&!u.state.limit.heatReload&&u.sync===4){
      u.state.limit.heatReload=1;grant(u,'가속탄',10)
    }
    for(const key of Object.keys(u.state.now))if(key==='지령 대상'||/^지령\[(단말기|쪽지)\] /.test(key))delete u.state.now[key]
    if(u.state.now['광【光】']?.power===0)spend(u,'광【光】',1,true)
    if(u.state.round.tears&&u.sp<0){u.sp=0;adjust(u,30);u.panicTurn=0}
    if(u.state.round.forge&&power(u,'눈물 벼리기')<3){
      const before=u.sp
      adjust(u,-15*(1+power(u,'눈물 벼리기')))
      u.sp=Math.max(Math.min(before,-40),u.sp)
      grant(u,'눈물 벼리기',1)
    }
    endUnique(b,u)
    for(const k of ['앙갚음 대상','집중 공격 - 뫼르소','혈염 [血炎]','흉탄'])delete u.state.now[k]
    if(power(u,'탈의실')){
      spend(u,'탈의실')
      if(power(u,'탈의실'))grant(u,'보호막',Math.min(power(u,'보호막'),u.state.limit.dressingShield??0),false,true)
      else grant(u,'새단장',1,false,true)
    }
    if(power(u,'폭주')&&spend(u,'폭주')&&!power(u,'폭주')&&passiveValue(u,'폭주 종료 회복'))heal(u,pay(u,'맥동',99,true)*2)
    if(power(u,'저주')){
      const debuff=['공격 위력 감소','수비 위력 감소','공격 레벨 감소','방어 레벨 감소'][Math.floor(b.rng()*4)]!
      grant(u,debuff,debuff.includes('레벨')?2:1,false,true)
      spend(u,'저주')
    }
    const rose=u.state.now['장미 쐐기']
    if(rose){
      if(rose.power>=10||rose.count===1){
        elemental(b,u,rose.power*10,1,source(b,u,'장미 쐐기'),'장미 쐐기')
        delete u.state.now['장미 쐐기']
        u.state.roseDamage=0
      }else spend(u,'장미 쐐기',1,true)
    }
    const p=power(u,'화상')
    if(p){
      hurt(b,u,p,source(b,u,'화상'),'화상')
      if(power(u,'흑염'))elemental(b,u,p*power(u,'흑염'),5,source(b,u,'흑염'),'흑염')
      spend(u,'화상',1,true)
    }
    const butterfly=u.state.now['나비']
    if(butterfly){
      grant(u,'침잠',butterfly.power,false,false,source(b,u,'나비'))
      butterfly.count=butterfly.power
      butterfly.power=0
      if(!butterfly.count)delete u.state.now['나비']
    }
    if(power(u,'부적')>=6)hurt(b,u,spend(u,'부적',99),undefined,'부적')
    if(power(u,'차원 균열'))grant(u,'파열',spend(u,'차원 균열',99),true,true)
    if(power(u,'구더기'))grant(u,'출혈',1,true,true)
    spend(u,'못',Math.ceil(power(u,'못')/2))
    for(const k of ['진동','호흡','충전','보존'])spend(u,k,1,true)
    const t=u.state.now['진동']
    if(t?.mixed){delete t.forms;delete t.mixed}
    for(const k of ['구더기','저택의 메아리','뱀 독'])spend(u,k)
    for(const k of Object.keys(u.state.now))if(perTurn.test(k))delete u.state.now[k]
    if(power(u,'충전 역장'))grant(u,'충전',spend(u,'충전 역장',99),true,true)
  }
}
