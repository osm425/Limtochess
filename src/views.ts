import { floors, names, title, attacks, resistance, types, maxHp, idType, rates, type Stage } from './core/content'
import { current, deployed, equipped, fee, income, level, shopTier, unavailable, type Game } from './core/game'
import { living, type Battle, type Fighter } from './core/battle'
import { icon as ic, portrait } from './icons'

export const pad=(n:number)=>String(n).padStart(2,'0')
const gold=(n:number)=>`<span class="gold">${ic('coin')} ${n}</span>`
export const button=(action:string,label:string,style='',disabled=false)=>`<button class="${style}" data-do="${action}" ${disabled?'disabled':''}>${label}</button>`
const tag=(name:string)=>`<span class="tag">${name}</span>`
export function header(g:Game,b?:Battle){
  return `<header><div class="brand">${ic('brand')} <span>Unveiled Essence</span></div>
    <div class="meters"><span title="공통 레벨">LV. <b>${level(g)}</b><i class="xp"><i style="width:${level(g)===65?100:g.xp%4*25}%"></i></i></span>
    <span title="출전 인원">${ic('crew')} ${deployed(g)}<small>/12</small></span>
    <span title="E.G.O 자원" class="blue">${ic('spark')} ${b?.energy??g.energy}</span>${gold(g.coins)}</div>
    <div class="tools">${button('help',ic('help')+'<span class="sr">도움말</span>','plain')}${button('menu',ic('menu')+'<span class="sr">메뉴</span>','plain')}</div></header>`
}
function detail(s:Stage){
  if(!s.foes.length)return `<p>${s.kind==='cache'?'버려진 화물에서 코인을 회수한다.':s.event?'충전소에서 코인과 E.G.O 자원 중 하나를 얻는다.':'기록 보관소에서 코인과 경험치 중 하나를 얻는다.'}</p>`
  return `<div class="enemies">${s.foes.map((u,i)=>s.foes.findIndex(x=>x.name===u.name)===i?
    `<div><strong>${u.name} <em>×${s.foes.filter(x=>x.name===u.name&&x.hp).length}</em></strong>
      <span>${attacks[u.type]} 공격 · ${attacks[(u.type+1)%3]} 취약</span></div>`:'').join('')}</div>`
}
export function briefing(s:Stage){
  return `<h2>${types[s.kind]} ${s.foes.length?'· Lv. '+s.level:''}</h2>${detail(s)}
  ${s.foes.length?`<table><thead><tr><th>적</th><th>HP</th><th>공격</th><th>참격</th><th>관통</th><th>타격</th></tr></thead><tbody>
  ${s.foes.map(u=>`<tr><td>${u.name}</td><td>${u.hp}/${u.max}</td><td>${attacks[u.type]}</td>${attacks.map((_,i)=>`<td>${resistance(u.type,i)}×</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p>내성 배율은 받는 피해에 적용돼. 적의 공격 속성과 약점을 보고 인격을 골라 봐.</p>`:''}`
}
const rewards=(s:Stage)=>`${gold(s.reward)} ${s.xp?tag('EXP +'+s.xp):s.kind==='event'?('또는 '+(s.event?'자원 +3':'EXP +6')):''}`
export function route(g:Game,sel:number){
  const s=g.stages[sel]!,f=floors[g.floor]!
  return `<section class="route">
    <div class="hero"><div class="kicker"><i></i> FLOOR ${pad(g.floor+1)} <span>/ 06</span></div>
    <h1>${f.name}</h1><p>앞으로 1~4칸 중 하나를 선택하세요.</p></div>
    <div class="trackWrap"><div class="track" style="--count:${f.size}">
      ${g.stages.map((t,i)=>{
        const past=i<g.next,lock=past||i>=g.next+4
        const state=i===sel?'selected':i===g.next-1?'done':lock?'off':''
        return `<button class="node ${state} ${t.kind}" data-do="pick:${i}" aria-pressed="${i===sel}" ${lock?'disabled':''}>
        <span class="num">${pad(i+1)}</span><span class="gem">${ic(state==='done'?'check':t.kind)}</span>
        <span class="nodeName">${past?(state==='done'?'완료':'지남'):types[t.kind]}</span></button>`
      }).join('')}
    </div></div>
    <div class="dock ${s.kind}">
      <div class="stageTitle"><div class="kicker">STAGE ${pad(g.floor+1)}–${pad(sel+1)}</div>
        <h2>${types[s.kind]}</h2><div class="sub">${s.foes.length?'Lv. '+s.level+'　·　적 '+s.foes.length+'명':'비전투 구역'}</div>
      </div>
      <div class="encounter"><div class="row"><h3>${s.foes.length?'출현 적':'탐사 정보'}</h3>${s.foes.length?button('detail','내성 상세 '+ic('next'),'text'):''}</div>${detail(s)}</div>
      <div class="proceed"><div class="row"><h3>예상 보상</h3>${rewards(s)}</div>
      ${button('enter','전투 준비 '+ic('next'),'primary')}</div>
    </div></section>`
}
const sync=(n:number)=>`<span class="sync">${'◆'.repeat(n)}<span>${'◇'.repeat(4-n)}</span></span>`
export function inventory(g:Game,owner:number){
  const m=g.team[owner]!
  const total=g.team.reduce((n,x)=>n+x.bag.length,0)
  return `<h2>${names[owner]} · 인격 관리</h2><p>장착  ${m.active?1:0} / 1　 예비  ${m.bag.length-(m.active?1:0)} / 4</p>
  ${m.bag.map(id=>{
    const on=m.active===id.cost
    return `<div class="item"><div><b>${title(owner,id.cost)} ${sync(id.sync)}</b><p>${attacks[idType(owner,id.cost)]} · HP ${maxHp(level(g),id.cost,id.sync)} · 정신력 ${id.sp}</p></div>
    ${button('equip:'+(on?0:id.cost),on?'해제':'장착',on?'':'accent',on&&m.bag.length===5)}
    ${button('sell:'+id.cost,'판매 '+gold(id.cost*id.sync),'',total===1)}</div>`
  }).join('')||'<p>상점에서 이 수감자의 인격을 구입하면 자동으로 출전해.</p>'}
  <p>같은 인격을 구입하면 동기화가 1단계 올라가. 3단계부터 3스킬을 사용할 수 있어. 마지막 남은 전체 인격은 판매할 수 없어.</p>`
}
export function prep(g:Game){
  const s=current(g),count=deployed(g)
  return `<section class="page"><div class="row head"><div><div class="kicker">STAGE ${pad(g.floor+1)}–${pad(g.index+1)}　/　${types[s.kind]} ${s.foes.length?'Lv. '+s.level:''}</div>
    <h2>전투 준비</h2></div>${button('detail',ic('map')+' 구역 정보')}</div>
    <div class="shortTabs"><button data-do="tab:0">출전 편성</button><button data-do="tab:1">인격 상점</button></div>
    <div class="panel crewPanel"><div class="row"><h3>출전 편성　${count} / 12</h3><small>수감자를 선택해 장착 · 해제 · 판매</small></div>
    <div class="grid team">${g.team.map((m,i)=>{
      const id=equipped(m)
      return button('member:'+i,`${portrait(i)}<span><b>${names[i]}${m.bag.length>Number(!!id)?' +'+(m.bag.length-Number(!!id)):''}</b><small>${id?title(i,id.cost):'미출전'}</small>${id?sync(id.sync):'—'}</span>`,'member '+(id?'':'inactive'))
    }).join('')}</div></div>
    <div class="panel shopPanel"><div class="row shopbar"><h3>인격 상점　Lv. ${shopTier(g)+1}</h3>
      ${button('odds','확률','text')}<div class="grow"></div>
      ${button('lock',ic(g.locked?'lock':'open')+(g.locked?'잠금 해제':'잠금'),g.locked?'accent':'')}
      ${button('roll',ic('refresh')+' 갱신 '+gold(2),'',g.coins<2||g.locked)}
    </div>
    <div class="grid shop">${g.offers.map((o,i)=>{
      const id=g.team[o.owner]!.bag.find(x=>x.cost===o.cost),reason=unavailable(g,o)
      const state=id?'동기화 '+id.sync+' → '+(id.sync+1):'신규 인격'
      return button('buy:'+i,`<span class="row"><b>${names[o.owner]}</b>${gold(o.cost)}</span><small>${title(o.owner,o.cost)} · ${attacks[idType(o.owner,o.cost)]}</small>
      <span class="buy">${reason||state}</span>`,'offer cost'+o.cost,!!reason)
    }).join('')||'현재 등급의 모든 인격을 동기화했어.'}</div></div>
    <div class="row foot">${button('train','레벨 +1 '+gold(4),'',g.coins<4||level(g)===65)}
      <small>Lv. ${level(g)}　${level(g)===65?'MAX':g.xp%4+' / 4 EXP'}</small><div class="grow"></div>
      ${s.kind==='event'?button('alt',s.event?'E.G.O 자원 +3':'경험치 +6'):''}
      ${button('launch',(s.foes.length?(s.turns?'재도전':'전투 시작'):'코인 +'+s.reward+' 획득')+' '+ic('next'),'primary',!!s.foes.length&&!count)}
    </div></section>`
}
export function odds(g:Game){
  return '<h2>인격 등장 확률</h2>'+rates[shopTier(g)]!.map((n,i)=>`<p>${i+1}코스트　 ${n}%</p>`).join('')+'<p>상점은 10레벨마다 성장해. 4동기화된 인격은 추첨에서 제외돼. 잠그면 다음 구역에서도 판매 목록이 유지돼.</p>'
}
export const fighterInfo=(u:Fighter)=>`<h2>${u.name}</h2><p>Lv. ${u.level} · HP ${u.hp} / ${u.max} · 정신력 ${u.sp} · 속도 ${u.speed} · 슬롯 ${u.slots}</p>
  <p>${attacks[u.type]} 공격　 /　 ${attacks.map((a,i)=>a+' ×'+resistance(u.type,i)).join('　')}</p>
  <p>탐색 · 1코인　 쇄도 · 2코인 ${u.sync>=3?'　 돌파 · 3코인':''}</p>`
export function arena(g:Game,b:Battle,paused:boolean,speed:number,targeting:number){
  const duel=b.queue.find(q=>q.ally&&q.foe&&!q.guard)
  const cue=duel&&b.step==='start'?duel.ally!.unit.name+'　→←　'+duel.foe!.unit.name+'　·　':'' 
  const side=(units:Fighter[],enemy:boolean)=>`<div class="panel squad ${enemy?'red':''}"><h3>${enemy?'적군':'수감자'}　${living(units).length} / ${units.length}</h3>
    <div class="grid fighters">${units.map(u=>{
      const state=!u.hp?'전투 불능':u.stagger===b.turn?'흐트러짐':'HP '+u.hp+'/'+u.max
      const focus=b.last?.to===u.key?'hit':b.last?.from===u.key?'acting':b.step==='start'&&duel&&(duel.ally?.unit===u||duel.foe?.unit===u)?'paired':''
      return button('unit:'+u.key,`<span class="row"><b>${u.name}</b>${focus==='hit'?'<em>−'+b.last!.amount+'</em>':'<small>속도 '+u.speed+'</small>'}</span>
        <span class="bar"><i style="width:${100*u.hp/u.max}%"></i></span><small>${state}　SP ${u.sp}</small>`,
        'fighter '+focus+(!u.hp?' fallen':'')+(targeting>=0&&enemy&&u.hp?' aim':''))
    }).join('')}</div></div>`
  return `<section class="page battle"><div class="row head"><div><div class="kicker">${g.floor+1}층　/　${types[current(g).kind]}　Lv. ${current(g).level}</div>
    <h2>제${b.turn}턴 <small>${paused?'일시정지':b.step==='start'?'합 배정':b.step==='end'?'턴 정산':'행동 중'}</small></h2></div>
    <div class="row">${button('pause',paused?ic('play')+' 재개':ic('pause')+' 정지')}${button('speed',speed+'×')}${button('log',ic('log')+' 기록')}</div></div>
    <div class="teams">${side(b.allies,false)}${side(b.foes,true)}</div>
    <div class="report" aria-live="off">${targeting>=0?names[targeting]+' · 잔광을 사용할 적을 선택하세요.':cue+b.logs[0]}</div>
    <div class="row foot">${button('retreat','철수 '+gold(fee(g)),'',g.coins<fee(g))}<div class="grow"></div>
    ${button('ego',targeting>=0?'선택 취소':ic('spark')+' E.G.O 사용　3','primary',targeting<0&&(b.energy<3||!living(b.foes).length||!living(b.allies).some(u=>!b.used.includes(u.owner)&&u.stagger!==b.turn)))}</div></section>`
}
export function result(g:Game,b?:Battle){
  const r=g.summary!,s=current(g),end=g.phase!=='result'
  const name=g.phase==='won'?'전 층 돌파':g.phase==='lost'?'탐사 종료':r.outcome!=='clear'?'출전 인격 전멸':s.foes.length?'전투 승리':'탐사 완료'
  const label=end?'새 탐사':r.outcome==='retry'?'재편성':r.outcome==='lost'?'결과 확인':s.kind!=='boss'?'다음 구역 선택':g.floor===5?'탐사 완료':'다음 층으로'
  return `<section class="results panel"><div class="kicker">FLOOR ${pad(g.floor+1)}　/　STAGE ${pad(g.index+1)}</div><h1>${name}</h1>
    ${r.outcome==='clear'?`<h2>${gold(income(r))}　${r.xp?'EXP +'+r.xp:r.note}</h2>
      <p>기본 +${r.base}　연승 +${r.streak}　무파손 +${r.intact}　이자 +${r.interest}</p>`:
      `<p>${r.outcome==='retry'?'적에게 준 피해를 유지한 채 같은 구역에서 재도전할 수 있어.':'남은 인격이 없어 탐사를 종료합니다.'}</p>`}
    <p>${r.broken.length?'파손　'+r.broken.join(' / '):'보유 인격 '+g.team.reduce((v,m)=>v+m.bag.length,0)+'개　·　'+g.streak+'연승'}</p>
    <div class="row">${b?button('log','전투 기록'):''}${button(end?'new':'advance',label+' '+ic('next'),'primary')}</div></section>`
}
