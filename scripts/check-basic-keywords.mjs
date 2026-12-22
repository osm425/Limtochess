// Run the project's real TypeScript battle engine without starting an HTTP listener.
import {createServer} from 'vite'
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true}})
try{
  const load=name=>server.ssrLoadModule('/src/core/'+name+'.ts')
  const {profiles,effects}=await load('data')
  const {newGame,enter,launch}=await load('game')
  const {createRandom}=await load('random')
  const {beginStatuses}=await load('status')
  const {enterCombat,openTurn}=await load('effects')
  const {party,opposition}=await load('fighter')
  const {start}=await load('battle')
  const {BattleClock}=await load('clock')
  const {basicKeywords:keys}=await load('keywords')
  const reports={},missing=[],stats={cases:0,skills:0,checks:0,passed:0}
  const direct=new Set(['coin','key','at','to','amount','count','next'])
  // Queue each basic skill in a real clock. Retain conditional effects, but
  // only assert unconditional grants whose required coin actually landed.
  for(const p of profiles)for(let tier=1;tier<=4;tier++){
    const g=newGame(47)
    enter(g,g.stages.findIndex(s=>s.kind==='normal'))
    Object.assign(g.team[p.owner],{active:p.id,bag:[{id:p.id,sync:tier,sp:0}]})
    launch(g)
    for(const s of p.steps[tier-1].slice(0,3)){
      if(!s)continue
      stats.skills++
      for(const highSanity of [true,false]){
        stats.cases++
        const b={allies:party(g),foes:opposition(g),turn:0,step:'start',queue:[],logs:[],energy:g.energy.slice(),used:[],rng:createRandom(g.seed)}
        const u=b.allies.find(x=>x.profile===p.id),v=b.foes[0]
        b.foes=[v]
        enterCombat(b)
        b.turn++
        for(const x of [...b.allies,v])beginStatuses(b,x)
        v.hp=v.max=50000;v.breaks=[];u.hp=u.max=50000;u.breaks=[]
        u.sp=highSanity?45:-44
        b.rng=createRandom(highSanity?198:577)
        b.queue=[{ally:{unit:u,skill:s},target:v,guard:false}]
        openTurn(b)
        const clock=new BattleClock(g,b)
        const triggered=new Set(),hits=new Map()
        let limit=120
        while(b.step!=='end'&&limit-->0){
          if(!clock.advance(150))continue
          for(const beat of clock.beats){
            if(beat.ally?.unit!==u||beat.ally.skill!==s)continue
            if(beat.phase==='rush')triggered.add('use')
            if(beat.phase==='strike'&&beat.winner.skill===s){
              const {index,head}=beat.coin
              hits.set(index,head)
            }
          }
        }
        if(limit<=0)throw Error('clock stalled '+p.id)
        for(const id of s.effects){
          const r=effects[id]
          if(!keys.includes(r.key)||!['self','target'].includes(r.to)||r.amount<=0||Object.keys(r).some(k=>!direct.has(k)))continue
          if(r.at==='use'?!triggered.has('use'):!hits.has(r.coin)||!['hit',hits.get(r.coin)?'head':'tail'].includes(r.at))continue
          const target=r.to==='self'?u:v
          const ev=b.keywordLog?.find(e=>e.unit===target.key&&e.key===r.key&&e.delta>0&&e.asCount===!!r.count&&e.next===!!r.next&&e.cause===s.name+(r.coin?' '+r.coin+'코인':''))
          const report=reports[r.key]??={checked:0,observed:0}
          stats.checks++;report.checked++
          if(ev){report.observed++;stats.passed++}
          else missing.push([p.id,tier,s.name,r.coin,r.key,r.to,r.count,r.amount,b.logs.slice(0,3)])
        }
      }
    }
  }
  // Also exercise unmodified early encounters with ordinary enemy HP, queued
  // clashes and lethal hits. No status should be granted to a defeated target.
  const live={battles:0,surviving:0,finishing:0,onceSurviving:0,onceFinishing:0}
  for(let seed=0;seed<80;seed++){
    const g=newGame(seed)
    enter(g,g.stages.findIndex(s=>s.kind==='normal'))
    launch(g)
    const b=start(g),clock=new BattleClock(g,b)
    const seen=new WeakMap()
    live.battles++
    for(let i=0;i<1500&&g.phase==='battle'&&b.turn<4;i++){
      if(!clock.advance(90))continue
      for(const beat of clock.beats){
        if(beat.phase!=='strike'||beat.waiting||beat.winner.unit.enemy)continue
        const {unit:u,skill:s}=beat.winner,v=beat.right
        for(const id of s.effects??[]){
          const r=effects[id]
          if(!keys.includes(r.key)||r.amount<=0||!['target','self'].includes(r.to)||r.coin!==beat.coin.index||
            !['hit',beat.coin.head?'head':'tail'].includes(r.at)||Object.keys(r).some(k=>!direct.has(k)&&!(k==='once'&&r.once==='skill')))continue
          if(r.once){
            const used=seen.get(beat.winner)??new Set()
            if(used.has(id))continue
            used.add(id)
            seen.set(beat.winner,used)
          }
          const t=r.to==='self'?u:v
          if(!t.hp)continue
          if(r.once)live[v.hp?'onceSurviving':'onceFinishing']++
          else live[v.hp?'surviving':'finishing']++
          const applied=b.keywordFrame?.some(e=>e.unit===t.key&&e.cause===s.name+' '+r.coin+'코인'&&e.key===r.key&&e.delta>0&&e.asCount===!!r.count&&e.next===!!r.next)
          if(!applied)missing.push([seed,u.profile,s.name,r.key,beat.coin.index,'일반 전투'])
        }
      }
    }
  }
  console.log(stats,reports,live)
  if(!live.finishing||!live.surviving)throw Error('일반 전투 재현 누락')
  console.log('unobserved',missing.length,[...new Set(missing.map(m=>m[0]+'/'+m[2]+'/'+m[4]))].slice(0,20))
  if(missing.length)throw Error(JSON.stringify(missing.slice(0,5)))
  if(!stats.checks||keys.some(k=>!reports[k]?.checked))throw Error('기본 키워드 검사 누락')
}finally{await server.close()}
