import {expect,test} from 'vitest'
import {enter,launch,newGame} from '../src/core/game'
import {playGroup,reserve,start,tick} from '../src/core/battle'
import {starter} from '../src/core/data'
import {BattleClock} from '../src/core/clock'
import {arena} from '../src/views'

function setup(seed=47){
  const g=newGame(seed)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  launch(g)
  const b=start(g)
  b.queue=[0,1].map(i=>{
    const a=b.allies[i]!,f=b.foes[i]!
    f.hp=f.max=500
    const shared={weight:1,free:false,mod:0,sin:0}
    return {ally:{unit:a,skill:{...a.skills[0]!,...shared,base:24,coins:[2]}},
      foe:{unit:f,skill:{...f.skills[0]!,...shared,base:1,coins:i?[1,1]:[1]}},target:a,guard:false}
  })
  return {b,g}
}

test.each([1,2])('합 %i개 진행 시 상단에 각 수감자의 승패를 표시한다',count=>{
  const {g,b}=setup()
  b.queue.length=count
  const first=b.queue[0]!
  first.ally!.unit.hp=first.ally!.unit.max=500
  first.foe!.skill.base=50
  const strikes=[...playGroup(g,b)].at(-1)!
  expect(strikes).toHaveLength(count)
  const html=arena(g,b,false,1,-1,strikes)
  expect(html.match(/<b>합 (승리|패배)<\/b>/g)).toEqual(
    count===1?['<b>합 패배</b>']:['<b>합 패배</b>','<b>합 승리</b>'])
})

test('동시 합은 자원을 한 번씩 얻고 짧은 합은 대기하며 두 타격을 동시에 반영한다',()=>{
  const {b,g}=setup(),ref=setup()
  const before=b.energy[0]!,clock=new BattleClock(g,b,()=>100)
  clock.advance(2000)
  expect(clock.beats.map(m=>m.phase)).toEqual(['rush','rush'])
  expect(b.energy[0]).toBe(before+2)
  expect(b.queue).toHaveLength(0)
  clock.advance(100)
  expect(clock.beats.map(m=>m.phase)).toEqual(['clash','clash'])
  const html=arena(g,b,false,1,-1,clock.beats)
  expect(html.match(/crossing rolling/g)).toHaveLength(2)
  expect(html.match(/class="coinRow"/g)).toHaveLength(4)
  expect(html.match(/합 패배로 파괴/g)).toHaveLength(2)
  expect(html.match(/onStage/g)).toHaveLength(2)
  clock.advance(100)
  expect(clock.beats[0]).toMatchObject({round:1,waiting:true})
  expect(clock.beats[1]).toMatchObject({round:2})
  clock.advance(100)
  expect(clock.beat?.phase).toBe('windup')
  expect(b.foes.slice(0,2).map(u=>u.hp)).toEqual([500,500])
  expect(b.last).toBeUndefined()
  clock.advance(100)
  expect(clock.beat?.phase).toBe('strike')
  expect(Object.keys(b.last!.damage)).toEqual(['e0','e1'])
  clock.advance(100)
  expect(b.step).toBe('end')
  tick(ref.g,ref.b)
  tick(ref.g,ref.b)
  for(const key of ['allies','foes','energy','logs'] as const)expect(b[key]).toEqual(ref.b[key])
  expect(b.rng()).toBe(ref.b.rng())
})

test('공유 전투원, 수비, 광역, 행동 불능, 일방 공격, 사망이 발생하는 합는 순서를 지킨다',()=>{
  for(const kind of ['ally','foe','guard','area','blocked','single','death','firstDeath']){
    const {b,g}=setup()
    const [a,z]=[b.queue[0]!,b.queue[1]!]
    if(kind==='ally')z.ally=a.ally
    if(kind==='foe')z.foe=a.foe
    if(kind==='guard')z.guard=true
    if(kind==='area')z.foe!.skill.weight=2
    if(kind==='blocked')z.ally!.unit.stagger=b.turn
    if(kind==='single')z.foe=undefined
    if(kind==='death')z.foe!.unit.hp=1
    if(kind==='firstDeath')a.foe!.unit.hp=1
    const original=b.rng.clone(),action=playGroup(g,b)
    expect(action.next().value,kind).toHaveLength(1)
    expect(b.queue).toEqual([z])
    expect(b.rng.clone()()).toBe(original())
    expect(b.foes[1]!.hp).toBe(kind==='death'?1:500)
  }
})

test('동시 합을 시작한 수감자의 E.G.O 예약은 현재 합을 취소하지 않는다',()=>{
  const {b,g}=setup(),skill=starter(0)
  b.energy=skill.cost.slice()
  const action=playGroup(g,b)
  expect(action.next().value).toHaveLength(2)
  expect(reserve(b,0,skill.id,0)).toBe(true)
  const spent=b.allies[0]!.sp
  const frames=[...action]
  expect(frames.at(-1)?.map(x=>x.phase)).toEqual(['strike','strike'])
  expect(b.allies[0]!.sp).toBe(spent+10)
  expect(b.queue[0]?.cast?.id).toBe(skill.id)
  expect(b.step).toBe('action')
  expect(playGroup(g,b).next().value).toMatchObject([{ego:skill.name}])
})

test('여러 전투의 동시 합과 순차 실행은 기록, 자원, 체력, 정신력, 난수 순서가 같다',()=>{
  for(let seed=1;seed<=35;seed++){
    const {g}=setup(seed),ref=structuredClone(g)
    const a=start(g),b=start(ref)
    let limit=1500
    while(g.phase==='battle'&&limit-->0)Array.from(playGroup(g,a))
    while(ref.phase==='battle'&&limit-->0)tick(ref,b)
    expect(limit).toBeGreaterThan(0)
    expect(g).toEqual(ref)
    expect(a.logs).toEqual(b.logs)
    expect(a.energy).toEqual(b.energy)
    expect([...a.allies,...a.foes].map(u=>[u.hp,u.sp,u.stagger])).toEqual([...b.allies,...b.foes].map(u=>[u.hp,u.sp,u.stagger]))
    expect(a.rng()).toBe(b.rng())
  }
})

test('1코인과 3코인의 동시 합은 짧은 공격이 끝난 뒤 타격과 피해를 반복하지 않는다',()=>{
  const {g,b}=setup()
  const pair=b.queue[1]!
  pair.ally!.skill={...pair.ally!.skill,coins:[2,2,2],effects:[]}
  const [one,three]=b.foes
  const frames=playGroup(g,b)
  let n=0,doneHp=0,prev=three!.hp
  for(const beats of frames){
    if(beats[0]?.phase!=='strike')continue
    n++
    if(n===1)doneHp=one!.hp
    expect(beats[0].waiting).toBe(n>1)
    expect(one!.hp).toBe(doneHp)
    expect(b.last?.damage[one!.key]===undefined).toBe(n>1)
    expect(beats[1]).toMatchObject({phase:'strike',coin:{index:n}})
    const html=arena(g,b,false,1,-1,beats)
    const lanes=html.split('class="coinRow"').slice(1).map(x=>x.split('</span>')[0]!)
    expect(lanes.map(row=>row.match(/class="combatCoin /g)?.length)).toEqual([1,3])
    expect(html.match(/aria-label="판정 전"/g)??[]).toHaveLength(3-n)
    expect(three!.hp).toBeLessThan(prev);prev=three!.hp
  }
  expect(n).toBe(3)
})
