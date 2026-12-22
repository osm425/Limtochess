import {expect,test} from 'vitest'
import {start,playGroup,type Fighter} from '../src/core/battle'
import {context,fire} from '../src/core/effects'
import {newGame,enter,launch} from '../src/core/game'
import {identity} from '../src/core/data'
import {freshState} from '../src/core/fighter'
import {basicKeywords,publishKeywords} from '../src/core/keywords'
import {beginStatuses,grant,power,count,spend} from '../src/core/status'
import {arena,combatLog,sinnerPanel} from '../src/views'

function setup(id:number,tier=4){
  const g=newGame(47),p=identity(id)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  Object.assign(g.team[p.owner]!,{active:id,bag:[{id,sync:tier,sp:0}]})
  launch(g)
  const b=start(g),u=b.allies.find(x=>x.profile===id)!,v=b.foes[0]!
  for(const x of [u,v])Object.assign(x,{hp:5000,max:5000,breaks:[],speed:5,sp:0,state:freshState(),passives:[],live:[],support:[],constants:undefined})
  b.queue=[];b.keywordLog=[];b.keywordFrame=[]
  return {g,b,u,v}
}

test('칠하기로 적을 처치해도 호흡을 얻고 같은 코인의 적중 처리는 한 번뿐이다',()=>{
  const {g,b,u,v}=setup(10401)
  v.hp=1
  b.queue=[{ally:{unit:u,skill:u.skills[0]!},target:v,guard:false}]
  const frames=[...playGroup(g,b)]
  expect(v.hp).toBe(0)
  expect(power(u,'호흡')).toBe(0)
  expect(u.state.next['호흡']?.power).toBe(2)
  expect(b.keywordLog?.filter(e=>e.key==='호흡'&&e.unit===u.key)).toHaveLength(1)
  expect(combatLog(b)).toContain('칠하기 1코인')
  expect(arena(g,b,true,1,-1,frames.at(-1))).toContain('다음 턴 호흡 위력 +2 예약')
  b.turn++;beginStatuses(b,u)
  expect(power(u,'호흡')).toBe(2)
  expect(u.state.next['호흡']).toBeUndefined()
})
test('Ⅰ 칠하기는 처치 타격에서도 앞면일 때만 호흡을 얻는다',()=>{
  for(const heads of [true,false]){
    const {g,b,u,v}=setup(10401,1)
    v.hp=1
    b.rng=Object.assign(()=>heads ? .01 : .99,{clone:()=>b.rng})
    b.queue=[{ally:{unit:u,skill:u.skills[0]!},target:v,guard:false}]
    Array.from(playGroup(g,b))
    expect(u.state.next['호흡']?.power??0).toBe(heads?1:0)
  }
})
test('사망한 대상에게 파열을 부여했다는 기록을 남기지 않는다',()=>{
  const {g,b,u,v}=setup(11001)
  v.hp=1
  b.queue=[{ally:{unit:u,skill:u.skills[0]!},target:v,guard:false}]
  Array.from(playGroup(g,b))
  expect(v.hp).toBe(0)
  expect(b.keywordLog?.filter(e=>e.unit===v.key&&e.key==='파열')).toEqual([])
})
test('선행 상태가 있어도 기본 7종의 이름과 수치가 전장과 수감자 창에 표시된다',()=>{
  const {g,b,u}=setup(10401)
  grant(u,'신속',2)
  for(const k of basicKeywords)grant(u,k,2)
  publishKeywords(b)
  const html=arena(g,b,true,1,-1),panel=sinnerPanel(b,u)
  for(const k of basicKeywords){
    expect(html).toContain('data-keyword="'+k+'"')
    expect(panel).toContain('data-keyword="'+k+'"')
  }
  expect(panel.indexOf('상태 효과')).toBeLessThan(panel.indexOf('egoHeading'))
})
test('한 판정에서 부여하고 전부 소모한 침잠도 두 변동이 기록된다',()=>{
  const {b,u,v}=setup(10101)
  grant(v,'침잠',2,false,false,u)
  spend(v,'침잠',1,true)
  publishKeywords(b)
  expect(power(v,'침잠')).toBe(0)
  const html=combatLog(b)
  expect(html).toContain('침잠 위력 +2 부여')
  expect(html).toContain('침잠 횟수 −1 소모')
  expect(html).toContain(u.name+' → '+v.name)
})
test('동시 합은 타격 프레임마다 양쪽 전투원의 변동을 한 번씩 반영한다',()=>{
  const {b,g}=setup(10401)
  const pair=(u:Fighter,v:Fighter)=>{
    Object.assign(u,{live:[],support:[],state:freshState()})
    Object.assign(v,{live:[],support:[],state:freshState(),hp:5000,max:5000,breaks:[]})
    const skill={...identity(10401).steps[3]![0]!,base:80,coins:[1]}
    return {ally:{unit:u,skill},foe:{unit:v,skill:{...v.skills[0]!,base:1,coins:[0],effects:[],weight:1,free:false}},target:u,guard:false}
  }
  b.allies=b.allies.slice(0,2);b.foes=b.foes.slice(0,2)
  b.queue=b.allies.map((u,i)=>pair(u,b.foes[i]!))
  for(const frames of playGroup(g,b)){
    expect(frames).toHaveLength(2)
    if(frames[0]?.phase!=='strike')expect(b.keywordLog).toHaveLength(0)
  }
  expect(b.keywordLog?.map(e=>e.unit).sort()).toEqual(b.allies.map(u=>u.key).sort())
})
test('충전 비례 횟수는 동기화별 상한과 현재 위력을 적용한다',()=>{
  for(const tier of [3,4]){
    const {b,u,v}=setup(10210,tier)
    grant(u,'충전',6)
    fire(b,context(u,v,u.skills[2]),'hit',1)
    expect(count(u,'충전')).toBe(tier===4?9:8)
  }
})
test('정신 채찍은 충전 횟수가 5~9일 때 먼저 침잠을 얻고 충전을 보충한 다음 소모한다',()=>{
  const {b,u,v}=setup(10612)
  grant(u,'충전',7,true)
  const c=context(u,v,u.skills[1])
  fire(b,c,'use')
  expect(power(u,'침잠')).toBe(10)
  expect(c.spent['충전']).toBe(10)
  expect(count(u,'충전')).toBe(0)
})
test('연료를 쓰는 화염방사의 추가 화상 횟수는 동기화에 따라 달라진다',()=>{
  for(const tier of [3,4]){
    const {b,u,v}=setup(11211,tier)
    grant(u,'12구산 연료',100)
    fire(b,context(u,v,u.skills[0]),'hit',2)
    expect(count(v,'화상')).toBe(tier===4?2:1)
    expect(power(u,'12구산 연료')).toBe(85)
  }
})
