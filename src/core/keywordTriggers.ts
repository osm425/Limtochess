import type {Context} from './effects'
import {effects} from './data'
import {blocked,living,type Battle,type Fighter} from './fighter'
import {charging} from './conditions'
import {changeTremor,hasForm,hurt,pay,count,grant,offense,passiveValue as value,power as p,side,spend,burst} from './status'
import {quota} from './unique'
import {grantPair} from './passiveEvents'

// Snapshot conditions before a skill spends its resources or modifies the target.
export function startKeywordEvent(b:Battle,c:Context,at:string){
  const {user:u,target:v,skill:s,spent}=c
  if(!s||!u.hp)return
  const basic=u.skills.includes(s)
  if(at==='use'){
    if(p(u,'출혈'))spent.startedBleeding=1
    if(basic&&value(u,'성탄절 침잠')&&!p(v,'침잠')&&s.effects?.some(i=>{
      const r=effects[i]!
      return r.key==='침잠'&&r.to==='target'&&!r.count&&r.amount>0
    })&&quota(u,'성탄절 침잠')){
      spent.doubleSinking=1
      grant(u,'침잠',5,false,false,u,'성탄절 장식된 뿔')
    }
    if(p(v,'파열')>=15&&count(v,'파열')>=3&&u.profile===10111){
      spent.skipRupture=basic&&s!==u.skills[1]?1:2
      if(!basic||s===u.skills[2])c.mods['기본 위력']=(c.mods['기본 위력']??0)+(basic?1:3)
    }
    if(basic&&p(v,'파열')>=15&&count(v,'파열')>=3){
      if(u.profile===10511&&u.sync>=2){
        spent.keepRupture=1
        if(s!==u.skills[2])spent.skipRupture=1
      }
      if(u.profile===10910&&s!==u.skills[2]){
        spent.keepRupture=1
        if(s===u.skills[0])spent.skipRupture=1
      }
      if(u.profile===11011){
        spent.skipRupture=s===u.skills[0]?2:1
        if(s!==u.skills[2])spent.defenseInstead=1
        else spent.lastCoinBonus=u.sync===4?4:2
      }
    }
    if(u.profile===10803&&s.name==='비검'&&u.hp*2<u.max)spent.lowPoise=u.sync===4?3:1
    if(u.profile===11115&&u.sync===4&&/배떼지를|즉결처형/.test(s.name)&&p(u,'중지 - 원한 문신 [큰 누님]'))spent.tattoo=1
  }
  if(at==='attack'&&u.profile===10510&&s.name==='지식 전소'){
    grant(u,'탐구한 지식',Math.floor(spend(u,'지식 단련',99)/(u.sync===4?1:2)))
  }
  if(at==='kill'&&value(u,'중지 가족 처치')&&s.name.startsWith('가족을 위해 희생하는')&&v!==u&&v.enemy===u.enemy&&v.tags.includes('중지'))
    grant(u,v.profile===10814?'가족의 복수':'질투 피해량 증가',1,false,true,u,'딸램… 고맙다.')
  if(at==='after'&&u.profile===10510&&s.name==='지식 전소'&&p(u,'탐구한 지식')>=4)
    spend(u,'탐구한 지식',p(u,'탐구한 지식')-(v.hp?1:3))
  if(at==='after'&&u.profile===10211&&s.name.includes('열화침식')){
    u.state.round.overheatedDeath=1
    hurt(b,u,u.hp+p(u,'보호막'),u,s.name)
    if(u.hp)delete u.state.round.overheatedDeath
  }
  if(at==='after'&&value(u,'흑수 존명')&&s.name==='흑수들이여 답하라'&&quota(u,'흑수 존명')){
    if(b.predicting){b.shared=true;return}
    const mate=living(side(b,u)).filter(x=>x!==u&&x.tags.includes('흑수')&&!blocked(x,b.turn)&&x.stagger<b.turn)
      .sort((a,z)=>p(a,'몰아침')-p(z,'몰아침'))[0]
    const follow=u.extra?.['군주의 길을 열겠다']
    const alone=Object.values(u.extra??{}).find(x=>x.name.startsWith('혈혈단신'))
    if(mate&&follow&&mate.skills.length){
      grant(mate,'몰아침',1,false,false,u)
      u.state.round.command=mate.owner+1
      b.queue.unshift({ally:{unit:mate,skill:mate.skills.at(-1)!},target:v,guard:false,follow:true},
        {ally:{unit:u,skill:follow},target:v,guard:false,follow:true})
    }else if(alone)b.queue.unshift({ally:{unit:u,skill:alone},target:v,guard:false,follow:true})
  }
  if(at==='after'&&s.name==='군주의 길을 열겠다'&&u.state.round.command){
    const mate=living(side(b,u)).find(x=>x.owner+1===u.state.round.command)
    delete u.state.round.command
    if(mate&&mate.stagger<b.turn){
      grant(u,'흑수환염[黑獣丸染]',1)
      for(const k of ['침잠','화상'])if(value(mate,'존명 '+k))u.state.limit['존명 '+k]=1
    }
  }
  if(at==='after'&&u.profile===11217){
    if(b.predicting)b.shared=true
    if(s.name==='매듭 짓기'&&v!==u&&u.enemy===v.enemy){
      for(const x of side(b,u))delete x.state.now['이어진 실']
      grant(v,'이어진 실',1,false,false,u)
      if(p(u,'욕망의 붉은 실'))grant(v,'충전',6,true,false,u,s.name)
    }
    if(s.name==='찬란하게 엉킨 실'){
      const linked=living(side(b,u)).find(x=>x!==u&&p(x,'이어진 실'))
      if(linked)grant(linked,'충전',pay(u,'맥동',15,true),true,false,u,s.name)
    }
  }
  if(at==='clash'&&basic&&value(u,'공격 우위 파열')&&c.incoming&&
      u.level+s.mod+offense(u)>v.level+c.incoming.mod+offense(v)){
    spent.ruptureAdvantage=1
    c.mods['합 위력']=(c.mods['합 위력']??0)+1
  }
  if(at==='attack'&&u.profile===11115&&/배떼지를|칼빵|즉결처형/.test(s.name))
    grant(u,'화상',s.coins.length,false,false,u,s.name)
}

export function poiseBonus(b:Battle,c:Context,asCount:boolean){
  const u=c.user
  let n=0
  if(value(u,'검계 추모')){
    const fallen=side(b,u).filter(x=>x!==u&&!x.hp&&x.tags.includes('검계')).length
    n+=fallen>=5?2:fallen>=3?1:0
  }
  if(!asCount){
    if(value(u,'지령 대상 적중')&&p(u,'지령의 가호')===9&&c.skill&&u.skills.includes(c.skill))n++
    n+=c.spent.lowPoise??0
  }
  return n
}

export function afterSkillGrant(b:Battle,c:Context,d:Fighter,key:string,asCount:boolean,next:boolean){
  const {user:u,skill:s}=c
  if(key==='출혈'&&!asCount&&d.enemy!==u.enemy&&u.state.limit.barber===b.turn&&quota(u,'이발사 출혈',1,3))
    grant(d,key,1,true,next,u,'돈키호테류 경혈 8식 가위')
  if(key!=='호흡'||!s)return
  if(asCount){
    for(const a of living(side(b,u)))if(a!==u&&value(a,'동료 호흡 횟수')&&b.rng()<.5)
      grant(a,key,1,true,false,a,'살수')
  }else if(u===d){
    const share=value(u,'동료 호흡 나눔')
    if(share&&quota(u,'동료 호흡 나눔',1,share)){
      const ally=living(side(b,u)).sort((a,z)=>p(a,key)-p(z,key))[0]
      if(ally)grant(ally,key,1,false,false,u,'함께 쉬는 숨')
    }
    const limit=value(u,'시노유미 호흡'),l=u.state.limit
    if(limit&&u.skills.includes(s)&&p(u,'화살 - 시')===4&&(l.yumi??0)<limit){
      l.yumi=(l.yumi??0)+1
      grant(u,key,1,true,false,u,'시노유미')
    }
  }
}

export function finishKeywordEvent(b:Battle,c:Context,at:string,coin:number){
  const {user:u,target:v,skill:s}=c
  if(!s||!u.hp)return
  if(at==='win'&&u.profile===10415&&u.skills.includes(s)&&side(b,u).some(x=>!x.hp&&x.passives.some(a=>a.name==='재회[再会] - 엄지'))&&quota(u,'엄지 재회',1,2)){
    grant(v,'진동',2,false,false,u);burst(b,u,v);spend(v,'진동',1,true)
  }
  if(at!=='hit'||c.dry)return
  if(value(u,'지령 대상 적중')&&u.skills.includes(s)&&p(v,'지령 대상')&&
    quota(u,'지령 대상 적중',1,1+Math.min(2,Math.floor(p(u,'지령의 가호')/3)))){
    grant(u,'호흡',1,false,false,u,'수행자의 검')
    grant(v,'침잠',1,false,false,u,'수행자의 검')
  }
  if(u.profile===11016&&u!==v&&v.enemy===u.enemy&&coin===1){
    if(s.name.startsWith('라 퓔시옹')&&v.sp===45&&quota(u,'퓔시옹 충전',1,2)||s.name.startsWith('라페티')&&v.skills.some(charging))
      grant(v,'충전',4,true,false,u,s.name)
  }
  if(c.spent.colorCoin&&coin===3&&u.sync===4&&v.hp){
    const color=p(v,'찢긴 색채 [루주]')+p(v,'찢긴 색채 [블뢰]')
    const amount=Math.min(3,Math.floor(color/3))
    if(amount)grant(v,b.rng()<.5?'출혈':'침잠',amount,false,false,u,s.name)
  }
  if(u.profile===10115&&s.name==='Furioso-Replica'){
    if(b.rng()<.5)grant(v,'침잠',1,false,false,u,s.name)
    else grant(u,'호흡',1,false,false,u,s.name)
  }
  if(u.profile===10216&&(s.name==='정오의 해체'||s.name==='사출-정오')){
    grant(v,b.rng()<.5?'진동':'화상',1,false,false,u,s.name)
    if(!hasForm(v,'작열')&&!c.spent['ignite:'+v.key]&&p(v,'진동')){
      c.spent['ignite:'+v.key]=1
      changeTremor(v,'작열')
    }
  }
  if(s.name==='정오의 해체'&&u.profile===10216){
    for(const a of living(side(b,u))){
      if(value(a,'정오 연계')!==coin||!quota(a,'정오 연계'))continue
      grantPair(v,'화상',2,2,u)
      grant(v,'진동',2,false,false,u,'새벽에 등을 맞대고')
      grant(v,coin===1?'쐐기 - 돈키호테':'쐐기 - 싱클레어',1,false,false,u)
      for(const x of living(side(b,u)))if(value(x,'새벽의 유대'))grant(x,'새벽의 유대',1)
    }
  }
}
