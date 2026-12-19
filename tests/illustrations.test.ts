import {expect,test} from 'vitest'
import pack from 'virtual:identity-art'
import {profiles} from '../src/core/data'
import {artKey,artwork,parseFile,variant,source,registered} from '../src/illustrations'
import {buy,enter,launch,newGame} from '../src/core/game'
import {start,tick} from '../src/core/battle'
import {arena,inventory,prep,preview} from '../src/views'

test('인격 ID별 그림 두 칸과 동기화 경계',()=>{
  expect([1,2,3,4].map(variant)).toEqual(['before','before','after','after'])
  const slots=new Set<string>()
  for(const p of profiles){
    for(const n of [1,2,3,4]){
      const key=artKey(p.id,n>2?'after':'before')
      expect(artwork(p.id,n)).toContain('data-key="'+key+'"')
      slots.add(key)
    }
  }
  expect(slots.size).toBe(profiles.length*2)
})

test('등록 시 파일 이름, 확장자와 인격 존재 여부를 확인한다',()=>{
  expect(parseFile('src/art/10101_before.webp')).toBe('10101_before')
  expect(parseFile('C:\\folder\\10101-후.JPG')).toBe('10101_after')
  expect(parseFile('10101_전.png')).toBe('10101_before')
  expect(parseFile('10101_AFTER.avif')).toBe('10101_after')
  for(const file of ['20101_before.png','10101_after.svg','10101.png','10101_after.png.exe']){
    expect(parseFile(file)).toBeUndefined()
  }
})

test('미출전 수감자는 사진을 비워 두고 인격을 장착하면 다시 표시한다',()=>{
  const g=newGame(72)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  const m=g.team[0]!
  m.bag=[{id:10101,sp:0,sync:1}]
  const slot=()=>prep(g).split('data-do="member:0"')[1]!.split('</button>')[0]!
  m.active=0
  const empty=slot()
  expect(empty).toContain('미출전')
  expect(empty).not.toMatch(/<img|<svg|disabled/)
  m.active=10101
  expect(slot()).toContain('10101_before')
})

test('구매 미리보기는 다음 단계, 전투 및 장착 화면은 실제 단계로 표시한다',()=>{
  const g=newGame(72)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  const m=g.team[0]!
  m.active=10101
  m.bag=[{id:m.active,sp:0,sync:2}]
  g.offers[0]={id:m.active,cost:1,kind:'identity',owner:0,sold:false}
  expect(inventory(g,0)).toContain('10101_before')
  expect(preview(g,0)).toContain('10101_after')
  expect(m.bag[0]!.sync).toBe(2)
  buy(g,0)
  expect(inventory(g,0)).toContain('10101_after')
  expect(prep(g)).toContain('10101_after')
  expect(arena(g,start(g),true,1,-1)).toContain('10101_after')
})


test.skipIf(!Object.keys(pack).length)('배치된 인격별 전후 원화, 카드, 프로필과 기본 동작을 연결한다',()=>{
  expect(registered()).toBe(profiles.length*2)
  expect(pack['11017_before']).toBe(pack['10316_before'])
  expect(pack['11017_after']).toBe(pack['10316_after'])
  expect(pack['11017_cardBefore']).not.toBe(pack['10316_cardBefore'])
  for(const {id} of profiles){
    const before=artKey(id,'before'),after=artKey(id,'after')
    const shared=id%100===1
    for(const [key,card] of [[before,'cardBefore'],[after,'cardAfter']] as const){
      expect(pack[shared?id+'_shared':key]).toBeTruthy()
      expect(source(key,'tile')).toBeTruthy()
      expect(source(key,'tile')).toBe(pack[id+'_'+(shared?'cardShared':card)])
      expect(source(key,'profile')).toBe(pack[id+'_profile'])
      for(const pose of ['idle','hit','move'] as const){
        expect(pack[id+'_'+pose]).toBeTruthy()
        expect(source(key,'sprite',pose)).toBe(pack[id+'_'+pose])
      }
    }
  }
  expect(source('10104_before','sprite','down')).toBe(pack['10104_hit'])
  expect(source('10110_after','sprite','evade')).toBe(pack['10110_guard'])
})

test('광역 공격에 수비한 수감자와 함께 피격된 동료의 자세를 구분한다',()=>{
  const g=newGame(72)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  launch(g)
  const b=start(g),unit=b.allies[0]!,enemy=b.foes[0]!
  unit.guard={...unit.skills[0]!,kind:'회피'}
  b.queue=[{ally:{unit,skill:unit.skills[0]!},target:unit,guard:true,
    foe:{unit:enemy,skill:{...enemy.skills[0]!,weight:2,base:1,coins:[1]}}}]
  tick(g,b)
  const html=arena(g,b,true,1,-1)
  expect(html).toContain('data-pose="evade"')
  expect(html).toContain('data-pose="hit"')
  expect(Object.keys(b.last!.damage)).toHaveLength(2)
})
