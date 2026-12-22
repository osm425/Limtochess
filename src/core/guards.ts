import {effects} from './data'
import {blocked,living,type Action,type Battle,type Fighter} from './fighter'
import {grant,passiveValue,power,spend} from './status'

// 전투 시작 효과, 속성 자원과 실제 수비가 같은 슬롯의 스킬을 참조한다.
// guards 순서는 동기화 IV의 구성 순서에 맞춰 변환한다.
export function selectDefense(b:Battle,q:Action){
  const u=q.ally?.unit
  if(!u||!q.guard||q.defense)return
  const choices=u.guards
  q.defense=u.guard
  if(!choices?.[1]||choices[0]!==u.guard)return
  const p=(key:string)=>power(u,key)
  const envy=b.resonance?.[6]??0
  const first=!b.queue.slice(0,b.queue.indexOf(q)).some(x=>x.ally?.unit===u&&!x.follow)
  const used=b.queue.filter(x=>x!==q&&x.ally?.unit===u&&x.defense&&x.defense!==u.guard).length
  let index=0
  switch(u.profile){
    case 10213:if(!p('화살 - 시')||b.queue.some(x=>x.ally?.unit===u&&x.ally.skill.name.startsWith('섬궁')))index=1;break
    case 10215:if(p('구속 해제 - 창작 몰입'))index=1;break
    case 10216:if(u.sync>=3&&!used&&p('불꽃나비의 관')>=30&&!p('과열된 관'))index=1;break
    case 10306:case 10814:if(u.sync===4&&envy>=6&&used<2)index=1;break
    case 10310:if(first&&p('경혈')>=15&&b.allies.some(x=>x.profile===10911))index=1;break
    case 10314:if(p('개화 E.G.O::대행')||p('당연한 믿음')||p('해금 - I')||p('해금 - II')||p('해금 - III'))index=1;break
    case 10611:case 10711:if(!p('탄환'))index=1;break
    case 10617:if(u.sync===4&&p('경청의 시간')&&!u.state.limit.replay&&!used)index=2;break
    case 10710:if(u.sync>=3&&!used&&p('듀라한')&&u.sp>=15)index=1;break
    case 10816:if(p('탈의실'))index=1;break
    case 10902:if(p('호흡')>=5&&passiveValue(u,'쾌청 베기 반격'))index=1;break
    case 10910:case 11011:if(!used&&p('딜리버리 캐리어 - '+u.name)>=15)index=1;break
    case 10913:if(u.sp<0)index=1;break
    case 10915:if(u.sync>=3&&!p('레플렉시옹')&&q.foe&&Object.keys(q.foe.unit.state.now).filter(k=>/화상|출혈|파열|진동|침잠|취약|마비|속박|감소|약화|저주|못/.test(k)).length>=3)index=1;break
    case 11012:if(u.sync===4&&used<2)index=envy>=6?2:envy>=4?1:0;break
    case 11015:if(p('호흡')>=25)index=1;break
    case 11016:if(p('고귀한 품격'))index=2;break
    case 11216:if(u.sync>=3&&!used&&p('새벽불')>=30)q.defense=u.extra?.['새벽녘 (반격)']??u.guard;return
  }
  q.defense=choices[index]??u.guard
}

function coverSkill(u:Fighter){
  switch(u.profile){
    case 10212:return u.guards?.[power(u,'천구성도')>=10?2:1]
    case 10215:return u.guards?.[2]
    case 10613:case 10614:case 10617:case 10716:case 10815:case 11016:case 11116:case 11216:return u.guards?.[1]
    default:return undefined
  }
}

// 원호 전용 수비기는 이미 합이 지정된 슬롯을 덮어쓰지 않는다.
export function assignCover(b:Battle){
  const group=living(b.allies).filter(u=>!blocked(u,b.turn)&&u.stagger<b.turn)
  const lord=group.find(u=>u.profile===10613&&u.live?.some(p=>p.name.startsWith('더러운 피마저')))
  if(lord&&!b.queue.some(q=>q.guard&&q.ally?.unit===lord)&&b.queue.some(q=>q.foe&&!q.ally&&q.target===lord)){
    const candidates=group.filter(x=>x!==lord&&x.tags.includes('흑수')&&
      ![...x.skills,...(x.guards??[])].some(s=>s.effects?.some(i=>effects[i]?.key==='원호 방어')))
    const n=Math.min(2,Math.floor(Math.max(0,...(b.resonance??[]))/3))
    for(const x of candidates.map(x=>({x,r:b.rng()})).sort((a,z)=>power(a.x,'원호 방어')-power(z.x,'원호 방어')||a.r-z.r).slice(0,n))
      grant(x.x,'호위',1)
  }
  for(const q of b.queue){
    if(!q.foe||q.ally||q.target.enemy||!q.target.hp)continue
    for(const u of group){
      if(u===q.target)continue
      const delegated=q.target.profile===10613&&power(u,'호위')?'호위':
        q.target.profile===11016&&power(u,'보좌')?'보좌':undefined
      const skill=delegated?coverSkill(q.target):coverSkill(u)
      if(!skill)continue
      if(!delegated&&u.profile===10716){
        if(q.target.profile!==10916||!power(q.target,'예지안 과열')||!passiveValue(u,'팔레르모 원호')||u.state.round.palermo)continue
        u.state.round.palermo=1
        grant(u,'원호 방어',1)
      }
      if(!spend(u,delegated??'원호 방어'))continue
      q.protectedUnit=q.target
      q.target=u
      q.ally={unit:u,skill}
      q.guard=true
      q.defense=skill
      q.follow=true
      break
    }
  }
}
