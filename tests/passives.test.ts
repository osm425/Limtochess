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
