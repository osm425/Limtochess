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
test('합마다 양쪽 실제 코인 결과를 표시하고 이번에 깨진 코인과 이전에 깨진 코인을 구분한다',()=>{
  const {g,b}=setup()
  const l=b.allies[0]!,r=b.foes[0]!
  b.queue=[{ally:{unit:l,skill:{...l.skills[0]!,effects:[],base:42,coins:[2,-1]}},
    foe:{unit:r,skill:{...r.skills[0]!,effects:[],base:1,coins:[0,0]}},target:l,guard:false}]
  const action=playAction(g,b)
  const rush=action.next().value
  if(!rush)throw Error('접근 연출 누락')
  expect(arena(g,b,false,1,-1,rush).match(/aria-label="판정 전"/g)).toHaveLength(4)
  const rolls=[0,.99,.99,0, .99,0,.99]
  b.rng=Object.assign(()=>rolls.shift()!,{clone:()=>b.rng})
  const first=action.next().value,second=action.next().value
  if(first?.phase!=='clash'||second?.phase!=='clash')throw Error('합 연출 누락')
  expect(first.leftFaces).toEqual([true,false])
  expect(first.rightFaces).toEqual([false,true])
  expect(second.leftFaces).toEqual([false,true])
  expect(second.rightFaces).toEqual([false,'skipped'])
  expect(first.av-second.av).toBe(3)
  const labels=(beat:typeof first)=>[...arena(g,b,false,1,-1,beat).matchAll(/class="combatCoin coinFace[^"]*" role="img" aria-label="([^"]+)"/g)].map(m=>m[1])
  expect(labels(first)).toEqual(['앞면','뒷면','뒷면','앞면 · 합 패배로 파괴'])
  expect(labels(second)).toEqual(['뒷면','앞면','뒷면 · 합 패배로 파괴','판정 생략'])
  expect(rolls).toHaveLength(0)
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
  clock.advance(0)
  expect(clock.beat?.phase).toBe('strike')
  clock.advance(820)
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

test('각 코인에 도달한 뒤에만 굴려 피해와 마비를 차례로 반영한다',()=>{
  const {g,b}=setup()
  const unit=b.allies[0]!,target=b.foes[0]!
  target.hp=target.max=1000;target.breaks=[]
  const skill={...unit.skills[0]!,coins:[2,4,6],base:15,weight:1,effects:[]}
  b.queue=[{ally:{unit,skill},target,guard:false}]
  unit.state.now['마비']={power:2,count:1}
  const clock=new BattleClock(g,b,()=>100)
  clock.advance(2100)
  expect(clock.beat?.phase).toBe('windup')
  let prev=target.hp
  for(let i=1;i<=3;i++){
    clock.advance(99)
    expect(target.hp).toBe(prev)
    clock.advance(1)
    expect(clock.beat).toMatchObject({phase:'strike',coin:{index:i,final:i===3}})
    expect(unit.state.now['마비']?.power??0).toBe(Math.max(0,2-i))
    expect(target.hp).toBeLessThan(prev)
    expect(b.last?.damage[target.key]).toBe(prev-target.hp)
    expect(arena(g,b,false,1,-1,clock.beats)).toContain(i+'코인')
    prev=target.hp
  }
})
test('첫 타에 적을 처치하면 뒤 코인의 상태 소모와 모션을 생략한다',()=>{
  const {g,b}=setup()
  const unit=b.allies[0]!,target=b.foes[0]!
  target.hp=1
  const skill={...unit.skills[0]!,coins:[2,4,6],base:15,weight:1,effects:[]}
  b.queue=[{ally:{unit,skill},target,guard:false}]
  unit.state.now['마비']={power:3,count:1}
  const hits=[...playAction(g,b)].filter(x=>x.phase==='strike')
  expect(hits).toHaveLength(1)
  expect(hits[0]).toMatchObject({coin:{index:1,final:true,faces:[expect.any(Boolean),'skipped','skipped']}})
  expect(unit.state.now['마비']?.power).toBe(2)
})

test('앞면의 음수 위력도 누적하고 다음 타격 직전 정신력으로 앞뒷면을 판정한다',()=>{
  const {g,b}=setup()
  const unit=b.allies[0]!,target=b.foes[0]!
  target.hp=target.max=1000;target.breaks=[]
  const skill={...unit.skills[0]!,coins:[3,7,-4],base:20,weight:1,effects:[]}
  b.queue=[{ally:{unit,skill},target,guard:false}]
  b.rng=Object.assign(()=>.5,{clone:()=>b.rng})
  const seq=playAction(g,b)
  seq.next()
  const windup=seq.next().value
  expect(windup).toMatchObject({phase:'windup',faces:['pending','pending','pending']})
  if(!windup)throw Error('공격 준비 누락')
  expect(arena(g,b,false,1,-1,windup).match(/aria-label="판정 전"/g)).toHaveLength(3)
  for(const [index,head,labels] of [
    [1,true,['앞면','판정 전','판정 전']],
    [2,false,['앞면','뒷면','판정 전']],
    [3,true,['앞면','뒷면','앞면']]
  ] as const){
    unit.sp=head?30:-30
    const hit=seq.next().value
    expect(hit).toMatchObject({coin:{index,head,power:index===3?19:23}})
    if(!hit||hit.phase!=='strike')throw Error('공격 코인 판정 누락')
    const html=arena(g,b,false,1,-1,hit)
    for(const area of ['coinHit','actionLog']){
      const row=html.split('class="'+area)[1]!.split('</div>')[0]!
      expect(row).toContain(`<i class="combatCoin coinFace${head?'':' hollow'}"`)
      expect([...row.matchAll(/aria-label="([^"]+)"/g)].map(x=>x[1])).toEqual(labels)
      expect(row.replace(/<[^>]+>/g,'')).not.toMatch(/앞면|뒷면/)
      expect(row).toContain(index+'코인')
    }
  }
  expect(windup).toMatchObject({faces:['pending','pending','pending']})
})
