import {expect, test} from 'vitest'
import {egos, ego, enemy, enemies, identity, maxHp, profiles, starter} from '../src/core/data'
import {buy, current, enter, launch, newGame, retreat, setEgo} from '../src/core/game'
import {reserve, start, tick} from '../src/core/battle'
import {adjust, chance, morale} from '../src/core/fighter'
import {risk, validTargets} from '../src/core/ego'

function setup(){
  const g=newGame(12)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  g.energy.fill(30)
  launch(g)
  return {g,b:start(g)}
}
test('엑셀 연결 및 단계별 위력, 코인 부호, E.G.O 비용',()=>{
  expect(profiles.length).toBeGreaterThanOrEqual(199)
  expect(egos.length).toBeGreaterThanOrEqual(118)
  expect(enemies.length).toBeGreaterThanOrEqual(499)
  expect(maxHp(65,10101)).toBe(233)
  expect(identity(10101).steps.map(t=>t[0]!.base)).toEqual([2,2,3,4])
  expect(ego(20101)).toMatchObject({cost:[1,0,3,0,0,0,0],sp:10,awake:{base:18,coins:[6]}})
  expect(ego(20106).corrode?.coins).toEqual([-6])
  expect(enemy('E112-01')).toMatchObject({mind:'있음',panic:'압도'})
  for(const x of profiles){
    expect(x.steps).toHaveLength(4)
    for(const t of x.steps)expect(t.slice(0,2).every(s=>!!s?.coins.length)).toBe(true)
  }
})
test('동일 가격의 서로 다른 인격은 합치지 않고, E.G.O는 등급별 교체',()=>{
  const g=newGame(3);enter(g,0);g.coins=100
  const p=profiles.find(x=>x.owner===0&&x.id!==g.team[0]!.active&&x.cost===identity(g.team[0]!.active).cost)!
  g.offers=[{owner:0,kind:'identity',cost:p.cost,id:p.id,sold:false},{owner:0,kind:'ego',id:20106,cost:2,sold:false}]
  buy(g,0);buy(g,1)
  expect(g.team[0]!.bag).toHaveLength(2)
  expect(g.team[0]!.selected).toEqual([20106])
  setEgo(g,20101)
  expect(g.team[0]!.selected).toEqual([20101])
  expect(g.team[0]!.owned).toHaveLength(2)
})
test('합 횟수별 정신력, 고정 0, 앞면 확률 한계',()=>{
  const {b}=setup()
  const u=b.allies[0]!,e=b.foes[0]!
  u.rules=identity(10101).sanity
  morale(u,'합 승리',e,3)
  expect(u.sp).toBe(14)
  adjust(u,90);expect(chance(u)).toBeCloseTo(.95)
  adjust(u,-200);expect(chance(u)).toBeCloseTo(.05)
  e.mind='0 고정';adjust(e,10);expect(e.sp).toBe(0)
  expect([-22,-23,-33,-34,-44,-45].map(risk)).toEqual([0,.25,.25,.75,.75,1])
})
test('일반 스킬로 한 종류만 획득, 비용 부족 시 전혀 차감하지 않음',()=>{
  const {g,b}=setup()
  b.energy.fill(0)
  const action=b.queue[0]!
  tick(g,b)
  expect(b.energy[action.ally!.skill.sin]).toBe(1)
  expect(b.energy.reduce((x,y)=>x+y)).toBe(1)
  b.energy=[1,1,2,5,5,5,5]
  expect(reserve(b,0,20101,0)).toBe(false)
  expect(b.energy).toEqual([1,1,2,5,5,5,5])
})
test('지불한 죄악별 비용과 정신력은 적 전멸로 취소 시 반환',()=>{
  const {g,b}=setup()
  const u=b.allies[0]!
  expect(reserve(b,0,20101,0)).toBe(true)
  expect(u.sp).toBe(-10)
  expect(b.energy).toEqual([29,30,27,30,30,30,30])
  b.foes.forEach(v=>v.hp=0)
  tick(g,b)
  expect(u.sp).toBe(0)
  expect(b.energy).toEqual(g.energy)
  tick(g,b)
  expect(g.summary?.outcome).toBe('clear')
})
test('같은 수감자의 서로 다른 E.G.O 예약과 안정 오버클록, 광역 빈자리 유지',()=>{
  const {g,b}=setup()
  const u=b.allies[0]!,extra=ego(20106)
  u.egos.push(extra.id)
  expect(reserve(b,0,20101,1)).toBe(true)
  expect(reserve(b,0,extra.id,0,true)).toBe(true)
  const c=b.queue[1]!.cast!
  expect(c.mode).toBe('안정 오버클록')
  expect(c.payment).toEqual([0,0,5,0,5,0,0])
  expect(u.sp).toBe(-33)
  const fixed=c.targets.slice()
  expect(fixed.length).toBe(3)
  fixed[0]!.hp=0
  expect(validTargets(b,c)).toEqual(fixed.slice(1))
  fixed.forEach(v=>v.hp=0)
  expect(validTargets(b,c).every(x=>x.hp>0)).toBe(true)
  retreat(g)
  expect(g.energy).toEqual(Array(7).fill(30))
  expect(current(g).foes.every(x=>x.hp===x.max)).toBe(true)
})
test('특수 침식 두 종류는 적을 우선하고, 표적은 예약 직후 고정',()=>{
  for(const id of [20303,20502]){
    const {b}=setup()
    const owner=ego(id).owner,u=b.allies[owner]!
    u.egos.push(id);u.sp=-40
    expect(reserve(b,owner,id,0)).toBe(true)
    const cast=b.queue[0]!.cast!
    expect(cast.mode).toBe('침식')
    expect(cast.targets.every(x=>x.enemy)).toBe(true)
    const snapshot=cast.targets.map(x=>x.key)
    b.foes.forEach(v=>{v.speed+=2;v.hp=1})
    expect(validTargets(b,cast).map(x=>x.key)).toEqual(snapshot)
  }
})
test('각성 후 철수하면 자원과 출전 정신력 복구',()=>{
  const {g,b}=setup()
  reserve(b,0,starter(0).id,0)
  tick(g,b);retreat(g);launch(g)
  const retry=start(g)
  expect(retry.allies[0]!.sp).toBe(0)
  expect(retry.energy).toEqual(Array(7).fill(30))
})


test('턴 시작 시 패닉과 자동 침식은 장착 목록에 따라 갈린다',()=>{
  const {g}=setup()
  const m=g.team[0]!
  m.bag[0]!.sp=-45
  const panic=start(g)
  expect(panic.allies[0]!.panicTurn).toBe(1)
  expect(panic.queue.some(q=>q.ally?.unit.owner===0)).toBe(false)
  m.selected=[20106]
  const b=start(g)
  expect(b.queue[0]?.cast?.mode).toBe('침식')
  expect(b.queue[0]?.cast?.payment).toEqual(Array(7).fill(0))
  expect(b.energy).toEqual(g.energy)
})
test('불안정 오버클록은 통상 자원만 보유해도 예약 가능하고 비용을 두 번 차감하지 않는다',()=>{
  const {b}=setup()
  const e=ego(20106)
  b.allies[0]!.egos=[e.id]
  b.energy=e.cost.slice()
  expect(reserve(b,0,e.id,0,true)).toBe(true)
  expect(b.queue[0]!.cast?.mode).toBe('불안정 오버클록')
  expect(b.energy).toEqual(Array(7).fill(0))
  expect(b.allies[0]!.sp).toBe(-e.rage)
})
test('승리 후 양수 정신력과 남은 죄악 자원만 이월',()=>{
  const {g,b}=setup()
  b.energy=[1,3,4,2,1,0,8]
  b.allies[0]!.sp=-30
  b.allies[1]!.sp=35
  b.foes.forEach(x=>x.hp=0)
  tick(g,b);tick(g,b)
  expect(g.energy).toEqual(b.energy)
  expect(g.team[0]!.bag[0]!.sp).toBe(0)
  expect(g.team[1]!.bag[0]!.sp).toBe(35)
})
