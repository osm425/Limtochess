import {prepareCoins,sequence} from '../src/core/coins'
import {expect,test} from 'vitest'
import {newGame,enter,launch} from '../src/core/game'
import {start} from '../src/core/battle'
import {identity,effects,type Skill} from '../src/core/data'
import {freshState} from '../src/core/fighter'
import {context,fire,enterCombat,openTurn,closeTurn} from '../src/core/effects'
import {count,power,grant,beginStatuses,hurt,pay,onHit,burst} from '../src/core/status'

function setup(id:number,tier=4){
  const g=newGame(47)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'))
  launch(g)
  const b=start(g)
  b.energy.fill(30);b.turn=2;b.queue=[]
  for(const x of [...b.allies,...b.foes])Object.assign(x,{
    hp:500,max:500,sp:0,speed:5,state:freshState(),live:[],passives:[],support:[],constants:undefined,breaks:[],stagger:0
  })
  const p=identity(id),u=b.allies[p.owner]!,v=b.foes[0]!
  Object.assign(u,{profile:id,label:p.name,tags:p.tags,sync:tier,skills:p.steps[tier-1]!.slice(0,3).filter(Boolean),
    passives:p.passives.filter(q=>q.low<=tier&&q.high>=tier),guards:p.guards[tier-1],extra:p.extra[tier-1]})
  const allies=b.allies.filter(x=>x!==u)
  function turn(sin=0,n=0){
    b.queue=allies.slice(0,n).map(x=>({ally:{unit:x,skill:{...x.skills[0]!,sin}},guard:false,target:v}))
    openTurn(b)
  }
  enterCombat(b)
  return {b,u,v,allies,turn}
}

test('피쿼드호 선장은 오만 3 공명 후 처치한 공격이 끝나야 자신과 정신력이 낮은 두 명에게 호흡을 준다',()=>{
  for(const tier of [3,4])for(const res of [2,3]){
    const {b,u,v,allies,turn}=setup(10808,tier)
    allies[3]!.sp=-25;allies[4]!.sp=-23
    turn(5,res)
    const c=context(u,v,u.skills[0])
    fire(b,c,'after')
    expect(power(u,'호흡')).toBe(0)
    expect(allies.some(a=>power(a,'호흡'))).toBe(false)
    v.hp=0;fire(b,c,'after')
    const ok=tier===4&&res===3
    expect([power(u,'호흡'),count(u,'호흡')]).toEqual(ok?[4,2]:[0,0])
    expect(allies.map(a=>power(a,'호흡')).filter(Boolean)).toEqual(ok?[4,4]:[])
    expect(power(allies[3]!,'호흡')).toBe(ok?4:0)
  }
})
test('가라앉는 지식은 보호막에 맞은 경우만 추가 지급하고 5회째부터 중단한다',()=>{
  for(const tier of [3,4]){
    const {b,u,v,turn}=setup(10108,tier)
    turn()
    for(let i=0;i<5;i++)fire(b,{...context(u,v),hitShield:i>0},'hurt',1)
    expect(power(v,'침잠')).toBe(tier===4?7:4)
  }
})
test('약속된 못은 보존 2 미만, 2~11, 12 이상에서 비용과 부여량이 구분된다',()=>{
  for(const [before,cost,n] of [[1,0,0],[2,2,1],[11,2,1],[12,4,2]] as const){
    const {b,u,v,turn}=setup(10315)
    turn();u.state.now['보존']!.count=before
    fire(b,context(u,v,u.skills[1]),'hit',1)
    expect(power(v,'약속된 못')).toBe(n)
    expect(count(u,'보존')).toBe(before-cost)
  }
})
test('르누아르 첫 등장 충전과 약속된 못 진동 폭발의 턴 상한이 독립적이다',()=>{
  const {b,u,v,turn,allies}=setup(10315)
  const mate=allies[0]!
  mate.tags='르누아르'
  mate.skills=[identity(10202).steps[3]![0]!]
  b.allies=[u,mate];u.state=freshState()
  enterCombat(b);turn()
  expect([count(u,'보존'),count(mate,'충전')]).toEqual([10,2])
  grant(v,'진동',5);grant(v,'약속된 못',1)
  for(let i=0;i<3;i++)burst(b,u,v)
  expect([count(u,'충전'),count(mate,'충전')]).toEqual([4,6])
})
test('사수의 파이프는 방어 레벨 감소 4부터 화상에 비례하고 턴 누적 20으로 제한한다',()=>{
  for(const tier of [3,4]){
    const {b,u,v,turn}=setup(11107,tier)
    turn();grant(v,'화상',15);grant(v,'방어 레벨 감소',3)
    const hit=()=>fire(b,context(u,v,u.skills[0]),'attack')
    hit();expect(power(u,'호흡')).toBe(0)
    grant(v,'방어 레벨 감소',1);hit()
    expect(power(u,'호흡')).toBe(tier===4?15:7)
    hit();hit();hit();expect(power(u,'호흡')).toBe(20)
  }
})
test('전류 해체는 동기화에 따라 자신과 충전 인격을 우선해서 지급한다',()=>{
  for(const tier of [3,4]){
    const {b,u,v,turn,allies}=setup(10210,tier)
    const [x,y,z]=[allies[0]!,allies[1]!,allies[2]!]
    x.skills=[identity(10401).steps[3]![0]!]
    y.skills=z.skills=[identity(10202).steps[3]![0]!]
    b.allies=[u,x,y,z];grant(y,'충전',3,true);grant(z,'충전',2,true)
    turn();grant(u,'충전',4);v.hp=0
    fire(b,context(u,v,u.skills[0]),'kill',1)
    expect([u,x,y,z].map(a=>count(a,'충전'))).toEqual(tier===4?[6,0,8,7]:[4,0,3,5])
  }
})
test('서포트는 사망한 다음 턴부터 첫 아군에게만, 출혈은 적별 첫 타격, 진동은 피격 3회까지 적용한다',()=>{
  const {b,u,v,turn,allies}=setup(10412)
  const a=allies[0]!,w=b.foes[1]!
  u.hp=0;u.state.dead=b.turn
  turn(1,3);expect(a.support).toHaveLength(0)
  b.turn++;turn(1,3)
  expect(allies[1]!.support).toHaveLength(0)
  grant(w,'출혈',4);grant(v,'진동',2)
  for(const target of [v,v,w])fire(b,context(a,target),'hit',1)
  expect([power(v,'출혈'),count(v,'출혈'),power(w,'출혈'),count(w,'출혈')]).toEqual([1,1,5,2])
  for(let i=0;i<4;i++)fire(b,context(a,v),'hurt',1)
  expect([power(v,'진동'),count(v,'진동')]).toEqual([5,4])
})
test('되먹임은 보호막 피격일 때 공격자별 두 번, 다른 대상과 횟수를 공유하지 않는다',()=>{
  const {b,u,v,turn}=setup(10416)
  turn()
  const w=b.foes[1]!
  fire(b,context(u,v),'hurt',1)
  expect(power(v,'진동')).toBe(0)
  for(const x of [v,v,v,w])fire(b,{...context(u,x),hitShield:true},'hurt',1)
  expect([power(v,'진동'),power(w,'진동')]).toEqual([4,2])
})
test('불나방은 체력 20% 이하에서 화상을 한 번만 보충하고 사망 후에만 분배한다',()=>{
  const {b,u,v,turn}=setup(10211)
  u.hp=101;turn();expect(power(u,'화상')).toBe(0)
  u.hp=100;grant(u,'화상',5);turn()
  expect(power(u,'화상')).toBe(30);expect(power(v,'화상')).toBe(0)
  pay(u,'화상',1);turn();expect(power(u,'화상')).toBe(29)
  b.foes=b.foes.slice(0,2)
  hurt(b,u,500,v);closeTurn(b)
  expect(b.foes.map(x=>power(x,'화상'))).toEqual([5,5])
})
test('크랲 파쇄는 적 진동을 확인해 적에게만 침잠 횟수를 적용한다',()=>{
  const {b,u,v,turn}=setup(10807)
  turn();fire(b,context(u,v),'hit',1);expect(count(v,'침잠')).toBe(0)
  grant(v,'진동',1);fire(b,context(u,v),'hit',1)
  expect([count(u,'침잠'),count(v,'침잠')]).toEqual([0,1])
})
test('차원의 틈은 충전 15 소모 후 공격 전 파열 횟수와 체력 비율 최저 아군의 역장을 지급한다',()=>{
  for(const n of [9,10,15]){
    const {b,u,v,turn,allies}=setup(10106)
    turn();allies[3]!.hp=10;grant(u,'충전',n,true)
    const c=context(u,v,u.skills[2])
    fire(b,c,'use');fire(b,c,'attack')
    expect(count(v,'파열')).toBe(n===15?3:0)
    expect(power(allies[3]!,'충전 역장')).toBe(n>=10?3:0)
  }
})
test('붕괴 나이프는 사용 시 파열 15×3을 충족하면 횟수와 위력을 모두 유지한다',()=>{
  for(const n of [14,15]){
    const {b,u,v,turn}=setup(10910)
    turn();grant(v,'파열',n);grant(v,'파열',2,true)
    const c=context(u,v,u.skills[0])
    fire(b,c,'use');onHit(b,u,v,false,!!c.spent.keepRupture);fire(b,c,'hit',2)
    expect([power(v,'파열'),count(v,'파열')]).toEqual(n===15?[15,3]:[17,2])
  }
})
test('앞으로 나서게는 초과분 나눗셈과 다음 턴 공명 지급 대상을 따로 계산한다',()=>{
  for(const tier of [3,4]){
    const {b,u,v,turn,allies}=setup(11215,tier)
    turn(4,3);u.state.now['충전']!.count=17
    fire(b,context(u,v),'end')
    expect(count(u,'충전')).toBe(12)
    expect(count(allies[0]!,'충전')).toBe(tier===4?3:2)
    expect(allies.filter(x=>x.state.next['충전']?.count===2)).toHaveLength(2)
    grant(u,'충전 역장',3)
    expect([power(u,'고전압 외피'),power(u,'충전 역장')]).toEqual([3,0])
  }
})
test('지령 대상과 사용 시 출혈은 타격 사이에 변경된 상태와 구분된다',()=>{
  const {b,u,v,turn}=setup(10610)
  turn();grant(u,'출혈',1)
  const c=context(u,v,u.skills[0])
  fire(b,c,'use');pay(u,'출혈',99)
  c.skill=undefined
  for(let i=0;i<3;i++)fire(b,c,'hit',1)
  expect(power(v,'파열')).toBe(6)
  const d=setup(10214);d.turn();grant(d.v,'지령 대상',1);grant(d.u,'지령의 가호',6)
  for(let i=0;i<4;i++)fire(d.b,context(d.u,d.v,d.u.skills[0]),'hit',99)
  expect([power(d.u,'호흡'),power(d.v,'침잠')]).toEqual([3,3])
})
test('엄지 지원은 엄지 소속을 우선하고 단일 적이면 부여량을 2로 높인다',()=>{
  const {b,u,v,turn,allies}=setup(10716)
  u.hp=0;u.state.dead=1;b.foes=[v]
  const a=allies[2]!
  a.tags='엄지';turn(0,3)
  fire(b,context(a,v,a.skills[0]),'win')
  expect([count(v,'진동'),count(v,'화상')]).toEqual([2,2])
})
test('충전 위력의 침잠 증가는 적 위력에만 적용하고 자신의 침잠과 적 횟수는 그대로 둔다',()=>{
  for(const tier of [3,4]){
    const {b,u,v,turn}=setup(10612,tier)
    turn();grant(u,'충전',4)
    const rule=effects.findIndex(r=>r.key==='침잠'&&!r.count&&r.to==='target'&&r.amount===1&&r.at==='hit'&&r.coin===1&&!r.cond)
    const s:Skill={...u.skills[0]!,effects:[rule]}
    u.skills=[s];fire(b,context(u,v,s),'hit',1)
    expect(power(v,'침잠')).toBe(tier===4?3:2)
    expect(count(v,'침잠')).toBe(1)
  }
})
test('버틀러식 대응은 메아리 유무와 턴당 3회 한도를 분리한다',()=>{
  const {b,u,v,turn}=setup(10209)
  turn();fire(b,context(u,v),'win')
  grant(v,'저택의 메아리',1)
  for(let i=0;i<3;i++)fire(b,context(u,v),'win')
  expect(power(v,'침잠')).toBe(7)
  b.turn++;beginStatuses(b,u);fire(b,context(u,v),'win')
  expect(power(v,'침잠')).toBe(10)
})

test('채찍은 고정 자기 출혈 20과 경혈 10당 추가 적 출혈을 분리한다',()=>{
  for(const n of [9,10,20,30]){
    const {b,u,v,turn}=setup(10310)
    turn();grant(u,'경혈',n)
    const c=context(u,v,u.extra!['아류 산초 경혈 6식 - 채찍']!)
    fire(b,c,'use');fire(b,c,'hit',2)
    expect([power(u,'출혈'),power(v,'출혈')]).toEqual([20,2+Math.min(2,Math.floor(n/10))])
    fire(b,c,'after');expect(power(u,'경혈')).toBe(Math.max(1,n-10))
  }
})
test('도박수는 진동 횟수 10 이상을 전부 이전한 뒤 자신에게 반동을 중복 적용하지 않는다',()=>{
  for(const n of [9,10,16]){
    const {b,u,v,turn}=setup(11007)
    turn();grant(u,'진동',n,true)
    fire(b,context(u,v,u.skills.find(s=>s.name==='도박수')!),'hit',1)
    if(n>=10)expect([count(u,'진동'),power(u,'진동'),count(v,'진동')]).toEqual([0,0,n])
    else expect([power(u,'진동'),count(v,'진동')]).toEqual([11,0])
  }
})
test('타오르는 일격은 대상 화상이 10 이상이면 가장 높은 공명 수만큼만 적에게 화상을 나눈다',()=>{
  for(const initial of [9,10]){
    const {b,u,v,turn}=setup(11009)
    turn(2,2);u.live=[];grant(v,'화상',initial)
    const s=[...u.skills,...Object.values(u.extra??{}),...(u.guards??[])].find(s=>s.name==='타오르는 일격')
    expect(s).toBeDefined()
    fire(b,context(u,v,s),'hit',1)
    expect(b.foes.reduce((sum,x)=>sum+power(x,'화상'),0)).toBe(initial+10+(initial===10?4:0))
  }
})
test('경외, 경멸과 부수기의 스킬 내 부여 강화는 한 번만 합산한다',()=>{
  for(const id of [10412,10506]){
    const {b,u,v,turn}=setup(id)
    turn();grant(v,'시선',1);u.speed=7
    const c=context(u,v,u.skills.find(s=>s.name===(id===10412?'경외, 경멸':'부수기')))
    fire(b,c,'use');fire(b,c,'hit',id===10412?1:2)
    if(id===10412)expect([power(v,'출혈'),power(v,'진동')]).toEqual([4,4])
    else expect(count(v,'출혈')).toBe(2)
  }
})
test('공진 모듈은 같은 코인의 선행 진동 +2 후 위력 10 이상일 때 위력 4를 소모하고 양쪽 횟수를 올린다',()=>{
  for(const n of [7,8,9,10]){
    const {b,u,v,turn}=setup(11113)
    turn();grant(v,'진동',n)
    fire(b,context(u,v,u.skills.find(s=>s.name==='T사식 공진 모듈')),'hit',2)
    expect([power(v,'진동'),count(v,'진동'),count(u,'진동')]).toEqual(n>=8?[n-2,3,2]:[n+2,1,0])
  }
})
test('성탄절 침잠은 주 대상이 비었을 때만 스킬 단위로 침잠 위력을 두 배로 한다',()=>{
  const {b,u,v,turn}=setup(10914)
  turn()
  for(const x of [v,b.foes[1]!]){
    const c=context(u,x,u.skills[0])
    fire(b,c,'use');fire(b,c,'hit',1);fire(b,c,'hit',2)
    expect(power(x,'침잠')).toBe(x===v?4:2)
  }
  expect(power(u,'침잠')).toBe(5)
})
test('시노유미 호흡은 화살 4개와 전투 횟수 한도를 모두 확인한다',()=>{
  for(const tier of [3,4]){
    const {b,u,v,turn}=setup(10213,tier)
    turn();const c=()=>context(u,v,u.skills[0])
    for(let i=0;i<5;i++)fire(b,c(),'use')
    expect(count(u,'호흡')).toBe(tier===4?4:3)
    const shot=u.extra!['섬궁[閃弓]']!
    fire(b,context(u,v,shot),'hit',1)
    expect(power(u,'화살 - 시')).toBe(3)
    const prior=count(u,'호흡')
    fire(b,c(),'use');expect(count(u,'호흡')).toBe(prior)
    grant(u,'화살 - 시',1)
    fire(b,c(),'use');expect(count(u,'호흡')).toBe(prior+1)
  }
})
test('죽은 경멸 료슈는 시선 우선 세 대상에게만 출혈과 진동 2×1을 적용한다',()=>{
  const {b,u,v,turn}=setup(10412)
  while(b.foes.length<4)b.foes.push({...v,key:'test'+b.foes.length,state:freshState()})
  turn()
  expect(power(v,'출혈')).toBe(0)
  const last=b.foes.at(-1)!
  grant(last,'시선',1);hurt(b,u,u.hp,v);closeTurn(b)
  expect(b.foes.filter(x=>power(x,'출혈'))).toHaveLength(3)
  expect([power(last,'출혈'),count(last,'출혈'),power(last,'진동'),count(last,'진동')]).toEqual([2,1,2,1])
})
test('피격 시 공격자에게 부여하는 수비 출혈은 한 적에게 위력과 횟수를 동시에 주지 않는다',()=>{
  const {b,u,v,allies}=setup(10215)
  u.hp=0;u.state.dead=1
  const a=allies[0]!
  b.queue=allies.slice(0,3).map(x=>({ally:{unit:x,skill:{...x.skills[0]!,sin:1}},target:v,guard:false}))
  b.queue.push({ally:{unit:a,skill:a.skills[0]!},foe:{unit:v,skill:v.skills[0]!},guard:true,target:a,defense:a.guard})
  openTurn(b)
  expect(a.support?.some(x=>x.passive.name==='아이언메이든 - 가시')).toBe(true)
  fire(b,context(a,v),'hurt',1)
  expect([power(v,'출혈'),count(v,'출혈')]).toEqual([4,1])
  fire(b,context(a,v),'hurt',2);fire(b,context(a,v),'hurt',3)
  expect([power(v,'출혈'),count(v,'출혈')]).toEqual([4,3])
})

test('버림은 슬롯당 한 후보만 소모하며 이미 배치한 스킬과 대상은 유지한다',()=>{
  for(const tier of [1,4]){
    const {b,u,v,turn}=setup(10105,tier)
    turn()
    b.queue=[{ally:{unit:u,skill:u.skills[0]!},target:v,guard:false}]
    u.state.round['unused:0']=0
    const c=context(u,v,u.skills[1])
    fire(b,c,'use');fire(b,c,'use')
    expect(count(u,'진동')).toBe(tier===4?4:3)
    expect(b.queue[0]!.ally!.skill).toBe(u.skills[0])
    expect(b.queue[0]!.target).toBe(v)
  }
})
test('전선참 버림의 호흡은 맨 왼쪽 슬롯에서만 추가된다',()=>{
  for(const left of [true,false]){
    const {b,u,v,turn}=setup(11018)
    turn()
    const c=context(u,v,u.skills[0]);c.personalFirst=left
    fire(b,c,'discard');fire(b,c,'discard')
    expect(power(u,'호흡')).toBe(left?2:0)
    expect(power(u,'한 모금')).toBe(left?3:0)
  }
})
test('흑수환염의 화상과 침잠은 존명 완료 후 군주의 파열 부여에만 턴당 3회 연결된다',()=>{
  for(const id of [10313,11014]){
    const {b,u,v,turn,allies}=setup(10613)
    const a=allies[0]!,mate=identity(id)
    a.tags=mate.tags;a.passives=mate.passives.filter(x=>x.high===4)
    b.allies=[u,a];turn()
    const key=id===10313?'침잠':'화상'
    const hit=()=>fire(b,context(u,v,u.skills[0]),'hit',2)
    hit();expect(power(v,key)).toBe(0)
    fire(b,context(u,v,u.skills[2]),'after')
    expect(b.queue[0]?.ally?.unit).toBe(a)
    expect(b.queue[1]?.ally?.skill.name).toBe('군주의 길을 열겠다')
    fire(b,context(u,v,b.queue[1]!.ally!.skill),'after')
    for(let i=0;i<4;i++)hit()
    expect(power(v,key)).toBe(3)
  }
})
test('서포트의 복귀 조건은 사망 이전에 복귀한 인격에는 적용하지 않는다',()=>{
  const {u,turn,allies}=setup(11212)
  u.hp=0;u.state.dead=1
  allies[0]!.state.limit.returnTurn=1
  allies[1]!.state.limit.returnTurn=2
  turn()
  expect([power(allies[0]!,'호흡'),power(allies[1]!,'호흡')]).toEqual([0,2])
})

test('운해현현은 속도 10부터 호흡 20을 얻고 횟수는 4 미만일 때만 채운다',()=>{
  for(const speed of [9,10])for(const before of [0,2,6]){
    const {b,u,v}=setup(10212)
    u.speed=speed
    if(before)grant(u,'호흡',before,true)
    const prior=power(u,'호흡')
    fire(b,context(u,v,u.extra!['흑수 묘 오의 - 운해현현[雲解顯現]']),'use')
    expect([power(u,'호흡'),count(u,'호흡')]).toEqual(speed<10?[prior,before]:[prior+20,Math.max(4,before)])
  }
})
test('가족을 위한 헌신의 자기 출혈은 체력 50% 이상이면 25, 미만이면 10이다',()=>{
  for(const hp of [249,250,500]){
    const {b,u,v}=setup(11210)
    u.hp=hp;fire(b,context(u,v,u.skills[0]),'use')
    expect(power(u,'출혈')).toBe(hp>=250?25:10)
    expect(power(v,'출혈')).toBe(0)
  }
})
test('매듭 끊기의 두 체력 조건은 75%, 50% 미만에서 각각 한 번씩 더한다',()=>{
  for(const [hp,n] of [[375,1],[374,2],[250,2],[249,3]] as const){
    const {b,u,v}=setup(10707)
    u.hp=hp
    const c=context(u,v,u.skills[2])
    fire(b,c,'hit',1);fire(b,c,'hit',2)
    expect(power(v,'출혈')).toBe(2*n)
  }
})
test('T사제 가속 절단기는 대상이 보유한 진동 위력만 회수하고 Ⅳ에서 두 배와 다음 턴 속박을 적용한다',()=>{
  for(const tier of [3,4])for(const raw of [0,1,2,6]){
    const {b,u,v}=setup(10309,tier)
    grant(v,'진동',raw)
    fire(b,context(u,v,u.skills[1]),'hit',1)
    const paid=Math.min(3,raw)
    expect([power(v,'진동'),count(u,'진동'),v.state.next['속박']?.power??0])
      .toEqual([raw-paid,paid*(tier===4?2:1),tier===4?Math.max(0,paid-1):0])
  }
})
test('갈아버리자고는 진동 폭발이 있어야 충전을 최대 4 소모하고 적에게 파열 횟수를 준다',()=>{
  for(const tremor of [0,5])for(const charge of [0,3,7]){
    const {b,u,v}=setup(11205)
    grant(v,'진동',tremor,true);grant(u,'충전',charge,true)
    fire(b,context(u,v,u.skills[2]),'hit',1)
    const used=tremor?Math.min(4,charge):0
    expect([count(v,'진동'),count(u,'충전'),count(v,'파열')]).toEqual([tremor?3:0,charge-used,used])
  }
})
test('톱날 가동은 진동이 있는 대상의 파열 위력만 1 높인다',()=>{
  for(const active of [false,true]){
    const {b,u,v}=setup(11205)
    if(!active)u.live=[]
    grant(v,'진동',3)
    fire(b,context(u,v,u.skills[0]),'hit',2)
    expect(power(v,'파열')).toBe(active?3:2)
    fire(b,context(u,v,u.skills[1]),'hit',1)
    expect(count(v,'파열')).toBe(3)
  }
})
test('돌파 가젯은 사용 시 파열 15×3부터 위력과 횟수 대신 코인별 방어 레벨 감소 2만 부여한다',()=>{
  for(const powerAtUse of [14,15]){
    const {b,u,v}=setup(11011)
    grant(u,'딜리버리 캐리어 - 싱클레어',15)
    grant(v,'파열',powerAtUse);grant(v,'파열',2,true)
    const c=context(u,v,u.skills[1])
    fire(b,c,'use');fire(b,c,'hit',2);fire(b,c,'hit',3)
    expect([power(v,'파열'),count(v,'파열'),power(v,'방어 레벨 감소')]).toEqual(powerAtUse===15?[15,3,4]:[19,7,0])
  }
})
test('저택의 악몽 사냥은 처치 후 생존한 적에게만 동기화별로 침잠 횟수를 분배한다',()=>{
  for(const tier of [3,4]){
    const {b,u,v}=setup(11209,tier)
    b.foes=[v,...['one','two','three'].map(key=>({...v,key,state:freshState()}))]
    v.hp=0
    fire(b,context(u,v,u.skills[2]),'after')
    expect(count(v,'침잠')).toBe(0)
    expect(b.foes.filter(x=>count(x,'침잠')===3)).toHaveLength(tier-2)
  }
})
test('추력 집중에서 마지막 탄환을 쓴 코인만 화상을 부여하고 빈 코인은 진동만 부여한다',()=>{
  const {b,u,v,turn}=setup(11013)
  turn()
  u.state.now['작열 추진탄']={power:1,count:1}
  const c=context(u,v,u.skills[2])
  fire(b,c,'coin',1);fire(b,c,'hit',1)
  expect(count(v,'화상')).toBe(3)
  const burn=power(v,'화상'),tremor=count(v,'진동')
  fire(b,c,'coin',2);fire(b,c,'hit',2)
  expect([power(v,'화상'),count(v,'진동')]).toEqual([burn,tremor+1])
})
test('출품작 전개는 사용 시 색채 5 또는 체력 절반 미만에서만 3코인과 파괴 불가를 활성화한다',()=>{
  for(const [hp,color,enabled] of [[250,4,false],[249,4,true],[250,5,true]] as const){
    const {b,u,v}=setup(10515)
    u.hp=hp;grant(v,'찢긴 색채 [루주]',color)
    const c=context(u,v,u.skills[2])
    fire(b,c,'use');prepareCoins(c)
    expect(sequence(c,3)).toHaveLength(enabled?3:2)
    expect(sequence(c,0)).toHaveLength(enabled?3:0)
    if(!enabled)continue
    // 3코인과 기본 공격 패시브가 각각 루주 1을 먼저 부여한다.
    fire(b,c,'hit',3)
    expect(power(v,'찢긴 색채 [루주]')).toBe(color+2)
    expect([power(v,'출혈'),power(v,'침잠')].sort()).toEqual([1,1+Math.floor((color+2)/3)])
  }
})

test('T3형 징수 철퇴 1코인은 적 진동 횟수 부여 후 위력을 회수한다',()=>{
  for(const tier of [3,4]){
    const {b,u,v}=setup(11113,tier)
    fire(b,context(u,v,u.skills[2]),'hit',1)
    expect([count(v,'진동'),count(u,'진동')]).toEqual([0,2])
    expect(v.state.pendingKeywords?.filter(e=>e.key==='진동').map(e=>e.delta)).toEqual([2,-1])
  }
})
test('끈질긴 생명력의 자가 충전은 보호막을 통과해 치명상이 되는 경우에만 최대 20을 얻는다',()=>{
  for(const charge of [0,3,8]){
    const {b,u,v}=setup(11215)
    grant(u,'충전',charge);grant(u,'보호막',3)
    hurt(b,u,500,v)
    expect(power(u,'자가 충전')).toBe(0)
    hurt(b,u,3,v)
    expect(power(u,'자가 충전')).toBe(Math.min(20,5+charge*3))
  }
})
test('시동은 복귀한 턴에 대를 얻고 적격을 먼저 사용하도록 예약한다',()=>{
  const {b,u,turn}=setup(10812)
  turn()
  expect(power(u,'대[待]')).toBe(0)
  u.state.limit.returnTurn=b.turn
  turn()
  expect(power(u,'대[待]')).toBe(1)
  expect(b.queue[0]?.ally?.skill.name).toBe('적격 - 시[始]')
})
test('중지 아군 처치 보상은 거미집 중지 제자 이스마엘에게만 가족의 복수로 바뀐다',()=>{
  for(const profile of [10814,10707]){
    const {b,u,allies}=setup(11115)
    const v=allies[0]!
    v.profile=profile;v.tags='중지';v.hp=0
    const s=u.extra!['가족을 위해 희생하는 딸램의 마음, 잊지 않고 갚아주지']!
    fire(b,context(u,v,s),'kill',1)
    expect([u.state.next['가족의 복수']?.power??0,u.state.next['질투 피해량 증가']?.power??0]).toEqual(profile===10814?[1,0]:[0,1])
  }
})
