// 엑셀의 부여/소모 규칙과 별개로 키워드 자체에서 발생하는 효과를 처리한다.
import {effects,type Skill} from './data'
import {adjust,living,type Fighter,type Battle} from './fighter'
import {passiveValue,power as p,grant as add,count,spend,hurt,side,elemental} from './status'

export const caps:Record<string,number>={
  '작열 추진탄':15,'검은 신의 가호':100,'눈물 벼리기':3,'부당 수익':4,'12구산 연료':100,'과열 연료':100,'적진 주파':5,'사랑/증오':5,'월하청도':20,'도깨비팔':1,'앙갚음 대상':1,'새벽 사무소':3,'쐐기 사무소':3,
  산나비:20,죽은나비:20,'포자탄[기본]':10,'포자탄[산탄]':6,포자:15,'충성 페로몬':3,'붕괴 표식':1,
  '검흔[잔상]':100,'무두질된 죄수':6,공진:10,뇌진탕:2,'얽혀온 저주 부적':10,'다시 붙여진 저주 부적':15,시술:5,'경화 혈액':5,'황금 비법 소스':1,고양:5,끈질김:4,노쇠:1,연기:10,
  '작은 카르밀라':3,라브젝트:5,'깊은 상처':3,'한 모금':12,'진동 동화':1,'맞물리는 시간':3,
  'LCA 균열탄':16,'가속탄':10,'각력【묘】':3,'각력【오】':3,'검은 날개':12,'경멸의 시선':7,'경청의 시간':2,
  경혈:30,'경혈 갑주':5,경화막:10,'고전압 외피':20,'과감한 터치':2,과충전:1,관:10,'광【光】':5,광전:3,
  '구름 장벽':1,규칙위반에의하는벌칙:5,'깊은 눈물':20,'깊은 들숨':20,꽃잎:30,'끊임없는 허기':150,
  '눈물로 벼려낸 검':3,'닳아버린 긍지':999,'닳아버린 마음':10,'두 가위':1,'라만차 퍼레이드':4,램프:8,
  '르누아르 개버딘 원단 코트':100,리듬:5,'마름질 표식':4,마탄:7,'매지컬 아르카나':3,'미끼 요정':5,
  바늘못:10,'방어 태세':2,'보존 신역':5,부하:6,'불꽃나비의 관':30,사완:3,상처:2,새벽맞이:3,새벽불:30,
  스티치:3,시선:7,시엔징:5,'쐐기 - 돈키호테':8,'쐐기 - 싱클레어':8,'약속된 못':30,'얽혀버린 저주 부적':10,
  '네뷸라이저 α':5,'네뷸라이저 β':5,'아르뮈르 에비이예':100,'박제 상태':1,'작고 뾰족한 못':30,바늘이:3,꽃가위:2,취기:5,탈의실:2,새단장:1,폭주:3,얽힘:4,오혈루:10,올가미:3,'일렁임【혈귀】':50,잔영:1,잔향:30,적안:20,'전장 파악':5,전하침:5,
  '지령의 가호':9,'집중【저격】':4,'찢긴 상처':3,'찢긴 색채 [루주]':9,'찢어진 추억':7,참회:20,천구성도:20,
  추모주:4,'축제의 열기':10,카르마:100,'칼집 속 사람':40,'탄환 - 고독':6,'탄환 - 죄수':6,'태너리 규칙 위반':3,
  '피로 물든 손':30,'피어나는 가시':30,'핏빛 가위날':30,호위태세:2,호표탄:12,흑운도:1
}
export const perRound:Record<string,number>={'꽃잎':15,'끊임없는 허기':50,'닳아버린 긍지':500,'불꽃나비의 관':20,새벽불:20,'칼집 속 사람':20}
const carriers=['딜리버리 캐리어 - 로쟈','딜리버리 캐리어 - 싱클레어']
const coat='르누아르 개버딘 원단 코트'
const charges=['충전','맥동','생체 재료','표류 관성','보존','깊은 눈물','적안','참회']
export const uses=(s:Skill|undefined,keys:string[])=>s?.effects?.some(i=>{
  const r=effects[i]!
  return keys.includes(r.key)||!!(r.pay&&keys.includes(r.pay))
})??false
export function quota(u:Fighter,key:string,n=1,limit=1){
  const prev=u.state.round[key]??0
  const gained=Math.max(0,Math.min(n,limit-prev))
  u.state.round[key]=prev+gained
  return gained
}
const stage=(u:Fighter,k:string)=>Math.min(2,Math.floor(p(u,k)/10))
const gloom=(u:Fighter)=>u.mind==='있음'?(u.sp<=-45?2:u.sp<=-25?1:0):1
export function offenseBonus(u:Fighter){
  return p(u,'바늘이')+p(u,'폭주')+2*Number(!!p(u,'절박한 허기'))+Math.floor(p(u,'아르뮈르 에비이예')/25)+p(u,'경화 혈액')-15*p(u,'노쇠')-Math.ceil(p(u,'무두질된 죄수')/3)+p(u,'리듬')+Math.floor(p(u,'꽃잎')/10)+Math.floor(p(u,'지령의 가호')/3)+3*Number(!!p(u,'두 가위'))+
    stage(u,'경혈')+stage(u,'핏빛 가위날')+stage(u,'피로 물든 손')
}
export function defenseBonus(u:Fighter){
  return p(u,'경화 혈액')-15*p(u,'노쇠')-Math.ceil(p(u,'무두질된 죄수')/2)+Math.floor((p(u,coat)+p(u,'아르뮈르 에비이예'))/25)-p(u,'리듬')+3*Number(!!p(u,'두 가위'))+2*Number(!!p(u,'해금 - II'))+
    Math.min(5,Math.floor(p(u,'피어나는 가시')/2))+Number(stage(u,'경혈')===2)-Number(stage(u,'핏빛 가위날')===1)+
    (u.hp<u.max/2?Math.floor(p(u,'닳아버린 마음')/3):0)-(p(u,'파쇄흔')&&u.mind==='있음'&&gloom(u)?1+gloom(u):0)
}
export function speedBonus(u:Fighter){
  return 2*Number(!!p(u,'아르뮈르 에비이예'))+Number(!!p(u,'폭주'))+Number(!!p(u,'새단장'))+Number(!!p(u,'타오름'))+stage(u,'경혈')-Number(!!p(u,'푸른 모래')&&!!gloom(u))+
    Number(carriers.some(k=>p(u,k)>=10))
}
export function clashPenalty(u:Fighter){
  return Number(!!p(u,'푸른 모래')||!!p(u,'파쇄흔')||!!p(u,'다가오는 파탄')&&u.mind==='있음')*gloom(u)
}
export function startUnique(b:Battle,u:Fighter){
  const n=(k:string)=>p(u,k)
  const self=(k:string,x:number,c=false)=>add(u,k,x,c)
  if(n('탈의실'))self('도발치',10)
  if(n('아르뮈르 에비이예'))adjust(u,8)
  if(n('시술')){
    u.state.baseMax||=u.max
    const max=Math.round(u.state.baseMax*(5-n('시술'))/5)
    if(max<=0)hurt(b,u,u.hp+n('보호막'),undefined,'시술')
    else{u.max=max;u.hp=Math.min(max,u.hp)}
  }
  if(n('붕괴 앰플'))hurt(b,u,Math.floor(u.max*.02*spend(u,'붕괴 앰플',99)),undefined,'붕괴 앰플')
  if(n('고양')>=5&&passiveValue(u,'고양 취기 전환')){
    spend(u,'고양',5);add(u,'취기',5)
  }
  self('피해량 증가',n('고양'))
  self('신속',n('시술'))
  if(n('얽혀온 저주 부적')>=9)self('공격 위력 감소',2)
  if(n('다시 붙여진 저주 부적')>=9)self('속박',5)
  if(n('다시 붙여진 저주 부적')>=12)self('공격 위력 감소',5)
  if(n('라브젝트')&&!living(u.enemy?b.allies:b.foes).some(x=>x.profile===11016))delete u.state.now['라브젝트']
  if(n('라브젝트'))self('출혈',1,true)
  if(n('전장 파악')&&u.stagger===b.turn&&(u.state.limit.recovered??0)<2){
    u.stagger=0;u.state.limit.recovered=(u.state.limit.recovered??0)+1
  }
  if(n('과충전')){
    if(u.stagger===b.turn||u.sp<=-45)delete u.state.now['과충전']
    else{
      self('충전 역장',Math.min(5,n('충전')))
      self('도발치',Math.min(5,n('충전')))
    }
  }
  if(n('방어 태세')){self('방어 레벨 증가',5);self('도발치',Math.floor(10/Math.max(1,u.slots)))}
  if(u.profile!==10913&&n('가호'))self('지키는 검',Math.min(5,Math.floor(Math.max(0,u.sp)/8)))
  if(u.profile!==10913&&n('절망'))self('꿰뚫는 검',Math.min(5,Math.floor(Math.max(0,-u.sp)/8)))
  if(n('시선의 경멸')){self('보호',7);self('피해량 감소',7);self('도발치',20)}
  const wing=Math.floor(n('검은 날개')/4)
  self('충전',wing,true)
  self('공격 레벨 증가',wing+n('광【光】')+Number(!!n('시엔징')))
  self('방어 레벨 증가',Math.floor(n('닳아버린 마음')/3)+Math.floor(n('경화막')/3)+Number(!!n('시엔징')))
  self('방어 레벨 감소',Math.floor(n('카르마')/10))
  self('취약',Math.floor(n('카르마')/20))
  self('보호',Math.floor(n('칼집 속 사람')/20))
  self('도발치',Math.floor(n('칼집 속 사람')/8)+(n('미끼 요정')?10:0)+(n(coat)?5:0))
  self('보호막',Math.floor(u.max*n('참회')/100)+(n('호위태세')?Math.min(20,n('호흡')):0))
  self('화상',Math.floor(n('새벽불')/5))
  self('화상',Math.floor(n('새벽불')/10),true)
  self('호흡',n('추모주')*(u.label.includes('검계 우두머리')?2:1))
  if(n('찢긴 상처'))self('출혈',2)
  if(n('광【光】'))spend(u,'광【光】',1,true)
  for(const k of carriers)if(n(k)){
    self(k,3)
    if(n(k)>=20){self('합 위력 증가',1);self(k===carriers[0]?'참격 피해량 증가':'타격 피해량 증가',1)}
  }
  const foes=living(u.enemy?b.allies:b.foes)
  if(!foes.some(x=>x.tags.includes('쐐기 사무소')||x.label.includes('쐐기 사무소'))){
    delete u.state.now['쐐기 - 돈키호테'];delete u.state.now['쐐기 - 싱클레어']
  }
  if(!foes.some(x=>x.label.includes('르누아르')&&x.owner===2))delete u.state.now['약속된 못']
}
function fatigue(b:Battle,u:Fighter,rate:number){
  for(const k of carriers)if(p(u,k)>=30){
    const loss=Math.floor(p(u,k)/rate)
    adjust(u,-loss);hurt(b,u,Math.floor(u.max*loss/100),undefined,k)
  }
}
export function endUnique(b:Battle,u:Fighter){
  const n=(k:string)=>p(u,k)
  const next=(k:string,x:number,c=false)=>add(u,k,x,c,true)
  spend(u,'붕괴 표식')
  if(n('포자')){
    add(u,'화상',Math.floor(n('포자')/5),true)
    next('속박',1)
  }
  if(n('충성 페로몬'))next('보호',1)
  if(n('충성 페로몬')>=2)next('신속',1)
  if(n('충성 페로몬')>=3)next('합 위력 증가',1)
  fatigue(b,u,2)
  if(n('고독')&&gloom(u))add(u,'침잠',gloom(u)===2?3:2,true)
  if(n('시선')===7){delete u.state.now['시선'];next('경멸',1)}
  if(n('T사의 시간 대여')){
    const turns=count(u,'T사의 시간 대여')
    if(n('속박')>n('신속')){u.stagger=b.turn+1;delete u.state.now['T사의 시간 대여']}
    else if(turns===1)next('속박',(n('T사의 시간 대여')-1)*2)
    else{
      for(const k of ['신속','합 위력 증가','취약'])next(k,turns-1)
      add(u,'T사의 시간 대여',1)
    }
  }
  if(n('욕망')>=5){adjust(u,-30);next('취약',2);next('속박',10);delete u.state.now['욕망']}
  next('속박',Math.floor(n('라브젝트')/2)+Math.max(0,n('깊은 상처')-1))
  if(n('창백한 소음')&&u.sp<=-45)next('소음 공황',1)
  if(n('작은 카르밀라')){
    add(u,'출혈',2,true)
    if(n('작은 카르밀라')===3){
      hurt(b,u,Math.floor(u.max*.15),undefined,'작은 카르밀라')
      for(const enemy of living(u.enemy?b.allies:b.foes))heal(enemy,enemy.max*.05)
      delete u.state.now['작은 카르밀라']
    }
  }
  if(n('한 모금')){
    add(u,'호흡',Math.min(4,Math.floor(n('한 모금')/2)),true)
    next('신속',Math.min(3,Math.floor(n('한 모금')/2)))
    heal(u,u.max*Math.min(8,n('한 모금'))/100)
  }
  if(n('각력【묘】'))next('신속',5)
  if(n('각력【오】')){next('신속',2);next('도발치',n('각력【오】')*2)}
  if(n('경멸의 시선')===7)next('시선의 경멸',1)
  if(n('고전압 외피'))next('충전',n('고전압 외피'),true)
  if(n('과충전')){next('충전',10,true);next('공격 위력 증가',2)}
  next('피해량 증가',Math.floor(n('관')/3)*2)
  next('합 위력 증가',Math.floor(n('관')/5))
  if(n('다가오는 파탄')&&u.mind==='있음'&&gloom(u)){
    add(u,'침잠',gloom(u)===2?5:3)
    if(gloom(u)===2)add(u,'침잠',3,true)
  }
  if(n('닳아버린 마음'))add(u,'닳아버린 마음',1)
  if(n('램프')){
    next('속박',Math.floor(n('램프')/2))
    const enemy=living(u.enemy?b.allies:b.foes).sort((x,y)=>y.hp-x.hp)[0]
    if(n('램프')===8&&enemy){next('도발치',10);add(enemy,'현혹',3,false,true,u);delete u.state.now['램프']}
  }
  if(n(coat)&&n('보호막'))add(u,coat,10)
  if(n(coat)>=100)next('아르뮈르 에비이예',spend(u,coat,100))
  if(n('매지컬 아르카나')===3&&u.sp>=-25)adjust(u,-25-u.sp)
  if(n('바늘'))add(u,'출혈',1)
  if(n('바늘못')){
    add(u,'출혈',1);elemental(b,u,3,1,undefined,'바늘못')
    if(living(u.enemy?b.allies:b.foes).some(x=>x.profile===11016))add(u,'라브젝트',1)
  }
  if(spend(u,'박제 상태')){next('출혈',2,true);next('최종 위력 감소',1);next('속박',2)}
  delete u.state.now['절박한 허기']
  next('속박',n('분홍 리본'))
  if(n('불꽃나비의 관')>20)next('화상',Math.floor((n('불꽃나비의 관')-20)/2))
  if(n('불꽃나비의 관')===30)next('화상',2,true)
  if(n('사완')){next('호흡',3);next('호흡',2,true)}
  if(n('상처')||n('찢긴 상처'))next('속박',1)
  if(n('상처')===2){delete u.state.now['상처'];next('깊은 상처',3)}
  if(n('쐐기 - 돈키호테')||n('쐐기 - 싱클레어'))add(u,'진동',1,true)
  if(n('약속된 못')>=4)next('속박',1)
  next('공격 위력 감소',Math.floor(n('얽혀버린 저주 부적')/4))
  if(n('올가미')){add(u,'파열',Math.min(5,u.speed));next('속박',1)}
  add(u,'호흡',n('전장 파악'),true)
  if(n('집중【저격】'))add(u,'집중【저격】',1)
  next('방어 레벨 감소',Math.floor(n('찢긴 색채 [루주]')/4))
  if(n('천구성도')>=10)next('신속',1)
  if(n('칼집 속 사람'))add(u,'칼집 속 사람',10)
  if(n('호위태세')){add(u,'호흡',3);add(u,'호흡',1,true);next('도발치',5)}
  if(n('해금 - II'))adjust(u,10)
  spend(u,'경화막',u.state.limit.lastEgo===20209?1:3)
  for(const k of ['무두질된 죄수','고독','뇌진탕','끈질김','깊은 상처','창백한 소음','각력【묘】','각력【오】','경청의 시간','과감한 터치','다가오는 파탄','미끼 요정','바늘','바늘못','방어 태세','버.표','보존 신역','사완','새벽맞이','시엔징','오혈루','올가미','전하침','찢긴 상처','찢긴 색채 [루주]','추모주','파쇄흔','푸른 모래','호위태세'])spend(u,k)
  for(const k of ['맥동','표류 관성','생체 재료','연기','T사의 시간 대여'])spend(u,k,1,true)
  for(const k of ['신역 보호','신역 약화','경멸의 시선','시선의 경멸','고전압 외피','과충전','광전','구름 장벽','두 가위','리듬','부하','분홍 리본','얽혀버린 저주 부적','일렁임【혈귀】','축제의 열기','타오름','파주','지키는 검','꿰뚫는 검'])delete u.state.now[k]
}

export function heal(u:Fighter,amount:number){
  if(!u.hp)return
  const before=u.hp
  amount*=1+passiveValue(u,'회복량 강화')/100
  u.hp=Math.min(u.max,u.hp+Math.floor(Math.max(0,1-p(u,'체력 회복 감소')*.1)*amount))
  u.state.round.healed=(u.state.round.healed??0)+u.hp-before
}
export function beforeDamage(u:Fighter){
  if(p(u,'경화막')&&quota(u,'경화막'))add(u,'보호',spend(u,'경화막',Math.ceil(p(u,'경화막')/2)))
}
export function extraPercent(u:Fighter,v:Fighter,s:Skill){
  let x=7*p(u,'꽃가위')+(p(u,'폭주')?Math.min(15,p(u,'출혈')):0)+7*p(u,'경멸의 시선')+p(u,'리듬')*2+20*p(u,'시술')+p(u,'얽혀온 저주 부적')-10*p(v,'호위태세')
  if(!passiveValue(v,'연기 피해 전환'))x+=5*p(v,'연기')
  if(passiveValue(u,'연기 피해 전환'))x+=5*p(u,'연기')
  if(p(v,'붕괴 표식')&&s.sin===3)x+=10
  if(u.profile===10514&&u.sync>=2){
    const i=u.skills.indexOf(s)
    if(i>=0)x+=Math.floor(p(v,'포자')/5)*(u.sync===4?(i===1?15:10):i===0?0:i===1?7:5)
  }
  if(p(v,'고독')&&s.sin===4)x+=10
  x+=5*((u.state.round.art??0)+(v.state.round.art??0))
  if(u.state.round.bloom)x+=50
  if(s.type===0)x+=Math.floor(p(v,'검흔[잔상]')/10)
  if(p(v,'미끼 요정'))x+=50
  if(p(v,'과충전'))x-=Math.min(25,10+5*p(v,'충전'))
  if(p(v,'파쇄흔')&&(s.sin===3||s.sin===4))x+=10
  if(u.tags.includes('르루주'))x+=p(v,'라브젝트')*2
  if(p(v,'라만차 퍼레이드'))x+=u.tags.includes('라만차랜드')?20:s.sin===1?10:0
  if(p(u,'라만차 퍼레이드')===4&&v.tags.includes('라만차랜드'))x-=20
  if(!u.enemy&&u.owner===3)x+=10*p(v,'시선')
  if(!v.enemy&&v.owner===3)x+=10*p(u,'시선')
  if(p(v,'파주')&&u.skills.some(m=>uses(m,['파열','호흡'])))x+=10
  if(p(v,'전하침')&&uses(s,charges))x+=p(v,'전하침')*(s.sin===6?8:4)
  if(p(v,'태너리 규칙 위반')&&u.profile===10117)x+=p(v,'태너리 규칙 위반')*(s.name.includes('피니싱')?20:5)
  if(p(v,'잔영')&&u.label.includes('거미집의 검'))x+=5
  if(p(v,'오혈루')&&uses(s,['파열']))x+=p(v,'오혈루')
  if(p(u,'축제의 열기')&&p(v,'출혈'))x+=p(u,'축제의 열기')*(s.effects?.some(i=>effects[i]!.blood||effects[i]!.key==='혈찬')?3:1.5)
  if(uses(s,charges)){
    if(p(u,'눈물로 벼려낸 검'))x+=Math.min(10,p(u,'충전')*2)
    if(p(v,'신역 약화'))x+=u.tags.includes('르누아르')?20:10
  }
  if(s.sin===5||s.type===1)x+=p(u,'눈물로 벼려낸 검')*5
  if(p(u,'검은 날개')&&uses(s,['충전','호흡']))x+=p(u,'검은 날개')
  return x
}
export function onRupture(b:Battle,u:Fighter,v:Fighter,raw:number){
  if(p(v,'주살【신속】')&&u.speed>=10){
    spend(v,'주살【신속】')
    add(v,'파열',1,true)
    if(!p(v,'주살【신속】'))elemental(b,v,raw,3,u,'주살【신속】')
  }
  if(p(v,'주살【파】')){
    const full=(v.state.next['속박']?.power??0)>=3
    const source=v.state.now['주살【파】']?.source
    spend(v,'주살【파】',full?2:1)
    if(!full)add(v,'속박',1,false,true,u)
    if(!p(v,'주살【파】')){
      elemental(b,v,raw,3,u,'주살【파】')
      const caster=source?[...b.allies,...b.foes].find(a=>a.key===source):u
      if(caster?.hp&&passiveValue(caster,'주살 붕괴 표식'))add(v,'붕괴 표식',1,false,false,caster)
    }
  }
}
export function onDeath(b:Battle,u:Fighter){
  if(p(u,'포자'))for(const a of living([...b.allies,...b.foes]))if(passiveValue(a,'포자 사망 페로몬'))add(a,'충성 페로몬',1)
  const mates=living(side(b,u))
  if(u.tags.includes('중지')&&mates.some(x=>passiveValue(x,'의리 사슬'))){
    for(const a of mates)if(a.tags.includes('중지')&&quota(a,'의리 사슬')){
      add(a,'공격 위력 증가',1);add(a,'공격 위력 증가',1,false,true)
    }
  }
  for(const x of living(u.enemy?b.allies:b.foes))if(passiveValue(x,'처단의 기쁨')&&quota(x,'처단의 기쁨')){
    add(x,'피해량 증가',1,false,true);add(x,'신속',1,false,true)
  }
  if(p(u,'시선')&&mates.length){
    const other=mates.sort((a,z)=>p(a,'시선')-p(z,'시선'))[0]!
    add(other,'시선',p(u,'시선'))
  }
  if(p(u,'태너리 규칙 위반')&&mates.length)add(mates.sort((a,z)=>z.max-a.max)[0]!,'태너리 규칙 위반',p(u,'태너리 규칙 위반'),false,true)
  const mark=u.state.now['마름질 표식']
  if(mark){
    const maker=[...b.allies,...b.foes].find(x=>x.key===mark.source)
    if(maker?.hp&&quota(maker,'마름질 표식',1,3)){adjust(maker,5);add(maker,'공격 레벨 증가',1,false,true)}
  }
  if(p(u,'잔향')&&mates.length)for(let i=0;i<Math.floor(p(u,'잔향')/2);i++)add(mates[Math.floor(b.rng()*mates.length)]!,'잔향',1)
}
export function onEcho(b:Battle,u:Fighter,v:Fighter){
  if(!p(v,'잔향'))return
  if(b.predicting)b.shared=true
  const mates=living(side(b,v)).filter(x=>x!==v).map(x=>({x,r:b.rng()})).sort((a,z)=>a.r-z.r)
  for(const {x} of mates.slice(0,3))add(x,'잔향',b.rng()<.5?1:2,false,false,u)
}
