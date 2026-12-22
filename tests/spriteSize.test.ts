import {expect,test} from 'vitest'
import pack,{motionFits} from 'virtual:identity-art'
import {bodyAnchor,standingFit,verticalFit} from '../src/art/spriteSize'
import {newGame,enter,launch} from '../src/core/game'
import {start} from '../src/core/battle'
import {arena} from '../src/views'

test('가로 폭과 투명 여백이 달라도 표시 높이와 발 위치가 같다',()=>{
  for(const [w,h,top,bottom] of [[15,80,8,68],[200,60,0,60],[41,40,10,40]] as const){
    const pixels=new Uint8ClampedArray(4*w*h)
    pixels[4*w*top+3]=255
    pixels[4*w*bottom-1]=255
    const {size,feet}=verticalFit(pixels,w,h)
    expect(size*(bottom-top)/h).toBeCloseTo(1)
    expect(feet).toBeCloseTo(bottom/h)
  }
  expect(verticalFit(new Uint8ClampedArray(16),2,2)).toEqual({size:1,feet:1})
})

test('몸을 숙이거나 무기가 화면 위로 솟아도 스탠딩 기준 배율과 발 위치를 사용한다',()=>{
  for(const h of [360,800]){
    const placement=standingFit([960,h,450,h-20,165],960,h)!
    expect(placement.size*450/h).toBeCloseTo(1)
    expect(placement.center*960).toBeCloseTo(165)
    expect(placement.feet*h).toBeCloseTo(h-20)
    expect((placement.feet-1)*placement.size).toBeCloseTo(-20/450)
  }
  expect(standingFit([960,800,450,780,165],960,801)).toBeUndefined()
  expect(standingFit([960,800,0,780,165],960,800)).toBeUndefined()
  expect(standingFit(undefined,960,800)).toBeUndefined()
})

test.skipIf(!pack['10101_idle'])('등록한 이동·공격·반격과 대체 형태에 각 원본의 스탠딩 보정값을 연결한다',()=>{
  for(const key of Object.keys(pack)){
    if(!/_(move|skill[123]|counter)$/.test(key))continue
    const fit=motionFits[key]
    expect(fit,key).toBeDefined()
    expect(standingFit(fit,fit![0],fit![1]),key).toBeDefined()
  }
  expect(motionFits['10101_skill1']).toEqual([747,438,451,429,247])
  expect(motionFits['10101_skill2']?.[2]).toBe(motionFits['10101_skill1']?.[2])
  expect(motionFits['10215_skill3']?.[2]).toBe(481)
  expect(motionFits['11216_counter']).toBeDefined()
  expect(motionFits['10117_move']).toBeDefined()
  expect(motionFits['10117_skill1']).toBeUndefined()
})

test('긴 무기가 한쪽에 있어도 가로 기준점은 몸통에 둔다',()=>{
  const pixels=new Uint8ClampedArray(10*8*4)
  for(let y=0;y<8;y++)for(let x=1;x<4;x++)pixels[(y*10+x)*4+3]=255
  for(let x=4;x<10;x++)pixels[(6*10+x)*4+3]=255
  expect(bodyAnchor(pixels,10)).toBeCloseTo(.25)
})

test('보스와 일반 적, 모든 수감자는 행과 등급에 관계없이 전장 높이 설정을 공유한다',()=>{
  const g=newGame(47)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  launch(g)
  g.stages[g.index]!.foes[0]!.rank=2
  const b=start(g)
  const html=arena(g,b,false,1,-1)
  expect(html.match(/class="actor /g)).toHaveLength(b.allies.length+b.foes.length)
  expect(html.match(/--size:/g)).toHaveLength(1)
})
