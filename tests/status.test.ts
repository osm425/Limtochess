import {expect,test} from 'vitest'
import {enter,launch,newGame} from '../src/core/game'
import {playGroup,start,tick} from '../src/core/battle'
import {effects,ego,enemy,identity} from '../src/core/data'
import {activateEgo,context,enterCombat,fire,openTurn} from '../src/core/effects'
import {beginStatuses,bleed,burst,changeTremor,clashPower,coinPower,count,critical,defense,endStatuses,grant,pay,hasForm,hurt,onHit,power} from '../src/core/status'
import {arena,fighterInfo} from '../src/views'

function setup(){
  const g=newGame(47)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  launch(g)
  const b=start(g)
  const a=b.allies[0]!,v=b.foes[0]!
  v.sins=Array(7).fill(1)
  v.hp=v.max=500
  return {g,b,a,v}
}
test('실제 인격과 적의 코인 번호와 앞면 조건을 구분한다',()=>{
  const {a,v,b}=setup()
  const skill=identity(10101).steps[0]![0]!
  const ctx=context(a,v,skill)
  fire(b,ctx,'tail',1);fire(b,ctx,'head',2)
  expect(power(v,'침잠')).toBe(0)
  fire(b,ctx,'head',1)
  expect(power(v,'침잠')).toBe(1)
  const attack=enemy('E168-01').skills.find(s=>s.name==='연속 찌르기')!
  fire(b,context(v,a,attack),'head',2)
  expect(count(a,'출혈')).toBe(1)
})
test('화상은 턴 종료, 출혈은 코인을 굴릴 때, 파열과 침잠은 적중 시에 소모된다',()=>{
  const {a,v,b}=setup()
  v.mind='있음';v.sp=0
  for(const k of ['화상','출혈','파열','침잠'])grant(v,k,5)
  bleed(b,v)
  expect(v.hp).toBe(495)
  expect(power(v,'출혈')).toBe(0)
  onHit(b,a,v)
  expect([v.hp,v.sp]).toEqual([490,-5])
  v.mind='없음';v.sins[4]=2
  grant(v,'침잠',6);onHit(b,a,v)
  expect(v.hp).toBe(478)
  endStatuses(b)
  expect([v.hp,power(v,'화상')]).toEqual([473,0])
})
test('화상으로 마지막 적이 사망하면 다음 턴을 만들지 않는다',()=>{
  const {g,b,v}=setup()
  b.foes=[v];v.hp=1;grant(v,'화상',3,false,false,b.allies[0])
  b.queue=[];b.step='end';tick(g,b)
  expect(v.hp).toBe(0)
  expect(g.phase).not.toBe('battle')
})
test('호흡 크리티컬과 마비가 실제로 소모된다',()=>{
  const {b,a}=setup()
  grant(a,'호흡',20)
  expect(critical(b,a)).toBe(true)
  expect(critical(b,a)).toBe(false)
  grant(a,'마비',1)
  expect([coinPower(a,7),coinPower(a,7)]).toEqual([0,7])
})
test.each([[9,9,0],[10,0,1],[15,0,2],[23,5,2]])('차원의 틈 사용 시 충전 %i의 지불과 강화', (stock,left,bonus)=>{
  const {a,v,b}=setup()
  const skill=identity(10106).steps[3]!.find(s=>s?.name==='차원의 틈')!
  const ctx=context(a,v,skill)
  grant(a,'충전',stock,true)
  fire(b,ctx,'use')
  expect([count(a,'충전'),ctx.mods['코인값']??0]).toEqual([left,bonus])
})
test('진폭 변환은 교체되고 얽힘은 턴 종료까지 함께 폭발한다',()=>{
  const {b,a,v}=setup()
  grant(v,'진동',20);grant(v,'진동',3,true)
  changeTremor(v,'사슬')
  expect(clashPower(v)).toBe(-2)
  changeTremor(v,'붕괴')
  expect(clashPower(v)).toBe(0)
  expect(defense(v)).toBe(v.defense-5)
  changeTremor(v,'반향',true);changeTremor(v,'작열',true)
  grant(v,'화상',6)
  burst(b,a,v)
  expect([v.hp,v.state.staggerDamage,count(v,'화상')]).toEqual([467,20,0])
  endStatuses(b)
  expect(hasForm(v,'붕괴')).toBe(false)
  expect(count(v,'진동')).toBe(3)
  expect(new Set(effects.map(r=>r.variant).filter(Boolean)).size).toBeGreaterThanOrEqual(10)
})
test('E.G.O 적중 시 아군 전체에 다음 턴 신속을 예약하고 적에게 속박을 예약한다',()=>{
  const {b,a,v,g}=setup()
  const e=ego(20101)
  activateEgo(a,e.id);activateEgo(a,e.id)
  expect(a.state.ego).toEqual([e.id])
  fire(b,context(a,v,e.awake),'hit',1)
  expect(b.allies.every(x=>x.state.next['신속']?.power===3)).toBe(true)
  expect(power(v,'속박')).toBe(0)
  expect(fighterInfo(v)).toContain('다음 턴 · 속박')
  expect(arena(g,b,true,1,-1)).toContain('battleStatus')
  endStatuses(b);beginStatuses(b,v)
  expect(power(v,'속박')).toBe(2)
  endStatuses(b)
  expect(power(v,'속박')).toBe(0)
})
test('서포트는 사망 다음 턴부터 보유 자원이 충족된 경우에만 연결된다',()=>{
  const {a,b,v}=setup()
  a.passives=identity(10711).passives.filter(p=>p.support&&p.high===4)
  b.energy[5]=5
  hurt(b,a,a.hp,v)
  openTurn(b)
  expect(b.allies.every(m=>!m.support?.length)).toBe(true)
  b.turn++;b.energy[5]=4;openTurn(b)
  expect(b.allies.every(m=>!m.support?.length)).toBe(true)
  const shooter=b.allies[1]!
  grant(shooter,'탄환',1)
  grant(b.allies[2]!,'탄환',3)
  b.energy[5]=5;openTurn(b)
  expect(shooter.support?.some(x=>x.passive.name==='감적수')).toBe(true)
  fire(b,context(shooter,v,identity(10101).steps[3]![0]!),'use')
  expect(count(shooter,'호흡')).toBe(0)
  const shot=identity(10703).steps[3]![0]!
  fire(b,context(shooter,v,shot),'use')
  expect(count(shooter,'호흡')).toBe(4)
  fire(b,context(shooter,v,shot),'use')
  expect(count(shooter,'호흡')).toBe(6)
  expect(b.allies.filter(m=>count(m,'호흡')>0)).toHaveLength(1)
})

function paired(global=false){
  const {g,b}=setup()
  b.queue=[0,1].map(i=>{
    const unit=b.allies[i]!,foe=b.foes[i]!
    foe.max=foe.hp=500
    grant(foe,'파열',8);grant(unit,'출혈',1)
    const skill={...ego(20101).awake,base:30,coins:[1],effects:global?ego(20101).awake.effects:identity(10101).steps[0]![0]!.effects}
    return {ally:{unit,skill},foe:{unit:foe,skill:{...foe.skills[0]!,weight:1,free:false,base:1,coins:[1],effects:[]}},target:unit,guard:false}
  })
  return {g,b}
}
test('동시 합의 상태와 피해가 순차 판정과 같고 예측이 원본에 유출되지 않는다',()=>{
  const {g,b}=paired(),ref=paired()
  const seq=playGroup(g,b)
  expect(seq.next().value).toHaveLength(2)
  expect(power(b.foes[0]!,'파열')).toBe(8)
  Array.from(seq)
  tick(ref.g,ref.b);tick(ref.g,ref.b)
  const snapshot=(x:typeof b)=>[...x.allies,...x.foes].map(u=>[u.hp,u.sp,u.state])
  expect(snapshot(b)).toEqual(snapshot(ref.b))
  expect(b.rng()).toBe(ref.b.rng())
})
test('한 명을 타격해도 진영 전체에 버프를 주는 합은 분리한다',()=>{
  const {g,b}=paired(true)
  expect(playGroup(g,b).next().value).toHaveLength(1)
  expect(b.queue).toHaveLength(1)
  expect(b.allies.every(x=>!x.state.next['신속'])).toBe(true)
})

test('두 상태의 합이 조건을 충족할 때만 코인값이 오른다',()=>{
  const {a,b,v}=setup()
  const skill=identity(10114).steps[3]!.find(s=>s?.name==='베어 무너뜨리리')!
  const ctx=context(a,v,skill)
  grant(v,'진동',3);grant(v,'파열',1);fire(b,ctx,'use')
  expect(ctx.mods['코인값']).toBeUndefined()
  grant(v,'파열',1);fire(b,ctx,'use')
  expect(ctx.mods['코인값']).toBe(1)
})
test('충전을 지불한 스킬만 3코인에서 소모량에 비례해 파열을 부여한다',()=>{
  const {a,b,v}=setup()
  const skill=identity(10106).steps[3]!.find(s=>s?.name==='차원의 틈')!
  grant(a,'충전',15,true)
  const ctx=context(a,v,skill)
  fire(b,ctx,'use')
  fire(b,context(a,v,skill),'hit',3)
  expect(power(v,'파열')).toBe(0)
  fire(b,ctx,'hit',3)
  expect(power(v,'파열')).toBe(9)
})
test('충전 역장의 보호막이 피해를 흡수하고 남은 수치만 다음 턴 충전으로 전환한다',()=>{
  const {a,b}=setup()
  a.label='LCB';a.tags='LCB'
  grant(a,'충전 역장',3)
  const hp=a.hp
  hurt(b,a,4)
  expect([a.hp,power(a,'보호막'),power(a,'충전 역장')]).toEqual([hp,5,2])
  endStatuses(b);beginStatuses(b,a)
  expect([power(a,'보호막'),count(a,'충전')]).toEqual([0,2])
})
test('나비는 턴 종료 시 침잠을 부여하고 산나비가 죽은나비로 바뀐다',()=>{
  const {a,v,b}=setup()
  grant(v,'나비',8)
  a.sp=0
  onHit(b,a,v)
  expect(a.sp).toBe(2)
  endStatuses(b)
  expect([power(v,'나비'),count(v,'나비'),power(v,'침잠')]).toEqual([0,8,8])
  endStatuses(b)
  expect(v.state.now['나비']).toBeUndefined()
})
test('K사 앰플의 턴 시작 사망으로 적이 전멸해도 빈 전투를 계획하지 않는다',()=>{
  const {g,b,v}=setup()
  b.foes=[v];b.queue=[];b.step='end'
  grant(v,'K사 앰플',4,false,true)
  tick(g,b)
  expect(v.hp).toBe(0)
  tick(g,b)
  expect(g.phase).not.toBe('battle')
})

test('어느날 갑자기는 다섯 후보 중 하나에만 위력 10을 부여한다',()=>{
  const {a,v,b}=setup()
  fire(b,context(a,v,ego(21201).awake),'hit',1)
  const powers=['화상','출혈','진동','파열','침잠'].map(k=>power(v,k))
  expect(powers.filter(n=>n>0)).toEqual([10])
})
test('홍적의 공명 조건과 후속 코인은 앞선 코인에서 부여된 부적을 참조한다',()=>{
  const {a,v,b}=setup()
  b.resonance![3]=4
  const ctx=context(a,v,ego(20308).awake)
  fire(b,ctx,'hit',1)
  expect(power(v,'얽혀버린 저주 부적')).toBe(8)
  fire(b,ctx,'hit',2)
  expect(power(v,'파열')).toBe(4)
})

test('전류 해체는 스킬로 소비한 충전 10회마다 위력을 높이며 자연 감소는 제외한다',()=>{
  const {a,b}=setup()
  a.live=identity(10210).passives.filter(p=>p.name==='전류 해체'&&p.high===4)
  grant(a,'충전',11,true)
  pay(a,'충전',9,true)
  endStatuses(b)
  expect([power(a,'충전'),count(a,'충전')]).toEqual([1,1])
  pay(a,'충전',1,true)
  expect([power(a,'충전'),count(a,'충전')]).toEqual([2,0])
})

test('혈찬은 양측에서 받은 출혈 피해를 합치며 경혈을 얻고 나면 다시 소모할 수 없다',()=>{
  const {a,v,b}=setup()
  a.passives=identity(10310).passives.filter(p=>!p.support&&p.high===4)
  enterCombat(b)
  expect(b.blood).toBe(0)
  grant(v,'출혈',18)
  grant(a,'출혈',7)
  bleed(b,a);bleed(b,v)
  expect(b.blood).toBe(25)
  const skill=identity(10310).steps[3]![0]!
  fire(b,context(a,v,skill),'use')
  expect([b.blood,power(a,'경혈'),power(a,'출혈')]).toEqual([0,5,0])
  fire(b,context(a,v,skill),'use')
  expect([power(a,'경혈'),power(a,'출혈')]).toEqual([5,5])
})
test('혈찬 축적이 걸린 합은 동시 합 예측에 자원을 중복 반영하지 않는다',()=>{
  const {g,b}=paired()
  b.blood=0
  const seq=playGroup(g,b)
  expect(seq.next().value).toHaveLength(1)
  expect(b.blood).toBe(0)
  Array.from(seq)
  expect(b.blood).toBe(1)
})

test('마침표 홍루는 전투 진입 시 일반 탄환 18발을 받는다',()=>{
  const {a,b}=setup()
  a.profile=10611
  a.passives=identity(10611).passives.filter(p=>!p.support&&p.high===4)
  delete a.state.now['탄환']
  enterCombat(b)
  expect(power(a,'탄환')).toBe(18)
  openTurn(b)
  expect(power(a,'탄환')).toBe(18)
})
