// Each grant is dispatched independently. Workbook-specific combinations live in
// tests/conditionalKeywords.test.ts. This checks the numerical engine contract.
import {createServer} from 'vite'
import {writeFileSync} from 'node:fs'
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true}})
try{
  const load=name=>server.ssrLoadModule('/src/core/'+name+'.ts')
  const {profiles,effects,sins}=await load('data')
  const {newGame,enter,launch}=await load('game')
  const {party,opposition,freshState}=await load('fighter')
  const {basicKeywords}=await load('keywords')
  const {context,fire,openTurn,resourceReady}=await load('effects')
  const g=newGame(47)
  enter(g,g.stages.findIndex(s=>s.kind==='normal'));launch(g)
  const partyBase=party(g),enemy=opposition(g)[0]
  const stats={profiles:0,skills:0,battle:0,support:0,resourceChecks:0,links:0,empty:0,skillRules:0,passiveRules:0,positive:0,negative:0,limit:0}
  const errors=[],table=[['ID','동기화','종류','이름','키워드','시점','코인','검사','기대 변동','관측 변동','판정']]
  function scene(){
    const make=(x,key)=>({...x,key,state:freshState(),live:[],passives:[],support:[],constants:undefined,hp:500,max:500,speed:5,sp:0,stagger:0})
    const a=make(partyBase[0],'a'),v=make(enemy,'v')
    const b={allies:[a,make(partyBase[1],'b'),make(partyBase[2],'c')],foes:[v,make(enemy,'w'),make(enemy,'x')],turn:2,step:'action',queue:[],logs:[],energy:sins.map(()=>30),resonance:sins.map(()=>6),used:[],rng:()=>.1}
    return {a,v,b}
  }
  const baseId=(key,self=false)=>effects.findIndex(r=>r.key===key&&r.amount>0&&(self?r.to==='self':r.to==='target'))
  const charge=baseId('충전',true),sink=baseId('침잠'),ammo=effects.findIndex(r=>r.key==='탄환'&&r.amount<0)
  const put=(x,k,n,c=1)=>{if(n||c>1)x.state.now[k]={power:n,count:c}}
  for(const p of profiles)for(let tier=1;tier<=4;tier++){
    stats.profiles++
    const passives=p.passives.filter(q=>q.low<=tier&&q.high>=tier)
    // Resource thresholds are checked independently of a skill's hit condition.
    for(const q of passives){
      const {a,b,v}=scene()
      const req=[...q.condition.matchAll(/([가-힣]+) ×(\d+)/g)].map(m=>[sins.indexOf(m[1]),Number(m[2])])
      if(!req.length&&q.condition!=='자원 조건 없음')throw Error(q.condition)
      const stock=q.condition.includes('공명')?b.resonance:b.energy
      stock.fill(0)
      for(const [i,n] of req)stock[i]=n
      for(const [i,n] of req){
        stock[i]=n-1
        if(resourceReady(b,q))throw Error(q.name+' 조건 미달')
        stats.resourceChecks++;stock[i]=n
      }
      if(!resourceReady(b,q))throw Error(q.name+' 조건 충족')
      stats.resourceChecks++
      stats[q.support?'support':'battle']++
      if(!q.effects.length)stats.empty++
      // Provide eligible recipients and the exact required resonance.
      a.passives=[q]
      if(q.support){a.hp=0;a.state.dead=1}
      for(const x of b.allies){
        x.skills=[{...x.skills[0],effects:[charge,sink,ammo]}]
        put(x,'호흡',3);put(x,'탄환',3);put(x,'충전',1,3);put(x,'도발치',1)
        put(x,'광신',1);x.state.limit.turnHp=1.2;x.state.limit.returnTurn=b.turn
        x.state.limit.initialAmmo=3
      }
      b.energy.fill(30)
      for(const [i,n] of req)for(let j=0;j<n;j++){
        const unit=b.allies[1]
        b.queue.push({ally:{unit,skill:{...unit.skills[0],sin:i}},target:v,guard:false})
      }
      if(q.effects.some(i=>effects[i].sort==='guard')){
        const unit=b.allies[2]
        b.queue.push({ally:{unit,skill:unit.guard},foe:{unit:v,skill:v.skills[0]},target:unit,guard:true,defense:unit.guard})
      }
      openTurn(b)
      const linked=q.effects.length>0&&(q.support?b.allies.some(x=>x.support.some(h=>h.passive===q)):a.live.includes(q))
      if(linked)stats.links++
      table.push([p.id,tier,q.support?'서포트':'전투',q.name,'',q.condition,'','자원 문턱 및 연결','','',!q.effects.length?'직접 규칙 없음':linked?'연결 확인':'편성 조건 미충족'])
    }
    const skills=[...p.steps[tier-1].slice(0,3),...p.guards[tier-1],...Object.values(p.extra[tier-1])].filter(Boolean)
    stats.skills+=skills.length
    for(const item of [...skills,...passives])for(const id of item.effects??[]){
      const r=effects[id],passive='support' in item
      if(!basicKeywords.includes(r.key)||r.amount<=0)continue
      if(!passive&&Object.keys(r).every(k=>['coin','key','at','to','amount','count','next'].includes(k))&&['self','target'].includes(r.to)&&['use','hit','head','tail'].includes(r.at))continue
      stats[passive?'passiveRules':'skillRules']++
      const gate=r.when||r.cond||r.scale||r.spent||r.coinState||r.chance||r.resScale!==undefined||r.starving||r.sort==='ammo'||['진동 위력 회수','진동 횟수 양도','진동 폭발 충전 전환','속도 차이 파열','충전 위력 차감','합 횟수 호흡','해금 호흡','호흡 절반 소모','연료 10 소모','연료 15 소모','화상 보충','진동 횟수 이전','횟수 소모 호흡','결투 호흡'].includes(r.formula)
      const limit=r.turnLimit??(r.once?1:0)
      for(const mode of ['positive',...(gate?['negative']:[]),...(limit?['limit']:[])]){
        const on=mode!=='negative'
        const {a,v,b}=scene()
        const s={...a.skills[0],name:passive?'검사 공격':item.name,coins:[1,1,1],effects:passive?[charge,sink,ammo]:[id]}
        if(passive){
          // Use a non-dispatching marker skill, retaining keyword metadata.
          s.effects=on?[charge,sink,ammo]:[]
          if(item.support)a.support=[{passive:item,id}]
          else a.live=[{...item,effects:[id]}]
        }
        a.skills=[s];a.tags=''
        const c=context(a,v,s)
        c.won=r.at==='winHit'||r.at==='win'?true:undefined
        const coin=r.coin??(r.when==='3코인부터'||r.when==='마지막 슬롯 마지막 코인'?3:1)
        let n=r.amount
        if(r.cond){
          const x=r.selfCond?a:v
          const less=['≤','&lt;','<'].includes(r.op)
          const amount=on?r.threshold+(r.op==='&lt;'?-1:r.op==='&gt;'?1:0):r.threshold+(less?1:-1)
          if(r.cond==='체력')x.hp=x.max*amount/100
          else if(r.cond==='속도')x.speed=amount
          else if(r.field==='횟수')put(x,r.cond,1,Math.max(0,amount))
          else put(x,r.cond,Math.max(0,amount))
        }
        if(r.scale){
          const amount=on?3*r.divisor:0
          if(r.scaleField==='소모량')c.spent[r.scale]=amount
          else put(r.selfScale?a:v,r.scale,r.scaleField==='횟수'?1:amount,amount)
          n=Math.min(3*n,r.cap??Infinity)
        }
        if(r.spent)c.spent[r.spent]=on?r.minSpent??1:0
        if(r.coinState==='reused')c.reused=on
        if(r.coinState==='intact')c.cracked=!on
        if(r.chance)b.rng=()=>on?0:.99
        if(r.resScale!==undefined){b.resonance[r.resScale]=on?6:0;n*=Math.floor(6/(r.divisor??1))}
        if(r.starving&&!on)c.spent['혈찬']=3
        if(r.sort==='ammo'){put(a,'탄환',1);if(r.spotter)n=4}
        switch(r.when){
          case '보호막 피격':c.hitShield=on;break
          case '첫 코인 아군 처치':c.spent.allyKill=Number(on);break
          case '첫 코인 아군 처치 없음':c.spent.allyKill=Number(!on);break
          case '치명타 처치':c.criticalHit=on;break
          case '앞면 판정':c.head=on;break
          case '일방 공격':if(!on)c.won=true;break
          case '충전 횟수 5~9':put(a,'충전',1,on?6:4);break
          case '작열 진동 10 이상':v.state.now['진동']={power:on?10:9,count:2,forms:['작열']};break
          case '패닉 타입 변경':if(on)put(v,'파쇄흔',2);break
          case '주살 있음':if(on)put(v,'주살【독】',1);break
          case '흐트러짐 또는 사망':case '흐트러짐 대상':if(on)v.stagger=3;break
          case '대상 사망':if(on)v.hp=0;break
          case '대상 화상':if(on)put(v,'화상',1);break
          case '담탐 최대 정신력':put(a,'호흡',7);a.sp=on?45:44;break
          case '왼쪽 버림':c.personalFirst=on;break
          case '사용 시 출혈':c.spent.startedBleeding=Number(on);break
          case '복귀한 턴':if(on)a.state.limit.returnTurn=b.turn;break
          case '공격 미예정':if(!on)b.queue.push({ally:{unit:a,skill:s},target:v});break
          case '공격 미사용':if(!on)a.state.round.attackUsed=1;break
          case '잔여 연료와 대상 화상':put(v,'화상',1);if(on)put(a,'과열 연료',3);break
          case '방어 레벨 감소 4 이상':put(v,'방어 레벨 감소',on?4:3);break
          case '마지막 슬롯 마지막 코인':c.lastSlot=on;break
          case '기본 공격':if(!on)a.skills=[];break
          case '3코인부터':case '충전 획득 기본 공격':case '침잠 스킬':case undefined:break
          default:throw Error(r.when)
        }
        if(r.sort==='snake')b.allies[1].tags='흑수 - 사'
        if(r.to==='landed')c.landedTargets=new Set([v])
        if(r.to==='renoir')b.allies[1].tags='르누아르'
        if(r.to==='linked')put(b.allies[1],'이어진 실',1)
        if(r.to==='lust')s.sin=1
        switch(r.formula){
          case '충전 비례 횟수':put(a,'충전',4);n=Math.min(n+4,r.cap);break
          case '피격 횟수':break
          case '초과 적안':c.spent['적안']=18;n=3;break
          case '파열 비례 호흡':put(v,'파열',10);n=Math.min(n+2,r.cap);break
          case '결투 호흡':case '횟수 소모 호흡':if(on)put(a,'호흡',5,6);n=6;break
          case '부족한 충전':case '체력 소모 충전':n-=6;break
          case '진동 위력 회수':if(on)put(v,'진동',2,3);n*=2;break
          case '진동 횟수 양도':if(on)put(a,'진동',2,4);n=4;break
          case '진동 폭발 충전 전환':if(on)c.spent['burst:'+v.key+':'+coin]=1;put(a,'충전',1,3);n=3;break
          case '속도 차이 파열':if(on)a.speed+=4;n=3;break
          case '충전 위력 차감':put(a,'충전',on?2:6);n=3;break
          case '진동 횟수 이전':if(on)put(a,'진동',1,15);n=Math.min(15,r.cap);break
          case '연료 10 소모':case '연료 15 소모':if(on)put(a,'12구산 연료',100);break
          case '해금 호흡':if(on)put(a,'해금 - II',1);n=2;break
          case '호흡 절반 소모':if(on)put(a,'호흡',1,9);n=4;break
          case '합 횟수 호흡':if(on)c.rounds=13;n=10;break
          case '오만 호흡':n=4;break
          case '화상 보충':if(on)a.hp=100;break
          case '처치 충전':put(a,'충전',2);n=r.n===2?4:2;break
          case '보호막 추가':c.hitShield=true;n++;break
          case '저택의 메아리 추가':put(v,'저택의 메아리',1);n=3;break
          case '정신력별 화상':a.sp=45;n+=2;break
          case '기존 화상 추가':put(v,'화상',1);n++;break
        }
        const units=[...b.allies,...b.foes]
        const dispatch=()=>fire(b,c,r.at,!on&&r.when==='3코인부터'?2:coin)
        if(mode==='limit')for(let j=0;j<limit;j++)dispatch()
        for(const x of units)x.state.pendingKeywords=[]
        dispatch()
        const deltas=units.flatMap(x=>x.state.pendingKeywords).filter(e=>e.key===r.key&&e.delta>0&&e.asCount===!!r.count&&e.next===!!r.next&&e.cause?.startsWith(item.name))
        const wanted=mode==='positive'?n:0
        const ok=wanted?deltas.length>0&&deltas.every(e=>e.delta===n&&(r.to==='target'?e.unit===v.key:r.to==='self'?e.unit===a.key:true)):!deltas.length
        stats[mode]++
        const row=[p.id,tier,passive?item.support?'서포트':'전투':'스킬',item.name,r.key,r.at,coin,mode,wanted,deltas.map(e=>e.unit+' '+e.delta).join(', '),ok?'일치':'확인 필요']
        table.push(row)
        if(!ok)errors.push([row,r])
      }
    }
  }
  console.log(stats,'errors',errors.length)
  const issues=new Map(errors.map(([row,r])=>[row[0]+' '+row[4]+' '+row[7]+' '+row[8]+' '+row[9],r]))
  for(const [key,r] of issues)console.log(key,JSON.stringify(r))
  if(errors.length)process.exitCode=1
  else writeFileSync('docs/conditional-keywords.tsv','\uFEFF'+table.map(row=>row.join('\t')).join('\n')+'\n')
}finally{await server.close()}
