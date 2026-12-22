import {adjust,blocked,living,type Battle,type Fighter,type Move} from './fighter'
import type {Context} from './effects'
import {power as p,grant as add,count,passiveValue as value,spend} from './status'
import {observeDamage,grantPoise} from './passiveEvents'
import {heal,quota,uses} from './unique'

const rouge=(u:Fighter)=>u.tags.includes('르루주')
const chargeUser=(u:Fighter)=>u.skills.some(s=>uses(s,['충전','표류 관성','맥동','생체 재료','보존']))
function supportCost(b:Battle,u:Fighter,x:Fighter,n:number){
  const actual=Math.min(x.hp-1,Math.floor(n))
  if(actual<=0)return
  x.hp-=actual;x.state.damage+=actual
  observeDamage(b,x,actual,0,u,'체력 소모')
}

// 자동 전투에서는 아군 지원 스킬의 대상을 편성 순서와 체력 비율로 결정한다.
function mistPoise(x:Fighter,n:number){
  grantPoise(x,n,n)
}
export function formationSupport(b:Battle){
  const actors=living(b.allies)
  for(const x of actors)if(value(x,'사랑 축적')){
    delete x.state.now['마법소녀 등장!'];delete x.state.now['역변-리버스드']
    add(x,x.sp<0?'역변-리버스드':'마법소녀 등장!',1)
  }
  for(const u of actors){
    if(p(u,'네뷸라이저 α')){
      for(const x of actors)mistPoise(x,1)
      const total=(u.state.limit.mist??0)+actors.length
      u.state.limit.mist=total%10
      add(u,'네뷸라이저 α',Math.floor(total/10))
    }
    const beta=p(u,'네뷸라이저 β')
    if(beta&&(b.resonance?.[5]??0)>=3){
      const pool=actors.filter(x=>x!==u).map(x=>({x,priority:Number(x.skills.some(s=>uses(s,['호흡']))),tie:b.rng()}))
      pool.sort((a,z)=>z.priority-a.priority||p(a.x,'호흡')-p(z.x,'호흡')||a.tie-z.tie)
      mistPoise(u,3)
      for(const {x} of pool.slice(0,beta))mistPoise(x,3)
    }
  }
  for(const q of b.queue.slice()){
    if(!q.ally||q.guard||q.cast||q.follow)continue
    const {unit:u,skill:s}=q.ally
    const idx=u.skills.indexOf(s)
    const group=actors.filter(x=>x!==u)
    if(u.tags.includes('르누아르')&&idx>=0){
      const judge=group.find(a=>value(a,'르누아르 심판')&&a.extra?.['심판!']&&!blocked(a,b.turn))
      const victim=q.foe?.unit??q.target
      if(judge&&victim.enemy&&quota(judge,'르누아르 심판')){
        b.queue.splice(b.queue.indexOf(q),0,{ally:{unit:judge,skill:judge.extra!['심판!']!},guard:false,follow:true,target:victim})
      }
    }
    if(q.personalFirst&&value(u,'히스클리프 장부')&&p(u,'원한 문신')>=15&&u.extra?.['전원, 처형이다!!'])
      q.ally={unit:u,skill:u.extra['전원, 처형이다!!']}
    if(q.personalFirst&&value(u,'산초 강화')&&p(u,'경혈')>=15){
      const ready=idx===2||idx===0&&b.allies.some(x=>x.label.includes('라만차랜드 신부'))||idx===1&&b.allies.some(x=>x.label.includes('라만차랜드 이발사'))
      const skill=u.extra?.[['아류 산초 경혈 6식 - 채찍','아류 산초 경혈 8식 - 갈라지도록','산초류 경혈 오의 - 라 샹그레'][idx]!]
      if(ready&&skill)q.ally={unit:u,skill}
    }
    if(u.profile===10917&&(idx===1||idx===2)&&quota(u,'가위 배분'+idx)){
      const first=group.find(chargeUser)??group[0]
      const low=group.slice().sort((x,y)=>x.hp/x.max-y.hp/y.max)[0]
      for(const a of new Set([u,first,low])){
        if(!a)continue
        if(idx===2)add(a,'두 가위',1)
        else add(a,'공격 레벨 증가',chargeUser(a)?3:2)
        add(a,'보호막',Math.max(1,Math.floor(u.max*(idx===2||chargeUser(a)?.1:.05))))
      }
    }
    if(u.profile===11016&&value(u,'아군 체력 보존')){
      if(idx===2||s.name.startsWith('라 카스트라')){
        const assistant=group.filter(x=>rouge(x)&&!blocked(x,b.turn)).sort((a,z)=>z.hp-a.hp)[0]
        if(assistant&&quota(u,'보좌'))add(assistant,'보좌',1)
      }
      if(idx===2){
        const allies=group.filter(x=>rouge(x)?x.hp>=2:x.hp>=x.max/2).sort((x,y)=>Number(rouge(y))-Number(rouge(x))||y.hp-x.hp)
        for(const x of allies.slice(0,2)){
          supportCost(b,u,x,x.max*(rouge(x)?.25:.15))
          add(x,'공격 레벨 증가',3)
          if(rouge(x))add(x,'공격 위력 증가',1)
        }
      }else if(s.name.startsWith('라 카스트라'))for(const x of group.filter(rouge)){
        supportCost(b,u,x,x.hp*.5);add(x,'폭주',3)
      }
    }
    if(u.profile===10415){
      const target=q.foe?.unit??q.target
      const extra=u.extra?.['필연쇄[必然殺]']
      if(extra&&p(target,'잔영')&&idx>=0&&quota(u,'필연쇄')){
        b.queue.splice(b.queue.indexOf(q),0,{ally:{unit:u,skill:extra},guard:false,follow:true,target})
      }
    }
  }
}

export function beforeUse(b:Battle,c:Context){
  const {user:u,skill:s}=c
  if(!s)return
  const idx=u.skills.indexOf(s)
  if(!value(u,'기본 스킬 체력 보존'))return
  const need=u.profile===10717?[5,10,0][idx]:u.profile===10816?[0,10,15][idx]:0
  if(!need)return
  const missing=Math.max(0,need-count(u,'맥동'))
  if(!missing)return
  supportCost(b,u,u,u.max*missing*(u.profile===10717?.02:.03))
  add(u,'맥동',Math.max(0,need-count(u,'맥동')),true)
}

export function afterAttack(b:Battle,m:Move,c:Context,follow:boolean){
  const {unit:u,skill:s}=m
  if(u.enemy||!u.hp)return
  const v=c.target
  const idx=u.skills.indexOf(s)
  if(s.name==='황홀한 종말')spend(u,'꽃잎',30)
  if(u.profile===11016&&s.name.startsWith('라 카스트라'))spend(u,'끊임없는 허기',150)
  if(!follow&&u.profile===10917&&idx===0){
    const a=living(b.allies).filter(x=>x!==u).sort((x,y)=>Number(chargeUser(y))-Number(chargeUser(x))||x.hp/x.max-y.hp/y.max)[0]
    if(a){
      add(a,'충전',u.sync===1?3:4,true);add(a,'공격 레벨 증가',1)
      if(quota(u,'르투슈',1,u.sync===4?2:1)){
        add(a,'보호막',Math.max(1,Math.floor(u.max*(u.sync===4?.1:.05))));add(a,'두 가위',1)
        if(chargeUser(a))add(a,'공격 위력 증가',u.sync===4?2:1)
      }
    }
  }
  if(!follow&&u.profile===11016&&(idx===0||idx===1)){
    const a=living(b.allies).filter(x=>x!==u).sort((x,y)=>Number(rouge(y))-Number(rouge(x))||(idx?-1:1)*(x.hp/x.max-y.hp/y.max))[0]
    if(a&&idx===0&&quota(u,'라 퓔시옹',1,2)){
      const rate=Math.min(15,10+p(u,'맥동'))
      if(rouge(a)){supportCost(b,u,a,a.max*.2);add(a,'최종 위력 증가',2)}
      else{
        const prior=a.hp;heal(a,a.max*rate/100)
        if(value(u,'회복 허기'))add(u,'끊임없는 허기',a.hp-prior)
      }
      if(a.sp>=45)add(a,'충전',4,true)
      else adjust(a,rate)
    }else if(a&&idx===1){
      add(a,'합 위력 증가',1);add(a,'절박한 허기',1)
      if(chargeUser(a))add(a,'충전',4,true)
      if(rouge(a)){supportCost(b,u,a,a.max*.1);add(a,'공격 레벨 증가',2)}
    }
  }
  if(u.state.limit.initialAmmo&&p(u,'탄환')<Math.ceil(u.state.limit.initialAmmo/2)){
    for(const a of living(b.allies)){
      const cap=value(a,'탄환 상납')
      if(!cap||a.state.limit.donated||b.allies.find(x=>x.hp&&x.state.limit.initialAmmo)!==u)continue
      const used=spend(a,'작열 추진탄',Math.min(cap,c.spent['탄환']??0))
      if(used){
        a.state.limit.donated=1;add(u,'탄환',used)
        add(a,'피해량 증가',quota(a,'추진탄 소모',used,3),false,true)
      }
    }
  }
  const foes=living(b.foes)
  if(!foes.length)return
  for(const a of living(b.allies)){
    if(blocked(a,b.turn))continue
    let target=v,extra
    const broken=c.newBreaks?.filter(x=>x.hp&&x.enemy).sort((x,y)=>x.hp-y.hp)[0]
    const dawn=a!==u&&u.tags.includes('새벽 사무소')&&v.enemy&&v.hp&&c.landed
    if(!follow&&a===u&&p(u,'봉인된 검')&&u.extra?.['포장을 뜯어볼까']&&
      (value(u,'검 첫 해제')&&u.hp<u.max*.8||value(u,'검 봉인 해제')&&!p(u,'달아오르는 재미'))){
      extra=u.extra['포장을 뜯어볼까'];target=v.hp?v:foes[0]!
    }else if(!follow&&a===u&&value(u,'승기 연계')&&p(u,'승기')>=25&&quota(u,'쐐기 대형 전개')){
      extra=u.extra?.['쐐기 대형 전개'];target=v.hp?v:foes[0]!
    }else if(!follow&&a!==u&&broken&&value(a,'동료 흐트러짐 지원')&&quota(a,'제.지')){
      extra=a.skills[0];target=broken
    }else if(!follow&&v.enemy&&v.hp&&a.profile===10812&&s.name.startsWith('흑풍마각월참')&&value(u,'적춘 원호')&&quota(u,'적춘 원호')){
      extra=a.skills[2]
    }else if(!follow&&v.enemy&&v.hp&&u.profile===10916&&idx>=0&&c.landed&&p(u,'예지안')&&value(a,'팔레르모 원호')&&quota(a,'팔레르모 원호')){
      extra=a.skills[0]
    }else if(!follow&&dawn&&value(a,'연계 화상')&&(broken&&idx>=0||['새벽을 가르는 검','새벽녘','낙인','타오르는 일격'].includes(s.name))&&quota(a,'새벽 지원'+u.key)){
      extra=a.extra?.['연계'];target=broken??v
    }else if(!follow&&dawn&&value(a,'여명의 지원')&&(broken&&idx>=0||['사출','사출-정오','정오의 해체','낙인','타오르는 일격'].includes(s.name))&&quota(a,'새벽 지원'+u.key)){
      extra=a.skills[0];target=broken??v
    }else if(!follow&&a!==u&&v.hp&&v.enemy&&c.landed&&value(a,'홍원 지원')&&quota(a,'홍원 지원')){
      extra=a.skills[0]
    }else if(!follow&&v.enemy&&v.hp&&value(a,'메르체 상한')&&a.extra?.['메르체']&&
      (a===u&&idx>=1&&c.landed&&(v.hp<=v.max*.2||p(v,'치명적인 상처')||idx===2&&v.stagger>=b.turn)||
      idx>=0&&v.hp<=v.max*.2&&value(a,'메르체 지원')&&quota(a,'메르체 지원'))&&quota(a,'메르체',1,2)){
      extra=a.extra['메르체']
    }else if(a===u&&p(a,'꽃잎')>=30&&value(a,'황홀한 종말 발동')&&s.name!=='황홀한 종말'){
      extra=a.extra?.['황홀한 종말']
      target=foes.slice().sort((x,y)=>p(y,'잔향')-p(x,'잔향'))[0]!
    }else if(a===u&&value(a,'더블니들')&&p(a,'바늘이')>=3&&!follow){
      extra=a.extra?.['옆선 바깥에 박음선 두 줄 보이면 더블니들. 탈락!']
      target=foes[Math.floor(b.rng()*foes.length)]!
    }else if(!follow&&v.hp&&v.enemy&&a.profile===10414&&p(a,'탄환 - 고독')&&(v.sp< -40||v.stagger>=b.turn)&&quota(a,'탕. 탕.')){
      extra=a.skills[0]
    }else if(!follow&&v.hp&&v.enemy&&a!==u&&a.profile===10917&&p(u,'두 가위')&&quota(a,'패턴 따기')){
      extra=a.extra?.[p(v,'마름질 표식')>=2?'오려내기':'패턴 따기']
    }
    if(extra){
      if(b.predicting)b.shared=true
      b.queue.unshift({ally:{unit:a,skill:extra},target,guard:false,follow:true})
    }
  }
}
