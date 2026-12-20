import {specialCost,specialRounds} from './specialAmmo'
import {effects} from './data'
import type {Context} from './effects'
import {adjust,living,type Battle,type Fighter} from './fighter'
import {passiveValue,power as p,spend,grant as add,elemental,hurt,burst,count,pay,bleed} from './status'
import {uses,quota,heal} from './unique'

const charge=['충전','표류 관성','맥동','생체 재료','보존']
const ammo=['탄환','LCA 균열탄','탄환 - 고독','탄환 - 죄수','탄환 - 로직 아틀리에','호표탄','가속탄']
export function initializeRounds(u:Fighter){
  const init:Record<number,[string,number]>={
    10916:['가속탄',10],11114:['LCA 균열탄',16]
  }
  const stock=init[u.profile??0]
  if(stock)add(u,...stock)
}
export function specialFormation(b:Battle){
  for(const team of [b.allies,b.foes]){
    const alive=living(team)
    for(const u of alive){
      if(passiveValue(u,'태너리 규칙')){
        const foes=living(u.enemy?b.allies:b.foes)
        const marked=foes.some(x=>p(x,'태너리 규칙 위반')===3)
        const foe=foes.sort((x,y)=>y.max-x.max)[0]
        const rule=Math.floor(b.rng()*3)
        const broke=foe&&b.queue.some(q=>q.foe?.unit===foe&&(rule===0?q.target.tags.includes('르누아르'):rule===1?!q.guard:!!q.guard))
        if(!marked&&broke)add(foe,'태너리 규칙 위반',1,false,false,u)
        if(marked||broke){add(u,'규칙위반에의하는벌칙',1);add(u,'보존',4,true)}
      }
    }
    const clock=alive.find(x=>p(x,'경청의 시간'))
    if(clock)for(const u of alive){
      const first=b.queue.map(q=>u.enemy?q.foe:q.ally).find(m=>m?.unit===u)
      if(!first)continue
      const minus=first.skill.coins[0]!<0
      adjust(u,minus?-Math.min(4,Math.max(0,u.sp+40)):4)
      if(minus?u.sp<=-40:u.sp>=40){
        add(u,'나태 피해량 증가',1)
        if(u.tags.includes('르누아르'))add(u,'기본 위력 증가',1)
      }
    }
  }
}
export function sanctuary(b:Battle){
  for(const team of [b.allies,b.foes]){
    const owner=living(team).find(u=>p(u,'보존 신역'))
    if(!owner)continue
    const n=p(owner,'보존')
    for(const u of living(team)){
      add(u,'신역 보호',Math.min(10,n*2))
      if(u.tags.includes('르누아르')){
        add(u,'공격 레벨 증가',Math.min(2,Math.floor(n/3)))
        add(u,'방어 레벨 증가',Math.min(3,Math.floor(n/2)))
      }
    }
    for(const v of living(owner.enemy?b.allies:b.foes)){add(v,'속박',1);add(v,'신역 약화',1)}
  }
}

export function inflictBonus(u:Fighter,key:string,asCount=false){
  if(key==='화상'&&p(u,'새벽불')>=(asCount?20:10))return 1
  if(asCount)return 0
  let n=0
  if(key==='출혈'&&p(u,'적안'))n+=1+Math.floor(p(u,'적안')/8)
  if((key==='출혈'||key==='파열')&&u.profile===10911)n+=Math.min(2,Math.floor(p(u,'피어나는 가시')/10))
  return n
}
export function applyImmediate(b:Battle,u:Fighter,k:string,n:number){
  if(k==='붕괴 앰플'){
    hurt(b,u,Math.floor(u.max*.02*n),undefined,k);delete u.state.now[k]
  }
  if(k==='시술'){
    u.state.baseMax||=u.max
    const max=Math.round(u.state.baseMax*(5-p(u,k))/5)
    if(max<=0)hurt(b,u,u.hp+p(u,'보호막'),undefined,k)
    else{u.max=max;u.hp=Math.min(max,u.hp)}
  }
  if(k==='맞물리는 시간'&&p(u,k)>=3){
    const amount=u.state.stored
    delete u.state.now[k];u.state.stored=0
    hurt(b,u,Math.floor(amount*1.5),undefined,k)
  }
}
function fuel(u:Fighter,n:number){
  const key=p(u,'과열 연료')?'과열 연료':'12구산 연료'
  const used=spend(u,key,n)
  u.state.limit.fuelSpent=(u.state.limit.fuelSpent??0)+used
  if(key==='12구산 연료'&&p(u,key)<=50)add(u,'과열 연료',spend(u,key,50))
  return used
}
export function skillTriggers(b:Battle,c:Context,at:string,coin:number){
  const {user:u,target:v,skill:s}=c
  const basic=!!s&&(u.skills.includes(s)||u.profile===10913&&Object.values(u.extra??{}).includes(s))
  const idx=s?u.skills.indexOf(s):-1
  const mod=(k:string,n:number)=>{if(n)c.mods[k]=(c.mods[k]??0)+n}
  if((u.profile===11115||u.profile===10814)&&s){
    const parent=u.profile===11115
    const paired=parent?passiveValue(u,'자식 교육')&&living(b.allies).some(x=>x.profile===10814):
      living(b.allies).some(x=>passiveValue(x,'자식 교육'))
    if(paired){
      const key=parent?'잘 봐둬라 딸!':'칭찬 받았다!'
      if(at==='use')c.spent.lessonFirst=quota(u,'교육 첫 행동')
      if(at==='win'&&quota(u,'교육 승리'))add(u,key,1+(c.spent.lessonFirst??0))
      if(at==='hit'&&!c.cracked&&quota(u,'교육 적중'))add(u,key,1)
    }
  }
  if(at==='win'&&p(u,'각력【오】')&&passiveValue(u,'적진 주파 발동')&&!u.state.round.rushSkill)add(u,'적진 주파',quota(u,'주파 획득',1,3))
  if(at==='lose'&&p(u,'푸른 모래')&&quota(u,'푸른 모래',1,3))add(u,'침잠',1,true)
  if(at==='win'&&p(u,'방어 태세'))burst(b,u,v)
  if(at==='afterClash'||at==='hurt'){
    if(p(u,'가호')&&quota(u,'가호'+at))add(v,'침잠',2+Math.floor(Math.max(0,u.sp)/20),false,false,u)
  }
  if((at==='afterClash'||at==='hit'&&basic&&coin===1)&&p(u,'절망')&&quota(u,'절망'+at))
    add(v,'침잠',1+Math.floor(Math.max(0,-u.sp)/20),true,false,u)
  if(at==='hurt'){
    if(p(u,'탈의실'))add(u,'맥동',quota(u,'탈의실',1,20),true)
    if(spend(u,'방출 전류')){
      add(v,'충전',1,true)
      if(c.incoming?.sin===4)add(u,'파열',1,true)
    }
    if(p(u,'광전')&&!c.seen.has(-10)){
      c.seen.add(-10)
      add(v,'충전',p(u,'광전')+(count(v,'충전')<=5?3:0),true)
    }
    if(p(u,'미끼 요정')&&p(v,'파열')<15&&(c.spent.fairy??0)<3){
      c.spent.fairy=(c.spent.fairy??0)+1;add(v,'파열',u.hp<u.max*.5?2:1,false,false,u)
    }
    if(c.incoming?.sin===6&&spend(u,'바늘'))add(u,'출혈',1,true)
    if(spend(u,'피어나는 가시'))add(v,'출혈',1,false,false,u)
    if(p(u,'과충전')&&quota(u,'과충전',1,5)){
      add(u,'충전',1,true,true);add(u,'부하',1,false,true)
    }
    if(p(u,'찢긴 색채 [루주]')>=3&&quota(u,'루주'))add(u,'출혈',Math.floor(p(u,'찢긴 색채 [루주]')/3))
    if(p(u,'얽혀버린 저주 부적')>=10&&(c.damage??0)>=30&&quota(u,'얽혀버린 저주 부적')){
      add(u,'파열',1,true);elemental(b,u,p(u,'파열'),3,v,'얽혀버린 저주 부적')
    }
    return
  }
  if(at==='burst'&&p(v,'약속된 못')&&!c.seen.has(-11)){
    c.seen.add(-11);elemental(b,v,Math.min(10,p(v,'약속된 못')),2,u,'약속된 못')
  }
  if(!s)return
  specialRounds(b,c,at,coin)
  if(at==='coin'&&s.name==='추력 집중'&&passiveValue(u,'추진탄 소모')&&spend(u,'작열 추진탄')){
    c.spent.rocket=(c.spent.rocket??0)+1;mod('피해량',25)
    add(u,'피해량 증가',quota(u,'추진탄 소모',1,3),false,true)
  }
  if(at==='coin'&&u.profile===11211&&idx===1&&coin<=2&&(p(u,'과열 연료')||p(u,'12구산 연료')))
    mod('피해량',p(u,'과열 연료')?30:15)
  if(at==='head'&&passiveValue(u,'부당 수익 획득')&&p(v,'출혈')&&p(u,'탄환'))add(u,'부당 수익',1)
  if(at==='critical'&&passiveValue(u,'부당 수익 획득')&&!p(u,'탄환')&&p(u,'부당 수익'))
    hurt(b,v,Math.floor((c.damage??0)*.05*spend(u,'부당 수익',4)),u,'부당 수익')
  if(at==='coin'&&basic&&p(u,'절박한 허기')){
    if(!pay(u,[10717,10816,11016].includes(u.profile??0)?'맥동':'충전',1,true)){
      u.hp=Math.max(1,u.hp-Math.max(1,Math.floor(u.max*.01)))
    }
    mod('피해량',uses(s,['출혈','바늘못','라브젝트'])?10:5)
  }
  if(at==='use'){
    if(p(u,'오혈'))mod('피해량',p(u,'오혈')*passiveValue(u,'오혈 피해'))
    if(c.marked&&basic){
      if(passiveValue(u,'지령 헤르메스'))add(u,'대행 [헤르메스]',1)
      if(passiveValue(u,'헤르메스 적중')&&p(u,'지령의 가호')<9)mod('피해량',Math.min(16,p(u,'지령의 가호')*2))
    }
    if(s.name==='새벽녘')for(const x of living(b.allies))if(passiveValue(x,'새벽의 유대')){
      add(x,'새벽의 유대',1);mod('피해량',30)
    }
    if(s.name==='포장을 뜯어볼까'&&spend(u,'봉인된 검')){
      add(u,'1단계 봉인 해제',1);add(u,'달아오르는 재미',2)
    }
    if(s.name==='원한 스탬핑'&&passiveValue(u,'검 봉인 해제')&&quota(u,'검 봉인 감소'))spend(u,'달아오르는 재미')
    if(basic&&p(u,'보존 신역')&&passiveValue(u,'르누아르 심판'))mod('합 위력',idx+1)
    if(passiveValue(u,'코이코이')&&(basic||c.ego)&&c.personalFirst&&quota(u,'코이코이')){
      const l=u.state.limit
      if(idx===2||c.ego)add(u,'광【光】',1)
      if(l.card===s.sin){
        add(u,'광【光】',l.match===b.turn-1?2:1);l.match=b.turn;c.spent.card=1
      }
      if([0,2,4].includes(s.sin))l.card=s.sin
    }
    if(u.profile===10913&&s===u.guard)u.state.round.forge=1
    if(passiveValue(u,'난사 약점')&&s.weight>1&&v.key===u.state.lastTarget){
      c.spent.scatter=1;mod('피해량',20)
    }
    if(passiveValue(u,'팔레르모')){
      const total=p(u,'완성되어가는 교본')+p(v,'결투 고조')
      if(total)mod('합 위력',1)
      if(basic){
        mod('피해량',Math.min(15,3*total)+(total>=5?15:0))
        if(total>=2)mod('기본 위력',1)
        if(total>=3)c.spent.tendon=1
        if(total>=4)mod('최종 위력',1)
      }
    }
    if(s.name==='추력 집중'&&p(u,'작열 추진탄')>=3){mod('기본 위력',3);mod('피해량',30)}
    if(u.profile===11211){
      if(passiveValue(u,'연료 피해')){
        const high=/혈귀|피주머니/.test(v.tags+v.name)||p(v,'화상')+count(v,'화상')>=30
        mod('피해량',Math.min(200,u.state.limit.fuelSpent??0)*(high?.3:.2))
      }
      if(idx===2){
        const hot=!!p(u,'과열 연료')
        c.spent.fuel=fuel(u,25);mod('피해량',c.spent.fuel*(hot?4:2))
      }else if(s===u.guard){
        delete u.state.now['과열 연료'];add(u,'12구산 연료',100)
      }
    }
    if(u.profile===10312&&u.sync===4){
      const inverted=!!p(u,'역변-리버스드')
      const i=basic?idx:['악당은... 어디있어....?','내 머릿속에서 나가줘...','리버스드 비트 / 리버스드 아르카나 슬레이브'].indexOf(s.name)
      if(i>=0){
        const price=i===1?6:5
        const n=Math.min(i===2?4:1,Math.floor(count(u,'사랑/증오')/price))
        pay(u,'사랑/증오',price*n,true)
        mod(inverted?i===2?'합 위력':'기본 위력':'코인값',n)
        if(!i)mod(inverted?'기본 위력':'코인값',Math.min(2,Math.floor(p(u,'사랑/증오')/2)))
        add(u,'사랑/증오',i===0?3:i===1?5:inverted?0:6,true)
      }
    }
    if(s.name.startsWith('흑풍마각월참'))u.state.round.rushSkill=1
    if(basic&&p(u,'절망')&&passiveValue(u,'절망 피해'))mod('피해량',Math.min(20,Math.max(0,Math.floor(-u.sp/2))))
    if(basic&&p(u,'지령의 가호')===9&&passiveValue(u,'헤르메스 적중'))mod('피해량',20)
    if(s.type===1&&passiveValue(u,'절박 관통'))mod('피해량',(1-u.hp/u.max)*passiveValue(u,'절박 관통'))
    if(s.type===2&&passiveValue(u,'우울 타격'))mod('피해량',10+Math.max(0,-u.sp)*10/45)
    if(basic&&passiveValue(u,'첫 공격 지원')&&v.enemy!==u.enemy){
      if(b.predicting)b.shared=true
      const key='기본 첫 공격'+s.type
      if(!b.allies.some(x=>x.state.round[key])){
        u.state.round[key]=1;mod('피해량',u.tags.includes('검지')?10:5)
      }
    }
    if(p(u,'불안정 E.G.O')&&passiveValue(u,'스티그마 강화'))mod('코인값',Math.max(0,Math.floor(u.sp/20)))
    if(s.type>=0&&p(u,'박제 상태'))bleed(b,u)
    if(basic&&p(u,'폭주'))add(u,'출혈',3,true)
    if(u.profile===10415&&basic&&p(v,'잔영')){
      mod('최종 위력',1)
      if(quota(u,'잔영 얽힘'))add(u,'얽힘',1)
    }
    if(u.profile===10917&&idx===1)mod('피해량',Math.min(60,30*p(u,'꽃가위')))
    if(u.profile===11016&&(idx===2||s.name.startsWith('라 보라시테'))&&p(u,'폭주')&&count(u,'맥동')>=10){
      pay(u,'맥동',10,true);mod('공격 가중치',2);mod('코인값',1)
    }
    if(u.profile===11016&&(idx===2||s.name.startsWith('라 보라시테')||s.name.startsWith('라 카스트라'))){
      if(b.predicting)b.shared=true
      mod('피해량',50*Math.max(0,s.weight+(c.mods['공격 가중치']??0)-living(b.foes).length))
    }
    if(u.profile===10717&&idx===2){
      c.spent['맥동']=pay(u,'맥동',20,true)
      c.spent.nails=Math.min(30,p(u,'작고 뾰족한 못'))
      mod('공격 가중치',Math.floor(c.spent.nails/15))
    }
    if(u.profile===10717&&s.name.startsWith('옆선 바깥')){
      spend(u,'바늘이',99)
      for(const a of [u,...living(b.allies).filter(x=>x!==u).sort((x,y)=>Number(y.tags.includes('르루주'))-Number(x.tags.includes('르루주'))).slice(0,2)])add(a,'관통 피해량 증가',1,false,true)
    }
    if(s.name==='황홀한 종말'){
      const pool=living(b.foes)
      mod('피해량',Math.max(0,s.weight-pool.length)*30)
      mod('최종 위력',Math.min(6,Math.floor(pool.reduce((sum,x)=>sum+p(x,'잔향'),0)/5)))
    }
    if(p(u,'붉은 요람')&&u.profile===11217&&/라 보라시테|라 카스트라시옹/.test(s.name))add(u,'맥동',5,true)
    if(p(u,'가속탄')&&idx===2&&passiveValue(u,'가속탄 강화')){mod('코인값',1);mod('피해량',25)}
    if(s.name==='로직 아틀리에제 고속분쇄탄')mod('피해량',Math.min(50,Math.max(0,u.speed-v.speed)*10))
    if(p(u,'신역 보호')&&quota(u,'신역 보호'))add(u,'보호막',Math.floor(u.max*p(u,'신역 보호')/100))
    if(p(u,'진동 동화')&&c.opponent)c.opponent['합 위력']=(c.opponent['합 위력']??0)-Math.floor(p(v,'진동')/5)
    if(p(u,'두 가위')&&u.skills.some(m=>uses(m,charge))&&quota(u,'두 가위'))adjust(u,5)
    if(p(u,'부하')&&charge.some(k=>c.spent[k]))mod('피해량',p(u,'부하')*(u.tags.includes('W사')?5:2.5))
    if(basic){
      const size=Math.max(1,s.coins.length)
      const vision=p(u,'전장 파악')
      if(vision>=2)mod('피해량',Math.floor(30/size)*(vision>=4?2:1))
      if(vision>=3)mod('코인값',1)
      if(p(u,'경청의 시간'))mod('기본 위력',1)
      mod('피해량',5*p(u,'매지컬 아르카나'))
      if(p(u,'사완')&&p(v,'파열'))add(u,'호흡',5)
      if(p(u,'타오름')&&quota(u,'타오름')){mod('최종 위력',2);c.seen.add(-12)}
      if(p(u,'추모주')){
        if(uses(s,['호흡']))mod('합 위력',1)
        mod('크리티컬 피해량',Math.min(15,p(u,'호흡')*1.5))
      }
      if(p(u,'새벽맞이')&&uses(s,['화상','흑염','새벽불'])){
        mod('피해량',s.sin===0?15:10);mod(u.tags.includes('새벽 사무소')?'기본 위력':'합 위력',1)
      }
      if(p(u,'본국검술')&&p(u,'호흡')>=(idx===2?7:5)){
        mod(idx===2?'피해량':'코인값',idx===2?Math.floor(30/size):Math.max(1,Math.floor(3/size)))
        mod('크리티컬 피해량',Math.floor((idx===2?50:30)/size))
      }
      if(u.profile===10408&&p(v,'버.표')&&idx===2)mod('합 위력',1)
      if(u.profile===11107&&idx===2){mod('기본 위력',p(u,'마탄'));mod('코인값',p(u,'마탄'))}
      if(u.profile===11114&&idx===2)mod('기본 위력',Math.min(2,p(u,'LCA 균열탄')))
      if(u.profile===10117&&idx===2&&p(u,'탄환 - 죄수')===6)mod('공격 가중치',2)
    }
  }
  if(at==='attack'){
    if(passiveValue(u,'적진 주파 발동')&&u.speed-v.speed>=2&&!u.state.round.rushSkill)add(u,'적진 주파',quota(u,'주파 획득',1,3))
    add(v,'진동',quota(u,'오각력',p(u,'각력【오】'),6),false,false,u)
    if(u.profile===11107&&idx===2){
      adjust(u,-5*Math.max(0,p(u,'마탄')-1))
      c.mods['공격 가중치']=Math.max(1,p(u,'마탄'))-s.weight
    }
  }
  if(at==='hit'){
    if(basic&&v.enemy&&u.profile===10616){
      if(b.predicting)b.shared=true
      u.state.round.lastBasic=b.foes.indexOf(v)+1
    }
    if(basic&&v.enemy&&passiveValue(u,'우제트 균열')&&p(u,'우제트의 눈 [선봉]')){
      const used=c.spent['LCA 균열탄']??0
      const extra=passiveValue(u,'균열탄 추가 부여')?Math.max(0,used-(c.spent.riftAmmo??0)):0
      c.spent.riftAmmo=used
      add(v,'셰우트의 균열',quota(u,'우제트 균열',1+extra,15),false,false,u)
    }
    if(c.spent.tendon)add(v,'힘줄 절단',1,false,true,u)
    if(c.spent.card){
      burst(b,u,v);spend(v,'진동',1,true)
      if(s.sin>=0&&b.rng()<.25){if(b.predicting)b.shared=true;b.energy[s.sin]!++}
    }
    if(u.profile===11211&&!c.additional){
      if(idx===0&&coin===2&&fuel(u,15))add(v,'화상',2,true,false,u)
      if(idx===1&&coin<=2&&fuel(u,10)){
        if(b.predicting)b.shared=true
        const measure=coin===1?p:count
        for(const x of living(b.foes).sort((a,z)=>measure(a,'화상')-measure(z,'화상')).slice(0,2))add(x,'화상',coin===1?2:1,coin===2,false,u)
      }
      if(idx===2&&coin<=2&&c.spent.fuel){add(v,'화상',2,false,false,u);add(v,'화상',1,true,false,u)}
    }
    if(u.profile===10312&&u.sync===4&&!c.additional){
      if((idx===0||s.name.startsWith('악당은'))&&coin===2)add(u,'사랑/증오',3,true)
      if((idx===1||s.name.startsWith('내 머릿속'))&&coin===1)add(u,'사랑/증오',idx===1?4:3,true)
    }
    if(basic&&p(u,'폭주'))add(u,'출혈',p(u,'폭주'))
    if(u.profile===10717&&idx===2&&coin===3&&p(v,'바늘못')>=5){
      spend(v,'바늘못',5);add(v,'출혈',5,false,false,u)
      elemental(b,v,15,1,u,'바늘못')
      add(v,'박제 상태',1,false,true,u)
    }
    if(u.profile===11016&&s.name.startsWith('라 카스트라')&&coin===4)add(v,'색욕 취약',Math.min(3,spend(v,'라브젝트',5)),false,true)
    if(s.name==='황홀한 종말')elemental(b,v,p(v,'침잠'),4,u,'황홀한 종말')
    if(u.profile===10717&&p(u,'바늘이')&&(idx===0||idx===1)){
      if(coin===3)add(v,'바늘못',p(u,'바늘이'),false,false,u)
      hurt(b,v,Math.max(1,Math.floor((c.damage??0)*.01*p(u,'바늘이')*(v.resist[1]??1))),u,'바늘')
    }
    if(p(u,'붉은 요람')&&u.profile===10717&&s.name.includes('라 드망드')){
      add(u,'맥동',1,true);heal(u,Math.ceil(u.max*.05))
    }
    if(p(u,'붉은 요람')&&u.profile===10816&&p(u,'새단장')&&basic&&quota(u,'요람',1,5))heal(u,Math.ceil(u.max*.05))
    if(p(u,'흑운도')&&s.type===0)add(v,'출혈',1,false,false,u)
    if(p(u,'눈물로 벼려낸 검')&&(s.type===1||s.sin===5))elemental(b,v,2*p(u,'눈물로 벼려낸 검')+Math.floor((c.damage??0)*.05),5,u,'눈물로 벼려낸 검')
    if(!c.additional&&c.prisoner)add(v,'무두질된 죄수',c.prisoner,false,false,u)
    if(basic){
      if(p(u,'두 가위'))hurt(b,v,Math.floor((c.damage??0)*.05*(v.resist[0]??1)),u,'두 가위')
      if(p(u,'피로 물든 손')>=20){add(v,'출혈',1,false,false,u);add(v,'파열',1,false,false,u)}
      if(!c.additional&&p(u,'새벽불'))add(u,'새벽불',Math.min(3,1+Math.floor(p(v,'화상')/3)))
      if(!c.additional&&p(u,'불꽃나비의 관'))add(u,'불꽃나비의 관',2)
      if(p(u,'닳아버린 마음')&&u.hp<u.max*.4){
        const n=quotaHeal(c,Math.max(1,Math.floor((c.damage??0)*.05*p(u,'닳아버린 마음'))))
        heal(u,n)
      }
      if(c.seen.has(-12)&&quota(u,'타오름 피해',1,5))u.hp=Math.max(1,u.hp-Math.floor(.02*u.max))
    }
  }
  if(at==='after'){
    if(u.profile===11211&&idx===2&&(!v.hp||c.spent.fuel))add(u,'타격 피해량 증가',2,false,true)
    if(passiveValue(u,'싱클레어 장부')&&(basic||s.kind==='반격'))add(u,'앙갚음 장부 [싱클레어]',spend(v,'복수 대상',99))
    if(c.spent.debuff&&passiveValue(u,'선율 회복')&&quota(u,'선율',1,u.profile===10614?3:2)){
      adjust(u,4)
      if(u.sp>=45&&passiveValue(u,'선율 최대 보너스')&&quota(u,'선율 최대'))add(u,'참격 피해량 증가',1,false,true)
    }
    if(basic&&s.type===1&&passiveValue(u,'일벌 흡혈'))heal(u,(c.damage??0)*.1)
    if(u.enemy===v.enemy&&u!==v&&passiveValue(u,'아군 사격')&&quota(u,'아군 사격',1,2)){
      if(v.hp)add(u,'피해량 증가',1,false,true)
      else u.state.limit.friendly=Math.min(2,(u.state.limit.friendly??0)+1)
    }
    if(c.spent.nails)spend(u,'작고 뾰족한 못',c.spent.nails)
    if(v.enemy!==u.enemy)add(v,'침잠',p(u,'눈물로 벼려낸 검'),false,false,u)
    if((c.damage??0)>0){
      spend(u,'라만차 퍼레이드');spend(v,'라만차 퍼레이드')
      if(p(u,'경혈 갑주')&&quota(u,'경혈 갑주')){
        const lust=(b.resonance?.[1]??0)>=2
        heal(u,Math.min(40,(c.damage??0)*.1)*(lust?.5:1))
        if(!lust)spend(u,'경혈 갑주')
      }
    }
    if(u.profile===10415&&idx===2&&p(u,'얽힘')&&(u.state.limit.web??0)<2){
      u.state.limit.web=(u.state.limit.web??0)+1
      u.state.now['얽힘']!.power=Math.max(u.state.limit.webMin??0,u.state.limit.web+1)
    }
    if(u.profile===11107&&idx===2&&p(u,'마탄')===7)spend(u,'마탄',7)
    if(u.profile===11114&&idx===2&&p(u,'LCA 균열탄')<=2&&(u.state.limit.reload??0)<5){
      add(u,'LCA 균열탄',16);u.state.limit.reload=(u.state.limit.reload??0)+1
    }
  }
}
function quotaHeal(c:Context,n:number){
  const amount=Math.min(n,30-(c.spent.heal??0))
  c.spent.heal=(c.spent.heal??0)+amount
  return amount
}
export function costBeforeCoin(b:Battle,c:Context,coin:number){
  if(!specialCost(b,c,coin))return false
  c.prisoner=0
  c.dry=false
  for(const i of c.skill?.effects??[]){
    const r=effects[i]!
    if(r.coin!==coin||r.amount>=0||!ammo.includes(r.key)||r.at!=='coin')continue
    const u=c.user
    const missing=-r.amount-p(u,r.key)
    if(r.key==='탄환 - 죄수'){
      if(missing>0){u.hp=Math.max(1,u.hp-Math.floor(.03*u.max*missing));add(u,r.key,missing)}
      c.prisoner=-r.amount
    }
    if(missing>0&&r.key==='탄환'&&passiveValue(u,'탄환 없이 공격')){
      c.dry=p(u,r.key)===0
      continue
    }
    if(missing>0&&['탄환','LCA 균열탄'].includes(r.key)){
      b.logs.unshift(u.name+' · '+r.key+' 부족 · 코인 취소')
      return false
    }
  }
  return true
}
