import {expect,test} from 'vitest'
import {egos,profiles} from '../src/core/data'
import {buy,enter,equip,newGame,sell,unavailable,type Offer} from '../src/core/game'
import {inventory,prep,preview} from '../src/views'

function setup(){
  const g=newGame(32)
  enter(g,0)
  g.coins=100
  const m=g.team[0]!
  const cards=profiles.filter(p=>p.owner===0&&p.id!==m.active)
  g.offers=cards.slice(0,6).map(({id,cost}):Offer=>({kind:'identity',owner:0,id,cost,sold:false}))
  for(let i=0;i<4;i++)buy(g,i)
  return {g,m,next:g.offers[4]!}
}

test('장착 1개와 예비 4개를 보유하면 신규 구매가 차단되고 판매 후 다시 구매할 수 있다',()=>{
  const {g,m,next}=setup()
  expect(m.bag).toHaveLength(5)
  const before=structuredClone(g)
  buy(g,4)
  expect(g).toEqual(before)
  expect(unavailable(g,next)).toBe('예비 가득 참')
  expect(prep(g)).toContain('예비 가득 참')
  expect(preview(g,4)).toContain('data-do="buy:4" disabled>예비 가득 참')
  expect(inventory(g,0)).toContain('data-do="equip:0" disabled')
  equip(g,0,0)
  expect(m.active).toBe(before.team[0]!.active)
  equip(g,0,m.bag[1]!.id)
  expect(m.active).toBe(m.bag[1]!.id)
  sell(g,0,m.active)
  expect(unavailable(g,next)).toBe('')
  buy(g,4)
  expect(m.bag).toHaveLength(5)
  expect(next.sold).toBe(true)
})

test('예비가 가득 차도 중복 동기화, E.G.O와 다른 수감자의 인격 구매는 유지한다',()=>{
  const {g,m}=setup()
  const e=egos.find(e=>e.owner===0&&!m.owned.includes(e.id))!
  const other=profiles.find(p=>p.owner===1&&p.id!==g.team[1]!.active)!
  g.offers=[{...g.offers[0]!,sold:false},
    {id:e.id,owner:0,cost:2,kind:'ego',sold:false},
    {id:other.id,owner:1,cost:other.cost,kind:'identity',sold:false}]
  g.offers.forEach((_,i)=>buy(g,i))
  expect(m.bag).toHaveLength(5)
  expect(m.bag[1]!.sync).toBe(2)
  expect(m.owned).toContain(e.id)
  expect(g.team[1]!.bag.some(x=>x.id===other.id)).toBe(true)
})

test('미장착 상태에서도 예비 상한을 적용한다',()=>{
  const {g,m,next}=setup()
  sell(g,0,m.bag[1]!.id)
  equip(g,0,0)
  expect(m.active).toBe(0)
  expect(unavailable(g,next)).toBe('예비 가득 참')
  equip(g,0,m.bag[0]!.id)
  expect(unavailable(g,next)).toBe('')
})

test('기존 초과 보유 세이브는 인격을 유지하고 예비가 4개 미만일 때만 신규 구매를 허용한다',()=>{
  const {g,m,next}=setup()
  m.bag.push({id:g.offers[5]!.id,sync:3,sp:10})
  const before=structuredClone(g)
  buy(g,4)
  expect(g).toEqual(before)
  expect(inventory(g,0)).toContain('data-do="equip:0" disabled')
  sell(g,0,m.bag[1]!.id)
  expect(unavailable(g,next)).toBe('예비 가득 참')
  sell(g,0,m.bag[1]!.id)
  expect(unavailable(g,next)).toBe('')
})
