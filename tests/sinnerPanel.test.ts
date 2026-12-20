import {expect,test} from 'vitest'
import {enter,launch,newGame} from '../src/core/game'
import {reserve,start} from '../src/core/battle'
import {ego} from '../src/core/data'
import {arena,sinnerPanel} from '../src/views'
import {lineUp} from '../src/field'

function setup(){
  const g=newGame(12)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  g.energy.fill(30)
  launch(g)
  const b=start(g),u=b.allies.find(a=>a.owner===0)!
  u.egos=[20106]
  return {g,b,u}
}

test('하단 초상화는 수감자별 창을 열고 대상 지정 중에만 취소 버튼이 보인다',()=>{
  const {g,b,u}=setup()
  const html=arena(g,b,false,1,-1)
  expect(html).not.toContain('data-do="ego"')
  expect(html).not.toContain('data-do="cancelTarget"')
  expect(html).toContain('data-do="sinner:'+u.key+'"')
  expect(html).toContain('data-do="unit:'+u.key+'"')
  expect(arena(g,b,false,1,20106)).toContain('data-do="cancelTarget"')
  const panel=sinnerPanel(b,u)
  expect(panel).not.toContain('artframe full')
  expect(panel).toContain('정신력')
  expect(panel.match(/data-do="cast:\d+"/g)).toEqual(['data-do="cast:20106"'])
  expect(panel).toContain('data-do="over:20106"')
  expect(panel).toContain(ego(20106).name)
  u.egos=[]
  expect(sinnerPanel(b,u)).toContain('장착한 E.G.O가 없어')
})

test('자원과 예약 상태에 따라 하단 별 표시와 각성·오버클록 버튼이 함께 바뀐다',()=>{
  const {b,u}=setup()
  const ready=()=>lineUp(b,[]).includes(u.name+' · 상태 및 E.G.O 사용 가능')
  expect(ready()).toBe(true)
  b.energy.fill(0)
  expect(ready()).toBe(false)
  const empty=sinnerPanel(b,u)
  expect(empty).toContain('data-do="cast:20106" disabled>자원 부족')
  expect(empty).toContain('data-do="over:20106" disabled')
  b.energy=ego(20106).cost.slice()
  expect(sinnerPanel(b,u)).toContain('불안정 오버클록')
  b.energy.fill(30)
  expect(sinnerPanel(b,u)).toContain('>안정 오버클록')
  expect(reserve(b,u.owner,20106,0,true)).toBe(true)
  expect(ready()).toBe(false)
  expect(sinnerPanel(b,u)).toContain('data-do="cast:20106" disabled>이번 턴 사용함')
  b.used=[]
  u.hp=0
  expect(ready()).toBe(false)
  expect(sinnerPanel(b,u)).toContain('data-do="cast:20106" disabled>사망')
})
