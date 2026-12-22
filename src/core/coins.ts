import {effects,type Effect,type Skill} from './data'
import type {Context} from './effects'
import {living,type Battle,type Fighter} from './fighter'
import {bleed,burst,changeTremor,count,elemental,grant, hurt,pay,power as p,spend,passiveValue as trait} from './status'
import {heal,quota} from './unique'

const plans=new WeakMap<Skill,Effect[]>()
function plan(s:Skill){
  let result=plans.get(s)
  if(!result){
    result=(s.effects??[]).map(i=>effects[i]!).filter(r=>r.at==='coinPlan')
    plans.set(s,result)
  }
  return result
}
const negative=(v:Fighter)=>Object.keys(v.state.now).filter(k=>/화상|출혈|파열|진동|침잠|취약|마비|속박|감소|약화|저주|못|중독|포자|나비|파쇄흔/.test(k)).length
export function prepareCoins(c:Context){
  const {user:u,target:v,skill:s}=c
  if(!s)return
  c.plan=plan(s)
  if(u.speed>=v.speed+3&&c.plan.some(r=>r.key==='skillSpeed'))c.repeat='skillSpeed'
  const end=s.coins.length
  const mark=(i:number)=>{if(i>0&&i<=end)(c.redCoins??=new Set()).add(i)}
  const last=(n=end)=>{for(let i=0;i<Math.min(end,n);i++)mark(end-i)}
  const fromThird=(n:number)=>{for(let i=0;i<Math.min(end,n);i++)mark(i+3)}
  const low=u.hp<u.max/2
  const unlock=p(u,'해금 - III')?3:p(u,'해금 - II')?2:p(u,'해금 - I')?1:0
  if(trait(u,'호표탄 코인')&&u.skills.includes(s)){
    if(p(u,'맹호표탄')||p(u,'호표탄')&&s.name.startsWith('쾌도난마'))last()
    else for(const i of s.effects??[]){
      const fx=effects[i]!
      if(fx.key==='호표탄'&&fx.amount<0&&fx.coin)mark(fx.coin)
    }
  }
  if(u.profile===10515&&s===u.skills[2]){
    const color=p(v,'찢긴 색채 [루주]')+p(v,'찢긴 색채 [블뢰]')
    if(low||color>=5){c.spent.colorCoin=1;last()}
    else c.spent.coinCount=2
  }
  if(u.sync===4&&s.name==='추력 집중'&&p(u,'작열 추진탄')>=3)last()
  if(u.profile===10117&&p(u,'보존')>=3&&u.skills.includes(s))last(1)
  if(p(u,'아르뮈르 에비이예')&&u.skills.includes(s))last()
  for(const r of c.plan){
    switch(r.key){
      case 'red':mark(r.coin!);break
      case 'redRush':if(p(u,'적진 주파')>=3)last();break
      case 'redUnlockLess':last(unlock-1);break
      case 'redUnlock':last(unlock);break
      case 'redUnlockMore':last(unlock+1);break
      case 'redOpen':if(unlock>=2)last();break
      case 'redOrder':if(p(u,'지령의 가호')>=6)last();break
      case 'redMaterial':case 'redMaterialAll':if(c.spent['생체 재료'])last(r.key==='redMaterial'?1:end);break
      case 'redHorn':case 'redHornAll':if(p(u,'발각[發角]'))last(r.key==='redHorn'?1:end);break
      case 'redSpore':last(p(u,'충성 페로몬'));break
      case 'redSpore3':fromThird(p(u,'충성 페로몬'));break
      case 'redCharge':if(low||p(u,'충전')>=3)last();break
      case 'redBlood':if(low||p(u,'혈염 [血炎]')||p(u,'혈염'))last();break
      case 'redDuel':if(p(u,'완성되어가는 교본')||p(v,'결투 고조')>=3)last();break
      case 'redDress':if(low||p(u,'새단장'))last();break
      case 'redVision':if(p(u,'예지안 과열'))last();break
      case 'redMoon':if(p(u,'월하청도')>=20)last();break
      case 'redFury':if(p(u,'폭주'))last();break
      case 'redSister':if(p(u,'중지 - 원한 문신 [큰 누님]'))mark(2);break
      case 'redSister3':fromThird(p(u,'중지 - 원한 문신 [큰 누님]'));break
      case 'redCharm':if(p(v,'현혹'))last();break
      case 'redLastCharge':if(p(u,'충전')>=3)last(1);break
      case 'redDawn':if(p(u,'새벽불')>=20||u.state.round.daybreak)last();break
      case 'redHalf':if(low)last();break
      case 'redBleed':if(low||p(v,'출혈')>=10)last();break
      case 'redThird':if(u.hp<=u.max/2)mark(3);break
      case 'cloud':if(p(u,'구름 장벽'))c.spent.cloud=1;break
      case 'wedge':if(u.state.round.wedge&&quota(u,'쐐기 공명'))c.spent.wedge=1;break
      case 'ruptureCombo':if(p(v,'파열')>=15&&count(v,'파열')>=3)c.spent.ruptureCombo=1;break
      case 'dawn20':case 'dawn10':c.spent.dawn=p(u,'불꽃나비의 관');break
      case 'hand':c.spent.hand=spend(u,'피로 물든 손',Math.max(0,p(u,'피로 물든 손')-10));heal(u,c.spent.hand*3);break
    }
  }
  if(s.name==='새벽녘')u.state.round.daybreak=1
}

export type Roll={index:number;cracked:boolean;reuse:number;head:boolean;coin:number}
// 합에서 탈락한 일반 코인은 제외한다. 파괴 불가 코인은 원래 번호와 순서를 보존한다.
export function sequence(c:Context,remaining:number){
  const list:{index:number;cracked:boolean}[]=[]
  for(let i=1;i<=(c.spent.coinCount??c.skill!.coins.length);i++)if(i<=remaining||c.redCoins?.has(i))list.push({index:i,cracked:i>remaining})
  return list
}
export function rulesAt(c:Context,i:number){
  // 스킬 전체의 처치 조건과 연기 비용은 앞 코인에서도 검사한다.
  return c.plan?.filter(r=>r.coin?r.coin===i:
    r.key==='skillKill'||r.key==='againSmoke'||r.key==='skillMark'||i===c.skill!.coins.length)??[]
}
function reuse(b:Battle,c:Context,r:Roll,k:string,critical:boolean,broken:boolean){
  const {user:u,target:v,spent:x}=c
  const n=r.reuse,head=r.head,first=!n
  const cost=(unit:Fighter,key:string,need:number,asCount=false)=>first&&(asCount?count:p)(unit,key)>=need&&pay(unit,key,need,asCount)===need
  switch(k){
    case 'always':return first
    case 'always2':return n<2
    case 'critical':case 'critical2':case 'critical3':return critical&&n<(k==='critical'?1:Number(k.at(-1)))
    case 'ring':case 'ringLow':return n<(k==='ring'?2:1)&&b.rng()<(k==='ring'?.4:.2)+.2*negative(v)
    case 'drift':return cost(u,'차원 표류',1)
    case 'charge':return first&&p(u,'충전')>=5
    case 'speed':case 'speed12':return first&&u.speed>=(k==='speed'?10:12)
    case 'dawn20':return first&&(x.dawn??0)>=20
    case 'dawn10':return n<Math.min(2,Math.floor((x.dawn??0)/10))
    case 'half':return first&&u.hp<u.max/2
    case 'wedge':return first&&!!x.wedge
    case 'poise':return p(u,'호흡')>=30&&cost(u,'호흡',10)
    case 'execute':return first&&head&&v.hp<v.max*.25
    case 'insight':return n<Math.min(2,p(u,'탐구한 지식')-1)
    case 'insight3':return first&&p(u,'탐구한 지식')>=3
    case 'rupture':return first&&(p(v,'파열')>=15||v.hp<v.max*.3)
    case 'bind':return p(v,'포박 [홍루]')>=2&&cost(v,'포박 [홍루]',1)
    case 'point':case 'point2':case 'point3':return first&&p(v,'점혈 - 홍루')>=(k==='point'?1:Number(k.at(-1)))
    case 'listen':return first&&!!p(u,'경청의 시간')
    case 'blade':case 'battle':return first&&!!(x.cloud||p(u,k==='blade'?'흑운도':'임전'))
    case 'blood':return first&&head&&!!(p(u,'혈염 [血炎]')||p(u,'혈염')||u.hp<u.max/2)
    case 'burn':return first&&(p(u,'화상')>=20||u.hp<u.max/2)
    case 'light':return n<Math.min(4,p(u,'광【光】')-1)
    case 'arm':return first&&p(u,'도깨비팔')&&p(u,'신속')>=3&&quota(u,'도깨비팔 재사용')
    case 'haste':return first&&critical&&p(u,'신속')>=5
    case 'dress':return first&&p(u,'새단장')
    case 'headsCharge':return n<2&&head&&count(u,'충전')>=3
    case 'ruptureCombo':return first&&!!x.ruptureCombo
    case 'tear':return first&&x['눈물 벼리기']&&quota(u,'눈물 재사용')
    case 'debuff4':return first&&negative(v)>=4
    case 'debuff3':return n<Math.min(2,Math.floor(negative(v)/3))
    case 'inertia':return first&&p(u,'표류 관성')>=3
    case 'unstable':return first&&head&&p(u,'불안정 E.G.O')
    case 'moon':return first&&head&&critical
    case 'moonAgain':return n===1&&head&&p(u,'월하청도')>=10
    case 'drink':return first&&p(u,'한 모금(眞)')>=4
    case 'hand':return first&&x.hand===20
    case 'pulse':return cost(u,'맥동',5,true)
    case 'ash':return n<4&&p(u,'잿빛 탄환')
    case 'heads5':case 'heads3':return head&&n<Number(k.at(-1))
    case 'rhythm':case 'rhythm50':{
      if(u.hp<u.max/10||k==='rhythm'&&!head)return false
      const loss=Math.min(u.hp-1,k==='rhythm'?4+Math.floor(b.rng()*5):10+Math.floor(b.rng()*11))
      u.hp-=loss;x.rhythm=(x.rhythm??0)+loss
      return n<4&&(k==='rhythm'||x.rhythm<50)
    }
    case 'needle':return first&&(u.hp<u.max*.3||p(u,'매화침[埋花針]')===20)
    case 'sane':return n<5&&u.sp>=0
    case 'pulse3':return n<3&&count(u,'맥동')>=3&&pay(u,'맥동',3,true)
    case 'stagger':return first&&broken
    case 'bleed10':case 'bleed7':case 'bleed5':return first&&p(v,'출혈')>=Number(k.slice(5))
    case 'tremor':if(cost(u,'진동',2,true)){burst(b,u,v);return true}return false
    case 'bleedCount':return first&&count(v,'출혈')>=4
    case 'smoke':case 'smoke5':return n<Math.min(k==='smoke'?3:2,Math.floor(p(v,'연기')/(k==='smoke'?3:5)))
    case 'sinking4':case 'sinking3':return n<(k==='sinking4'?1:2)&&count(v,'침잠')>=Number(k.at(-1))
    case 'sinking8':return first&&p(v,'침잠')>=8
    case 'negative':return first&&head&&negative(v)>=3
    case 'rupture5':return n<2&&p(v,'파열')>=5
    case 'intactSpeed':return !r.cracked&&n<Math.min(2,Math.floor(u.speed/4))
    case 'intact':return first&&!r.cracked
    case 'snake':return first&&p(u,'사완')
    case 'snakeCrit':if(first&&critical&&p(u,'호흡')>=10){grant(u,'사완',quota(u,'사완 재사용',1,2));return true}return false
    default:return false
  }
}

export function reuseBonus(c:Context,r:Roll,rules:Effect[]){
  if(!r.reuse)return 0
  let n=0
  for(const {key:k} of rules){
    if(k==='snake')n-=70
    if(k==='againHead50'&&r.head)n+=50
    if(k==='againHead100'&&r.head)n+=100
    if(k==='againHeadBleed'&&r.head&&p(c.target,'출혈')>=10)n+=50
  }
  return n
}

export function coinHit(b:Battle,c:Context,r:Roll,rules:Effect[]){
  const {user:u,target:v}=c
  if(c.red&&trait(u,'헤르메스 적중')&&u.skills.includes(c.skill!))grant(u,'대행 [헤르메스]',1)
  if(!r.reuse)return
  if(u.profile===10216&&trait(u,'연계 화상')&&living(b.allies).some(a=>a.profile===11009))
    elemental(b,v,quota(u,'연계 화상',Math.min(10,p(v,'화상')),20),0,u,'연계')
  for(const {key:k} of rules){
    switch(k){
      case 'againBurst':if(r.reuse===1)burst(b,u,v);break
      case 'againBurst2':burst(b,u,v);burst(b,u,v);break
      case 'againBleed':bleed(b,v);break
      case 'againPoint':if(quota(u,'점혈 재사용'))grant(v,'방어 레벨 감소',p(v,'점혈 - 홍루'));break
      case 'againFlame':elemental(b,v,(c.damage??0)*Math.min(.4,p(v,'화상')*.02),0,u,'재사용');break
      case 'againSloth30':case 'againSloth20':elemental(b,v,(c.damage??0)*Number(k.slice(-2))/100,2,u,'재사용');break
      case 'againHeal2':case 'againHeal3':case 'againHeal4':heal(u,u.max*Math.min(5,p(u,'맥동'))*Number(k.at(-1))/100);break
      case 'againTremor':grant(v,'진동',2*r.reuse,false,false,u);break
      case 'againTremorBurst':if(r.reuse===2)burst(b,u,v);break
      case 'againCollapse':if(!v.state.now['진동']?.forms?.length)changeTremor(v,'붕괴');break
      case 'againPierce':hurt(b,v,Math.floor((c.damage??0)*Math.min(8,p(v,'쐐기 - 돈키호테'))*.06*(v.resist[1]??1)),u,'쐐기');break
      case 'againBleedCount':grant(v,'출혈',1,true,false,u);break
      case 'againWeak':case 'againWeakNext':if(quota(u,'재사용 내성')){
        if(k==='againWeak')grant(v,'나태 내성 약화',1)
        grant(v,'나태 내성 약화',1,false,true)
      }break
      case 'againRecovery':heal(u,7);break
      case 'lastLight':if(r.reuse===4){burst(b,u,v);burst(b,u,v)}break
    }
  }
}
// 재사용 판정은 광역 대상 수와 무관하게 코인 한 개당 한 번만 실행한다.
export function shouldRepeat(b:Battle,c:Context,r:Roll,rules:Effect[],critical:boolean,broken:boolean){
  const {user:u,target:v}=c
  for(const {key:k} of rules){
    if(k==='skillKill'&&!v.hp||k==='skillMark'&&!v.hp||k==='skillHead'&&r.head||
      k==='skillSpeedHit'&&u.speed>=v.speed+3||
      k==='skillBleedHead'&&r.head&&p(v,'출혈')>=5)c.repeat=k
  }
  if(!v.hp||!u.hp||r.reuse>=5)return false
  if(!rules.some(({key})=>reuse(b,c,r,key,critical,broken)))return false
  if(rules.some(e=>e.key==='againSmoke'))spend(u,'연기',3)
  return true
}

export function queueRepeat(b:Battle,c:Context,follow:boolean){
  const {user:u,target:v,skill:s,repeat}=c
  if(!repeat||!s||follow||!u.hp||c.ego)return
  const pool=living(u.enemy?b.allies:b.foes).filter(x=>repeat!=='skillMark'||p(x,'버.표'))
  if(!pool.length)return
  const target=v.hp&&pool.includes(v)?v:pool[Math.floor(b.rng()*pool.length)]!
  const move={unit:u,skill:s}
  if(b.predicting)b.shared=true
  b.queue.unshift({target,guard:false,follow:true,...(u.enemy?{foe:move}:{ally:move})})
}
