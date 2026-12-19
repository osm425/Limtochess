import type {Context} from './effects'
import {adjust,living,type Fighter,type Battle} from './fighter'
import {grant,power as p,count,spend,pay,passiveValue as value,elemental,side} from './status'
import {quota,heal} from './unique'
import {vulnerable} from './conditions'

const stockIndexes=[0,1,2,3,4,5,6]
function gainResource(b:Battle,pool:number[],n=1){
  if(b.predicting)b.shared=true
  if(!pool.length)return
  const min=Math.min(...pool.map(i=>b.energy[i]!))
  const tie=pool.filter(i=>b.energy[i]===min)
  b.energy[tie[Math.floor(b.rng()*tie.length)]!]!+=n
}
export function recover(u:Fighter){
  u.stagger=0;u.state.staggerPlus=0
  if(!u.state.limit.awaitRecovery)return
  delete u.state.limit.awaitRecovery
  if(value(u,'흐트러짐 회복 치유'))heal(u,u.max*.05)
  if(value(u,'흐트러짐 보호'))grant(u,'호흡',5)
  if(value(u,'회복 시 참선')&&(u.state.limit.meditations??0)<3){
    u.state.limit.meditations=(u.state.limit.meditations??0)+1
    u.max+=Math.floor((u.state.limit.initialMax??u.max)*.15)
    heal(u,u.max*(u.hp/u.max<.3?.25:.15))
  }
}
export function specialEffect(b:Battle,c:Context,d:Fighter,k:string,n:number){
  const {user:u,target:v}=c
  const r=u.state.round,l=u.state.limit
  const indexes=stockIndexes
  switch(k){
    case '최소 자원 2종':{
      if(b.predicting)b.shared=true
      const low=indexes.map(i=>({i,tie:b.rng()})).sort((x,y)=>b.energy[x.i]!-b.energy[y.i]!||x.tie-y.tie)
      for(const {i} of low.slice(0,2))b.energy[i]!+=n
      break
    }
    case '추억 이월':grant(u,'찢어진 추억',spend(u,'찢어진 추억',7),false,true);break
    case '수비 출혈':
      if(p(d,'출혈'))grant(d,'출혈',2,true,false,u)
      else grant(d,'출혈',n,false,false,u)
      break
    case '무피해 보호막':grant(u,'보호막',Math.min(30,Math.floor(u.max*n/100)),false,true);break
    case '분무 치유':case '의사 치유':{
      const mist=k==='분무 치유'
      const total=mist?Math.min(6,Math.max(0,...b.resonance??[])):2
      const team=living(side(b,u)).filter(x=>mist||x!==u).sort((a,z)=>a.hp/a.max-z.hp/z.max)
      if(!mist&&u.hp<u.max)team.unshift(u)
      for(const a of team.slice(0,total)){
        if(mist)heal(a,a.max*p(u,'네뷸라이저 α')*.01*(p(a,'호흡')>=20?2:1))
        else heal(a,u.max*p(u,'경화막')*.01*(a.hp*4<=a.max||a.stagger>=b.turn?1.5:1))
      }
      break
    }
    case '우울 정신 피해':if(d.mind==='있음')adjust(d,-n);else elemental(b,d,n,4,u,k);break
    case '마지막 개조':
      l.rework=b.turn+3
      for(const key of ['공격 위력 증가','수비 위력 증가','신속'])grant(u,key,3)
      break
    case '무작위 위력':grant(d,b.rng()<.5?'공격 위력 증가':'수비 위력 증가',1,false,true);break
    case '녹색 진액':{
      const res=b.resonance?.[3]??0
      if(res>=3)grant(d,'파열',quota(u,'녹색 진액',1,res),false,false,u)
      break
    }
    case '구속의 사슬':{
      const own=b.queue.filter(q=>q.ally?.unit===u).map(q=>q.ally!.skill.sin)
      const max=Math.max(0,...own.map(i=>b.resonance?.[i]??0))
      if(max<4)break
      const participants=new Set(b.queue.filter(q=>q.ally&&own.includes(q.ally.skill.sin)&&b.resonance?.[q.ally.skill.sin]===max).map(q=>q.ally!.unit))
      for(const a of participants){grant(a,'공격 레벨 증가',5);grant(a,'방어 레벨 증가',5)}
      break
    }
    case '식탐 준비':c.spent.appetite=1;break
    case '나방의 불꽃':{
      if(b.predicting)b.shared=true
      const pool=living(b.foes)
      if(!pool.length||(l.flameLock??0)>=b.turn||!c.skill)break
      const amount=Math.min(30,Math.floor((c.mainDamage??0)*.3))
      const done=elemental(b,pool[Math.floor(b.rng()*pool.length)]!,amount,c.skill.sin,u,k)
      if(done>=30){
        l.flameLock=b.turn+2
        grant(u,c.skill.sin===0?'분노 피해량 증가':'색욕 피해량 증가',1,false,true)
      }
      break
    }
    case '폭주 준비':
      if(!p(u,'폭주')&&count(u,'맥동')>=15){
        const used=pay(u,'맥동',99,true)
        adjust(u,Math.min(15,3*(used-15)))
        grant(u,'폭주',3,false,true)
      }
      break
    case '앞면 확률':r.headBonus=n;break
    case '집념 발동':
      if(!l.resolve&&u.hp*2<u.max){
        l.resolve=1
        for(const key of Object.keys(u.state.now))if(/화상|출혈|진동|침잠|파열|속박|마비|취약|감소|약화/.test(key))delete u.state.now[key]
      }
      if(l.resolve){grant(u,'광신',4);grant(u,'공격 위력 증가',1);grant(u,'수비 위력 증가',1)}
      break
    case '황금 시간':case 'HP 앰플':
      heal(u,u.max*n/100);recover(u)
      if(k==='황금 시간')l.golden=b.turn
      break
    case '흐트러짐 해제':recover(d);break
    case '햇살 전환':grant(u,'따가운 햇살',spend(u,'햇살',99));break
    case '연결 피해':d.hp=Math.max(1,d.hp-n);break
    case '슬롯 확장':l.slotCap=n;l.slots=(l.slots??0)+1;break
    case '미적중 훈련':
      l.missed=r.hit?0:(l.missed??0)+1
      grant(u,'합 위력 증가',l.missed,false,true)
      break
    case '피격 훈련':
      l.training=(r.attacks??0)<4?0:(l.training??0)+1
      for(const a of living(u.enemy?b.allies:b.foes))if(r['from:'+a.key])grant(a,'피해량 증가',l.training,false,true)
      break
    case '생장':
      if(l.broken)grant(u,'방어 레벨 감소',10)
      else grant(u,'방어 레벨 증가',Math.min(10,Math.floor((l.hits??0)/2)))
      break
    case '최대 체력 확장':case '쥰 체력 확장':{
      const delta=Math.floor((l.initialMax??u.max)*n/100)
      u.max+=delta
      if(k==='쥰 체력 확장'){u.hp+=delta;u.breaks=u.breaks.filter(x=>x!==30)}
      break
    }
    case '발아':{
      const percent=l.sprout??80
      if(l.broken||percent<=10)grant(u,'취약',3)
      if(u.stagger>=b.turn)break
      const prior=u.hp
      heal(u,(u.max-prior)*percent/100)
      if(u.hp>prior)l.sprout=Math.max(10,percent/2)
      break
    }
    case '초과 맥동 회복':
      heal(u,u.max*pay(u,'맥동',Math.min(5,Math.max(0,count(u,'맥동')-15)),true)/100)
      break
    case '맥동 이전':case '충전 이전':{
      const pulse=k==='맥동 이전'
      if(pay(u,pulse?'맥동':'충전',1,true)){
        grant(v,'충전',1,true)
        if(pulse)grant(u,'공격 레벨 증가',1)
      }
      break
    }
    case '정신력 무작위 회복':adjust(u,n+Math.floor(b.rng()*16));break
    case '예약 정신력 회복':case '예약 정신력 감소':l.pendingSP=(l.pendingSP??0)+(k.endsWith('감소')?-n:n);break
    case '혈찬 생성 강화':r.extraBlood=1;break
    case '라 보라시테 예약':l.voracity=1;break
    case '방전 회복':
      if(u.hp<.4*u.max)grant(u,'충전',quota(u,'방전',1,10),true)
      if(pay(u,'충전',1,true))heal(u,u.max*.025)
      break
    case '최소 자원 획득':gainResource(b,indexes.filter(i=>i!==c.skill?.sin));break
    case '영작오 자원':gainResource(b,[2,4,5]);break
    case '침잠 자원':gainResource(b,indexes,Math.min(3,1+Math.floor((p(v,'침잠')+count(v,'침잠'))/5)));break
    case '환대 자원':{
      if(b.predicting)b.shared=true
      b.energy[5]!++
      b.energy[indexes.filter(i=>i!==5)[Math.floor(b.rng()*6)]!]!++
      break
    }
    case '색욕 자원':if(b.predicting)b.shared=true;b.energy[1]!+=n;break
    case '색욕 자원 전환':{
      if(b.predicting)b.shared=true
      const valid=()=>indexes.filter(i=>i!==1&&b.energy[i])
      if(valid().reduce((total,i)=>total+b.energy[i]!,0)<2)break
      for(let j=0;j<2;j++){
        const pool=valid()
        b.energy[pool[Math.floor(b.rng()*pool.length)]!]!--
      }
      b.energy[1]!++
      break
    }
    case '무피격 전술':
      l.clean=r.attacks?0:Math.min(3,(l.clean??0)+1)
      grant(u,'피해량 증가',l.clean,false,true)
      break
    case '질투 피해':elemental(b,d,n,6,u,k);break
    case '마탄 화상':
      if(p(d,'화상')>=30)grant(d,'흑염',quota(u,'마탄 흑염',1,2),false,false,u)
      else if(p(u,'마탄')&&quota(u,'마탄 화상',1,3))grant(d,'화상',Math.floor(p(u,'마탄')/(u.profile===11107?1:3)),false,false,u)
      break
    case '이형발작':heal(u,n);grant(u,'보호',2);break
    case '불안정한 적 약화':{
      const others=living(u.enemy?b.allies:b.foes)
      const times=Math.min(2,others.filter(a=>a.stagger>=b.turn||a.sp<=-25||a.panicTurn===b.turn).length)
      for(let j=0;j<times;j++)for(const a of others)grant(a,b.rng()<.5?'공격 레벨 감소':'방어 레벨 감소',1)
      break
    }
    case '칼집 해방':recover(u);r.fixedResistance=1;break
    default:return false
  }
  return true
}

export function infliction(b:Battle,c:Context,v:Fighter,k:string,n:number,asCount:boolean){
  const u=c.user
  if(k==='파열'&&c.replaceRupture)return 0
  if(k==='파열'||k==='진동'){
    if(u.state.limit.broken)n-=value(u,'흐트러짐 '+k+' 손실')
    if(k==='파열'){
      if(u.speed>v.speed)n+=value(u,'고속 파열 추가')
      if(!asCount&&vulnerable(c,v))n+=value(u,'취약 파열 보너스')+(u.tags.includes('세븐')?value(u,'세븐 파열 보너스'):0)
    }else if(asCount&&p(v,'못'))n+=value(u,'못 대상 진동 횟수')
    else if(!asCount&&value(u,'사망 아군 진동'))n+=side(b,u).filter(x=>!x.hp).length
  }
  if(k==='다시 붙여진 저주 부적'&&u.hp<=u.max*.3)n+=value(u,'저체력 부적 보너스')
  if(k==='못'&&p(u,'광신'))n+=value(u,'광신 못 추가')
  if(k==='화상'&&asCount)n+=value(u,'화상 횟수 추가')+(u.sp>=30?value(u,'고정신력 화상 횟수'):0)
  if(!asCount&&c.skill&&u.skills.includes(c.skill)){
    if(k==='화상'&&value(u,'화상 비례 부여'))n+=Math.min(2,Math.floor(p(u,'화상')/10))
    if((k==='화상'||k==='침잠')&&p(v,'깨어진 세계')&&value(u,'깨어진 세계 부여량'))n+=quota(u,'깨어진 세계',1,8)
  }
  if(k==='출혈')n+=value(u,'출혈 부여 보너스')
  if(k==='출혈'&&!asCount){
    if(c.skill&&u.skills.includes(c.skill)&&p(u,'새단장'))n++
    if(c.personalFirst&&value(u,'첫 슬롯 출혈')&&quota(u,'출혈 두 배'))n*=2
    if(c.criticalHit&&value(u,'치명 출혈 추가')&&quota(u,'치명 출혈',1,6))n+=value(u,'치명 출혈 추가')
    if(p(v,'장미 쐐기')&&value(u,'장미 쐐기 출혈'))n+=quota(u,'장미 쐐기 출혈',1,2)
    if(c.skill&&u.skills.includes(c.skill)&&value(u,'출혈 방어 감소')&&quota(u,'출혈 방어 감소')){
      grant(v,'방어 레벨 감소',1)
      if(p(v,'출혈'))n+=2
    }
  }
  if(['찢긴 색채 [루주]','찢긴 색채 [블뢰]','과감한 터치'].includes(k))n+=value(u,'색채 부여 보너스')
  if(['침잠','잔향','나비','고독'].includes(k)&&value(u,'침잠 부여 공격 레벨'))
    grant(u,'공격 레벨 증가',quota(u,'침잠 부여 공격 레벨',1,Math.max(...b.resonance??[],0)>=3?3:2),false,true)
  return Math.max(0,n)
}

export function recordBreak(b:Battle,v:Fighter){
  const l=v.state.limit
  if(l.broken===b.turn)return
  l.broken=b.turn;l.awaitRecovery=1
  if(value(v,'흐트러짐 연기 제거'))delete v.state.now['연기']
  if(value(v,'흐트러짐 보호'))grant(v,'보호',2)
  const div=value(v,'흐트러짐 파열 제거')
  if(div){
    if(b.predicting)b.shared=true
    const target=side(b,v).concat(v.enemy?b.allies:b.foes).find(x=>x.key===v.state.lastTarget)
    const s=target?.state.now['파열']
    if(target&&s){
      if(div===1||s.count<2||s.power<2)delete target.state.now['파열']
      else {s.power=Math.floor(s.power/2);s.count=Math.floor(s.count/2)}
    }
  }
  for(const a of living(side(b,v)))if(a!==v&&value(a,'아군 흐트러짐 칼집'))grant(a,'칼집 속 사람',10)
  const team=living(v.enemy?b.allies:b.foes)
  for(const a of team)if(value(a,'흐트러짐 아군 치유')&&quota(a,'선고')){
    const target=team.slice().sort((x,y)=>x.hp/x.max-y.hp/y.max)[0]!
    heal(target,.04*target.max)
  }
}

export function observeDamage(b:Battle,v:Fighter,hp:number,shield:number,u?:Fighter,reason?:string){
  const l=v.state.limit
  l.damage=(l.damage??0)+hp+shield
  if(u&&v.enemy!==u.enemy){
    v.state.lastAttacker=u.key
    if(!reason&&hp)l.hits=(l.hits??0)+1
  }
  if(value(v,'피해 못')&&hp){
    const total=(l.nailLoss??0)+hp*200
    l.nailLoss=total%(v.max*3)
    grant(v,'작고 뾰족한 못',Math.floor(total/(v.max*3)))
  }
  if(value(v,'피해 맥동')&&hp){
    const total=(l.pulseLoss??0)+hp*100
    l.pulseLoss=total%(v.max*3)
    grant(v,'맥동',quota(v,'피해 맥동',Math.floor(total/(v.max*3)),20),true)
  }
  if(value(v,'꽃잎 회복')&&v.state.damage>=v.max*.1&&quota(v,'꽃잎 회복')){heal(v,v.max*.03);adjust(v,10)}
  if(value(v,'피해 칼집')){
    for(const [key,n,step] of [['hp',hp,3],['shield',shield,5]] as const){
      const prior=l[key]??0
      grant(v,'칼집 속 사람',Math.floor((prior+n)/step))
      l[key]=(prior+n)%step
    }
  }
  for(const x of side(b,v)){
    if(!x.hp||(!x.state.ego.length&&x.profile!==11016))continue
    if(value(x,'피해 긍지'))grant(x,'닳아버린 긍지',hp+shield)
    if(value(x,'아군 피해 허기')){
      const total=(x.state.limit.hungerLoss??0)+hp
      x.state.limit.hungerLoss=total%10
      grant(x,'끊임없는 허기',Math.floor(total/10))
    }
    if(hp&&u&&u.enemy!==v.enemy&&!reason&&value(x,'아군 피격 저주'))grant(u,'저주',quota(x,'피격 저주',1,2))
  }
  if(reason==='출혈'&&hp){
    for(const x of living([...b.allies,...b.foes])){
      if(value(x,'출혈 정신력')&&hp>=10)adjust(x,quota(x,'출혈 정신력',1,10))
      if((x===v||x===u)&&value(x,'출혈 흡수'))heal(x,quota(x,'출혈 흡수',hp,10))
    }
  }
}

export function teamHit(b:Battle,u:Fighter,v:Fighter,c:Context){
  const basic=c.skill&&u.skills.includes(c.skill)
  for(const x of side(b,u)){
    if(!x.hp||(!x.support?.length&&x.profile!==11016))continue
    if(x!==u&&basic&&u.tags.includes('르루주')&&value(x,'르루주 허기'))grant(x,'끊임없는 허기',2)
    if(p(v,'침잠')>=2&&value(x,'아군 적중 나비')&&quota(x,'나비 부여',1,3)){
      spend(v,'침잠',2);grant(v,'나비',1,false,false,x)
    }
  }
}

export function preventDeath(b:Battle,v:Fighter,amount:number){
  const l=v.state.limit
  if((l.bloom??-1)>=b.turn)return Math.min(amount,v.hp-1)
  if(amount<v.hp)return amount
  if(value(v,'탈의실 진입')&&!l.dressingShield){
    grant(v,'탈의실',2)
    return 0
  }
  if(value(v,'만발')&&!l.bloom&&v.stagger<b.turn){
    l.bloom=b.turn+1
    return v.hp-1
  }
  if(value(v,'추모주 소생')&&!l.revived&&p(v,'추모주')){
    l.revived=1
    v.hp=Math.max(1,Math.floor(v.max*spend(v,'추모주',4)*.25))
    recover(v)
    return 0
  }
  return amount
}

// 다른 유닛의 HP·스킬·자원에 영향을 주는 패시브는 두 유닛만 복제하는 합 예측에서 제외한다.
const observed=['피해 긍지','아군 피해 허기','아군 흐트러짐 칼집','흐트러짐 아군 치유','아군 피격 저주','출혈 정신력','르루주 허기','아군 적중 나비','폭발 취약','사망 아군 진동','동료 진동 보너스','상태 사망 사냥','화상 사망 보너스','선물 보답']
export function needsTeam(b:Battle){
  return living([...b.allies,...b.foes]).some(x=>x.profile===10414||x.profile===10917||x.profile===10415||x.profile===10717||x.profile===11016||observed.some(key=>value(x,key)))
}
