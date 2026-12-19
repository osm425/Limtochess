import {expect,test} from 'vitest'
import art from 'virtual:enemy-art'
import {enemies} from '../src/core/data'
import {enemySprite} from '../src/art/enemies'
import {activeMotion,motionDuration,motionKey} from '../src/art/attacks'
import {start,playAction} from '../src/core/battle'
import {newGame,enter,launch} from '../src/core/game'
import {arena} from '../src/views'

function setup(){
  const g=newGame(47)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  launch(g)
  const b=start(g)
  const unit=b.foes[0]!,target=b.allies[0]!
  const foe={unit,skill:unit.skills[0]!}
  b.queue=[{foe,target,guard:false}]
  return {g,b,foe,target}
}

test('엑셀의 모든 적 버전이 외형과 스킬별 동작을 가진다',()=>{
  const {foe}=setup()
  for(const e of enemies){
    const form=art.forms[art.versions[e.id]!]!
    expect(form.poses.idle).toBeTruthy()
    expect(enemySprite(e.id,'hit')).toContain(form.poses.hit??form.poses.idle)
    const unit={...foe.unit,label:e.id,skills:e.skills}
    for(const skill of e.skills){
      const key=motionKey({unit,skill})!
      expect(key).toMatch(new RegExp('^'+art.versions[e.id]+'_S'))
      expect(art.attacks[key]?.length).toBeGreaterThan(0)
    }
  }
})
test('같은 적도 외형별로 구분하고 공유, 분할, 단일 포즈를 읽는다',()=>{
  expect(art.forms.E001_0!.poses.idle).toBe(art.forms.E066_0!.poses.idle)
  expect(art.versions['E043-01']).not.toBe(art.versions['E043-02'])
  expect(art.versions['E043-01']).toBe(art.versions['E043-03'])
  expect(art.attacks.E008_0_S1).toEqual(art.attacks.E008_0_S3)
  expect(art.attacks.E005_0_S3).toHaveLength(4)
  expect(art.attacks.E002_0_S2![0]!.ms).toBe(0)
  expect(art.attacks.E002_0_S2![0]!.url).toMatch(/\.png$/)
  expect(enemySprite('E112-01','down')).toContain(art.forms.E112_0!.poses.down!)
})
test('적의 일방 공격은 오른쪽 캐릭터에서 재생하고 타격 시 한 번만 피해를 준다',()=>{
  const {g,b,foe,target}=setup()
  const it=playAction(g,b)
  const hp=target.hp
  const key=motionKey(foe)!
  expect(it.next().value.phase).toBe('rush')
  const windup=it.next().value
  expect(activeMotion(windup)).toBe(key)
  expect(motionDuration(windup)).toBeGreaterThan(0)
  expect(target.hp).toBe(hp)
  const html=arena(g,b,false,1,-1,windup)
  expect(html).toContain('data-motion="'+key+'"')
  expect(html).toContain('data-version="'+foe.unit.label+'"')
  const strike=it.next().value
  expect(activeMotion(strike)).toBe(key)
  expect(target.hp).toBe(hp-b.last!.damage[target.key]!)
  expect(it.next().done).toBe(true)
})
