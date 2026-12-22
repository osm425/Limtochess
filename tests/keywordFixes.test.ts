import {expect,test} from 'vitest'
import {effects,identity,profiles} from '../src/core/data'
import {newGame,launch,enter} from '../src/core/game'
import {playAction,start} from '../src/core/battle'
import {context,fire,openTurn,closeTurn} from '../src/core/effects'
import {count,grant,power} from '../src/core/status'
import {freshState,type Action} from '../src/core/fighter'
import {selectDefense} from '../src/core/guards'

function setup(id:number,sync=4){
  const g=newGame(47),p=identity(id)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  Object.assign(g.team[p.owner]!,{active:id,bag:[{id,sync,sp:0}]})
  launch(g)
  const b=start(g),u=b.allies.find(x=>x.profile===id)!,v=b.foes[0]!
  for(const x of [u,v])Object.assign(x,{hp:5000,max:5000,breaks:[],speed:5,sp:0,state:freshState(),passives:[],live:[],support:[],constants:undefined})
  const foe={unit:v,skill:{...v.skills[0]!,base:1,coins:[0],effects:[],weight:1}}
  const q:Action={target:u,guard:true,ally:{unit:u,skill:u.skills[0]!},foe}
  b.queue=[q];b.logs=[]
  const use=(index:number,at='use',coin=0)=>{
    const c=context(u,v,u.skills[index]!)
    fire(b,c,at,coin)
    return c
  }
  return {b,u,v,q,use,foe,act:()=>[...playAction(g,b)]}
}

test('모든 인격의 동기화별 수비·추가 스킬에 범위 밖 코인 또는 중복 연결이 없다',()=>{
  expect(profiles).toHaveLength(199)
  for(const p of profiles)for(const [i,guards] of p.guards.entries()){
    expect(guards[0]).toBe(p.steps[i]![3])
    const items=[...guards,...Object.values(p.extra[i]!)]
    for(const s of items){
      for(const id of s.effects??[])expect(effects[id]!.coin??0,p.id+' '+s.name).toBeLessThanOrEqual(s.coins.length)
    }
    for(const list of [guards,Object.values(p.extra[i]!)]){
      expect(new Set(list.map(s=>s.name+'/'+s.kind)).size).toBe(list.length)
    }
  }
})
test('내려박기의 동기화에 따라 다음 턴 자기 강화만 예약된다',()=>{
  for(let i=1;i<=4;i++){
    const {u,v,use}=setup(10701,i)
    use(1)
    expect(u.state.next['공격 위력 증가']?.power).toBe(1)
    expect(u.state.next['피해량 증가']?.power??0).toBe(i===1?0:1)
    expect(v.state.next).toEqual({})
  }
})
test('사랑/증오 횟수는 단계별 사용 및 적중량만 더하고 먼저 소모한다',()=>{
  for(let i=1;i<=4;i++){
    const {u,v,b,use}=setup(10312,i)
    const c=use(0)
    expect(count(u,'사랑/증오')).toBe(i===1?2:3)
    fire(b,c,'hit',2)
    expect(count(u,'사랑/증오')).toBe([4,5,5,6][i-1])
    expect(count(v,'사랑/증오')).toBe(0)
  }
  const {u,v,b,use}=setup(10312)
  grant(u,'사랑/증오',10,true)
  expect(use(2).mods['코인값']).toBe(2)
  expect(count(u,'사랑/증오')).toBe(6)
  for(let i=0;i<3;i++)fire(b,context(u,v,u.guard),'use')
  expect(count(u,'사랑/증오')).toBe(14)
})
test('삼연의 검흔 기본량과 얽힘 비례량을 합산한다',()=>{
  for(const n of [0,1,4]){
    const {u,v,use}=setup(10415)
    grant(u,'얽힘',n)
    use(0,'hit',3)
    expect(power(v,'검흔[잔상]')).toBe(2+n)
  }
})
test('리우 홍루 화상은 적중 전 상태와 정신력을 판정한다',()=>{
  for(const prior of [0,2])for(const i of [1,2]){
    const {v,use}=setup(10604)
    grant(v,'화상',prior)
    use(i,'hit',1)
    expect(power(v,'화상')).toBe(prior+1+Number(!!prior&&i===1))
    expect(count(v,'화상')).toBe(1+Number(!!prior&&i===2))
  }
  for(const sp of [29,30,44,45]){
    const {u,v,use}=setup(10604)
    u.sp=sp;use(1,'hit',2)
    expect(count(v,'화상')).toBe(sp<30?1:sp<45?2:3)
  }
})
test('컷 오프는 저단계에서만 가위날 10이 필요하고 재봉 대상은 다음 턴에 적용된다',()=>{
  for(const tier of [1,2,3,4])for(const n of [9,10]){
    const {u,v,use}=setup(11111,tier)
    grant(u,'핏빛 가위날',n)
    use(1,'hit',3)
    expect(power(v,'재봉 대상')).toBe(0)
    expect(v.state.next['재봉 대상']?.power??0).toBe(Number(tier===4||n===10))
  }
})
test('신선도 유지의 즉시 마비와 출혈 대상 다음 턴 마비를 구분한다',()=>{
  for(const n of [0,1]){
    const {v,use}=setup(11204)
    grant(v,'출혈',n)
    use(0,'hit',1)
    expect(power(v,'마비')).toBe(1)
    expect(v.state.next['마비']?.power??0).toBe(n)
  }
})
test('악몽 사냥은 4코인에서 침잠 흡수를 한 번만 판정하고 본인에게 두 효과를 예약한다',()=>{
  for(const tier of [3,4])for(const [rng,amount,success] of [[.1,0,true],[.9,9,false],[.9,12,true]] as const){
    const {b,u,v,use}=setup(11209,tier)
    let calls=0
    b.rng=Object.assign(()=>{calls++;return rng},{clone:()=>b.rng})
    grant(v,'침잠',amount)
    use(2,'hit',4)
    expect(calls).toBe(1)
    expect(power(v,'침잠')).toBe(amount===12?2:amount)
    expect(u.state.next['플러스 코인 강화']?.power??0).toBe(Number(success))
    expect(u.state.next['피해량 증가']?.power??0).toBe(success?tier===3?1:3:0)
    expect(v.state.next).toEqual({})
  }
})
test('살주에 골단이 섞이지 않고 육참 합 패배 후 골단을 예약한다',()=>{
  const {b,u,q,foe,act}=setup(10508)
  expect(u.guard?.name).toBe('살주')
  expect(u.guard?.coins).toHaveLength(1)
  expect(u.guards?.[1]?.coins).toHaveLength(4)
  q.guard=false;q.ally!.skill=u.skills[2]!;foe.skill.base=80
  act()
  expect(b.queue[0]?.ally?.skill.name).toBe('골단')
})
test('마침표 홍루의 탄환이 바닥나면 전투 호흡 대신 그림자의 건너편을 사용한다',()=>{
  for(const sync of [1,2,3,4])for(const n of [0,18]){
    const {u,b,q,act}=setup(10611,sync)
    grant(u,'탄환',n)
    openTurn(b)
    expect(q.defense?.name).toBe(n?'전투 호흡':'그림자의 건너편')
    expect(act()[0]?.ally?.skill).toBe(q.defense)
  }
})
test('질투 공명에 따른 반격 교체는 슬롯별로 적용하고 턴당 2회로 제한한다',()=>{
  for(const tier of [1,4])for(const envy of [3,4,6]){
    const {u,b,q}=setup(11012,tier)
    b.resonance=[0,0,0,0,0,0,envy]
    b.queue=[q,{...q},{...q}]
    for(const x of b.queue)selectDefense(b,x)
    const upgraded=u.guards![tier<4?0:envy>=6?2:envy>=4?1:0]
    expect(b.queue.map(x=>x.defense)).toEqual([upgraded,upgraded,u.guard])
  }
})
test('원호 전용 스킬은 다른 아군을 향한 일방 공격에만 연결한다',()=>{
  const {u,b,q,foe}=setup(10212)
  const ally=b.allies.find(x=>x!==u)!
  b.queue.push({foe,target:ally,guard:false})
  grant(u,'천구성도',10)
  openTurn(b)
  expect(q.defense?.name).toBe('존명.')
  expect(b.queue[1]?.protectedUnit).toBe(ally)
  expect(b.queue[1]?.defense?.name).toContain('운해현현')
  expect(power(u,'원호 방어')).toBe(0)
})
test('중간 코인 적중 보너스는 마지막 코인의 두 부여 효과에만 적용된다',()=>{
  const {u,v,b}=setup(10102)
  const c=context(u,v,u.skills[2])
  fire(b,c,'hit',1);fire(b,c,'hit',2)
  expect(power(v,'파열')).toBe(0)
  fire(b,c,'hit',3)
  expect(power(v,'파열')).toBe(3)
  expect(v.state.next['관통 취약']?.power).toBe(3)
})
test('바늘못은 2스킬의 4번째 코인에서 한 번만 부여한다',()=>{
  const {u,v,use}=setup(10717)
  grant(u,'바늘이',2)
  use(1,'hit',3)
  expect(power(v,'바늘못')).toBe(0)
  use(1,'hit',4)
  expect(power(v,'바늘못')).toBe(2)
})
test('출혈 보너스는 적중 전 대상의 부정 효과 수로 판정한다',()=>{
  for(const n of [2,3]){
    const {v,use}=setup(10109)
    for(const k of ['화상','속박','마비'].slice(0,n))grant(v,k,1)
    use(2,'hit',3)
    expect(power(v,'출혈')).toBe(n===2?1:3)
  }
})
test('시간 대여는 턴 종료에 예약하고 피격 시 진동은 이후 다른 공격에도 작동한다',()=>{
  const {b,u,v}=setup(10309)
  openTurn(b)
  expect(power(u,'T사의 시간 대여')).toBe(0)
  expect(u.state.next['T사의 시간 대여']).toBeUndefined()
  const c=context(u,v,u.guard)
  fire(b,c,'use')
  fire(b,c,'hurt',1)
  fire(b,context(u,v),'hurt',2)
  expect(v.state.next['진동']?.power).toBe(6)
  closeTurn(b)
  expect(u.state.next['T사의 시간 대여']?.power).toBe(4)
})
test('해금은 턴 종료 시 지령의 가호 부족분만 채우고 그만큼 다음 턴 카르마를 예약한다',()=>{
  const {b,u,v}=setup(10115)
  grant(u,'지령의 가호',4)
  fire(b,context(u,v,u.guard),'use')
  expect(power(u,'해금 - II')).toBe(0)
  closeTurn(b)
  expect(power(u,'해금 - II')).toBe(1)
  expect(power(u,'지령의 가호')).toBe(6)
  expect(u.state.next['카르마']?.power).toBe(10)
})
test('지정한 수비기의 피격 보너스는 다른 스킬이나 턴당 상한을 넘어서 적용되지 않는다',()=>{
  const {b,u,v}=setup(10412)
  const c=context(u,v,u.guard)
  for(let coin=1;coin<=5;coin++)fire(b,c,'hurt',coin)
  fire(b,context(u,v,u.skills[0]),'hurt',1)
  expect(count(v,'출혈')).toBe(3)
})
test('같은 이름의 공격과 반격을 구분한다',()=>{
  const {b,q,u}=setup(11216)
  // 턴당 획득 상한은 20이므로 10은 이전 턴에서 이월한다.
  u.state.now['새벽불']={power:10,count:0}
  grant(u,'새벽불',20)
  expect(power(u,'새벽불')).toBe(30)
  selectDefense(b,q)
  expect(q.defense?.kind).toBe('반격')
  expect(q.defense?.name).toBe('새벽녘')
  expect(u.extra?.['새벽녘']?.kind).not.toBe('반격')
})
