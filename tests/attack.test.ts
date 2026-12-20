import {expect,test} from 'vitest'
import pack from 'virtual:identity-art'
import {motionKey,activeMotion,counterMotion,motionDuration,contactTimes,motionProgress} from '../src/art/attacks'
import {gifParts} from '../src/art/gif'
import {enter,launch,newGame} from '../src/core/game'
import {start,playAction} from '../src/core/battle'
import {BattleClock} from '../src/core/clock'

const withPack=test.skipIf(!Object.keys(pack).some(key=>key.endsWith('_skill1')))
function setup(id:number){
  const g=newGame(47)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  const owner=Math.floor(id/100)%100-1
  const member=g.team[owner]!
  member.active=id
  member.bag=[{id,sync:3,sp:0}]
  launch(g)
  const b=start(g)
  const unit=b.allies.find(u=>u.owner===owner)!
  const target=b.foes[0]!
  const ally={unit,skill:unit.skills[1]!}
  b.queue=[{ally,target,guard:false}]
  return {g,b,unit,target,ally}
}
withPack('기본형과 형태별 파일을 구분하고 누락된 스킬은 비워 둔다',()=>{
  const {unit}=setup(10104)
  expect(unit.skills.map(skill=>motionKey({unit,skill}))).toEqual(['10104_skill1','10104_skill2','10104_skill3'])
  for(const [key,label] of [['10115_skill1','망치'],['10115_skill2','랜스'],['10115_skill3','대검'],
    ['10314_skill1','1스킬'],['10314_skill3','대행'],['10215_skill2','몰입 상태'],['11016_skill3','3-1']] as const){
    expect(decodeURIComponent(pack[key]!)).toMatch(new RegExp(label+'\\.gif$'))
  }
  expect(pack['10412_skill1']).not.toContain('%2C')
  expect(motionKey(setup(10212).ally)).toBeUndefined()
  expect(motionKey(setup(10117).ally)).toBeUndefined()
})
withPack('공격 동작 재생 중에는 타격 시점에만 피해를 주고 같은 클립을 유지한다',()=>{
  const {g,b,target}=setup(10101)
  const clock=new BattleClock(g,b,motionDuration)
  const hp=target.hp
  clock.advance(2000)
  expect(activeMotion(clock.beat!)).toBeUndefined()
  clock.advance(380)
  expect(clock.beat!.phase).toBe('windup')
  expect(activeMotion(clock.beat!)).toBe('10101_skill2')
  clock.advance(motionDuration(clock.beat!)!-1)
  expect(target.hp).toBe(hp)
  clock.advance(1)
  expect(clock.beat!.phase).toBe('strike')
  expect(activeMotion(clock.beat!)).toBe('10101_skill2')
  expect(target.hp).toBe(hp-b.last!.damage[target.key]!)
  expect(activeMotion({...clock.beat!,ego:'각성'})).toBeUndefined()
})
withPack('반격 자세는 반격 판정에만 사용하고 추가 피해를 만들지 않는다',()=>{
  const {g,b,ally,target,unit}=setup(11216)
  b.queue=[{ally,foe:{unit:target,skill:target.skills[0]!},target:unit,guard:true}]
  const hp=target.hp
  const beats=[...playAction(g,b)]
  expect(beats.map(counterMotion)).toEqual([undefined,undefined,'11216_counter'])
  expect(activeMotion(beats[2]!)).toBe(motionKey(beats[2]!.foe))
  expect(target.hp).toBe(hp)
})
test('GIF 프레임 영역과 시간을 읽고 잘린 데이터는 거부한다',()=>{
  const header=[71,73,70,56,57,97,1,0,1,0,128,0,0,0,0,0,255,255,255]
  const frame=[33,249,4,9,8,0,0,0,44,0,0,0,0,1,0,1,0,0,2,2,68,1,0]
  const data=new Uint8Array([...header,...frame,...frame,59])
  const gif=gifParts(data)
  expect(gif.frames).toHaveLength(2)
  expect(gif.frames[0]).toMatchObject({x:0,y:0,w:1,h:1,delay:80,disposal:2})
  expect(()=>gifParts(data.slice(0,-4))).toThrow()
})

test('세 코인은 같은 트랙에서 구간별 타격점으로 이어지고 재사용은 해당 구간만 반복한다',()=>{
  const {g,b,ally,target}=setup(10101)
  target.hp=target.max=1000
  ally.skill={...ally.skill,coins:[2,2,2],effects:[]}
  const [,windup,...hits]=[...playAction(g,b)]
  const track={time:900,contact:.5,size:1,anchor:.5,pan:0,feet:1,
    frames:Array.from({length:9},(_,i)=>({canvas:{} as HTMLCanvasElement,start:100*i,
      area:{x:.5,right:i%3===2?1:.5}}))}
  const points=contactTimes(track,3)
  expect(points).toEqual([2/9,5/9,8/9])
  expect(motionProgress(track,windup!,1)).toBeCloseTo(points[0]!)
  expect(hits).toHaveLength(3)
  for(const [i,beat] of hits.entries()){
    expect(motionProgress(track,beat,0)).toBeCloseTo(points[i]!)
    if(i<2)expect(motionProgress(track,beat,1)).toBeCloseTo(points[i+1]!)
  }
  const middle=hits[1]!
  if(middle.phase!=='strike')throw Error('타격 누락')
  const again={...middle,coin:{...middle.coin,repeat:true}}
  expect(motionProgress(track,again,1)).toBeCloseTo(points[1]!)
  expect(motionProgress(track,again,.5)).toBeLessThan(points[1]!)
})
