import {expect,test} from 'vitest'
import {enter,launch,newGame,resolveVisit} from '../src/core/game'
import {readSlot,resumable,titleScreen} from '../src/title'

test('첫 실행 타이틀에는 게임 제목과 두 버튼을 표시하고 이어서 하기는 비활성화한다',()=>{
  const slot=readSlot(()=>null)
  expect(slot.state).toBe('empty')
  const page=titleScreen(slot)
  expect(page.replace(/<[^>]*>/g,'')).toContain('Unveiled Essence')
  expect(page).toContain('처음부터 하기')
  expect(page).toContain('이어서 하기')
  expect(page).toMatch(/data-do="continue"[^>]+disabled/)
  expect(resumable(slot)).toBeUndefined()
})

test('저장된 경로, 준비, 전투, 결과를 타이틀에서 조회해도 기록은 바뀌지 않는다',()=>{
  const g=newGame(47)
  function check(){
    const before=JSON.stringify(g)
    const slot=readSlot(()=>before)
    const page=titleScreen(slot)
    expect(page).not.toMatch(/data-do="continue"[^>]+disabled/)
    expect(page).toContain('1층')
    expect(resumable(slot)).toEqual(g)
    expect(JSON.stringify(resumable(slot))).toBe(before)
  }
  check()
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  check()
  launch(g)
  expect(g.phase).toBe('battle')
  check()
  expect(titleScreen(readSlot(()=>JSON.stringify(g)))).toContain('전투 시작 시점')
  const visit=g.stages.findIndex(s=>s.kind==='cache')
  g.phase='prep';g.index=visit
  resolveVisit(g)
  expect(g.phase).toBe('result')
  check()
})

test('손상되거나 접근할 수 없는 슬롯으로는 게임을 자동 생성하지 않는다',()=>{
  for(const read of [()=>'{',()=>JSON.stringify({...newGame(47),version:1}),()=>{throw Error('storage')}]){
    const slot=readSlot(read)
    expect(resumable(slot)).toBeUndefined()
    expect(titleScreen(slot)).toMatch(/data-do="continue"[^>]+disabled/)
  }
})

test('종료한 탐사는 이어서 하기 대상에서 제외한다',()=>{
  const g=newGame(47)
  g.index=g.stages.findIndex(s=>s.kind==='cache')
  g.phase='prep'
  resolveVisit(g)
  for(const phase of ['won','lost']){
    const slot=readSlot(()=>JSON.stringify({...g,phase}))
    expect(slot.state).toBe('saved')
    expect(resumable(slot)).toBeUndefined()
  }
})
