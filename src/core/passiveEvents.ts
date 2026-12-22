import type {Context} from './effects'
import {adjust,living,type Fighter,type Battle} from './fighter'
import {burst,grant,power as p,count,spend,pay,passiveValue as value,elemental,side,changeBlood} from './status'
import {quota,heal,uses} from './unique'
import {vulnerable} from './conditions'

const debuffs=(u:Fighter)=>Object.keys(u.state.now).filter(k=>/화상|출혈|침잠|파열|진동|약화|감소|속박|마비|취약|저주|못/.test(k)).length
export function grantPair(u:Fighter,key:string,pow:number,cnt:number,source?:Fighter){
  const first=!count(u,key)
  grant(u,key,pow,false,false,source)
  // 새 위력에 자동으로 붙은 횟수 1만 제거하고 패시브 보너스는 유지한다.
  if(cnt&&first&&pow&&u.state.now[key])u.state.now[key].count--
  grant(u,key,cnt,true,false,source)
}
export const grantPoise=(u:Fighter,pow:number,cnt:number)=>grantPair(u,'호흡',pow,cnt)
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
    case '호령 전파':{
      if(!quota(u,'호령 전파'))break
      if(b.predicting)b.shared=true
      const mates=living(side(b,u)).filter(x=>x!==u)
      for(const x of mates)grant(x,'호령',1,false,true,u)
      const bonus=value(u,'호령 공격 레벨')
      if(mates.length&&bonus){
        if(!r.commandBoost)grant(u,'공격 레벨 증가',bonus)
        grant(u,'공격 레벨 증가',bonus,false,true)
        l.commandBoost=b.turn+1
      }
      break
    }
    case '포박 개시':case '포박 추가':case '포박 [홍루]':
      if(k==='포박 [홍루]'||!!p(v,'포박 [홍루]')===(k==='포박 추가'))grant(v,'포박 [홍루]',1,false,false,u)
      if(p(v,'포박 [홍루]')&&!p(u,'압송 채비'))grant(u,'압송 채비',1)
      break
    case '압송 준비':
      if(living(b.foes).some(x=>p(x,'포박 [홍루]'))){
        if(!p(u,'압송 채비'))grant(u,'압송 채비',1)
      }else delete u.state.now['압송 채비']
      break
    case '색채 무작위':grant(v,b.rng()<.5?'찢긴 색채 [블뢰]':'찢긴 색채 [루주]',1,false,false,u);break
    case '블뢰 추가':grant(v,'찢긴 색채 [블뢰]',p(v,'찢긴 색채 [블뢰]')?1:2,false,false,u);break
    case '야수파 색채':{
      let painted=false
      for(const x of living(b.foes)){
        const layers=Math.min(p(x,'찢긴 색채 [루주]'),p(x,'찢긴 색채 [블뢰]'))
        if(layers&&p(x,'과감한 터치')){
          grant(x,'강렬한 색채',1+Math.min(3,Math.floor(layers/3)),false,true,u)
          painted=true
        }
      }
      if(painted)l.painted=(l.painted??0)+1
      if(l.painted===3&&!l.mask){l.mask=1;grant(u,'야수파 - 마스크 드 루',1)}
      break
    }
    case '단지의 저주':case '단지의 자멸':{
      const death=k==='단지의 자멸'
      if(death&&!r.selfDeath)break
      for(const x of living(b.allies)){
        grant(x,'중독',Math.min(5,b.turn)*(death?5:1),false,death,u)
        if(death)grant(x,'파열',2,true,true,u)
      }
      break
    }
    case '우제트의 눈 활성':
      if(living(b.foes).some(x=>p(x,'창백한 소음')||p(x,'소음 공황')))grant(u,'우제트의 눈 [선봉]',1)
      break
    case '점혈 예약':{
      const last=b.foes[(r.lastBasic??0)-1]
      if(last?.hp)grant(last,'점혈 - 홍루',1,false,true,u)
      break
    }
    case '가주 후보 지원':{
      const partner=living(b.allies).find(x=>x.profile===10812)
      if(partner)grant(partner,'공격 위력 증가',p(partner,'호흡')>=10?2:1)
      break
    }
    case '파시아 해방':
      if(p(u,'작품명: 파시아')&&spend(u,'아이언 메이든')){grant(u,'구속 해제 - 창작 몰입',1);recover(u)}
      break
    case '경혈 갑주 회복':
      for(const x of living(side(b,u)))if(x.tags.includes('라만차랜드')&&p(x,'경혈 갑주')>=5){
        grant(x,'연기 집중',1)
        if(!x.state.limit.armorSaved&&x.stagger>=b.turn){
          x.state.limit.armorSaved=1;recover(x);spend(x,'경혈 갑주',5)
        }
      }
      break
    case '듀라한 준비':
      if(!l.ridden&&side(b,u).filter(x=>!x.hp).length>=3){l.ridden=1;grant(u,'듀라한',1,false,true)}
      break
    case '탁주 각성':
      if(!p(u,'정신 각성[취기]')&&p(u,'한 모금(眞)')>=8){
        spend(u,'한 모금(眞)',8);grant(u,'정신 각성[취기]',1)
      }
      break
    case '짝패 준비':{
      if(!u.state.now['광【光】'])u.state.now['광【光】']={power:0,count:3}
      const sin=b.queue.find(q=>q.ally?.unit===u&&q.personalFirst)?.ally?.skill.sin
      const card=l.card??sin??0
      for(const [i,key] of [[0,'짝패 - 송학'],[2,'짝패 - 억새'],[4,'짝패 - 청벚꽃']] as const){
        delete u.state.now[key];if(i===card)grant(u,key,1)
      }
      l.card=card
      break
    }
    case '스튜던트 지도':{
      const students=living(side(b,u)).filter(x=>x.label.includes('스튜던트'))
      grant(u,'경의',students.length)
      const group=students.filter(x=>x.tags.includes('약지')).map(x=>({x,priority:Number(x.label.includes('야수파'))+b.rng()})).sort((a,z)=>z.priority-a.priority)
      for(const {x} of group.slice(0,2))grant(x,b.rng()<.5?'공격 레벨 증가':'방어 레벨 증가',Math.min(2,students.length))
      break
    }
    case '약지 강화':if(u.tags.includes('약지'))grant(u,b.rng()<.5?'공격 레벨 증가':'방어 레벨 증가',1);break
    case '회피 유흥':if(b.rng()<.05*(b.resonance?.[4]??0))u.state.staggerDamage=Math.max(0,u.state.staggerDamage-(c.spent.evade??0));break
    case '딜리버리 보호막':if(u.speed>=6||p(u,'신속'))grant(u,'보호막',Math.floor(u.max*Math.min(20,p(u,'딜리버리 캐리어 - 싱클레어'))/100));break
    case '탄환 재보급':{
      const max=l.initialAmmo??0
      if(!l.refilled&&p(u,'탄환')<max/2){grant(u,'탄환',Math.min(5,Math.ceil(max/2)));l.refilled=1}
      break
    }
    case '에고 장비 공명':{
      const gear=living(side(b,u)).filter(x=>x.tags.includes('E.G.O 장비')||x.label.includes('E.G.O'))
      if(gear.length>=3)for(const x of new Set([u,...gear]))grant(x,'공격 레벨 증가',1)
      break
    }
    case '결투 고조 발동':
      if(v.hp)grant(v,'결투 고조',c.won===undefined?1:2,false,false,u)
      else if(p(v,'결투 고조'))grant(u,'완성되어가는 교본',1)
      break
    case '결투 회복':adjust(u,quota(u,k,p(v,'결투 고조'),5));break
    case '외형 사망':{
      const pool=living(u.enemy?b.allies:b.foes)
      const enemy=pool.find(x=>x.key===u.state.lastAttacker)??pool.sort((x,y)=>count(x,'파열')-count(y,'파열'))[0]
      if(enemy){
        grantPair(enemy,'파열',n*(p(u,'미끼 요정')?2:1),n-2,u)
      }
      for(const i of indexes.slice().sort((a,z)=>b.energy[a]!-b.energy[z]!).slice(0,4))b.energy[i]!+=2
      break
    }
    case '내면의 열혈':case '자멸 위로':{
      const hot=k==='내면의 열혈'
      const limit=hot&&value(u,'열혈 추가 대상')&&(b.resonance?.[0]??0)>=4?2:1
      const amount=hot?Math.min(10,5+Math.max(0,...b.resonance??[])):Math.max(0,Math.floor((10-p(u,'닳아버린 마음'))/n))
      const team=living(side(b,u)).filter(x=>x!==u&&x.panicTurn!==b.turn&&!x.state.round.corroded).sort((x,y)=>x.sp-y.sp)
      for(const a of team.slice(0,limit))adjust(a,amount+(hot&&a.skills.some(s=>uses(s,['화상']))?5:0))
      break
    }
    case '가면 해제':
      if(u.stagger>=b.turn&&spend(u,'상처를 가린 가면')){recover(u);grant(u,'이글거리는 상처',1)}
      break
    case '헤르메스 잔여':{
      const total=c.redCoins?.size??0
      if(c.skill&&u.skills.includes(c.skill))grant(u,'대행 [헤르메스]',total)
      if(c.skill?.name==='Furioso-Replica'&&value(u,'레플리카 이월'))grant(u,'대행 [헤르메스]',Math.floor(total/2),false,true)
      break
    }
    case '시지프 충전':grant(d,'충전',d.tags.includes('시지프')?2:1,true);break
    case '약점 호흡':
      if(c.skill&&((v.resist[c.skill.type]??1)>1||(v.sins[c.skill.sin]??1)>1))grant(u,'호흡',quota(u,k,p(v,'파열'),20))
      break
    case '앙갚음 지정':{
      const pool=living(u.enemy?b.allies:b.foes)
      const first=pool.sort((x,y)=>(y.state.round.skillDamage??0)-(x.state.round.skillDamage??0))[0]
      if(first?.state.round.skillDamage)grant(first,'앙갚음 대상',1,false,true)
      break
    }
    case '혈찬 사냥':changeBlood(b,quota(u,k,Math.floor(v.max/10),100));break
    case '지령 단계':{
      const level=Math.floor(p(u,'지령의 가호')/3)
      if(level>(l.unlocked??0)){
        if(!l.unlocked)adjust(u,-15)
        for(const key of ['해금 - I','해금 - II','해금 - III'])delete u.state.now[key]
        grant(u,'해금 - '+'I'.repeat(level),1);l.unlocked=level
      }
      break
    }
    case '코트 보호막':grant(u,'보호막',Math.floor(u.max*(p(u,'르누아르 개버딘 원단 코트')+p(u,'아르뮈르 에비이예'))/500));break
    case '망치 집념':{
      const debuff=Object.keys(u.state.now).find(s=>/화상|출혈|파열|침잠|진동|취약|감소|마비|속박|약화/.test(s))
      if(debuff)delete u.state.now[debuff]
      grant(u,'광신',1);grant(u,'공격 위력 증가',1);grant(u,'보호',3);break
    }
    case '의리 회복':{
      const mate=living(side(b,u)).filter(x=>x!==u&&x.tags.includes('중지')).sort((x,y)=>x.sp-y.sp)[0]
      if(mate){adjust(u,6);if(n===2)adjust(mate,6)}
      break
    }
    case '검계 본국검술':case '검계 정신력':
      if(k==='검계 정신력'&&!p(u,'도깨비팔'))grant(u,'도깨비팔',1)
      for(const x of living(side(b,u)))if(x!==u&&x.tags.includes('검계')){
        if(k==='검계 정신력')adjust(x,b.resonance?.[5]??0)
        else if(!p(x,'본국검술'))grant(x,'본국검술',1)
      }
      break
    case '재생 앰플':heal(u,.9*u.max);grant(u,'K사 앰플',1);grant(u,'취약',1);l.ampWeak=1;break
    case '엄지 지원':{
      const bonus=1+(r.singleEnemy??0)
      grant(v,'화상',bonus,true,false,u)
      if(u.tags.includes('엄지'))grant(v,'진동',bonus,true,false,u)
      break
    }
    case '화상 추격':grant(v,'화상',count(v,'화상')<5?1:3,count(v,'화상')<5,false,u);break
    case '도박수 이전':
      if(count(u,'진동')>=10){
        c.spent.gamble=pay(u,'진동',count(u,'진동'),true)
        grant(v,'진동',c.spent.gamble,true,false,u,'도박수')
      }
      break
    case '도박수 반동':
      if(!c.spent.gamble&&count(u,'진동')<10){
        grant(u,'진동',n,false,false,u,'도박수')
        burst(b,u,u)
      }
      break
    case '지식 침잠 분배':{
      const total=p(u,'탐구한 지식')
      let potency=0
      for(let i=0;i<total;i++)if(b.rng()<.5)potency++
      grantPair(d,'침잠',potency,total-potency,u)
      break
    }
    case '경멸 전파':
      grant(d,'속박',2,false,true,u)
      for(const key of ['출혈','진동'])grantPair(d,key,2,1,u)
      break
    case '불나방 분배':{
      const enhanced=r.overheatedDeath
      const size=living(u.enemy?b.allies:b.foes).length
      const share=Math.min(enhanced?5:3,Math.floor(p(u,'화상')/size))
      grant(d,'화상',(enhanced?3:2)+share,false,false,u,'불나방')
      if(quota(u,k))for(const i of indexes.slice().sort((a,z)=>b.energy[a]!-b.energy[z]!).slice(0,2))b.energy[i]!+=2
      break
    }
    case '선장 처치 보상':{
      if(b.predicting)b.shared=true
      if(n===4){
        grantPoise(u,4,2)
        grant(u,'과열된 가스 작살',1,false,true)
      }
      const mates=living(side(b,u)).filter(x=>x!==u).sort((a,z)=>a.sp-z.sp).slice(0,2)
      for(const a of mates){
        const crew=a.tags.includes('피쿼드')||a.label.includes('피쿼드')
        adjust(a,crew?12:7)
        if(n===4){
          grant(a,'호흡',4,false,false,u,'피쿼드호의 선장')
          if(crew&&quota(u,k+a.key))grant(a,'관통 위력 증가',1,false,true,u)
        }
      }
      break
    }
    case '이발사 출혈':l.barber=b.turn+1;break
    case '교류 분배':{
      const team=living(side(b,u)).filter(x=>x.owner<u.owner).sort((a,z)=>a.owner-z.owner)
      if(!team.length)break
      const high=p(u,'충전')>=3
      if(!high&&count(u,'충전')>12){
        const other=team.slice().sort((a,z)=>count(a,'충전')-count(z,'충전'))[0]!
        const used=pay(u,'충전',Math.min(8,count(u,'충전')-12),true)
        grant(other,'충전',Math.max(1,n===2?Math.ceil(used/2):Math.floor(used/2)),true,false,u)
      }
      const res=Math.max(b.resonance?.[4]??0,b.resonance?.[6]??0)
      if(res>=n)for(const x of team.slice(0,Math.min(3,res-1)))grant(x,'충전',high&&n===2?4:2,true,true,u)
      break
    }
    case '선장 호흡':case '파흡자환':{
      const pow=k==='선장 호흡'?2:Math.min(3,p(v,'파열'))
      const cnt=k==='선장 호흡'?2:pow===3?Math.min(2,count(v,'파열')):0
      grantPoise(u,pow,cnt);break
    }
    case '지식 피해':grant(u,'타격 피해량 증가',Math.min(n,Math.floor(20*(u.state.damage+(r.shieldLoss??0))/Math.max(1,r.startHp??u.max))),false,true);break
    case '가시 전환':grant(u,'피어나는 가시',Math.floor(spend(u,'출혈',6)/2));break
    case '가시 흡혈':{
      const hp=Math.min(n,Math.floor((c.damage??0)/5)),excess=hp-(u.max-u.hp)
      heal(u,hp)
      if(excess>0&&value(u,'가시 초과 회복')){
        if(b.predicting)b.shared=true
        const mate=living(side(b,u)).filter(x=>x!==u).sort((a,z)=>a.hp/a.max-z.hp/z.max)[0]
        if(mate)heal(mate,excess)
      }
      break
    }
    case '검의 보호':case '검의 공격':{
      const guard=k==='검의 보호'
      const sword=p(u,guard?'지키는 검':'꿰뚫는 검')
      if(sword>=3)grant(u,guard?'보호':'피해량 증가',sword>=5?2:1)
      if(sword>=5)grant(u,guard?'합 위력 증가':'최종 위력 증가',1)
      break
    }
    case '동료 밀랍날개':
      if(u.sp> -45&&side(b,u).filter(x=>x.state.dead===b.turn).length>=2){
        u.sp=Math.max(20,u.sp);recover(u);grant(u,'불안정 E.G.O',1);grant(u,'불안정한 격정',1)
      }
      break
    case '밀랍날개 해제':if(u.sp<=0){delete u.state.now['불안정 E.G.O'];delete u.state.now['불안정한 격정']}break
    case '혈염 화상':
      if(b.rng()<.15*Math.max(0,...b.resonance??[]))grant(v,'화상',quota(u,k,1,4),false,false,u)
      break
    case '혈염 준비':
      if(p(u,'화상'))for(const key of ['혈염 [血炎]','분노 피해량 증가','탐식 피해량 증가'])grant(u,key,1,false,true)
      break
    case '월하청도 전환':grant(u,'월하청도',spend(u,'호흡',Math.min(15,Math.max(0,p(u,'호흡')-25))));break
    case '해결사 신속':grant(u,'신속',1,false,true);if(u.label.includes('해결사'))grant(u,'공격 레벨 증가',1,false,true);break
    case '여러 점':{
      const pool=living(u.enemy?b.allies:b.foes).sort((a,z)=>debuffs(a)-debuffs(z))
      for(const x of pool.slice(0,n))grant(x,['화상','출혈','진동','파열','침잠'][Math.floor(b.rng()*5)]!,2,false,false,u)
      break
    }
    case '밑그림':adjust(u,4+Math.min(4,debuffs(v)));break
    case '정리 지원':
      for(const x of living(side(b,u)).filter(x=>x.tags.includes('W사')).reverse().slice(0,Math.min(5,p(u,'충전'))))grant(x,'합 위력 증가',1,false,true)
      break
    case '쐐기 집결':case '새벽 집결':{
      const office=k==='쐐기 집결'?'쐐기 사무소':'새벽 사무소'
      const members=living(side(b,u)).filter(x=>x.tags.includes(office))
      if(members.length>=2)for(const x of members){delete x.state.now[office];grant(x,office,members.length)}
      break
    }
    case '속도 수비 감소':grant(v,'수비 위력 감소',quota(u,k,Math.max(0,Math.floor((u.speed-v.speed)/n)),2));break
    case '현혹 정신력':if(living(u.enemy?b.allies:b.foes).some(x=>p(x,'현혹')))adjust(u,5);break
    case '제세동':heal(u,Math.min(10,r.attackCharge??0));break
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

export function gainThorns(b:Battle,unit:Fighter){
  for(const x of side(b,unit))if(x!==unit&&x.hp){
    if(value(x,'동료 가시'))grant(x,'피어나는 가시',quota(x,'동료 가시',1,value(x,'동료 가시')))
    if(value(x,'산초 강화'))grant(x,'경혈',2*quota(x,'산초 경혈',1,3))
  }
}
export function infliction(b:Battle,c:Context,v:Fighter,k:string,n:number,asCount:boolean){
  const u=c.user
  if(k==='파열'&&c.spent.scatter)n++
  if(!asCount&&value(u,'색욕 홀짝')&&k===((b.resonance?.[1]??0)%2?'출혈':'침잠'))n++
  if(k==='찢긴 색채 [루주]'&&value(u,'색채 회복')){
    if(p(u,'야수파 - 마스크 드 시앵')&&value(u,'마스크 색채'))n++
    const total=(u.state.limit.rouge??0)+n
    u.state.limit.rouge=total%4
    const recovered=quota(u,'색채 회복',Math.floor(total/4),2)
    if(recovered){
      adjust(u,recovered*5)
      if(u.sp===45&&quota(u,'색채 최대'))grant(u,'타격 피해량 증가',1,false,true)
    }
  }
  if(k==='파열'&&c.replaceRupture)return 0
  if(k==='파열'&&u.profile===10613&&v.hp&&u.enemy!==v.enemy&&p(u,'흑수환염[黑獣丸染]')){
    for(const key of ['침잠','화상'])if(u.state.limit['존명 '+key]&&quota(u,'존명 '+key,1,3))
      grant(v,key,1,false,false,u,'흑수환염')
  }
  if(k==='파열'&&u.profile===10812&&v.enemy&&c.skill&&!c.ego&&living(b.allies).some(a=>value(a,'가주 후보 파열'))&&quota(u,'가주 후보 파열',1,2))
    grant(u,'호흡',3)
  if(v.enemy!==u.enemy&&/화상|침잠|진동|파열|출혈|속박|마비|감소|취약|약화/.test(k)){
    c.spent.debuff=1
    if(!asCount&&c.criticalHit&&u.speed>v.speed&&value(u,'느린 적 약화'))n+=quota(u,'느린 적 약화',1,3)
    if(c.head&&k==='진동'){
      if(count(u,'진동')>=10&&value(u,'앞면 진동'))n++
      if(asCount&&value(u,'앞면 침잠'))grant(v,'침잠',1,true,false,u)
    }
    if(k==='화상'){
      if(value(u,'스티그마 강화')>(asCount?1:0))n+=quota(u,'스티그마',1,6)
      if(c.skill&&u.skills.includes(c.skill)&&value(u,'화상 잔열')&&quota(u,'화상 잔열',1,3)){
        if(p(v,'화상')>=30)grant(v,'화상',1,true,false,u)
        else if(asCount)grant(v,'화상',2,false,false,u)
        else n+=2
      }
    }
    if(!asCount&&['파열','화상'].includes(k)&&value(u,'혈염 부여')&&quota(u,'혈염 부여'))n++
  }
  if(k==='파열'||k==='진동'){
    if(u.state.limit.broken)n-=value(u,'흐트러짐 '+k+' 손실')
    if(k==='파열'){
      if(u.speed>v.speed)n+=value(u,'고속 파열 추가')
      if(!asCount&&vulnerable(c,v))n+=(u.state.round.seven??0)+value(u,'취약 파열 보너스')+(u.tags.includes('세븐')?value(u,'세븐 파열 보너스'):0)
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
  if(k==='침잠'&&v.enemy!==u.enemy){
    if(c.skill&&c.skill.type>=0&&v.mind!=='있음'&&value(u,'정신력 없는 적 침잠'))n+=quota(u,'정신력 없는 적 침잠',1,2)
    if(!asCount&&c.skill&&u.skills.includes(c.skill)){
      n+=Math.min(value(u,'충전 침잠 강화'),Math.floor(p(u,'충전')/2))
      if(c.spent.doubleSinking)n*=2
      if(value(u,'지령 대상 적중')&&p(u,'지령의 가호')===9)n++
    }
  }
  if(k==='파열'&&c.spent.ruptureAdvantage&&v.enemy!==u.enemy)n+=quota(u,'공격 우위 파열',1,2)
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
  if(value(v,'시선 흐트러짐')&&!l.gaze){
    l.gaze=1;grant(v,'보호',4);grant(v,'시선의 경멸',1,false,true)
  }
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
  v.state.round.shieldLoss=(v.state.round.shieldLoss??0)+shield
  if(reason==='출혈'&&hp)gainThorns(b,v)
  if(reason==='파열'&&hp&&u&&u.enemy!==v.enemy&&value(u,'파열 레벨 감소')&&quota(u,'파열 레벨 감소')){
    grant(v,'공격 레벨 감소',1,false,true);grant(v,'방어 레벨 감소',1,false,true)
  }
  if(u&&!reason&&v.enemy!==u.enemy){
    u.state.round.skillDamage=(u.state.round.skillDamage??0)+hp
    for(const x of side(b,v)){
      if(!x.hp||x.profile!==10306&&!x.support?.length)continue
      const ally=x!==v&&value(x,'타격 원한')
      if(ally||value(x,'질투 원한')){
        const step=ally?6:3,r=x.state.round
        r.grudgeHits=(r.grudgeHits??0)+1
        if(r.grudgeHits%step===0)grant(x,ally?'타격 피해량 증가':'질투 피해량 증가',quota(x,'원한 증가',1,ally?2:5),false,true)
      }
    }
  }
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
  if(u.enemy&&!v.enemy)for(const x of living(b.allies)){
    if(value(x,'히스클리프 장부')&&(x===v||v.tags.includes('중지'))&&!c.spent.ledger){
      c.spent.ledger=1;grant(u,'복수 대상',1);grant(x,'앙갚음 장부 [히스클리프]',1)
    }
    if(x!==v&&value(x,'싱클레어 장부')&&quota(x,'장부'+v.key))grant(u,'복수 대상',2+(v.tags.includes('중지')&&x.sync===4?3:0))
    if(c.hitShield&&value(x,'보존 가호'))grant(x,'검은 신의 가호',quota(x,'아군 보호막',v.skills.some(s=>uses(s,['충전','보존','맥동','표류 관성']))?5:2,10))
  }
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
  if(l.undying===b.turn)return Math.min(amount,v.hp-1)
  if((l.bloom??-1)>=b.turn)return Math.min(amount,v.hp-1)
  if(amount<v.hp)return amount
  if(!l.undying&&value(v,'오혈 생존')){
    l.undying=b.turn;grant(v,'오혈',1)
    return v.hp-1
  }
  if(v.tags.includes('르루주')&&!l.savedByRouge&&living(side(b,v)).some(x=>x!==v&&value(x,'품격 구조')&&p(x,'고귀한 품격'))){
    l.savedByRouge=1
    v.state.round.rougeRecovery=Math.ceil(v.max/2)
    return v.hp-1
  }
  if(!l.undying&&(value(v,'치명상 생존')||value(v,'불굴 생존'))){
    l.undying=b.turn
    if(value(v,'불굴 생존')){l.steel=1;return 0}
    return v.hp-1
  }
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
const observed=['동료 호흡 횟수','동료 호흡 나눔','검계 추모','정오 연계','충전 소모 역장','자식 교육','품격 구조','적춘 원호','가주 후보 파열','팔레르모 원호','조망 소모','르누아르 심판','새벽의 유대','무책임','보존 가호','히스클리프 장부','싱클레어 장부','탄환 상납','승기 연계','산초 강화','의리 사슬','첫 공격 지원','충전 진형','질투 원한','타격 원한','폭발 후회','동료 가시','검계 호흡 나눔','동료 흐트러짐 지원','연계 화상','여명의 지원','홍원 지원','협객','출혈 구조','메르체 지원','피해 긍지','아군 피해 허기','아군 흐트러짐 칼집','흐트러짐 아군 치유','아군 피격 저주','출혈 정신력','르루주 허기','아군 적중 나비','폭발 취약','사망 아군 진동','동료 진동 보너스','상태 사망 사냥','화상 사망 보너스','선물 보답']
export function needsTeam(b:Battle){
  return living([...b.allies,...b.foes]).some(x=>x.profile===10414||x.profile===10917||x.profile===10415||x.profile===10717||x.profile===11016||observed.some(key=>value(x,key)))
}
