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
  const {playAction}=await load('battle')
  const {enterCombat,openTurn,closeTurn,fire,context}=await load('effects')
  const {freshState,party,opposition}=await load('fighter')
  const runs=[],probes={},events={},changes={},examples=[],failures=[]
  const cases=[
    [10701,2,1,'공격 위력 증가','next'],[10701,2,1,'피해량 증가','next'],
    [10415,1,3,'검흔[잔상]'],[10604,2,1,'화상'],[10604,3,1,'화상'],
    [11111,2,3,'재봉 대상','next'],[11204,1,1,'마비'],
    [11209,3,4,'피해량 증가','next'],[11209,3,4,'플러스 코인 강화','next'],
    [10312,1,2,'사랑/증오'],[10101,2,2,'침잠']
  ]
  for(const p of profiles)for(let tier=1;tier<=4;tier++){
    const g=newGame(47)
    enter(g,g.stages.findIndex(s=>s.kind==='normal'))
    const member=g.team[p.owner]
    member.active=p.id
    member.bag=[{id:p.id,sync:tier,sp:0}]
    g.energy.fill(30)
    launch(g)
    const create=()=>{
      const b={allies:party(g),foes:opposition(g),turn:0,step:'start',queue:[],logs:[],energy:g.energy.slice(),used:[],rng:createRandom(g.seed)}
      enterCombat(b)
      b.turn++
      for(const x of [...b.allies,...b.foes])beginStatuses(b,x)
      const u=b.allies.find(x=>x.profile===p.id),v=b.foes[0]
      if(!u||u.sync!==tier)throw Error('identity setup')
      for(const x of [u,v]){x.hp=x.max=5000;x.breaks=[];x.speed=x===u?8:3}
      b.queue=[];b.logs=[]
      return {b,u,v}
    }
    const run={id:p.id,tier,skills:0,actions:0,hits:0,live:0,support:0}
    runs.push(run)
    // Full skills, at high/low sanity. Exercise actual scheduled use and attacks, including guards.
    const slots=[...p.steps[tier-1].slice(0,3).entries(),...p.guards[tier-1].map((s,i)=>['g'+i,s]),...Object.entries(p.extra[tier-1])]
    for(const sp of [45,-30]){
      for(const [slot,skill] of slots){
        if(!skill)continue
        if(sp>0)run.skills++
        try{
          const {b,u,v}=create()
          u.sp=sp
          const guard=typeof slot==='string'&&/^g\d+$/.test(slot)
          const move={unit:u,skill:guard?u.skills[0]:skill}
          const foe={unit:v,skill:{...v.skills[0],base:1,coins:[0],effects:[],weight:1}}
          b.queue=[{ally:move,target:guard?u:v,guard,defense:guard?skill:undefined,...(guard||sp>0?{foe}:{})}]
          openTurn(b)
          if(p.id===11209&&slot===2){
            v.state.now['침잠']={power:12,count:15}
            b.rng=Object.assign(()=>.1,{clone:()=>b.rng})
          }
          let limit=50
          while(b.queue.length&&limit-->0)for(const beat of playAction(g,b))if(beat.phase==='strike'&&beat.winner.unit===u){
            run.hits++
            if((p.id===10312?sp>0:sp<0)&&beat.winner.skill===skill)for(const [id,number,coin,key,when='now'] of cases){
              if(id!==p.id||number!==slot+1||coin!==beat.coin.index)continue
              const state=x=>{const s=x.state[when][key];return s?[s.power,s.count]:[0,0]}
              examples.push([p.id,tier,number,skill.name,coin,key,when,sp,state(u),state(v)])
            }
          }
          if(b.queue.length)throw Error('queue did not finish')
          closeTurn(b)
          for(const x of [...b.allies,...b.foes])for(const bag of [x.state.now,x.state.next]){
            for(const [key,s] of Object.entries(bag))if(!Number.isFinite(s.power+s.count)||s.power<0||s.count<0)throw Error('invalid stack '+key)
          }
          run.actions++
        }catch(e){failures.push([p.id,tier,skill.name,sp,String(e)])}
      }
    }
    // Check activation in a resource-rich turn, and support routing the turn after death.
    const {b,u,v}=create()
    const prepare=()=>{
      b.queue=b.allies.filter(x=>x.hp).map(x=>({ally:{unit:x,skill:x.skills[0]},target:v,guard:false}))
      openTurn(b)
    }
    prepare()
    run.live=u.live.length
    run.battleTotal=u.passives.filter(x=>!x.support).length
    run.supportTotal=u.passives.filter(x=>x.support).length
    u.hp=0;u.state.dead=b.turn;b.turn++
    for(const x of [...b.allies,...b.foes])if(x.hp)beginStatuses(b,x)
    prepare()
    run.support=new Set(b.allies.flatMap(x=>(x.support??[]).map(s=>s.passive)).filter(x=>u.passives.includes(x))).size

    // Isolated effect dispatch. Do not infer passive activation or skill reachability from this.
    const base=create()
    const fresh=x=>({...x,state:freshState(),live:[],support:[],constants:undefined})
    const probe=(id,skill,passive,slot)=>{
      const r=effects[id]
      if(r.amount<=0||!['self','target','ally','all'].includes(r.to)||['constant','entry','rule'].includes(r.at))return
      const owner=passive?'p'+p.passives.indexOf(passive):'s'+slot
      const key=[p.id,tier,owner,id].join('|')
      if(probes[key])return
      const a=fresh(base.u),enemy=fresh(base.v)
      const test={...base.b,allies:[a],foes:[enemy],queue:[],logs:[],turn:2,resonance:Array(7).fill(6)}
      const s=skill?{...skill,effects:[id]}:undefined
      if(skill)a.skills=a.skills.map(x=>x===skill?s:x)
      if(skill&&a.guards?.includes(skill)){a.guard=s;a.guards=[s]}
      if(passive?.support)a.support=[{passive,id}]
      else if(passive)a.live=[{...passive,effects:[id]}]
      const ctx=context(a,enemy,s)
      ctx.won=r.at==='win'||r.at==='winHit'
      ctx.reused=r.coinState==='reused'
      try{
        fire(test,ctx,r.at,r.coin??0)
        const stacks=[]
        for(const [who,x] of [['self',a],['target',enemy]])for(const when of ['now','next']){
          const st=x.state[when][r.key]
          if(st)stacks.push([who,when,st.power,st.count])
        }
        probes[key]=stacks
      }catch(e){failures.push([p.id,tier,owner,id,String(e)])}
    }
    for(const [slot,skill] of slots){
      if(!skill)continue
      for(const id of skill.effects??[])probe(id,skill,undefined,slot)
      // Complete skill at one event, with identity-specific triggers, without other passives.
      const triggers=['use','start','win','lose','clash','after','attack','evade','block','hurt','kill','critical','hit','head','tail','winHit','end']
      for(let n=1;n<=skill.coins.length;n++)for(const at of ['hit','head','tail','critical','winHit','coin','evade','block','hurt','kill','end'])triggers.push(at+':'+n)
      for(const trigger of triggers){
        const [at,pos]=trigger.split(':'),coin=Number(pos??0)
        const a=fresh(base.u),enemy=fresh(base.v)
        const test={...base.b,allies:[a],foes:[enemy],queue:[],logs:[],turn:2}
        const ctx=context(a,enemy,skill)
        ctx.won=at==='win'||at==='winHit'
        try{
          fire(test,ctx,at,coin)
          // Preserve the order of actual grants and spends within a single hit.
          for(const key of ['출혈','진동']){
            const trace=enemy.state.pendingKeywords.filter(e=>e.key===key&&!e.next)
              .map(e=>key+' '+(e.asCount?'횟수 ':'')+(e.delta>0?'+':'')+e.delta)
            if(trace.length)changes[[p.id,tier,'s'+slot,at,coin,key].join('|')]=trace
          }
          for(const [who,x] of [['self',a],['target',enemy]])for(const when of ['now','next']){
            for(const [key,st] of Object.entries(x.state[when])){
              const token=[p.id,tier,'s'+slot,at,coin,key].join('|')
              ;(events[token]??=[]).push([who,when,st.power,st.count])
            }
          }
        }catch(e){failures.push([p.id,tier,skill.name,trigger,String(e)])}
      }
    }
    for(const passive of u.passives)for(const id of passive.effects)probe(id,undefined,passive)
  }
  process.stdout.write(JSON.stringify({runs,probes,events,changes,examples,failures}))
}finally{await server.close()}
