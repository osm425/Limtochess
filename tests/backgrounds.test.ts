import {expect,test,vi} from 'vitest'
import urls from 'virtual:battle-backgrounds'
import {battleBackground,enemyBackgrounds} from '../src/art/backgrounds'
import {enemies} from '../src/core/data'
import {buildFloor,floors,type Stage} from '../src/core/content'
import {paint,prepareScene} from '../src/scene'

function mixed(){
  const stage=buildFloor(2,93).find(s=>s.kind==='normal')!
  stage.level=21
  stage.foes=['E074-01','E074-01','E002-01'].map(id=>({...stage.foes[0]!,id}))
  return stage
}
const images:Record<number,string>={43:'검문소',45:'연구소',46:'연구소',52:'연구소',54:'연구소'}

test('같은 불한당도 버전과 원작 레벨에 따라 출현 장이 달라진다',()=>{
  expect(enemyBackgrounds('E112-01',2)).toEqual([7])
  expect(enemyBackgrounds('E112-01',6)).toEqual([8,10])
  expect(enemyBackgrounds('E112-01',16)).toEqual([31,39])
  expect(enemyBackgrounds('E191-03',1)).toEqual([1])
  expect(enemyBackgrounds('E032-02',37)).toContain(223)
  expect(enemyBackgrounds('E032-01',63)).toEqual([375])
  expect(enemyBackgrounds('E059-02',50)).toContain(251)
})

test('후보 그림 수와 관계없이 같은 적 두 명과 다른 적 한 명의 추첨 비중은 2:1이다',()=>{
  const s=mixed()
  let checkpoint=0
  for(let i=0;i<6000;i++){
    s.scenerySeed=i
    if(battleBackground(s,images)==='검문소')checkpoint++
  }
  expect(checkpoint/6000).toBeCloseTo(2/3,1)
})

test('저장 복원 및 사망 후 재시도에서 배경을 유지하고 누락된 파일은 제외한다',()=>{
  const s=mixed()
  for(const seed of [s.scenerySeed,undefined]){
    s.scenerySeed=seed
    const first=battleBackground(s,images)
    const retry:Stage=JSON.parse(JSON.stringify(s))
    retry.foes[0]!.hp=0
    retry.turns=10
    expect(battleBackground(retry,images)).toBe(first)
  }
  expect(battleBackground(s,{43:'검문소'})).toBe('검문소')
  expect(battleBackground(s,{})).toBeUndefined()
  expect(battleBackground({...s,foes:[]},images)).toBeUndefined()
})

const artTest=test.skipIf(!Object.keys(urls).length)
artTest('전체 적 버전의 본편·대체 장소가 실제 파일과 연결되고 모든 층의 전투에서 배경을 뽑는다',()=>{
  for(const row of enemies){
    for(const level of new Set([row.hp[0]![0]!,...row.origins.map(o=>o[0]!)])){
      const pool=enemyBackgrounds(row.id,level)
      expect(pool.length,row.id).toBeGreaterThan(0)
      for(const id of pool)expect(urls[id],row.id+' BG'+id).toBeTruthy()
    }
  }
  for(const floor of floors.keys())for(const s of buildFloor(floor,35)){
    expect(Boolean(battleBackground(s))).toBe(s.foes.length>0)
  }
})

artTest('준비 중 한 장만 읽고 같은 이미지를 전장에 붙인다',()=>{
  const root={replaceChildren:vi.fn()}
  const ImageStub=vi.fn(class {src='';complete=true;naturalWidth=2000})
  vi.stubGlobal('Image',ImageStub)
  vi.stubGlobal('document',{querySelector:()=>root})
  try{
    const stage=mixed()
    const image=prepareScene(stage)
    expect(image?.src).toBe(battleBackground(stage))
    expect(prepareScene(stage)).toBe(image)
    paint(2,stage)
    expect(root.replaceChildren).toHaveBeenCalledWith(image)
    expect(ImageStub).toHaveBeenCalledTimes(1)
  }finally{vi.unstubAllGlobals()}
})
