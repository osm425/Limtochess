import {specialCost} from '../src/core/specialAmmo'
import {onRupture,extraPercent,endUnique} from '../src/core/unique'
import {test,expect} from 'vitest'
import {start,tick} from '../src/core/battle'
import {newGame,launch,enter} from '../src/core/game'
import {freshState} from '../src/core/fighter'
import {ego,enemy,identity} from '../src/core/data'
import {context,enterCombat,openTurn,fire,activateEgo,closeTurn} from '../src/core/effects'
import {available,reserve,refund} from '../src/core/ego'
import {beginStatuses,grant,pay,power,count,burst,hurt} from '../src/core/status'
import {afterAttack} from '../src/core/followUps'

function scene(id=10611){
  const g=newGame(47)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'));launch(g)
  const b=start(g)
  const a=b.allies[0]!,v=b.foes[0]!,i=identity(id)
  Object.assign(a,{profile:id,label:i.name,tags:i.tags,sync:4,state:freshState(),passives:i.passives.filter(x=>x.high===4),skills:i.steps[3]!.slice(0,3),extra:i.extra[3]})
  v.hp=v.max=500;v.sins=Array(7).fill(1)
  b.queue=[];enterCombat(b);openTurn(b)
  return {g,b,a,v}
}

test('황금 시간 I은 16% 경계에서 1회 발동하고 다음 턴부터 시간반동 I을 적용한다',()=>{
  const {b,v}=scene()
  v.passives=enemy('E004-01').passives
  openTurn(b)
  v.hp=79
  fire(b,context(v,v),'end')
  expect(v.hp).toBe(79)
  v.hp=80;v.stagger=b.turn+1
  fire(b,context(v,v),'end')
  expect([v.hp,v.stagger]).toEqual([380,0])
  b.turn++;beginStatuses(b,v);openTurn(b)
  expect(power(v,'취약')).toBe(2)
  v.hp=90;fire(b,context(v,v),'end')
  expect(v.hp).toBe(90)
})
test('HP 앰플은 체력이 가득 찬 턴을 제외하고 세 번만 소모된다',()=>{
  const {b,v}=scene()
  v.passives=enemy('E001-01').passives
  openTurn(b)
  for(const expected of [425,425,425,300]){
    v.hp=300;b.turn++;beginStatuses(b,v);openTurn(b)
    expect(v.hp).toBe(expected)
  }
})
test('훈련용 인형은 다중 코인을 한 스킬로 집계하고 공격한 아군에게만 보너스를 준다',()=>{
  const {a,g,b,v}=scene()
  v.passives=enemy('E006-01').passives
  v.hp=v.max=30000
  for(const n of [1,4]){
    b.queue=Array.from({length:n},()=>({ally:{unit:a,skill:a.skills[0]!},target:v,guard:false}))
    openTurn(b)
    while(b.queue.length)tick(g,b)
    expect(v.state.round.attacks).toBe(n)
    closeTurn(b)
    expect(a.state.next['피해량 증가']?.power??0).toBe(n===1?0:1)
    expect(b.allies[1]!.state.next['피해량 증가']).toBeUndefined()
    b.turn++;beginStatuses(b,v);beginStatuses(b,a)
  }
})
test('엇나간 저주는 흐트러지는 순간 마지막으로 공격한 한 명의 파열만 절반으로 만든다',()=>{
  const {a,b,v}=scene()
  v.passives=enemy('E094-01').passives
  openTurn(b);v.breaks=[80]
  grant(a,'파열',12);grant(a,'파열',5,true)
  fire(b,context(v,a),'hit',1)
  hurt(b,v,105,b.allies[1])
  expect([power(a,'파열'),count(a,'파열')]).toEqual([6,3])
})
test('닳아버린 긍지는 아군 보호막 피해를 포함하고 턴당 500, 총 999까지만 획득한다',()=>{
  const {a,b,v}=scene()
  const e=ego(20611),mate=b.allies[1]!
  a.egos=[e.id];a.sp=45;b.energy.fill(0)
  activateEgo(a,e.id)
  mate.max=mate.hp=4000
  grant(mate,'보호막',200);hurt(b,mate,200,v)
  expect([mate.hp,power(a,'닳아버린 긍지')]).toEqual([4000,200])
  hurt(b,mate,600,v)
  expect(power(a,'닳아버린 긍지')).toBe(500)
  expect(available(b,a,e)).toBe(false)
  b.turn++;beginStatuses(b,a);openTurn(b)
  hurt(b,mate,600,v)
  expect(power(a,'닳아버린 긍지')).toBe(999)
  expect(reserve(b,a.owner,e.id,0)).toBe(true)
  const cast=b.queue[0]!.cast!
  expect(cast.payment).toEqual(Array(7).fill(0))
  expect(a.sp).toBeLessThan(45)
  refund(b,cast)
  expect(b.energy).toEqual(Array(7).fill(0))
})
test('맥동 소모와 아군의 누적 체력 감소 및 실제 회복량이 끊임없는 허기로 이어진다',()=>{
  const {a,b,v}=scene(11016)
  b.allies=b.allies.slice(0,2)
  const ally=b.allies[1]!
  ally.tags='';ally.hp=ally.max=200
  grant(a,'맥동',12,true);pay(a,'맥동',10,true)
  hurt(b,ally,9,v);hurt(b,ally,2,v)
  expect(power(a,'끊임없는 허기')).toBe(11)
  const m={unit:a,skill:a.skills[0]!}
  afterAttack(b,m,context(a,v,m.skill),false)
  expect([ally.hp,power(a,'끊임없는 허기')]).toEqual([200,22])
})
for(const [amount,name] of [[100,'라 보라시테'],[150,'라 카스트라시옹']] as const){
  test('허기 '+amount+'에서 첫 슬롯에 '+name+' 장착',()=>{
    const {a,b,g}=scene(11016)
    for(let i=0;i<amount/50;i++){a.state.round={};grant(a,'끊임없는 허기',50)}
    b.step='end';tick(g,b)
    expect(b.queue.find(q=>q.ally?.unit===a)?.ally?.skill.name).toContain(name)
    expect(power(a,'고귀한 품격')).toBe(1)
    expect(a.breaks).toEqual([])
  })
}
test('두 가위 아군이 공격하면 마름질 표식 2에서 오려내기가 턴당 한 번 예약된다',()=>{
  const {a,b,v}=scene(10917),ally=b.allies[1]!
  const m={unit:ally,skill:ally.skills[0]!}
  grant(v,'마름질 표식',2);grant(ally,'두 가위',1)
  for(let i=0;i<3;i++)afterAttack(b,m,context(ally,v,m.skill),false)
  expect(b.queue.map(q=>q.ally?.skill.name)).toEqual(['오려내기'])
  expect(b.queue[0]!.ally?.unit).toBe(a)
})
test('고독 지원 사격은 침잠과 진동 폭발로 꽃잎을 모으고 연쇄 발동을 막는다',()=>{
  const {a,b,v}=scene(10414),ally=b.allies[1]!
  b.energy.fill(8);openTurn(b)
  grant(v,'진동',5);burst(b,ally,v)
  expect(power(a,'꽃잎')).toBe(2)
  v.sp=-41
  const m={unit:ally,skill:ally.skills[0]!}
  for(let i=0;i<2;i++)afterAttack(b,m,context(ally,v,m.skill),false)
  expect(b.queue.map(q=>q.ally?.skill.name)).toEqual(['탕. 탕.'])
})
test('탈의실은 첫 치명타를 막고 보호막이 두 턴 동안 이어진 뒤 새단장을 얻는다',()=>{
  const {a,b,v}=scene(10816)
  hurt(b,a,9999,v)
  expect([a.hp,power(a,'보호막')]).toEqual([a.max,a.max])
  closeTurn(b);b.turn++;beginStatuses(b,a)
  expect(power(a,'보호막')).toBe(a.max)
  closeTurn(b);b.turn++;beginStatuses(b,a)
  expect([power(a,'새단장'),power(a,'보호막')]).toEqual([1,0])
  hurt(b,a,9999,v)
  expect(a.hp).toBe(0)
})

test('흉통의 사용과 광역 처치를 구별하고 오만 공명으로 호흡을 배분한다',()=>{
  const {b,a,v}=scene(10415)
  b.allies=b.allies.slice(0,2)
  const mate=b.allies[1]!
  mate.state=freshState();mate.live=[]
  activateEgo(a,20408)
  a.state.limit.lastEgo=20408
  const c={...context(a,v),ego:true}
  fire(b,c,'use')
  fire(b,c,'kill')
  fire(b,{...c,additional:true,target:mate},'kill')
  expect(a.state.next['네뷸라이저 β']?.power).toBe(4)
  b.turn++;beginStatuses(b,a)
  const q={ally:{unit:a,skill:{...a.skills[0]!,sin:5}},target:v,guard:false}
  b.queue=[q,{...q}];openTurn(b)
  expect(power(a,'호흡')).toBe(0)
  b.queue.push({...q});openTurn(b)
  for(const x of b.allies)expect([power(x,'호흡'),count(x,'호흡')]).toEqual([3,3])
})
test('네뷸라이저 α는 열 명에게 호흡을 지급하면 수치가 증가한다',()=>{
  const {b,a}=scene()
  b.allies=b.allies.slice(0,10)
  expect(b.allies.length).toBe(10)
  grant(a,'네뷸라이저 α',1)
  openTurn(b)
  expect([power(a,'호흡'),count(a,'호흡'),power(a,'네뷸라이저 α')]).toEqual([1,1,2])
})
test('무한한 증오는 본인에게 부정 효과와 적에게 긍정 효과가 함께 있어야 한다',()=>{
  const {b,a,v}=scene(10112)
  a.live=[]
  activateEgo(a,20705)
  const strike=()=>fire(b,context(a,v,a.skills[0]),'hit',1)
  strike();expect(power(v,'화상')).toBe(1)
  grant(a,'속박',1)
  strike();expect(power(v,'화상')).toBe(2)
  grant(v,'신속',1)
  strike();expect(power(v,'화상')).toBe(4)
})
test('바늘이와 바늘은 별개이며 3스킬의 세 번째 코인은 바늘못을 소모해 박제를 예약한다',()=>{
  const {b,a,v}=scene(10717)
  grant(a,'바늘',1);grant(a,'바늘이',3)
  grant(v,'바늘못',2)
  fire(b,context(a,v,a.skills[2]),'hit',3)
  expect(power(v,'바늘못')).toBe(0)
  expect(v.state.next['박제 상태']?.power).toBe(1)
  const extra=Object.values(a.extra??{}).find(s=>s.name.startsWith('옆선 바깥'))!
  fire(b,context(a,v,extra),'use')
  expect([power(a,'바늘'),power(a,'바늘이')]).toEqual([1,0])
})

test('엄숙한 애도는 소모한 나비 종류를 적중 대상에 넘기고 부족 시 남은 코인을 취소한다',()=>{
  const {b,a,v}=scene(10110)
  const c=context(a,v,a.skills[1]!)
  expect([power(a,'산나비'),power(a,'죽은나비')]).toEqual([10,10])
  expect(specialCost(b,c,1)).toBe(true)
  fire(b,c,'hit',1)
  expect(power(v,'나비')+power(a,'산나비')).toBe(10)
  expect(count(v,'나비')+power(a,'죽은나비')).toBe(10)
  pay(a,'산나비',20);pay(a,'죽은나비',20)
  a.sp=20
  expect(specialCost(b,c,2)).toBe(false)
  expect(specialCost(b,c,3)).toBe(false)
  expect(power(a,'산나비')+power(a,'죽은나비')).toBe(20)
  expect(a.sp).toBe(5)
})
test('호넷의 산탄 변환, 포자 부여, 사망 시 페로몬과 다음 턴 포자 확산',()=>{
  const {b,a,v}=scene(10514)
  b.energy[0]=3;openTurn(b)
  pay(a,'포자탄[산탄]',6);a.sp=10
  const c=context(a,v,a.skills[1]!)
  expect(specialCost(b,c,1)).toBe(true)
  fire(b,c,'hit',1)
  expect([power(a,'포자탄[기본]'),a.sp,power(v,'포자')]).toEqual([8,8,3])
  hurt(b,v,1000,a);fire(b,c,'kill',1)
  expect(power(a,'충성 페로몬')).toBe(1)
  b.turn++
  const foe={...v,hp:500,state:freshState()}
  const m=context(a,foe,a.skills[0]!)
  expect(specialCost(b,m,1)).toBe(true)
  fire(b,m,'hit',1)
  expect(power(foe,'포자')).toBe(4)
})
test('주살【파】 소진 시 시전자의 붕괴 표식은 탐식 피해를 늘리고 턴 종료 때 사라진다',()=>{
  const {a,v,b}=scene(10212)
  grant(v,'주살【파】',3,false,false,a)
  for(let i=0;i<3;i++)onRupture(b,a,v,10)
  expect(power(v,'붕괴 표식')).toBe(1)
  const s={...a.skills[0]!,sin:3}
  const before=extraPercent(a,v,s)
  endUnique(b,v)
  expect(power(v,'붕괴 표식')).toBe(0)
  expect(before-extraPercent(a,v,s)).toBe(10)
})

test('염조불사전은 턴 내 후속 피해까지 막고 다음 턴 화상을 회복에 사용한다',()=>{
  const {b,a,v}=scene(10714)
  a.hp=a.max=100;a.breaks=[]
  // 일반 턴에는 투계의 복귀 보너스가 없다.
  expect(power(a,'화상')).toBe(0)
  grant(a,'화상',10)
  hurt(b,a,200,v);hurt(b,a,200,v)
  expect(a.hp).toBe(1)
  b.turn++;beginStatuses(b,a);openTurn(b)
  expect(a.hp).toBe(31);expect([power(a,'화상'),count(a,'화상')]).toEqual([0,0])
  b.turn++;beginStatuses(b,a);a.state.limit.returnTurn=b.turn;openTurn(b)
  expect([power(a,'화상'),count(a,'화상')]).toEqual([1,3])
  hurt(b,a,200,v);expect(a.hp).toBe(0)
})
test('불굴은 최초 치명타를 무효화하고 후속 피해를 1에서 막은 뒤 턴 종료에 회복한다',()=>{
  const {b,a,v}=scene(11116)
  a.max=100;a.hp=40;a.breaks=[]
  hurt(b,a,100,v);expect(a.hp).toBe(40)
  hurt(b,a,90,v);expect(a.hp).toBe(1)
  closeTurn(b);expect(a.hp).toBe(51)
})
test('앰플 활성화는 보유 조건을 확인하고 한 번만 발동한다',()=>{
  const {b,a,v}=scene(10605)
  b.energy[3]=5;openTurn(b)
  a.hp=10;a.max=100
  fire(b,context(a,v),'hurt')
  expect(a.hp).toBe(100)
  expect(power(a,'K사 앰플')).toBe(1)
  a.hp=10;fire(b,context(a,v),'hurt');expect(a.hp).toBe(10)
})
test('흑운검법은 사망 다음 턴 가장 느린 아군 한 명만 지원하고 세 번으로 제한한다',()=>{
  const {b,a,v}=scene(11208)
  b.energy[1]=5
  const mate=b.allies[1]!,fast=b.allies[2]!
  b.allies=[a,mate,fast];mate.speed=1;fast.speed=3
  a.hp=0;a.state.dead=b.turn
  grant(v,'출혈',7)
  openTurn(b)
  fire(b,context(mate,v),'hit',1)
  expect(v.state.next['공격 레벨 감소']).toBeUndefined()
  b.turn++;beginStatuses(b,mate);openTurn(b)
  fire(b,context(fast,v),'hit',1)
  expect(v.state.next['공격 레벨 감소']).toBeUndefined()
  for(let i=0;i<5;i++)fire(b,context(mate,v),'hit',1)
  expect(v.state.next['공격 레벨 감소']?.power).toBe(3)
})
test('외형 사망 시 마지막 공격자에게 파열을 남기고 부족한 네 종류만 채운다',()=>{
  const {b,a,v}=scene(10111)
  b.energy=[0,0,0,4,0,4,4];openTurn(b)
  hurt(b,a,10000,v);closeTurn(b)
  expect([power(v,'파열'),count(v,'파열')]).toEqual([5,3])
  expect(b.energy).toEqual([2,2,2,4,2,4,4])
})
test('스테이지 진입 시 보존 가호를 얻고 보존 소모와 초과 획득을 합쳐 턴당 30을 제한한다',()=>{
  const {a}=scene(10315)
  expect(power(a,'검은 신의 가호')).toBe(25)
  expect(count(a,'보존')).toBe(10)
  grant(a,'보존',13,true)
  expect(power(a,'검은 신의 가호')).toBe(40)
  pay(a,'보존',10,true)
  expect(power(a,'검은 신의 가호')).toBe(55)
})
test('불주먹은 잔량 50부터 과열 연료로 전환하며 연료를 중복 차감하지 않는다',()=>{
  const {b,a,v}=scene(11211)
  expect(power(a,'12구산 연료')).toBe(100)
  for(let i=0;i<2;i++)fire(b,context(a,v,a.skills[2]),'use')
  expect([power(a,'12구산 연료'),power(a,'과열 연료')]).toEqual([0,50])
  const c=context(a,v,a.skills[2]);fire(b,c,'use')
  expect(c.spent.fuel).toBe(25)
  expect(power(a,'과열 연료')).toBe(25)
})
test('검지 단말기는 첫 두 슬롯에만 지령 표식을 남긴다',()=>{
  const {b,a,v}=scene(10115)
  closeTurn(b);b.turn++
  for(const x of [...b.allies,...b.foes])beginStatuses(b,x)
  b.queue=Array.from({length:3},()=>({ally:{unit:a,skill:a.skills[0]!},target:v,guard:false}))
  openTurn(b)
  expect(b.queue.map(q=>!!q.marked)).toEqual([true,true,false])
  expect(b.foes.filter(x=>power(x,'지령 대상'))).toHaveLength(1)
})
test('팔레르모는 교본과 결투 고조의 합에 따라 위력과 피해량을 함께 올린다',()=>{
  const {b,a,v}=scene(10716)
  b.energy.fill(9);openTurn(b)
  const c=context(a,v,a.skills[0]);fire(b,c,'use')
  grant(a,'완성되어가는 교본',2);grant(v,'결투 고조',3)
  const d=context(a,v,a.skills[0]);fire(b,d,'use')
  expect(d.mods['피해량']!-(c.mods['피해량']??0)).toBe(30)
  expect(d.mods['합 위력']!-(c.mods['합 위력']??0)).toBe(1)
})

test('새벽 사무소의 정오는 파우스트 사망 다음 턴에 고독한 정오로 바뀐다',()=>{
  const {a,b}=scene(10216)
  const partner=b.allies[1]!
  partner.profile=11009
  openTurn(b)
  expect(power(partner,'정오')).toBe(1)
  a.hp=0;b.turn++;openTurn(b)
  expect(power(partner,'정오')).toBe(0)
  expect(power(partner,'고독한 정오')).toBe(1)
})
test('섕크 홍루는 마지막으로 기본 공격이 적중한 적에게만 점혈을 예약한다',()=>{
  const {a,v,b}=scene(10616)
  const last={...v,key:'last',state:freshState()}
  b.foes=[v,last]
  for(const x of b.foes)fire(b,context(a,x,a.skills[0]!), 'hit',1)
  fire(b,context(a,v),'end')
  expect(v.state.next['점혈 - 홍루']).toBeUndefined()
  expect(last.state.next['점혈 - 홍루']?.power).toBe(1)
})
test('예지안을 보유한 로쟈의 공격 뒤 팔레르모 원호는 턴당 한 번만 예약한다',()=>{
  const {b,v}=scene(10716)
  const u=b.allies[1]!
  u.profile=10916;grant(u,'예지안',1)
  const skill=u.skills[0]!
  for(let i=0;i<2;i++)afterAttack(b,{unit:u,skill},{...context(u,v,skill),landed:1},false)
  expect(b.queue.map(q=>q.ally?.skill.name)).toEqual(['팔레르모 스파다'])
})

test('오혈은 보유 자원이 충분하면 최초 치명상부터 해당 턴까지 체력을 1로 유지한다',()=>{
  const {a,v,b}=scene(10613)
  a.breaks=[];b.energy.fill(8);openTurn(b)
  hurt(b,a,a.max,v)
  expect(a.hp).toBe(1)
  expect(power(a,'오혈')).toBe(1)
  hurt(b,a,30,v);expect(a.hp).toBe(1)
  b.turn++;hurt(b,a,30,v);expect(a.hp).toBe(0)
})
test('고귀한 품격은 르루주 아군별로 한 번씩만 치명상을 막고 체력을 회복한다',()=>{
  const {a,b,v}=scene(11016)
  b.energy.fill(9);openTurn(b);grant(a,'고귀한 품격',1)
  for(const ally of b.allies.slice(1,3)){
    ally.tags='르루주';ally.hp=ally.max=101;ally.breaks=[]
    hurt(b,ally,110,v);expect(ally.hp).toBe(52)
    hurt(b,ally,110,v);expect(ally.hp).toBe(0)
  }
})
test('자식 교육은 파괴된 코인 적중을 제외하며 첫 합 승리와 정상 적중을 각각 센다',()=>{
  const {a,b,v}=scene(11115)
  b.allies[1]!.profile=10814
  const c=context(a,v,a.skills[0]!)
  fire(b,c,'use');fire(b,c,'win')
  fire(b,{...c,cracked:true},'hit',1)
  expect(power(a,'잘 봐둬라 딸!')).toBe(2)
  fire(b,c,'hit',1);fire(b,c,'hit',2)
  expect(power(a,'잘 봐둬라 딸!')).toBe(3)
})
test('포박이 없으면 3스킬로 부여하고 1스킬은 이미 부여된 포박만 증가시킨다',()=>{
  const {a,b,v}=scene(10615)
  const hit=(i:number)=>{
    const s=a.skills[i]!
    s.coins.forEach((_,j)=>fire(b,context(a,v,s),'hit',j+1))
  }
  hit(0);expect(power(v,'포박 [홍루]')).toBe(0)
  hit(2);expect(power(v,'포박 [홍루]')).toBe(1)
  expect(power(a,'압송 채비')).toBe(1)
  hit(0);expect(power(v,'포박 [홍루]')).toBeGreaterThan(1)
})
