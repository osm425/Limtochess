import {expect,test} from 'vitest'
import scenes from 'virtual:ego-art'
import {egos} from '../src/core/data'
import {enter,launch,newGame} from '../src/core/game'
import {reserve,start,playGroup,egoPresentation} from '../src/core/battle'
import {BattleClock} from '../src/core/clock'
import {motionDuration} from '../src/art/attacks'
import {egoMedia} from '../src/art/egoSequence'

function setup(){
  const g=newGame(12)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  g.energy.fill(30)
  launch(g)
  const b=start(g)
  b.allies[0]!.egos.push(20106)
  return {g,b}
}

test('예약이 실제 발동될 때에만 첫 접근 장면에 E.G.O 모드를 전달한다',()=>{
  for(const over of [false,true]){
    const {g,b}=setup()
    expect(reserve(b,0,20106,0,over)).toBe(true)
    const beats=Array.from(playGroup(g,b)).flat()
    expect(beats[0]).toMatchObject({phase:'rush',cast:{id:20106,mode:over?'안정 오버클록':'각성'}})
    expect(beats.slice(1).every(x=>!('cast' in x))).toBe(true)
  }
  const {g,b}=setup()
  reserve(b,0,20106,0)
  b.foes.forEach(u=>u.hp=0)
  expect(Array.from(playGroup(g,b)).flat().some(x=>'cast'in x&&x.cast)).toBe(false)
})
test('패닉으로 자동 발동된 침식에도 원래 E.G.O 번호가 전달된다',()=>{
  const {g}=setup()
  g.team[0]!.bag[0]!.sp=-45
  g.team[0]!.selected=[20106]
  expect(playGroup(g,start(g)).next().value?.[0]).toMatchObject({phase:'rush',cast:{id:20106,mode:'침식'}})
})

function encounter(outcome:'single'|'win'|'loss'){
  const {g,b}=setup()
  const u=b.allies[0]!,v=b.foes[0]!
  u.hp=u.max=v.hp=v.max=5000
  u.breaks=[];v.breaks=[]
  u.speed=10;v.speed=1
  b.queue=[]
  expect(reserve(b,0,20101,0)).toBe(true)
  const action=b.queue[0]!
  action.ally!.skill={...action.ally!.skill,base:30,coins:[0],effects:[]}
  if(outcome!=='single'){
    action.foe={unit:v,skill:{...v.skills[0]!,base:outcome==='win'?1:80,coins:[0,0],effects:[]}}
  }
  const clock=new BattleClock(g,b,motionDuration)
  return {g,b,u,v,clock}
}

test('일방 E.G.O는 연출 종료와 동시에 추가 접근 시간 없이 첫 피해를 준다',()=>{
  const {clock,v}=encounter('single')
  clock.advance(2000)
  expect(egoPresentation(clock.beat)).toEqual({id:20101,mode:'각성'})
  expect(v.hp).toBe(v.max)
  expect(clock.advance(0)).toBe(true)
  expect(clock.beat).toMatchObject({phase:'strike',coin:{index:1}})
  expect(clock.progress).toBe(0)
  expect(v.hp).toBeLessThan(v.max)
})

test('여러 합의 최종 승리 뒤에만 일러스트부터 공격 GIF까지 한 번 재생한다',()=>{
  const {clock,v}=encounter('win')
  clock.advance(2000)
  expect(egoPresentation(clock.beat)).toBeUndefined()
  clock.advance(590)
  expect(clock.beat).toMatchObject({phase:'clash',round:1})
  expect(egoPresentation(clock.beat)).toBeUndefined()
  clock.advance(388)
  expect(clock.beat).toMatchObject({phase:'clash',round:2})
  expect(egoPresentation(clock.beat)).toBeUndefined()
  // 큰 프레임 간격에서도 공격 영상을 지나쳐 피해가 먼저 확정되면 안 된다.
  clock.advance(400)
  expect(egoPresentation(clock.beat)).toEqual({id:20101,mode:'각성'})
  expect(v.hp).toBe(v.max)
  clock.advance(0)
  expect(clock.beat?.phase).toBe('strike')
  expect(egoPresentation(clock.beat)).toBeUndefined()
  expect(v.hp).toBeLessThan(v.max)
})

test('합 패배 시 일러스트와 GIF를 모두 생략하고 적의 공격 동작을 유지한다',()=>{
  const {g,b,u,v}=encounter('loss')
  const beats=Array.from(playGroup(g,b)).flat()
  expect(beats.every(m=>!egoPresentation(m))).toBe(true)
  expect(beats.some(m=>m.phase==='windup'&&m.winner.unit===v)).toBe(true)
  expect(u.hp).toBeLessThan(u.max)
})

const withArt=test.skipIf(!Object.keys(scenes).length)
withArt('모든 각성과 침식이 자기 일러스트와 전체 연출에 연결된다',()=>{
  for(const e of egos){
    for(const phase of ['각성','침식'] as const){
      const art=scenes[e.id+'_'+phase]
      if(phase==='침식'&&!e.corrode){expect(art).toBeUndefined();continue}
      expect(decodeURIComponent(art!.still)).toContain(phase+'.png')
      expect(art!.clips.length).toBeGreaterThan(0)
      for(const url of art!.clips){
        expect(decodeURIComponent(url)).toContain(phase+' - 전체 연출')
        expect(url).toMatch(/\.gif$/)
      }
    }
  }
})
withArt('두 오버클록 모두 보라색 침식 연출을 쓰며 마탄은 탄환 수를 반영한다',()=>{
  for(const mode of ['침식','안정 오버클록','불안정 오버클록'] as const){
    const media=egoMedia({id:21108,mode},1,7)!
    expect(media.phase).toBe('침식')
    expect(media.gif).toBe(scenes['21108_침식']!.clips[6])
  }
  expect(egoMedia({id:20101,mode:'각성'},1,0)?.phase).toBe('각성')
})
