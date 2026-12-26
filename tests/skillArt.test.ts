import {expect,test} from 'vitest'
import pack from 'virtual:skill-art'
import {egos,identity,profiles,sins} from '../src/core/data'
import {skillArt,skillBadge} from '../src/art/skills'
import {coinRow} from '../src/icons'
import {newGame} from '../src/core/game'
import {party} from '../src/core/fighter'

const local=test.skipIf(!Object.keys(pack.icons).length)
local('모든 인격의 동기화 단계별 기본·수비·변형 스킬이 같은 인격과 속성의 그림을 사용한다',()=>{
  const errors:string[]=[]
  for(const p of profiles)for(let i=0;i<4;i++){
    const list=[...p.steps[i]!.slice(0,3),...p.guards[i]!,...Object.values(p.extra[i]!)]
    for(const s of list){
      if(!s)continue
      const selected=skillArt(s)
      const match=pack.icons[p.id+'_'+s.name]?.find(x=>x.src===selected.face)
      if(!selected.rim||!selected.back||!match||match.sin!==(sins[s.sin]??'무속성')){
        errors.push([p.id,i+1,s.name].join(' '))
      }
    }
  }
  expect(errors).toEqual([])
})
local('3스킬과 반격의 이름이 같을 때, 동기화 전후 및 변형 기술이 다를 때 각각 구별한다',()=>{
  const rodion=identity(10902)
  const attack=skillArt(rodion.steps[3]![2]!),counter=skillArt(rodion.guards[3]![1]!)
  expect(attack.slot).toBe(3)
  expect(counter.slot).toBe(0)
  expect(attack.face).not.toBe(counter.face)
  expect(attack.rim).not.toBe(counter.rim)
  const sang=identity(10101)
  expect(skillArt(sang.guards[0]![0]!).face).not.toBe(skillArt(sang.guards[3]![0]!).face)
  const faust=identity(10215)
  expect(skillArt(faust.steps[3]![0]!).face).not.toBe(skillArt(faust.extra[3]!['도축 - 갈비뼈']!).face)
})
local('각성 후에도 이름이 그대로인 공격과 수비는 해당 상태의 그림으로 전환한다',()=>{
  const g=newGame(12)
  for(const [id,state] of [[11009,'불안정 E.G.O'],[10215,'구속 해제 - 창작 몰입']] as const){
    const p=identity(id),member=g.team[p.owner]!
    member.active=id
    member.bag=[{id,sync:4,sp:20}]
    const u=party(g).find(x=>x.profile===id)!
    u.state.now[state]={power:1,count:1}
    const list=id===11009?[u.skills[0]!,u.skills[1]!,u.guard!]:[u.skills[0]!]
    for(const s of list){
      const alt=pack.icons[id+'_'+s.name]!.find(x=>x.alt)!
      expect(skillArt(s,u).face).toBe(alt.src)
      expect(skillArt(s).face).not.toBe(alt.src)
    }
  }
})
local('같은 원본을 공유하는 스킬은 같은 URL을 참조한다',()=>{
  const rodion=identity(10902)
  expect(skillArt(rodion.guards[3]![0]!).face).toBe(skillArt(rodion.guards[3]![1]!).face)
})
local('E.G.O의 각성과 침식에 각각 죄악별 원형 테두리를 사용한다',()=>{
  for(const e of egos)for(const s of [e.awake,e.corrode]){
    if(!s)continue
    const a=skillArt(s)
    expect(a.rim).toBeTruthy()
    expect(a.rim).toBe(pack.frames[sins[s.sin]+'EGO']?.ego)
    expect(a.ego).toBe(true)
  }
})
test('적은 공격 유형 문양을 표시하고 공격 중에는 현재 코인만 강조한다',()=>{
  const skill={...profiles[0]!.steps[3]![0]!}
  expect(skillBadge(skill)).toContain('skillMark')
  const html=coinRow([true,false,'pending'],undefined,2)
  expect(html.match(/aria-current/g)).toHaveLength(1)
  expect(html).toContain('aria-label="뒷면" aria-current="true"')
})
