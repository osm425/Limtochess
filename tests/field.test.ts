import {expect,test} from 'vitest'
import {newGame,enter,launch} from '../src/core/game'
import {start,tick,reserve,playAction} from '../src/core/battle'
import {BattleClock} from '../src/core/clock'
import {motionDuration} from '../src/art/attacks'
import {starter} from '../src/core/data'
import {arena} from '../src/views'

function setup(seed=47){
  const g=newGame(seed)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  launch(g)
  const b=start(g)
  return {g,b,clock:new BattleClock(g,b,motionDuration)}
}

test('합을 한 번씩 판정하고 마지막 타격 시점까지 대상 체력을 보존한다',()=>{
  const {g,b}=setup()
  const l=b.allies[0]!,r=b.foes[0]!,hp=r.hp
  b.queue=[{ally:{unit:l,skill:{...l.skills[0]!,base:42,coins:[1,1]}},
    foe:{unit:r,skill:{...r.skills[0]!,base:1,coins:[0,0]}},target:l,guard:false}]
  const action=playAction(g,b)
  expect(action.next().value).toMatchObject({phase:'rush',left:l,right:r})
  expect(action.next().value).toMatchObject({phase:'clash',round:1,leftCoins:2,rightCoins:1})
  expect(action.next().value).toMatchObject({phase:'clash',round:2,leftCoins:2,rightCoins:0})
  expect(action.next().value).toMatchObject({phase:'windup'})
  expect(r.hp).toBe(hp)
  expect(action.next().value).toMatchObject({phase:'strike'})
  expect(r.hp).toBe(hp-b.last!.damage[r.key]!)
  expect(action.next().done).toBe(true)
})
test('전장에 배치한 전투원의 동작은 프레임 간격이 달라도 같은 결과로 끝난다',()=>{
  for(const dt of [16,65,371]){
    const {g,b,clock}=setup()
    const ref=setup()
    expect(clock.advance(1999)).toBe(false)
    expect(clock.advance(1)).toBe(true)
    expect(clock.beat?.phase).toBe('rush')
    let limit=20000
    while(g.phase==='battle'&&limit-->0)clock.advance(dt)
    while(ref.g.phase==='battle'&&limit-->0)tick(ref.g,ref.b)
    expect(limit).toBeGreaterThan(0)
    expect(g).toEqual(ref.g)
    expect(b.logs).toEqual(ref.b.logs)
  }
})
test('종료 유예 중 E.G.O를 추가해도 남은 시간 뒤에 다음 턴이 시작된다',()=>{
  const {g,b,clock}=setup()
  const skill=starter(0)
  b.energy=skill.cost.slice()
  b.queue=[]
  clock.advance(2000)
  expect(b.step).toBe('end')
  clock.advance(1200)
  expect(reserve(b,0,skill.id,0)).toBe(true)
  clock.advance(0)
  expect(clock.beat?.ego).toBe(skill.name)
  clock.advance(590+820)
  expect(b.step).toBe('end')
  clock.advance(299)
  expect(b.turn).toBe(1)
  clock.advance(1)
  expect(b.turn).toBe(2)
  expect(arena(g,b,true,1,-1)).toContain('class="paths"')
})
test('행동 직전 사라진 대상을 다른 생존자로 바꾸면 접근과 타격 대상도 바뀐다',()=>{
  const {g,b}=setup()
  const unit=b.allies[0]!,target=b.foes[0]!
  target.hp=0
  b.queue=[{ally:{unit,skill:unit.skills[0]!},target,guard:false}]
  const [rush,,strike]=[...playAction(g,b)]
  expect(rush?.right).toBe(b.foes[1])
  expect(strike?.right.key).toBe(b.last?.to)
})
