import {test,expect} from 'vitest'
import {start,playAction} from '../src/core/battle'
import {newGame,launch,enter} from '../src/core/game'
import {effects,enemy,identity} from '../src/core/data'
import {context,fire} from '../src/core/effects'
import {grant,power} from '../src/core/status'
import {freshState} from '../src/core/fighter'
import {prepareCoins,sequence} from '../src/core/coins'

function setup(id:number,slot:number){
  const g=newGame(10)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'));launch(g)
  const b=start(g)
  const a=b.allies[0]!,v=b.foes[0]!
  for(const x of [a,v])Object.assign(x,{hp:3000,max:3000,breaks:[],state:freshState(),live:[],support:[],sp:0,speed:5})
  a.profile=id;a.sync=4
  const s=identity(id).steps[3]![slot]!
  const foe={unit:v,skill:{...s,effects:[],coins:[0],base:80}}
  const ally={unit:a,skill:s}
  b.queue=[{target:a,guard:false,ally,foe}]
  b.logs=[]
  return {a,v,b,s,ally,act:()=>[...playAction(g,b)]}
}
test('파괴 불가 코인은 합에서 진 뒤 남은 원래 번호만 다시 공격한다',()=>{
  const {a,v,b,act}=setup(10111,1)
  expect(act().flatMap(x=>x.phase==='strike'?[x.winner.unit.key]:[])).toEqual([v.key,a.key])
  expect(b.logs.some(l=>l.includes('파괴 불가 코인 1'))).toBe(true)
  expect(v.hp).toBeLessThan(v.max)
})
test('합 승자의 공격으로 흐트러지면 파괴 불가 코인도 취소된다',()=>{
  const {a,v,act}=setup(10111,0)
  a.breaks=[99.99]
  expect(act().filter(x=>x.phase==='strike')).toHaveLength(1)
  expect(v.hp).toBe(v.max)
})
test('일반 코인만 남은 패자는 반격하지 않는다',()=>{
  const {v,act}=setup(10101,0)
  expect(act().filter(x=>x.phase==='strike')).toHaveLength(1)
  expect(v.hp).toBe(v.max)
})
test('호넷은 페로몬 수만큼 3번부터 파괴 불가로 바꾸며 기본 4번 코인을 유지한다',()=>{
  const {a,v,s}=setup(10514,2)
  grant(a,'충성 페로몬',1)
  const c=context(a,v,s);prepareCoins(c)
  expect(sequence(c,1)).toEqual([{index:1,cracked:false},{index:3,cracked:true},{index:4,cracked:true}])
})
test('파괴되지 않고 적중할 때의 화상은 깨진 코인에 적용되지 않는다',()=>{
  const {a,v,s,b}=setup(10211,1)
  const c=context(a,v,s)
  fire(b,{...c,cracked:true},'hit',3)
  const before=power(v,'화상')
  fire(b,c,'hit',3)
  expect(power(v,'화상')-2*before).toBe(3)
})
test.each([9,10])('순보 속도 %i에서 재사용 경계와 횟수',speed=>{
  const {a,v,b,ally,act}=setup(10212,0)
  a.speed=speed;b.queue=[{ally,guard:false,target:v}]
  act()
  expect(b.logs.filter(l=>l.includes('2코인 재사용'))).toHaveLength(speed===10?1:0)
})
test('광역 공격은 대상마다 코인을 복제하지 않고 약지 재사용 상한을 지킨다',()=>{
  const {a,v,b,s,act}=setup(10109,1)
  for(const k of ['속박','취약','마비'])grant(v,k,1)
  b.foes=[v,{...v,key:'test2',state:freshState()}]
  b.queue=[{ally:{unit:a,skill:{...s,weight:2}},target:v,guard:false}]
  act()
  expect(b.logs.filter(l=>l.includes('1코인 재사용'))).toHaveLength(2)
  expect(b.foes[1]!.hp).toBeLessThan(v.max)
})
test('재사용 적중의 주살은 처음 적중할 때 적용되지 않는다',()=>{
  const {a,v,s,b}=setup(10212,2)
  const c=context(a,v,s)
  fire(b,c,'hit',3);expect(power(v,'주살【신속】')).toBe(0)
  fire(b,{...c,reused:true},'hit',3);expect(power(v,'주살【신속】')).toBe(3)
})

test('파괴 불가로 남은 2번 코인은 속도 조건을 충족하면 한 번 더 굴린다',()=>{
  const {a,v,b,s,ally,act}=setup(10212,0)
  a.speed=10
  const red=identity(10111).steps[3]![0]!.effects!.find(i=>effects[i]!.key==='red'&&effects[i]!.coin===2)!
  ally.skill={...s,effects:[...s.effects!,red]}
  const strikes=act().filter(x=>x.phase==='strike')
  for(const hit of strikes.slice(1)){
    expect(hit.coin.faces).toHaveLength(s.coins.length)
    expect(hit.coin.faces[0]).toBe('skipped')
    expect(hit.coin.faces[1]).toBe(hit.coin.head)
  }
  expect(strikes.map(x=>[x.winner.unit.key,x.coin.index,x.coin.reuse,x.coin.cracked]))
    .toEqual([[v.key,1,0,false],[a.key,2,0,true],[a.key,2,1,true]])
  expect(b.logs.filter(l=>l.includes('2코인 재사용'))).toHaveLength(1)
})
test('난도질로 처치하면 다른 생존자에게 한 번만 스킬 전체를 다시 쓴다',()=>{
  const {v,b,ally,act}=setup(10603,2)
  v.hp=1
  const other={...v,key:'other',state:freshState()},last={...v,key:'last',state:freshState()}
  b.foes=[v,other,last];b.queue=[{ally,target:v,guard:false}]
  act()
  expect(b.queue).toHaveLength(1)
  expect(b.queue[0]!.follow).toBe(true)
  expect(b.queue[0]!.target).not.toBe(v)
  act()
  expect(b.queue).toHaveLength(0)
  expect(other.hp+last.hp).toBe(1)
})

test('적의 스킬 전체 처치 조건은 첫 코인으로 처치해도 재사용한다',()=>{
  const {a,v,b,act}=setup(10101,0)
  const skill=enemy('E186-01').skills.find(s=>s.name==='난도질')!
  a.hp=1
  b.queue=[{foe:{unit:v,skill},target:a,guard:false}]
  act()
  expect(a.hp).toBe(0)
  expect(b.queue[0]?.foe?.skill).toBe(skill)
  expect(b.queue[0]?.target).not.toBe(a)
})
test('특정 코인 처치 조건은 앞 코인으로 처치했을 때 발동하지 않는다',()=>{
  const {v,b,ally,act}=setup(10511,2)
  v.hp=1
  b.foes=[v,{...v,key:'last',state:freshState()}]
  b.queue=[{ally,target:v,guard:false}]
  act()
  expect(v.hp).toBe(0)
  expect(b.queue).toHaveLength(0)
})
