import {expect,test} from 'vitest'
import scenes from 'virtual:ego-art'
import {egos} from '../src/core/data'
import {enter,launch,newGame} from '../src/core/game'
import {reserve,start,playGroup} from '../src/core/battle'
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
