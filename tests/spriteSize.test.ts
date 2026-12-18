import {expect,test} from 'vitest'
import {bodyAnchor,verticalFit} from '../src/art/spriteSize'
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
