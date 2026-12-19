import {costBeforeCoin} from '../src/core/skillTriggers'
import {test,expect} from 'vitest'
import {start,playAction,tick} from '../src/core/battle'
import {newGame,launch,enter} from '../src/core/game'
import {freshState,adjust,blocked} from '../src/core/fighter'
import {ego,enemy,identity,profiles,egos,enemies,effects} from '../src/core/data'
import {context,enterCombat,openTurn,fire,activateEgo} from '../src/core/effects'
import {beginStatuses,endStatuses,grant,pay,power,count,onHit,offense,defense,burst,hurt} from '../src/core/status'
import {caps,extraPercent} from '../src/core/unique'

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
test('카르마와 리듬은 턴 시작과 종료에 서로 다른 레벨 보정을 적용한다',()=>{
  const {a,b}=scene()
  const base=defense(a)
  grant(a,'카르마',120);grant(a,'리듬',8)
  beginStatuses(b,a)
  expect([offense(a),defense(a)-base,power(a,'취약')]).toEqual([5,-15,5])
  endStatuses(b)
  expect([offense(a),defense(a)-base]).toEqual([0,0])
})
test('과충전은 한 턴 동안 행동을 막고 해제 뒤 충전과 공격 위력을 예약한다',()=>{
  const {a,b}=scene()
  grant(a,'과충전',1)
  expect(blocked(a,b.turn)).toBe(true)
  endStatuses(b);b.turn++;beginStatuses(b,a)
  expect([blocked(a,b.turn),count(a,'충전'),power(a,'공격 위력 증가')]).toEqual([false,10,2])
})
test('행동 횟수와 관계없이 각력은 턴 단위로 감소한다',()=>{
  const {a,b}=scene()
  grant(a,'각력【오】',3)
  endStatuses(b);beginStatuses(b,a)
  expect([power(a,'각력【오】'),power(a,'도발치'),power(a,'신속')]).toEqual([2,6,2])
})
test('주살 신속은 속도가 10 이상인 공격자가 파열을 발동하면 소모된다',()=>{
  const {a,v,b}=scene()
  grant(v,'주살【신속】',1);grant(v,'파열',10);grant(v,'파열',1,true)
  a.speed=9;onHit(b,a,v)
  expect(power(v,'주살【신속】')).toBe(3)
  a.speed=10
  for(let j=0;j<3;j++)onHit(b,a,v)
  expect([power(v,'주살【신속】'),v.hp,count(v,'파열')]).toEqual([0,450,1])
})
test('잔향 최대치는 진동 폭발과 우울 피해를 발생시키고 재부여를 차단한다',()=>{
  const {a,v,b}=scene()
  grant(v,'침잠',10);grant(v,'잔향',29);v.mind='있음'
  onHit(b,a,v);grant(v,'잔향',1)
  expect([power(v,'잔향'),v.hp,v.state.staggerDamage]).toEqual([0,490,2])
})
test('고전압 외피가 소모되면 남은 보호막에 해당하는 충전만 복구한다',()=>{
  const {a,b}=scene()
  grant(a,'고전압 외피',3);hurt(b,a,6)
  expect(power(a,'고전압 외피')).toBe(2)
  endStatuses(b);beginStatuses(b,a)
  expect([power(a,'보호막'),count(a,'충전')]).toEqual([0,2])
})
test('기계 정신 적에게 정신력 변동을 적용하지 않는다',()=>{
  const {b,v}=scene()
  v.passives=enemy('E002-01').passives;v.mind='있음';openTurn(b)
  adjust(v,-35);expect(v.sp).toBe(0)
})
test('같은 편의 백화 보유자만 세고 자신은 제외한다',()=>{
  const {b,v}=scene()
  const list=enemy('E172-01').passives.filter(x=>x.name==='백화')
  for(const f of b.foes)f.passives=[]
  v.passives=list;b.foes[1]!.passives=list
  openTurn(b)
  expect(power(v,'공격 레벨 증가')).toBe(2)
  expect(power(v,'방어 레벨 증가')).toBe(2)
})
test('불꽃의 검은 색욕 앞면 적중 6회까지 화상을 부여한다',()=>{
  const {b,a,v}=scene()
  activateEgo(a,20205)
  const c=context(a,v,{...a.skills[0]!,sin:1,effects:[]})
  for(let i=0;i<9;i++)fire(b,c,'head',1)
  expect(power(v,'화상')).toBe(6)
  grant(v,'화상',1,true)
  endStatuses(b);b.turn++;beginStatuses(b,a);beginStatuses(b,v);openTurn(b)
  expect([v.hp,power(v,'화상'),count(v,'화상')]).toEqual([494,6,1])
  fire(b,context(a,v,c.skill),'head',1)
  expect(power(v,'화상')).toBe(7)
})
test('로직 아틀리에 탄환으로 세 번째 스킬을 교체하고 한 번만 지불한다',()=>{
  const {a,b,v,g}=scene(10711)
  grant(a,'집중【저격】',3)
  b.queue=[{ally:{unit:a,skill:a.skills[2]!},target:v,guard:false}]
  const action=Array.from(playAction(g,b))
  expect(action[0]?.ally?.skill.name).toBe('로직 아틀리에제 고속분쇄탄')
  expect([power(a,'탄환 - 로직 아틀리에'),power(a,'집중【저격】')]).toEqual([0,0])
})
test('가호와 절망이 교체되며 실제로 음수 코인 스킬을 사용한다',()=>{
  const {a,b,v,g}=scene(10913)
  grant(a,'충전',5,true)
  expect(power(a,'깊은 눈물')).toBe(5)
  a.sp=-30;openTurn(b)
  b.queue=[{ally:{unit:a,skill:a.skills[0]!},target:v,guard:false}]
  const beat=playAction(g,b).next().value
  expect(beat&&beat.ally?.skill.coins[0]).toBeLessThan(0)
  expect(power(a,'가호')).toBe(0)
  a.sp=24;openTurn(b)
  expect([power(a,'절망'),power(a,'지키는 검')]).toEqual([0,3])
})
test('태너리 추가 공격이 기본 공격의 뒤에 한 번만 발생한다',()=>{
  const {g,a,b,v}=scene(10117)
  grant(a,'규칙위반에의하는벌칙',3)
  b.queue=[{ally:{unit:a,skill:a.skills[0]!},target:v,guard:false}]
  tick(g,b)
  expect(b.queue[0]?.ally?.skill.name).toBe('퍼니싱 버니싱 피니싱')
  tick(g,b)
  expect(b.queue).toHaveLength(0)
})
test('고유 상태의 위력 상한 및 턴당 획득 한도를 넘을 수 없다',()=>{
  const {a}=scene()
  for(const [key,limit] of Object.entries(caps)){
    a.state=freshState()
    grant(a,key,1200);grant(a,key,1200)
    expect(power(a,key),key).toBeLessThanOrEqual(limit)
  }
  a.state=freshState();grant(a,'꽃잎',11);grant(a,'꽃잎',11)
  expect(power(a,'꽃잎')).toBe(15)
})
test('엑셀로부터 생성된 모든 규칙 참조가 유효하며 적과 아군 모두 계산 가능한 수치를 유지한다',()=>{
  const {a,b,v}=scene()
  const steps=profiles.flatMap(i=>[...i.steps.flat(),...i.extra.flatMap(Object.values),...i.passives])
  const rows=[...steps,...egos.flatMap(e=>[e.awake,e.corrode,...e.passives]),...enemies.flatMap(e=>[...e.skills,...e.passives])]
  expect(rows.flatMap(x=>x?.effects??[]).every(i=>effects[i]&&Number.isFinite(effects[i]!.amount))).toBe(true)
  for(const r of effects){
    a.state=freshState();v.state=freshState();a.hp=a.max;v.hp=v.max
    const ctx=context(a,v,{...ego(20101).awake,effects:[effects.indexOf(r)]})
    fire(b,ctx,r.at,r.coin);burst(b,a,v)
    expect([a.hp,a.sp,v.hp,v.sp,...Object.values(ctx.mods),...Object.values(a.state.now).map(t=>t.power)].every(Number.isFinite),r.key).toBe(true)
  }
})

test('199종의 실제 동기화 IV 인격을 3턴씩 교전시켜 유효한 체력과 상태를 유지한다',()=>{
  for(const profile of profiles){
    const {a,b,g,v}=scene(profile.id)
    b.energy.fill(50)
    v.max=v.hp=3000
    for(let turn=0;turn<3&&v.hp&&a.hp;turn++){
      b.turn=turn+1
      if(turn){beginStatuses(b,a);beginStatuses(b,v)}
      b.queue=[{ally:{unit:a,skill:a.skills[turn]!},target:v,guard:false}]
      openTurn(b)
      for(let n=0;n<10&&b.queue.length;n++)tick(g,b)
      expect(b.queue.length,String(profile.id)).toBe(0)
      endStatuses(b)
      for(const unit of [a,v]){
        expect(unit.hp>=0&&unit.hp<=unit.max&&Math.abs(unit.sp)<=45,String(profile.id)).toBe(true)
        for(const stack of Object.values(unit.state.now))expect(stack.power>=0&&stack.count>=0,String(profile.id)).toBe(true)
      }
    }
  }
})

test('마침표 홍루의 마지막 탄환은 적중 효과를 발동하고 다음 빈 탄창 코인은 공격만 유지한다',()=>{
  const {a,b,v}=scene(10611)
  expect(power(a,'탄환')).toBe(18)
  a.state.now['탄환']!.power=1
  const c=context(a,v,a.skills[0])
  for(const i of [2,3]){
    expect(costBeforeCoin(b,c,i)).toBe(true)
    fire(b,c,'coin',i)
    fire(b,c,'hit',i)
    expect(power(a,'호흡')).toBe(2)
    expect(power(a,'탄환')).toBe(0)
  }
  c.skill=a.skills[1]
  expect(costBeforeCoin(b,c,1)).toBe(true)
  fire(b,c,'hit',1)
  expect(power(a,'호흡')).toBe(4)
})
test('생체 재료가 10 이상일 때만 소모하고 실제 소모량과 누적 소모에 따라 보너스를 적용한다',()=>{
  const {a,b,v}=scene(10215)
  expect(count(a,'생체 재료')).toBe(2)
  grant(a,'생체 재료',7,true)
  const c=context(a,v,a.skills[1])
  fire(b,c,'use')
  expect(c.mods['합 위력']??0).toBe(0)
  expect(count(a,'생체 재료')).toBe(9)
  c.hitShield=true
  fire(b,c,'after')
  expect(count(a,'생체 재료')).toBe(14)
  const d=context(a,v,a.skills[2])
  fire(b,d,'use')
  expect([d.mods['최종 위력'],d.mods['피해량'],count(a,'생체 재료'),power(a,'생체 재료')]).toEqual([2,42,0,2])
})
test('표류 관성은 사용과 적중 때 각 5를 소모하고 누적 10에 위력이 오른다',()=>{
  const {a,b,v}=scene(10917)
  grant(a,'표류 관성',10,true)
  const c=context(a,v,a.skills[2])
  fire(b,c,'use')
  expect(count(a,'표류 관성')).toBe(5)
  grant(v,'진동',6);grant(v,'진동',4,true)
  fire(b,c,'hit',3)
  expect([count(a,'표류 관성'),power(a,'표류 관성'),count(v,'진동')]).toEqual([0,2,3])
})

test('뭉게뭉게와 내연기관은 연기를 추가 획득하고 받는 피해 대신 주는 피해를 늘린다',()=>{
  const {a,b,v}=scene()
  v.passives=enemy('E026-01').passives
  openTurn(b)
  const out=extraPercent(v,a,v.skills[0]!),incoming=extraPercent(a,v,a.skills[0]!)
  grant(v,'연기',2)
  expect(power(v,'연기')).toBe(3)
  expect(extraPercent(v,a,v.skills[0]!)-out).toBe(15)
  expect(extraPercent(a,v,a.skills[0]!)).toBe(incoming)
})
test('르누아르 원단은 첫 등장에만 받고 보존 누적 소모 5와 10에서 각각 강화된다',()=>{
  const {b,v}=scene()
  v.passives=enemy('E081-01').passives.slice(0,2)
  enterCombat(b);openTurn(b)
  expect([power(v,'르누아르 우스티드 원단'),power(v,'보호막')]).toEqual([5,35])
  grant(v,'보존',10,true)
  pay(v,'보존',4,true);pay(v,'보존',6,true)
  expect([power(v,'르누아르 우스티드 원단'),power(v,'보존')]).toEqual([7,2])
})
test('규율 집행은 진동 폭발 다음 턴에만 공격 위력과 피해량 증가를 준다',()=>{
  const {a,b,v}=scene()
  v.passives=enemy('E007-02').passives
  openTurn(b);grant(a,'진동',1);burst(b,v,a)
  expect(power(v,'공격 위력 증가')).toBe(0)
  for(const expected of [1,0]){
    endStatuses(b);b.turn++;beginStatuses(b,v);openTurn(b)
    expect([power(v,'공격 위력 증가'),power(v,'피해량 증가')]).toEqual([expected,expected])
  }
})
