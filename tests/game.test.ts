import {available} from '../src/core/ego'
import {ego} from '../src/core/data'
import {identity, profiles, starter} from '../src/core/data'
import {expect,test} from 'vitest'
import {draw,distribute,living,reserve,start,tick,waitMs} from '../src/core/battle'
import {buildFloor,floors} from '../src/core/content'
import * as R from '../src/core/game'

function prepared(seed=32){
  const g=R.newGame(seed)
  R.enter(g,g.stages.findIndex(x=>x.kind==='normal'))
  return g
}
function simulate(g:R.Game,cast=false){
  R.launch(g)
  const b=start(g)
  for(let i=0;g.phase==='battle'&&i<500;i++){
    if(cast&&b.step==='start'&&g.floor===5){
      for(const u of living(b.allies)){
        for(const e of u.egos.map(ego)){
          if(available(b,u,e)&&u.sp>=10)reserve(b,u.owner,e.id,living(b.foes)[0]!.owner)
        }
      }
    }
    tick(g,b)
  }
  if(g.phase!=='result')throw Error('전투 미종료')
  return b
}
test('층별 범위와 단일 보스, 조합별 출전 상한',()=>{
  floors.forEach((f,i)=>{
    for(let seed=0;seed<25;seed++){
      const map=buildFloor(i,seed)
      expect(map).toHaveLength(f.size)
      expect(map.filter(s=>s.kind==='boss')).toHaveLength(1)
      expect(map.at(-1)).toMatchObject({kind:'boss',level:i===5?75:f.max})
      expect(map[0]!.level).toBe(f.min)
      expect(map.every((s,j)=>s.foes.length<=12&&(!j||s.level>=map[j-1]!.level))).toBe(true)
    }
  })
})
test('4칸 접근과 선택 확정, 보스 통과 금지',()=>{
  const g=R.newGame(3)
  R.enter(g,4);expect(g.phase).toBe('route')
  R.enter(g,3);R.enter(g,0);expect(g.index).toBe(3)
  R.settle(g,true,[]);expect(g.phase).toBe('prep')
  if(R.current(g).foes.length)simulate(g)
  else R.resolveVisit(g)
  R.advance(g)
  expect(R.choices(g)).toEqual(g.stages.slice(4))
  R.enter(g,8);R.enter(g,2);expect(g.phase).toBe('route')
  g.next=7;expect(R.choices(g).map(x=>x.kind)).toEqual(['boss'])
})
test('중복 구매와 동기화 상한, 판매 단가 및 잠금',()=>{
  const g=prepared()
  expect(g.offers).toHaveLength(8)
  const id=g.team[0]!.active,cost=identity(id).cost
  g.offers=Array.from({length:8},()=>({cost,id,kind:'identity',owner:0,sold:false}))
  for(let i=0;i<5;i++)R.buy(g,i)
  expect(R.equipped(g.team[0]!)?.sync).toBe(4)
  expect(g.coins).toBe(10-cost*3)
  R.sell(g,0,id);expect(g.coins).toBe(10+cost)
  const old=g.offers
  g.locked=true;R.reroll(g)
  R.train(g);expect(R.level(g)).toBe(2)
  expect(g.offers).toBe(old)
})
test('철수는 전투 직전 복원, 비용만 누적',()=>{
  const g=prepared()
  for(const n of [3,5]){
    R.launch(g)
    const copy=structuredClone(g), b=start(g)
    for(let i=0;i<5;i++)tick(g,b)
    expect(g).toEqual(copy)
    R.retreat(g)
    expect(g).toEqual({...copy,phase:'prep',coins:copy.coins-n,retreats:copy.retreats+1})
  }
  R.launch(g);R.retreat(g);expect(g.phase).toBe('battle')
})
test('파손과 예비 재편성, 재도전할 때 적 피해와 턴 유지, 예비가 없으면 패배',()=>{
  const g=prepared()
  const m=g.team[0]!
  const spare=profiles.find(x=>x.owner===0&&x.cost===3)!.id
  m.bag.push({id:spare,sync:1,sp:0});g.energy[1]=3;g.streak=4
  const shop=structuredClone(g.offers)
  for(const outcome of ['retry','lost']){
    R.launch(g)
    const b=start(g)
    b.allies.forEach(u=>u.hp=0)
    b.foes[0]!.hp-=4;b.foes[1]!.hp=0;b.foes[0]!.sp=-10;b.energy[1]=0
    tick(g,b);tick(g,b)
    expect(g.summary?.outcome).toBe(outcome)
    expect(g.streak).toBe(0);expect(g.energy[1]).toBe(3)
    R.advance(g)
    if(outcome==='retry'){
      const next=start(g)
      expect(g.phase).toBe('prep')
      expect(g.offers).toEqual(shop)
      expect(m.active).toBe(spare);expect(next.turn).toBe(2)
      expect(next.foes[0]).toMatchObject({hp:b.foes[0]!.hp,sp:-10})
      expect(next.foes[1]!.hp).toBe(0)
    }
  }
  expect(g.phase).toBe('lost')
})
test('보상 중복 차단 및 지급 전 잔액 기준 이자',()=>{
  const g=prepared()
  g.coins=34;g.streak=3
  R.launch(g);R.settle(g,true,[]);R.settle(g,true,[])
  expect(g.coins).toBe(45)
  expect(g.streak).toBe(4)
})
test('스킬 경계, 슬롯 순환, 행동 제한과 최대치',()=>{
  expect([draw(1,.59),draw(2,.99),draw(3,4/9),draw(4,7/9)]).toEqual([0,1,1,2])
  const team=start(prepared()).allies.slice(0,4)
  team.forEach((u,i)=>u.speed=7-i)
  distribute(team,10,1,Math.random)
  expect(team.map(u=>u.slots)).toEqual([3,3,2,2])
  team[0]!.stagger=1;distribute(team,12,1,Math.random)
  expect(team[0]!.slots).toBe(1)
  distribute(team.slice(0,1),12,1,Math.random);expect(team[0]!.slots).toBe(6)
})
test('첫 턴 유예와 E.G.O 지정, 같은 수감자 중복 예약 금지',()=>{
  const g=prepared();g.energy=starter(0).cost.map(x=>x*2);R.launch(g)
  const b=start(g)
  expect(waitMs(b)).toBe(2000)
  expect(reserve(b,0,starter(0).id,1)).toBe(true)
  expect(reserve(b,0,starter(0).id,0)).toBe(false)
  expect(b.energy).toEqual(starter(0).cost)
  tick(g,b)
  expect(b.last?.to==='e1'||b.last?.from==='e1').toBe(true)
  expect(living(b.allies).length).toBeGreaterThan(0)
})
test('실제 상점과 전투를 거쳐 6층까지 진행',()=>{
  const g=R.newGame(7)
  let count=0
  while(g.phase==='route'&&count++<70){
    R.enter(g,g.next)
    while(g.coins>=4&&R.level(g)<65)R.train(g)
    g.offers.forEach((_,i)=>R.buy(g,i))
    for(const m of g.team){
      const score=(id:R.Identity)=>3*id.sync+identity(id.id).cost
      const best=m.bag.slice().sort((a,b)=>score(b)-score(a))[0]
      if(best)R.equip(g,g.team.indexOf(m),best.id)
    }
    if(R.current(g).foes.length)simulate(g,true)
    else R.resolveVisit(g)
    R.advance(g)
  }
  expect(g.phase).toBe('won')
  expect(count).toBe(62)
})
